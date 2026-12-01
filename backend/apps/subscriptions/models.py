import uuid

from django.db import models
from django.utils import timezone


class Subscription(models.Model):
    class Type(models.TextChoices):
        VM = "VM", "Virtual Machine"
        RENTAL = "RENTAL", "Cloud Rental"

    class Status(models.TextChoices):
        ACTIVE = "ACTIVE", "Active"
        SUSPENDED = "SUSPENDED", "Suspended"
        EXPIRED = "EXPIRED", "Expired"
        CANCELLED = "CANCELLED", "Cancelled"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.OneToOneField(
        "users.CloudUser", on_delete=models.CASCADE, related_name="subscription"
    )

    type = models.CharField(max_length=20, choices=Type.choices, default=Type.VM)
    plan_name = models.CharField(max_length=100, blank=True, default="VM")

    # Hardware & pricing specs
    cpu_cores = models.IntegerField(default=2)
    ram_gb = models.IntegerField(default=4)
    storage_gb = models.IntegerField(default=50)
    max_connections = models.IntegerField(default=1)  # For Rental

    amount_inr = models.DecimalField(max_digits=10, decimal_places=2, default=0.00)
    price = models.DecimalField(max_digits=10, decimal_places=2, default=0.00)
    currency = models.CharField(max_length=10, default="INR")

    status = models.CharField(
        max_length=20, choices=Status.choices, default=Status.ACTIVE
    )
    valid_from = models.DateTimeField(default=timezone.now)
    valid_until = models.DateTimeField()

    auto_renew = models.BooleanField(default=False)
    renewed_at = models.DateTimeField(null=True, blank=True)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.type} - {self.user.username} ({self.status})"

    def save(self, *args, **kwargs):
        # Auto-sync type <-> plan_name and amount_inr <-> price
        if self.currency != "INR":
            self.currency = "INR"
            if kwargs.get("update_fields") is not None:
                kwargs["update_fields"] = set(kwargs["update_fields"]) | {"currency"}
        if not self.plan_name and self.type:
            self.plan_name = self.type
        if not self.type and self.plan_name:
            self.type = self.plan_name
        if self.amount_inr and not self.price:
            self.price = self.amount_inr
        elif self.price and not self.amount_inr:
            self.amount_inr = self.price

        super().save(*args, **kwargs)

    @property
    def days_remaining(self) -> int:
        if not self.valid_until:
            return 0
        val_until = self.valid_until.date() if hasattr(self.valid_until, 'date') else self.valid_until
        delta = val_until - timezone.now().date()
        return max(delta.days, 0)

    @property
    def is_expiring_soon(self) -> bool:
        notify_days = 7
        try:
            from apps.settings.models import SystemSettings
            notify_days = getattr(SystemSettings.load(), "expiry_notify_days", 7)
        except Exception:
            pass
        return self.status == self.Status.ACTIVE and 0 <= self.days_remaining <= notify_days
