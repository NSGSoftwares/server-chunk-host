import datetime
import logging
import re
import unicodedata
from decimal import Decimal
from typing import Any

from django.contrib.auth.hashers import make_password
from django.core.cache import cache
from django.db import transaction
from django.utils import timezone
from rest_framework import serializers

from apps.privileges.models import Privilege
from apps.subscriptions.models import Subscription
from utils.phone import local_mobile_digits

from .models import CloudUser

log = logging.getLogger(__name__)


# ─── Nested Serializers ─────────────────────────────────────────────────────
class NestedSubscriptionSerializer(serializers.ModelSerializer):
    days_remaining = serializers.IntegerField(read_only=True)
    is_expiring_soon = serializers.BooleanField(read_only=True)
    valid_from = serializers.SerializerMethodField()
    valid_until = serializers.SerializerMethodField()

    class Meta:
        model = Subscription
        fields = (
            "id", "plan_name", "status", "valid_from", "valid_until",
            "price", "currency", "auto_renew", "renewed_at",
            "days_remaining", "is_expiring_soon", "created_at",
        )

    def get_valid_from(self, obj: Subscription) -> str | None:
        if not obj.valid_from:
            return None
        if isinstance(obj.valid_from, datetime.datetime):
            return obj.valid_from.isoformat()
        return str(obj.valid_from)

    def get_valid_until(self, obj: Subscription) -> str | None:
        if not obj.valid_until:
            return None
        if isinstance(obj.valid_until, datetime.datetime):
            return obj.valid_until.isoformat()
        return str(obj.valid_until)


class NestedPrivilegeSerializer(serializers.ModelSerializer):
    class Meta:
        model = Privilege
        fields = (
            "id", "rdp_access", "storage_quota_gb", "ram_limit_gb",
            "max_connections", "allowed_groups", "updated_at",
        )


# ─── READ SERIALIZER ────────────────────────────────────────────────────────
def resolve_vm_server_specs(server):
    """Derive full-server CPU cores, RAM (GB), storage (GB), and max connections for VM users."""
    if server is None:
        return {
            "cpu_cores": None,
            "ram_limit_gb": None,
            "storage_quota_gb": None,
            "max_connections": None,
        }
    cpu_cores = int(server.cpu_cores) if getattr(server, "cpu_cores", None) else None
    ram_mb = getattr(server, "ram_total_mb", None)
    ram_limit_gb = max(1, round(ram_mb / 1024)) if ram_mb else None
    disk_gb = getattr(server, "disk_total_gb", None)
    if not disk_gb:
        try:
            disk_gb = (
                server.metrics.filter(disk_total_gb__gt=0)
                .order_by("-timestamp")
                .values_list("disk_total_gb", flat=True)
                .first()
            )
        except Exception:
            disk_gb = None
    if not disk_gb:
        used_gb = getattr(server, "disk_used_gb", None)
        disk_pct = getattr(server, "disk_percent", None)
        if used_gb and disk_pct and disk_pct > 0:
            disk_gb = used_gb / (disk_pct / 100.0)
    storage_quota_gb = max(1, round(disk_gb)) if disk_gb else None
    return {
        "cpu_cores": cpu_cores,
        "ram_limit_gb": ram_limit_gb,
        "storage_quota_gb": storage_quota_gb,
        "max_connections": None,
    }


class CloudUserSerializer(serializers.ModelSerializer):
    subscription = NestedSubscriptionSerializer(read_only=True)
    privileges = NestedPrivilegeSerializer(read_only=True)
    full_name = serializers.CharField(read_only=True)
    phone = serializers.CharField(read_only=True)
    owner_partner_name = serializers.CharField(
        source="owner_partner.name", read_only=True, default=None
    )
    owner_reseller_name = serializers.CharField(
        source="owner_reseller.name", read_only=True, default=None
    )
    owner_partner_badge = serializers.CharField(
        source="owner_partner.badge", read_only=True, default="BASE"
    )
    owner_partner_id = serializers.UUIDField(read_only=True, allow_null=True)
    owner_reseller_id = serializers.UUIDField(read_only=True, allow_null=True)
    assigned_employee_id = serializers.IntegerField(
        source="assigned_employee.id", read_only=True, allow_null=True, default=None
    )
    assigned_employee_name = serializers.CharField(
        source="assigned_employee.get_full_name", read_only=True, default=None
    )
    is_configured = serializers.SerializerMethodField()

    target_server_id = serializers.UUIDField(source="target_server.id", read_only=True, allow_null=True)
    target_server_name = serializers.CharField(source="target_server.name", read_only=True, default=None)

    class Meta:
        model = CloudUser
        fields = (
            "id", "username", "windows_username",
            "first_name", "last_name", "full_name",
            "email", "phone", "phone_country_code", "phone_number",
            "subscription_type", "target_server_id", "target_server_name",
            "host_ip", "bm_machine", "vm_name", "description",
            "server_name", "rental_name", "max_connections",
            "start_date", "end_date", "subscription_amount",
            "assigned_drive",
            "cpu_cores", "ram_limit_gb", "storage_quota_gb",
            "user_must_change_password", "user_cannot_change_password",
            "password_never_expires", "is_disabled",
            "block_main_drive", "block_control_panel", "rdp_access",
            "status", "notes",
            "is_configured",
            "owner_partner_name", "owner_reseller_name",
            "owner_partner_badge", "assigned_employee_id", "assigned_employee_name",
            "owner_partner_id", "owner_reseller_id",
            "subscription", "privileges",
            "created_at", "updated_at",
        )
        read_only_fields = (
            "status", "windows_username",
            "created_at", "updated_at",
            "full_name", "phone",
            "is_configured",
            "owner_partner_name", "owner_reseller_name",
            "owner_partner_badge", "assigned_employee_id", "assigned_employee_name",
            "owner_partner_id", "owner_reseller_id",
            "target_server_id", "target_server_name",
        )

    def to_representation(self, instance):
        data = super().to_representation(instance)
        actor = getattr(self.context.get("request"), "user", None)
        is_super_admin = bool(actor and (
            getattr(actor, "is_super_admin", False)
            or getattr(actor, "is_superuser", False)
            or getattr(actor, "role", "") == "SUPER_ADMIN"
        ))
        if not is_super_admin:
            data.pop("host_ip", None)
            data.pop("bm_machine", None)
        return data

    def get_is_configured(self, obj: CloudUser) -> bool:
        return bool(obj.subscription_type and obj.assigned_drive and obj.target_server_id)

    def to_representation(self, instance: CloudUser) -> dict[str, Any]:
        data = super().to_representation(instance)
        if instance.subscription_type == CloudUser.SubscriptionType.VM:
            specs = resolve_vm_server_specs(getattr(instance, "target_server", None))
            if specs["cpu_cores"] is not None:
                data["cpu_cores"] = specs["cpu_cores"]
            if specs["ram_limit_gb"] is not None:
                data["ram_limit_gb"] = specs["ram_limit_gb"]
            if specs["storage_quota_gb"] is not None:
                data["storage_quota_gb"] = specs["storage_quota_gb"]
            # For VM users (full server), None means Unlimited connections
            data["max_connections"] = instance.max_connections
        elif instance.subscription_type == CloudUser.SubscriptionType.RENTAL:
            data["rdp_access"] = False
            data["block_main_drive"] = True
            data["block_control_panel"] = True
            try:
                subscription = instance.subscription
            except Subscription.DoesNotExist:
                subscription = None
            if subscription:
                data["cpu_cores"] = instance.cpu_cores or subscription.cpu_cores
                data["ram_limit_gb"] = instance.ram_limit_gb or subscription.ram_gb
                data["storage_quota_gb"] = instance.storage_quota_gb or subscription.storage_gb
                data["max_connections"] = instance.max_connections or subscription.max_connections
        return data


# ─── STEP 1: CREATE (PENDING) ───────────────────────────────────────────────
class CreateCloudUserSerializer(serializers.Serializer):
    first_name = serializers.CharField(max_length=128)
    last_name = serializers.CharField(max_length=128, required=False, allow_blank=True, default="")
    email = serializers.EmailField()

    phone_country_code = serializers.CharField(max_length=6, required=False, allow_blank=True, default="+91")
    phone_number = serializers.CharField(max_length=20, required=True, allow_blank=False)
    phone = serializers.CharField(max_length=32, required=False, allow_blank=True, write_only=True)

    username = serializers.CharField(max_length=150)
    password = serializers.CharField(min_length=8, write_only=True)
    confirm_password = serializers.CharField(min_length=8, write_only=True, required=False)

    def _requires_phone_otp(self) -> bool:
        request = self.context.get("request")
        user = getattr(request, "user", None)
        manual_creator_roles = {"SUPER_ADMIN", "EMPLOYEE", "PARTNER", "RESELLER"}
        return not (
            getattr(user, "is_authenticated", False)
            and (
                getattr(user, "is_superuser", False)
                or getattr(user, "is_super_admin", False)
                or getattr(user, "role", "") in manual_creator_roles
            )
        )

    def validate_username(self, v: str) -> str:
        v = v.strip()
        if CloudUser.objects.filter(username__iexact=v).exists():
            raise serializers.ValidationError("Username already exists")
        return v

    def validate_email(self, v: str) -> str:
        v = v.strip().lower()
        if CloudUser.objects.filter(email__iexact=v).exists():
            raise serializers.ValidationError("Email already exists")
        return v

    def validate(self, attrs: dict[str, Any]) -> dict[str, Any]:
        from apps.settings.models import SystemSettings

        pwd = attrs.get("password")
        confirm = attrs.get("confirm_password")
        minimum = SystemSettings.load().password_min_length
        if pwd and len(pwd) < minimum:
            raise serializers.ValidationError({"password": f"Password must be at least {minimum} characters."})
        if confirm and pwd != confirm:
            raise serializers.ValidationError({"confirm_password": "Passwords do not match"})

        combined = (attrs.pop("phone", "") or "").strip()
        if combined and not attrs.get("phone_number"):
            cc, local = _split_phone(combined)
            attrs["phone_country_code"] = cc
            attrs["phone_number"] = local

        attrs["phone_country_code"] = (attrs.get("phone_country_code") or "+91").strip()
        local_number = local_mobile_digits(attrs.get("phone_number", ""), attrs["phone_country_code"])
        if len(local_number) != 10:
            raise serializers.ValidationError({"phone_number": "Enter a valid 10-digit mobile number."})
        attrs["phone_number"] = local_number
        return attrs

    @transaction.atomic
    def create(self, validated: dict[str, Any]) -> CloudUser:
        raw_password = validated["password"]
        verified_phone = f"{validated['phone_country_code']}{validated['phone_number']}"
        verification_key = f"whatsapp_otp_verified_{_clean_phone(verified_phone)}"
        requires_phone_otp = self._requires_phone_otp()
        if requires_phone_otp and not cache.get(verification_key):
            raise serializers.ValidationError({"phone_number": "Verify this mobile number with the OTP before creating the account."})

        user = CloudUser.objects.create(
            first_name=validated["first_name"],
            last_name=validated["last_name"],
            email=validated["email"],
            phone_country_code=validated["phone_country_code"],
            phone_number=validated["phone_number"],
            username=validated["username"],
            windows_username=validated["username"],
            password_hash=make_password(raw_password),
            status=CloudUser.Status.PENDING,
            created_by=getattr(self.context.get("request"), "user", None),
        )

        # Cache raw password securely for Step 2 execution (Rental path only —
        # VM users now require a deliberately separate windows_password at
        # configure time, see ConfigureCloudUserSerializer below).
        cache_key = f"user_raw_pwd_{user.id}"
        cache.set(cache_key, raw_password, timeout=3600)
        if requires_phone_otp:
            cache.delete(verification_key)
        user._raw_password_for_agent = raw_password  # type: ignore[attr-defined]

        return user


# ─── STEP 2: CONFIGURE (ACTIVATE) ───────────────────────────────────────────
class ConfigureCloudUserSerializer(serializers.Serializer):
    subscription_type = serializers.ChoiceField(choices=CloudUser.SubscriptionType.choices)
    target_server_id = serializers.UUIDField(required=True)

    host_name = serializers.CharField(max_length=100, required=False, allow_blank=True, default="", write_only=True)
    host_ip = serializers.CharField(max_length=100, required=False, allow_blank=True, default="", write_only=True)
    bm_machine = serializers.CharField(max_length=100, required=False, allow_blank=True, default="", write_only=True)

    start_date = serializers.DateField()
    end_date = serializers.DateField()

    subscription_amount = serializers.DecimalField(max_digits=10, decimal_places=2, required=False, default=Decimal("0.00"))
    assigned_drive = serializers.CharField(max_length=10, required=False, default="C:")

    # ── VM specific ──
    vm_name = serializers.CharField(max_length=100, required=False, allow_blank=True, default="")
    # Windows/RDP account username -- deliberately independent of the portal
    # login username (CloudUser.username). Required for VM users below.
    vm_username = serializers.CharField(max_length=20, required=False, allow_blank=True, default="")
    # Windows/RDP account password -- deliberately independent of the portal
    # login password (CloudUser.password_hash, set in CreateCloudUserSerializer).
    # Required for VM users: the admin must set this explicitly rather than
    # the Windows account silently inheriting the portal login password.
    windows_password = serializers.CharField(
        max_length=127, required=False, allow_blank=True, write_only=True
    )
    description = serializers.CharField(required=False, allow_blank=True, default="")
    cpu_cores = serializers.IntegerField(required=False, allow_null=True, default=None, min_value=0)
    ram_limit_gb = serializers.IntegerField(required=False, allow_null=True, default=None, min_value=0)
    storage_quota_gb = serializers.IntegerField(required=False, allow_null=True, default=None, min_value=0)
    user_must_change_password = serializers.BooleanField(required=False, default=False)
    user_cannot_change_password = serializers.BooleanField(required=False, default=False)
    password_never_expires = serializers.BooleanField(required=False, default=True)
    is_disabled = serializers.BooleanField(required=False, default=False)
    block_main_drive = serializers.BooleanField(required=False, default=False)
    block_control_panel = serializers.BooleanField(required=False, default=False)
    rdp_access = serializers.BooleanField(required=False, default=False)

    # ── Rental specific ──
    server_name = serializers.CharField(max_length=100, required=False, allow_blank=True, default="")
    rental_name = serializers.CharField(max_length=100, required=False, allow_blank=True, default="")
    max_connections = serializers.IntegerField(required=False, default=1, min_value=1)

    def validate(self, attrs: dict[str, Any]) -> dict[str, Any]:
        if attrs["end_date"] <= attrs["start_date"]:
            raise serializers.ValidationError({"end_date": "End date must be after start date"})

        if attrs.get("user_must_change_password") and attrs.get("user_cannot_change_password"):
            raise serializers.ValidationError({"user_cannot_change_password": "Cannot enable both 'must change' and 'cannot change' password"})

        if attrs.get("user_must_change_password") and attrs.get("password_never_expires"):
            raise serializers.ValidationError({"password_never_expires": "Cannot enable both 'must change password' and 'never expires'"})

        if attrs["end_date"] < timezone.localdate():
            raise serializers.ValidationError({"end_date": "End date cannot be in the past. Renew the subscription instead."})

        sub_type = attrs["subscription_type"]
        if sub_type == CloudUser.SubscriptionType.VM:
            if not attrs.get("vm_name"):
                raise serializers.ValidationError({"vm_name": "VM Name is required"})
            # allow_blank + min_length together don't reject "" in DRF (blank
            # short-circuits field validators), so this is enforced here instead.
            vm_username = (attrs.get("vm_username") or "").strip()
            if not vm_username:
                raise serializers.ValidationError({"vm_username": "A Windows account username is required for VM users"})
            if not re.fullmatch(r"[A-Za-z0-9._-]{1,20}", vm_username):
                raise serializers.ValidationError(
                    {"vm_username": "Use 1-20 ASCII letters, digits, dots, underscores, or hyphens."}
                )
            from apps.settings.models import SystemSettings

            password = attrs.get("windows_password") or ""
            if not password or any(unicodedata.category(char) == "Cc" for char in password):
                raise serializers.ValidationError(
                    {"windows_password": "A Windows account password is required for VM users"}
                )
        elif sub_type == CloudUser.SubscriptionType.RENTAL:
            if not attrs.get("server_name"):
                raise serializers.ValidationError({"server_name": "Server Name is required"})
            if not attrs.get("rental_name"):
                raise serializers.ValidationError({"rental_name": "Rental Name is required"})
            attrs["rdp_access"] = False
            attrs["block_main_drive"] = True
            attrs["block_control_panel"] = True

        target_server_id = attrs.get("target_server_id")
        if target_server_id:
            from apps.servers.models import Server
            try:
                server = Server.objects.get(id=target_server_id)
            except Server.DoesNotExist:
                raise serializers.ValidationError({"target_server_id": "Selected server does not exist."})

            conflicting_users = server.cloud_users.exclude(status=CloudUser.Status.DELETED)
            if getattr(self, "instance", None) and self.instance.pk:
                conflicting_users = conflicting_users.exclude(id=self.instance.pk)

            if sub_type == CloudUser.SubscriptionType.VM:
                vm_user = conflicting_users.filter(subscription_type=CloudUser.SubscriptionType.VM).first()
                if vm_user:
                    raise serializers.ValidationError({
                        "target_server_id": f"Server '{server.name}' is already reserved exclusively for VM user '{vm_user.username}'."
                    })
                if conflicting_users.exists():
                    raise serializers.ValidationError({
                        "target_server_id": f"Server '{server.name}' already has {conflicting_users.count()} Cloud/Rental user(s). A VM user requires a dedicated server."
                    })
            elif sub_type == CloudUser.SubscriptionType.RENTAL:
                vm_user = conflicting_users.filter(subscription_type=CloudUser.SubscriptionType.VM).first()
                if vm_user:
                    raise serializers.ValidationError({
                        "target_server_id": f"Server '{server.name}' is reserved exclusively for VM user '{vm_user.username}'. Cloud/Rental users cannot be created on this server."
                    })

        drive = (attrs.get("assigned_drive") or "C:").strip().upper()
        if not drive.endswith(":"):
            drive = drive.rstrip(":\\/") + ":"
        attrs["assigned_drive"] = drive
        return attrs

    @transaction.atomic
    def update(self, instance: CloudUser, validated: dict[str, Any]) -> CloudUser:
        sub_type = validated["subscription_type"]
        windows_password = validated.pop("windows_password", None)

        instance.subscription_type = sub_type
        instance.target_server_id = validated["target_server_id"]
        from apps.servers.models import Server
        server = Server.objects.filter(pk=validated["target_server_id"]).first()
        instance.host_ip = (getattr(server, "user_connection_ip", None) or getattr(server, "user_connection_host", "") or getattr(server, "ip_address", "") or getattr(server, "hostname", "")) if server else ""
        instance.bm_machine = getattr(server, "bm_machine", "") if server else ""
        instance.start_date = validated["start_date"]
        instance.end_date = validated["end_date"]
        instance.subscription_amount = validated.get("subscription_amount", Decimal("0.00"))
        instance.assigned_drive = validated.get("assigned_drive", "C:")

        provided_win_user = validated.get("vm_username", "").strip()
        instance.windows_username = provided_win_user or instance.username
        if CloudUser.objects.filter(
            target_server_id=instance.target_server_id,
            windows_username__iexact=instance.windows_username,
        ).exclude(pk=instance.pk).exists():
            raise serializers.ValidationError({"vm_username": "This Windows username is already assigned on the selected server."})

        if sub_type == CloudUser.SubscriptionType.VM:
            server = getattr(instance, "target_server", None)
            specs = resolve_vm_server_specs(server)
            instance.vm_name = validated.get("vm_name", "")
            instance.description = validated.get("description", "")
            # VM User gets the full server properties (CPU, RAM, Storage, Max Connections)
            instance.cpu_cores = specs["cpu_cores"] or validated.get("cpu_cores") or 2
            instance.ram_limit_gb = specs["ram_limit_gb"] or validated.get("ram_limit_gb") or 4
            instance.storage_quota_gb = (
                specs["storage_quota_gb"]
                if specs["storage_quota_gb"] is not None
                else (validated.get("storage_quota_gb") or 0)
            )
            instance.user_must_change_password = validated.get("user_must_change_password", False)
            instance.user_cannot_change_password = validated.get("user_cannot_change_password", False)
            instance.password_never_expires = validated.get("password_never_expires", True)
            instance.is_disabled = validated.get("is_disabled", False)
            instance.block_main_drive = bool(validated.get("block_main_drive", False))
            instance.block_control_panel = bool(validated.get("block_control_panel", False))
            instance.rdp_access = bool(validated.get("rdp_access", True))
            instance.server_name = ""
            instance.rental_name = ""
            instance.max_connections = validated.get("max_connections") or specs["max_connections"]
        else:
            instance.server_name = validated.get("server_name", "")
            instance.rental_name = validated.get("rental_name", "")
            instance.max_connections = validated.get("max_connections", 1)
            instance.vm_name = ""
            instance.description = ""
            instance.cpu_cores = None
            instance.ram_limit_gb = None
            instance.storage_quota_gb = None
            instance.user_must_change_password = validated.get("user_must_change_password", False)
            instance.user_cannot_change_password = validated.get("user_cannot_change_password", False)
            instance.password_never_expires = validated.get("password_never_expires", True)
            instance.is_disabled = validated.get("is_disabled", False)
            instance.block_main_drive = True
            instance.block_control_panel = True
            instance.rdp_access = False

        # Portal login password (instance.password_hash) is never touched from
        # this endpoint — it was set once at Step 1 (CreateCloudUserSerializer)
        # and stays that way regardless of what happens to the Windows account.
        has_target_server = bool(instance.target_server_id)
        instance._skip_update_signal = True
        instance.status = CloudUser.Status.PENDING if has_target_server else CloudUser.Status.ACTIVE
        instance.save()

        start_date_val = validated["start_date"]
        end_date_val = validated["end_date"]
        valid_from_dt = timezone.make_aware(datetime.datetime.combine(start_date_val, datetime.time.min)) if isinstance(start_date_val, datetime.date) and not isinstance(start_date_val, datetime.datetime) else start_date_val
        valid_until_dt = timezone.make_aware(datetime.datetime.combine(end_date_val, datetime.time.max)) if isinstance(end_date_val, datetime.date) and not isinstance(end_date_val, datetime.datetime) else end_date_val

        Subscription.objects.update_or_create(
            user=instance,
            defaults={
                "type": sub_type,
                "plan_name": sub_type,
                "status": Subscription.Status.SUSPENDED if has_target_server else Subscription.Status.ACTIVE,
                "valid_from": valid_from_dt,
                "valid_until": valid_until_dt,
                "amount_inr": instance.subscription_amount,
                "price": instance.subscription_amount,
                "cpu_cores": instance.cpu_cores or 2,
                "ram_gb": instance.ram_limit_gb or 4,
                "storage_gb": instance.storage_quota_gb if instance.storage_quota_gb is not None else 0,
                "max_connections": instance.max_connections or 1,
            },
        )

        priv_defaults = {
            "rdp_access": bool(instance.rdp_access) if instance.rdp_access is not None else False,
            "storage_quota_gb": instance.storage_quota_gb or 0,
            "ram_limit_gb": instance.ram_limit_gb or 0,
            "max_connections": instance.max_connections or 1,
        }
        priv, created = Privilege.objects.get_or_create(user=instance, defaults=priv_defaults)
        if not created:
            for k, v in priv_defaults.items():
                setattr(priv, k, v)
            priv.save(update_fields=list(priv_defaults.keys()))

        if sub_type == CloudUser.SubscriptionType.VM:
            request = self.context.get("request")
            actor_id = getattr(getattr(request, "user", None), "id", None)
            instance._pending_create_cmd = self._dispatch_windows_user_creation(
                instance, windows_password, actor_id=actor_id
            )

        return instance

    def _dispatch_windows_user_creation(
        self,
        user: CloudUser,
        windows_password: str | None,
        actor_id: Any = None,
    ):
        from apps.commands.dispatcher import queue_command

        # The portal password cached at Step 1 is no longer relevant once the
        # separate Windows account is configured.
        cache.delete(f"user_raw_pwd_{user.id}")
        if not windows_password:
            raise serializers.ValidationError(
                {"windows_password": "A Windows account password is required to provision this user."}
            )

        agent_payload = {
            "username": user.windows_username or user.username,
            "password": windows_password,
            "full_name": f"{user.first_name} {user.last_name}".strip() or user.username,
            "description": user.description or "Managed by CloudPanel",
            "assigned_drive": user.assigned_drive or "C:",
            "storage_quota_gb": 0 if user.subscription_type == CloudUser.SubscriptionType.VM else (user.storage_quota_gb or 0),
            "user_must_change_password": bool(user.user_must_change_password),
            "user_cannot_change_password": bool(user.user_cannot_change_password),
            "password_never_expires": bool(user.password_never_expires),
            "is_disabled": bool(user.is_disabled),
            "rdp_access": bool(user.rdp_access),
            "grant_rdp": bool(user.rdp_access),
            "block_main_drive": bool(user.block_main_drive),
            "block_control_panel": bool(user.block_control_panel),
            "_on_success": {
                "action": "activate_provisioned_user",
                "user_id": str(user.id),
                "is_disabled": bool(user.is_disabled),
                "audit_action": "USER_CONFIGURED",
                "target": f"{user.first_name} {user.last_name}".strip() or user.username,
                "audit_details": f"Configured & activated {user.subscription_type} user @{user.username}",
                "actor_id": str(actor_id) if actor_id else None,
            },
        }

        cmd = queue_command(
            user=user,
            command_type="CREATE_WINDOWS_USER",
            payload=agent_payload,
            priority="HIGH",
            target_server_id=str(user.target_server_id) if user.target_server_id else None,
        )
        log.info("Queued CREATE_WINDOWS_USER for %s", user.username)
        return cmd

# ─── UPDATE SERIALIZER (Profile Patch) ──────────────────────────────────────
class UpdateCloudUserSerializer(serializers.ModelSerializer):
    phone = serializers.CharField(max_length=32, required=False, allow_blank=True, write_only=True)

    class Meta:
        model = CloudUser
        fields = (
            "first_name", "last_name", "email",
            "phone", "phone_country_code", "phone_number",
            "description", "notes",
            "target_server",
            "user_must_change_password", "user_cannot_change_password",
            "password_never_expires", "is_disabled",
            "block_main_drive", "block_control_panel", "rdp_access",
            "assigned_drive", "cpu_cores", "ram_limit_gb", "storage_quota_gb", "max_connections",
        )

    @transaction.atomic
    def update(self, instance: CloudUser, validated_data: dict[str, Any]) -> CloudUser:
        user = super().update(instance, validated_data)
        privilege_fields = {"rdp_access", "storage_quota_gb", "ram_limit_gb", "max_connections"}
        if privilege_fields.intersection(validated_data):
            Privilege.objects.update_or_create(
                user=user,
                defaults={
                    "rdp_access": bool(user.rdp_access),
                    "storage_quota_gb": user.storage_quota_gb or 0,
                    "ram_limit_gb": user.ram_limit_gb or 0,
                    "max_connections": user.max_connections or 1,
                },
            )
        return user

    def validate(self, attrs: dict[str, Any]) -> dict[str, Any]:
        combined = (attrs.pop("phone", "") or "").strip()
        if combined and not attrs.get("phone_number"):
            cc, local = _split_phone(combined)
            attrs["phone_country_code"] = cc
            attrs["phone_number"] = local

        if "phone_country_code" in attrs:
            attrs["phone_country_code"] = (attrs["phone_country_code"] or "+91").strip()
        if "phone_number" in attrs:
            value = (attrs["phone_number"] or "").strip()
            if value:
                country = attrs.get("phone_country_code", getattr(self.instance, "phone_country_code", "+91"))
                local = local_mobile_digits(value, country)
                if len(local) != 10:
                    raise serializers.ValidationError({"phone_number": "Enter a valid 10-digit mobile number."})
                attrs["phone_number"] = local

        instance: CloudUser | None = self.instance
        if instance and instance.status == CloudUser.Status.PENDING:
            forbidden = {
                "assigned_drive", "cpu_cores", "ram_limit_gb", "storage_quota_gb",
                "max_connections", "block_main_drive", "block_control_panel",
                "rdp_access", "user_must_change_password",
                "user_cannot_change_password", "password_never_expires",
                "is_disabled", "target_server",
            }
            leaked = forbidden & set(attrs.keys())
            for k in leaked:
                attrs.pop(k, None)

        if instance and instance.subscription_type == CloudUser.SubscriptionType.RENTAL:
            attrs["rdp_access"] = False
            attrs["block_main_drive"] = True
            attrs["block_control_panel"] = True

        new_server = attrs.get("target_server")
        if new_server and instance and new_server != instance.target_server:
            conflicting_users = new_server.cloud_users.exclude(status=CloudUser.Status.DELETED).exclude(id=instance.pk)
            sub_type = instance.subscription_type
            if sub_type == CloudUser.SubscriptionType.VM:
                vm_user = conflicting_users.filter(subscription_type=CloudUser.SubscriptionType.VM).first()
                if vm_user:
                    raise serializers.ValidationError({
                        "target_server": f"Server '{new_server.name}' is already reserved exclusively for VM user '{vm_user.username}'."
                    })
                if conflicting_users.exists():
                    raise serializers.ValidationError({
                        "target_server": f"Server '{new_server.name}' already has Cloud/Rental users. A VM user requires a dedicated server."
                    })
            elif sub_type == CloudUser.SubscriptionType.RENTAL:
                vm_user = conflicting_users.filter(subscription_type=CloudUser.SubscriptionType.VM).first()
                if vm_user:
                    raise serializers.ValidationError({
                        "target_server": f"Server '{new_server.name}' is reserved exclusively for VM user '{vm_user.username}'."
                    })

        return attrs

# ─── Helper: Split Phone ───────────────────────────────────────────────────
_KNOWN_DIAL_CODES = sorted(
    ["+1876", "+1809", "+1868", "+1246", "+1345", "+1441", "+971", "+974", "+973", "+966", "+880", "+886", "+852", "+853", "+91", "+92", "+93", "+94", "+95", "+98", "+81", "+82", "+84", "+86", "+61", "+62", "+63", "+64", "+65", "+66", "+27", "+30", "+31", "+32", "+33", "+34", "+36", "+39", "+40", "+41", "+43", "+44", "+45", "+46", "+47", "+48", "+49", "+7", "+20", "+1"],
    key=len, reverse=True,
)

def _split_phone(raw: str) -> tuple[str, str]:
    import re
    if not raw:
        return ("+91", "")
    cleaned = re.sub(r"[\s\-()]", "", raw)
    if not cleaned.startswith("+"):
        return ("+91", cleaned)
    for code in _KNOWN_DIAL_CODES:
        if cleaned.startswith(code):
            return (code, cleaned[len(code):])
    m = re.match(r"^(\+\d{1,3})(.*)$", cleaned)
    if m:
        return (m.group(1), m.group(2))
    return ("+91", cleaned)


def _clean_phone(raw: str) -> str:
    import re
    return re.sub(r"\D", "", raw or "")
