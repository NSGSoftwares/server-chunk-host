from typing                    import Any

from rest_framework            import viewsets
from rest_framework.permissions import BasePermission, IsAuthenticated
from rest_framework.decorators import action
from rest_framework.request    import Request
from rest_framework.response   import Response

from apps.audit.utils         import log_action
from apps.commands.completion import command_failure_response, wait_for_command_completion
from apps.commands.constants  import CommandType
from apps.commands.dispatcher import queue_command
from apps.rbac.constants import PartnerPrivilege, Privilege as RbacPrivilege
from apps.rbac.scoping import scope_cloud_users
from apps.users.models import CloudUser

from .models      import Privilege
from .serializers import GroupSerializer, PrivilegeSerializer


class ResourcePrivilegePermission(BasePermission):
    """Authorize resource privilege reads and changes using the RBAC catalog."""
    message = "You do not have permission to manage this user's server resources."

    @staticmethod
    def _is_super(user):
        return bool(
            getattr(user, "is_super_admin", False)
            or getattr(user, "is_superuser", False)
            or getattr(user, "role", "") == "SUPER_ADMIN"
        )

    def _has(self, user, code: str) -> bool:
        if self._is_super(user):
            return True
        emp_type = getattr(user, "employer_type", "")
        if user.role == "EMPLOYEE" and emp_type == "SYSTEM":
            return bool(getattr(user, "has_privilege", lambda _: False)(code))
        if user.role == "PARTNER" or (user.role == "EMPLOYEE" and emp_type == "PARTNER"):
            return code in user.privilege_codes()
        return False

    def has_permission(self, request, view):
        user = request.user
        if not user or not user.is_authenticated:
            return False
        if self._is_super(user):
            return True

        action = getattr(view, "action", "")
        if action in ("list", "retrieve"):
            return any(self._has(user, p) for p in (
                RbacPrivilege.VIEW_ALL_CLOUD_USERS,
                RbacPrivilege.VIEW_OWN_CLOUD_USERS,
                PartnerPrivilege.PARTNER_VIEW_ALL_USERS,
            ))

        requirements = {
            "grant_rdp": [RbacPrivilege.GRANT_RDP, PartnerPrivilege.PARTNER_GRANT_RDP],
            "revoke_rdp": [RbacPrivilege.REVOKE_RDP, PartnerPrivilege.PARTNER_REVOKE_RDP],
            "add_group": [RbacPrivilege.MANAGE_GROUPS],
            "remove_group": [RbacPrivilege.MANAGE_GROUPS],
        }
        if action in requirements:
            return any(self._has(user, p) for p in requirements[action])

        if request.method in ("PATCH", "PUT"):
            fields = set(request.data.keys())
            groups = {
                "rdp_access": (
                    [RbacPrivilege.GRANT_RDP, PartnerPrivilege.PARTNER_GRANT_RDP]
                    if request.data.get("rdp_access") is True else
                    [RbacPrivilege.REVOKE_RDP, PartnerPrivilege.PARTNER_REVOKE_RDP]
                ),
                "storage_quota_gb": [RbacPrivilege.MANAGE_QUOTAS, PartnerPrivilege.PARTNER_MANAGE_QUOTA],
                "allowed_groups": [RbacPrivilege.MANAGE_GROUPS],
                "ram_limit_gb": [RbacPrivilege.MANAGE_PRIVILEGES],
                "max_connections": [RbacPrivilege.MANAGE_PRIVILEGES],
            }
            # Reject unknown/read-only fields and require authorization for every
            # requested setting, rather than granting broad access via one field.
            mutable = set(groups)
            if not fields or not fields.issubset(mutable):
                return False
            return all(any(self._has(user, p) for p in groups[field]) for field in fields)
        return False

    def has_object_permission(self, request, view, obj):
        user = request.user
        # Rental accounts are deliberately non-interactive and cannot receive
        # Windows resource grants, even when the caller is a super admin.
        if (
            obj.user.subscription_type == CloudUser.SubscriptionType.RENTAL
            and request.method not in ("GET", "HEAD", "OPTIONS")
        ):
            return False
        if (
            getattr(user, "is_super_admin", False)
            or getattr(user, "is_superuser", False)
            or user.role == "SUPER_ADMIN"
        ):
            return True
        scoped_ids = scope_cloud_users(CloudUser.objects.all(), user).values_list("pk", flat=True)
        return obj.user_id in scoped_ids


def _get_ip(request: Request) -> str:
    fw = request.META.get("HTTP_X_FORWARDED_FOR")
    return fw.split(",")[0] if fw else request.META.get("REMOTE_ADDR", "")


class PrivilegeViewSet(viewsets.ModelViewSet):
    """
    /api/v1/privileges/
      GET    /                → list
      GET    /{id}/           → detail
      PATCH  /{id}/           → update (auto-dispatch relevant commands)
      POST   /{id}/grant-rdp/
      POST   /{id}/revoke-rdp/
      POST   /{id}/add-group/
      POST   /{id}/remove-group/
    """
    queryset          = Privilege.objects.select_related("user").all()
    serializer_class  = PrivilegeSerializer
    permission_classes = [IsAuthenticated, ResourcePrivilegePermission]
    http_method_names = ["get", "patch", "post", "head", "options"]

    def get_queryset(self):
        qs = super().get_queryset()
        user = self.request.user
        if user.role == "SUPER_ADMIN" or getattr(user, "is_super_admin", False):
            return qs
        return qs.filter(user__in=scope_cloud_users(CloudUser.objects.all(), user))

    @staticmethod
    def _sync_user_fields(priv: Privilege) -> None:
        user = priv.user
        user.rdp_access = priv.rdp_access
        user.storage_quota_gb = priv.storage_quota_gb
        user.ram_limit_gb = priv.ram_limit_gb
        user.max_connections = priv.max_connections
        user.save(update_fields=["rdp_access", "storage_quota_gb", "ram_limit_gb", "max_connections"])

    def update(self, request: Request, *args: Any, **kwargs: Any) -> Response:
        partial = kwargs.pop("partial", False)
        instance = self.get_object()
        serializer = self.get_serializer(instance, data=request.data, partial=partial)
        serializer.is_valid(raise_exception=True)

        validated = dict(serializer.validated_data)
        old_rdp = instance.rdp_access
        old_quota = instance.storage_quota_gb
        new_rdp = validated.get("rdp_access", old_rdp)
        new_quota = validated.get("storage_quota_gb", old_quota)
        rdp_changed = new_rdp != old_rdp
        quota_changed = new_quota != old_quota

        if (rdp_changed or quota_changed) and instance.user.target_server_id:
            # Save non-agent fields immediately; defer agent-synced fields until Agent confirms
            non_agent = {k: v for k, v in validated.items() if k not in ("rdp_access", "storage_quota_gb")}
            if non_agent:
                for k, v in non_agent.items():
                    setattr(instance, k, v)
                instance.updated_by = request.user
                instance.save()
                self._sync_user_fields(instance)

            actor_id = str(request.user.id) if request.user else None
            ip_addr = _get_ip(request)

            if rdp_changed:
                cmd = CommandType.GRANT_RDP if new_rdp else CommandType.REVOKE_RDP
                rdp_cmd = queue_command(
                    user=instance.user,
                    command_type=cmd,
                    payload={
                        "username": instance.user.windows_username,
                        "_on_success": {
                            "action": "update_privileges",
                            "privilege_id": str(instance.id),
                            "priv_fields": {"rdp_access": new_rdp},
                            "audit_action": "RDP_GRANTED" if new_rdp else "RDP_REVOKED",
                            "audit_details": f"Updated: RDP={new_rdp}",
                            "actor_id": actor_id,
                            "ip_address": ip_addr,
                        },
                    },
                    priority="HIGH",
                    created_by=request.user,
                )
                rdp_cmd = wait_for_command_completion(rdp_cmd)
                err = command_failure_response(rdp_cmd)
                if err is not None:
                    return err

            if quota_changed:
                quota_cmd = queue_command(
                    user=instance.user,
                    command_type=CommandType.SET_DISK_QUOTA,
                    payload={
                        "username": instance.user.windows_username,
                        "quota_gb": new_quota,
                        "volume": instance.user.assigned_drive or "C:",
                        "_on_success": {
                            "action": "update_privileges",
                            "privilege_id": str(instance.id),
                            "priv_fields": {"storage_quota_gb": new_quota},
                            "audit_action": "PRIVILEGE_UPDATED",
                            "audit_details": f"Updated: Storage={new_quota}GB",
                            "actor_id": actor_id,
                            "ip_address": ip_addr,
                        },
                    },
                    priority="HIGH",
                    created_by=request.user,
                )
                quota_cmd = wait_for_command_completion(quota_cmd)
                err = command_failure_response(quota_cmd)
                if err is not None:
                    return err

            instance.refresh_from_db()
            return Response(PrivilegeSerializer(instance).data)

        priv = serializer.save(updated_by=request.user)
        self._sync_user_fields(priv)
        log_action(
            actor=request.user, action="PRIVILEGE_UPDATED",
            target=priv.user.full_name, target_type="PRIVILEGE",
            details=f"Updated: RDP={priv.rdp_access}, Storage={priv.storage_quota_gb}GB",
            ip_address=_get_ip(request),
        )
        return Response(PrivilegeSerializer(priv).data)

    @action(detail=True, methods=["post"], url_path="grant-rdp")
    def grant_rdp(self, request: Request, pk: str | None = None) -> Response:
        priv = self.get_object()
        if priv.user.target_server_id:
            cmd = queue_command(
                user=priv.user,
                command_type=CommandType.GRANT_RDP,
                payload={
                    "username": priv.user.windows_username,
                    "_on_success": {
                        "action": "update_privileges",
                        "privilege_id": str(priv.id),
                        "priv_fields": {"rdp_access": True},
                        "audit_action": "RDP_GRANTED",
                        "audit_details": f"RDP granted to {priv.user.windows_username}",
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
            priv.refresh_from_db()
            return Response(PrivilegeSerializer(priv).data)

        priv.rdp_access = True
        priv.save(update_fields=["rdp_access", "updated_at"])
        self._sync_user_fields(priv)
        log_action(
            actor=request.user, action="RDP_GRANTED",
            target=priv.user.full_name, target_type="PRIVILEGE",
            details=f"RDP granted to {priv.user.windows_username}",
            ip_address=_get_ip(request),
        )
        return Response(PrivilegeSerializer(priv).data)

    @action(detail=True, methods=["post"], url_path="revoke-rdp")
    def revoke_rdp(self, request: Request, pk: str | None = None) -> Response:
        priv = self.get_object()
        if priv.user.target_server_id:
            cmd = queue_command(
                user=priv.user,
                command_type=CommandType.REVOKE_RDP,
                payload={
                    "username": priv.user.windows_username,
                    "_on_success": {
                        "action": "update_privileges",
                        "privilege_id": str(priv.id),
                        "priv_fields": {"rdp_access": False},
                        "audit_action": "RDP_REVOKED",
                        "audit_details": f"RDP revoked for {priv.user.windows_username}",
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
            priv.refresh_from_db()
            return Response(PrivilegeSerializer(priv).data)

        priv.rdp_access = False
        priv.save(update_fields=["rdp_access", "updated_at"])
        self._sync_user_fields(priv)
        log_action(
            actor=request.user, action="RDP_REVOKED",
            target=priv.user.full_name, target_type="PRIVILEGE",
            details=f"RDP revoked for {priv.user.windows_username}",
            ip_address=_get_ip(request),
        )
        return Response(PrivilegeSerializer(priv).data)

    @action(detail=True, methods=["post"], url_path="add-group")
    def add_group(self, request: Request, pk: str | None = None) -> Response:
        priv = self.get_object()
        srz = GroupSerializer(data=request.data)
        srz.is_valid(raise_exception=True)
        group = srz.validated_data["group_name"]

        if group not in priv.allowed_groups:
            if priv.user.target_server_id:
                cmd = queue_command(
                    user=priv.user,
                    command_type=CommandType.ADD_GROUP,
                    payload={
                        "username": priv.user.windows_username,
                        "group_name": group,
                        "_on_success": {
                            "action": "update_privileges",
                            "privilege_id": str(priv.id),
                            "add_group": group,
                            "audit_action": "PRIVILEGE_UPDATED",
                            "audit_details": f"Added group '{group}' for {priv.user.windows_username}",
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
                priv.refresh_from_db()
                return Response(PrivilegeSerializer(priv).data)

            priv.allowed_groups.append(group)
            priv.save(update_fields=["allowed_groups", "updated_at"])
        return Response(PrivilegeSerializer(priv).data)

    @action(detail=True, methods=["post"], url_path="remove-group")
    def remove_group(self, request: Request, pk: str | None = None) -> Response:
        priv = self.get_object()
        srz = GroupSerializer(data=request.data)
        srz.is_valid(raise_exception=True)
        group = srz.validated_data["group_name"]

        if group in priv.allowed_groups:
            if priv.user.target_server_id:
                cmd = queue_command(
                    user=priv.user,
                    command_type=CommandType.REMOVE_GROUP,
                    payload={
                        "username": priv.user.windows_username,
                        "group_name": group,
                        "_on_success": {
                            "action": "update_privileges",
                            "privilege_id": str(priv.id),
                            "remove_group": group,
                            "audit_action": "PRIVILEGE_UPDATED",
                            "audit_details": f"Removed group '{group}' for {priv.user.windows_username}",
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
                priv.refresh_from_db()
                return Response(PrivilegeSerializer(priv).data)

            priv.allowed_groups.remove(group)
            priv.save(update_fields=["allowed_groups", "updated_at"])
        return Response(PrivilegeSerializer(priv).data)
