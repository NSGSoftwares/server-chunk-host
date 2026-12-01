import re

from django.core.exceptions import ValidationError

WINDOWS_USERNAME_RE = re.compile(r"^[a-zA-Z0-9_.-]{3,20}$")

RESERVED_USERNAMES: set[str] = {"admin", "administrator", "root", "system", "guest"}


def validate_windows_username(value: str) -> None:
    """Windows account name rules."""
    if not WINDOWS_USERNAME_RE.match(value):
        raise ValidationError(
            "Windows username must be 3-20 chars — letters, digits, . _ -"
        )
    if value.lower() in RESERVED_USERNAMES:
        raise ValidationError(f"'{value}' is a reserved Windows account name.")