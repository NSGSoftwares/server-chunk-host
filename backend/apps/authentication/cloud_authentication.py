from rest_framework.exceptions import AuthenticationFailed
from rest_framework_simplejwt.authentication import JWTAuthentication

from apps.users.models import CloudUser


class CloudUserPrincipal:
    """Minimal authenticated principal for endpoints scoped to cloud users."""
    is_authenticated = True
    is_anonymous = False
    is_active = True
    role = "CLOUD_USER"

    def __init__(self, cloud_user: CloudUser):
        self.id = cloud_user.id
        self.username = cloud_user.username

    def __str__(self) -> str:
        return self.username


class CloudUserTokenAuthentication(JWTAuthentication):
    """Validate CloudUser JWTs without treating them as AdminUser accounts."""

    def authenticate(self, request):
        header = self.get_header(request)
        if header is None:
            return None
        raw_token = self.get_raw_token(header)
        if raw_token is None:
            return None

        token = self.get_validated_token(raw_token)
        if token.get("role") != "CLOUD_USER":
            raise AuthenticationFailed("A cloud user access token is required.")

        user_id = token.get("user_id")
        try:
            cloud_user = CloudUser.objects.only("id", "username", "status").get(pk=user_id)
        except (CloudUser.DoesNotExist, ValueError, TypeError):
            raise AuthenticationFailed("Cloud user account was not found.")

        if cloud_user.status not in (CloudUser.Status.ACTIVE, CloudUser.Status.EXPIRED):
            raise AuthenticationFailed("Cloud user account is not active.")

        return CloudUserPrincipal(cloud_user), token
