from typing import Any

from django.db.models.signals import post_save
from django.dispatch          import receiver

from apps.commands.constants  import CommandType
from apps.commands.dispatcher import queue_command

from .models import CloudUser


TRACKED_FIELDS: set[str] = {
    "description",
    "user_must_change_password",
    "user_cannot_change_password",
    "password_never_expires",
    "is_disabled",
    "block_main_drive",
    "block_control_panel",
    "full_name",
}


@receiver(post_save, sender=CloudUser)
def dispatch_update_command(
    sender:        type[CloudUser],
    instance:      CloudUser,
    created:       bool,
    update_fields: set[str] | None = None,
    **kwargs:      Any,
) -> None:
    """When Windows flags change post-creation, dispatch UPDATE_WINDOWS_USER."""
    if created or not update_fields or getattr(instance, "_skip_update_signal", False):
        return

    if not (TRACKED_FIELDS & set(update_fields)):
        return

    queue_command(
        user=instance,
        command_type=CommandType.UPDATE_WINDOWS_USER,
        payload={
            "username":                    instance.windows_username,
            "full_name":                   instance.full_name,
            "description":                 instance.description,
            "user_must_change_password":   instance.user_must_change_password,
            "user_cannot_change_password": instance.user_cannot_change_password,
            "password_never_expires":      instance.password_never_expires,
            "is_disabled":                 instance.is_disabled,
            "block_main_drive":            bool(instance.block_main_drive),
            "block_control_panel":         bool(instance.block_control_panel),
            "rdp_access":                  bool(instance.rdp_access),
            "storage_quota_gb":            instance.storage_quota_gb,
            "volume":                      instance.assigned_drive or "C:",
            "assigned_drive":              instance.assigned_drive or "C:",
            "cpu_cores":                   instance.cpu_cores,
            "ram_limit_gb":                instance.ram_limit_gb,
            "max_connections":             instance.max_connections,
        },
        priority="NORMAL",
    )
