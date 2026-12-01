from django.test import SimpleTestCase

from apps.rbac.serializers import MasterAccountSerializer


class MasterAccountSerializerTests(SimpleTestCase):
    def test_account_details_do_not_require_whatsapp_verification(self):
        attrs = {
            "phone": "+919876543210",
            "password": "valid-password",
            "confirm_password": "valid-password",
        }

        self.assertEqual(MasterAccountSerializer().validate(attrs), attrs)
