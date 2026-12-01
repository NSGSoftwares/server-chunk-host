# apps/rbac/views.py

from typing import Any
import logging

from django.contrib.auth import get_user_model
from django.db import transaction
from django.db.models import Count, ProtectedError
from django.db.utils import IntegrityError
from django_filters.rest_framework import DjangoFilterBackend
from rest_framework import serializers, status, viewsets, permissions
from rest_framework.decorators import action, api_view, permission_classes
from rest_framework.exceptions import ValidationError as DRFValidationError
from rest_framework.filters import OrderingFilter, SearchFilter
from rest_framework.request import Request
from rest_framework.response import Response

from apps.audit.utils import log_action
from .constants import (
    PRIVILEGE_GROUPS,
    PARTNER_PRIVILEGE_GROUPS,
    RESELLER_PRIVILEGE_GROUPS,
    Privilege,
    PartnerPrivilege,
    ResellerPrivilege,
)
from .models import Partner, Reseller, AccountPrivilege, DelegatablePrivilege, PrivilegeGroup
from .permissions import HasAnyPrivilege, IsSuperAdmin, IsSuperOrSystemEmployee
from .scoping import scope_partners, scope_resellers, scope_employees
from .serializers import (
    CreateEmployeeSerializer, PartnerSerializer, ResellerSerializer,
    EmployeeSerializer, UpdatePrivilegesSerializer, CreateResellerSerializer,
    CreatePartnerSerializer, PrivilegeGroupSerializer,
    MasterAccountSerializer, AssignRoleSerializer,
    ChangeRoleSerializer,
)

User = get_user_model()
log = logging.getLogger(__name__)


# ═══════════════════════════════════════════════════════════════════
# Helpers
# ═══════════════════════════════════════════════════════════════════
def _ip(r: Request) -> str:
    fw = r.META.get("HTTP_X_FORWARDED_FOR")
    return fw.split(",")[0].strip() if fw else r.META.get("REMOTE_ADDR", "")


def _is_super(user: Any) -> bool:
    if not user or not user.is_authenticated:
        return False
    return (
        getattr(user, "is_super_admin", False)
        or getattr(user, "role", "") == "SUPER_ADMIN"
        or getattr(user, "is_superuser", False)
    )


def _safe_log(request: Request, action_name: str, target: str,
              target_type: str, details: str) -> None:
    try:
        log_action(
            actor=request.user, action=action_name, target=target,
            target_type=target_type, details=details, ip_address=_ip(request),
        )
    except Exception as exc:
        log.warning("Audit log failed for %s: %s", action_name, exc)


def _error_response(exc: Exception) -> Response:
    if isinstance(exc, DRFValidationError):
        return Response(exc.detail, status=status.HTTP_400_BAD_REQUEST)
    return Response({"detail": str(exc)}, status=status.HTTP_400_BAD_REQUEST)


def _sync_privileges(user, codes: set[str], granted_by) -> None:
    """Replace a user's privileges in one shot."""
    existing = set(user.privileges.values_list("privilege", flat=True))
    to_add = codes - existing
    to_remove = existing - codes
    if to_remove:
        user.privileges.filter(privilege__in=to_remove).delete()
    for code in to_add:
        AccountPrivilege.objects.create(
            account=user, privilege=code, granted_by=granted_by
        )


def _sync_delegatable_privileges(user, codes: set[str], granted_by) -> None:
    """Replace a Partner/Reseller's delegatable employee privilege pool in one shot."""
    existing = set(user.delegatable_privileges.values_list("privilege", flat=True))
    to_add = codes - existing
    to_remove = existing - codes
    if to_remove:
        user.delegatable_privileges.filter(privilege__in=to_remove).delete()
    for code in to_add:
        DelegatablePrivilege.objects.create(
            account=user, privilege=code, granted_by=granted_by
        )


def _get_actor_privileges(actor) -> set[str]:
    """Return the set of privilege codes for the actor."""
    if not actor or not actor.is_authenticated:
        return set()
    try:
        if hasattr(actor, "privilege_codes"):
            return set(actor.privilege_codes())
        return set(actor.privileges.values_list("privilege", flat=True))
    except Exception:
        return set()


def _profile_defaults(user, badge, partner: Partner | None = None) -> dict:
    """Build defaults dict for Partner/Reseller from a User profile."""
    data = {
        "name": f"{user.first_name} {user.last_name}".strip() or user.username,
        "email": user.email,
        "phone": getattr(user, "phone", ""),
        "company_name": getattr(user, "company_name", ""),
        "country": getattr(user, "country", ""),
        "state": getattr(user, "state", ""),
        "district": getattr(user, "district", ""),
        "locality": getattr(user, "locality", ""),
        "gst_no": getattr(user, "gst_no", ""),
        "status": "ACTIVE",
    }
    if badge is not None:
        data["badge"] = badge
    if partner is not None:
        data["partner"] = partner
    return data


# ═══════════════════════════════════════════════════════════════════
# Master Account (Two-phase creation + Role Change)
# ═══════════════════════════════════════════════════════════════════
class MasterAccountViewSet(viewsets.ModelViewSet):
    """
    Two-phase account management + role change:
      POST /accounts/                     → Phase 1 (create base account, PENDING)
      POST /accounts/{id}/assign-role/    → Phase 2 (role + config)
      POST /accounts/{id}/change-role/    → Reset role (wipes assignments)
      GET  /accounts/?pending=true        → list pending accounts
    """
    queryset = User.objects.exclude(role=User.Role.SUPER_ADMIN).order_by("-date_joined")
    serializer_class = MasterAccountSerializer
    filter_backends = [DjangoFilterBackend, SearchFilter, OrderingFilter]
    search_fields = ["username", "email", "first_name", "last_name", "phone"]
    ordering = ["-date_joined"]

    def get_permissions(self):
        user = getattr(self.request, "user", None)
        if _is_super(user):
            return [permissions.IsAuthenticated()]

        if self.action in ("list", "retrieve"):
            self.required_privilege = [
                Privilege.CREATE_PARTNER, Privilege.CREATE_RESELLER,
                Privilege.CREATE_EMPLOYEE, Privilege.APPROVE_SELLER_REGISTRATION,
            ]
            self.required_partner_privilege = [
                PartnerPrivilege.PARTNER_CREATE_RESELLER,
                PartnerPrivilege.PARTNER_APPROVE_RESELLER,
                PartnerPrivilege.PARTNER_CREATE_EMPLOYEE,
            ]
            self.required_reseller_privilege = [
                ResellerPrivilege.RESELLER_CREATE_EMPLOYEE,
            ]
            return [HasAnyPrivilege()]

        if self.action == "create":
            self.required_privilege = [
                Privilege.CREATE_PARTNER, Privilege.CREATE_RESELLER, Privilege.CREATE_EMPLOYEE,
            ]
            self.required_partner_privilege = [
                PartnerPrivilege.PARTNER_CREATE_RESELLER,
                PartnerPrivilege.PARTNER_CREATE_EMPLOYEE,
            ]
            self.required_reseller_privilege = [
                ResellerPrivilege.RESELLER_CREATE_EMPLOYEE,
            ]
            return [HasAnyPrivilege()]

        if self.action == "assign_role":
            role = self.request.data.get("role")
            if role == User.Role.EMPLOYEE:
                self.required_privilege = [Privilege.CREATE_EMPLOYEE]
                self.required_partner_privilege = [PartnerPrivilege.PARTNER_CREATE_EMPLOYEE]
                self.required_reseller_privilege = [ResellerPrivilege.RESELLER_CREATE_EMPLOYEE]
            elif role == User.Role.PARTNER:
                self.required_privilege = [Privilege.CREATE_PARTNER, Privilege.APPROVE_SELLER_REGISTRATION]
                self.required_partner_privilege = None
                self.required_reseller_privilege = None
            elif role == User.Role.RESELLER:
                self.required_privilege = [Privilege.CREATE_RESELLER, Privilege.APPROVE_SELLER_REGISTRATION]
                self.required_partner_privilege = [PartnerPrivilege.PARTNER_CREATE_RESELLER, PartnerPrivilege.PARTNER_APPROVE_RESELLER]
                self.required_reseller_privilege = None
            else:
                return [IsSuperAdmin()]
            return [HasAnyPrivilege()]

        if self.action == "change_role":
            self.required_privilege = [
                Privilege.CHANGE_ROLE_ALL_PARTNERS,
                Privilege.CHANGE_ROLE_OWN_PARTNERS,
                Privilege.CHANGE_ROLE_ALL_RESELLERS,
                Privilege.CHANGE_ROLE_OWN_RESELLERS,
            ]
            self.required_partner_privilege = None
            return [HasAnyPrivilege()]

        return [IsSuperOrSystemEmployee()]

    def get_queryset(self):
        qs = super().get_queryset()
        if not _is_super(self.request.user):
            qs = qs.filter(created_by=self.request.user)
        if self.request.query_params.get("pending") == "true":
            qs = qs.filter(role=User.Role.PENDING)
        return qs

    def create(self, request, *args, **kwargs):
        try:
            with transaction.atomic():
                srz = self.get_serializer(data=request.data, context={"request": request})
                srz.is_valid(raise_exception=True)
                user = srz.save()
            _safe_log(request, "ACCOUNT_CREATED", user.username, "USER",
                      "Master account created (pending role)")
            return Response(
                MasterAccountSerializer(user).data,
                status=status.HTTP_201_CREATED,
            )
        except Exception as e:
            log.exception("Account create failed: %s", e)
            return _error_response(e)

    @action(detail=True, methods=["post"], url_path="assign-role")
    def assign_role(self, request: Request, pk: str | None = None) -> Response:
        """Phase 2 — assign role, privileges/delegatable_privileges/badge/parent."""
        try:
            user = self.get_object()
            srz = AssignRoleSerializer(data=request.data, context={"request": request})
            srz.is_valid(raise_exception=True)
            data = srz.validated_data
            role = data["role"]
            actor = request.user

            with transaction.atomic():
                priv_codes: set[str] = set(data.get("privileges", []))
                delegatable_codes: set[str] = set(data.get("delegatable_privileges", []))
                gid = data.get("privilege_group_id")
                if gid:
                    try:
                        pg = PrivilegeGroup.objects.get(id=gid)
                        priv_codes.update(pg.privileges)
                    except PrivilegeGroup.DoesNotExist:
                        raise serializers.ValidationError(
                            {"privilege_group_id": "Privilege group not found"}
                        )

                if role == User.Role.EMPLOYEE:
                    parent_partner = None
                    parent_reseller = None
                    actor_role = getattr(actor, "role", "")
                    actor_emp_type = getattr(actor, "employer_type", "")

                    if actor_role == User.Role.PARTNER:
                        parent_partner = actor.partner_profile
                    elif actor_role == User.Role.EMPLOYEE and actor_emp_type == "PARTNER":
                        parent_partner = actor.parent_partner
                    elif actor_role == User.Role.RESELLER:
                        parent_reseller = actor.reseller_profile
                    elif actor_role == User.Role.EMPLOYEE and actor_emp_type == "RESELLER":
                        parent_reseller = actor.parent_reseller
                    else:
                        if data.get("reseller_id"):
                            try:
                                parent_reseller = Reseller.objects.get(id=data["reseller_id"])
                            except Reseller.DoesNotExist:
                                raise serializers.ValidationError({"reseller_id": "Reseller not found"})
                        elif data.get("partner_id"):
                            try:
                                parent_partner = Partner.objects.get(id=data["partner_id"])
                            except Partner.DoesNotExist:
                                raise serializers.ValidationError({"partner_id": "Partner not found"})

                    # Enforce delegatable pool when created by Partner/Reseller side
                    if not _is_super(actor) and not (actor_role == User.Role.EMPLOYEE and actor_emp_type == "SYSTEM"):
                        owner_acc = (
                            parent_partner.account if parent_partner
                            else (parent_reseller.account if parent_reseller else None)
                        )
                        allowed_pool = set(owner_acc.delegatable_privilege_codes()) if owner_acc else set()
                        disallowed = [p for p in priv_codes if p not in allowed_pool]
                        if disallowed:
                            raise serializers.ValidationError({
                                "privileges": f"Not permitted to delegate: {disallowed}"
                            })

                    user.role = role
                    user.is_active = True
                    user.parent_partner = parent_partner
                    user.parent_reseller = parent_reseller
                    user.save(update_fields=["role", "is_active", "parent_partner", "parent_reseller"])
                    _sync_privileges(user, priv_codes, actor)

                elif role == User.Role.PARTNER:
                    user.role = role
                    user.is_active = True
                    user.parent_partner = None
                    user.parent_reseller = None
                    user.save(update_fields=["role", "is_active", "parent_partner", "parent_reseller"])
                    defaults = _profile_defaults(user, data.get("badge", Partner.Badge.BASE))
                    partner, _created = Partner.objects.get_or_create(
                        account=user, defaults=defaults,
                    )
                    partner.badge = data.get("badge", Partner.Badge.BASE)
                    partner.status = "ACTIVE"
                    partner.save(update_fields=["badge", "status"])
                    _sync_privileges(user, priv_codes, actor)
                    _sync_delegatable_privileges(user, delegatable_codes, actor)

                elif role == User.Role.RESELLER:
                    parent = None
                    actor_role = getattr(actor, "role", "")
                    actor_emp_type = getattr(actor, "employer_type", "")
                    if actor_role == User.Role.PARTNER:
                        parent = actor.partner_profile
                    elif actor_role == User.Role.EMPLOYEE and actor_emp_type == "PARTNER":
                        parent = actor.parent_partner
                    elif data.get("partner_id"):
                        try:
                            parent = Partner.objects.get(id=data["partner_id"])
                        except Partner.DoesNotExist:
                            raise serializers.ValidationError({"partner_id": "Partner not found"})
                    if not parent:
                        raise serializers.ValidationError({"partner_id": "Partner is required for Reseller"})

                    user.role = role
                    user.is_active = True
                    user.parent_partner = None
                    user.parent_reseller = None
                    user.save(update_fields=["role", "is_active", "parent_partner", "parent_reseller"])
                    reseller_defaults = _profile_defaults(user, badge=None, partner=parent)
                    Reseller.objects.get_or_create(
                        account=user, defaults=reseller_defaults,
                    )
                    _sync_privileges(user, priv_codes, actor)
                    _sync_delegatable_privileges(user, delegatable_codes, actor)

            _safe_log(request, "ROLE_ASSIGNED", user.username, "USER", f"Role={role}")
            return Response(MasterAccountSerializer(user).data)
        except Exception as e:
            log.exception("Role assignment failed: %s", e)
            return _error_response(e)

    @action(detail=False, methods=["post"], url_path=r"change-role/(?P<lookup>[^/.]+)")
    def change_role(self, request: Request, lookup: str) -> Response:
        """
        Reset target user to PENDING.
    
        `lookup` accepts:
          • AdminUser (account) primary key (int/uuid)
          • Partner uuid
          • Reseller uuid
        """
        try:
            user = self._resolve_target(lookup)
            if not user:
                return Response(
                    {"detail": "Target account not found"},
                    status=status.HTTP_404_NOT_FOUND,
                )
    
            if user.role == User.Role.PENDING:
                return Response(
                    {"detail": "User already pending role assignment"},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            if user.role == User.Role.SUPER_ADMIN:
                return Response(
                    {"detail": "Cannot change role of Super Admin"},
                    status=status.HTTP_403_FORBIDDEN,
                )
    
            # Scope check for non-super callers
            if not _is_super(request.user):
                self._enforce_change_role_scope(request.user, user)
    
            srz = ChangeRoleSerializer(data=request.data)
            srz.is_valid(raise_exception=True)
    
            old_role = user.role
    
            with transaction.atomic():
                if old_role == User.Role.PARTNER:
                    Partner.objects.filter(account=user).delete()
                elif old_role == User.Role.RESELLER:
                    Reseller.objects.filter(account=user).delete()
    
                user.privileges.all().delete()
                user.delegatable_privileges.all().delete()
                user.parent_partner = None
                user.parent_reseller = None
                user.role = User.Role.PENDING
                user.is_active = False
                user.save(update_fields=["role", "is_active", "parent_partner", "parent_reseller"])
    
            _safe_log(
                request, "ROLE_RESET", user.username, "USER",
                f"Role reset from {old_role} → PENDING",
            )
            return Response(MasterAccountSerializer(user).data)
        except Exception as e:
            log.exception("Role change failed: %s", e)
            return _error_response(e)
    
    def _resolve_target(self, lookup: str):
        """Return AdminUser resolved from user pk, partner uuid, or reseller uuid."""
        # 1) Try direct User pk
        try:
            return User.objects.get(pk=lookup)
        except (User.DoesNotExist, ValueError, TypeError):
            pass
        
        # 2) Try Partner uuid → its account
        try:
            p = Partner.objects.select_related("account").get(pk=lookup)
            if p.account:
                return p.account
        except (Partner.DoesNotExist, ValueError, TypeError):
            pass
        
        # 3) Try Reseller uuid → its account
        try:
            r = Reseller.objects.select_related("account").get(pk=lookup)
            if r.account:
                return r.account
        except (Reseller.DoesNotExist, ValueError, TypeError):
            pass
        
        return None
    
    def _enforce_change_role_scope(self, actor, target):
        """Verify caller has the correct 'all vs own' privilege for target's role."""
        target_role = target.role
        privs = _get_actor_privileges(actor)

        if target_role == User.Role.PARTNER:
            if Privilege.CHANGE_ROLE_ALL_PARTNERS in privs:
                return
            if (Privilege.CHANGE_ROLE_OWN_PARTNERS in privs
                    and getattr(target, "created_by_id", None) == actor.id):
                return
            raise DRFValidationError({
                "detail": "You do not have privilege to change this Partner's role."
            })

        if target_role == User.Role.RESELLER:
            if Privilege.CHANGE_ROLE_ALL_RESELLERS in privs:
                return
            if (Privilege.CHANGE_ROLE_OWN_RESELLERS in privs
                    and getattr(target, "created_by_id", None) == actor.id):
                return
            raise DRFValidationError({
                "detail": "You do not have privilege to change this Reseller's role."
            })

        if target_role == User.Role.EMPLOYEE:
            raise DRFValidationError({
                "detail": "Only Super Admin may change an Employee's role."
            })


# ═══════════════════════════════════════════════════════════════════
# Employee (Hierarchical: System / Partner / Reseller)
# ═══════════════════════════════════════════════════════════════════
class EmployeeViewSet(viewsets.ModelViewSet):
    queryset = (
        User.objects.filter(role=User.Role.EMPLOYEE)
        .select_related("parent_partner", "parent_reseller")
        .prefetch_related("privileges")
    )
    filter_backends = [DjangoFilterBackend, SearchFilter, OrderingFilter]
    search_fields = ["username", "email", "first_name", "last_name"]
    ordering = ["-date_joined"]

    def get_serializer_class(self):
        if self.action == "create":
            return CreateEmployeeSerializer
        return EmployeeSerializer

    def get_queryset(self):
        qs = scope_employees(super().get_queryset(), self.request.user)
        emp_type = self.request.query_params.get("employer_type")
        if emp_type == "SYSTEM":
            qs = qs.filter(parent_partner__isnull=True, parent_reseller__isnull=True)
        elif emp_type == "PARTNER":
            qs = qs.filter(parent_partner__isnull=False)
        elif emp_type == "RESELLER":
            qs = qs.filter(parent_reseller__isnull=False)
        return qs

    def get_permissions(self):
        user = getattr(self.request, "user", None)
        if _is_super(user):
            return [permissions.IsAuthenticated()]

        if self.action in ("list", "retrieve"):
            self.required_privilege = [
                Privilege.VIEW_ALL_EMPLOYEES,
                Privilege.VIEW_OWN_EMPLOYEES,
                Privilege.CREATE_EMPLOYEE,
            ]
            self.required_partner_privilege = [
                PartnerPrivilege.PARTNER_VIEW_EMPLOYEES,
                PartnerPrivilege.PARTNER_CREATE_EMPLOYEE,
            ]
            self.required_reseller_privilege = [
                ResellerPrivilege.RESELLER_VIEW_EMPLOYEES,
                ResellerPrivilege.RESELLER_CREATE_EMPLOYEE,
            ]
            return [HasAnyPrivilege()]

        if self.action == "create":
            self.required_privilege = Privilege.CREATE_EMPLOYEE
            self.required_partner_privilege = PartnerPrivilege.PARTNER_CREATE_EMPLOYEE
            self.required_reseller_privilege = ResellerPrivilege.RESELLER_CREATE_EMPLOYEE
            return [HasAnyPrivilege()]

        if self.action in ("update", "partial_update"):
            self.required_privilege = [
                Privilege.UPDATE_ALL_EMPLOYEES,
                Privilege.UPDATE_OWN_EMPLOYEES,
            ]
            self.required_partner_privilege = PartnerPrivilege.PARTNER_UPDATE_EMPLOYEE
            self.required_reseller_privilege = ResellerPrivilege.RESELLER_UPDATE_EMPLOYEE
            return [HasAnyPrivilege()]

        if self.action == "destroy":
            self.required_privilege = [
                Privilege.DELETE_ALL_EMPLOYEES,
                Privilege.DELETE_OWN_EMPLOYEES,
            ]
            self.required_partner_privilege = PartnerPrivilege.PARTNER_DELETE_EMPLOYEE
            self.required_reseller_privilege = ResellerPrivilege.RESELLER_DELETE_EMPLOYEE
            return [HasAnyPrivilege()]

        if self.action in ("suspend", "activate"):
            self.required_privilege = Privilege.SUSPEND_EMPLOYEE
            self.required_partner_privilege = PartnerPrivilege.PARTNER_SUSPEND_EMPLOYEE
            self.required_reseller_privilege = ResellerPrivilege.RESELLER_SUSPEND_EMPLOYEE
            return [HasAnyPrivilege()]

        if self.action == "update_privileges":
            self.required_privilege = Privilege.MANAGE_EMPLOYEE_PRIVILEGES
            self.required_partner_privilege = PartnerPrivilege.PARTNER_MANAGE_EMPLOYEE_PRIVILEGES
            self.required_reseller_privilege = ResellerPrivilege.RESELLER_MANAGE_EMPLOYEE_PRIVILEGES
            return [HasAnyPrivilege()]

        return [IsSuperOrSystemEmployee()]

    def create(self, request, *args, **kwargs):
        try:
            with transaction.atomic():
                srz = self.get_serializer(data=request.data, context={"request": request})
                srz.is_valid(raise_exception=True)
                user = srz.save()
            _safe_log(request, "EMPLOYEE_CREATED", user.username, "USER",
                      f"Created Employee {user.username} ({user.employer_type})")
            return Response(EmployeeSerializer(user).data, status=status.HTTP_201_CREATED)
        except Exception as e:
            log.exception("Employee create failed: %s", e)
            return _error_response(e)

    def destroy(self, request, *args, **kwargs):
        user = None
        try:
            user = self.get_object()
            username = user.username
            with transaction.atomic():
                user.privileges.all().delete()
                User.objects.filter(created_by=user).update(created_by=None)
                user.delete()
            _safe_log(request, "EMPLOYEE_DELETED", username, "USER", "Deleted Employee")
            return Response(status=status.HTTP_204_NO_CONTENT)
        except (ProtectedError, IntegrityError) as e:
            log.warning("Cannot delete employee %s: %s", getattr(user, "username", ""), e)
            return Response(
                {"detail": "Cannot delete this Employee because dependent records exist. "
                           "Please suspend the account instead."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        except Exception as e:
            log.exception("Error deleting employee: %s", e)
            return Response({"detail": f"Failed to delete Employee: {str(e)}"},
                            status=status.HTTP_400_BAD_REQUEST)

    @action(detail=True, methods=["put"], url_path="privileges")
    def update_privileges(self, request, pk=None):
        try:
            emp = self.get_object()
            srz = UpdatePrivilegesSerializer(data=request.data)
            srz.is_valid(raise_exception=True)
            codes = set(srz.validated_data.get("privileges", []))

            # Enforce delegatable privilege pool if actor is Partner/Reseller side
            actor = request.user
            actor_role = getattr(actor, "role", "")
            actor_emp_type = getattr(actor, "employer_type", "")
            is_super_or_sys = _is_super(actor) or (actor_role == User.Role.EMPLOYEE and actor_emp_type == "SYSTEM")
            if not is_super_or_sys:
                owner_acc = None
                if emp.parent_partner and emp.parent_partner.account:
                    owner_acc = emp.parent_partner.account
                elif emp.parent_reseller and emp.parent_reseller.account:
                    owner_acc = emp.parent_reseller.account
                allowed_pool = set(owner_acc.delegatable_privilege_codes()) if owner_acc else set()
                disallowed = [p for p in codes if p not in allowed_pool]
                if disallowed:
                    return Response(
                        {"privileges": f"Not permitted to delegate: {disallowed}"},
                        status=status.HTTP_400_BAD_REQUEST,
                    )

            _sync_privileges(emp, codes, request.user)
            _safe_log(request, "PRIVILEGES_UPDATED", emp.username, "USER", "Updated employee privileges")
            return Response(EmployeeSerializer(emp).data)
        except Exception as e:
            log.exception("Employee update_privileges failed: %s", e)
            return _error_response(e)

    @action(detail=True, methods=["post"])
    def suspend(self, request, pk=None):
        try:
            emp = self.get_object()
            emp.is_active = False
            emp.save(update_fields=["is_active"])
            _safe_log(request, "EMPLOYEE_SUSPENDED", emp.username, "USER", "Suspended Employee")
            return Response(EmployeeSerializer(emp).data)
        except Exception as e:
            return _error_response(e)

    @action(detail=True, methods=["post"])
    def activate(self, request, pk=None):
        try:
            emp = self.get_object()
            emp.is_active = True
            emp.save(update_fields=["is_active"])
            _safe_log(request, "EMPLOYEE_ACTIVATED", emp.username, "USER", "Activated Employee")
            return Response(EmployeeSerializer(emp).data)
        except Exception as e:
            return _error_response(e)


# ═══════════════════════════════════════════════════════════════════
# Partner
# ═══════════════════════════════════════════════════════════════════
class PartnerViewSet(viewsets.ModelViewSet):
    queryset = Partner.objects.select_related("account").all()
    serializer_class = PartnerSerializer
    filter_backends = [DjangoFilterBackend, SearchFilter, OrderingFilter]
    search_fields = ["name", "company_name", "email", "account__username"]
    filterset_fields = ["status", "badge"]
    ordering = ["-created_at"]

    def get_serializer_class(self):
        if self.action == "create":
            return CreatePartnerSerializer
        return PartnerSerializer

    def get_queryset(self):
        try:
            qs = Partner.objects.select_related("account").all().annotate(
                resellers_count=Count("resellers", distinct=True),
                users_count=Count("cloud_users", distinct=True),
            )
            return scope_partners(qs, self.request.user)
        except Exception as e:
            log.exception("Partner get_queryset error: %s", e)
            user = getattr(self.request, "user", None)
            return Partner.objects.all() if _is_super(user) else Partner.objects.none()

    def get_permissions(self):
        user = getattr(self.request, "user", None)
        if _is_super(user):
            return [permissions.IsAuthenticated()]

        if self.action in ("list", "retrieve"):
            self.required_privilege = [
                Privilege.VIEW_ALL_PARTNERS,
                Privilege.VIEW_OWN_PARTNERS,
            ]
            return [HasAnyPrivilege()]

        if self.action in ("update", "partial_update"):
            self.required_privilege = [Privilege.UPDATE_ALL_PARTNERS, Privilege.UPDATE_OWN_PARTNERS]
            return [HasAnyPrivilege()]

        if self.action in ("suspend", "activate"):
            self.required_privilege = Privilege.SUSPEND_PARTNER
            return [HasAnyPrivilege()]

        if self.action == "update_privileges":
            self.required_privilege = Privilege.MANAGE_PARTNER_PRIVILEGES
            return [HasAnyPrivilege()]

        if self.action == "destroy":
            self.required_privilege = [
                Privilege.DELETE_ALL_PARTNERS,
                Privilege.DELETE_OWN_PARTNERS,
            ]
            return [HasAnyPrivilege()]

        if self.action == "create":
            self.required_privilege = Privilege.CREATE_PARTNER
            return [HasAnyPrivilege()]

        return [IsSuperOrSystemEmployee()]

    def create(self, request, *args, **kwargs):
        try:
            with transaction.atomic():
                srz = self.get_serializer(data=request.data, context={"request": request})
                srz.is_valid(raise_exception=True)
                partner = srz.save()
            _safe_log(request, "PARTNER_CREATED", partner.name, "PARTNER",
                      f"Created Partner {partner.name}")
            return Response(PartnerSerializer(partner).data, status=status.HTTP_201_CREATED)
        except Exception as e:
            log.exception("Partner create failed: %s", e)
            return _error_response(e)

    def destroy(self, request, *args, **kwargs):
        try:
            partner = self.get_object()
            user_account = getattr(partner, "account", None)
            name = partner.name
            pid = str(partner.id)

            with transaction.atomic():
                try:
                    partner.cloud_users.all().delete()
                except Exception:
                    pass
                try:
                    for reseller in partner.resellers.all():
                        r_account = getattr(reseller, "account", None)
                        reseller.delete()
                        if r_account and getattr(r_account, "role", None) == User.Role.RESELLER:
                            r_account.delete()
                except Exception:
                    pass
                partner.delete()
                if user_account and getattr(user_account, "role", None) == User.Role.PARTNER:
                    user_account.delete()

            _safe_log(request, "PARTNER_DELETED", name, "PARTNER", f"Deleted Partner {pid}")
            return Response(status=status.HTTP_204_NO_CONTENT)
        except (ProtectedError, IntegrityError) as e:
            log.warning("Cannot delete partner: %s", e)
            return Response(
                {"detail": "Cannot delete Partner because dependent records exist. Suspend them instead."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        except Exception as e:
            log.exception("Error deleting partner: %s", e)
            return Response({"detail": f"Failed to delete Partner: {str(e)}"},
                            status=status.HTTP_400_BAD_REQUEST)

    @action(detail=True, methods=["post"])
    def suspend(self, request, pk=None):
        try:
            partner = self.get_object()
            with transaction.atomic():
                partner.status = "SUSPENDED"
                partner.save(update_fields=["status"])
                if getattr(partner, "account", None):
                    partner.account.is_active = False
                    partner.account.save(update_fields=["is_active"])
            _safe_log(request, "PARTNER_SUSPENDED", partner.name, "PARTNER", "Suspended")
            return Response(PartnerSerializer(partner).data)
        except Exception as e:
            return _error_response(e)

    @action(detail=True, methods=["post"])
    def activate(self, request, pk=None):
        try:
            partner = self.get_object()
            with transaction.atomic():
                partner.status = "ACTIVE"
                partner.save(update_fields=["status"])
                if getattr(partner, "account", None):
                    partner.account.is_active = True
                    partner.account.save(update_fields=["is_active"])
            _safe_log(request, "PARTNER_ACTIVATED", partner.name, "PARTNER", "Activated")
            return Response(PartnerSerializer(partner).data)
        except Exception as e:
            return _error_response(e)

    @action(detail=True, methods=["put"], url_path="privileges")
    def update_privileges(self, request, pk=None):
        try:
            partner = self.get_object()
            if not partner.account:
                return Response({"detail": "Partner has no linked user account"},
                                status=status.HTTP_400_BAD_REQUEST)
            srz = UpdatePrivilegesSerializer(data=request.data)
            srz.is_valid(raise_exception=True)
            with transaction.atomic():
                _sync_privileges(partner.account, set(srz.validated_data.get("privileges", [])), request.user)
                delegatable = srz.validated_data.get("delegatable_privileges")
                if delegatable is not None:
                    _sync_delegatable_privileges(partner.account, set(delegatable), request.user)
            _safe_log(request, "PRIVILEGES_UPDATED", partner.name, "PARTNER", "Updated partner privileges")
            return Response(PartnerSerializer(partner).data)
        except Exception as e:
            log.exception("Partner update_privileges failed: %s", e)
            return _error_response(e)


# ═══════════════════════════════════════════════════════════════════
# Reseller
# ═══════════════════════════════════════════════════════════════════
class ResellerViewSet(viewsets.ModelViewSet):
    queryset = Reseller.objects.select_related("partner", "account").all()
    serializer_class = ResellerSerializer
    filter_backends = [DjangoFilterBackend, SearchFilter, OrderingFilter]
    search_fields = ["name", "company_name", "email", "account__username"]
    filterset_fields = ["status", "partner"]
    ordering = ["-created_at"]

    def get_serializer_class(self):
        if self.action == "create":
            return CreateResellerSerializer
        return ResellerSerializer

    def get_queryset(self):
        try:
            qs = Reseller.objects.select_related("partner", "account").annotate(
                users_count=Count("cloud_users", distinct=True)
            )
            return scope_resellers(qs, self.request.user)
        except Exception as e:
            log.exception("Reseller get_queryset error: %s", e)
            user = getattr(self.request, "user", None)
            return Reseller.objects.all() if _is_super(user) else Reseller.objects.none()

    def _validate_update_scope(self, request, *args, **kwargs):
        if _is_super(request.user):
            return None
        if "account_password" in request.data:
            return Response({"detail": "Resetting reseller credentials requires Super Admin access."}, status=403)
        if "status" in request.data:
            reseller = self.get_object()
            if request.data.get("status") != reseller.status:
                role = getattr(request.user, "role", "")
                emp_type = getattr(request.user, "employer_type", "")
                if role == "EMPLOYEE" and emp_type == "SYSTEM":
                    allowed = request.user.has_privilege(Privilege.SUSPEND_RESELLER)
                elif role == "PARTNER" or (role == "EMPLOYEE" and emp_type == "PARTNER"):
                    allowed = PartnerPrivilege.PARTNER_SUSPEND_RESELLER in request.user.privilege_codes()
                else:
                    allowed = False
                if not allowed:
                    return Response({"detail": "You do not have permission to change reseller status."}, status=403)
        return None

    def update(self, request, *args, **kwargs):
        denied = self._validate_update_scope(request, *args, **kwargs)
        return denied or super().update(request, *args, **kwargs)

    def partial_update(self, request, *args, **kwargs):
        denied = self._validate_update_scope(request, *args, **kwargs)
        return denied or super().partial_update(request, *args, **kwargs)

    def get_permissions(self):
        user = getattr(self.request, "user", None)
        if _is_super(user):
            return [permissions.IsAuthenticated()]

        if self.action in ("list", "retrieve"):
            self.required_privilege = [Privilege.VIEW_ALL_RESELLERS, Privilege.VIEW_OWN_RESELLERS]
            self.required_partner_privilege = PartnerPrivilege.PARTNER_VIEW_ALL_RESELLERS
            return [HasAnyPrivilege()]

        if self.action in ("update", "partial_update"):
            self.required_privilege = [
                Privilege.UPDATE_ALL_RESELLERS,
                Privilege.UPDATE_OWN_RESELLERS,
            ]
            self.required_partner_privilege = "partner.update_reseller"
            return [HasAnyPrivilege()]

        if self.action in ("suspend", "activate"):
            self.required_privilege = Privilege.SUSPEND_RESELLER
            self.required_partner_privilege = PartnerPrivilege.PARTNER_SUSPEND_RESELLER
            return [HasAnyPrivilege()]

        if self.action == "destroy":
            self.required_privilege = [
                Privilege.DELETE_ALL_RESELLERS,
                Privilege.DELETE_OWN_RESELLERS,
            ]
            self.required_partner_privilege = "partner.delete_reseller"
            return [HasAnyPrivilege()]

        if self.action == "update_privileges":
            self.required_privilege = Privilege.MANAGE_RESELLER_PRIVILEGES
            self.required_partner_privilege = PartnerPrivilege.PARTNER_MANAGE_RESELLER_PRIVILEGES
            return [HasAnyPrivilege()]

        if self.action == "create":
            self.required_privilege = Privilege.CREATE_RESELLER
            self.required_partner_privilege = PartnerPrivilege.PARTNER_CREATE_RESELLER
            return [HasAnyPrivilege()]

        return [IsSuperOrSystemEmployee()]

    def create(self, request, *args, **kwargs):
        try:
            with transaction.atomic():
                srz = self.get_serializer(data=request.data, context={"request": request})
                srz.is_valid(raise_exception=True)
                reseller = srz.save()
            _safe_log(request, "RESELLER_CREATED", reseller.name, "USER", "Created Reseller")
            return Response(ResellerSerializer(reseller).data, status=status.HTTP_201_CREATED)
        except Exception as e:
            log.exception("Reseller create failed: %s", e)
            return _error_response(e)

    def destroy(self, request, *args, **kwargs):
        try:
            reseller = self.get_object()
            user_account = getattr(reseller, "account", None)
            name = reseller.name
            with transaction.atomic():
                try:
                    reseller.cloud_users.all().delete()
                except Exception:
                    pass
                reseller.delete()
                if user_account and getattr(user_account, "role", None) == User.Role.RESELLER:
                    try:
                        user_account.delete()
                    except Exception:
                        pass
            _safe_log(request, "RESELLER_DELETED", name, "USER", "Deleted Reseller")
            return Response(status=status.HTTP_204_NO_CONTENT)
        except (ProtectedError, IntegrityError):
            return Response(
                {"detail": "Cannot delete Reseller with active Users. "
                           "Delete or reassign their customers first."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        except Exception as e:
            log.exception("Error deleting reseller: %s", e)
            return _error_response(e)

    @action(detail=True, methods=["post"])
    def suspend(self, request, pk=None):
        try:
            reseller = self.get_object()
            with transaction.atomic():
                reseller.status = "SUSPENDED"
                reseller.save(update_fields=["status"])
                if getattr(reseller, "account", None):
                    reseller.account.is_active = False
                    reseller.account.save(update_fields=["is_active"])
            _safe_log(request, "RESELLER_SUSPENDED", reseller.name, "USER", "Suspended")
            return Response(ResellerSerializer(reseller).data)
        except Exception as e:
            return _error_response(e)

    @action(detail=True, methods=["post"])
    def activate(self, request, pk=None):
        try:
            reseller = self.get_object()
            with transaction.atomic():
                reseller.status = "ACTIVE"
                reseller.save(update_fields=["status"])
                if getattr(reseller, "account", None):
                    reseller.account.is_active = True
                    reseller.account.save(update_fields=["is_active"])
            _safe_log(request, "RESELLER_ACTIVATED", reseller.name, "USER", "Activated")
            return Response(ResellerSerializer(reseller).data)
        except Exception as e:
            return _error_response(e)

    @action(detail=True, methods=["put"], url_path="privileges")
    def update_privileges(self, request, pk=None):
        try:
            reseller = self.get_object()
            if not reseller.account:
                return Response({"detail": "Reseller has no linked user account"},
                                status=status.HTTP_400_BAD_REQUEST)
            srz = UpdatePrivilegesSerializer(data=request.data)
            srz.is_valid(raise_exception=True)
            with transaction.atomic():
                _sync_privileges(reseller.account, set(srz.validated_data.get("privileges", [])), request.user)
                delegatable = srz.validated_data.get("delegatable_privileges")
                if delegatable is not None:
                    _sync_delegatable_privileges(reseller.account, set(delegatable), request.user)
            _safe_log(request, "PRIVILEGES_UPDATED", reseller.name, "RESELLER", "Updated reseller privileges")
            return Response(ResellerSerializer(reseller).data)
        except Exception as e:
            log.exception("Reseller update_privileges failed: %s", e)
            return _error_response(e)


# ═══════════════════════════════════════════════════════════════════
# Privilege Group
# ═══════════════════════════════════════════════════════════════════
class PrivilegeGroupViewSet(viewsets.ModelViewSet):
    queryset = PrivilegeGroup.objects.select_related("created_by").all()
    serializer_class = PrivilegeGroupSerializer
    filter_backends = [DjangoFilterBackend, SearchFilter, OrderingFilter]
    search_fields = ["name", "description"]
    filterset_fields = ["type"]
    ordering = ["-created_at"]

    def get_permissions(self):
        user = getattr(self.request, "user", None)
        if _is_super(user):
            return [permissions.IsAuthenticated()]

        if self.action in ("list", "retrieve"):
            self.required_privilege = [Privilege.MANAGE_PRIVILEGES, Privilege.MANAGE_PARTNER_PRIVILEGES]
            return [HasAnyPrivilege()]

        group_type = self.request.data.get("type")
        if self.action in ("update", "partial_update", "destroy"):
            group_type = PrivilegeGroup.objects.filter(pk=self.kwargs.get("pk")).values_list("type", flat=True).first()
        self.required_privilege = (
            Privilege.MANAGE_PARTNER_PRIVILEGES
            if group_type == PrivilegeGroup.GroupType.PARTNER
            else Privilege.MANAGE_PRIVILEGES
        )
        return [HasAnyPrivilege()]

    def create(self, request, *args, **kwargs):
        try:
            with transaction.atomic():
                srz = self.get_serializer(data=request.data, context={"request": request})
                srz.is_valid(raise_exception=True)
                group = srz.save()
            _safe_log(request, "PRIV_GROUP_CREATED", group.name, "PRIV_GROUP",
                      f"Created privilege group ({group.type})")
            return Response(PrivilegeGroupSerializer(group).data, status=status.HTTP_201_CREATED)
        except Exception as e:
            log.exception("Privilege group create failed: %s", e)
            return _error_response(e)

    def update(self, request, *args, **kwargs):
        try:
            partial = kwargs.pop("partial", False)
            instance = self.get_object()
            srz = self.get_serializer(instance, data=request.data, partial=partial,
                                      context={"request": request})
            srz.is_valid(raise_exception=True)
            group = srz.save()
            _safe_log(request, "PRIV_GROUP_UPDATED", group.name, "PRIV_GROUP",
                      f"Updated privilege group ({group.type})")
            return Response(PrivilegeGroupSerializer(group).data)
        except Exception as e:
            log.exception("Privilege group update failed: %s", e)
            return _error_response(e)

    def destroy(self, request, *args, **kwargs):
        try:
            group = self.get_object()
            name, gtype = group.name, group.type
            group.delete()
            _safe_log(request, "PRIV_GROUP_DELETED", name, "PRIV_GROUP",
                      f"Deleted privilege group ({gtype})")
            return Response(status=status.HTTP_204_NO_CONTENT)
        except Exception as e:
            log.exception("Privilege group delete failed: %s", e)
            return _error_response(e)


# ═══════════════════════════════════════════════════════════════════
# Catalogs & Current User
# ═══════════════════════════════════════════════════════════════════
def _format_privilege_groups(raw_groups):
    """Serialize privilege groups; preserve `meta` (e.g. requires_any) for UI gating."""
    formatted = []
    if isinstance(raw_groups, dict):
        iterator = raw_groups.items()
    elif isinstance(raw_groups, list):
        iterator = [
            (g.get("name", "General"), g.get("privileges", []))
            for g in raw_groups if isinstance(g, dict)
        ]
    else:
        return []

    for group_name, privs in iterator:
        items = []
        for p in privs:
            if isinstance(p, dict):
                items.append({
                    "code": str(p.get("code", "")),
                    "label": str(p.get("label", p.get("code", ""))),
                    "meta": p.get("meta") or {},
                })
            elif isinstance(p, (list, tuple)):
                if len(p) >= 3 and isinstance(p[2], dict):
                    items.append({
                        "code": str(p[0]),
                        "label": str(p[1]),
                        "meta": p[2],
                    })
                elif len(p) >= 2:
                    items.append({
                        "code": str(p[0]),
                        "label": str(p[1]),
                        "meta": {},
                    })
            elif isinstance(p, str):
                items.append({
                    "code": p,
                    "label": p.replace("_", " ").replace(".", " ").title(),
                    "meta": {},
                })
        formatted.append({"name": str(group_name), "privileges": items})
    return formatted


@api_view(["GET"])
@permission_classes([permissions.IsAuthenticated])
def privilege_catalog(request: Request) -> Response:
    try:
        return Response({
            "employee_groups": _format_privilege_groups(PRIVILEGE_GROUPS),
            "partner_groups": _format_privilege_groups(PARTNER_PRIVILEGE_GROUPS),
            "reseller_groups": _format_privilege_groups(RESELLER_PRIVILEGE_GROUPS),
        })
    except Exception as e:
        log.exception("Error rendering catalog: %s", e)
        return Response({"employee_groups": [], "partner_groups": [], "reseller_groups": []})


@api_view(["GET"])
@permission_classes([permissions.IsAuthenticated])
def my_privileges(request: Request) -> Response:
    user = getattr(request, "user", None)
    if not user or not user.is_authenticated:
        return Response(
            {"detail": "Authentication credentials were not provided."},
            status=status.HTTP_401_UNAUTHORIZED,
        )
    try:
        raw = user.privilege_codes() if hasattr(user, "privilege_codes") else []
        privileges = list(raw)
    except Exception:
        privileges = []

    try:
        delegatable = list(user.delegatable_privilege_codes()) if hasattr(user, "delegatable_privilege_codes") else []
    except Exception:
        delegatable = []

    return Response({
        "role": getattr(user, "role", "SUPER_ADMIN"),
        "employer_type": getattr(user, "employer_type", "SYSTEM"),
        "privileges": privileges,
        "delegatable_privileges": delegatable,
    })
