"""Shared validation for the portal's required 10-digit mobile numbers."""
import re


def local_mobile_digits(value: str, country_code: str = "") -> str:
    """Extract a 10-digit national number from local or E.164-style input."""
    digits = re.sub(r"\D", "", value or "")
    dial_digits = re.sub(r"\D", "", country_code or "")
    if len(digits) == 10:
        return digits
    if dial_digits and digits.startswith(dial_digits) and len(digits) - len(dial_digits) == 10:
        return digits[len(dial_digits):]
    # A full phone string may include a country calling code without a
    # separate field. Accept it only when stripping a 1–3 digit prefix leaves
    # exactly ten national digits.
    if (value or "").strip().startswith("+") and 11 <= len(digits) <= 13:
        return digits[-10:]
    return ""


def is_valid_mobile(value: str, country_code: str = "") -> bool:
    return len(local_mobile_digits(value, country_code)) == 10
