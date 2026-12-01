import uuid
from django.db import models
from django.conf import settings

class OrderHistory(models.Model):
    class Duration(models.TextChoices):
        HOURLY = "HOURLY", "Hourly"
        DAILY = "DAILY", "Daily"
        MONTHLY = "MONTHLY", "Monthly"
        QUARTERLY = "QUARTERLY", "Quarterly"
        SEMIANNUAL = "SEMIANNUAL", "Semiannual"
        YEARLY = "YEARLY", "Yearly"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True)
    target_cloud_user = models.ForeignKey("users.CloudUser", on_delete=models.SET_NULL, null=True)
    
    order_type = models.CharField(max_length=50) # "VM_NEW", "RENTAL_NEW", "RENEWAL"
    billing_cycle = models.CharField(max_length=20, choices=Duration.choices, default=Duration.MONTHLY)
    
    # Financial breakdown
    base_amount = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    discount_amount = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    maintenance_amount = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    tax_amount = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    amount_inr = models.DecimalField(max_digits=10, decimal_places=2) # Final Total
    
    status = models.CharField(max_length=20, default="PENDING") # PENDING, SUCCESS, FAILED
    payment_method = models.CharField(max_length=20, blank=True, default="")
    payment_reference = models.CharField(max_length=255, blank=True, default="")
    resource_snapshot = models.JSONField(default=dict, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]
