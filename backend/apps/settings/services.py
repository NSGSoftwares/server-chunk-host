import re
from decimal import Decimal
from typing import Any
from urllib.parse import quote, urlsplit

import httpx
from django.conf import settings as django_settings
from django.core.mail import EmailMessage, get_connection

from .models import PricingTier, SystemSettings


# ─── WhatsApp gateway ───────────────────────────────────────
class WhatsAppGatewayError(RuntimeError):
    """Raised when the WhatsApp gateway is unreachable or rejects a request."""


def normalize_phone(raw: Any) -> str:
    """'+91 98765-43210' -> '919876543210' (country code first, no '+' or leading 0)."""
    return re.sub(r"\D", "", str(raw or "")).lstrip("0")


def _gateway_url(cfg: SystemSettings, path: str) -> str:
    base = cfg.wa_api_url.strip().rstrip("/")
    if not urlsplit(base).path.rstrip("/").endswith("/api"):
        base += "/api"
    return f"{base}/{quote(cfg.wa_vendor_uid, safe='')}/{path}"


def _gateway_post(cfg: SystemSettings, path: str, payload: dict) -> dict:
    """POST to the gateway with the Bearer token. Raises WhatsAppGatewayError on any failure."""
    if cfg.wa_phone_number_id and "from_phone_number_id" not in payload:
        payload["from_phone_number_id"] = cfg.wa_phone_number_id
    try:
        with httpx.Client(timeout=15.0) as http:
            resp = http.post(
                _gateway_url(cfg, path),
                json=payload,
                headers={
                    "Authorization": f"Bearer {cfg.wa_api_token}",
                    "Accept": "application/json",
                },
            )
    except httpx.RequestError as exc:
        raise WhatsAppGatewayError(f"Could not reach the gateway ({exc.__class__.__name__}).") from None

    try:
        body = resp.json()
    except ValueError:
        body = None
    body = body if isinstance(body, dict) else {}

    reported_failure = (
        str(body.get("result", "")).lower() in {"failed", "error"}
        or str(body.get("status", "")).lower() in {"failed", "error"}
        or body.get("success") is False
    )
    # 3xx counts as failure: a redirected POST means the URL is wrong.
    if resp.status_code >= 300 or reported_failure:
        reason = str(body.get("message") or resp.text.strip()[:300] or "request rejected")
        raise WhatsAppGatewayError(f"Gateway replied {resp.status_code}: {reason}")
    return body


def send_whatsapp_text(cfg: SystemSettings, phone: str, text: str) -> dict:
    """Free-form message. WhatsApp only delivers it inside the 24-hour customer window."""
    return _gateway_post(cfg, "contact/send-message", {
        "phone_number": normalize_phone(phone),
        "message_body": text,
    })


def send_whatsapp_template(
    cfg: SystemSettings,
    phone: str,
    template_name: str,
    language: str = "en",
    category: str = "UTILITY",
    **params: Any,
) -> dict:
    """Template message. params: field_1.., header_field_1, button_0, copy_code, header_image, ..."""
    payload = {
        "phone_number": normalize_phone(phone),
        "template_name": template_name,
        "template_language": language or "en",
        "template_category": category,
    }
    payload.update({k: v for k, v in params.items() if v not in (None, "")})
    return _gateway_post(cfg, "contact/send-template-message", payload)


def get_whatsapp_template_for_label(cfg: SystemSettings, label: str) -> dict | None:
    templates = getattr(cfg, "wa_templates", None) or []
    for t in templates:
        if isinstance(t, dict) and t.get("label") == label and t.get("name") and t.get("is_active", True) is not False:
            return t
    return None


def send_whatsapp_by_label(
    cfg: SystemSettings,
    phone: str,
    label: str,
    variables: dict | None = None,
    default_text: str = "",
) -> dict:
    """Send WhatsApp message matching the system condition label."""
    tmpl = get_whatsapp_template_for_label(cfg, label)
    if tmpl and tmpl.get("name"):
        tmpl_name = tmpl["name"]
        tmpl_lang = tmpl.get("language") or "en"
        tmpl_category = tmpl.get("category") or "UTILITY"
        params = dict(variables or {})
        return send_whatsapp_template(
            cfg,
            phone,
            tmpl_name,
            language=tmpl_lang,
            category=tmpl_category,
            **params,
        )

    # Fallback to general notification template or text
    if label == "OTP_AUTHENTICATION" and cfg.otp_template_name:
        code = (variables or {}).get("field_1") or (variables or {}).get("code") or ""
        return send_whatsapp_template(
            cfg,
            phone,
            cfg.otp_template_name,
            cfg.otp_template_language or "en",
            category=cfg.otp_template_category or "AUTHENTICATION",
            field_1=code,
            copy_code=code,
            button_0=code,
        )

    if cfg.wa_notification_template_name:
        msg = default_text or (variables or {}).get("field_1") or ""
        return send_whatsapp_template(
            cfg,
            phone,
            cfg.wa_notification_template_name,
            cfg.wa_notification_template_language or "en",
            category="UTILITY",
            field_1=msg,
        )

    # Fallback to plain text message
    msg = default_text or (variables or {}).get("field_1") or ""
    return send_whatsapp_text(cfg, phone, msg)


def send_whatsapp_otp(cfg: SystemSettings, phone: str, code: str) -> bool:
    """Send OTP only through the configured, approved authentication template."""
    tmpl = get_whatsapp_template_for_label(cfg, "OTP_AUTHENTICATION")
    tmpl_name = (tmpl.get("name") if tmpl else None) or cfg.otp_template_name
    tmpl_lang = (tmpl.get("language") if tmpl else None) or cfg.otp_template_language or "en"
    tmpl_category = (tmpl.get("category") if tmpl else None) or cfg.otp_template_category or "AUTHENTICATION"

    if not tmpl_name:
        raise WhatsAppGatewayError(
            "Configure an approved OTP template before sending verification codes."
        )
    if tmpl_category.upper() != "AUTHENTICATION":
        raise WhatsAppGatewayError("OTP templates must use the AUTHENTICATION category.")
    send_whatsapp_template(
        cfg,
        phone,
        tmpl_name,
        tmpl_lang,
        category=tmpl_category,
        field_1=code,
        copy_code=code,
        button_0=code,
    )
    return True


def send_whatsapp_message(phone: str, message: str) -> None:
    """Send a message through the currently persisted global gateway config.
    Used by notifications; requires WhatsApp to be enabled."""
    cfg = SystemSettings.load()
    if not cfg.wa_enabled or not cfg.wa_api_url or not cfg.wa_api_token or not cfg.wa_vendor_uid:
        raise RuntimeError("WhatsApp gateway is not configured.")
    if not normalize_phone(phone):
        raise ValueError("A recipient phone number is required.")
    if cfg.wa_notification_template_name:
        send_whatsapp_template(
            cfg,
            phone,
            cfg.wa_notification_template_name,
            cfg.wa_notification_template_language or "en",
            category="UTILITY",
            field_1=message,
        )
        return
    send_whatsapp_text(cfg, phone, message)


# ─── Email ──────────────────────────────────────────────────
def send_system_email(subject: str, body: str, recipient: str) -> None:
    """Send email using persisted SMTP settings, with environment fallback."""
    cfg = SystemSettings.load()
    connection = get_connection(
        host=cfg.smtp_host or django_settings.EMAIL_HOST,
        port=cfg.smtp_port if cfg.smtp_host else django_settings.EMAIL_PORT,
        username=cfg.smtp_username or django_settings.EMAIL_HOST_USER,
        password=cfg.smtp_password or django_settings.EMAIL_HOST_PASSWORD,
        use_tls=cfg.smtp_use_tls if cfg.smtp_host else django_settings.EMAIL_USE_TLS,
        fail_silently=False,
    )
    message = EmailMessage(
        subject=subject,
        body=body,
        from_email=cfg.smtp_from_email or django_settings.DEFAULT_FROM_EMAIL,
        to=[recipient],
        connection=connection,
    )
    message.send(fail_silently=False)


# ─── Pricing ────────────────────────────────────────────────
def get_tier_pricing(badge: str = "BASE") -> PricingTier:
    """Fetch active PricingTier for badge or fallback to BASE."""
    badge_clean = (badge or "BASE").upper()
    tier = PricingTier.objects.filter(badge=badge_clean, is_active=True).first()
    if tier:
        return tier
    return PricingTier.objects.filter(badge="BASE").first() or PricingTier(
        badge="BASE",
        cpu_price_per_core=Decimal("0"),
        ram_price_per_gb=Decimal("0"),
        ssd_price_per_gb=Decimal("0"),
        discount_percentage=Decimal("0"),
        is_active=True,
    )


def calculate_price(
    cpu: int,
    ram: int,
    ssd: int,
    badge: str = "BASE",
    duration: str = "MONTHLY"
) -> dict[str, Any]:
    """
    Calculate full invoice breakdown.
    Duration options: HOURLY, DAILY, MONTHLY, YEARLY
    """
    tier = get_tier_pricing(badge)
    sys = SystemSettings.load()
    cpu = max(1, int(cpu))
    ram = max(1, int(ram))
    ssd = max(1, int(ssd))
    cpu_ex, ram_ex, ssd_ex = cpu - 1, ram - 1, ssd - 1
    quota = sys.ram_cpu_ratio * cpu_ex
    ram_extra = min(ram_ex, quota) * sys.ram_price1 + max(0, ram_ex - quota) * sys.ram_price2
    yearly = sys.basic_cpu + sys.basic_ram + sys.basic_ssd
    yearly += cpu_ex * sys.cpu_price + ram_extra + ssd_ex * sys.ssd_price

    plan_key = {"MONTHLY": "add_monthly", "QUARTERLY": "add_quarterly", "SEMIANNUAL": "add_semiannual", "YEARLY": "add_annual"}.get(duration.upper(), "add_monthly")
    divider = {"MONTHLY": 12, "QUARTERLY": 4, "SEMIANNUAL": 2, "YEARLY": 1}.get(duration.upper(), 12)
    plan_percent = getattr(sys, plan_key)
    duration_price = yearly * (Decimal("1") + plan_percent / Decimal("100")) / divider
    discount_amount = duration_price * (tier.discount_percentage / Decimal("100"))
    price_after_discount = duration_price - discount_amount

    # 4. Maintenance
    maintenance_amount = sys.maintenance_charge * (Decimal(12) / divider)

    # 5. Subtotal & GST
    subtotal = price_after_discount + maintenance_amount
    gst_amount = subtotal * (sys.gst_rate / Decimal("100"))
    total = subtotal + gst_amount

    return {
        "duration": duration,
        "yearly_subtotal": round(yearly, 2),
        "plan_percentage": round(plan_percent, 2),
        "base_price": round(duration_price, 2),
        "discount_amount": round(discount_amount, 2),
        "maintenance_charge": round(maintenance_amount, 2),
        "subtotal": round(subtotal, 2),
        "gst_rate": round(sys.gst_rate, 2),
        "gst_amount": round(gst_amount, 2),
        "total": round(total, 2),
    }


def calculate_monthly_inr(
    cpu: int,
    ram: int,
    ssd: int,
    badge: str = "BASE"
) -> Decimal:
    """
    Legacy helper required by apps.subscriptions.views.
    Calculates the tax-exclusive monthly subscription amount in INR (Decimal).
    """
    result = calculate_price(cpu=cpu, ram=ram, ssd=ssd, badge=badge, duration="MONTHLY")
    return Decimal(str(result["subtotal"]))
