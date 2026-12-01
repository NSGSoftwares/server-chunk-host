import json
from unittest.mock import patch

from django.core.exceptions import ImproperlyConfigured
from django.test import RequestFactory, SimpleTestCase
from redis.exceptions import ConnectionError as RedisConnectionError

from server.health import healthz
from server.middleware import TrustedProxyMiddleware
from server.security import validate_production_settings


class TrustedProxyMiddlewareTests(SimpleTestCase):
    def test_untrusted_forwarded_for_is_ignored(self):
        request = RequestFactory().get(
            "/",
            HTTP_X_FORWARDED_FOR="198.51.100.77",
            REMOTE_ADDR="203.0.113.8",
        )
        middleware = TrustedProxyMiddleware(lambda current: current)

        processed = middleware(request)

        self.assertEqual(processed.META["REMOTE_ADDR"], "203.0.113.8")
        self.assertNotIn("HTTP_X_FORWARDED_FOR", processed.META)

    @patch("server.middleware.settings.TRUSTED_PROXY_IPS", ["172.30.0.2"])
    def test_caddy_forwarded_address_becomes_client_address(self):
        request = RequestFactory().get(
            "/",
            HTTP_X_FORWARDED_FOR="198.51.100.77",
            REMOTE_ADDR="172.30.0.2",
        )
        middleware = TrustedProxyMiddleware(lambda current: current)

        processed = middleware(request)

        self.assertEqual(processed.META["REMOTE_ADDR"], "198.51.100.77")
        self.assertNotIn("HTTP_X_FORWARDED_FOR", processed.META)


class ProductionSettingsValidationTests(SimpleTestCase):
    def setUp(self):
        self.settings = {
            "secret_key": "s" * 50,
            "allowed_hosts": ["panel.example.com"],
            "cors_allowed_origins": ["https://panel.example.com"],
            "csrf_trusted_origins": ["https://panel.example.com"],
            "database_password": "d" * 32,
            "redis_url": f"redis://:{'r' * 32}@redis:6379/0",
            "superadmin_password": "S3cure-Portal-Passphrase!",
        }

    def test_accepts_strong_secrets_and_exact_https_origins(self):
        validate_production_settings(**self.settings)

    def test_rejects_weak_secret(self):
        self.settings["database_password"] = "CHANGE_ME"

        with self.assertRaises(ImproperlyConfigured):
            validate_production_settings(**self.settings)

    def test_rejects_wildcard_or_localhost_origins(self):
        self.settings["cors_allowed_origins"] = ["https://*"]

        with self.assertRaises(ImproperlyConfigured):
            validate_production_settings(**self.settings)


class HealthzTests(SimpleTestCase):
    @patch("server.health.cache.set")
    @patch("server.health.connection")
    def test_healthz_checks_database_and_redis_without_returning_details(
        self, database, cache_set
    ):
        response = healthz(RequestFactory().get("/healthz"))

        self.assertEqual(response.status_code, 200)
        self.assertEqual(json.loads(response.content), {"status": "ok"})
        database.cursor.return_value.__enter__.return_value.execute.assert_called_once_with("SELECT 1")
        cache_set.assert_called_once_with("cloudpanel:healthz", "ok", timeout=5)

    @patch("server.health.cache.set", side_effect=RedisConnectionError("private detail"))
    @patch("server.health.connection")
    def test_healthz_hides_dependency_failure_details(self, database, _cache_set):
        response = healthz(RequestFactory().get("/healthz"))

        self.assertEqual(response.status_code, 503)
        self.assertEqual(json.loads(response.content), {"status": "unavailable"})
