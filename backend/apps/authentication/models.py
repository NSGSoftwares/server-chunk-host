import uuid
from django.contrib.auth.models import AbstractUser
from django.db import models
from django.utils import timezone


class AdminUser(AbstractUser):
    class Role(models.TextChoices):
        SUPER_ADMIN = "SUPER_ADMIN", "Super Admin"
        EMPLOYEE    = "EMPLOYEE", "Employee"
        PARTNER     = "PARTNER", "Partner"
        RESELLER    = "RESELLER", "Reseller"
        PENDING     = "PENDING", "Pending Role Assignment"

    role = models.CharField(max_length=20, choices=Role.choices, default=Role.PENDING)

    # Employee hierarchy: NULL/NULL = Super Admin's employee (system);
    # parent_partner set = Partner's employee; parent_reseller set = Reseller's employee.
    parent_partner = models.ForeignKey(
        "rbac.Partner",
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name="employees",
    )
    parent_reseller = models.ForeignKey(
        "rbac.Reseller",
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name="employees",
    )

    # Profile fields (common to all roles)
    phone = models.CharField(max_length=32, blank=True, default="")
    company_name = models.CharField(max_length=128, blank=True, default="")
    country = models.CharField(max_length=100, blank=True, default="")
    state = models.CharField(max_length=100, blank=True, default="")
    district = models.CharField(max_length=100, blank=True, default="")
    locality = models.CharField(max_length=255, blank=True, default="")
    gst_no = models.CharField(max_length=50, blank=True, default="")

    created_by = models.ForeignKey(
        "self", on_delete=models.SET_NULL, null=True, blank=True,
        related_name="created_accounts"
    )
    password_changed_at = models.DateTimeField(null=True, blank=True)

    USERNAME_FIELD = "username"
    REQUIRED_FIELDS = ["email"]

    class Meta:
        db_table = "admin_users"
        verbose_name = "Panel Account"
        verbose_name_plural = "Panel Accounts"

    def save(self, *args, **kwargs):
        # Guarantee non-null strings for database NOT NULL constraints
        if self.first_name is None:
            self.first_name = ""
        if self.last_name is None:
            self.last_name = ""
        super().save(*args, **kwargs)

    def set_password(self, raw_password):
        super().set_password(raw_password)
        self.password_changed_at = timezone.now()

    def __str__(self) -> str:
        return f"{self.username} ({self.role})"

    @property
    def is_super_admin(self) -> bool:
        return self.role == self.Role.SUPER_ADMIN or self.is_superuser

    @property
    def is_employee(self) -> bool:
        return self.role == self.Role.EMPLOYEE

    @property
    def is_partner(self) -> bool:
        return self.role == self.Role.PARTNER

    @property
    def is_reseller(self) -> bool:
        return self.role == self.Role.RESELLER

    @property
    def employer_type(self) -> str:
        """Return 'SYSTEM', 'PARTNER', 'RESELLER', or '' for non-employees."""
        if not self.is_employee:
            return ""
        if self.parent_reseller_id:
            return "RESELLER"
        if self.parent_partner_id:
            return "PARTNER"
        return "SYSTEM"

    def has_privilege(self, privilege_code: str) -> bool:
        if self.is_super_admin:
            return True
        if self.role in (self.Role.EMPLOYEE, self.Role.PARTNER, self.Role.RESELLER):
            return self.privileges.filter(privilege=privilege_code).exists()
        return False

    def privilege_codes(self) -> list[str]:
        """Return list of privilege codes this user has."""
        if self.is_super_admin:
            from apps.rbac.constants import ALL_PRIVILEGES
            return list(ALL_PRIVILEGES)
        if self.role in (self.Role.EMPLOYEE, self.Role.PARTNER, self.Role.RESELLER):
            try:
                return list(self.privileges.values_list("privilege", flat=True))
            except Exception:
                return []
        return []

    def delegatable_privilege_codes(self) -> list[str]:
        """Return list of privilege codes this Partner/Reseller can allocate to their employees."""
        if self.is_super_admin:
            from apps.rbac.constants import ALL_PRIVILEGES
            return list(ALL_PRIVILEGES)
        if self.role in (self.Role.PARTNER, self.Role.RESELLER):
            try:
                return list(self.delegatable_privileges.values_list("privilege", flat=True))
            except Exception:
                return []
        return []
