# apps/users/views.py

import logging
from typing import Any

from django.contrib.auth.hashers import make_password
from django.core.exceptions import ObjectDoesNotExist
from django.db import transaction
from django.utils import timezone
from django_filters.rest_framework import DjangoFilterBackend
from rest_framework import permissions, status, viewsets
from rest_framework.decorators import action, api_view, authentication_classes, permission_classes
from rest_framework.filters import OrderingFilter, SearchFilter
from rest_framework.request import Request
from rest_framework.response import Response

from apps.audit.utils import log_action
from apps.authentication.cloud_authentication import CloudUserTokenAuthentication
from apps.commands.completion import command_failure_response, wait_for_command_completion
from apps.commands.constants import CommandType
from apps.commands.dispatcher import queue_command
from apps.privileges.models import Privilege as UserResourcePrivilege
from apps.rbac.constants import PartnerPrivilege, Privilege
from apps.rbac.permissions import HasAnyPrivilege
from apps.rbac.scoping import scope_cloud_users

from .filters import CloudUserFilter
from .models import CloudUser
from .serializers import (
    CloudUserSerializer,
    ConfigureCloudUserSerializer,
    CreateCloudUserSerializer,
    UpdateCloudUserSerializer,
    resolve_vm_server_specs,
)

log = logging.getLogger(__name__)


@api_view(["GET"])
@authentication_classes([CloudUserTokenAuthentication])
@permission_classes([permissions.IsAuthenticated])
def cloud_user_dashboard_view(request: Request) -> Response:
    """Return only the signed-in cloud user's account and allocated-server data."""
    token = request.auth
    if not token or token.get("role") != "CLOUD_USER":
        return Response({"detail": "This dashboard is only available to cloud users."}, status=status.HTTP_403_FORBIDDEN)

    user_id = token.get("user_id")
    try:
        user = CloudUser.objects.select_related("target_server").get(pk=user_id)
    except (CloudUser.DoesNotExist, ValueError, TypeError):
        return Response({"detail": "Cloud user account was not found."}, status=status.HTTP_404_NOT_FOUND)

    if user.status in (CloudUser.Status.PENDING, CloudUser.Status.SUSPENDED, CloudUser.Status.DELETED):
        return Response({"detail": "This cloud user account is not active."}, status=status.HTTP_403_FORBIDDEN)

    server = user.target_server
    try:
        subscription = user.subscription
    except ObjectDoesNotExist:
        subscription = None

    now = timezone.now()
    server_last_seen = server.last_seen_at if server else None
    server_online = bool(
        server and server_last_seen and (now - server_last_seen).total_seconds() < 90
    )
    return Response({
        "user": {
            "id": str(user.id),
            "username": user.username,
            "first_name": user.first_name,
            "last_name": user.last_name,
            "full_name": user.full_name,
            "email": user.email,
            "status": user.status,
            "subscription_type": user.subscription_type,
            "start_date": user.start_date,
            "end_date": user.end_date,
        },
        "server": ({
            "id": str(server.id),
            "name": server.name,
            "hostname": server.hostname,
            "connection_host": user.host_ip or server.ip_address or server.hostname,
            "os_family": server.os_family,
            "os_version": server.os_version,
            "status": server.status,
            "last_seen_at": server_last_seen,
            "online": server_online,
        } if server else None),
        "access": {
            "windows_username": user.windows_username or user.username,
            "rdp_access": bool(user.rdp_access),
            "assigned_drive": user.assigned_drive or "C:",
            "block_main_drive": bool(user.block_main_drive),
            "block_control_panel": bool(user.block_control_panel),
        },
        "resources": (
            lambda: (
                lambda specs: {
                    "cpu_cores": specs["cpu_cores"] if specs["cpu_cores"] is not None else user.cpu_cores,
                    "ram_limit_gb": specs["ram_limit_gb"] if specs["ram_limit_gb"] is not None else user.ram_limit_gb,
                    "storage_quota_gb": specs["storage_quota_gb"] if specs["storage_quota_gb"] is not None else user.storage_quota_gb,
                    "max_connections": user.max_connections,
                }
            )(resolve_vm_server_specs(server))
            if user.subscription_type == CloudUser.SubscriptionType.VM
            else {
                "cpu_cores": user.cpu_cores,
                "ram_limit_gb": user.ram_limit_gb,
                "storage_quota_gb": user.storage_quota_gb,
                "max_connections": user.max_connections,
            }
        )(),
        "subscription": ({
            "plan_name": subscription.plan_name,
            "type": subscription.type,
            "status": subscription.status,
            "valid_from": subscription.valid_from,
            "valid_until": subscription.valid_until,
            "price": subscription.price,
            "currency": "INR",
            "auto_renew": subscription.auto_renew,
            "days_remaining": subscription.days_remaining,
        } if subscription else None),
    })


# ─── Helpers ────────────────────────────────────────────────────────────────
def _get_ip(request: Request) -> str:
    fw = request.META.get("HTTP_X_FORWARDED_FOR")
    return fw.split(",")[0].strip() if fw else request.META.get("REMOTE_ADDR", "")


def _is_super(user: Any) -> bool:
    if not user or not user.is_authenticated:
        return False
    return (
        getattr(user, "is_super_admin", False)
        or getattr(user, "role", "") == "SUPER_ADMIN"
        or getattr(user, "is_superuser", False)
    )


def _safe_log(actor, action_type, target, target_type, details, ip):
    try:
        log_action(
            actor=actor,
            action=action_type,
            target=target,
            target_type=target_type,
            details=details,
            ip_address=ip,
        )
    except Exception:
        log.debug("Failed to log action %s for %s", action_type, target, exc_info=True)


def _assign_ownership(user: CloudUser, actor: Any) -> None:
    if getattr(actor, "is_partner", False) or getattr(actor, "role", "") == "PARTNER":
        try:
            user.owner_partner = actor.partner_profile
        except ObjectDoesNotExist:
            pass
    elif getattr(actor, "is_reseller", False) or getattr(actor, "role", "") == "RESELLER":
        try:
            user.owner_reseller = actor.reseller_profile
        except ObjectDoesNotExist:
            pass
    user.save(update_fields=["owner_partner", "owner_reseller"])


def _display_name(user: CloudUser) -> str:
    return user.full_name or user.username


def _win_username(user: CloudUser) -> str:
    return user.windows_username or user.username


# ─── ViewSet ────────────────────────────────────────────────────────────────
class CloudUserViewSet(viewsets.ModelViewSet):
    queryset = CloudUser.objects.select_related("owner_partner", "owner_reseller").all()
    filter_backends = [DjangoFilterBackend, SearchFilter, OrderingFilter]
    filterset_class = CloudUserFilter
    search_fields = [
        "username", "first_name", "last_name", "email",
        "windows_username", "phone_country_code", "phone_number",
    ]
    ordering_fields = ["created_at", "first_name", "last_name", "status"]
    ordering = ["-created_at"]

    @staticmethod
    def _operator_has(request, admin_code: str, partner_code: str | None = None) -> bool:
        role = getattr(request.user, "role", "")
        emp_type = getattr(request.user, "employer_type", "")
        if _is_super(request.user):
            return True
        if role == "EMPLOYEE" and emp_type == "SYSTEM":
            return request.user.has_privilege(admin_code)
        if (role == "PARTNER" or (role == "EMPLOYEE" and emp_type == "PARTNER")) and partner_code:
            return partner_code in request.user.privilege_codes()
        return False

    # ── Scoping ──
    def get_queryset(self):
        user = getattr(self.request, "user", None)
        if not user or not user.is_authenticated:
            return CloudUser.objects.none()
        try:
            return scope_cloud_users(super().get_queryset(), user)
        except Exception as e:
            log.exception("scope_cloud_users failed: %s", e)
            return CloudUser.objects.all() if _is_super(user) else CloudUser.objects.none()

    # ── Permissions (aligned to privileges.ts) ──
    def get_permissions(self):
        user = getattr(self.request, "user", None)
        if _is_super(user):
            return [permissions.IsAuthenticated()]

        if self.action in ("list", "retrieve"):
            self.required_privilege = [
                Privilege.VIEW_ALL_CLOUD_USERS,
                Privilege.VIEW_OWN_CLOUD_USERS,
                Privilege.MANAGE_PURCHASES,
            ]
            self.required_partner_privilege = ["partner.view_all_users", "partner.manage_purchases"]
            self.required_reseller_privilege = ["reseller.view_billing", "reseller.manage_purchases"]
            self.allow_reseller = True
            return [HasAnyPrivilege()]

        admin_map = {
            "create": Privilege.CREATE_CLOUD_USER,
            "configure": [Privilege.CREATE_CLOUD_USER],
            "update": [Privilege.UPDATE_ALL_CLOUD_USERS, Privilege.UPDATE_OWN_CLOUD_USERS],
            "partial_update": [Privilege.UPDATE_ALL_CLOUD_USERS, Privilege.UPDATE_OWN_CLOUD_USERS],
            "suspend": Privilege.SUSPEND_CLOUD_USER,
            "deactivate": Privilege.SUSPEND_CLOUD_USER,
            "activate": [Privilege.SUSPEND_CLOUD_USER, Privilege.REACTIVATE_CLOUD_USER],
            "reset_password": Privilege.RESET_USER_PASSWORD,
            "reject": [Privilege.DELETE_ALL_CLOUD_USERS, Privilege.DELETE_OWN_CLOUD_USERS],
            # Permanent delete — scoped
            "purge": [Privilege.DELETE_ALL_CLOUD_USERS, Privilege.DELETE_OWN_CLOUD_USERS],
            # DRF `destroy` is disabled at the method level below.
        }

        partner_map = {
            "create": "partner.create_user",
            "configure": ["partner.create_user", "partner.approve_user"],
            "update": "partner.update_user",
            "partial_update": "partner.update_user",
            "suspend": "partner.suspend_user",
            "deactivate": "partner.suspend_user",
            "activate": "partner.reactivate_user",
            "reset_password": "partner.reset_password",
            "reject": "partner.approve_user",
            "purge": "partner.delete_user",
        }

        if self.action not in admin_map:
            return [permissions.IsAuthenticated()]

        self.required_privilege = admin_map[self.action]
        self.required_partner_privilege = partner_map.get(self.action)
        self.allow_reseller = self.action in (
            "create", "configure", "reset_password",
            "update", "partial_update",
        )
        return [HasAnyPrivilege()]

    def _resource_update_denied(self, request, user: CloudUser):
        fields = {
            "rdp_access": (
                Privilege.GRANT_RDP, PartnerPrivilege.PARTNER_GRANT_RDP,
            ),
            "storage_quota_gb": (Privilege.MANAGE_QUOTAS, PartnerPrivilege.PARTNER_MANAGE_QUOTA),
            "assigned_drive": (Privilege.ALLOCATE_SERVER_DRIVES, PartnerPrivilege.PARTNER_ALLOCATE_DRIVE),
            "ram_limit_gb": (Privilege.MANAGE_PRIVILEGES, None),
            "cpu_cores": (Privilege.MANAGE_PRIVILEGES, None),
            "max_connections": (Privilege.MANAGE_PRIVILEGES, PartnerPrivilege.PARTNER_ASSIGN_RENTAL),
            "user_must_change_password": (Privilege.MANAGE_PRIVILEGES, None),
            "user_cannot_change_password": (Privilege.MANAGE_PRIVILEGES, None),
            "password_never_expires": (Privilege.MANAGE_PRIVILEGES, None),
            "is_disabled": (Privilege.MANAGE_PRIVILEGES, None),
            "block_main_drive": (Privilege.MANAGE_PRIVILEGES, None),
            "block_control_panel": (Privilege.MANAGE_PRIVILEGES, None),
        }
        for field, (admin_code, partner_code) in fields.items():
            if field not in request.data or request.data.get(field) == getattr(user, field):
                continue
            if field == "rdp_access":
                granted = bool(request.data.get(field))
                admin_code = Privilege.GRANT_RDP if granted else Privilege.REVOKE_RDP
                partner_code = PartnerPrivilege.PARTNER_GRANT_RDP if granted else PartnerPrivilege.PARTNER_REVOKE_RDP
            if field == "assigned_drive" and str(request.data.get(field, "")).strip().upper() == "C:":
                continue
            if not self._operator_has(request, admin_code, partner_code):
                return Response({"detail": f"You do not have permission to change {field.replace('_', ' ')}."}, status=status.HTTP_403_FORBIDDEN)
        return None

    def update(self, request: Request, *args: Any, **kwargs: Any) -> Response:
        if not _is_super(request.user):
            instance = self.get_object()
            denied = self._resource_update_denied(request, instance)
            if denied:
                return denied

        partial = kwargs.pop("partial", False)
        instance = self.get_object()
        serializer = self.get_serializer(instance, data=request.data, partial=partial)
        serializer.is_valid(raise_exception=True)

        windows_fields = {
            "description", "user_must_change_password", "user_cannot_change_password",
            "password_never_expires", "is_disabled", "block_main_drive",
            "block_control_panel", "rdp_access", "storage_quota_gb",
            "assigned_drive", "cpu_cores", "ram_limit_gb", "max_connections",
        }
        validated = dict(serializer.validated_data)
        deferred_fields = {k: validated.pop(k) for k in list(validated.keys()) if k in windows_fields}

        if deferred_fields and instance.target_server_id:
            # Save only non-Windows profile fields first; Windows-synced fields wait for Agent confirmation
            if validated:
                instance._skip_update_signal = True
                serializer.update(instance, validated)

            is_rental = instance.subscription_type == CloudUser.SubscriptionType.RENTAL
            merged = lambda k: (
                False if is_rental and k == "rdp_access"
                else True if is_rental and k in {"block_main_drive", "block_control_panel"}
                else deferred_fields.get(k, getattr(instance, k))
            )
            cmd = queue_command(
                user=instance,
                command_type=CommandType.UPDATE_WINDOWS_USER,
                payload={
                    "username": instance.windows_username,
                    "full_name": _display_name(instance),
                    "description": merged("description") or "",
                    "user_must_change_password": merged("user_must_change_password"),
                    "user_cannot_change_password": merged("user_cannot_change_password"),
                    "password_never_expires": merged("password_never_expires"),
                    "is_disabled": merged("is_disabled"),
                    "block_main_drive": bool(merged("block_main_drive")),
                    "block_control_panel": bool(merged("block_control_panel")),
                    "rdp_access": bool(merged("rdp_access")),
                    "storage_quota_gb": merged("storage_quota_gb"),
                    "volume": merged("assigned_drive") or "C:",
                    "assigned_drive": merged("assigned_drive") or "C:",
                    "cpu_cores": merged("cpu_cores"),
                    "ram_limit_gb": merged("ram_limit_gb"),
                    "max_connections": merged("max_connections"),
                    "_on_success": {
                        "action": "update_user_fields",
                        "user_id": str(instance.id),
                        "fields": deferred_fields,
                        "actor_id": str(request.user.id) if request.user else None,
                        "ip_address": _get_ip(request),
                    },
                },
                priority="HIGH",
                created_by=request.user,
            )
            cmd = wait_for_command_completion(cmd)
            err = command_failure_response(cmd)
            if err is not None:
                return err
            instance.refresh_from_db()
            return Response(CloudUserSerializer(instance).data)

        instance._skip_update_signal = True
        user = serializer.save()
        return Response(CloudUserSerializer(user).data)

    def get_serializer_class(self):
        if self.action == "create":
            return CreateCloudUserSerializer
        if self.action == "configure":
            return ConfigureCloudUserSerializer
        if self.action in ("update", "partial_update"):
            return UpdateCloudUserSerializer
        return CloudUserSerializer

    # ═════════════════════════════════════════════════════════════════════════
    # STEP 1 — Create as PENDING
    # ═════════════════════════════════════════════════════════════════════════
    def create(self, request: Request, *args: Any, **kwargs: Any) -> Response:
        try:
            with transaction.atomic():
                srz = self.get_serializer(data=request.data, context={"request": request})
                srz.is_valid(raise_exception=True)
                user = srz.save()
                _assign_ownership(user, request.user)

            _safe_log(
                actor=request.user,
                action_type="USER_CREATED_PENDING",
                target=_display_name(user),
                target_type="USER",
                details=f"Created pending user @{user.username} (awaiting configuration)",
                ip=_get_ip(request),
            )
            return Response(CloudUserSerializer(user).data, status=status.HTTP_201_CREATED)
        except Exception as e:
            log.exception("Failed creating pending user: %s", e)
            return Response({"detail": str(e)}, status=status.HTTP_400_BAD_REQUEST)

    # ═════════════════════════════════════════════════════════════════════════
    # STEP 2 — Configure subscription type & activate
    # ═════════════════════════════════════════════════════════════════════════
    @action(detail=True, methods=["post", "patch"], url_path="configure")
    def configure(self, request: Request, pk: str | None = None) -> Response:
        try:
            user = self.get_object()

            # Configuration is type-specific: creating the customer record is
            # separate from granting VM or rental server access.
            subscription_type = request.data.get("subscription_type")
            role = getattr(request.user, "role", "")
            if subscription_type in (CloudUser.SubscriptionType.VM, CloudUser.SubscriptionType.RENTAL):
                emp_type = getattr(request.user, "employer_type", "")
                if role == "EMPLOYEE" and emp_type == "SYSTEM":
                    assignment_privilege = (
                        Privilege.ASSIGN_VM_SERVER
                        if subscription_type == CloudUser.SubscriptionType.VM
                        else Privilege.ASSIGN_RENTAL_SERVER
                    )
                    if not (
                        request.user.has_privilege(assignment_privilege)
                        and request.user.has_privilege(Privilege.CREATE_CLOUD_USER)
                    ):
                        return Response({"detail": "You do not have permission to create this user type."}, status=status.HTTP_403_FORBIDDEN)
                elif role == "PARTNER" or (role == "EMPLOYEE" and emp_type == "PARTNER"):
                    assignment_privilege = (
                        "partner.assign_vm"
                        if subscription_type == CloudUser.SubscriptionType.VM
                        else "partner.assign_rental"
                    )
                    partner_privileges = set(request.user.privilege_codes())
                    if assignment_privilege not in partner_privileges or not partner_privileges.intersection({
                        "partner.create_user", "partner.approve_user",
                    }):
                        return Response({"detail": "Your partner account does not have permission to create this user type."}, status=status.HTTP_403_FORBIDDEN)

            # Subscription assignment does not imply permission to change every
            # Windows access control or resource setting on the new account.
            requested_rdp = request.data.get("rdp_access")
            if requested_rdp is not None and bool(requested_rdp) != bool(user.rdp_access):
                code = Privilege.GRANT_RDP if bool(requested_rdp) else Privilege.REVOKE_RDP
                partner_code = PartnerPrivilege.PARTNER_GRANT_RDP if bool(requested_rdp) else PartnerPrivilege.PARTNER_REVOKE_RDP
                if not self._operator_has(request, code, partner_code):
                    return Response({"detail": "You do not have permission to change this user's RDP access."}, status=status.HTTP_403_FORBIDDEN)

            requested_drive = request.data.get("assigned_drive")
            if requested_drive and requested_drive.strip().upper() not in ("C:", (user.assigned_drive or "").upper()) and not self._operator_has(
                request, Privilege.ALLOCATE_SERVER_DRIVES, PartnerPrivilege.PARTNER_ALLOCATE_DRIVE
            ):
                return Response({"detail": "You do not have permission to allocate a server drive."}, status=status.HTTP_403_FORBIDDEN)

            try:
                custom_compute = int(request.data.get("cpu_cores", 2)) != 2 or int(request.data.get("ram_limit_gb", 4)) != 4
            except (TypeError, ValueError):
                custom_compute = True
            if custom_compute and not self._operator_has(request, Privilege.MANAGE_PRIVILEGES):
                return Response({"detail": "You do not have permission to adjust CPU or RAM resources."}, status=status.HTTP_403_FORBIDDEN)

            sensitive_account_options = (
                "user_must_change_password", "user_cannot_change_password",
                "is_disabled", "block_main_drive", "block_control_panel",
            )
            if any(request.data.get(field) is True for field in sensitive_account_options) and not self._operator_has(
                request, Privilege.MANAGE_PRIVILEGES
            ):
                return Response({"detail": "You do not have permission to change Windows account restrictions."}, status=status.HTTP_403_FORBIDDEN)

            requested_quota = request.data.get("storage_quota_gb")
            if requested_quota is not None:
                try:
                    custom_quota = int(requested_quota) != 50
                except (TypeError, ValueError):
                    custom_quota = True
                if custom_quota and not self._operator_has(
                    request, Privilege.MANAGE_QUOTAS, PartnerPrivilege.PARTNER_MANAGE_QUOTA
                ):
                    return Response({"detail": "You do not have permission to adjust storage quotas."}, status=status.HTTP_403_FORBIDDEN)

            if user.status == CloudUser.Status.DELETED:
                return Response(
                    {"detail": "Cannot configure a deleted user."},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            with transaction.atomic():
                srz = ConfigureCloudUserSerializer(instance=user, data=request.data, context={"request": request})
                srz.is_valid(raise_exception=True)
                user = srz.update(user, srz.validated_data)

                priv, _ = UserResourcePrivilege.objects.get_or_create(
                    user=user,
                    defaults={
                        "rdp_access": bool(user.rdp_access),
                        "storage_quota_gb": 50,
                        "ram_limit_gb": 4,
                        "max_connections": user.max_connections or 1,
                    },
                )
                priv.rdp_access = bool(user.rdp_access)
                priv.storage_quota_gb = user.storage_quota_gb or 0
                priv.ram_limit_gb = user.ram_limit_gb or 0
                priv.max_connections = user.max_connections or 1
                priv.save(update_fields=["rdp_access", "storage_quota_gb", "ram_limit_gb", "max_connections", "updated_at"])

            cmd = getattr(user, "_pending_create_cmd", None)
            if user.subscription_type != CloudUser.SubscriptionType.VM and user.target_server_id:
                from django.core.cache import cache

                cache_key = f"user_raw_pwd_{user.id}"
                raw_pwd = (
                    (request.data.get("password") or "").strip()
                    or cache.get(cache_key)
                    or getattr(user, "_raw_password_for_agent", None)
                )
                if cache.get(cache_key):
                    cache.delete(cache_key)

                cmd = queue_command(
                    user=user,
                    command_type=CommandType.CREATE_WINDOWS_USER,
                    payload={
                        "username": _win_username(user),
                        "full_name": _display_name(user),
                        "description": user.description or "",
                        "password": raw_pwd or "",
                        "user_must_change_password": user.user_must_change_password,
                        "user_cannot_change_password": user.user_cannot_change_password,
                        "password_never_expires": user.password_never_expires,
                        "is_disabled": user.is_disabled,
                        "account_expires": user.end_date.isoformat() if user.end_date else None,
                        "assigned_drive": user.assigned_drive,
                        "cpu_cores": getattr(user, "cpu_cores", None),
                        "ram_limit_gb": getattr(user, "ram_limit_gb", None),
                        "storage_quota_gb": getattr(user, "storage_quota_gb", None),
                        "block_main_drive": bool(getattr(user, "block_main_drive", False)),
                        "block_control_panel": bool(getattr(user, "block_control_panel", False)),
                        "rdp_access": bool(getattr(user, "rdp_access", False)),
                        "grant_rdp": bool(getattr(user, "rdp_access", False)),
                        "max_connections": user.max_connections,
                        "host_ip": user.host_ip,
                        "bm_machine": user.bm_machine,
                        "subscription_type": user.subscription_type,
                        "groups": ["Remote Desktop Users"] if getattr(user, "rdp_access", False) else [],
                        "_on_success": {
                            "action": "activate_provisioned_user",
                            "user_id": str(user.id),
                            "is_disabled": bool(user.is_disabled),
                            "audit_action": "USER_CONFIGURED",
                            "target": _display_name(user),
                            "audit_details": f"Configured & activated {user.subscription_type} user @{user.username}",
                            "actor_id": str(request.user.id) if request.user else None,
                            "ip_address": _get_ip(request),
                        },
                    },
                    priority="HIGH",
                    created_by=request.user,
                )

            if cmd is not None:
                cmd = wait_for_command_completion(cmd)
                err = command_failure_response(cmd)
                if err is not None:
                    return err
                user.refresh_from_db()
            else:
                _safe_log(
                    actor=request.user,
                    action_type="USER_CONFIGURED",
                    target=_display_name(user),
                    target_type="USER",
                    details=f"Configured & activated {user.subscription_type} user @{user.username}",
                    ip=_get_ip(request),
                )
            return Response(CloudUserSerializer(user).data, status=status.HTTP_200_OK)
        except Exception as e:
            log.exception("Failed configuring user %s: %s", pk, e)
            return Response({"detail": str(e)}, status=status.HTTP_400_BAD_REQUEST)

    # ═════════════════════════════════════════════════════════════════════════
    # DESTROY → single source of truth = PURGE (hard delete)
    # ═════════════════════════════════════════════════════════════════════════
    def destroy(self, request: Request, *args: Any, **kwargs: Any) -> Response:
        """
        DELETE /users/{id}/  ⇒  permanently deletes the record.
        Use `suspend` to disable temporarily instead.
        """
        return self._purge(request, self.get_object())

    @action(detail=True, methods=["delete"], url_path="purge")
    def purge(self, request: Request, pk: str | None = None) -> Response:
        """
        DELETE /users/{id}/purge/  ⇒  explicit permanent delete alias.
        """
        return self._purge(request, self.get_object())

    def _purge(self, request: Request, user: CloudUser) -> Response:
        try:
            name = _display_name(user)
            win = _win_username(user)
            was_provisioned = bool(user.subscription_type)
            target_server_id = str(user.target_server_id) if user.target_server_id else None

            if was_provisioned and target_server_id:
                cmd = queue_command(
                    user=user,
                    command_type=CommandType.DELETE_WINDOWS_USER,
                    payload={
                        "username": win,
                        "_on_success": {
                            "action": "delete_user",
                            "user_id": str(user.id),
                            "target": name,
                            "username": user.username,
                            "actor_id": str(request.user.id) if request.user else None,
                            "ip_address": _get_ip(request),
                        },
                    },
                    priority="HIGH",
                    created_by=request.user,
                    target_server_id=target_server_id,
                )
                cmd = wait_for_command_completion(cmd)
                err = command_failure_response(cmd)
                if err is not None:
                    return err
                return Response(status=status.HTTP_204_NO_CONTENT)

            _safe_log(
                actor=request.user,
                action_type="USER_PURGED",
                target=name,
                target_type="USER",
                details=f"Permanently deleted user @{user.username}",
                ip=_get_ip(request),
            )

            user.delete()
            return Response(status=status.HTTP_204_NO_CONTENT)
        except Exception as e:
            log.exception("Error purging cloud user: %s", e)
            return Response({"detail": str(e)}, status=status.HTTP_400_BAD_REQUEST)

    # ═════════════════════════════════════════════════════════════════════════
    # Reject pending registration
    # ═════════════════════════════════════════════════════════════════════════
    @action(detail=True, methods=["post"])
    def reject(self, request: Request, pk: str | None = None) -> Response:
        try:
            user = self.get_object()
            if user.status != CloudUser.Status.PENDING:
                return Response(
                    {"detail": "Only pending user registrations can be rejected"},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            return self._purge(request, user)
        except Exception as e:
            log.exception("Error rejecting user: %s", e)
            return Response({"detail": str(e)}, status=status.HTTP_400_BAD_REQUEST)

    # ═════════════════════════════════════════════════════════════════════════
    # Suspend
    # ═════════════════════════════════════════════════════════════════════════
    @action(detail=True, methods=["post"])
    def suspend(self, request: Request, pk: str | None = None) -> Response:
        try:
            user = self.get_object()

            if user.target_server_id:
                cmd = queue_command(
                    user=user,
                    command_type=CommandType.DISABLE_USER,
                    payload={
                        "username": _win_username(user),
                        "_on_success": {
                            "action": "suspend_user",
                            "user_id": str(user.id),
                            "target": _display_name(user),
                            "audit_details": f"Suspended user @{user.username}",
                            "actor_id": str(request.user.id) if request.user else None,
                            "ip_address": _get_ip(request),
                        },
                    },
                    priority="HIGH",
                    created_by=request.user,
                )
                cmd = wait_for_command_completion(cmd)
                err = command_failure_response(cmd)
                if err is not None:
                    return err
                user.refresh_from_db()
                return Response(CloudUserSerializer(user).data)

            with transaction.atomic():
                user._skip_update_signal = True
                user.status = CloudUser.Status.SUSPENDED
                user.is_disabled = True
                user.save(update_fields=["status", "is_disabled"])

            _safe_log(
                actor=request.user,
                action_type="USER_SUSPENDED",
                target=_display_name(user),
                target_type="USER",
                details=f"Suspended user @{user.username}",
                ip=_get_ip(request),
            )
            return Response(CloudUserSerializer(user).data)
        except Exception as e:
            return Response({"detail": str(e)}, status=status.HTTP_400_BAD_REQUEST)

    @action(detail=True, methods=["post"])
    def deactivate(self, request: Request, pk: str | None = None) -> Response:
        """Alias for suspend/disable."""
        return self.suspend(request, pk)

    # ═════════════════════════════════════════════════════════════════════════
    # Activate / Reactivate
    # ═════════════════════════════════════════════════════════════════════════
    @action(detail=True, methods=["post"])
    def activate(self, request: Request, pk: str | None = None) -> Response:
        try:
            user = self.get_object()
            if not user.subscription_type:
                return Response(
                    {"detail": "Cannot activate: user must be configured first "
                               "(POST /users/{id}/configure/)."},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            try:
                subscription = user.subscription
            except ObjectDoesNotExist:
                subscription = None
            if subscription and subscription.valid_until <= timezone.now():
                return Response(
                    {"detail": "This subscription has expired. Renew it before reactivating the account."},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            if user.target_server_id:
                cmd = queue_command(
                    user=user,
                    command_type=CommandType.ENABLE_USER,
                    payload={
                        "username": _win_username(user),
                        "_on_success": {
                            "action": "activate_user",
                            "user_id": str(user.id),
                            "target": _display_name(user),
                            "audit_details": f"Activated user @{user.username}",
                            "actor_id": str(request.user.id) if request.user else None,
                            "ip_address": _get_ip(request),
                        },
                    },
                    priority="HIGH",
                    created_by=request.user,
                )
                cmd = wait_for_command_completion(cmd)
                err = command_failure_response(cmd)
                if err is not None:
                    return err
                user.refresh_from_db()
                return Response(CloudUserSerializer(user).data)

            with transaction.atomic():
                user._skip_update_signal = True
                user.status = CloudUser.Status.ACTIVE
                user.is_disabled = False
                user.save(update_fields=["status", "is_disabled"])

            _safe_log(
                actor=request.user,
                action_type="USER_ACTIVATED",
                target=_display_name(user),
                target_type="USER",
                details=f"Activated user @{user.username}",
                ip=_get_ip(request),
            )
            return Response(CloudUserSerializer(user).data)
        except Exception as e:
            return Response({"detail": str(e)}, status=status.HTTP_400_BAD_REQUEST)

    # ═════════════════════════════════════════════════════════════════════════
    # Reset password
    # ═════════════════════════════════════════════════════════════════════════
    @action(detail=True, methods=["post"], url_path="reset-password")
    def reset_password(self, request: Request, pk: str | None = None) -> Response:
        try:
            user = self.get_object()
            new_pwd = request.data.get("new_password", "")
            must_change = request.data.get("user_must_change_password", False)

            from apps.settings.models import SystemSettings

            min_length = SystemSettings.load().password_min_length
            if not new_pwd or len(new_pwd) < min_length:
                return Response(
                    {"detail": f"Password must be at least {min_length} characters."},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            pwd_hash = make_password(new_pwd)
            if user.target_server_id:
                cmd = queue_command(
                    user=user,
                    command_type=CommandType.RESET_PASSWORD,
                    payload={
                        "username": _win_username(user),
                        "new_password": new_pwd,
                        "user_must_change_password": must_change,
                        "_on_success": {
                            "action": "reset_password",
                            "user_id": str(user.id),
                            "password_hash": pwd_hash,
                            "target": _display_name(user),
                            "audit_details": f"Password reset for @{user.username}",
                            "actor_id": str(request.user.id) if request.user else None,
                            "ip_address": _get_ip(request),
                        },
                    },
                    priority="HIGH",
                    created_by=request.user,
                )
                cmd = wait_for_command_completion(cmd)
                err = command_failure_response(cmd)
                if err is not None:
                    return err
                return Response({"detail": "Password reset successfully"})

            user._skip_update_signal = True
            user.password_hash = pwd_hash
            user.save(update_fields=["password_hash"])

            _safe_log(
                actor=request.user,
                action_type="PRIVILEGE_UPDATED",
                target=_display_name(user),
                target_type="USER",
                details=f"Password reset for @{user.username}",
                ip=_get_ip(request),
            )
            return Response({"detail": "Password reset successfully"})
        except Exception as e:
            return Response({"detail": str(e)}, status=status.HTTP_400_BAD_REQUEST)
