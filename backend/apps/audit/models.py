import uuid

from django.conf import settings
from django.db   import models


class AuditLog(models.Model):
    class TargetType(models.TextChoices):
        USER         = "USER",         "User"
        SUBSCRIPTION = "SUBSCRIPTION", "Subscription"
        PRIVILEGE    = "PRIVILEGE",    "Privilege"
        SYSTEM       = "SYSTEM",       "System"

    id          = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    actor       = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True, blank=True,
        related_name="audit_logs",
    )
    action      = models.CharField(max_length=64, db_index=True)
    target      = models.CharField(max_length=128)
    target_type = models.CharField(
        max_length=20, choices=TargetType.choices, default=TargetType.SYSTEM,
    )
    details     = models.TextField(blank=True, default="")
    ip_address  = models.CharField(max_length=64,  blank=True, default="")
    user_agent  = models.CharField(max_length=255, blank=True, default="")
    created_at  = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        db_table = "audit_logs"
        ordering = ["-created_at"]
        indexes  = [
            models.Index(fields=["action"]),
            models.Index(fields=["-created_at"]),
        ]

    def __str__(self) -> str:
        return f"{self.action} — {self.target}"