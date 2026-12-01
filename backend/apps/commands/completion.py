import logging
import time
from typing import Any

from django.db import close_old_connections
from django.utils import timezone
from django.utils.dateparse import parse_datetime
from rest_framework import status
from rest_framework.response import Response

from apps.commands.models import AgentCommand

log = logging.getLogger(__name__)

SERVER_ONLINE_WINDOW_SECONDS = 90.0
SERVER_OFFLINE_GRACE_SECONDS = 5.0
RUNNING_STALL_TIMEOUT_SECONDS = 60.0


def is_server_online(server: Any, now: Any = None) -> bool:
    if server is None:
        return False
    if now is None:
        now = timezone.now()
    if getattr(server, "status", None) != "ONLINE":
        return False
    last_seen = getattr(server, "last_seen_at", None)
    if last_seen is None:
        return False
    return (now - last_seen).total_seconds() < SERVER_ONLINE_WINDOW_SECONDS


def reconcile_command_if_offline_or_stalled(command: AgentCommand) -> AgentCommand:
    """
    Prevent commands from staying stuck in PENDING/RETRYING/RUNNING forever
    when the target server is offline or the agent stops responding.
    """
    if command.status in (AgentCommand.Status.SUCCESS, AgentCommand.Status.FAILED):
        return command

    now = timezone.now()
    server = command.target_server

    if command.status in (AgentCommand.Status.PENDING, AgentCommand.Status.RETRYING):
        if server is not None and not is_server_online(server, now):
            since = command.updated_at or command.created_at
            if since is None or (now - since).total_seconds() >= SERVER_OFFLINE_GRACE_SECONDS:
                command.attempts = command.max_attempts
                command.status = AgentCommand.Status.FAILED
                command.error_message = (
                    f"Server '{server.name}' is offline. Agent is not reachable."
                )
                command.completed_at = now
                command.save(
                    update_fields=[
                        "attempts",
                        "status",
                        "error_message",
                        "completed_at",
                        "updated_at",
                    ]
                )
        return command

    if command.status == AgentCommand.Status.RUNNING:
        dispatched = command.dispatched_at or command.updated_at or command.created_at
        if dispatched is not None and (now - dispatched).total_seconds() >= RUNNING_STALL_TIMEOUT_SECONDS:
            if server is not None and not is_server_online(server, now):
                command.attempts = command.max_attempts
                command.status = AgentCommand.Status.FAILED
                command.error_message = (
                    f"Server '{server.name}' went offline while executing {command.command_type}."
                )
                command.completed_at = now
            elif command.attempts < command.max_attempts:
                command.status = AgentCommand.Status.RETRYING
                command.error_message = "Agent did not report completion in time; retrying."
                command.completed_at = None
            else:
                command.status = AgentCommand.Status.FAILED
                command.error_message = (
                    f"Command {command.command_type} timed out after {command.attempts}/{command.max_attempts} attempts."
                )
                command.completed_at = now
            command.save(
                update_fields=[
                    "attempts",
                    "status",
                    "error_message",
                    "completed_at",
                    "updated_at",
                ]
            )

    return command


def wait_for_command_completion(
    command: AgentCommand,
    timeout_seconds: float = 8.0,
    poll_interval: float = 0.4,
) -> AgentCommand:
    """
    Poll the database until `command` reaches SUCCESS or FAILED (after all retries
    or if the target server is offline), or `timeout_seconds` elapses while still
    PENDING/RUNNING/RETRYING.
    """
    command = reconcile_command_if_offline_or_stalled(command)
    if command.status in (AgentCommand.Status.SUCCESS, AgentCommand.Status.FAILED):
        return command

    deadline = time.monotonic() + timeout_seconds
    while time.monotonic() < deadline:
        time.sleep(poll_interval)
        close_old_connections()
        try:
            command.refresh_from_db()
        except AgentCommand.DoesNotExist:
            return command
        command = reconcile_command_if_offline_or_stalled(command)
        if command.status in (AgentCommand.Status.SUCCESS, AgentCommand.Status.FAILED):
            return command
    return command


def command_failure_response(command: AgentCommand) -> Response | None:
    """
    Return None when SUCCESS, 422 when FAILED (after all retries), or 202 Accepted
    when still PENDING/RUNNING/RETRYING so the frontend continues polling until final completion.
    """
    if command.status == AgentCommand.Status.SUCCESS:
        return None
    if command.status == AgentCommand.Status.FAILED:
        detail = (command.error_message or "").strip() or f"Agent command {command.command_type} failed."
        return Response(
            {
                "detail": detail,
                "command_id": str(command.id),
                "command_status": command.status,
                "attempts": command.attempts,
                "max_attempts": command.max_attempts,
            },
            status=status.HTTP_422_UNPROCESSABLE_ENTITY,
        )
    return Response(
        {
            "pending": True,
            "command_id": str(command.id),
            "command_status": command.status,
            "attempts": command.attempts,
            "max_attempts": command.max_attempts,
            "detail": f"Waiting for agent command {command.command_type} ({command.status})...",
        },
        status=status.HTTP_202_ACCEPTED,
    )


def _safe_audit(actor_id: Any, action: str, target: str, target_type: str, details: str, ip_address: str = "") -> None:
    try:
        from django.contrib.auth import get_user_model
        from apps.audit.utils import log_action

        actor = None
        if actor_id:
            actor = get_user_model().objects.filter(pk=actor_id).first()
        log_action(
            actor=actor,
            action=action,
            target=target,
            target_type=target_type,
            details=details,
            ip_address=ip_address,
        )
    except Exception:
        log.exception("Deferred audit log failed for %s (%s)", action, target)


def _resolve_user(command: AgentCommand, meta: dict[str, Any]):
    from apps.users.models import CloudUser

    if command.user_id:
        return CloudUser.objects.filter(pk=command.user_id).first()
    uid = meta.get("user_id")
    if uid:
        return CloudUser.objects.filter(pk=uid).first()
    return None


def apply_command_success(command: AgentCommand) -> None:
    """
    Commit deferred system state changes only after the Agent reports success.
    Called inside `complete_agent_command`'s atomic transaction.
    """
    payload = command.payload if isinstance(command.payload, dict) else {}
    meta = payload.get("_on_success")
    if not isinstance(meta, dict):
        return

    action = meta.get("action")
    if not action:
        return

    from apps.users.models import CloudUser

    if action == "suspend_user":
        user = _resolve_user(command, meta)
        if user is None:
            return
        user._skip_update_signal = True
        user.status = CloudUser.Status.SUSPENDED
        user.is_disabled = True
        user.save(update_fields=["status", "is_disabled", "updated_at"])

        if user.subscription_type == CloudUser.SubscriptionType.VM and user.target_server:
            try:
                from apps.servers.views import dispatch_server_shutdown
                from django.contrib.auth import get_user_model

                actor = (
                    get_user_model().objects.filter(pk=meta.get("actor_id")).first()
                    if meta.get("actor_id")
                    else None
                )
                dispatch_server_shutdown(
                    server=user.target_server,
                    reason=meta.get("shutdown_reason")
                    or f"Automated VM shutdown: VM User '{user.username}' was suspended/disabled.",
                    delay_seconds=10,
                    actor=actor,
                    ip_address=meta.get("ip_address", ""),
                )
            except Exception:
                log.exception("Failed to dispatch VM shutdown after suspend for %s", user.username)

        if meta.get("alert_message"):
            try:
                from apps.alerts.models import Alert
                from datetime import timedelta

                recent = Alert.objects.filter(
                    target_user=user,
                    alert_type="USER_SUSPENDED",
                    created_at__gte=timezone.now() - timedelta(hours=24),
                ).exists()
                if not recent:
                    Alert.objects.create(
                        target_user=user,
                        alert_type="USER_SUSPENDED",
                        severity=Alert.Severity.CRITICAL,
                        message=meta["alert_message"],
                    )
            except Exception:
                log.exception("Failed to create USER_SUSPENDED alert for %s", user.username)

        _safe_audit(
            meta.get("actor_id"),
            "USER_SUSPENDED",
            meta.get("target") or user.full_name or user.username,
            "USER",
            meta.get("audit_details") or f"Suspended user @{user.username}",
            meta.get("ip_address", ""),
        )

    elif action in ("activate_user", "renew_subscription"):
        user = _resolve_user(command, meta)
        if user is None:
            return
        user._skip_update_signal = True
        user.status = CloudUser.Status.ACTIVE
        user.is_disabled = False
        update_fields = ["status", "is_disabled", "updated_at"]
        if meta.get("end_date"):
            from datetime import date

            user.end_date = date.fromisoformat(meta["end_date"])
            update_fields.append("end_date")
        user.save(update_fields=update_fields)

        if action == "renew_subscription" and meta.get("subscription_id"):
            from apps.subscriptions.models import Subscription

            sub = Subscription.objects.filter(pk=meta["subscription_id"]).first()
            if sub is not None:
                dt = parse_datetime(meta["valid_until"]) if meta.get("valid_until") else None
                if dt is not None:
                    sub.valid_until = dt
                sub.status = getattr(Subscription.Status, "ACTIVE", "ACTIVE")
                sub.save(update_fields=["valid_until", "status", "updated_at"])

        _safe_audit(
            meta.get("actor_id"),
            "USER_ACTIVATED",
            meta.get("target") or user.full_name or user.username,
            "USER",
            meta.get("audit_details") or f"Activated user @{user.username}",
            meta.get("ip_address", ""),
        )

    elif action == "delete_user":
        user = _resolve_user(command, meta)
        if user is None:
            return
        target_name = meta.get("target") or user.full_name or user.username
        username = meta.get("username") or user.username
        _safe_audit(
            meta.get("actor_id"),
            "USER_PURGED",
            target_name,
            "USER",
            f"Permanently deleted user @{username}",
            meta.get("ip_address", ""),
        )
        user.delete()

    elif action == "activate_provisioned_user":
        user = _resolve_user(command, meta)
        if user is None:
            return
        user._skip_update_signal = True
        user.status = CloudUser.Status.ACTIVE
        user.is_disabled = bool(meta.get("is_disabled", False))
        user.save(update_fields=["status", "is_disabled", "updated_at"])

        from apps.subscriptions.models import Subscription

        sub = Subscription.objects.filter(user=user).first()
        if sub is not None:
            sub.status = getattr(Subscription.Status, "ACTIVE", "ACTIVE")
            sub.save(update_fields=["status", "updated_at"])

        _safe_audit(
            meta.get("actor_id"),
            meta.get("audit_action") or "USER_CONFIGURED",
            meta.get("target") or user.full_name or user.username,
            "USER",
            meta.get("audit_details") or f"Configured & activated {user.subscription_type} user @{user.username}",
            meta.get("ip_address", ""),
        )

    elif action == "update_user_fields":
        user = _resolve_user(command, meta)
        if user is None:
            return
        fields = meta.get("fields") or {}
        if fields:
            user._skip_update_signal = True
            for k, v in fields.items():
                setattr(user, k, v)
            update_fields = list(fields.keys())
            if "updated_at" not in update_fields:
                update_fields.append("updated_at")
            user.save(update_fields=update_fields)

            if (
                user.subscription_type == CloudUser.SubscriptionType.VM
                and user.is_disabled
                and user.target_server
            ):
                try:
                    from apps.servers.views import dispatch_server_shutdown
                    from django.contrib.auth import get_user_model

                    actor = (
                        get_user_model().objects.filter(pk=meta.get("actor_id")).first()
                        if meta.get("actor_id")
                        else None
                    )
                    dispatch_server_shutdown(
                        server=user.target_server,
                        reason=f"Automated VM shutdown: VM User '{user.username}' was disabled.",
                        delay_seconds=10,
                        actor=actor,
                        ip_address=meta.get("ip_address", ""),
                    )
                except Exception:
                    log.exception("Failed to dispatch VM shutdown on update for %s", user.username)

    elif action == "reset_password":
        user = _resolve_user(command, meta)
        if user is None:
            return
        pwd_hash = meta.get("password_hash")
        if pwd_hash:
            user._skip_update_signal = True
            user.password_hash = pwd_hash
            user.save(update_fields=["password_hash", "updated_at"])
        _safe_audit(
            meta.get("actor_id"),
            "PRIVILEGE_UPDATED",
            meta.get("target") or user.full_name or user.username,
            "USER",
            meta.get("audit_details") or f"Password reset for @{user.username}",
            meta.get("ip_address", ""),
        )

    elif action == "update_privileges":
        from apps.privileges.models import Privilege

        priv = Privilege.objects.select_related("user").filter(pk=meta.get("privilege_id")).first()
        if priv is None:
            return
        priv_fields = meta.get("priv_fields") or {}
        for k, v in priv_fields.items():
            setattr(priv, k, v)

        groups = list(priv.allowed_groups or [])
        add_group = meta.get("add_group")
        remove_group = meta.get("remove_group")
        if add_group and add_group not in groups:
            groups.append(add_group)
            priv.allowed_groups = groups
        if remove_group and remove_group in groups:
            groups.remove(remove_group)
            priv.allowed_groups = groups

        priv.save()

        user = priv.user
        user._skip_update_signal = True
        user.rdp_access = priv.rdp_access
        user.storage_quota_gb = priv.storage_quota_gb
        user.ram_limit_gb = priv.ram_limit_gb
        user.max_connections = priv.max_connections
        user.save(update_fields=["rdp_access", "storage_quota_gb", "ram_limit_gb", "max_connections"])

        _safe_audit(
            meta.get("actor_id"),
            meta.get("audit_action") or "PRIVILEGE_UPDATED",
            user.full_name or user.username,
            "PRIVILEGE",
            meta.get("audit_details") or f"Updated privileges for {user.username}",
            meta.get("ip_address", ""),
        )
