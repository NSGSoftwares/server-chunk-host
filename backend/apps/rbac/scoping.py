# apps/rbac/scoping.py
"""Query scoping — enforces data isolation per role."""
from typing import Any
from django.core.exceptions import ObjectDoesNotExist
from django.db.models import QuerySet


def _is_super(user: Any) -> bool:
    return (
        getattr(user, "is_super_admin", False)
        or getattr(user, "role", "") == "SUPER_ADMIN"
        or getattr(user, "is_superuser", False)
    )


def _is_system_employee(user: Any) -> bool:
    return (
        getattr(user, "role", "") == "EMPLOYEE"
        and getattr(user, "employer_type", "") == "SYSTEM"
    )


def _is_partner_side(user: Any) -> bool:
    role = getattr(user, "role", "")
    return role == "PARTNER" or (
        role == "EMPLOYEE" and getattr(user, "employer_type", "") == "PARTNER"
    )


def _is_reseller_side(user: Any) -> bool:
    role = getattr(user, "role", "")
    return role == "RESELLER" or (
        role == "EMPLOYEE" and getattr(user, "employer_type", "") == "RESELLER"
    )


def _get_partner_obj(user: Any):
    if getattr(user, "role", "") == "PARTNER":
        return user.partner_profile
    if getattr(user, "role", "") == "EMPLOYEE" and getattr(user, "parent_partner", None):
        return user.parent_partner
    raise ObjectDoesNotExist("No partner associated")


def _get_reseller_obj(user: Any):
    if getattr(user, "role", "") == "RESELLER":
        return user.reseller_profile
    if getattr(user, "role", "") == "EMPLOYEE" and getattr(user, "parent_reseller", None):
        return user.parent_reseller
    raise ObjectDoesNotExist("No reseller associated")


def scope_cloud_users(qs: QuerySet, user: Any) -> QuerySet:
    if not user or not getattr(user, "is_authenticated", False):
        return qs.none()

    from apps.rbac.constants import Privilege

    # Super Admin sees everything
    if _is_super(user):
        return qs

    # System Employee: needs any read-related privilege to see users
    if _is_system_employee(user):
        if not hasattr(user, "has_privilege"):
            return qs.none()
        if user.has_privilege(Privilege.VIEW_ALL_CLOUD_USERS):
            return qs
        if any(user.has_privilege(p) for p in (
            Privilege.VIEW_OWN_CLOUD_USERS,
            Privilege.UPDATE_OWN_CLOUD_USERS,
            Privilege.DELETE_OWN_CLOUD_USERS,
            Privilege.CREATE_CLOUD_USER,
            Privilege.MANAGE_PURCHASES,
            Privilege.VIEW_PAYMENT_HISTORY,
        )):
            return qs.filter(created_by=user)
        return qs.none()

    # Partner (or Partner's Employee): own users + their resellers' users
    if _is_partner_side(user):
        try:
            partner = _get_partner_obj(user)
            return qs.filter(owner_partner=partner) | qs.filter(owner_reseller__partner=partner)
        except ObjectDoesNotExist:
            return qs.none()

    # Reseller (or Reseller's Employee): only own users
    if _is_reseller_side(user):
        try:
            reseller = _get_reseller_obj(user)
            return qs.filter(owner_reseller=reseller)
        except ObjectDoesNotExist:
            return qs.none()

    return qs.none()


def scope_partners(qs: QuerySet, user: Any) -> QuerySet:
    if not user or not getattr(user, "is_authenticated", False):
        return qs.none()

    from apps.rbac.constants import Privilege

    if _is_super(user):
        return qs

    if _is_system_employee(user):
        if not hasattr(user, "has_privilege"):
            return qs.none()
        if any(user.has_privilege(p) for p in (
            Privilege.VIEW_ALL_PARTNERS,
            Privilege.UPDATE_ALL_PARTNERS,
            Privilege.DELETE_ALL_PARTNERS,
        )):
            return qs
        if user.has_privilege(Privilege.APPROVE_SELLER_REGISTRATION):
            return qs.filter(status="PENDING")
        if any(user.has_privilege(p) for p in (
            Privilege.VIEW_OWN_PARTNERS,
            Privilege.UPDATE_OWN_PARTNERS,
            Privilege.DELETE_OWN_PARTNERS,
        )):
            return qs.filter(created_by=user)
        return qs.none()

    if _is_partner_side(user):
        try:
            p = _get_partner_obj(user)
            return qs.filter(id=p.id)
        except ObjectDoesNotExist:
            return qs.none()

    if _is_reseller_side(user):
        try:
            r = _get_reseller_obj(user)
            return qs.filter(id=r.partner_id) if r.partner_id else qs.none()
        except ObjectDoesNotExist:
            return qs.none()

    return qs.none()


def scope_resellers(qs: QuerySet, user: Any) -> QuerySet:
    if not user or not getattr(user, "is_authenticated", False):
        return qs.none()

    from apps.rbac.constants import Privilege

    if _is_super(user):
        return qs

    if _is_system_employee(user):
        if not hasattr(user, "has_privilege"):
            return qs.none()
        if any(user.has_privilege(p) for p in (
            Privilege.VIEW_ALL_RESELLERS,
            Privilege.UPDATE_ALL_RESELLERS,
            Privilege.DELETE_ALL_RESELLERS,
        )):
            return qs
        if user.has_privilege(Privilege.APPROVE_SELLER_REGISTRATION):
            return qs.filter(status="PENDING")
        if any(user.has_privilege(p) for p in (
            Privilege.VIEW_OWN_RESELLERS,
            Privilege.UPDATE_OWN_RESELLERS,
            Privilege.DELETE_OWN_RESELLERS,
        )):
            return qs.filter(created_by=user)
        return qs.none()

    if _is_partner_side(user):
        try:
            p = _get_partner_obj(user)
            return qs.filter(partner=p)
        except ObjectDoesNotExist:
            return qs.none()

    if _is_reseller_side(user):
        try:
            r = _get_reseller_obj(user)
            return qs.filter(id=r.id)
        except ObjectDoesNotExist:
            return qs.none()

    return qs.none()


def scope_employees(qs: QuerySet, user: Any) -> QuerySet:
    """Scope Employee accounts by hierarchical ownership."""
    if not user or not getattr(user, "is_authenticated", False):
        return qs.none()

    from apps.rbac.constants import Privilege

    if _is_super(user):
        return qs

    if _is_system_employee(user):
        if not hasattr(user, "has_privilege"):
            return qs.none()
        if any(user.has_privilege(p) for p in (
            Privilege.VIEW_ALL_EMPLOYEES,
            Privilege.UPDATE_ALL_EMPLOYEES,
            Privilege.DELETE_ALL_EMPLOYEES,
        )):
            return qs
        if any(user.has_privilege(p) for p in (
            Privilege.VIEW_OWN_EMPLOYEES,
            Privilege.UPDATE_OWN_EMPLOYEES,
            Privilege.DELETE_OWN_EMPLOYEES,
            Privilege.CREATE_EMPLOYEE,
        )):
            return qs.filter(created_by=user)
        return qs.none()

    if _is_partner_side(user):
        try:
            p = _get_partner_obj(user)
            return qs.filter(parent_partner=p)
        except ObjectDoesNotExist:
            return qs.none()

    if _is_reseller_side(user):
        try:
            r = _get_reseller_obj(user)
            return qs.filter(parent_reseller=r)
        except ObjectDoesNotExist:
            return qs.none()

    return qs.none()
