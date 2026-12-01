import uuid

from django.db import models


class Alert(models.Model):
    class Severity(models.TextChoices):
        INFO     = "INFO",     "Info"
        WARNING  = "WARNING",  "Warning"
        CRITICAL = "CRITICAL", "Critical"

    id              = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    alert_type      = models.CharField(max_length=64)
    severity        = models.CharField(max_length=20, choices=Severity.choices, default=Severity.INFO)
    message         = models.TextField()
    metric_value    = models.FloatField(default=0)
    threshold_value = models.FloatField(default=0)

    is_resolved = models.BooleanField(default=False, db_index=True)
    resolved_at = models.DateTimeField(null=True, blank=True)
    resolved_by = models.ForeignKey(
        "authentication.AdminUser",
        on_delete=models.SET_NULL,
        null=True, blank=True,
    )
    target_user = models.ForeignKey(
        "users.CloudUser",
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name="alerts",
    )
    created_at  = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        db_table = "alerts"
        ordering = ["-created_at"]

    def __str__(self) -> str:
        return f"[{self.severity}] {self.alert_type}"


class AlertThreshold(models.Model):
    id                 = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    metric_name        = models.CharField(max_length=64, unique=True)
    warning_threshold  = models.FloatField()
    critical_threshold = models.FloatField()
    is_active          = models.BooleanField(default=True)
    updated_at         = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "alert_thresholds"
