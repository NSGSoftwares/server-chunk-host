import logging
from datetime import timedelta
from decimal import Decimal

from django.utils import timezone
from rest_framework import permissions, status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework.exceptions import ValidationError

from apps.commands.completion import command_failure_response, wait_for_command_completion
from apps.commands.constants import CommandType
from apps.commands.dispatcher import queue_command
from apps.rbac.constants import Privilege
from apps.rbac.permissions import HasAnyPrivilege
from apps.rbac.scoping import scope_cloud_users

# Import the pricing calculation service
from apps.settings.services import calculate_monthly_inr
from apps.users.models import CloudUser
from utils.phone import is_valid_mobile, local_mobile_digits

from .models import Subscription
from .serializers import SubscriptionSerializer

log = logging.getLogger(__name__)


def _ip(request) -> str:
    fw = request.META.get("HTTP_X_FORWARDED_FOR")
    return fw.split(",")[0].strip() if fw else request.META.get("REMOTE_ADDR", "")


def _can_assign_user(request, subscription_type: str) -> bool:
    actor = request.user
    role = getattr(actor, "role", "")
    is_super = bool(getattr(actor, "is_super_admin", False) or getattr(actor, "is_superuser", False) or role == "SUPER_ADMIN")
    if is_super or role == "RESELLER":
        return True
    emp_type = getattr(actor, "employer_type", "")
    is_vm = subscription_type == CloudUser.SubscriptionType.VM
    admin_assign = Privilege.ASSIGN_VM_SERVER if is_vm else Privilege.ASSIGN_RENTAL_SERVER
    partner_assign = "partner.assign_vm" if is_vm else "partner.assign_rental"
    if role == "EMPLOYEE" and emp_type == "SYSTEM":
        return actor.has_privilege(admin_assign) and actor.has_privilege(Privilege.CREATE_CLOUD_USER)
    if role == "PARTNER" or (role == "EMPLOYEE" and emp_type == "PARTNER"):
        privileges = set(actor.privilege_codes())
        return partner_assign in privileges and bool(privileges.intersection({
            "partner.create_user", "partner.approve_user",
        }))
    return False


def _can_adjust_price(actor) -> bool:
    role = getattr(actor, "role", "")
    emp_type = getattr(actor, "employer_type", "")
    return bool(
        getattr(actor, "is_super_admin", False)
        or getattr(actor, "is_superuser", False)
        or role == "SUPER_ADMIN"
        or (role == "EMPLOYEE" and emp_type == "SYSTEM" and actor.has_privilege(Privilege.OVERRIDE_PRICE))
    )


def _can_grant_rdp(actor) -> bool:
    role = getattr(actor, "role", "")
    emp_type = getattr(actor, "employer_type", "")
    if role in ("SUPER_ADMIN",) or getattr(actor, "is_super_admin", False) or getattr(actor, "is_superuser", False):
        return True
    if role == "EMPLOYEE" and emp_type == "SYSTEM":
        return actor.has_privilege(Privilege.GRANT_RDP)
    if role == "PARTNER" or (role == "EMPLOYEE" and emp_type == "PARTNER"):
        return "partner.grant_rdp" in set(actor.privilege_codes())
    return False


def _can_allocate_drive(actor) -> bool:
    role = getattr(actor, "role", "")
    emp_type = getattr(actor, "employer_type", "")
    if role in ("SUPER_ADMIN",) or getattr(actor, "is_super_admin", False) or getattr(actor, "is_superuser", False):
        return True
    if role == "EMPLOYEE" and emp_type == "SYSTEM":
        return actor.has_privilege(Privilege.ALLOCATE_SERVER_DRIVES)
    if role == "PARTNER" or (role == "EMPLOYEE" and emp_type == "PARTNER"):
        return "partner.allocate_drive" in set(actor.privilege_codes())
    return False


def _can_adjust_quota(actor) -> bool:
    role = getattr(actor, "role", "")
    emp_type = getattr(actor, "employer_type", "")
    if role in ("SUPER_ADMIN",) or getattr(actor, "is_super_admin", False) or getattr(actor, "is_superuser", False):
        return True
    if role == "EMPLOYEE" and emp_type == "SYSTEM":
        return actor.has_privilege(Privilege.MANAGE_QUOTAS)
    if role == "PARTNER" or (role == "EMPLOYEE" and emp_type == "PARTNER"):
        return "partner.manage_quota" in set(actor.privilege_codes())
    return False


def _scoped_user(actor, user_id):
    return scope_cloud_users(CloudUser.objects.all(), actor).filter(pk=user_id).first()


def _apply_user_assignments(request, user, data):
    """Apply optional partner, reseller, and employee ownership with hierarchy checks."""
    from django.contrib.auth import get_user_model
    from apps.rbac.models import Partner, Reseller
    from apps.rbac.scoping import scope_employees, scope_partners, scope_resellers

    actor = request.user
    role = getattr(actor, "role", "")
    emp_type = getattr(actor, "employer_type", "")
    super_admin = bool(getattr(actor, "is_super_admin", False) or getattr(actor, "is_superuser", False) or role == "SUPER_ADMIN")
    partner_side = role == "PARTNER" or (role == "EMPLOYEE" and emp_type == "PARTNER")
    reseller_side = role == "RESELLER" or (role == "EMPLOYEE" and emp_type == "RESELLER")
    partner_id = data.get("owner_partner_id")
    reseller_id = data.get("owner_reseller_id")
    employee_id = data.get("assigned_employee_id")

    partner = None
    reseller = None
    if partner_side:
        partner = actor.partner_profile if role == "PARTNER" else actor.parent_partner
        if not partner:
            raise ValidationError({"owner_partner_id": "Your partner account is unavailable."})
        if partner_id and str(partner_id) != str(partner.pk):
            raise ValidationError({"owner_partner_id": "You can only assign users to your own partner account."})
        if reseller_id:
            reseller = scope_resellers(Reseller.objects.all(), actor).filter(pk=reseller_id, partner=partner).first()
            if not reseller:
                raise ValidationError({"owner_reseller_id": "Select a reseller in your partner hierarchy."})
        user.owner_partner = partner
        user.owner_reseller = reseller
    elif reseller_side:
        reseller = actor.reseller_profile if role == "RESELLER" else actor.parent_reseller
        if not reseller:
            raise ValidationError({"owner_reseller_id": "Your reseller account is unavailable."})
        if reseller_id and str(reseller_id) != str(reseller.pk):
            raise ValidationError({"owner_reseller_id": "You can only assign users to your own reseller account."})
        if partner_id and str(partner_id) != str(reseller.partner_id):
            raise ValidationError({"owner_partner_id": "The selected partner is outside your hierarchy."})
        user.owner_reseller = reseller
        user.owner_partner = reseller.partner
    elif super_admin or (role == "EMPLOYEE" and emp_type == "SYSTEM"):
        if partner_id:
            if not super_admin and not any(actor.has_privilege(code) for code in (Privilege.VIEW_ALL_PARTNERS, Privilege.VIEW_OWN_PARTNERS)):
                raise ValidationError({"owner_partner_id": "You do not have permission to assign a partner."})
            partner = scope_partners(Partner.objects.all(), actor).filter(pk=partner_id).first()
            if not partner:
                raise ValidationError({"owner_partner_id": "Select an accessible partner."})
            user.owner_partner = partner
        if reseller_id:
            if not super_admin and not any(actor.has_privilege(code) for code in (Privilege.VIEW_ALL_RESELLERS, Privilege.VIEW_OWN_RESELLERS)):
                raise ValidationError({"owner_reseller_id": "You do not have permission to assign a reseller."})
            reseller = scope_resellers(Reseller.objects.all(), actor).filter(pk=reseller_id).first()
            if not reseller or (partner and reseller.partner_id != partner.pk):
                raise ValidationError({"owner_reseller_id": "Select a reseller belonging to the selected partner."})
            if not partner and reseller.partner_id:
                partner = reseller.partner
                user.owner_partner = partner
            user.owner_reseller = reseller

    employee_changed = str(employee_id or "") != str(user.assigned_employee_id or "")
    if employee_changed and "assigned_employee_id" in data:
        if partner_side:
            employee_allowed = actor.has_privilege("partner.create_employee")
        elif reseller_side:
            employee_allowed = actor.has_privilege("reseller.create_employee")
        elif super_admin:
            employee_allowed = True
        else:
            employee_allowed = actor.has_privilege(Privilege.CREATE_EMPLOYEE) or actor.has_privilege(Privilege.VIEW_ALL_EMPLOYEES) or actor.has_privilege(Privilege.VIEW_OWN_EMPLOYEES)
        if not employee_allowed:
            raise ValidationError({"assigned_employee_id": "Employee assignment requires employee creation or employee viewing privileges."})
        if not employee_id:
            user.assigned_employee = None
            return
        User = get_user_model()
        employees = scope_employees(User.objects.filter(role="EMPLOYEE", is_active=True), actor)
        employee = employees.filter(pk=employee_id).first()
        if not employee:
            raise ValidationError({"assigned_employee_id": "Select an active employee in your accessible hierarchy."})
        if partner and employee.parent_partner_id != partner.pk:
            raise ValidationError({"assigned_employee_id": "Employee does not belong to the selected partner."})
        if reseller and employee.parent_reseller_id != reseller.pk:
            raise ValidationError({"assigned_employee_id": "Employee does not belong to the selected reseller."})
        if partner_side and employee.parent_partner_id != partner.pk:
            raise ValidationError({"assigned_employee_id": "You can only assign your own partner employees."})
        if reseller_side and employee.parent_reseller_id != reseller.pk:
            raise ValidationError({"assigned_employee_id": "You can only assign your own reseller employees."})
        user.assigned_employee = employee
        if not user.owner_partner_id and employee.parent_partner_id:
            user.owner_partner = employee.parent_partner
        if not user.owner_reseller_id and employee.parent_reseller_id:
            user.owner_reseller = employee.parent_reseller
            user.owner_partner = employee.parent_reseller.partner


class SubscriptionViewSet(viewsets.ModelViewSet):
    """
    ViewSet for Subscription management.
    """
    queryset = Subscription.objects.select_related("user").all()
    serializer_class = SubscriptionSerializer
    permission_classes = [permissions.IsAuthenticated]
    http_method_names = ["get", "post", "head", "options"]

    def get_permissions(self):
        read_codes = [
            Privilege.VIEW_BILLING,
            Privilege.VIEW_PAYMENT_HISTORY,
            Privilege.VIEW_ALL_CLOUD_USERS,
            Privilege.VIEW_OWN_CLOUD_USERS,
        ]
        read_partner_codes = [
            "partner.view_billing",
            "partner.view_all_users",
        ]
        action_codes = {
            "renew": (Privilege.RENEW_SUBSCRIPTION, "partner.renew_subscription"),
            "suspend": (Privilege.CANCEL_SUBSCRIPTION, "partner.cancel_subscription"),
            "cancel": (Privilege.CANCEL_SUBSCRIPTION, "partner.cancel_subscription"),
            "create": ([Privilege.ASSIGN_VM_SERVER, Privilege.ASSIGN_RENTAL_SERVER], ["partner.assign_vm", "partner.assign_rental"]),
        }
        if self.action in ("list", "retrieve", "expiring"):
            self.required_privilege = read_codes
            self.required_partner_privilege = read_partner_codes
            self.allow_reseller = True
        elif self.action in action_codes:
            self.required_privilege, self.required_partner_privilege = action_codes[self.action]
            self.allow_reseller = False
        else:
            self.required_privilege = None
            self.required_partner_privilege = None
            self.allow_reseller = False
        return [HasAnyPrivilege()]

    def get_queryset(self):
        visible_users = scope_cloud_users(CloudUser.objects.all(), self.request.user)
        return super().get_queryset().filter(user__in=visible_users)

    @action(detail=True, methods=["post"])
    def renew(self, request, pk=None):
        sub = self.get_object()
        try:
            extend_days = int(request.data.get("extend_days", 30))
        except (TypeError, ValueError):
            return Response({"detail": "extend_days must be an integer."}, status=status.HTTP_400_BAD_REQUEST)
        if extend_days < 1 or extend_days > 3650:
            return Response({"detail": "extend_days must be between 1 and 3650."}, status=status.HTTP_400_BAD_REQUEST)
        now = timezone.now()
        if sub.valid_until and sub.valid_until > now:
            new_valid_until = sub.valid_until + timedelta(days=extend_days)
        else:
            new_valid_until = now + timedelta(days=extend_days)

        user = sub.user
        was_disabled = user.status in (CloudUser.Status.EXPIRED, CloudUser.Status.SUSPENDED) or user.is_disabled is True
        if was_disabled and user.target_server_id:
            cmd = queue_command(
                user=user,
                command_type=CommandType.ENABLE_USER,
                payload={
                    "username": user.windows_username or user.username,
                    "_on_success": {
                        "action": "renew_subscription",
                        "user_id": str(user.id),
                        "subscription_id": str(sub.id),
                        "valid_until": new_valid_until.isoformat(),
                        "end_date": new_valid_until.date().isoformat(),
                        "target": user.full_name or user.username,
                        "audit_details": f"Renewed subscription & re-enabled @{user.username}",
                        "actor_id": str(request.user.id) if request.user else None,
                        "ip_address": _ip(request),
                    },
                },
                priority="HIGH",
                created_by=request.user,
            )
            cmd = wait_for_command_completion(cmd)
            err = command_failure_response(cmd)
            if err is not None:
                return err
            sub.refresh_from_db()
            return Response(SubscriptionSerializer(sub).data)

        sub.valid_until = new_valid_until
        if hasattr(Subscription, "Status"):
            sub.status = getattr(Subscription.Status, "ACTIVE", "ACTIVE")
        else:
            sub.status = "ACTIVE"
        sub.save()
        user._skip_update_signal = True
        user.status = CloudUser.Status.ACTIVE
        user.is_disabled = False
        user.end_date = sub.valid_until.date()
        user.save(update_fields=["status", "is_disabled", "end_date", "updated_at"])
        return Response(SubscriptionSerializer(sub).data)

    @action(detail=True, methods=["post"])
    def suspend(self, request, pk=None):
        sub = self.get_object()
        if hasattr(Subscription, "Status"):
            sub.status = getattr(Subscription.Status, "SUSPENDED", "SUSPENDED")
        else:
            sub.status = "SUSPENDED"
        sub.save()
        return Response(SubscriptionSerializer(sub).data)

    @action(detail=True, methods=["post"])
    def cancel(self, request, pk=None):
        sub = self.get_object()
        if hasattr(Subscription, "Status"):
            sub.status = getattr(Subscription.Status, "CANCELLED", "CANCELLED")
        else:
            sub.status = "CANCELLED"
        sub.save()
        return Response(SubscriptionSerializer(sub).data)

    @action(detail=False, methods=["get"])
    def expiring(self, request):
        now = timezone.now()
        upcoming = now + timedelta(days=7)
        qs = self.get_queryset().filter(valid_until__gte=now, valid_until__lte=upcoming)
        return Response(SubscriptionSerializer(qs, many=True).data)


class AssignVmView(APIView):
    """
    POST /api/v1/subscriptions/assign-vm/
    Allocates VM resources to a self-registered PENDING user,
    saves the Subscription model (with calculated price),
    and dispatches the Windows creation command.
    """
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        data = request.data
        if not _can_assign_user(request, CloudUser.SubscriptionType.VM):
            return Response({"detail": "You need the VM assignment privilege and either create-user or approval access."}, status=status.HTTP_403_FORBIDDEN)
        phone = (data.get("phone") or "").strip()
        if not is_valid_mobile(phone):
            return Response({"message": "Enter a valid 10-digit mobile number."}, status=status.HTTP_400_BAD_REQUEST)
        user_id = data.get("userId") or data.get("user_id")
        if not user_id:
            return Response({"message": "userId is required"}, status=status.HTTP_400_BAD_REQUEST)

        user = _scoped_user(request.user, user_id)
        if user is None:
            return Response({"message": "User not found"}, status=status.HTTP_404_NOT_FOUND)

        # VM User/Machine gets essential full server privileges: RDP is always granted, drive is always C:
        requested_drive = (data.get("assigned_drive") or "C:").strip().upper()
        if requested_drive != "C:" and not _can_allocate_drive(request.user):
            return Response({"detail": "You do not have permission to allocate a non-default server drive."}, status=status.HTTP_403_FORBIDDEN)

        # ─── 1. Validate Server Reservation (if target_server_id provided) ───
        target_server_id = data.get("target_server_id")
        if target_server_id:
            from apps.servers.models import Server
            try:
                server = Server.objects.get(id=target_server_id)
            except Server.DoesNotExist:
                return Response({"detail": "Selected server does not exist."}, status=status.HTTP_400_BAD_REQUEST)
            conflicting = server.cloud_users.exclude(status=CloudUser.Status.DELETED).exclude(id=user.id)
            vm_conflict = conflicting.filter(subscription_type=CloudUser.SubscriptionType.VM).first()
            if vm_conflict:
                return Response(
                    {"detail": f"Server '{server.name}' is already reserved exclusively for VM user '{vm_conflict.username}'."},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            if conflicting.exists():
                return Response(
                    {"detail": f"Server '{server.name}' already has active/rental users. A VM user requires a dedicated server."},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            user.target_server = server
            user.host_ip = server.user_connection_ip or server.user_connection_host or server.ip_address or server.hostname or ""
            user.bm_machine = server.bm_machine or ""

        user.subscription_type = CloudUser.SubscriptionType.VM

        # ─── 2. Update Profile Fields ──────────────────────────
        user.full_name = data.get("full_name") or user.full_name
        user.email = data.get("email") or user.email
        user.phone_number = local_mobile_digits(phone, user.phone_country_code or "+91")

        vm_username = (data.get("vm_username") or user.username or "").strip()
        if vm_username:
            user.windows_username = vm_username
            if not user.username:
                user.username = vm_username

        if hasattr(user, "assigned_drive"):
            user.assigned_drive = data.get("assigned_drive") or getattr(user, "assigned_drive", "C:") or "C:"
        if hasattr(user, "description"):
            user.description = data.get("description") or getattr(user, "description", "") or ""

        # ─── 2. Account Flags ─────────────────────────────────
        if hasattr(user, "user_must_change_password"):
            user.user_must_change_password = bool(data.get("opt_must_change_pass", False))
        if hasattr(user, "user_cannot_change_password"):
            user.user_cannot_change_password = bool(data.get("opt_cannot_change_pass", False))
        if hasattr(user, "password_never_expires"):
            user.password_never_expires = bool(data.get("opt_pass_never_expires", True))
        if hasattr(user, "is_disabled"):
            user.is_disabled = bool(data.get("opt_disabled", False))

        has_target_server = bool(user.target_server_id)
        user._skip_update_signal = True
        user.status = getattr(CloudUser.Status, "PENDING", "PENDING") if has_target_server else getattr(CloudUser.Status, "ACTIVE", "ACTIVE")
        _apply_user_assignments(request, user, data)
        user.save()

        # ─── 3. Specs & Pricing Calculation ───────────────────
        from apps.users.serializers import resolve_vm_server_specs
        specs = resolve_vm_server_specs(getattr(user, "target_server", None))
        cpu = specs["cpu_cores"] or int(data.get("cpu_cores") or 2)
        ram = specs["ram_limit_gb"] or int(data.get("ram_limit_gb") or 4)
        ssd = specs["storage_quota_gb"] if specs["storage_quota_gb"] is not None else 0
        raw_max_conn = data.get("max_connections")
        max_conn = int(raw_max_conn) if raw_max_conn not in (None, "", 0, "0") else None

        partner_badge = "BASE"
        if hasattr(user, "owner_partner") and user.owner_partner and hasattr(user.owner_partner, "badge"):
            partner_badge = user.owner_partner.badge

        calculated_amount = calculate_monthly_inr(cpu, ram, ssd, partner_badge)
        amount_inr = Decimal(str(data.get("amount") or calculated_amount)) if _can_adjust_price(request.user) else calculated_amount

        # ─── 4. Create/Update Subscription ─────────────────────
        Subscription.objects.update_or_create(
            user=user,
            defaults={
                "type": getattr(Subscription.Type, "VM", "VM"),
                "cpu_cores": cpu,
                "ram_gb": ram,
                "storage_gb": ssd,
                "max_connections": max_conn or 0,
                "amount_inr": amount_inr,
                "status": getattr(Subscription.Status, "SUSPENDED", "SUSPENDED") if has_target_server else getattr(Subscription.Status, "ACTIVE", "ACTIVE"),
                "valid_until": timezone.now() + timedelta(days=30),  # Defaults to 1 month validity
            }
        )

        # ─── 5. Update Legacy Privileges Obj (If Used) ────────
        priv = getattr(user, "privileges", None)
        if priv is not None:
            if hasattr(priv, "storage_quota_gb"):
                priv.storage_quota_gb = ssd
            if hasattr(priv, "ram_limit_gb"):
                priv.ram_limit_gb = ram
            if hasattr(priv, "max_connections"):
                priv.max_connections = max_conn or 0
            if hasattr(priv, "rdp_access"):
                priv.rdp_access = True
            priv.save()
        user.rdp_access = True
        user.cpu_cores = cpu
        user.ram_limit_gb = ram
        user.storage_quota_gb = ssd
        user.max_connections = max_conn
        user.block_control_panel = False
        user.block_main_drive = False
        user.save(update_fields=[
            "rdp_access", "cpu_cores", "ram_limit_gb", "storage_quota_gb",
            "max_connections", "block_control_panel", "block_main_drive",
        ])

        # ─── 6. Dispatch Windows Command ───────────────────────
        password = data.get("password") or data.get("vm_password") or ""
        if has_target_server:
            cmd = queue_command(
                user=user,
                command_type=CommandType.CREATE_WINDOWS_USER,
                payload={
                    "username": user.windows_username,
                    "full_name": user.full_name,
                    "description": getattr(user, "description", "") or "Managed VM User/Machine",
                    "password": password,
                    "user_must_change_password": bool(data.get("opt_must_change_pass", False)),
                    "user_cannot_change_password": bool(data.get("opt_cannot_change_pass", False)),
                    "password_never_expires": bool(data.get("opt_pass_never_expires", True)),
                    "is_disabled": bool(data.get("opt_disabled", False)),
                    "assigned_drive": "C:",
                    "storage_quota_gb": 0,
                    "block_control_panel": False,
                    "block_main_drive": False,
                    "rdp_access": True,
                    "grant_rdp": True,
                    "groups": ["Remote Desktop Users"],
                    "_on_success": {
                        "action": "activate_provisioned_user",
                        "user_id": str(user.id),
                        "is_disabled": bool(data.get("opt_disabled", False)),
                        "audit_action": "USER_ACTIVATED",
                        "target": user.full_name,
                        "audit_details": f"Assigned VM to {user.windows_username} (₹{amount_inr}/mo)",
                        "actor_id": str(request.user.id) if request.user else None,
                        "ip_address": _ip(request),
                    },
                },
                priority="HIGH",
                created_by=request.user,
            )
            cmd = wait_for_command_completion(cmd)
            err = command_failure_response(cmd)
            if err is not None:
                return err
            return Response(
                {"message": "VM assigned successfully", "user_id": str(user.id)},
                status=status.HTTP_201_CREATED,
            )

        try:
            from apps.audit.utils import log_action
            log_action(
                actor=request.user,
                action="USER_ACTIVATED",
                target=user.full_name,
                target_type="USER",
                details=f"Assigned VM to {user.windows_username} (₹{amount_inr}/mo)",
                ip_address=_ip(request),
            )
        except Exception:
            pass

        return Response(
            {"message": "VM assigned successfully", "user_id": str(user.id)},
            status=status.HTTP_201_CREATED,
        )


class AssignRentalView(APIView):
    """
    POST /api/v1/subscriptions/assign-rental/
    Allocates rental resources to a self-registered PENDING user,
    saves the Subscription model (with calculated price),
    and dispatches Windows creation command.
    """
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        data = request.data
        if not _can_assign_user(request, CloudUser.SubscriptionType.RENTAL):
            return Response({"detail": "You need the Rental assignment privilege and either create-user or approval access."}, status=status.HTTP_403_FORBIDDEN)
        phone = (data.get("phone") or "").strip()
        if not is_valid_mobile(phone):
            return Response({"message": "Enter a valid 10-digit mobile number."}, status=status.HTTP_400_BAD_REQUEST)
        user_id = data.get("userId") or data.get("user_id")
        if not user_id:
            return Response({"message": "userId is required"}, status=status.HTTP_400_BAD_REQUEST)

        user = _scoped_user(request.user, user_id)
        if user is None:
            return Response({"message": "User not found"}, status=status.HTTP_404_NOT_FOUND)

        # ─── 1. Validate Server Reservation (if target_server_id provided) ───
        target_server_id = data.get("target_server_id")
        if target_server_id:
            from apps.servers.models import Server
            try:
                server = Server.objects.get(id=target_server_id)
            except Server.DoesNotExist:
                return Response({"detail": "Selected server does not exist."}, status=status.HTTP_400_BAD_REQUEST)
            vm_conflict = server.cloud_users.exclude(status=CloudUser.Status.DELETED).exclude(id=user.id).filter(
                subscription_type=CloudUser.SubscriptionType.VM
            ).first()
            if vm_conflict:
                return Response(
                    {"detail": f"Server '{server.name}' is reserved exclusively for VM user '{vm_conflict.username}'. Cloud/Rental users cannot be added to this server."},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            user.target_server = server
            user.host_ip = server.user_connection_ip or server.user_connection_host or server.ip_address or server.hostname or ""
            user.bm_machine = server.bm_machine or ""

        user.subscription_type = CloudUser.SubscriptionType.RENTAL

        # ─── 2. Update Profile Fields ──────────────────────────
        user.full_name = data.get("full_name") or user.full_name
        user.email = data.get("email") or user.email
        user.phone_number = local_mobile_digits(phone, user.phone_country_code or "+91")

        username = (data.get("username") or user.username or "").strip()
        if username:
            user.windows_username = username
            user.username = username

        has_target_server = bool(user.target_server_id)
        user._skip_update_signal = True
        user.status = getattr(CloudUser.Status, "PENDING", "PENDING") if has_target_server else getattr(CloudUser.Status, "ACTIVE", "ACTIVE")
        _apply_user_assignments(request, user, data)
        user.save()

        # ─── 2. Specs & Pricing Calculation ───────────────────
        # Rentals typically use fixed/proxy values for resource calculation if not fully granular
        cpu = int(data.get("cpu_cores") or 1)
        ram = int(data.get("ram_limit_gb") or 2)
        ssd = int(data.get("storage_quota_gb") or 25)
        if ssd != 25 and not _can_adjust_quota(request.user):
            return Response({"detail": "You do not have permission to adjust the customer's storage quota."}, status=status.HTTP_403_FORBIDDEN)
        max_connections = int(data.get("max_connections") or 1)

        partner_badge = "BASE"
        if hasattr(user, "owner_partner") and user.owner_partner and hasattr(user.owner_partner, "badge"):
            partner_badge = user.owner_partner.badge

        calculated_amount = calculate_monthly_inr(cpu, ram, ssd, partner_badge)
        amount_inr = Decimal(str(data.get("amount") or calculated_amount)) if _can_adjust_price(request.user) else calculated_amount

        # ─── 3. Create/Update Subscription ─────────────────────
        Subscription.objects.update_or_create(
            user=user,
            defaults={
                "type": getattr(Subscription.Type, "RENTAL", "RENTAL"),
                "cpu_cores": cpu,
                "ram_gb": ram,
                "storage_gb": ssd,
                "max_connections": max_connections,
                "amount_inr": amount_inr,
                "status": getattr(Subscription.Status, "SUSPENDED", "SUSPENDED") if has_target_server else getattr(Subscription.Status, "ACTIVE", "ACTIVE"),
                "valid_until": timezone.now() + timedelta(days=30),  # Defaults to 1 month validity
            }
        )

        # ─── 4. Update Legacy Privileges Obj (If Used) ────────
        priv = getattr(user, "privileges", None)
        if priv is not None and hasattr(priv, "max_connections"):
            priv.max_connections = max_connections
            if hasattr(priv, "rdp_access"):
                priv.rdp_access = False
            if hasattr(priv, "allowed_groups"):
                priv.allowed_groups = []
            priv.save()
        user.rdp_access = False
        user.cpu_cores = cpu
        user.ram_limit_gb = ram
        user.storage_quota_gb = ssd
        user.max_connections = max_connections
        user.subscription_amount = amount_inr
        user.block_control_panel = True
        user.block_main_drive = True
        user.save(update_fields=[
            "rdp_access", "cpu_cores", "ram_limit_gb", "storage_quota_gb",
            "max_connections", "subscription_amount", "block_control_panel",
            "block_main_drive", "updated_at",
        ])

        # ─── 5. Dispatch Windows Command ───────────────────────
        password = data.get("password") or ""
        if has_target_server:
            cmd = queue_command(
                user=user,
                command_type=CommandType.CREATE_WINDOWS_USER,
                payload={
                    "username": user.windows_username,
                    "full_name": user.full_name,
                    "password": password,
                    "password_never_expires": True,
                    "is_disabled": False,
                    "rdp_access": False,
                    "grant_rdp": False,
                    "block_control_panel": True,
                    "block_main_drive": True,
                    "groups": [],
                    "_on_success": {
                        "action": "activate_provisioned_user",
                        "user_id": str(user.id),
                        "is_disabled": False,
                        "audit_action": "USER_ACTIVATED",
                        "target": user.full_name,
                        "audit_details": f"Assigned rental to {user.windows_username} (₹{amount_inr}/mo)",
                        "actor_id": str(request.user.id) if request.user else None,
                        "ip_address": _ip(request),
                    },
                },
                priority="HIGH",
                created_by=request.user,
            )
            cmd = wait_for_command_completion(cmd)
            err = command_failure_response(cmd)
            if err is not None:
                return err
            return Response(
                {"message": "Rental assigned successfully", "user_id": str(user.id)},
                status=status.HTTP_201_CREATED,
            )

        try:
            from apps.audit.utils import log_action
            log_action(
                actor=request.user,
                action="USER_ACTIVATED",
                target=user.full_name,
                target_type="USER",
                details=f"Assigned rental to {user.windows_username} (₹{amount_inr}/mo)",
                ip_address=_ip(request),
            )
        except Exception:
            pass

        return Response(
            {"message": "Rental assigned successfully", "user_id": str(user.id)},
            status=status.HTTP_201_CREATED,
        )
