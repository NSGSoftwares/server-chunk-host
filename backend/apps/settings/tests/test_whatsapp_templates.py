from types import SimpleNamespace
from unittest.mock import patch

from django.test import SimpleTestCase

from apps.settings.services import (
    WhatsAppGatewayError,
    send_whatsapp_message,
    send_whatsapp_otp,
)


class WhatsAppTemplateTests(SimpleTestCase):
    @patch("apps.settings.services._gateway_post")
    def test_otp_uses_authentication_template_category(self, gateway_post):
        cfg = SimpleNamespace(
            otp_template_name="cloudpanel_otp",
            otp_template_language="en",
            otp_template_category="AUTHENTICATION",
            wa_phone_number_id="",
        )

        send_whatsapp_otp(cfg, "+919876543210", "123456")

        path, payload = gateway_post.call_args.args[1:]
        self.assertEqual(path, "contact/send-template-message")
        self.assertEqual(payload["template_category"], "AUTHENTICATION")
        self.assertEqual(payload["field_1"], "123456")

    def test_otp_rejects_non_authentication_category(self):
        cfg = SimpleNamespace(
            otp_template_name="cloudpanel_otp",
            otp_template_language="en",
            otp_template_category="UTILITY",
            wa_phone_number_id="",
        )

        with self.assertRaisesMessage(
            WhatsAppGatewayError,
            "OTP templates must use the AUTHENTICATION category.",
        ):
            send_whatsapp_otp(cfg, "+919876543210", "123456")

    @patch("apps.settings.services.SystemSettings.load")
    @patch("apps.settings.services._gateway_post")
    def test_operational_notification_uses_utility_template(
        self, gateway_post, load_settings
    ):
        load_settings.return_value = SimpleNamespace(
            wa_enabled=True,
            wa_api_url="https://wabstack.in/api",
            wa_api_token="token",
            wa_vendor_uid="vendor",
            wa_phone_number_id="",
            wa_notification_template_name="system_notice",
            wa_notification_template_language="en",
        )

        send_whatsapp_message("+919876543210", "System notice")

        path, payload = gateway_post.call_args.args[1:]
        self.assertEqual(path, "contact/send-template-message")
        self.assertEqual(payload["template_category"], "UTILITY")
        self.assertEqual(payload["field_1"], "System notice")
