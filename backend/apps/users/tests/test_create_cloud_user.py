from types import SimpleNamespace

from django.test import SimpleTestCase

from apps.users.serializers import CreateCloudUserSerializer


class CreateCloudUserPhoneVerificationTests(SimpleTestCase):
    def test_manual_user_creators_do_not_need_phone_otp(self):
        for role in ("SUPER_ADMIN", "EMPLOYEE", "PARTNER", "RESELLER"):
            with self.subTest(role=role):
                user = SimpleNamespace(
                    is_authenticated=True,
                    is_superuser=False,
                    is_super_admin=False,
                    role=role,
                )
                serializer = CreateCloudUserSerializer(
                    context={"request": SimpleNamespace(user=user)}
                )

                self.assertFalse(serializer._requires_phone_otp())

    def test_public_and_non_operator_creation_still_require_phone_otp(self):
        anonymous = CreateCloudUserSerializer()
        customer = CreateCloudUserSerializer(
            context={
                "request": SimpleNamespace(
                    user=SimpleNamespace(
                        is_authenticated=True,
                        is_superuser=False,
                        is_super_admin=False,
                        role="CLOUD_USER",
                    )
                )
            }
        )

        self.assertTrue(anonymous._requires_phone_otp())
        self.assertTrue(customer._requires_phone_otp())
