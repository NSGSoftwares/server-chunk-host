import re
import secrets
import requests

TIMEOUT = 20


class WhatsAppError(Exception):
    pass


def normalize_phone(raw: str) -> str:
    """Digits only, country code first, no '+' or leading '0'."""
    digits = re.sub(r"\D", "", raw or "").lstrip("0")
    if not 8 <= len(digits) <= 15:
        raise WhatsAppError("Enter country code followed by the number, digits only.")
    return digits


def _endpoint(cfg, path: str) -> str:
    base = cfg.api_base_url.rstrip("/")            # ← field name: api_base_url
    if not base.endswith("/api"):
        base += "/api"
    return f"{base}/{cfg.vendor_uid}/{path}"       # ← field name: vendor_uid


def _post(cfg, path: str, payload: dict) -> dict:
    from_id = getattr(cfg, "phone_number_id", "") or getattr(cfg, "from_phone_number_id", "")
    if from_id and "from_phone_number_id" not in payload:
        payload["from_phone_number_id"] = from_id   # optional, gateway default is used otherwise
    try:
        r = requests.post(
            _endpoint(cfg, path),
            json=payload,
            headers={
                "Authorization": f"Bearer {cfg.api_token}",   # ← field name: api_token
                "Accept": "application/json",
                "Content-Type": "application/json",
            },
            timeout=TIMEOUT,
        )
    except requests.RequestException as e:
        raise WhatsAppError(f"Could not reach gateway: {e}")

    try:
        data = r.json()
    except ValueError:
        raise WhatsAppError(f"Gateway returned a non-JSON response (HTTP {r.status_code}).")

    result = str(data.get("result", "")).lower() if isinstance(data, dict) else ""
    if r.status_code >= 400 or result in ("failed", "error"):
        raise WhatsAppError((data.get("message") if isinstance(data, dict) else None)
                            or f"Gateway error (HTTP {r.status_code}).")
    return data


def send_text(cfg, phone: str, body: str) -> dict:
    return _post(cfg, "contact/send-message", {
        "phone_number": normalize_phone(phone),
        "message_body": body,
    })


def send_template(cfg, phone: str, template_name: str, language: str = "en",
                  fields: dict | None = None, **extra) -> dict:
    return _post(cfg, "contact/send-template-message", {
        "phone_number": normalize_phone(phone),
        "template_name": template_name,
        "template_language": language,
        **(fields or {}),
        **extra,
    })


def send_otp(cfg, phone: str, code: str | None = None) -> str:
    code = code or str(secrets.randbelow(900000) + 100000)   # 6 digits
    if not cfg.otp_template_name:
        raise WhatsAppError("Set an OTP template name first. OTPs need an approved template.")
    send_template(
        cfg, phone, cfg.otp_template_name, cfg.otp_template_language or "en",
        fields={"field_1": code},     # body variable {{1}}
        copy_code=code,               # copy-code button of authentication templates
        button_0=code,
    )
    return code