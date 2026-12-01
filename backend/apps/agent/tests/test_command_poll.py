import hashlib
import hmac
import json
import secrets
import time
from types import SimpleNamespace
from unittest.mock import patch

from django.core.cache import cache
from django.test import RequestFactory, SimpleTestCase, TestCase, override_settings

from apps.agent.heartbeat import _verify_agent_hmac
from apps.commands.dispatcher import _validate_windows_command
from apps.commands.models import AgentCommand
from apps.servers.models import Server


@override_settings(
    CACHES={
        "default": {
            "BACKEND": "django.core.cache.backends.locmem.LocMemCache",
            "LOCATION": "agent-hmac-tests",
        }
    }
)
class AgentHmacVerificationTests(SimpleTestCase):
    def setUp(self):
        cache.clear()
        self.factory = RequestFactory()
        self.api_key = "test-agent-key"

    def signed_request(self, timestamp=None, nonce=None, api_key=None):
        url = "/api/v1/agent/commands/poll/"
        body = json.dumps({"server_id": "test-server"}, separators=(",", ":"))
        timestamp = str(timestamp or int(time.time()))
        nonce = nonce or secrets.token_hex(16)
        api_key = api_key or self.api_key
        message = "\n".join(
            [
                "POST",
                url,
                timestamp,
                nonce,
                hashlib.sha256(body.encode()).hexdigest(),
            ]
        )
        signature = hmac.new(
            api_key.encode(), message.encode(), hashlib.sha256
        ).hexdigest()
        request = self.factory.post(
            url,
            data=body,
            content_type="application/json",
            HTTP_X_API_KEY=api_key,
            HTTP_X_TIMESTAMP=timestamp,
            HTTP_X_NONCE=nonce,
            HTTP_X_SIGNATURE=signature,
        )
        return request, nonce

    def test_hmac_rejects_replayed_nonce(self):
        request, _ = self.signed_request()

        self.assertEqual(
            _verify_agent_hmac(request, self.api_key, "test-server"),
            (True, "ok", 200, {}),
        )
        valid, reason, status_code, _ = _verify_agent_hmac(
            request, self.api_key, "test-server"
        )
        self.assertFalse(valid)
        self.assertEqual(reason, "Replayed nonce")
        self.assertEqual(status_code, 409)

    def test_hmac_rejects_expired_timestamp_with_server_time(self):
        request, _ = self.signed_request(timestamp=int(time.time()) - 301)

        valid, reason, status_code, details = _verify_agent_hmac(
            request, self.api_key, "test-server"
        )

        self.assertFalse(valid)
        self.assertIn("clock-skew", reason)
        self.assertEqual(status_code, 401)
        self.assertIsInstance(details["server_time"], int)

    def test_hmac_rejects_wrong_key(self):
        request, _ = self.signed_request(api_key="wrong-key")

        valid, reason, status_code, _ = _verify_agent_hmac(
            request, self.api_key, "test-server"
        )

        self.assertFalse(valid)
        self.assertEqual(reason, "Invalid API key")
        self.assertEqual(status_code, 401)

    def test_hmac_temporarily_locks_a_key_after_repeated_bad_signatures(self):
        request, _ = self.signed_request()
        request.META["HTTP_X_SIGNATURE"] = "invalid"

        for _ in range(5):
            valid, _, _, _ = _verify_agent_hmac(
                request, self.api_key, "test-server"
            )
            self.assertFalse(valid)

        valid, reason, status_code, _ = _verify_agent_hmac(
            request, self.api_key, "test-server"
        )
        self.assertFalse(valid)
        self.assertIn("temporarily locked", reason)
        self.assertEqual(status_code, 423)

    def test_hmac_applies_per_server_rate_limit(self):
        now = int(time.time())
        cache.set(f"agent:rate:test-server:{now // 60}", 240, timeout=120)
        request, _ = self.signed_request(timestamp=now)

        valid, reason, status_code, _ = _verify_agent_hmac(
            request, self.api_key, "test-server"
        )

        self.assertFalse(valid)
        self.assertEqual(reason, "Agent request rate limit exceeded")
        self.assertEqual(status_code, 429)


class WindowsCommandValidationTests(SimpleTestCase):
    @patch(
        "apps.commands.dispatcher.SystemSettings.load",
        return_value=SimpleNamespace(password_min_length=12),
    )
    def test_command_validation_applies_username_password_and_group_policy(self, _load):
        validated = _validate_windows_command(
            "CREATE_WINDOWS_USER",
            {
                "username": "managed.user-1",
                "password": "LongEnough12!",
                "groups": ["Remote Desktop Users"],
            },
        )

        self.assertEqual(validated["password_min_length"], 12)

    @patch(
        "apps.commands.dispatcher.SystemSettings.load",
        return_value=SimpleNamespace(password_min_length=12),
    )
    def test_command_validation_rejects_bad_username_password_and_privileged_group(self, _load):
        invalid_payloads = (
            {"username": "invalid name", "password": "LongEnough12!"},
            {"username": "valid-user", "password": "short"},
            {"username": "valid-user", "password": "LongEnough12!\x85"},
            {"username": "valid-user", "password": "LongEnough12!", "groups": ["Administrators"]},
        )

        for payload in invalid_payloads:
            with self.subTest(payload=payload):
                with self.assertRaises(ValueError):
                    _validate_windows_command("CREATE_WINDOWS_USER", payload)


class AgentCommandPollTests(TestCase):
    def setUp(self):
        cache.clear()
        self.server = Server.objects.create(name="external-server")
        self.command = AgentCommand.objects.create(
            target_server=self.server,
            command_type="CREATE_WINDOWS_USER",
            payload={"username": "remote-user"},
        )

    def post_signed(
        self, url, payload, server=None, nonce=None, timestamp=None, api_key=None
    ):
        server = server or self.server
        body = json.dumps(payload, separators=(",", ":"))
        timestamp = str(timestamp or int(time.time()))
        nonce = nonce or secrets.token_hex(16)
        api_key = api_key or server.api_key
        message = "\n".join(
            [
                "POST",
                url,
                timestamp,
                nonce,
                hashlib.sha256(body.encode()).hexdigest(),
            ]
        )
        signature = hmac.new(
            api_key.encode(),
            message.encode(),
            hashlib.sha256,
        ).hexdigest()
        return self.client.post(
            url,
            data=body,
            content_type="application/json",
            HTTP_X_API_KEY=api_key,
            HTTP_X_TIMESTAMP=timestamp,
            HTTP_X_NONCE=nonce,
            HTTP_X_SIGNATURE=signature,
            HTTP_X_SERVER_ID=str(server.id),
        )

    def test_poll_claims_only_targeted_command_and_completion_persists_result(self):
        response = self.post_signed(
            "/api/v1/agent/commands/poll/",
            {"server_id": str(self.server.id)},
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(
            response.json()["command"],
            {
                "command_id": str(self.command.id),
                "command_type": "CREATE_WINDOWS_USER",
                "payload": {"username": "remote-user"},
            },
        )

        self.command.refresh_from_db()
        self.assertEqual(self.command.status, AgentCommand.Status.RUNNING)

        response = self.post_signed(
            "/api/v1/agent/commands/complete/",
            {
                "server_id": str(self.server.id),
                "command_id": str(self.command.id),
                "success": True,
                "result": {"created": True},
            },
        )
        self.assertEqual(response.status_code, 200)
        self.command.refresh_from_db()
        self.assertEqual(self.command.status, AgentCommand.Status.SUCCESS)
        self.assertEqual(self.command.result, {"created": True})

    def test_poll_rejects_invalid_hmac(self):
        response = self.client.post(
            "/api/v1/agent/commands/poll/",
            data=json.dumps({"server_id": str(self.server.id)}),
            content_type="application/json",
            HTTP_X_API_KEY=self.server.api_key,
            HTTP_X_TIMESTAMP=str(int(time.time())),
            HTTP_X_NONCE=secrets.token_hex(16),
            HTTP_X_SIGNATURE="invalid",
        )

        self.assertEqual(response.status_code, 401)
        self.command.refresh_from_db()
        self.assertEqual(self.command.status, AgentCommand.Status.PENDING)

    def test_poll_rejects_replayed_nonce(self):
        nonce = secrets.token_hex(16)
        first = self.post_signed(
            "/api/v1/agent/commands/poll/",
            {"server_id": str(self.server.id)},
            nonce=nonce,
        )
        replay = self.post_signed(
            "/api/v1/agent/commands/poll/",
            {"server_id": str(self.server.id)},
            nonce=nonce,
        )

        self.assertEqual(first.status_code, 200)
        self.assertEqual(replay.status_code, 409)
        self.assertEqual(replay.json()["error"], "Replayed nonce")

    def test_poll_rejects_expired_timestamp_with_server_time(self):
        response = self.post_signed(
            "/api/v1/agent/commands/poll/",
            {"server_id": str(self.server.id)},
            timestamp=int(time.time()) - 301,
        )

        self.assertEqual(response.status_code, 401)
        self.assertIn("clock-skew", response.json()["error"])
        self.assertIsInstance(response.json()["server_time"], int)

    def test_poll_rejects_wrong_key(self):
        response = self.post_signed(
            "/api/v1/agent/commands/poll/",
            {"server_id": str(self.server.id)},
            api_key="not-the-server-key",
        )

        self.assertEqual(response.status_code, 401)
        self.assertEqual(response.json()["error"], "Invalid API key")

    def test_poll_delivers_high_priority_commands_first(self):
        urgent = AgentCommand.objects.create(
            target_server=self.server,
            command_type="DELETE_WINDOWS_USER",
            payload={"username": "urgent-user"},
            priority=AgentCommand.Priority.HIGH,
        )

        response = self.post_signed(
            "/api/v1/agent/commands/poll/",
            {"server_id": str(self.server.id)},
        )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(
            response.json()["command"]["command_id"],
            str(urgent.id),
        )

    def test_agent_cannot_complete_another_servers_command(self):
        other_server = Server.objects.create(name="other-server")
        response = self.post_signed(
            "/api/v1/agent/commands/complete/",
            {
                "server_id": str(other_server.id),
                "command_id": str(self.command.id),
                "success": True,
            },
            server=other_server,
        )

        self.assertEqual(response.status_code, 404)
        self.command.refresh_from_db()
        self.assertEqual(self.command.status, AgentCommand.Status.PENDING)
