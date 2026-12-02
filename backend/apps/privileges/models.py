import uuid

from django.db import models


class Privilege(models.Model):
    id   = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.OneToOneField(
        "users.CloudUser",
        on_delete=models.CASCADE,
        related_name="privileges",
    )

    rdp_access       = models.BooleanField(default=False)
    storage_quota_gb = models.PositiveIntegerField(default=50)
    ram_limit_gb     = models.PositiveIntegerField(default=4)
    max_connections  = models.PositiveSmallIntegerField(default=1)
    allowed_groups   = models.JSONField(default=list, blank=True)

    updated_at = models.DateTimeField(auto_now=True)
    updated_by = models.ForeignKey(
        "authentication.AdminUser",
        on_delete=models.SET_NULL,
        null=True, blank=True,
    )

    class Meta:
        db_table = "privileges"
        ordering = ["-updated_at"]

    def save(self, *args, **kwargs):
        if self.user_id and self.user.subscription_type == "RENTAL":
            self.rdp_access = False
            self.allowed_groups = []
        super().save(*args, **kwargs)

    def __str__(self) -> str:
        return f"Privileges for {self.user.username}"
