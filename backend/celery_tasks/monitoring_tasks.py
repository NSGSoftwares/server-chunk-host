import logging

from celery import shared_task
from django.conf import settings

from apps.alerts.models import Alert
from apps.monitoring.models import ServerMetric
from apps.servers.models import Server
from apps.settings.models import SystemSettings  # 👈 Added SystemSettings import

log = logging.getLogger(__name__)


@shared_task(name="celery_tasks.monitoring_tasks.collect_metrics")
def collect_metrics() -> None:
    """Evaluate the latest metrics already pushed by each agent heartbeat."""

    # ─── Fetch live thresholds from DB (Fallback to settings.py) ─────
    try:
        cfg = SystemSettings.load()
        cpu_thresh = cfg.cpu_threshold
        ram_thresh = cfg.ram_threshold
        disk_thresh = cfg.disk_threshold
    except Exception:
        cpu_thresh = getattr(settings, "ALERT_CPU_THRESHOLD", 80)
        ram_thresh = getattr(settings, "ALERT_RAM_THRESHOLD", 85)
        disk_thresh = getattr(settings, "ALERT_DISK_THRESHOLD", 75)

    # ─── Threshold checks ────────────────────────────────────
    for server in Server.objects.filter(status="ONLINE"):
        metric = (
            ServerMetric.objects.filter(server=server)
            .order_by("-timestamp")
            .first()
        )
        if metric is None:
            continue
        checks: list[tuple[str, float, int]] = [
            ("HIGH_CPU", metric.cpu_percent, cpu_thresh),
            ("HIGH_RAM", metric.ram_percent, ram_thresh),
            ("HIGH_DISK", metric.disk_percent, disk_thresh),
        ]
        for alert_type, value, threshold in checks:
            if value >= threshold:
                severity = (
                    Alert.Severity.CRITICAL
                    if value >= threshold + 10
                    else Alert.Severity.WARNING
                )
                Alert.objects.create(
                    alert_type=alert_type,
                    severity=severity,
                    message=f"{server.name}: {alert_type.replace('_', ' ').title()}: {value:.1f}% (threshold {threshold}%)",
                    metric_value=value,
                    threshold_value=threshold,
                )


@shared_task(name="celery_tasks.monitoring_tasks.check_scheduled_server_shutdowns")
def check_scheduled_server_shutdowns() -> None:
    """Check for servers whose scheduled shutdown date-time or validity period has expired."""
    from django.utils import timezone
    from apps.servers.views import dispatch_server_shutdown

    now = timezone.now()
    due_servers = Server.objects.filter(
        shutdown_auto_enabled=True,
        shutdown_scheduled_at__lte=now,
    )
    for server in due_servers:
        log.info("Triggering scheduled shutdown for server %s (scheduled at %s)", server.name, server.shutdown_scheduled_at)
        try:
            dispatch_server_shutdown(
                server=server,
                reason=server.shutdown_reason or f"Automatic scheduled shutdown (validity completed at {server.shutdown_scheduled_at:%Y-%m-%d %H:%M})",
                delay_seconds=30,
            )
        except Exception:
            log.exception("Failed to execute scheduled shutdown for server %s", server.name)

