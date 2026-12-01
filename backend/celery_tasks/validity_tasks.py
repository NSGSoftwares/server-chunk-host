import logging
from datetime import timedelta

from celery import shared_task
from django.conf import settings
from django.core.cache import cache
from django.utils import timezone

from apps.alerts.models import Alert
from apps.audit.utils import log_action
from apps.commands.constants import CommandType
from apps.commands.dispatcher import queue_command
from apps.settings.models import SystemSettings
from apps.settings.services import send_system_email, send_whatsapp_message
from apps.subscriptions.models import Subscription
from apps.users.models import CloudUser

log = logging.getLogger(__name__)

def _create_user_alert(user: CloudUser, alert_type: str, severity: str, message: str, **values) -> None:
    """Create a user-scoped alert once per rolling day for role-safe notifications."""
    recent = Alert.objects.filter(
        target_user=user,
        alert_type=alert_type,
        created_at__gte=timezone.now() - timedelta(hours=24),
    ).exists()
    if not recent:
        Alert.objects.create(
            target_user=user,
            alert_type=alert_type,
            severity=severity,
            message=message,
            **values,
        )


@shared_task
def check_expiring_subscriptions() -> None:
    """Mark expired accounts, allow configurable relaxation days, then disable and suspend them."""
    now = timezone.now()
    cfg = SystemSettings.load()
    relaxation_days = max(0, getattr(cfg, "expiry_relaxation_days", 3))
    notify_days = max(1, getattr(cfg, "expiry_notify_days", getattr(settings, "EXPIRY_NOTIFY_DAYS", 7)))
    grace_cutoff = now - timedelta(days=relaxation_days)

    # The subscription and portal account enter EXPIRED on the first beat after
    # valid_until. Access remains enabled during the relaxation days.
    newly_expired = Subscription.objects.select_related("user").filter(
        status=Subscription.Status.ACTIVE,
        valid_until__lt=now,
    )
    for sub in newly_expired:
        user = sub.user
        sub.status = Subscription.Status.EXPIRED
        sub.save(update_fields=["status", "updated_at"])

        if user.status == CloudUser.Status.ACTIVE:
            user.status = CloudUser.Status.EXPIRED
            user.save(update_fields=["status", "updated_at"])
            _create_user_alert(
                user,
                "USER_EXPIRED",
                Alert.Severity.WARNING,
                f"User {user.username} expired; access remains available for {relaxation_days} relaxation days, until {sub.valid_until + timedelta(days=relaxation_days):%Y-%m-%d %H:%M}.",
            )
            log_action(
                actor=None,
                action="USER_EXPIRED",
                target=user.full_name,
                target_type="USER",
                details=f"Subscription expired; account is in its {relaxation_days}-day relaxation period.",
            )

    # SUSPENDED is reached only after the relaxation deadline. Only accounts in the
    # expiry transition are selected, so a manually suspended account is not
    # accidentally treated as an expiry suspension.
    due_for_suspension = Subscription.objects.select_related("user", "user__target_server").filter(
        status=Subscription.Status.EXPIRED,
        valid_until__lt=grace_cutoff,
        user__status=CloudUser.Status.EXPIRED,
    )
    for sub in due_for_suspension:
        user = sub.user
        if user.target_server_id:
            queue_command(
                user=user,
                command_type=CommandType.DISABLE_USER,
                payload={
                    "username": user.windows_username or user.username,
                    "_on_success": {
                        "action": "suspend_user",
                        "user_id": str(user.id),
                        "target": user.full_name or user.username,
                        "shutdown_reason": (
                            f"Automated VM shutdown: VM User '{user.username}' "
                            "subscription validity expired and user suspended."
                        ),
                        "alert_message": (
                            f"User {user.username} was suspended after the "
                            f"{relaxation_days}-day expiry relaxation period."
                        ),
                        "audit_details": (
                            f"Automatically suspended after {relaxation_days}-day "
                            "subscription relaxation period ended."
                        ),
                    },
                },
                priority="HIGH",
            )
        else:
            user._skip_update_signal = True
            user.status = CloudUser.Status.SUSPENDED
            user.is_disabled = True
            user.save(update_fields=["status", "is_disabled", "updated_at"])
            _create_user_alert(
                user,
                "USER_SUSPENDED",
                Alert.Severity.CRITICAL,
                f"User {user.username} was suspended after the {relaxation_days}-day expiry relaxation period.",
            )
            log_action(
                actor=None,
                action="USER_SUSPENDED",
                target=user.full_name,
                target_type="USER",
                details=f"Automatically suspended after {relaxation_days}-day subscription relaxation period ended.",
            )
        if cfg.notify_email:
            try:
                send_system_email(
                    subject=f"[CloudPanel] User {user.username} suspended",
                    body=(
                        f"User {user.full_name} ({user.windows_username}) was suspended after the {relaxation_days}-day relaxation period.\n"
                        f"Subscription expired on {sub.valid_until:%Y-%m-%d %H:%M}. Renew from the panel to restore access."
                    ),
                    recipient=settings.ADMIN_EMAIL,
                )
            except Exception:
                log.exception("Email notification failed for expired user %s", user.username)
        if cfg.notify_whatsapp and user.phone:
            try:
                send_whatsapp_message(
                    user.phone,
                    f"CloudPanel: {user.username} was suspended after subscription expiry relaxation period.",
                )
            except Exception:
                log.exception("WhatsApp notification failed for expired user %s", user.username)
        log.info("Suspended %s after %s-day subscription relaxation period", user.username, relaxation_days)

    # Expiring soon includes the expiry date and the configured preceding days (default 7).
    warn_deadline = now + timedelta(days=notify_days)
    expiring = Subscription.objects.select_related("user").filter(
        status=Subscription.Status.ACTIVE,
        valid_until__gte=now,
        valid_until__lte=warn_deadline,
    )
    for sub in expiring:
        days_left = max((sub.valid_until.date() - now.date()).days, 0)
        _create_user_alert(
            sub.user,
            "EXPIRING_SOON",
            Alert.Severity.WARNING,
            f"User {sub.user.username} subscription expires in {days_left} day(s).",
            metric_value=days_left,
            threshold_value=settings.EXPIRY_NOTIFY_DAYS,
        )

    # ─── Daily WhatsApp Delivery for Expiry Notify & Relaxation Periods ───
    delivery_time_str = getattr(cfg, "expiry_daily_delivery_time", "09:00") or "09:00"
    try:
        parts = delivery_time_str.split(":")
        delivery_hour, delivery_minute = int(parts[0]), int(parts[1])
    except Exception:
        delivery_hour, delivery_minute = 9, 0

    is_delivery_time = (now.hour > delivery_hour) or (now.hour == delivery_hour and now.minute >= delivery_minute)
    today_str = now.date().isoformat()
    portal_url = getattr(settings, "BACKEND_URL", "http://localhost")

    # 1. During Expiry Notify Days
    if cfg.wa_enabled and getattr(cfg, "expiry_notify_wa_enabled", False) and is_delivery_time:
        wa_label = getattr(cfg, "expiry_notify_wa_template_label", "EXPIRY_NOTIFY") or "EXPIRY_NOTIFY"
        for sub in expiring:
            user = sub.user
            if not user.phone:
                continue
            cache_key = f"wa_expiry_sent:{user.id}:{today_str}"
            if not cache.get(cache_key):
                days_left = max((sub.valid_until.date() - now.date()).days, 0)
                try:
                    from apps.settings.services import send_whatsapp_by_label
                    send_whatsapp_by_label(
                        cfg=cfg,
                        phone=user.phone,
                        label=wa_label,
                        variables={
                            "field_1": user.full_name or user.username,
                            "field_2": str(days_left),
                            "field_3": sub.valid_until.strftime("%d/%m/%Y"),
                            "field_4": portal_url,
                        },
                        default_text=f"Dear {user.username}, your subscription expires in {days_left} day(s) on {sub.valid_until:%d/%m/%Y}. Renew to keep access: {portal_url}",
                    )
                    cache.set(cache_key, True, timeout=86400)
                    log.info("Sent daily expiry WhatsApp notice to %s (%s days left)", user.username, days_left)
                except Exception as ex:
                    log.exception("Failed to send daily expiry WhatsApp to %s: %s", user.username, ex)

    # 2. During Relaxation Days (between valid_until and grace_cutoff)
    if cfg.wa_enabled and getattr(cfg, "relaxation_wa_enabled", False) and is_delivery_time:
        wa_label = getattr(cfg, "relaxation_wa_template_label", "RELAXATION_REMINDER") or "RELAXATION_REMINDER"
        relaxation_subs = Subscription.objects.select_related("user").filter(
            status=Subscription.Status.EXPIRED,
            valid_until__lt=now,
            valid_until__gte=grace_cutoff,
            user__status=CloudUser.Status.EXPIRED,
        )
        for sub in relaxation_subs:
            user = sub.user
            if not user.phone:
                continue
            cache_key = f"wa_relaxation_sent:{user.id}:{today_str}"
            if not cache.get(cache_key):
                grace_end = sub.valid_until + timedelta(days=relaxation_days)
                relaxation_days_left = max((grace_end.date() - now.date()).days, 0)
                try:
                    from apps.settings.services import send_whatsapp_by_label
                    send_whatsapp_by_label(
                        cfg=cfg,
                        phone=user.phone,
                        label=wa_label,
                        variables={
                            "field_1": user.full_name or user.username,
                            "field_2": str(relaxation_days_left),
                            "field_3": grace_end.strftime("%d/%m/%Y"),
                            "field_4": portal_url,
                        },
                        default_text=f"Dear {user.username}, your subscription is expired. You have {relaxation_days_left} relaxation days remaining until suspension on {grace_end:%d/%m/%Y}. Renew now: {portal_url}",
                    )
                    cache.set(cache_key, True, timeout=86400)
                    log.info("Sent daily relaxation WhatsApp reminder to %s (%s days remaining)", user.username, relaxation_days_left)
                except Exception as ex:
                    log.exception("Failed to send daily relaxation WhatsApp to %s: %s", user.username, ex)
