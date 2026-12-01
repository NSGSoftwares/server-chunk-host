import uuid
from django.db import models
from django.conf import settings

class Partner(models.Model):
    class Badge(models.TextChoices):
        BASE = "BASE", "Base"
        BRONZE = "BRONZE", "Bronze"
        SILVER = "SILVER", "Silver"
        GOLD = "GOLD", "Gold"
        PLATINUM = "PLATINUM", "Platinum"
        DIAMOND = "DIAMOND", "Diamond"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    account = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="partner_profile",
        null=True,
        blank=True,
    )
    name = models.CharField(max_length=255)
    company_name = models.CharField(max_length=255, blank=True, default="")
    email = models.EmailField()
    phone = models.CharField(max_length=20, blank=True, default="")
    
    # Cleaned Location & Tax Fields (Removed Aadhaar & DOB)
    country = models.CharField(max_length=100, blank=True, default="")
    state = models.CharField(max_length=100, blank=True, default="")
    district = models.CharField(max_length=100, blank=True, default="")
    locality = models.CharField(max_length=255, blank=True, default="")
    gst_no = models.CharField(max_length=50, blank=True, default="")
    
    badge = models.CharField(max_length=20, choices=Badge.choices, default=Badge.BASE)
    status = models.CharField(max_length=20, default="PENDING")
    notes = models.TextField(blank=True, default="")
    
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True, blank=True,
        related_name="created_partners",
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return self.name


class Reseller(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    account = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="reseller_profile",
        null=True,
        blank=True,
    )
    partner = models.ForeignKey(
        Partner, on_delete=models.CASCADE, related_name="resellers", null=True, blank=True
    )
    name = models.CharField(max_length=255)
    company_name = models.CharField(max_length=255, blank=True, default="")
    email = models.EmailField()
    phone = models.CharField(max_length=20, blank=True, default="")
    
    # Cleaned Location & Tax Fields
    country = models.CharField(max_length=100, blank=True, default="")
    state = models.CharField(max_length=100, blank=True, default="")
    district = models.CharField(max_length=100, blank=True, default="")
    locality = models.CharField(max_length=255, blank=True, default="")
    gst_no = models.CharField(max_length=50, blank=True, default="")

    status = models.CharField(max_length=20, default="PENDING")
    notes = models.TextField(blank=True, default="")
    
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True, blank=True,
        related_name="created_resellers",
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return self.name


class AccountPrivilege(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    account = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="privileges",
    )
    privilege = models.CharField(max_length=100)
    granted_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="granted_privileges",
    )
    granted_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "rbac_account_privileges"
        unique_together = ("account", "privilege")


class DelegatablePrivilege(models.Model):
    """
    Privileges that a Partner or Reseller is permitted to allocate to their own employees.
    Assigned by Super Admin (or privileged System Employee / parent Partner) during
    Partner/Reseller creation or privilege management.
    """
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    account = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="delegatable_privileges",
    )
    privilege = models.CharField(max_length=100)
    granted_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="granted_delegatable_privileges",
    )
    granted_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "rbac_delegatable_privileges"
        unique_together = ("account", "privilege")


class PrivilegeGroup(models.Model):
    """
    Named reusable bundles of privilege codes.
    Type indicates whether the group is for SYSTEM_EMPLOYEE, PARTNER, or RESELLER assignment.
    """
    class GroupType(models.TextChoices):
        SYSTEM_EMPLOYEE = "SYSTEM_EMPLOYEE", "System Employee"
        PARTNER = "PARTNER", "Partner"
        RESELLER = "RESELLER", "Reseller"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    name = models.CharField(max_length=128)
    description = models.TextField(blank=True, default="")
    type = models.CharField(max_length=16, choices=GroupType.choices, default=GroupType.SYSTEM_EMPLOYEE)
    privileges = models.JSONField(default=list)  # list of privilege codes
    created_by = models.ForeignKey(
        "authentication.AdminUser",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="created_privilege_groups",
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ("-created_at",)
        unique_together = (("name", "type"),)
        indexes = [
            models.Index(fields=["type"]),
            models.Index(fields=["-created_at"]),
        ]

    def __str__(self) -> str:
        return f"{self.name} ({self.type})"
