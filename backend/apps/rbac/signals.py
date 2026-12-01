"""Emit audit log entries when partners/resellers/privileges change."""
from typing import Any

from django.db.models.signals import post_delete, post_save
from django.dispatch          import receiver

from apps.audit.utils import log_action

from .models import Partner, Reseller, AccountPrivilege


@receiver(post_save, sender=Partner)
def audit_partner_save(sender, instance: Partner, created: bool, **kw: Any) -> None:
    if created:
        log_action(
            actor=instance.created_by,
            action="PARTNER_CREATED",
            target=instance.name,
            target_type="USER",
            details=f"Partner '{instance.name}' ({instance.email}) created",
        )


@receiver(post_delete, sender=Partner)
def audit_partner_delete(sender, instance: Partner, **kw: Any) -> None:
    log_action(
        actor=None,
        action="PARTNER_DELETED",
        target=instance.name,
        target_type="USER",
        details=f"Partner '{instance.name}' deleted",
    )


@receiver(post_save, sender=Reseller)
def audit_reseller_save(sender, instance: Reseller, created: bool, **kw: Any) -> None:
    if created:
        log_action(
            actor=None,
            action="RESELLER_CREATED",
            target=instance.name,
            target_type="USER",
            details=f"Reseller '{instance.name}' under Partner '{instance.partner.name}'",
        )


@receiver(post_save, sender=AccountPrivilege)
def audit_privilege_grant(sender, instance: AccountPrivilege, created: bool, **kw: Any) -> None:
    if created:
        log_action(
            actor=instance.granted_by,
            action="PRIVILEGE_GRANTED",
            target=instance.account.username,
            target_type="USER",
            details=f"Granted '{instance.privilege}' to {instance.account.username}",
        )


@receiver(post_delete, sender=AccountPrivilege)
def audit_privilege_revoke(sender, instance: AccountPrivilege, **kw: Any) -> None:
    log_action(
        actor=None,
        action="PRIVILEGE_REVOKED",
        target=instance.account.username,
        target_type="USER",
        details=f"Revoked '{instance.privilege}' from {instance.account.username}",
    )