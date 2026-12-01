import uuid

from django.db import models


class PricingTier(models.Model):
    """Per-badge unit prices in INR (₹)."""
    class Badge(models.TextChoices):
        BASE = "BASE", "Base"
        BRONZE = "BRONZE", "Bronze"
        SILVER = "SILVER", "Silver"
        GOLD = "GOLD", "Gold"
        PLATINUM = "PLATINUM", "Platinum"
        DIAMOND = "DIAMOND", "Diamond"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    badge = models.CharField(max_length=20, choices=Badge.choices, unique=True)

    cpu_price_per_core = models.DecimalField(max_digits=12, decimal_places=2, default=0.00)
    ram_price_per_gb = models.DecimalField(max_digits=12, decimal_places=2, default=0.00)
    ssd_price_per_gb = models.DecimalField(max_digits=12, decimal_places=2, default=0.00)

    # Discount percentage for this specific tier
    discount_percentage = models.DecimalField(max_digits=5, decimal_places=2, default=0.00)

    is_active = models.BooleanField(default=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["badge"]
        db_table = "settings_pricing_tier"

    def __str__(self) -> str:
        return f"{self.get_badge_display()} Pricing"


class SystemSettings(models.Model):
    id = models.PositiveSmallIntegerField(primary_key=True, default=1, editable=False)

    # Global Billing Settings
    gst_rate = models.DecimalField(max_digits=5, decimal_places=2, default=18.00)
    maintenance_charge = models.DecimalField(max_digits=10, decimal_places=2, default=0.00)
    rental_base_price = models.DecimalField(max_digits=10, decimal_places=2, default=500.00)
    rental_server_ids = models.JSONField(default=list, blank=True)
    payment_config = models.JSONField(default=dict, blank=True)
    user_import_mapping = models.JSONField(default=dict, blank=True)
    # All resource rates are annual INR amounts; billing periods divide the annual subtotal.
    basic_cpu = models.DecimalField(max_digits=12, decimal_places=2, default=3000)
    basic_ram = models.DecimalField(max_digits=12, decimal_places=2, default=3000)
    basic_ssd = models.DecimalField(max_digits=12, decimal_places=2, default=360)
    cpu_price = models.DecimalField(max_digits=12, decimal_places=2, default=2956)
    ram_price1 = models.DecimalField(max_digits=12, decimal_places=2, default=792)
    ram_price2 = models.DecimalField(max_digits=12, decimal_places=2, default=2368)
    ssd_price = models.DecimalField(max_digits=12, decimal_places=2, default=188)
    add_monthly = models.DecimalField(max_digits=6, decimal_places=2, default=10)
    add_quarterly = models.DecimalField(max_digits=6, decimal_places=2, default=0)
    add_semiannual = models.DecimalField(max_digits=6, decimal_places=2, default=0)
    add_annual = models.DecimalField(max_digits=6, decimal_places=2, default=0)
    ram_cpu_ratio = models.PositiveSmallIntegerField(default=3)
    expiry_relaxation_days = models.PositiveIntegerField(default=3)
    expiry_notify_days = models.PositiveIntegerField(default=7)

    # ─── Expiry Notification via WhatsApp & Delivery Time ────
    expiry_notify_wa_enabled = models.BooleanField(default=False)
    expiry_notify_wa_template_label = models.CharField(max_length=64, blank=True, default="EXPIRY_NOTIFY")
    relaxation_wa_enabled = models.BooleanField(default=False)
    relaxation_wa_template_label = models.CharField(max_length=64, blank=True, default="RELAXATION_REMINDER")
    expiry_daily_delivery_time = models.CharField(max_length=5, default="09:00")

    # ─── WhatsApp Config ──────────────────────────────────────
    wa_enabled = models.BooleanField(default=False)
    wa_provider = models.CharField(max_length=50, default="wacrm")
    wa_api_url = models.URLField(max_length=512, blank=True, default="")
    wa_api_token = models.CharField(max_length=512, blank=True, default="")
    wa_vendor_uid = models.CharField(max_length=255, blank=True, default="")
    wa_phone_number_id = models.CharField(max_length=64, blank=True, default="")  # optional "from" number id
    wa_templates = models.JSONField(default=list, blank=True)
    otp_template_name = models.CharField(max_length=128, blank=True, default="")
    otp_template_language = models.CharField(max_length=16, blank=True, default="en")
    otp_template_category = models.CharField(
        max_length=32,
        choices=[("AUTHENTICATION", "Authentication")],
        default="AUTHENTICATION",
    )
    wa_notification_template_name = models.CharField(max_length=128, blank=True, default="")
    wa_notification_template_language = models.CharField(max_length=16, blank=True, default="en")

    # ─── SMTP Config ──────────────────────────────────────────
    smtp_host = models.CharField(max_length=255, blank=True, default="")
    smtp_port = models.PositiveIntegerField(default=587)
    smtp_username = models.CharField(max_length=255, blank=True, default="")
    smtp_password = models.CharField(max_length=255, blank=True, default="")
    smtp_use_tls = models.BooleanField(default=True)
    smtp_from_email = models.EmailField(blank=True, default="")
    smtp_from_name = models.CharField(max_length=120, default="CloudPanel")

    # ─── Security Policies ────────────────────────────────────
    login_rate_limit_per_minute = models.PositiveSmallIntegerField(default=5)
    session_timeout_minutes = models.PositiveIntegerField(default=60)
    max_login_attempts = models.PositiveIntegerField(default=5)
    lockout_minutes = models.PositiveIntegerField(default=15)
    password_min_length = models.PositiveIntegerField(default=8)
    force_password_change_days = models.PositiveIntegerField(default=90)

    # ─── Alert Thresholds (%) ─────────────────────────────────
    cpu_threshold = models.PositiveIntegerField(default=85)
    ram_threshold = models.PositiveIntegerField(default=90)
    disk_threshold = models.PositiveIntegerField(default=90)
    notify_email = models.BooleanField(default=True)
    notify_whatsapp = models.BooleanField(default=False)

    # ─── Database Backup ──────────────────────────────────────
    auto_backup_enabled = models.BooleanField(default=False)
    auto_backup_hour = models.PositiveSmallIntegerField(default=2)  # UTC
    auto_backup_frequency = models.CharField(
        max_length=16,
        choices=[("DAILY", "Daily"), ("WEEKLY", "Weekly"), ("MONTHLY", "Monthly")],
        default="DAILY",
    )
    auto_backup_weekday = models.PositiveSmallIntegerField(default=0)
    auto_backup_month_day = models.PositiveSmallIntegerField(default=1)
    retention_days = models.PositiveIntegerField(default=14)
    last_backup_at = models.DateTimeField(null=True, blank=True)
    last_server_backup_at = models.DateTimeField(null=True, blank=True)
    last_local_backup_at = models.DateTimeField(null=True, blank=True)
    last_remote_backup_at = models.DateTimeField(null=True, blank=True)
    remote_backup_enabled = models.BooleanField(default=False)
    remote_backup_protocol = models.CharField(
        max_length=8,
        choices=[("SFTP", "SFTP"), ("FTP", "FTP")],
        default="SFTP",
    )
    remote_backup_host = models.CharField(max_length=255, blank=True, default="")
    remote_backup_port = models.PositiveIntegerField(default=22)
    remote_backup_username = models.CharField(max_length=255, blank=True, default="")
    remote_backup_password = models.CharField(max_length=1024, blank=True, default="")
    remote_backup_path = models.CharField(max_length=512, blank=True, default="/")
    ftp_use_tls = models.BooleanField(default=True)
    sftp_host_key_fingerprint = models.CharField(max_length=64, blank=True, default="")

    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "settings_system"
        verbose_name_plural = "System Settings"

    def save(self, *args, **kwargs):
        self.pk = 1
        super().save(*args, **kwargs)

    def delete(self, *args, **kwargs):
        pass

    @classmethod
    def load(cls) -> "SystemSettings":
        try:
            obj, _ = cls.objects.get_or_create(pk=1)
            return obj
        except Exception:
            obj = cls(pk=1)
            obj._state.adding = False
            return obj
