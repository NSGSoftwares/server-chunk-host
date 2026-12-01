import logging

from celery import shared_task

from .models import AgentCommand

log = logging.getLogger(__name__)


@shared_task
def execute_command_task(command_id: str) -> dict:
    """Compatibility task: agents receive commands through their polling API."""
    try:
        command = AgentCommand.objects.get(pk=command_id)
    except AgentCommand.DoesNotExist:
        log.error("Command %s not found", command_id)
        return {"error": "not_found"}
    return {
        "queued": command.status == AgentCommand.Status.PENDING,
        "status": command.status,
        "delivery": "agent-poll",
    }


@shared_task
def retry_failed_command_task(command_id: str) -> dict:
    try:
        command = AgentCommand.objects.get(pk=command_id)
    except AgentCommand.DoesNotExist:
        return {"error": "not_found"}
    command.status = AgentCommand.Status.PENDING
    command.error_message = ""
    command.attempts = 0
    command.result = None
    command.dispatched_at = None
    command.completed_at = None
    command.save()
    return {"ok": True, "queued": True}
