import logging
import re
import unicodedata
from typing import Any

from apps.settings.models import SystemSettings
from apps.users.models import CloudUser

from .models import AgentCommand

logger = logging.getLogger(__name__)

_WINDOWS_USER_COMMANDS = {
    "CREATE_WINDOWS_USER",
    "UPDATE_WINDOWS_USER",
    "DELETE_WINDOWS_USER",
    "ENABLE_USER",
    "DISABLE_USER",
    "RESET_PASSWORD",
    "GRANT_RDP",
    "REVOKE_RDP",
    "ADD_GROUP",
    "REMOVE_GROUP",
    "SET_DISK_QUOTA",
    "REMOVE_DISK_QUOTA",
    "SET_ACCOUNT_EXPIRY",
    "APPLY_GROUP_POLICY",
}
_ALLOWED_WINDOWS_GROUPS = {"users", "remote desktop users"}
_WINDOWS_USERNAME_PATTERN = re.compile(r"[A-Za-z0-9._-]{1,20}\Z")


def _validate_windows_command(command_type: str, payload: dict[str, Any]) -> dict[str, Any]:
    validated_payload = dict(payload)
    if command_type not in _WINDOWS_USER_COMMANDS:
        return validated_payload

    username = validated_payload.get("username")
    if not isinstance(username, str) or not _WINDOWS_USERNAME_PATTERN.fullmatch(username):
        raise ValueError(
            "Windows account username must be 1-20 ASCII letters, digits, dots, underscores, or hyphens."
        )

    groups = validated_payload.get("groups", [])
    if not isinstance(groups, list) or any(
        not isinstance(group, str) or group.casefold() not in _ALLOWED_WINDOWS_GROUPS
        for group in groups
    ):
        raise ValueError("Only the Users and Remote Desktop Users Windows groups are allowed.")

    if command_type in {"ADD_GROUP", "REMOVE_GROUP"}:
        group_name = validated_payload.get("group_name")
        if not isinstance(group_name, str) or group_name.casefold() not in _ALLOWED_WINDOWS_GROUPS:
            raise ValueError("Only the Users and Remote Desktop Users Windows groups are allowed.")

    password_field = {
        "CREATE_WINDOWS_USER": "password",
        "RESET_PASSWORD": "new_password",
    }.get(command_type)
    if password_field:
        configured_minimum = SystemSettings.load().password_min_length
        if configured_minimum > 127:
            raise ValueError("Configured Windows password minimum cannot exceed 127 characters.")
        minimum = max(8, configured_minimum)
        password = validated_payload.get(password_field)
        if password not in (None, ""):
            if (
                not isinstance(password, str)
                or len(password) < minimum
                or len(password) > 127
                or any(unicodedata.category(char) == "Cc" for char in password)
            ):
                raise ValueError(
                    f"Windows password must be {minimum}-127 characters and contain no control characters."
                )
        validated_payload["password_min_length"] = minimum

    return validated_payload


def queue_command(
    *,
    user: CloudUser | None = None,
    command_type: str,
    payload: dict[str, Any],
    priority: str = "NORMAL",
    created_by: Any = None,
    auto_dispatch: bool = True,
    target_server_id: str | None = None,
) -> AgentCommand:
    payload = _validate_windows_command(command_type, payload)

    # ============================================================
    # DUPLICATE PROTECTION
    # ============================================================

    if user is not None:

        in_flight = (
            AgentCommand.objects
            .filter(
                user=user,
                command_type=command_type,
                status__in=[
                    AgentCommand.Status.PENDING,
                    AgentCommand.Status.RUNNING,
                    AgentCommand.Status.RETRYING,
                ],
            )
            .first()
        )

        if in_flight is not None:

            logger.warning(
                "Skipped duplicate %s for user %s - "
                "command %s is already %s",
                command_type,
                user,
                in_flight.id,
                in_flight.status,
            )

            return in_flight

    # ============================================================
    # RESOLVE TARGET SERVER
    # ============================================================

    resolved_server_id = target_server_id

    if (
        not resolved_server_id
        and user is not None
        and getattr(
            user,
            "target_server_id",
            None,
        )
    ):
        resolved_server_id = str(
            user.target_server_id
        )

    # ============================================================
    # CREATE COMMAND
    # ============================================================

    cmd_kwargs = {
        "user": user,
        "command_type": command_type,
        "payload": payload,
        "priority": priority,
        "status": AgentCommand.Status.PENDING,
        "created_by": created_by,
    }

    if resolved_server_id:
        cmd_kwargs["target_server_id"] = (
            resolved_server_id
        )

    cmd = AgentCommand.objects.create(
        **cmd_kwargs
    )

    logger.info(
        "Queued command %s (%s) for target server %s to poll",
        cmd.id,
        command_type,
        resolved_server_id or "legacy/unassigned",
    )

    return cmd
