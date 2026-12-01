import hashlib
import logging
import secrets

from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.db import transaction
from rest_framework import permissions, status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.commands.constants import CommandType
from apps.commands.dispatcher import queue_command
from apps.rbac.models import Partner, Reseller
from apps.settings.models import SystemSettings
from apps.settings.services import WhatsAppGatewayError, send_whatsapp_otp
from apps.users.models import CloudUser
from apps.users.serializers import CreateCloudUserSerializer
from utils.phone import is_valid_mobile

from .serializers import (
    AdminTokenObtainSerializer,
    EmployeeTokenObtainSerializer,
    CloudUserTokenObtainSerializer,
    SellerTokenObtainSerializer,
)
from .throttles import LoginRateThrottle

User = get_user_model()
log = logging.getLogger(__name__)


def _login_key(username: str) -> str:
    digest = hashlib.sha256((username or "").strip().lower().encode("utf-8")).hexdigest()
    return f"auth:login:{digest}"


def _login_locked_response(username: str):
    cfg = SystemSettings.load()
    key = _login_key(username)
    if cache.get(f"{key}:locked"):
        return Response(
            {"detail": f"Too many failed login attempts. Try again in {cfg.lockout_minutes} minutes."},
            status=status.HTTP_429_TOO_MANY_REQUESTS,
        )
    return None


def _record_login_failure(username: str) -> None:
    cfg = SystemSettings.load()
    key = _login_key(username)
    ttl = max(1, int(cfg.lockout_minutes)) * 60
    cache.add(key, 0, timeout=ttl)
    attempts = cache.incr(key)
    if attempts >= max(1, int(cfg.max_login_attempts)):
        cache.set(f"{key}:locked", True, timeout=ttl)
        cache.delete(key)


def _clear_login_failures(username: str) -> None:
    key = _login_key(username)
    cache.delete(key)
    cache.delete(f"{key}:locked")


# ═══════════════════════════════════════════════════════════════════
# Role-Specific Logins
# ═══════════════════════════════════════════════════════════════════

class AdminLoginView(APIView):
    permission_classes = [permissions.AllowAny]
    throttle_classes = [LoginRateThrottle]

    def post(self, request):
        username = request.data.get("username") or ""
        locked = _login_locked_response(username)
        if locked:
            return locked
        serializer = AdminTokenObtainSerializer(data=request.data)
        try:
            serializer.is_valid(raise_exception=True)
            _clear_login_failures(username)
            return Response(serializer.validated_data, status=status.HTTP_200_OK)
        except Exception as exc:
            log.warning("Admin login failed for %s: %s", request.data.get("username"), exc)
            _record_login_failure(username)
            if hasattr(exc, "detail") and isinstance(exc.detail, dict):
                return Response(exc.detail, status=status.HTTP_401_UNAUTHORIZED)
            return Response({"detail": "Invalid username or password"}, status=status.HTTP_401_UNAUTHORIZED)


class EmployeeLoginView(APIView):
    permission_classes = [permissions.AllowAny]
    throttle_classes = [LoginRateThrottle]

    def post(self, request):
        username = request.data.get("username") or ""
        locked = _login_locked_response(username)
        if locked:
            return locked
        serializer = EmployeeTokenObtainSerializer(data=request.data)
        try:
            serializer.is_valid(raise_exception=True)
            _clear_login_failures(username)
            return Response(serializer.validated_data, status=status.HTTP_200_OK)
        except Exception as exc:
            log.warning("Employee login failed for %s: %s", username, exc)
            _record_login_failure(username)
            if hasattr(exc, "detail") and isinstance(exc.detail, dict):
                return Response(exc.detail, status=status.HTTP_401_UNAUTHORIZED)
            return Response({"detail": "Invalid username or password"}, status=status.HTTP_401_UNAUTHORIZED)


class SellerLoginView(APIView):
    permission_classes = [permissions.AllowAny]
    throttle_classes = [LoginRateThrottle]

    def post(self, request):
        username = request.data.get("username") or ""
        locked = _login_locked_response(username)
        if locked:
            return locked
        serializer = SellerTokenObtainSerializer(data=request.data)
        try:
            serializer.is_valid(raise_exception=True)
            _clear_login_failures(username)
            return Response(serializer.validated_data, status=status.HTTP_200_OK)
        except Exception as exc:
            log.warning("Seller login failed for %s: %s", request.data.get("username"), exc)
            _record_login_failure(username)
            if hasattr(exc, "detail") and isinstance(exc.detail, dict):
                return Response(exc.detail, status=status.HTTP_401_UNAUTHORIZED)
            return Response({"detail": "Invalid username or password"}, status=status.HTTP_401_UNAUTHORIZED)


class CloudUserLoginView(APIView):
    permission_classes = [permissions.AllowAny]
    throttle_classes = [LoginRateThrottle]

    def post(self, request):
        username = request.data.get("username") or ""
        locked = _login_locked_response(username)
        if locked:
            return locked
        serializer = CloudUserTokenObtainSerializer(data=request.data)
        try:
            serializer.is_valid(raise_exception=True)
            _clear_login_failures(username)
            return Response(serializer.validated_data, status=status.HTTP_200_OK)
        except Exception as exc:
            log.warning("CloudUser login failed for %s: %s", request.data.get("username"), exc)
            _record_login_failure(username)
            if hasattr(exc, "detail") and isinstance(exc.detail, dict):
                return Response(exc.detail, status=status.HTTP_401_UNAUTHORIZED)
            return Response({"detail": "Invalid username or password"}, status=status.HTTP_401_UNAUTHORIZED)


# Alias for backward compatibility with general /login/ endpoint
LoginView = AdminLoginView


@api_view(["POST"])
@permission_classes([permissions.IsAuthenticated])
def logout_view(request):
    return Response({"message": "Logged out successfully"})


@api_view(["GET"])
@permission_classes([permissions.IsAuthenticated])
def me_view(request):
    if getattr(request.user, "is_anonymous", False) and request.auth and request.auth.get("role") == "CLOUD_USER":
        return Response({
            "id": request.auth.get("user_id"),
            "username": request.auth.get("username"),
            "role": "CLOUD_USER",
            "is_active": True,
        })

    user = request.user
    return Response({
        "id": str(user.id),
        "username": user.username,
        "email": getattr(user, "email", "") or "",
        "role": getattr(user, "role", None),
        "is_active": user.is_active,
    })


# ═══════════════════════════════════════════════════════════════════
# Self-Registration
# ═══════════════════════════════════════════════════════════════════

@api_view(["POST"])
@permission_classes([permissions.AllowAny])
def register_user_view(request):
    """
    POST /api/v1/auth/register/user/
    Cloud User (VM/Rental) self-registration is disabled.
    Cloud users must be created by an admin, partner, or reseller.
    """
    return Response(
        {"detail": "Cloud user self-registration is not available. "
                   "Please contact your administrator, partner, or reseller to provision your account."},
        status=status.HTTP_410_GONE,
    )


@api_view(["POST"])
@permission_classes([permissions.AllowAny])
@transaction.atomic
def register_seller_view(request):
    """
    POST /api/v1/auth/register/seller/
    Partner/Reseller application — inactive/PENDING until admin approves.
    Self-registration is ACTIVE for sellers; only Cloud User self-registration is disabled.
    """
    data = request.data
    first_name = (data.get("first_name") or "").strip()
    last_name = (data.get("last_name") or "").strip()

    full_name = (data.get("full_name") or data.get("name") or f"{first_name} {last_name}").strip()
    if not first_name and full_name:
        parts = full_name.split(" ", 1)
        first_name = parts[0]
        last_name = parts[1] if len(parts) > 1 else ""

    email = (data.get("email") or "").strip()
    phone = (data.get("phone") or "").strip()
    username = (data.get("username") or "").strip().lower()
    password = data.get("password") or ""
    requested_role = (data.get("requested_role") or "PARTNER").strip().upper()

    if not all([username, email, password]) or not (first_name or full_name):
        return Response(
            {"message": "Required registration details missing"},
            status=status.HTTP_400_BAD_REQUEST,
        )

    if not is_valid_mobile(phone):
        return Response({"message": "Enter a valid 10-digit mobile number."}, status=status.HTTP_400_BAD_REQUEST)
    if not cache.get(f"whatsapp_otp_verified_{_clean_phone(phone)}"):
        return Response({"message": "Verify this mobile number with the OTP before registering."}, status=status.HTTP_400_BAD_REQUEST)

    if User.objects.filter(username__iexact=username).exists():
        return Response(
            {"message": "Account username already exists. Try another username."},
            status=status.HTTP_400_BAD_REQUEST,
        )

    if User.objects.filter(email__iexact=email).exists():
        return Response(
            {"message": "An account with this email address already exists."},
            status=status.HTTP_400_BAD_REQUEST,
        )

    # Sellers register as PENDING — admin assigns PARTNER or RESELLER role after approval
    target_role = User.Role.PENDING
    requested_as = "RESELLER" if requested_role == "RESELLER" else "PARTNER"

    user_account = User.objects.create_user(
        username=username,
        email=email,
        password=password,
        first_name=first_name,
        last_name=last_name,
        is_active=False,
        role=target_role,
    )
    # Store the requested role as a note for the admin's approval queue
    cache.delete(f"whatsapp_otp_verified_{_clean_phone(phone)}")

    common_kwargs = {
        "name": full_name or f"{first_name} {last_name}".strip(),
        "company_name": data.get("company_name", ""),
        "email": email,
        "phone": phone,
        "country": data.get("country", ""),
        "state": data.get("state", ""),
        "district": data.get("district", ""),
        "locality": data.get("locality", ""),
        "gst_no": data.get("gst_no", ""),
        "account": user_account,
        "status": "PENDING",
    }

    if requested_as == "RESELLER":
        reseller = Reseller.objects.create(**common_kwargs)
        log.info("New Reseller application: %s (@%s)", full_name, username)
        return Response(
            {"message": "Reseller application submitted successfully. Awaiting admin approval.",
             "id": str(reseller.id)},
            status=status.HTTP_201_CREATED,
        )
    else:
        partner = Partner.objects.create(**common_kwargs)
        log.info("New Partner application: %s (@%s)", full_name, username)
        return Response(
            {"message": "Partner application submitted successfully. Awaiting admin approval.",
             "id": str(partner.id)},
            status=status.HTTP_201_CREATED,
        )


# ═══════════════════════════════════════════════════════════════════
# WhatsApp OTP & Password Reset
# ═══════════════════════════════════════════════════════════════════

def _clean_phone(phone: str) -> str:
    return "".join(filter(str.isdigit, phone or ""))


@api_view(["POST"])
@permission_classes([permissions.AllowAny])
def send_otp_view(request):
    phone = (request.data.get("phone") or "").strip()
    if not phone:
        return Response({"message": "Phone number is required"}, status=status.HTTP_400_BAD_REQUEST)

    clean_phone = _clean_phone(phone)
    if not is_valid_mobile(phone):
        return Response({"message": "Enter a valid 10-digit mobile number, including its country code."}, status=status.HTTP_400_BAD_REQUEST)

    otp = f"{secrets.randbelow(900000) + 100000}"

    cfg = SystemSettings.load()
    if not cfg.wa_enabled or not cfg.wa_api_url or not cfg.wa_api_token or not cfg.wa_vendor_uid:
        return Response(
            {"message": "WhatsApp verification is not configured. Contact the administrator."},
            status=status.HTTP_503_SERVICE_UNAVAILABLE,
        )

    try:
        send_whatsapp_otp(cfg, clean_phone, otp)
        cache.set(f"whatsapp_otp_{clean_phone}", otp, timeout=300)
    except WhatsAppGatewayError as exc:
        log.warning("WhatsApp gateway rejected OTP request: %s", exc)
        return Response(
            {"message": str(exc)},
            status=status.HTTP_502_BAD_GATEWAY,
        )
    except RuntimeError as exc:
        log.warning("WhatsApp gateway rejected OTP request: %s", exc)
        return Response(
            {"message": str(exc)},
            status=status.HTTP_502_BAD_GATEWAY,
        )
    except Exception:
        log.exception("WhatsApp gateway failed to send verification message")
        return Response(
            {"message": "The WhatsApp gateway could not send the verification code."},
            status=status.HTTP_502_BAD_GATEWAY,
        )

    return Response({"message": "OTP sent successfully via WhatsApp"})


@api_view(["POST"])
@permission_classes([permissions.AllowAny])
def verify_otp_view(request):
    phone = (request.data.get("phone") or "").strip()
    otp = (request.data.get("otp") or "").strip()

    if not phone or not otp:
        return Response({"message": "Phone and OTP are required"}, status=status.HTTP_400_BAD_REQUEST)

    clean_phone = _clean_phone(phone)
    verified_key = f"whatsapp_otp_verified_{clean_phone}"
    cached_otp = cache.get(f"whatsapp_otp_{clean_phone}")
    if not cached_otp or str(cached_otp) != str(otp):
        return Response({"message": "Invalid or expired OTP"}, status=status.HTTP_400_BAD_REQUEST)

    cache.set(verified_key, True, timeout=900)
    cache.delete(f"whatsapp_otp_{clean_phone}")
    return Response({"message": "OTP verified successfully"})


@api_view(["POST"])
@permission_classes([permissions.AllowAny])
def reset_password_otp_view(request):
    data = request.data
    method = data.get("method", "OTP")
    username = (data.get("username") or "").strip()
    new_password = data.get("new_password") or ""

    if not username or not new_password:
        return Response({"message": "Username and new password required"}, status=status.HTTP_400_BAD_REQUEST)

    minimum = SystemSettings.load().password_min_length
    if len(new_password) < minimum:
        return Response({"message": f"Password must be at least {minimum} characters"}, status=status.HTTP_400_BAD_REQUEST)

    panel_user = None
    cloud_user = None

    try:
        panel_user = User.objects.get(username=username)
    except User.DoesNotExist:
        try:
            cloud_user = CloudUser.objects.get(username=username)
        except CloudUser.DoesNotExist:
            return Response({"message": "Account not found"}, status=status.HTTP_404_NOT_FOUND)

    if method == "OLD_PASSWORD":
        if cloud_user:
            return Response({"message": "Customers must use WhatsApp OTP to reset their passwords."}, status=status.HTTP_400_BAD_REQUEST)
        old_password = data.get("old_password") or ""
        if not panel_user.check_password(old_password):
            return Response({"message": "Incorrect old password"}, status=status.HTTP_400_BAD_REQUEST)
    elif method == "OTP":
        phone = (data.get("phone") or "").strip()
        otp = (data.get("otp") or "").strip()
        clean_phone = _clean_phone(phone)

        cached_otp = cache.get(f"whatsapp_otp_{clean_phone}")

        if not cached_otp or str(cached_otp) != str(otp):
            return Response({"message": "Invalid or expired OTP"}, status=status.HTTP_400_BAD_REQUEST)
    else:
        return Response({"message": "Invalid method. Use OTP or OLD_PASSWORD"}, status=status.HTTP_400_BAD_REQUEST)

    if panel_user:
        panel_user.set_password(new_password)
        panel_user.save(update_fields=["password"])
        log.info("Password reset completed for Panel Account: %s", username)
    elif cloud_user:
        queue_command(
            user=cloud_user,
            command_type=CommandType.RESET_PASSWORD,
            payload={
                "username": cloud_user.windows_username,
                "new_password": new_password,
                "user_must_change_password": False,
            },
            priority="HIGH",
            auto_dispatch=True
        )
        log.info("Password reset command dispatched to Windows for Cloud User: %s", username)

    return Response({"message": "Password updated successfully"})
