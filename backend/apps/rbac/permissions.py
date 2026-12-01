# apps/rbac/permissions.py
from rest_framework.permissions import BasePermission
from rest_framework.request import Request
from rest_framework.views import APIView
from typing import Any, Union


def _is_super_admin(user: Any) -> bool:
    """Unified Super Admin check."""
    if not user or not user.is_authenticated:
        return False
    return (
        getattr(user, "is_super_admin", False)
        or getattr(user, "role", "") == "SUPER_ADMIN"
        or getattr(user, "is_superuser", False)
    )


def _has_any_privilege(user: Any, privileges: Union[str, list, tuple, None]) -> bool:
    """Check if user has AT LEAST ONE of the given privileges (list or string)."""
    if not user or not user.is_authenticated:
        return False
    if _is_super_admin(user):
        return True
    # Missing action metadata must fail closed. Treating an unconfigured
    # privilege as permission allowed authenticated non-admins through.
    if not privileges:
        return False

    priv_list = privileges if isinstance(privileges, (list, tuple)) else [privileges]

    if hasattr(user, "has_privilege"):
        if any(user.has_privilege(p) for p in priv_list):
            return True

    # Partner accounts use the same stored privilege assignments, while the
    # legacy has_privilege method intentionally only answers for Sub-Admins.
    if hasattr(user, "privilege_codes"):
        try:
            return bool(set(priv_list).intersection(user.privilege_codes()))
        except Exception:
            return False

    try:
        return user.privileges.filter(privilege__in=priv_list).exists()
    except Exception:
        return False


# ═══════════════════════════════════════════════════════════════════
# Role-based Permissions
# ═══════════════════════════════════════════════════════════════════
class IsSuperAdmin(BasePermission):
    message = "Only the Super Admin can perform this action."

    def has_permission(self, request: Request, view: APIView) -> bool:
        return _is_super_admin(request.user)


def _is_system_employee(user: Any) -> bool:
    """True for Super Admin's own employees (employer_type == 'SYSTEM')."""
    if not user or not user.is_authenticated:
        return False
    return (
        getattr(user, "role", "") == "EMPLOYEE"
        and getattr(user, "employer_type", "") == "SYSTEM"
    )


class IsSuperOrSystemEmployee(BasePermission):
    message = "Only Super Admin or System Employee can perform this action."

    def has_permission(self, request: Request, view: APIView) -> bool:
        if not request.user or not request.user.is_authenticated:
            return False
        if _is_super_admin(request.user):
            return True
        return _is_system_employee(request.user)


class IsPartner(BasePermission):
    message = "Only Partners can perform this action."

    def has_permission(self, request: Request, view: APIView) -> bool:
        if not request.user or not request.user.is_authenticated:
            return False
        if _is_super_admin(request.user):
            return True
        return getattr(request.user, "is_partner", False) or getattr(request.user, "role", "") == "PARTNER"


class IsReseller(BasePermission):
    message = "Only Resellers can perform this action."

    def has_permission(self, request: Request, view: APIView) -> bool:
        if not request.user or not request.user.is_authenticated:
            return False
        if _is_super_admin(request.user):
            return True
        return getattr(request.user, "is_reseller", False) or getattr(request.user, "role", "") == "RESELLER"


# ═══════════════════════════════════════════════════════════════════
# Privilege-based Permissions
# ═══════════════════════════════════════════════════════════════════
class HasPrivilege(BasePermission):
    """
    Checks System Employee privileges. Super Admin ALWAYS bypasses.

    Usage:
        permission_classes = [HasPrivilege]
        required_privilege = Privilege.CREATE_CLOUD_USER
        # OR list for OR-logic:
        required_privilege = [Privilege.CREATE_PARTNER, Privilege.APPROVE_SELLER_REGISTRATION]
    """
    message = "You don't have permission to perform this action."

    def has_permission(self, request: Request, view: APIView) -> bool:
        if not request.user or not request.user.is_authenticated:
            return False
        if _is_super_admin(request.user):
            return True
        if not _is_system_employee(request.user):
            return False
        privilege = getattr(view, "required_privilege", None)
        return _has_any_privilege(request.user, privilege)


class HasPartnerPrivilege(BasePermission):
    """Checks Partner (or Partner Employee) privileges. Super Admin ALWAYS bypasses."""
    message = "You don't have partner permission to perform this action."

    def has_permission(self, request: Request, view: APIView) -> bool:
        if not request.user or not request.user.is_authenticated:
            return False
        if _is_super_admin(request.user):
            return True
        role = getattr(request.user, "role", "")
        if role == "PARTNER" or (role == "EMPLOYEE" and getattr(request.user, "employer_type", "") == "PARTNER"):
            privilege = getattr(view, "required_partner_privilege", None)
            return _has_any_privilege(request.user, privilege)
        return False


class HasAnyPrivilege(BasePermission):
    """
    Universal check for System Employee / Partner / Partner Employee / Reseller / Reseller Employee
    with role-based & hierarchy-based branching. Super Admin ALWAYS bypasses.

    Usage:
        permission_classes = [HasAnyPrivilege]
        required_privilege = Privilege.CREATE_CLOUD_USER
        required_partner_privilege = PartnerPrivilege.PARTNER_CREATE_USER
        required_reseller_privilege = ResellerPrivilege.RESELLER_CREATE_USER  # optional
        allow_reseller = True  # optional fallback for non-privileged reseller endpoints
    """
    message = "You don't have permission to perform this action."

    def has_permission(self, request: Request, view: APIView) -> bool:
        if not request.user or not request.user.is_authenticated:
            return False
        if _is_super_admin(request.user):
            return True

        role = getattr(request.user, "role", "")

        if role == "EMPLOYEE":
            emp_type = getattr(request.user, "employer_type", "")
            if emp_type == "SYSTEM":
                return _has_any_privilege(request.user, getattr(view, "required_privilege", None))
            if emp_type == "PARTNER":
                return _has_any_privilege(request.user, getattr(view, "required_partner_privilege", None))
            if emp_type == "RESELLER":
                res_priv = getattr(view, "required_reseller_privilege", None)
                if res_priv:
                    return _has_any_privilege(request.user, res_priv)
                return False
            return False

        if role == "PARTNER":
            return _has_any_privilege(request.user, getattr(view, "required_partner_privilege", None))

        if role == "RESELLER":
            res_priv = getattr(view, "required_reseller_privilege", None)
            if res_priv and _has_any_privilege(request.user, res_priv):
                return True
            return bool(getattr(view, "allow_reseller", False))

        return False
