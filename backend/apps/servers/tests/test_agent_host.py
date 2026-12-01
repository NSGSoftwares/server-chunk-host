from django.test import SimpleTestCase

from apps.servers.models import Server
from apps.servers.serializers import RegisterServerSerializer


class ServerAgentHostTests(SimpleTestCase):
    def test_explicit_agent_host_precedes_heartbeat_ip(self):
        server = Server(
            agent_host="agent.example.com",
            ip_address="192.168.1.182",
            hostname="WIN-SERVER",
        )

        self.assertEqual(server.get_agent_host(), "agent.example.com")

    def test_legacy_address_is_used_when_agent_host_is_not_configured(self):
        server = Server(ip_address="203.0.113.10", hostname="WIN-SERVER")

        self.assertEqual(server.get_agent_host(), "203.0.113.10")

    def test_registration_does_not_require_agent_host_or_public_ip(self):
        serializer = RegisterServerSerializer(data={"name": "remote-server"})

        self.assertTrue(serializer.is_valid(), serializer.errors)

    def test_registration_ignores_legacy_agent_host_input(self):
        serializer = RegisterServerSerializer(
            data={"name": "remote-server", "agent_host": "http://agent.example.com"}
        )

        self.assertTrue(serializer.is_valid(), serializer.errors)
        self.assertNotIn("agent_host", serializer.validated_data)
