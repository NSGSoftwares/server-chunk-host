import uuid
from django.conf import settings
from django.db import models

class CloudUser(models.Model):
    class Status(models.TextChoices):
        PENDING = "PENDING", "Pending"
        ACTIVE = "ACTIVE", "Active"
        EXPIRED = "EXPIRED", "Expired"
        SUSPENDED = "SUSPENDED", "Suspended"
        DELETED = "DELETED", "Deleted"

    class SubscriptionType(models.TextChoices):
        VM = "VM", "Virtual Machine"
        RENTAL = "RENTAL", "Rental/Cloud User"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)

    # ── User Details ──
    first_name = models.CharField(max_length=128)
    last_name = models.CharField(max_length=128)
    email = models.EmailField(unique=True)

    # WhatsApp linked contact — stored as separate country code + local number
    phone_country_code = models.CharField(max_length=6, blank=True, default="+91")
    phone_number = models.CharField(max_length=20, blank=True, default="")

    # ── Login Credentials ──
    username = models.CharField(max_length=150, unique=True)
    windows_username = models.CharField(max_length=150, blank=True, default="")
    password_hash = models.CharField(max_length=255, blank=True, default="")

    # ── Subscription Type & Infrastructure ──
    subscription_type = models.CharField(
        max_length=20, choices=SubscriptionType.choices, null=True, blank=True
    )
    
    # Links user to physical server instance
    target_server = models.ForeignKey(
        'servers.Server', 
        on_delete=models.SET_NULL, 
        null=True, 
        blank=True, 
        related_name='cloud_users'
    )
    
    host_ip = models.CharField(max_length=100, blank=True, default="")
    bm_machine = models.CharField(max_length=100, blank=True, default="")

    # VM specific
    vm_name = models.CharField(max_length=100, blank=True, default="")
    description = models.TextField(blank=True, default="")

    # Rental specific
    server_name = models.CharField(max_length=100, blank=True, default="")
    rental_name = models.CharField(max_length=100, blank=True, default="")
    max_connections = models.PositiveIntegerField(null=True, blank=True)

    # ── Subscription Dates & Amount ──
    start_date = models.DateField(null=True, blank=True)
    end_date = models.DateField(null=True, blank=True)
    subscription_amount = models.DecimalField(
        max_digits=10, decimal_places=2, default=0
    )

    # ── Drive & Resource Allocation ──
    assigned_drive = models.CharField(max_length=10, blank=True, default="")
    cpu_cores = models.PositiveIntegerField(null=True, blank=True, default=None)
    ram_limit_gb = models.PositiveIntegerField(null=True, blank=True, default=None)
    storage_quota_gb = models.PositiveIntegerField(null=True, blank=True, default=None)

    # ── Account Options & Privileges ──
    user_must_change_password = models.BooleanField(null=True, blank=True, default=None)
    user_cannot_change_password = models.BooleanField(null=True, blank=True, default=None)
    password_never_expires = models.BooleanField(null=True, blank=True, default=None)
    is_disabled = models.BooleanField(null=True, blank=True, default=None)
    block_main_drive = models.BooleanField(null=True, blank=True, default=None)
    block_control_panel = models.BooleanField(null=True, blank=True, default=None)
    rdp_access = models.BooleanField(null=True, blank=True, default=None)

    # ── Ownership (RBAC) ──
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="created_cloud_users",
    )
    owner_partner = models.ForeignKey(
        "rbac.Partner",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="cloud_users",
    )
    owner_reseller = models.ForeignKey(
        "rbac.Reseller",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="cloud_users",
    )
    assigned_employee = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="assigned_cloud_users",
        limit_choices_to={"role": "EMPLOYEE"},
    )

    # ── Status & Meta ──
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.PENDING)
    notes = models.TextField(blank=True, default="")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["status"]),
            models.Index(fields=["subscription_type"]),
        ]

    def __str__(self):
        return f"{self.full_name} ({self.username})"

    @property
    def full_name(self) -> str:
        return f"{self.first_name} {self.last_name}".strip()

    @property
    def phone(self) -> str:
        if not self.phone_number:
            return ""
        cc = (self.phone_country_code or "").strip()
        return f"{cc} {self.phone_number}".strip()

    @property
    def effective_owner(self) -> str:
        if self.owner_reseller:
            return f"Reseller: {self.owner_reseller.name}"
        if self.owner_partner:
            return f"Partner: {self.owner_partner.name}"
        return "System (Direct)"

