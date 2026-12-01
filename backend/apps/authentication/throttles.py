import hashlib

from rest_framework.throttling import SimpleRateThrottle


class LoginRateThrottle(SimpleRateThrottle):
    """Limit each account/IP pair on every role-specific login endpoint."""

    scope = "login"

    def get_rate(self):
        from apps.settings.models import SystemSettings

        limit = SystemSettings.load().login_rate_limit_per_minute
        return f"{max(1, int(limit))}/minute"

    def get_cache_key(self, request, view):
        username = str(request.data.get("username", "")).strip().casefold()
        ident = self.get_ident(request)
        if not username:
            # Requests without a username are still bounded per source IP.
            username = "missing-username"
        digest = hashlib.sha256(f"{ident}:{username}".encode("utf-8")).hexdigest()
        return self.cache_format % {"scope": self.scope, "ident": digest}
