from urllib.parse import unquote, urlsplit

from django.core.exceptions import ImproperlyConfigured


_WEAK_SECRET_MARKERS = (
    "change_me",
    "changeme",
    "replace_me",
    "password",
    "default",
    "example",
)
_LOCAL_HOSTS = {"localhost", "127.0.0.1", "::1"}


def _validate_secret(name: str, value: str, minimum: int) -> None:
    lowered = value.lower()
    if (
        len(value) < minimum
        or any(marker in lowered for marker in _WEAK_SECRET_MARKERS)
    ):
        raise ImproperlyConfigured(
            f"{name} must be a non-default secret of at least {minimum} characters."
        )


def _validate_origin_list(name: str, origins: list[str]) -> None:
    if not origins:
        raise ImproperlyConfigured(f"{name} must contain at least one HTTPS origin.")

    for origin in origins:
        parsed = urlsplit(origin)
        hostname = (parsed.hostname or "").lower()
        if (
            parsed.scheme != "https"
            or not hostname
            or "*" in origin
            or hostname in _LOCAL_HOSTS
            or hostname.endswith(".localhost")
            or parsed.path not in ("", "/")
            or parsed.query
            or parsed.fragment
        ):
            raise ImproperlyConfigured(
                f"{name} must contain exact HTTPS origins without localhost or wildcards."
            )


def validate_production_settings(
    *,
    secret_key: str,
    allowed_hosts: list[str],
    cors_allowed_origins: list[str],
    csrf_trusted_origins: list[str],
    database_password: str,
    redis_url: str,
    superadmin_password: str,
) -> None:
    _validate_secret("SECRET_KEY", secret_key, 50)
    _validate_secret("DB_PASSWORD", database_password, 32)
    _validate_secret("SUPERADMIN_PASSWORD", superadmin_password, 16)

    categories = (
        any(character.islower() for character in superadmin_password),
        any(character.isupper() for character in superadmin_password),
        any(character.isdigit() for character in superadmin_password),
        any(not character.isalnum() for character in superadmin_password),
    )
    if sum(categories) < 3:
        raise ImproperlyConfigured(
            "SUPERADMIN_PASSWORD must use at least three character classes."
        )

    redis_password = unquote(urlsplit(redis_url).password or "")
    _validate_secret("REDIS_PASSWORD in REDIS_URL", redis_password, 32)

    if not allowed_hosts:
        raise ImproperlyConfigured("ALLOWED_HOSTS must contain the production hostname.")
    for host in allowed_hosts:
        normalized_host = host.strip().lower().strip("[]")
        if (
            not normalized_host
            or "*" in normalized_host
            or normalized_host in _LOCAL_HOSTS
            or normalized_host.endswith(".localhost")
        ):
            raise ImproperlyConfigured(
                "ALLOWED_HOSTS must not contain localhost or wildcard entries."
            )

    _validate_origin_list("CORS_ALLOWED_ORIGINS", cors_allowed_origins)
    _validate_origin_list("CSRF_TRUSTED_ORIGINS", csrf_trusted_origins)
