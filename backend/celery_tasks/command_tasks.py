import logging
from datetime import timedelta

from celery import shared_task
from django.db import models
from django.utils import timezone

from apps.commands.models import AgentCommand

log = logging.getLogger(__name__)


@shared_task(
    name="celery_tasks.command_tasks.process_pending_commands"
)
def process_pending_commands() -> dict:
    pending = AgentCommand.objects.filter(
        status__in=[AgentCommand.Status.PENDING, AgentCommand.Status.RETRYING],
        target_server__isnull=False,
    ).count()
    return {"awaiting_agent_poll": pending}


@shared_task(
    bind=True,
    name="celery_tasks.command_tasks.dispatch_command",
    max_retries=3,
    soft_time_limit=1830,
    time_limit=1860,
)
def dispatch_command(self, command_id: str) -> dict:
    try:
        cmd = AgentCommand.objects.get(pk=command_id)
    except AgentCommand.DoesNotExist:
        log.warning("Command %s not found", command_id)
        return {"ok": False, "error": "not_found"}

    return {
        "queued": cmd.status == AgentCommand.Status.PENDING,
        "status": cmd.status,
        "delivery": "agent-poll",
    }


@shared_task(
    name="celery_tasks.command_tasks.recover_stuck_commands"
)
def recover_stuck_commands() -> dict:
    now = timezone.now()
    normal_threshold = now - timedelta(minutes=10)
    delete_threshold = now - timedelta(minutes=40)

    # A delete can scan the full NTFS volume and legitimately take several
    # minutes. Never reset it at the old five-minute threshold: that caused a
    # second worker to launch the same destructive cleanup concurrently.
    normal_stuck = AgentCommand.objects.filter(
        status=AgentCommand.Status.RUNNING,
        dispatched_at__lt=normal_threshold,
        attempts__lt=models.F("max_attempts"),
    ).exclude(command_type="DELETE_WINDOWS_USER")
    delete_stuck = AgentCommand.objects.filter(
        status=AgentCommand.Status.RUNNING,
        command_type="DELETE_WINDOWS_USER",
        dispatched_at__lt=delete_threshold,
        attempts__lt=models.F("max_attempts"),
    )

    count = normal_stuck.count() + delete_stuck.count()
    if count:
        (normal_stuck | delete_stuck).update(
            status=AgentCommand.Status.PENDING,
            error_message="Recovered from stuck RUNNING state",
        )
        log.warning("Reset %s stuck commands to PENDING", count)

    exhausted_normal = AgentCommand.objects.filter(
        status=AgentCommand.Status.RUNNING,
        attempts__gte=models.F("max_attempts"),
        dispatched_at__lt=normal_threshold,
    ).exclude(command_type="DELETE_WINDOWS_USER")
    exhausted_deletes = AgentCommand.objects.filter(
        status=AgentCommand.Status.RUNNING,
        attempts__gte=models.F("max_attempts"),
        command_type="DELETE_WINDOWS_USER",
        dispatched_at__lt=delete_threshold,
    )
    failed = (exhausted_normal | exhausted_deletes).update(
        status=AgentCommand.Status.FAILED,
        error_message="Agent did not report a result before the command timeout.",
        completed_at=now,
    )
    return {"reset": count, "failed": failed}


@shared_task(
    name="celery_tasks.command_tasks.retry_failed_command"
)
def retry_failed_command(command_id: str) -> dict:
    try:
        cmd = AgentCommand.objects.get(pk=command_id)
    except AgentCommand.DoesNotExist:
        return {"ok": False, "error": "not_found"}

    cmd.status = AgentCommand.Status.PENDING
    cmd.error_message = ""
    cmd.attempts = 0
    cmd.result = None
    cmd.dispatched_at = None
    cmd.completed_at = None
    cmd.save()

    return {"ok": True, "queued": True}


# Backward compatibility
execute_command_task = dispatch_command
