from typing import Any

from .models import AuditLog


def log_action(
    *,
    actor:       Any,
    action:      str,
    target:      str,
    target_type: str = "SYSTEM",
    details:     str = "",
    ip_address:  str = "",
    user_agent:  str = "",
) -> AuditLog:
    """Reusable helper to create an audit log entry."""
    return AuditLog.objects.create(
        actor       = actor,
        action      = action,
        target      = target,
        target_type = target_type,
        details     = details,
        ip_address  = ip_address,
        user_agent  = user_agent,
    )