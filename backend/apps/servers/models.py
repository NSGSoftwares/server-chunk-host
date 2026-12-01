import uuid

from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models
from django.utils.crypto import get_random_string


class Server(models.Model):
    # ============================================================
    # IDENTITY
    # ============================================================

    id = models.UUIDField(
        primary_key=True,
        default=uuid.uuid4,
        editable=False,
    )

    name = models.CharField(
        max_length=255,
    )

    group = models.CharField(
        max_length=255,
        null=True,
        blank=True,
    )

    hostname = models.CharField(
        max_length=255,
        null=True,
        blank=True,
    )

    agent_host = models.CharField(
        max_length=255,
        blank=True,
        default="",
    )

    ip_address = models.GenericIPAddressField(
        null=True,
        blank=True,
    )

    # Restricted operational metadata used for customer connection details.
    bm_machine = models.CharField(max_length=255, blank=True, default="")
    user_connection_host = models.CharField(max_length=255, blank=True, default="")
    user_connection_ip = models.GenericIPAddressField(null=True, blank=True)

    # ============================================================
    # AGENT CONNECTION
    # ============================================================

    port = models.PositiveIntegerField(
        default=8443,
        validators=[
            MinValueValidator(1),
            MaxValueValidator(65535),
        ],
    )

    use_https = models.BooleanField(
        default=False,
    )

    # ============================================================
    # OS INFORMATION
    # ============================================================

    os_family = models.CharField(
        max_length=50,
        default="windows",
    )

    os_version = models.CharField(
        max_length=100,
        null=True,
        blank=True,
    )

    kernel = models.CharField(
        max_length=100,
        null=True,
        blank=True,
    )

    arch = models.CharField(
        max_length=50,
        null=True,
        blank=True,
    )

    # ============================================================
    # AGENT / STATUS
    # ============================================================

    agent_version = models.CharField(
        max_length=50,
        null=True,
        blank=True,
    )

    status = models.CharField(
        max_length=20,
        default="UNREGISTERED",
    )

    last_seen_at = models.DateTimeField(
        null=True,
        blank=True,
    )

    registered_at = models.DateTimeField(
        auto_now_add=True,
    )

    notes = models.TextField(
        null=True,
        blank=True,
    )

    # ============================================================
    # AUTHENTICATION
    # ============================================================

    api_key = models.CharField(
        max_length=128,
        unique=True,
    )

    is_default = models.BooleanField(
        default=False,
    )

    # ============================================================
    # HARDWARE SNAPSHOT
    # ============================================================

    cpu_model = models.CharField(
        max_length=255,
        null=True,
        blank=True,
    )

    cpu_cores = models.IntegerField(
        null=True,
        blank=True,
    )

    cpu_mhz = models.FloatField(
        null=True,
        blank=True,
    )

    ram_total_mb = models.FloatField(
        null=True,
        blank=True,
    )

    swap_total_mb = models.FloatField(
        null=True,
        blank=True,
    )

    disk_total_gb = models.FloatField(
        null=True,
        blank=True,
    )

    # ============================================================
    # LIVE UTILIZATION
    # ============================================================

    cpu_percent = models.FloatField(
        null=True,
        blank=True,
    )

    ram_used_mb = models.FloatField(
        null=True,
        blank=True,
    )

    ram_percent = models.FloatField(
        null=True,
        blank=True,
    )

    swap_used_mb = models.FloatField(
        null=True,
        blank=True,
    )

    disk_used_gb = models.FloatField(
        null=True,
        blank=True,
    )

    disk_percent = models.FloatField(
        null=True,
        blank=True,
    )

    load_1 = models.FloatField(
        null=True,
        blank=True,
    )

    load_5 = models.FloatField(
        null=True,
        blank=True,
    )

    load_15 = models.FloatField(
        null=True,
        blank=True,
    )

    net_in_bps = models.FloatField(
        null=True,
        blank=True,
    )

    net_out_bps = models.FloatField(
        null=True,
        blank=True,
    )

    ping_latency_ms = models.FloatField(
        null=True,
        blank=True,
    )

    uptime_seconds = models.BigIntegerField(
        null=True,
        blank=True,
    )

    ssh_sessions = models.IntegerField(
        null=True,
        blank=True,
    )

    active_connections = models.IntegerField(
        null=True,
        blank=True,
    )

    # ============================================================
    # SCHEDULED SHUTDOWN / VALIDITY
    # ============================================================

    shutdown_scheduled_at = models.DateTimeField(
        null=True,
        blank=True,
    )

    shutdown_validity_days = models.PositiveIntegerField(
        null=True,
        blank=True,
    )

    shutdown_auto_enabled = models.BooleanField(
        default=False,
    )

    shutdown_reason = models.CharField(
        max_length=255,
        blank=True,
        default="",
    )

    # ============================================================
    # SAVE
    # ============================================================

    def save(self, *args, **kwargs):
        if not self.api_key:
            self.api_key = get_random_string(64)

        if not self.pk and not Server.objects.exists():
            self.is_default = True

        super().save(*args, **kwargs)

    def get_agent_host(self) -> str:
        return (self.agent_host or self.ip_address or self.hostname or "").strip()

    # ============================================================
    # STRING
    # ============================================================

    def __str__(self):
        if self.hostname:
            return f"{self.name} ({self.hostname})"

        if self.ip_address:
            return f"{self.name} ({self.ip_address})"

        return self.name
