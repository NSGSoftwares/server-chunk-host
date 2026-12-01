from django.urls import path
from rest_framework_simplejwt.views import TokenRefreshView

from .views import (
    AdminLoginView,
    EmployeeLoginView,
    SellerLoginView,
    CloudUserLoginView,
    LoginView,
    logout_view,
    me_view,
    send_otp_view,
    verify_otp_view,
    reset_password_otp_view,
)
from .serializers import SettingsTokenRefreshSerializer


class SettingsTokenRefreshView(TokenRefreshView):
    serializer_class = SettingsTokenRefreshSerializer

urlpatterns = [
    # ─── Default / Legacy Login Route ─────────────────────────────
    path("login/", LoginView.as_view(), name="login"),

    # ─── Role-Isolated Logins ────────────────────────────────────
    path("admin/login/", AdminLoginView.as_view(), name="admin-login"),
    path("employee/login/", EmployeeLoginView.as_view(), name="employee-login"),
    path("sellers/login/", SellerLoginView.as_view(), name="seller-login"),
    path("user/login/", CloudUserLoginView.as_view(), name="user-login"),

    # ─── Core Auth ───────────────────────────────────────────────
    path("logout/", logout_view, name="logout"),
    path("token/refresh/", SettingsTokenRefreshView.as_view(), name="token_refresh"),
    path("me/", me_view, name="me"),

    # ─── OTP & Recovery ──────────────────────────────────────────
    path("otp/send/", send_otp_view, name="send_otp"),
    path("otp/verify/", verify_otp_view, name="verify_otp"),
    path("password/reset/otp/", reset_password_otp_view, name="reset_password_otp"),
]
