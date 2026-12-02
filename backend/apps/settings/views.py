import io
import json
import logging
import os
import re
import secrets
import shutil
import subprocess
import tempfile
from datetime import date, datetime, time, timedelta
from decimal import Decimal, InvalidOperation
from pathlib import Path
from urllib.parse import urlsplit

from django.core.cache import cache
from django.core.exceptions import ValidationError as DjangoValidationError
from django.core.management import call_command
from django.db import transaction
from django.db.utils import IntegrityError
from django.http import FileResponse
from django.utils import timezone
from django.core.validators import validate_email
from rest_framework import permissions
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny
from rest_framework.response import Response

from apps.rbac.constants import Privilege

from .backup import sync_database_backup_schedule
from .models import PricingTier, SystemSettings
from .serializers import DatabaseSettingsSerializer
from .services import (
    WhatsAppGatewayError,
    normalize_phone,
    send_system_email,
    send_whatsapp_otp,
    send_whatsapp_text,
)

USER_IMPORT_FIELDS = [
    {"key": "subscription_type", "label": "Subscription Type", "required": True},
    {"key": "username", "label": "Username", "required": True},
    {"key": "email", "label": "Email", "required": True},
    {"key": "first_name", "label": "First Name", "required": False},
    {"key": "last_name", "label": "Last Name", "required": False},
    {"key": "phone_country_code", "label": "Phone Country Code", "required": False},
    {"key": "phone_number", "label": "Phone Number", "required": False},
    {"key": "windows_username", "label": "Windows Username", "required": False},
    {"key": "target_server", "label": "Target Server (ID or exact name)", "required": False},
    {"key": "vm_name", "label": "VM Name", "required": False},
    {"key": "description", "label": "Description", "required": False},
    {"key": "server_name", "label": "Server Name (Rental)", "required": False},
    {"key": "rental_name", "label": "Rental Name", "required": False},
    {"key": "max_connections", "label": "Max Connections", "required": False},
    {"key": "start_date", "label": "Subscription Start Date", "required": True},
    {"key": "end_date", "label": "Subscription End Date", "required": True},
    {"key": "subscription_amount", "label": "Subscription Amount (INR)", "required": False},
    {"key": "cpu_cores", "label": "CPU Cores", "required": False},
    {"key": "ram_limit_gb", "label": "RAM (GB)", "required": False},
    {"key": "storage_quota_gb", "label": "Storage (GB)", "required": False},
    {"key": "assigned_drive", "label": "Assigned Drive", "required": False},
    {"key": "status", "label": "Account Status", "required": False},
]
USER_IMPORT_FIELD_KEYS = {item["key"] for item in USER_IMPORT_FIELDS}
USER_IMPORT_MAX_BYTES = 10 * 1024 * 1024
USER_IMPORT_MAX_ROWS = 5000

log = logging.getLogger(__name__)

BADGES = ["BASE", "BRONZE", "SILVER", "GOLD", "PLATINUM", "DIAMOND"]
ACCESS_EXPORTER_DIRECTORY = Path(
    os.environ.get("ACCESS_EXPORTER_DIR", "/opt/access-exporter")
)


class _TemporaryDirectoryFile:
    def __init__(self, path: Path, temporary_directory: tempfile.TemporaryDirectory):
        self._file = path.open("rb")
        self._temporary_directory = temporary_directory

    def read(self, size: int = -1):
        return self._file.read(size)

    def close(self):
        try:
            self._file.close()
        finally:
            self._temporary_directory.cleanup()

    def __getattr__(self, name):
        return getattr(self._file, name)


def _dump_database_json(output):
    call_command(
        "dumpdata",
        format="json",
        stdout=output,
        indent=2,
        natural_foreign=True,
        natural_primary=True,
        exclude=["contenttypes", "auth.permission"],
    )


def _create_access_database(json_path: Path, access_path: Path):
    java = shutil.which("java")
    if not java:
        raise RuntimeError("Java is required to generate a Microsoft Access backup.")

    classpath = os.pathsep.join(
        [
            str(ACCESS_EXPORTER_DIRECTORY / "classes"),
            str(ACCESS_EXPORTER_DIRECTORY / "lib" / "*"),
        ]
    )
    try:
        result = subprocess.run(
            [
                java,
                "-cp",
                classpath,
                "com.servermanagement.backup.AccessExporter",
                str(json_path),
                str(access_path),
            ],
            check=False,
            capture_output=True,
            text=True,
            timeout=600,
        )
    except subprocess.TimeoutExpired as exc:
        raise RuntimeError("Microsoft Access backup generation timed out.") from exc

    if result.returncode:
        detail = (result.stderr or result.stdout).strip()
        raise RuntimeError(
            f"Microsoft Access backup generation failed: {detail[:1000]}"
        )
    if not access_path.is_file() or access_path.stat().st_size == 0:
        raise RuntimeError("Microsoft Access backup generation produced no file.")


def _ensure_pricing_rows() -> None:
    for badge in BADGES:
        PricingTier.objects.get_or_create(
            badge=badge,
            defaults={
                "cpu_price_per_core": Decimal("0"),
                "ram_price_per_gb": Decimal("0"),
                "ssd_price_per_gb": Decimal("0"),
                "is_active": badge == "BASE",
            },
        )


def _has_settings_privilege(user, *privileges: str) -> bool:
    if not user or not user.is_authenticated:
        return False
    if getattr(user, "is_super_admin", False) or getattr(user, "is_superuser", False):
        return True
    if getattr(user, "role", None) != "EMPLOYEE" or getattr(user, "employer_type", "") != "SYSTEM":
        return False
    return any(user.has_privilege(privilege) for privilege in privileges)


VARIABLE_SUGGESTIONS = {
    "OTP_AUTHENTICATION": [
        {"param": "field_1", "variable": "{{1}}", "description": "OTP Verification Code", "example": "123456"},
    ],
    "EXPIRY_NOTIFY": [
        {"param": "field_1", "variable": "{{1}}", "description": "Username / Customer Name", "example": "john_doe"},
        {"param": "field_2", "variable": "{{2}}", "description": "Days Left Before Expiry", "example": "5"},
        {"param": "field_3", "variable": "{{3}}", "description": "Subscription Expiry Date", "example": "2026-12-01"},
        {"param": "field_4", "variable": "{{4}}", "description": "Portal Renewal URL", "example": "https://portal.example.com"},
    ],
    "RELAXATION_REMINDER": [
        {"param": "field_1", "variable": "{{1}}", "description": "Username / Customer Name", "example": "john_doe"},
        {"param": "field_2", "variable": "{{2}}", "description": "Relaxation Days Remaining", "example": "2"},
        {"param": "field_3", "variable": "{{3}}", "description": "Final Suspension Date", "example": "2026-12-05"},
        {"param": "field_4", "variable": "{{4}}", "description": "Portal Renewal URL", "example": "https://portal.example.com"},
    ],
    "USER_SUSPENDED": [
        {"param": "field_1", "variable": "{{1}}", "description": "Username / Customer Name", "example": "john_doe"},
        {"param": "field_2", "variable": "{{2}}", "description": "Suspension Date", "example": "2026-12-06"},
        {"param": "field_3", "variable": "{{3}}", "description": "Support Contact / URL", "example": "support@example.com"},
    ],
    "SERVER_SHUTDOWN": [
        {"param": "field_1", "variable": "{{1}}", "description": "Server Name / Hostname", "example": "prod-server-01"},
        {"param": "field_2", "variable": "{{2}}", "description": "Scheduled Shutdown Time", "example": "2026-12-01 18:00"},
        {"param": "field_3", "variable": "{{3}}", "description": "Shutdown Reason", "example": "Routine Server Maintenance"},
    ],
    "WELCOME_USER": [
        {"param": "field_1", "variable": "{{1}}", "description": "Customer Name", "example": "John"},
        {"param": "field_2", "variable": "{{2}}", "description": "Portal Username", "example": "john_doe"},
        {"param": "field_3", "variable": "{{3}}", "description": "Portal Login URL", "example": "https://portal.example.com/login"},
    ],
    "CUSTOM": [
        {"param": "field_1", "variable": "{{1}}", "description": "Message Body / Content", "example": "Your server alert message"},
    ],
}

PRESET_TEMPLATE_LABELS = [
    {"label": "OTP_AUTHENTICATION", "title": "OTP / Authentication Verification"},
    {"label": "EXPIRY_NOTIFY", "title": "Subscription Expiry Notification"},
    {"label": "RELAXATION_REMINDER", "title": "Relaxation / Grace Period Reminder"},
    {"label": "USER_SUSPENDED", "title": "User Account Suspended"},
    {"label": "SERVER_SHUTDOWN", "title": "Server Shutdown Alert"},
    {"label": "WELCOME_USER", "title": "Welcome / New User Registration"},
    {"label": "CUSTOM", "title": "Custom / General Notification"},
]


def _forbidden_settings_response():
    return Response({"message": "You do not have permission to access these settings."}, status=403)


def _whatsapp_settings_payload(cfg: SystemSettings) -> dict:
    return {
        "api_url": cfg.wa_api_url,
        # Secrets are write-only. The client uses this flag to show whether a
        # token is already configured without ever receiving the token itself.
        "api_token": "",
        "api_token_configured": bool(cfg.wa_api_token),
        "vendor_uid": cfg.wa_vendor_uid,
        "phone_number_id": cfg.wa_phone_number_id,
        "templates": cfg.wa_templates or [],
        "otp_template_name": cfg.otp_template_name,
        "otp_template_language": cfg.otp_template_language,
        "otp_template_category": cfg.otp_template_category,
        "notification_template_name": cfg.wa_notification_template_name,
        "notification_template_language": cfg.wa_notification_template_language,
        "is_enabled": cfg.wa_enabled,
        "variable_suggestions": VARIABLE_SUGGESTIONS,
        "preset_labels": PRESET_TEMPLATE_LABELS,
    }


def _smtp_settings_payload(cfg: SystemSettings) -> dict:
    return {
        "host": cfg.smtp_host,
        "port": cfg.smtp_port,
        "username": cfg.smtp_username,
        "password": "",
        "password_configured": bool(cfg.smtp_password),
        "use_tls": cfg.smtp_use_tls,
        "from_email": cfg.smtp_from_email,
        "from_name": cfg.smtp_from_name,
    }


# ─── Pricing ────────────────────────────────────────────────
@api_view(["GET", "PUT"])
@permission_classes([permissions.IsAuthenticated])
def pricing_view(request):
    if not _has_settings_privilege(request.user, Privilege.MANAGE_PRICING):
        return _forbidden_settings_response()

    try:
        _ensure_pricing_rows()
    except Exception as e:
        log.warning("Pricing ensure rows warning: %s", e)

    sys = SystemSettings.load()

    if request.method == "GET":
        qs = PricingTier.objects.all()
        data = {
            "basic_cpu": float(sys.basic_cpu), "basic_ram": float(sys.basic_ram), "basic_ssd": float(sys.basic_ssd),
            "cpu_price": float(sys.cpu_price), "ram_price1": float(sys.ram_price1), "ram_price2": float(sys.ram_price2), "ssd_price": float(sys.ssd_price),
            "ram_cpu_ratio": int(sys.ram_cpu_ratio), "add_monthly": float(sys.add_monthly), "add_quarterly": float(sys.add_quarterly),
            "add_semiannual": float(sys.add_semiannual), "add_annual": float(sys.add_annual),
            "gst_rate": float(sys.gst_rate),
            "maintenance_charge": float(sys.maintenance_charge),
            "rental_base_price": float(getattr(sys, "rental_base_price", 500.0)),
            "expiry_relaxation_days": int(getattr(sys, "expiry_relaxation_days", 3)),
            "expiry_notify_days": int(getattr(sys, "expiry_notify_days", 7)),
            "expiry_notify_wa_enabled": bool(getattr(sys, "expiry_notify_wa_enabled", False)),
            "expiry_notify_wa_template_label": str(getattr(sys, "expiry_notify_wa_template_label", "EXPIRY_NOTIFY") or "EXPIRY_NOTIFY"),
            "relaxation_wa_enabled": bool(getattr(sys, "relaxation_wa_enabled", False)),
            "relaxation_wa_template_label": str(getattr(sys, "relaxation_wa_template_label", "RELAXATION_REMINDER") or "RELAXATION_REMINDER"),
            "expiry_daily_delivery_time": str(getattr(sys, "expiry_daily_delivery_time", "09:00") or "09:00"),
            "preset_labels": PRESET_TEMPLATE_LABELS,
            "configured_templates": sys.wa_templates or [],
            "tiers": [
                {
                    "id": str(t.id),
                    "badge": t.badge,
                    "cpu_price_per_core": float(t.cpu_price_per_core),
                    "ram_price_per_gb": float(t.ram_price_per_gb),
                    "ssd_price_per_gb": float(t.ssd_price_per_gb),
                    "discount_percentage": float(t.discount_percentage),
                    "is_active": t.is_active,
                } for t in qs
            ]
        }
        return Response(data)

    try:
        # Save Global Settings
        for key in ("basic_cpu", "basic_ram", "basic_ssd", "cpu_price", "ram_price1", "ram_price2", "ssd_price", "add_monthly", "add_quarterly", "add_semiannual", "add_annual"):
            if key in request.data:
                setattr(sys, key, Decimal(str(request.data[key])))
        if "ram_cpu_ratio" in request.data:
            sys.ram_cpu_ratio = max(1, int(request.data["ram_cpu_ratio"]))
        sys.gst_rate = Decimal(str(request.data.get("gst_rate", sys.gst_rate)))
        sys.maintenance_charge = Decimal(str(request.data.get("maintenance_charge", sys.maintenance_charge)))
        if "rental_base_price" in request.data:
            sys.rental_base_price = Decimal(str(request.data["rental_base_price"]))
        if "expiry_relaxation_days" in request.data:
            sys.expiry_relaxation_days = max(0, int(request.data["expiry_relaxation_days"]))
        if "expiry_notify_days" in request.data:
            sys.expiry_notify_days = max(1, int(request.data["expiry_notify_days"]))
        if "expiry_notify_wa_enabled" in request.data:
            sys.expiry_notify_wa_enabled = bool(request.data["expiry_notify_wa_enabled"])
        if "expiry_notify_wa_template_label" in request.data:
            sys.expiry_notify_wa_template_label = str(request.data["expiry_notify_wa_template_label"] or "").strip()
        if "relaxation_wa_enabled" in request.data:
            sys.relaxation_wa_enabled = bool(request.data["relaxation_wa_enabled"])
        if "relaxation_wa_template_label" in request.data:
            sys.relaxation_wa_template_label = str(request.data["relaxation_wa_template_label"] or "").strip()
        if "expiry_daily_delivery_time" in request.data:
            t_str = str(request.data["expiry_daily_delivery_time"] or "").strip()
            if re.match(r"^\d{1,2}:\d{2}$", t_str):
                sys.expiry_daily_delivery_time = t_str
        sys.save()

        # Save Tiers
        tiers_data = request.data.get("tiers", [])
        for item in tiers_data:
            badge = item.get("badge")
            if not badge:
                continue
            PricingTier.objects.update_or_create(
                badge=badge,
                defaults={
                    "cpu_price_per_core": Decimal(str(item.get("cpu_price_per_core", 0))),
                    "ram_price_per_gb": Decimal(str(item.get("ram_price_per_gb", 0))),
                    "ssd_price_per_gb": Decimal(str(item.get("ssd_price_per_gb", 0))),
                    "discount_percentage": Decimal(str(item.get("discount_percentage", 0))),
                    "is_active": bool(item.get("is_active", True)),
                },
            )

        # Return updated state
        qs = PricingTier.objects.all()
        return Response({
            "basic_cpu": float(sys.basic_cpu), "basic_ram": float(sys.basic_ram), "basic_ssd": float(sys.basic_ssd),
            "cpu_price": float(sys.cpu_price), "ram_price1": float(sys.ram_price1), "ram_price2": float(sys.ram_price2), "ssd_price": float(sys.ssd_price),
            "ram_cpu_ratio": int(sys.ram_cpu_ratio), "add_monthly": float(sys.add_monthly), "add_quarterly": float(sys.add_quarterly),
            "add_semiannual": float(sys.add_semiannual), "add_annual": float(sys.add_annual),
            "gst_rate": float(sys.gst_rate),
            "maintenance_charge": float(sys.maintenance_charge),
            "rental_base_price": float(sys.rental_base_price),
            "expiry_relaxation_days": int(sys.expiry_relaxation_days),
            "expiry_notify_days": int(sys.expiry_notify_days),
            "expiry_notify_wa_enabled": bool(sys.expiry_notify_wa_enabled),
            "expiry_notify_wa_template_label": str(sys.expiry_notify_wa_template_label),
            "relaxation_wa_enabled": bool(sys.relaxation_wa_enabled),
            "relaxation_wa_template_label": str(sys.relaxation_wa_template_label),
            "expiry_daily_delivery_time": str(sys.expiry_daily_delivery_time),
            "preset_labels": PRESET_TEMPLATE_LABELS,
            "configured_templates": sys.wa_templates or [],
            "tiers": [
                {
                    "id": str(t.id),
                    "badge": t.badge,
                    "cpu_price_per_core": float(t.cpu_price_per_core),
                    "ram_price_per_gb": float(t.ram_price_per_gb),
                    "ssd_price_per_gb": float(t.ssd_price_per_gb),
                    "discount_percentage": float(t.discount_percentage),
                    "is_active": t.is_active,
                } for t in qs
            ]
        })
    except Exception as e:
        log.exception("Pricing save error: %s", e)
        return Response({"message": f"Failed to save pricing: {str(e)}"}, status=500)


# ─── WhatsApp ───────────────────────────────────────────────
@api_view(["GET", "PUT"])
@permission_classes([permissions.IsAuthenticated])
def whatsapp_view(request):
    if not _has_settings_privilege(request.user, Privilege.MANAGE_WHATSAPP_SETTINGS):
        return _forbidden_settings_response()

    cfg = SystemSettings.load()
    if request.method == "GET":
        return Response(_whatsapp_settings_payload(cfg))

    try:
        data = request.data
        if "api_url" in data:
            cfg.wa_api_url = str(data["api_url"]).strip()
        if "api_token" in data and str(data["api_token"]).strip():
            cfg.wa_api_token = str(data["api_token"]).strip()
        if data.get("clear_api_token") is True:
            cfg.wa_api_token = ""
        if "vendor_uid" in data:
            cfg.wa_vendor_uid = str(data["vendor_uid"]).strip()
        if "phone_number_id" in data:
            cfg.wa_phone_number_id = str(data["phone_number_id"] or "").strip()
        if "otp_template_name" in data:
            cfg.otp_template_name = str(data["otp_template_name"] or "").strip()
        if "otp_template_language" in data:
            cfg.otp_template_language = str(data["otp_template_language"] or "").strip() or "en"
        if "otp_template_category" in data:
            category = str(data["otp_template_category"] or "").strip().upper()
            if category != "AUTHENTICATION":
                return Response(
                    {"message": "OTP template category must be AUTHENTICATION."},
                    status=400,
                )
            cfg.otp_template_category = category
        if "notification_template_name" in data:
            cfg.wa_notification_template_name = str(
                data["notification_template_name"] or ""
            ).strip()
        if "notification_template_language" in data:
            cfg.wa_notification_template_language = str(
                data["notification_template_language"] or ""
            ).strip() or "en"
        if "templates" in data or "wa_templates" in data:
            raw_templates = data.get("templates") if "templates" in data else data.get("wa_templates")
            if isinstance(raw_templates, list):
                cfg.wa_templates = raw_templates
                # If an OTP_AUTHENTICATION template is present, synchronize otp_template fields
                for t in raw_templates:
                    if isinstance(t, dict) and t.get("label") == "OTP_AUTHENTICATION" and t.get("name"):
                        cfg.otp_template_name = str(t["name"]).strip()
                        cfg.otp_template_language = str(t.get("language") or "en").strip()
                        cfg.otp_template_category = str(t.get("category") or "AUTHENTICATION").strip().upper()
                        break
        if "is_enabled" in data:
            cfg.wa_enabled = bool(data["is_enabled"])

        if cfg.wa_enabled:
            parsed_endpoint = urlsplit(cfg.wa_api_url)
            if parsed_endpoint.scheme not in {"http", "https"} or not parsed_endpoint.netloc:
                return Response({"message": "Enter a valid WhatsApp API endpoint URL."}, status=400)
            if not cfg.wa_api_token or not cfg.wa_vendor_uid:
                return Response({"message": "API token and Vendor UID are required when WhatsApp is enabled."}, status=400)
        cfg.save()
        return Response(_whatsapp_settings_payload(cfg))
    except Exception as e:
        log.exception("WhatsApp settings save error: %s", e)
        return Response({"message": f"Failed to save WhatsApp settings: {str(e)}"}, status=500)


# ─── WhatsApp test (OTP / message) ──────────────────────────
_PHONE_RE = re.compile(r"^\d{8,15}$")  # international format, digits only


def _mask_phone(phone: str) -> str:
    return f"+{'*' * max(0, len(phone) - 4)}{phone[-4:]}"


@api_view(["POST"])
@permission_classes([permissions.IsAuthenticated])
def whatsapp_test_view(request):
    """Send a test message or a test OTP using the SAVED WhatsApp settings.

    Works even while "Enable WhatsApp Notifications" is off, so the gateway can
    be verified before it is switched on.
    """
    if not _has_settings_privilege(request.user, Privilege.MANAGE_WHATSAPP_SETTINGS):
        return _forbidden_settings_response()

    cfg = SystemSettings.load()
    if not (cfg.wa_api_url and cfg.wa_api_token and cfg.wa_vendor_uid):
        return Response(
            {"message": "Save the API URL, API token and Vendor UID before testing."},
            status=400,
        )
    parsed = urlsplit(cfg.wa_api_url)
    if parsed.scheme not in {"http", "https"} or not parsed.netloc:
        return Response({"message": "The saved API URL is not a valid http(s) address."}, status=400)

    phone = normalize_phone(request.data.get("phone"))
    if not _PHONE_RE.match(phone):
        return Response(
            {"message": "Enter the number with country code, digits only (for example 919876543210)."},
            status=400,
        )

    kind = str(request.data.get("type") or "message")
    if kind not in {"message", "otp"}:
        return Response({"message": "type must be 'message' or 'otp'."}, status=400)

    # One test every 15 seconds per admin, so this cannot be used to spam a number.
    if not cache.add(f"wa-test:{request.user.pk}", 1, timeout=15):
        return Response({"message": "Please wait a few seconds before sending another test."}, status=429)

    try:
        if kind == "otp":
            code = f"{secrets.randbelow(1_000_000):06d}"  # test only: never stored or returned
            send_whatsapp_otp(cfg, phone, code)
        else:
            text = str(request.data.get("message") or "").strip()[:500] or (
                "CloudPanel WhatsApp test: your gateway is configured correctly."
            )
            send_whatsapp_text(cfg, phone, text)
    except WhatsAppGatewayError as exc:
        log.info("WhatsApp test (%s) to %s by user %s: failed", kind, _mask_phone(phone), request.user.pk)
        return Response({"message": f"WhatsApp test failed. {exc}"}, status=502)

    log.info("WhatsApp test (%s) to %s by user %s: ok", kind, _mask_phone(phone), request.user.pk)
    label = "test OTP" if kind == "otp" else "test message"
    msg = f"Sent the {label} to {_mask_phone(phone)}."
    return Response({"message": msg})


# ─── SMTP ───────────────────────────────────────────────────
@api_view(["GET", "PUT"])
@permission_classes([permissions.IsAuthenticated])
def smtp_view(request):
    if not _has_settings_privilege(request.user, Privilege.MANAGE_SMTP_SETTINGS):
        return _forbidden_settings_response()

    cfg = SystemSettings.load()
    if request.method == "GET":
        return Response(_smtp_settings_payload(cfg))

    try:
        data = request.data
        if "host" in data:
            cfg.smtp_host = data["host"]
        if "port" in data:
            port = int(data["port"])
            if not 1 <= port <= 65535:
                return Response({"message": "SMTP port must be between 1 and 65535."}, status=400)
            cfg.smtp_port = port
        if "username" in data:
            cfg.smtp_username = data["username"]
        if "password" in data and str(data["password"]).strip():
            cfg.smtp_password = str(data["password"])
        if data.get("clear_password") is True:
            cfg.smtp_password = ""
        if "use_tls" in data:
            cfg.smtp_use_tls = bool(data["use_tls"])
        if "from_email" in data:
            cfg.smtp_from_email = data["from_email"]
        if "from_name" in data:
            cfg.smtp_from_name = data["from_name"]
        cfg.save()
        return Response(_smtp_settings_payload(cfg))
    except Exception as e:
        log.exception("SMTP settings save error: %s", e)
        return Response({"message": f"Failed to save SMTP settings: {str(e)}"}, status=500)


@api_view(["POST"])
@permission_classes([permissions.IsAuthenticated])
def smtp_test_view(request):
    if not _has_settings_privilege(request.user, Privilege.MANAGE_SMTP_SETTINGS):
        return _forbidden_settings_response()

    to_email = (request.data.get("to_email") or "").strip()
    if not to_email:
        return Response({"message": "to_email is required"}, status=400)

    try:
        send_system_email(
            subject="[CloudPanel] SMTP test",
            body="CloudPanel SMTP settings are working.",
            recipient=to_email,
        )
        return Response({"message": f"Test email sent to {to_email}"})
    except Exception as exc:
        log.warning("SMTP test failed: %s", exc)
        return Response({"message": f"SMTP test failed: {exc}"}, status=502)


# ─── Security ───────────────────────────────────────────────
@api_view(["GET", "PUT"])
@permission_classes([permissions.IsAuthenticated])
def security_view(request):
    if not _has_settings_privilege(request.user, Privilege.MANAGE_SECURITY_SETTINGS):
        return _forbidden_settings_response()

    cfg = SystemSettings.load()
    if request.method == "GET":
        return Response({
            "login_rate_limit_per_minute": cfg.login_rate_limit_per_minute,
            "session_timeout_minutes": cfg.session_timeout_minutes,
            "max_login_attempts": cfg.max_login_attempts,
            "lockout_minutes": cfg.lockout_minutes,
            "password_min_length": cfg.password_min_length,
            "force_password_change_days": cfg.force_password_change_days,
        })

    try:
        data = request.data
        bounds = {
            "login_rate_limit_per_minute": (1, 120),
            "session_timeout_minutes": (5, 1440),
            "max_login_attempts": (1, 20),
            "lockout_minutes": (1, 1440),
            "password_min_length": (8, 128),
            "force_password_change_days": (0, 3650),
        }
        for field, (minimum, maximum) in bounds.items():
            if field in data:
                value = int(data[field])
                if not minimum <= value <= maximum:
                    return Response({"message": f"{field.replace('_', ' ').capitalize()} must be between {minimum} and {maximum}."}, status=400)
                setattr(cfg, field, value)
        cfg.save()
        return Response({
            "login_rate_limit_per_minute": cfg.login_rate_limit_per_minute,
            "session_timeout_minutes": cfg.session_timeout_minutes,
            "max_login_attempts": cfg.max_login_attempts,
            "lockout_minutes": cfg.lockout_minutes,
            "password_min_length": cfg.password_min_length,
            "force_password_change_days": cfg.force_password_change_days,
        })
    except Exception as e:
        log.exception("Security settings save error: %s", e)
        return Response({"message": f"Failed to save security settings: {str(e)}"}, status=500)


# ─── Alerts ─────────────────────────────────────────────────
@api_view(["GET", "PUT"])
@permission_classes([permissions.IsAuthenticated])
def alerts_view(request):
    if not _has_settings_privilege(
        request.user, Privilege.MANAGE_THRESHOLDS, Privilege.CONFIGURE_ALERT_CHANNELS
    ):
        return _forbidden_settings_response()

    cfg = SystemSettings.load()
    if request.method == "GET":
        return Response({
            "cpu_threshold": cfg.cpu_threshold,
            "ram_threshold": cfg.ram_threshold,
            "disk_threshold": cfg.disk_threshold,
            "notify_email": cfg.notify_email,
            "notify_whatsapp": cfg.notify_whatsapp,
        })

    try:
        data = request.data
        for field in ("cpu_threshold", "ram_threshold", "disk_threshold"):
            if field in data:
                value = int(data[field])
                if not 1 <= value <= 100:
                    return Response({"message": f"{field.replace('_', ' ').capitalize()} must be between 1 and 100."}, status=400)
                setattr(cfg, field, value)
        if "notify_email" in data:
            cfg.notify_email = bool(data["notify_email"])
        if "notify_whatsapp" in data:
            cfg.notify_whatsapp = bool(data["notify_whatsapp"])
        cfg.save()
        return Response({
            "cpu_threshold": cfg.cpu_threshold,
            "ram_threshold": cfg.ram_threshold,
            "disk_threshold": cfg.disk_threshold,
            "notify_email": cfg.notify_email,
            "notify_whatsapp": cfg.notify_whatsapp,
        })
    except Exception as e:
        log.exception("Alert thresholds save error: %s", e)
        return Response({"message": f"Failed to save alert thresholds: {str(e)}"}, status=500)


# ─── Database ───────────────────────────────────────────────
@api_view(["GET", "PUT"])
@permission_classes([permissions.IsAuthenticated])
def database_view(request):
    permitted = (
        _has_settings_privilege(request.user, Privilege.MANAGE_DATABASE)
        if request.method == "PUT"
        else _has_settings_privilege(request.user, Privilege.MANAGE_DATABASE, Privilege.BACKUP_DATABASE)
    )
    if not permitted:
        return _forbidden_settings_response()

    cfg = SystemSettings.load()
    if request.method == "GET":
        return Response(DatabaseSettingsSerializer(cfg).data)

    try:
        serializer = DatabaseSettingsSerializer(cfg, data=request.data, partial=True)
        if not serializer.is_valid():
            return Response(serializer.errors, status=400)
        with transaction.atomic():
            cfg = serializer.save()
            sync_database_backup_schedule(cfg)
        return Response(DatabaseSettingsSerializer(cfg).data)
    except Exception as e:
        log.exception("Database settings save error: %s", e)
        return Response({"message": f"Failed to save database settings: {str(e)}"}, status=500)


@api_view(["POST"])
@permission_classes([permissions.IsAuthenticated])
def database_backup_view(request):
    if not _has_settings_privilege(request.user, Privilege.BACKUP_DATABASE):
        return _forbidden_settings_response()

    try:
        from celery_tasks.database_tasks import run_database_backup

        task = run_database_backup.delay(automatic=False)
        return Response(
            {
                "message": "Database backup started.",
                "task_id": task.id,
            },
            status=202,
        )
    except Exception as e:
        log.exception("Database backup error: %s", e)
        return Response({"message": f"Failed to run backup: {str(e)}"}, status=500)


@api_view(["GET"])
@permission_classes([permissions.IsAuthenticated])
def database_backup_status_view(request, task_id):
    if not _has_settings_privilege(request.user, Privilege.BACKUP_DATABASE):
        return _forbidden_settings_response()

    from celery.result import AsyncResult

    from server.celery import app as celery_app

    task = AsyncResult(task_id, app=celery_app)
    if task.status == "SUCCESS":
        return Response({"status": task.status, "result": task.result})
    if task.status in {"FAILURE", "REVOKED"}:
        return Response(
            {"status": task.status, "message": "The database backup task did not complete."}
        )
    return Response({"status": task.status})


@api_view(["GET"])
@permission_classes([permissions.IsAuthenticated])
def database_local_backup_view(request):
    if not _has_settings_privilege(request.user, Privilege.BACKUP_DATABASE):
        return _forbidden_settings_response()

    backup_format = request.query_params.get("export_format", "json").strip().lower()
    if backup_format not in {"json", "accdb"}:
        return Response(
            {"message": "Backup format must be either 'json' or 'accdb'."},
            status=400,
        )

    backup_file = None
    text_stream = None
    temporary_directory = None
    try:
        if backup_format == "json":
            backup_file = tempfile.TemporaryFile(mode="w+b")
            text_stream = io.TextIOWrapper(backup_file, encoding="utf-8")
            _dump_database_json(text_stream)
            text_stream.flush()
            text_stream.detach()
            text_stream = None
            backup_file.seek(0)
            content_type = "application/json"
        else:
            temporary_directory = tempfile.TemporaryDirectory(
                prefix="database-access-backup-"
            )
            work_directory = Path(temporary_directory.name)
            json_path = work_directory / "cloudpanel.json"
            access_path = work_directory / "cloudpanel.accdb"
            with json_path.open("w", encoding="utf-8") as json_stream:
                _dump_database_json(json_stream)
            _create_access_database(json_path, access_path)
            backup_file = _TemporaryDirectoryFile(access_path, temporary_directory)
            temporary_directory = None
            content_type = "application/vnd.ms-access"

        backup_at = timezone.now()
        cfg = SystemSettings.load()
        cfg.last_local_backup_at = backup_at
        cfg.last_backup_at = backup_at
        cfg.save(
            update_fields=[
                "last_local_backup_at",
                "last_backup_at",
                "updated_at",
            ]
        )
        extension = "json" if backup_format == "json" else "accdb"
        filename = f"cloudpanel-{backup_at:%Y%m%dT%H%M%SZ}.{extension}"
        return FileResponse(
            backup_file,
            as_attachment=True,
            filename=filename,
            content_type=content_type,
        )
    except Exception as exc:
        if text_stream is not None:
            text_stream.close()
        if backup_file is not None:
            backup_file.close()
        if temporary_directory is not None:
            temporary_directory.cleanup()
        log.exception("Local %s database backup failed.", backup_format.upper())
        return Response(
            {
                "message": (
                    "Failed to generate the local Microsoft Access database backup."
                    if backup_format == "accdb"
                    else "Failed to generate the local JSON database backup."
                ),
                "detail": str(exc),
            },
            status=500,
        )


@api_view(["GET"])
@permission_classes([AllowAny])
def public_settings_view(request):
    """Public settings needed for unauthenticated UI (e.g. login/register pages)"""
    try:
        cfg = SystemSettings.load()
        return Response({
            "password_min_length": cfg.password_min_length,
            "wa_enabled": cfg.wa_enabled,
        })
    except Exception:
        return Response({
            "password_min_length": 8,
            "wa_enabled": False,
        })


@api_view(["GET"])
@permission_classes([permissions.IsAuthenticated])
def payment_info_view(request):
    """Return enabled payment instructions for authenticated checkout users."""
    cfg = SystemSettings.load().payment_config or {}
    methods = [method for method in cfg.get("methods", []) if method.get("enabled")]
    return Response({"methods": methods, "instructions": cfg.get("instructions", "")})


@api_view(["GET", "PUT"])
@permission_classes([permissions.IsAuthenticated])
def payment_settings_view(request):
    """Payment instructions are managed only by the Super Admin."""
    user = request.user
    if not (getattr(user, "is_super_admin", False) or getattr(user, "is_superuser", False)):
        return _forbidden_settings_response()
    cfg = SystemSettings.load()
    if request.method == "GET":
        return Response(cfg.payment_config or {"methods": [], "instructions": ""})
    methods = request.data.get("methods", [])
    if not isinstance(methods, list):
        return Response({"methods": "Expected a list of payment methods."}, status=400)
    allowed = {"UPI", "BANK", "OTHER"}
    seen = set()
    cleaned = []
    for item in methods:
        if not isinstance(item, dict) or item.get("code") not in allowed or item["code"] in seen:
            return Response({"methods": "Use each supported payment method once: UPI, BANK, OTHER."}, status=400)
        seen.add(item["code"])
        method = {"code": item["code"], "label": str(item.get("label") or item["code"])[:80], "enabled": bool(item.get("enabled"))}
        for key, limit in (("upi_id", 160), ("payee_name", 160), ("bank_name", 160), ("account_name", 160), ("account_number", 64), ("ifsc", 32), ("branch", 160), ("instructions", 1000)):
            method[key] = str(item.get(key) or "").strip()[:limit]
        if method["enabled"] and item["code"] == "UPI" and not method["upi_id"]:
            return Response({"methods": "UPI ID is required to enable UPI."}, status=400)
        if method["enabled"] and item["code"] == "BANK" and not all(method[k] for k in ("bank_name", "account_name", "account_number", "ifsc")):
            return Response({"methods": "Bank name, account name, account number, and IFSC are required to enable bank transfer."}, status=400)
        cleaned.append(method)
    instructions = str(request.data.get("instructions") or "").strip()[:2000]
    cfg.payment_config = {"methods": cleaned, "instructions": instructions}
    cfg.save(update_fields=["payment_config", "updated_at"])
    return Response(cfg.payment_config)


@api_view(["GET"])
@permission_classes([permissions.IsAuthenticated])
def pricing_quote_view(request):
    """Calculate a quote from a visible CloudUser's persisted resources."""
    from apps.rbac.constants import PartnerPrivilege, Privilege, ResellerPrivilege
    from apps.rbac.scoping import scope_cloud_users
    from apps.settings.services import calculate_price
    from apps.subscriptions.models import Subscription
    from apps.users.models import CloudUser

    actor = request.user
    role = getattr(actor, "role", "")
    if role == "SUPER_ADMIN" or getattr(actor, "is_super_admin", False) or getattr(actor, "is_superuser", False):
        allowed = True
    elif role == "EMPLOYEE" and getattr(actor, "employer_type", "") == "SYSTEM":
        allowed = actor.has_privilege(Privilege.MANAGE_PURCHASES)
    elif role == "EMPLOYEE" and getattr(actor, "employer_type", "") == "PARTNER":
        allowed = actor.has_privilege(PartnerPrivilege.PARTNER_MANAGE_PURCHASES)
    elif role == "EMPLOYEE" and getattr(actor, "employer_type", "") == "RESELLER":
        allowed = actor.has_privilege(ResellerPrivilege.RESELLER_MANAGE_PURCHASES)
    elif role == "PARTNER":
        allowed = actor.has_privilege(PartnerPrivilege.PARTNER_MANAGE_PURCHASES)
    elif role == "RESELLER":
        allowed = actor.has_privilege(ResellerPrivilege.RESELLER_MANAGE_PURCHASES)
    else:
        allowed = False
    if not allowed:
        return _forbidden_settings_response()

    user = scope_cloud_users(CloudUser.objects.select_related("target_server", "owner_partner", "subscription"), actor).filter(pk=request.query_params.get("user_id")).first()
    if not user:
        return Response({"detail": "User not found or not accessible."}, status=404)
    expected_type = request.query_params.get("type", "").upper()
    if user.subscription_type != expected_type or expected_type not in ("VM", "RENTAL"):
        return Response({"detail": "Selected user does not match the requested subscription type."}, status=400)
    try:
        subscription = user.subscription
    except Subscription.DoesNotExist:
        subscription = None
    cpu = user.cpu_cores or (subscription.cpu_cores if subscription else None)
    ram = user.ram_limit_gb or (subscription.ram_gb if subscription else None)
    ssd = user.storage_quota_gb or (subscription.storage_gb if subscription else None)
    if expected_type == "VM" and user.target_server:
        from apps.users.serializers import resolve_vm_server_specs
        specs = resolve_vm_server_specs(user.target_server)
        cpu = specs["cpu_cores"] or cpu
        ram = specs["ram_limit_gb"] or ram
        ssd = specs["storage_quota_gb"] if specs["storage_quota_gb"] is not None else ssd
    if not cpu or not ram or not ssd:
        return Response({"detail": "The selected user is missing saved CPU, RAM, or storage values."}, status=400)
    duration = request.query_params.get("duration", "YEARLY").upper()
    if duration not in {"MONTHLY", "QUARTERLY", "SEMIANNUAL", "YEARLY"}:
        return Response({"detail": "Unsupported billing cycle."}, status=400)
    badge = getattr(user.owner_partner, "badge", "BASE") if user.owner_partner_id else "BASE"
    quote = calculate_price(cpu, ram, ssd, badge, duration)
    return Response({"user_id": str(user.pk), "type": expected_type, "cpu": cpu, "ram": ram, "ssd": ssd, "badge": badge, **quote})


@api_view(["GET", "PUT"])
@permission_classes([permissions.IsAuthenticated])
def rental_settings_view(request):
    if not _has_settings_privilege(request.user, Privilege.MANAGE_PRICING):
        return _forbidden_settings_response()

    cfg = SystemSettings.load()
    if request.method == "GET":
        return Response({
            "rental_base_price": float(cfg.rental_base_price),
            "rental_server_ids": cfg.rental_server_ids or []
        })

    try:
        data = request.data
        if "rental_base_price" in data:
            cfg.rental_base_price = Decimal(str(data["rental_base_price"]))
        if "rental_server_ids" in data:
            cfg.rental_server_ids = data["rental_server_ids"]
        cfg.save()
        return Response({
            "rental_base_price": float(cfg.rental_base_price),
            "rental_server_ids": cfg.rental_server_ids or []
        })
    except Exception as e:
        log.exception("Rental settings save error: %s", e)
        return Response({"message": f"Failed to save rental settings: {str(e)}"}, status=500)


def _is_super_admin(user):
    return bool(user and (
        getattr(user, "is_super_admin", False)
        or getattr(user, "is_superuser", False)
        or getattr(user, "role", "") == "SUPER_ADMIN"
    ))


def _import_forbidden(request):
    return None if _is_super_admin(request.user) else _forbidden_settings_response()


def _uploaded_import_file(request):
    uploaded = request.FILES.get("file")
    if not uploaded:
        raise ValueError("Choose a JSON or Microsoft Access file first.")
    if uploaded.size > USER_IMPORT_MAX_BYTES:
        raise ValueError("Import files must be 10 MB or smaller.")
    extension = Path(uploaded.name).suffix.lower()
    if extension not in {".json", ".accdb", ".mdb"}:
        raise ValueError("Supported formats are JSON, .accdb, and .mdb.")
    payload = uploaded.read(USER_IMPORT_MAX_BYTES + 1)
    if len(payload) > USER_IMPORT_MAX_BYTES:
        raise ValueError("Import files must be 10 MB or smaller.")
    return extension, payload


def _access_user_file(command, payload, extension, *args):
    with tempfile.TemporaryDirectory(prefix="user-import-access-") as tmp:
        source = Path(tmp) / f"source{extension}"
        output = Path(tmp) / "result.json"
        source.write_bytes(payload)
        java = shutil.which("java")
        if not java:
            raise RuntimeError("Java is not available for Microsoft Access file processing.")
        classpath = os.pathsep.join([
            str(ACCESS_EXPORTER_DIRECTORY / "classes"),
            str(ACCESS_EXPORTER_DIRECTORY / "lib" / "*"),
        ])
        try:
            result = subprocess.run(
                [java, "-cp", classpath, "com.servermanagement.backup.AccessUserFile", command,
                 str(source), *args, str(output)],
                check=False, capture_output=True, text=True, timeout=120,
            )
        except subprocess.TimeoutExpired as exc:
            raise RuntimeError("Microsoft Access file processing timed out.") from exc
        if result.returncode:
            detail = (result.stderr or result.stdout).strip()
            raise ValueError(f"Could not read the Access file: {detail[:500]}")
        return json.loads(output.read_text(encoding="utf-8"))


def _parse_json_user_rows(payload):
    try:
        parsed = json.loads(payload.decode("utf-8-sig"))
    except (UnicodeDecodeError, json.JSONDecodeError) as exc:
        raise ValueError("The JSON file is invalid or is not UTF-8 encoded.") from exc
    if isinstance(parsed, dict):
        parsed = parsed.get("rows")
    if not isinstance(parsed, list):
        raise ValueError("JSON imports must contain an array of user records or an object with a rows array.")
    # Accept a CloudPanel/Django JSON backup as well as flat mapped JSON rows.
    if parsed and isinstance(parsed[0], dict) and "model" in parsed[0] and "fields" in parsed[0]:
        parsed = [
            {**row.get("fields", {}), "id": row.get("pk")}
            for row in parsed
            if isinstance(row.get("model"), str)
            and row.get("model", "").lower() == "users.clouduser"
            and isinstance(row.get("fields"), dict)
        ]
    if len(parsed) > USER_IMPORT_MAX_ROWS:
        raise ValueError(f"Imports are limited to {USER_IMPORT_MAX_ROWS:,} rows per file.")
    if any(not isinstance(row, dict) for row in parsed):
        raise ValueError("Each JSON user record must be an object of field values.")
    return parsed


def _safe_user_import_preview(rows):
    sensitive_fragments = ("password", "secret", "token", "api_key")
    internal_fields = {"host_ip", "bm_machine", "agent_host", "user_connection_host", "user_connection_ip"}
    safe_rows = []
    for row in rows[:5]:
        safe_rows.append({
            key: value for key, value in row.items()
            if key.lower() not in internal_fields
            and not any(fragment in key.lower() for fragment in sensitive_fragments)
        })
    return safe_rows


def _user_import_rows(extension, payload, table_name=""):
    if extension == ".json":
        rows = _parse_json_user_rows(payload)
        columns = list(dict.fromkeys(key for row in rows[:100] for key in row.keys()))
        return rows, columns
    if not table_name:
        raise ValueError("Select an Access table before importing.")
    rows = _access_user_file("extract", payload, extension, table_name)
    if len(rows) > USER_IMPORT_MAX_ROWS:
        raise ValueError(f"Imports are limited to {USER_IMPORT_MAX_ROWS:,} rows per file.")
    columns = list(rows[0].keys()) if rows else []
    return rows, columns


@api_view(["GET", "PUT"])
@permission_classes([permissions.IsAuthenticated])
def database_user_import_mapping_view(request):
    denied = _import_forbidden(request)
    if denied:
        return denied
    cfg = SystemSettings.load()
    if request.method == "GET":
        return Response({"fields": USER_IMPORT_FIELDS, "mapping": cfg.user_import_mapping or {}})
    mapping = request.data.get("mapping", {})
    if not isinstance(mapping, dict):
        return Response({"detail": "Mapping must be an object of destination fields and source columns."}, status=400)
    unknown = set(mapping) - USER_IMPORT_FIELD_KEYS
    if unknown:
        return Response({"detail": f"Unsupported destination field(s): {', '.join(sorted(unknown))}."}, status=400)
    normalized = {}
    for key, source in mapping.items():
        if source is None or source == "":
            continue
        if not isinstance(source, str) or len(source) > 128:
            return Response({"detail": f"Invalid source column for {key}."}, status=400)
        normalized[key] = source
    cfg.user_import_mapping = normalized
    cfg.save(update_fields=["user_import_mapping", "updated_at"])
    return Response({"fields": USER_IMPORT_FIELDS, "mapping": normalized})


@api_view(["POST"])
@permission_classes([permissions.IsAuthenticated])
def database_user_import_preview_view(request):
    denied = _import_forbidden(request)
    if denied:
        return denied
    try:
        extension, payload = _uploaded_import_file(request)
        if extension == ".json":
            rows, columns = _user_import_rows(extension, payload)
            return Response({"format": "json", "columns": columns, "rows": _safe_user_import_preview(rows), "row_count": len(rows)})
        result = _access_user_file("inspect", payload, extension)
        tables = result.get("tables", [])
        selected = request.data.get("table_name")
        if selected:
            rows, columns = _user_import_rows(extension, payload, selected)
            return Response({"format": "access", "tables": tables, "table_name": selected,
                             "columns": columns, "rows": _safe_user_import_preview(rows), "row_count": len(rows)})
        return Response({"format": "access", "tables": tables})
    except (ValueError, RuntimeError) as exc:
        return Response({"detail": str(exc)}, status=400)


@api_view(["POST"])
@permission_classes([permissions.IsAuthenticated])
def database_user_import_view(request):
    denied = _import_forbidden(request)
    if denied:
        return denied
    try:
        extension, payload = _uploaded_import_file(request)
        rows, _columns = _user_import_rows(extension, payload, request.data.get("table_name", ""))
    except (ValueError, RuntimeError) as exc:
        return Response({"detail": str(exc)}, status=400)
    if not rows:
        return Response({"detail": "The selected file or table contains no user rows."}, status=400)

    mapping = SystemSettings.load().user_import_mapping or {}
    default_server_id = request.data.get("default_server_id") or ""
    from apps.servers.models import Server
    from apps.subscriptions.models import Subscription
    from apps.users.models import CloudUser
    from django.utils import timezone

    def mapped(row, key):
        source = mapping.get(key, key)
        value = row.get(source) if source else None
        return "" if value is None else str(value).strip()

    def resolve_server(value):
        candidate = value or default_server_id
        if not candidate:
            raise ValueError("Map a target server column or choose a default server.")
        try:
            server = Server.objects.filter(pk=candidate).first()
        except (ValueError, TypeError, DjangoValidationError):
            server = None
        if server is None:
            server = Server.objects.filter(name__iexact=candidate).first()
        if server is None:
            raise ValueError(f"Target server '{candidate}' was not found. Use its exact name or ID.")
        return server

    def parse_date(value, field):
        try:
            return date.fromisoformat(value[:10])
        except (TypeError, ValueError):
            raise ValueError(f"{field} must use YYYY-MM-DD format.")

    def parse_int(value, field, default, minimum=0):
        if value == "":
            return default
        try:
            numeric = Decimal(value)
            if not numeric.is_finite() or numeric != numeric.to_integral_value():
                raise ValueError
            result = int(numeric)
        except (InvalidOperation, TypeError, ValueError):
            raise ValueError(f"{field} must be a whole number.")
        if result < minimum:
            raise ValueError(f"{field} must be at least {minimum}.")
        if result > 2_147_483_647:
            raise ValueError(f"{field} is above the supported limit.")
        return result

    created = skipped = 0
    errors = []
    for index, row in enumerate(rows, start=1):
        try:
            kind = mapped(row, "subscription_type").upper()
            kind = {"CLOUD": "RENTAL", "SHARED": "RENTAL"}.get(kind, kind)
            if kind not in {"VM", "RENTAL"}:
                raise ValueError("Subscription Type must be VM or RENTAL.")
            username = mapped(row, "username")
            email = mapped(row, "email").lower()
            if not username or not email:
                raise ValueError("Username and email are required.")
            if len(username) > 150 or len(email) > 254:
                raise ValueError("Username or email exceeds the supported length.")
            try:
                validate_email(email)
            except DjangoValidationError:
                raise ValueError("Email must be valid.")
            if CloudUser.objects.filter(username__iexact=username).exists():
                skipped += 1
                errors.append({"row": index, "username": username, "message": "Username already exists; row skipped."})
                continue
            if CloudUser.objects.filter(email__iexact=email).exists():
                skipped += 1
                errors.append({"row": index, "username": username, "message": "Email already exists; row skipped."})
                continue
            server = resolve_server(mapped(row, "target_server"))
            starts = parse_date(mapped(row, "start_date"), "Start date")
            ends = parse_date(mapped(row, "end_date"), "End date")
            if ends < starts:
                raise ValueError("End date must be on or after start date.")
            amount_text = mapped(row, "subscription_amount")
            try:
                amount = Decimal(amount_text or "0").quantize(Decimal("0.01"))
            except InvalidOperation:
                raise ValueError("Subscription Amount must be a valid number.")
            if not amount.is_finite() or amount < 0:
                raise ValueError("Subscription Amount cannot be negative.")
            status_value = mapped(row, "status").upper() or "ACTIVE"
            if status_value not in {"ACTIVE", "PENDING", "EXPIRED", "SUSPENDED"}:
                raise ValueError("Status must be ACTIVE, PENDING, EXPIRED, or SUSPENDED.")
            if status_value == "ACTIVE" and ends < timezone.localdate():
                status_value = "EXPIRED"
            elif status_value == "ACTIVE" and starts > timezone.localdate():
                status_value = "PENDING"
            server_cpu = getattr(server, "cpu_cores", None) or 1
            server_ram_mb = getattr(server, "ram_total_mb", None) or 0
            server_ram = max(1, round(server_ram_mb / 1024)) if server_ram_mb else 1
            server_disk = getattr(server, "disk_total_gb", None) or 1
            cpu = parse_int(mapped(row, "cpu_cores"), "CPU cores", server_cpu, 1)
            ram = parse_int(mapped(row, "ram_limit_gb"), "RAM", server_ram, 1)
            storage = parse_int(mapped(row, "storage_quota_gb"), "Storage", round(server_disk), 1)
            connections = parse_int(mapped(row, "max_connections"), "Max connections", 1, 1)
            first_name = mapped(row, "first_name") or username
            last_name = mapped(row, "last_name")
            drive = mapped(row, "assigned_drive").upper() or "C:"
            if not drive.endswith(":"):
                drive = drive.rstrip(":\\/") + ":"
            phone_cc = mapped(row, "phone_country_code") or "+91"
            phone = mapped(row, "phone_number")
            full_phone = re.sub(r"\D", "", phone)
            if len(full_phone) > 20 or len(phone_cc) > 6:
                raise ValueError("Phone number or country code exceeds the supported length.")
            vm_name = mapped(row, "vm_name") or username
            rental_name = mapped(row, "rental_name") or username
            server_name = mapped(row, "server_name") or server.name
            windows_username = mapped(row, "windows_username") or username
            if len(first_name) > 128 or len(last_name) > 128 or len(windows_username) > 150:
                raise ValueError("A name or Windows username exceeds the supported length.")
            if len(vm_name) > 100 or len(rental_name) > 100 or len(server_name) > 100:
                raise ValueError("VM, Rental, or Server name exceeds the supported 100 character limit.")
            if len(drive) > 10:
                raise ValueError("Assigned Drive exceeds the supported length.")
            if amount > Decimal("99999999.99"):
                raise ValueError("Subscription Amount exceeds the supported limit.")

            conflicting = server.cloud_users.exclude(status="DELETED")
            if kind == "VM" and conflicting.exists():
                raise ValueError(f"Server '{server.name}' already has an assigned user; VM imports require a dedicated server.")
            if kind == "RENTAL" and conflicting.filter(subscription_type="VM").exists():
                raise ValueError(f"Server '{server.name}' is reserved for a VM user and cannot accept Rental users.")

            with transaction.atomic():
                user = CloudUser.objects.create(
                    first_name=first_name,
                    last_name=last_name,
                    email=email,
                    phone_country_code=phone_cc,
                    phone_number=full_phone,
                    username=username,
                    windows_username=windows_username,
                    password_hash="",
                    subscription_type=kind,
                    target_server=server,
                    host_ip=(server.user_connection_ip or server.user_connection_host or server.ip_address or server.hostname or ""),
                    bm_machine=server.bm_machine or "",
                    vm_name=vm_name if kind == "VM" else "",
                    description=mapped(row, "description"),
                    server_name=server_name if kind == "RENTAL" else "",
                    rental_name=rental_name if kind == "RENTAL" else "",
                    max_connections=None if kind == "VM" else connections,
                    start_date=starts,
                    end_date=ends,
                    subscription_amount=amount,
                    assigned_drive=drive,
                    cpu_cores=cpu,
                    ram_limit_gb=ram,
                    storage_quota_gb=storage,
                    status=status_value,
                    created_by=request.user,
                    rdp_access=kind != "RENTAL",
                    block_main_drive=kind == "RENTAL",
                    block_control_panel=kind == "RENTAL",
                )
                valid_from = timezone.make_aware(datetime.combine(starts, time.min))
                valid_until = timezone.make_aware(datetime.combine(ends, time.max))
                Subscription.objects.create(
                    user=user,
                    type=kind,
                    plan_name="VM" if kind == "VM" else "RENTAL",
                    cpu_cores=cpu,
                    ram_gb=ram,
                    storage_gb=storage,
                    max_connections=0 if kind == "VM" else connections,
                    amount_inr=amount,
                    price=amount,
                    status=status_value if status_value in {"ACTIVE", "SUSPENDED", "EXPIRED"} else "SUSPENDED",
                    valid_from=valid_from,
                    valid_until=valid_until,
                )
            created += 1
        except (ValueError, IntegrityError) as exc:
            skipped += 1
            errors.append({"row": index, "username": mapped(row, "username"), "message": str(exc)[:300]})

    return Response({"created": created, "skipped": skipped, "total": len(rows), "errors": errors[:200]})


@api_view(["GET"])
@permission_classes([permissions.IsAuthenticated])
def database_user_import_template_view(request):
    denied = _import_forbidden(request)
    if denied:
        return denied
    # `format` is DRF's reserved renderer override query parameter. Use a
    # distinct name so `accdb` is handled by this view rather than 404ing.
    template_format = request.query_params.get("template_format", "json").lower()
    if template_format == "json":
        sample_start = timezone.localdate()
        sample_end = sample_start + timedelta(days=365)
        rows = [
            {"subscription_type": "VM", "username": "existing_vm_user", "email": "vm@example.com", "first_name": "Existing", "last_name": "VM", "target_server": "", "vm_name": "Existing VM", "start_date": sample_start.isoformat(), "end_date": sample_end.isoformat(), "subscription_amount": "0.00", "status": "ACTIVE"},
            {"subscription_type": "RENTAL", "username": "existing_rental_user", "email": "rental@example.com", "first_name": "Existing", "last_name": "Rental", "target_server": "", "server_name": "Existing Server", "rental_name": "Existing Rental", "max_connections": 1, "start_date": sample_start.isoformat(), "end_date": sample_end.isoformat(), "subscription_amount": "0.00", "status": "ACTIVE"},
        ]
        return Response(rows, content_type="application/json", headers={"Content-Disposition": 'attachment; filename="cloudpanel-user-import-template.json"'})
    if template_format != "accdb":
        return Response({"detail": "Template format must be json or accdb."}, status=400)
    temporary_directory = tempfile.TemporaryDirectory(prefix="user-import-template-")
    output = Path(temporary_directory.name) / "cloudpanel-user-import-template.accdb"
    try:
        java = shutil.which("java")
        if not java:
            raise RuntimeError("Java is not available for Microsoft Access file processing.")
        classpath = os.pathsep.join([
            str(ACCESS_EXPORTER_DIRECTORY / "classes"),
            str(ACCESS_EXPORTER_DIRECTORY / "lib" / "*"),
        ])
        result = subprocess.run(
            [java, "-cp", classpath, "com.servermanagement.backup.AccessUserFile", "template", str(output)],
            check=False, capture_output=True, text=True, timeout=120,
        )
        if result.returncode:
            raise RuntimeError((result.stderr or result.stdout).strip()[:500])
        if not output.is_file():
            raise RuntimeError("Access template generation produced no file.")
        file_obj = _TemporaryDirectoryFile(output, temporary_directory)
        return FileResponse(file_obj, as_attachment=True, filename=output.name, content_type="application/vnd.ms-access")
    except Exception as exc:
        temporary_directory.cleanup()
        log.exception("Access user import template generation failed.")
        return Response({"detail": str(exc)}, status=500)
