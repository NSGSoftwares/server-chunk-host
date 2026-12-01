from rest_framework.permissions import BasePermission
from rest_framework.request     import Request
from rest_framework.views       import APIView


class IsSuperAdmin(BasePermission):
    """Only SUPER_ADMIN role can perform this action."""

    def has_permission(self, request: Request, view: APIView) -> bool:
        return bool(
            request.user
            and request.user.is_authenticated
            and getattr(request.user, "role", None) == "SUPER_ADMIN"
        )