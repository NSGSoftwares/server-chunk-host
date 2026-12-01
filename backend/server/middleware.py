import ipaddress

from django.conf import settings


class TrustedProxyMiddleware:
    def __init__(self, get_response):
        self.get_response = get_response
        self.trusted_proxies = frozenset(settings.TRUSTED_PROXY_IPS)

    def __call__(self, request):
        proxy_ip = request.META.get("REMOTE_ADDR", "")
        forwarded_for = request.META.get("HTTP_X_FORWARDED_FOR", "")

        if proxy_ip in self.trusted_proxies and forwarded_for:
            client_ip = forwarded_for.split(",", 1)[0].strip()
            try:
                ipaddress.ip_address(client_ip)
            except ValueError:
                pass
            else:
                request.META["REMOTE_ADDR"] = client_ip

        request.META.pop("HTTP_X_FORWARDED_FOR", None)
        return self.get_response(request)
