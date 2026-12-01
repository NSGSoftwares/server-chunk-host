from typing import Any
from datetime import timedelta
from rest_framework import serializers
from django.contrib.auth import authenticate
from rest_framework_simplejwt.serializers import TokenRefreshSerializer
from rest_framework_simplejwt.tokens import AccessToken, RefreshToken
from django.utils import timezone
from rest_framework.exceptions import AuthenticationFailed

from apps.users.models import CloudUser
from apps.settings.models import SystemSettings
from .models import AdminUser


def _access_token(refresh: RefreshToken):
    token = refresh.access_token
    timeout = SystemSettings.load().session_timeout_minutes
    if timeout > 0:
        token.set_exp(from_time=timezone.now(), lifetime=timedelta(minutes=timeout))
    return token


def _password_expired(user: AdminUser) -> bool:
    days = SystemSettings.load().force_password_change_days
    if days <= 0:
        return False
    changed_at = user.password_changed_at or user.date_joined
    return bool(changed_at and timezone.now() >= changed_at + timedelta(days=days))


class SettingsTokenRefreshSerializer(TokenRefreshSerializer):
    """Apply the configured session timeout to refreshed access tokens too."""

    def validate(self, attrs):
        refresh = RefreshToken(attrs["refresh"])
        account_id = refresh.get("user_id")
        if account_id:
            try:
                panel_user = AdminUser.objects.get(pk=account_id)
            except (AdminUser.DoesNotExist, ValueError, TypeError):
                panel_user = None
            if panel_user and _password_expired(panel_user):
                raise AuthenticationFailed("Your password has expired. Use Forgot Password to set a new password.")
        data = super().validate(attrs)
        timeout = SystemSettings.load().session_timeout_minutes
        if timeout > 0 and data.get("access"):
            token = AccessToken(data["access"])
            token.set_exp(from_time=timezone.now(), lifetime=timedelta(minutes=timeout))
            data["access"] = str(token)
        return data

class AdminUserSerializer(serializers.ModelSerializer):
    employer_type = serializers.SerializerMethodField()

    class Meta:
        model = AdminUser
        fields = ("id", "username", "email", "role", "employer_type", "is_active", "last_login")
        read_only_fields = fields

    def get_employer_type(self, obj: AdminUser) -> str:
        return getattr(obj, "employer_type", "SYSTEM")


# ─── ADMIN LOGIN SERIALIZER (SUPER_ADMIN) ─────────────────────────────────
class AdminTokenObtainSerializer(serializers.Serializer):
    username = serializers.CharField(required=True)
    password = serializers.CharField(required=True, write_only=True)

    def validate(self, attrs: dict[str, Any]) -> dict[str, Any]:
        username = attrs.get("username")
        password = attrs.get("password")

        user = authenticate(username=username, password=password)
        if not user:
            raise serializers.ValidationError({"detail": "Invalid username or password."})

        if user.role != AdminUser.Role.SUPER_ADMIN:
            raise serializers.ValidationError({
                "detail": "Access denied. This login portal is restricted to Admins only."
            })

        if not user.is_active:
            raise serializers.ValidationError({"detail": "This account is inactive."})

        if _password_expired(user):
            raise serializers.ValidationError({"detail": "Your password has expired. Use Forgot Password to set a new password."})

        refresh = RefreshToken.for_user(user)
        refresh["role"] = user.role
        refresh["username"] = user.username

        return {
            "refresh": str(refresh),
            "access": str(_access_token(refresh)),
            "user": AdminUserSerializer(user).data,
        }


class EmployeeTokenObtainSerializer(serializers.Serializer):
    username = serializers.CharField(required=True)
    password = serializers.CharField(required=True, write_only=True)

    def validate(self, attrs: dict[str, Any]) -> dict[str, Any]:
        user = authenticate(username=attrs.get("username"), password=attrs.get("password"))
        if not user:
            raise serializers.ValidationError({"detail": "Invalid username or password."})
        if user.role != AdminUser.Role.EMPLOYEE or getattr(user, "employer_type", "SYSTEM") != "SYSTEM":
            raise serializers.ValidationError({
                "detail": "Access denied. This login portal is restricted to system employees."
            })
        if not user.is_active:
            raise serializers.ValidationError({"detail": "This employee account is inactive."})
        if _password_expired(user):
            raise serializers.ValidationError({"detail": "Your password has expired. Use Forgot Password to set a new password."})

        refresh = RefreshToken.for_user(user)
        refresh["role"] = user.role
        refresh["username"] = user.username
        return {
            "refresh": str(refresh),
            "access": str(_access_token(refresh)),
            "user": AdminUserSerializer(user).data,
        }

# ─── SELLER LOGIN SERIALIZER (PARTNER, RESELLER, PARTNER/RESELLER EMPLOYEE) ─
class SellerTokenObtainSerializer(serializers.Serializer):
    username = serializers.CharField(required=True)
    password = serializers.CharField(required=True, write_only=True)

    def validate(self, attrs: dict[str, Any]) -> dict[str, Any]:
        username = attrs.get("username")
        password = attrs.get("password")

        user = authenticate(username=username, password=password)
        if not user:
            raise serializers.ValidationError({"detail": "Invalid username or password."})

        # Strict Role Guard: Partners, Resellers, and Partner/Reseller Employees allowed
        is_allowed = (
            user.role in [AdminUser.Role.PARTNER, AdminUser.Role.RESELLER]
            or (
                user.role == AdminUser.Role.EMPLOYEE
                and getattr(user, "employer_type", "") in ("PARTNER", "RESELLER")
            )
        )
        if not is_allowed:
            raise serializers.ValidationError({
                "detail": "Access denied. This login portal is restricted to Sellers only."
            })

        if not user.is_active:
            raise serializers.ValidationError({"detail": "Your seller account is inactive or pending approval."})

        if _password_expired(user):
            raise serializers.ValidationError({"detail": "Your password has expired. Use Forgot Password to set a new password."})

        refresh = RefreshToken.for_user(user)
        refresh["role"] = user.role
        refresh["username"] = user.username

        return {
            "refresh": str(refresh),
            "access": str(_access_token(refresh)),
            "user": AdminUserSerializer(user).data,
        }

# ─── CLOUD USER LOGIN SERIALIZER (End Users) ────────────────────────────────
class CloudUserTokenObtainSerializer(serializers.Serializer):
    username = serializers.CharField(required=True)
    password = serializers.CharField(required=True, write_only=True)

    def validate(self, attrs: dict[str, Any]) -> dict[str, Any]:
        username = attrs.get("username")
        password = attrs.get("password")

        # Authenticate against CloudUser table
        try:
            cloud_user = CloudUser.objects.get(username=username)
        except CloudUser.DoesNotExist:
            raise serializers.ValidationError({"detail": "Invalid username or password."})

        # Check password
        from django.contrib.auth.hashers import check_password
        if not check_password(password, cloud_user.password_hash):
            raise serializers.ValidationError({"detail": "Invalid username or password."})

        # Status Guards
        if cloud_user.status == CloudUser.Status.PENDING:
            raise serializers.ValidationError({"detail": "Your registration is pending approval by an administrator."})
        elif cloud_user.status == CloudUser.Status.SUSPENDED:
            raise serializers.ValidationError({"detail": "Your cloud user account has been suspended."})
        elif cloud_user.status == CloudUser.Status.DELETED:
            raise serializers.ValidationError({"detail": "Account not found."})

        # Generate custom JWT for CloudUser
        refresh = RefreshToken()
        refresh["user_id"] = str(cloud_user.id)
        refresh["username"] = cloud_user.username
        refresh["role"] = "CLOUD_USER"

        return {
            "refresh": str(refresh),
            "access": str(_access_token(refresh)),
            "user": {
                "id": str(cloud_user.id),
                "username": cloud_user.username,
                "email": cloud_user.email,
                "role": "CLOUD_USER",
                "first_name": cloud_user.first_name,
                "last_name": cloud_user.last_name,
                "is_active": True,
            },
        }
