# apps/rbac/serializers.py

from typing import Any
from django.contrib.auth import get_user_model
from django.core.exceptions import ObjectDoesNotExist
from django.db import transaction
from rest_framework import serializers
from utils.phone import is_valid_mobile

from .constants import (
    ALL_PRIVILEGES,
    PRIVILEGE_GROUPS,
    PARTNER_PRIVILEGE_GROUPS,
    ALL_PARTNER_PRIVILEGES,
    RESELLER_PRIVILEGE_GROUPS,
    ALL_RESELLER_PRIVILEGES,
)
from .models import Partner, Reseller, AccountPrivilege, DelegatablePrivilege, PrivilegeGroup

User = get_user_model()


# ═══════════════════════════════════════════════════════════════════
# Helpers
# ═══════════════════════════════════════════════════════════════════
def _system_employee_codes() -> set[str]:
    return {c for c in ALL_PRIVILEGES if c}


def _partner_codes() -> set[str]:
    return {c for c in ALL_PARTNER_PRIVILEGES if c}


def _reseller_codes() -> set[str]:
    return {c for c in ALL_RESELLER_PRIVILEGES if c}


def _valid_codes_for(role: str, employer_type: str = "SYSTEM") -> set[str]:
    """Return the *type-scoped* privilege codes for a role."""
    if role == User.Role.PARTNER:
        return _partner_codes()
    if role == User.Role.RESELLER:
        return _reseller_codes()
    if role == User.Role.EMPLOYEE:
        if employer_type == "PARTNER":
            return _partner_codes()
        if employer_type == "RESELLER":
            return _reseller_codes()
        return _system_employee_codes()
    return _system_employee_codes()


def _get_min_password_length() -> int:
    try:
        from apps.settings.models import SystemSettings
        cfg = (
            SystemSettings.objects
            .filter(pk=1)
            .values_list("password_min_length", flat=True)
            .first()
        )
        if cfg and isinstance(cfg, int) and cfg > 0:
            return cfg
    except Exception:
        pass
    return 8


def _validate_min_password_length(value: str) -> str:
    if not value:
        return value
    min_len = _get_min_password_length()
    if len(value) < min_len:
        raise serializers.ValidationError(
            f"Password must be at least {min_len} characters."
        )
    return value


def _split_full_name(full_name: str) -> tuple[str, str]:
    parts = (full_name or "").strip().split(" ", 1)
    return (parts[0] if parts else ""), (parts[1] if len(parts) > 1 else "")


def _unique_username(base: str, fallback: str) -> str:
    base = (base or fallback).strip().lower() or fallback
    candidate = base
    counter = 1
    while User.objects.filter(username__iexact=candidate).exists():
        candidate = f"{base}{counter}"
        counter += 1
    return candidate


def _apply_creator(user: User, creator) -> None:
    """Persist `created_by` FK regardless of signals or update_fields quirks."""
    creator_id = creator.id if creator and creator.is_authenticated else None
    if creator_id and hasattr(user, "created_by_id"):
        user.created_by_id = creator_id
        user.save(update_fields=["created_by"])
        # Belt & suspenders: hard update if still NULL
        User.objects.filter(pk=user.pk, created_by__isnull=True).update(
            created_by_id=creator_id
        )


# ═══════════════════════════════════════════════════════════════════
# Master Account (Phase 1 + Phase 2)
# ═══════════════════════════════════════════════════════════════════
class MasterAccountSerializer(serializers.ModelSerializer):
    """Phase-1 account creation. Role assigned later via AssignRoleSerializer."""

    password = serializers.CharField(write_only=True, required=True, min_length=8)
    confirm_password = serializers.CharField(write_only=True, required=True)
    phone = serializers.CharField(max_length=32, required=True, allow_blank=False)
    role_assigned = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = (
            "id", "first_name", "last_name",
            "username", "email", "phone",
            "company_name", "country", "state", "district", "locality", "gst_no",
            "password", "confirm_password",
            "role", "role_assigned", "is_active", "date_joined",
        )
        read_only_fields = ("role", "is_active", "date_joined")

    def get_role_assigned(self, obj: User) -> bool:
        return obj.role != User.Role.PENDING

    def validate(self, attrs):
        if attrs.get("password") != attrs.get("confirm_password"):
            raise serializers.ValidationError({"confirm_password": "Passwords do not match"})
        return attrs

    def validate_phone(self, value):
        if not is_valid_mobile(value):
            raise serializers.ValidationError("Enter a valid 10-digit mobile number.")
        return value.strip()

    def validate_username(self, v):
        v = v.strip()
        if not v:
            raise serializers.ValidationError("Username is required")
        if User.objects.filter(username__iexact=v).exists():
            raise serializers.ValidationError("Username already taken")
        return v

    def validate_email(self, v):
        v = v.strip()
        if User.objects.filter(email__iexact=v).exists():
            raise serializers.ValidationError("Email already registered")
        return v

    def validate_password(self, value: str) -> str:
        return _validate_min_password_length(value)

    @transaction.atomic
    def create(self, validated):
        validated.pop("confirm_password", None)
        password = validated.pop("password")
        creator = self.context["request"].user

        user = User.objects.create_user(
            username=validated.pop("username"),
            email=validated.pop("email"),
            password=password,
            first_name=validated.pop("first_name", ""),
            last_name=validated.pop("last_name", ""),
        )
        # Profile fields
        for k, v in validated.items():
            if hasattr(user, k):
                setattr(user, k, v)

        user.role = User.Role.PENDING
        user.is_active = False  # activate after role assigned
        user.save()

        _apply_creator(user, creator)
        return user


class AssignRoleSerializer(serializers.Serializer):
    """Phase-2 role assignment (validation only; persistence in the view)."""

    role = serializers.ChoiceField(choices=[
        User.Role.EMPLOYEE, User.Role.PARTNER, User.Role.RESELLER,
    ])
    privileges = serializers.ListField(
        child=serializers.CharField(), required=False, default=list
    )
    delegatable_privileges = serializers.ListField(
        child=serializers.CharField(), required=False, default=list
    )
    privilege_group_id = serializers.UUIDField(required=False, allow_null=True)
    badge = serializers.ChoiceField(
        choices=Partner.Badge.choices, required=False, default=Partner.Badge.BASE
    )
    partner_id = serializers.UUIDField(required=False, allow_null=True)
    reseller_id = serializers.UUIDField(required=False, allow_null=True)

    def validate(self, attrs):
        role = attrs["role"]
        request = self.context.get("request")
        actor = getattr(request, "user", None) if request else None

        if role == User.Role.RESELLER:
            # Partner creating reseller auto-uses their own partner_id in the view if omitted
            is_partner_actor = actor and (
                getattr(actor, "role", "") == User.Role.PARTNER
                or (getattr(actor, "role", "") == User.Role.EMPLOYEE and getattr(actor, "employer_type", "") == "PARTNER")
            )
            if not is_partner_actor and not attrs.get("partner_id"):
                raise serializers.ValidationError(
                    {"partner_id": "Required for Reseller role"}
                )
            valid = _reseller_codes()
            for field in ("privileges", "delegatable_privileges"):
                invalid = [p for p in attrs.get(field, []) if valid and p not in valid]
                if invalid:
                    raise serializers.ValidationError(
                        {field: f"Invalid privilege codes for RESELLER: {invalid}"}
                    )

        elif role == User.Role.PARTNER:
            valid = _partner_codes()
            for field in ("privileges", "delegatable_privileges"):
                invalid = [p for p in attrs.get(field, []) if valid and p not in valid]
                if invalid:
                    raise serializers.ValidationError(
                        {field: f"Invalid privilege codes for PARTNER: {invalid}"}
                    )

        elif role == User.Role.EMPLOYEE:
            # Determine employer_type from actor or explicit parent_id
            emp_type = "SYSTEM"
            if attrs.get("reseller_id") or (
                actor and (
                    getattr(actor, "role", "") == User.Role.RESELLER
                    or getattr(actor, "employer_type", "") == "RESELLER"
                )
            ):
                emp_type = "RESELLER"
            elif attrs.get("partner_id") or (
                actor and (
                    getattr(actor, "role", "") == User.Role.PARTNER
                    or getattr(actor, "employer_type", "") == "PARTNER"
                )
            ):
                emp_type = "PARTNER"

            valid = _valid_codes_for(User.Role.EMPLOYEE, emp_type)
            invalid = [p for p in attrs.get("privileges", []) if valid and p not in valid]
            if invalid:
                raise serializers.ValidationError(
                    {"privileges": f"Invalid privilege codes for {emp_type} EMPLOYEE: {invalid}"}
                )

        return attrs


# ═══════════════════════════════════════════════════════════════════
# Employee (Hierarchical: System / Partner / Reseller)
# ═══════════════════════════════════════════════════════════════════
class EmployeeSerializer(serializers.ModelSerializer):
    privileges = serializers.SerializerMethodField()
    employer_type = serializers.SerializerMethodField()
    parent_partner_name = serializers.SerializerMethodField()
    parent_reseller_name = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = (
            "id", "username", "first_name", "last_name", "email", "phone",
            "company_name", "role", "employer_type",
            "parent_partner", "parent_partner_name",
            "parent_reseller", "parent_reseller_name",
            "is_active", "privileges", "date_joined", "last_login",
        )
        read_only_fields = ("role", "employer_type", "date_joined", "last_login")

    def get_privileges(self, obj: User) -> list[str]:
        try:
            return list(obj.privileges.values_list("privilege", flat=True))
        except Exception:
            return []

    def get_employer_type(self, obj: User) -> str:
        return getattr(obj, "employer_type", "SYSTEM")

    def get_parent_partner_name(self, obj: User) -> str:
        try:
            return obj.parent_partner.name if obj.parent_partner else ""
        except ObjectDoesNotExist:
            return ""

    def get_parent_reseller_name(self, obj: User) -> str:
        try:
            return obj.parent_reseller.name if obj.parent_reseller else ""
        except ObjectDoesNotExist:
            return ""


class CreateEmployeeSerializer(serializers.Serializer):
    username = serializers.CharField(max_length=64)
    first_name = serializers.CharField(max_length=150, required=False, allow_blank=True, default="")
    last_name = serializers.CharField(max_length=150, required=False, allow_blank=True, default="")
    email = serializers.EmailField()
    phone = serializers.CharField(max_length=32, required=False, allow_blank=True, default="")
    password = serializers.CharField(write_only=True, required=True)
    parent_partner_id = serializers.UUIDField(required=False, allow_null=True)
    parent_reseller_id = serializers.UUIDField(required=False, allow_null=True)
    privileges = serializers.ListField(
        child=serializers.CharField(), required=False, default=list
    )

    def validate_username(self, v):
        v = v.strip()
        if not v:
            raise serializers.ValidationError("Username is required")
        if User.objects.filter(username__iexact=v).exists():
            raise serializers.ValidationError("Username already taken")
        return v

    def validate_email(self, v):
        v = v.strip()
        if User.objects.filter(email__iexact=v).exists():
            raise serializers.ValidationError("Email already registered")
        return v

    def validate_phone(self, value):
        if value and not is_valid_mobile(value):
            raise serializers.ValidationError("Enter a valid 10-digit mobile number.")
        return value.strip()

    def validate_password(self, value: str) -> str:
        if not value:
            raise serializers.ValidationError("Password is required")
        return _validate_min_password_length(value)

    def validate(self, attrs):
        creator = self.context["request"].user
        emp_type = "SYSTEM"
        partner_obj = None
        reseller_obj = None

        if getattr(creator, "role", "") == User.Role.PARTNER:
            partner_obj = creator.partner_profile
            emp_type = "PARTNER"
        elif getattr(creator, "role", "") == User.Role.EMPLOYEE and getattr(creator, "employer_type", "") == "PARTNER":
            partner_obj = creator.parent_partner
            emp_type = "PARTNER"
        elif getattr(creator, "role", "") == User.Role.RESELLER:
            reseller_obj = creator.reseller_profile
            emp_type = "RESELLER"
        elif getattr(creator, "role", "") == User.Role.EMPLOYEE and getattr(creator, "employer_type", "") == "RESELLER":
            reseller_obj = creator.parent_reseller
            emp_type = "RESELLER"
        else:
            # Super Admin or System Employee
            if attrs.get("parent_reseller_id"):
                try:
                    reseller_obj = Reseller.objects.get(id=attrs["parent_reseller_id"])
                    emp_type = "RESELLER"
                except Reseller.DoesNotExist:
                    raise serializers.ValidationError({"parent_reseller_id": "Reseller not found"})
            elif attrs.get("parent_partner_id"):
                try:
                    partner_obj = Partner.objects.get(id=attrs["parent_partner_id"])
                    emp_type = "PARTNER"
                except Partner.DoesNotExist:
                    raise serializers.ValidationError({"parent_partner_id": "Partner not found"})

        attrs["_partner_obj"] = partner_obj
        attrs["_reseller_obj"] = reseller_obj
        attrs["_emp_type"] = emp_type

        privs = attrs.get("privileges", [])
        valid = _valid_codes_for(User.Role.EMPLOYEE, emp_type)
        invalid = [p for p in privs if valid and p not in valid]
        if invalid:
            raise serializers.ValidationError({"privileges": f"Invalid privileges for {emp_type} employee: {invalid}"})

        # Enforce delegatable privilege pool for Partner / Reseller creators
        is_super_or_sys = getattr(creator, "is_super_admin", False) or (
            getattr(creator, "role", "") == User.Role.EMPLOYEE and getattr(creator, "employer_type", "") == "SYSTEM"
        )
        if not is_super_or_sys:
            owner_account = (
                partner_obj.account if emp_type == "PARTNER" and partner_obj
                else (reseller_obj.account if emp_type == "RESELLER" and reseller_obj else None)
            )
            allowed_pool = set(owner_account.delegatable_privilege_codes()) if owner_account else set()
            disallowed = [p for p in privs if p not in allowed_pool]
            if disallowed:
                raise serializers.ValidationError({
                    "privileges": f"You are not permitted to assign these privileges to employees: {disallowed}"
                })

        return attrs

    @transaction.atomic
    def create(self, validated: dict[str, Any]) -> User:
        creator = self.context["request"].user
        partner_obj = validated.pop("_partner_obj", None)
        reseller_obj = validated.pop("_reseller_obj", None)
        validated.pop("_emp_type", None)

        user = User.objects.create_user(
            username=validated["username"],
            email=validated["email"],
            password=validated["password"],
            first_name=validated.get("first_name") or "",
            last_name=validated.get("last_name") or "",
        )
        user.phone = validated.get("phone", "")
        user.role = User.Role.EMPLOYEE
        user.parent_partner = partner_obj
        user.parent_reseller = reseller_obj
        user.is_active = True
        user.save()

        _apply_creator(user, creator)

        for code in validated.get("privileges", []):
            AccountPrivilege.objects.create(
                account=user, privilege=code, granted_by=creator
            )

        user.refresh_from_db()
        return user


class UpdatePrivilegesSerializer(serializers.Serializer):
    """Used by employee, partner, and reseller privilege updates."""
    privileges = serializers.ListField(child=serializers.CharField(), required=False, default=list)
    delegatable_privileges = serializers.ListField(
        child=serializers.CharField(), required=False, default=None, allow_null=True
    )

    def _validate_codes(self, codes: list[str], field: str) -> list[str]:
        valid = _system_employee_codes() | _partner_codes() | _reseller_codes()
        invalid = [p for p in codes if valid and p not in valid]
        if invalid:
            raise serializers.ValidationError(f"Invalid {field}: {invalid}")
        return codes

    def validate_privileges(self, v: list[str]) -> list[str]:
        return self._validate_codes(v, "privileges")

    def validate_delegatable_privileges(self, v: list[str] | None) -> list[str] | None:
        if v is None:
            return None
        return self._validate_codes(v, "delegatable_privileges")


# ═══════════════════════════════════════════════════════════════════
# Partner (legacy — kept for edit/detail flows)
# ═══════════════════════════════════════════════════════════════════
class PartnerSerializer(serializers.ModelSerializer):
    account_username = serializers.SerializerMethodField()
    resellers_count = serializers.SerializerMethodField()
    users_count = serializers.SerializerMethodField()
    privileges = serializers.SerializerMethodField()
    delegatable_privileges = serializers.SerializerMethodField()

    class Meta:
        model = Partner
        fields = (
            "id", "name", "company_name", "email", "phone",
            "country", "state", "district", "locality", "gst_no",
            "account", "account_username", "status",
            "badge", "notes", "resellers_count", "users_count",
            "privileges", "delegatable_privileges", "created_at", "updated_at",
        )
        read_only_fields = ("account", "created_at", "updated_at")

    def get_account_username(self, obj):
        try:
            return obj.account.username if getattr(obj, "account", None) else ""
        except ObjectDoesNotExist:
            return ""

    def validate_phone(self, value):
        if value and not is_valid_mobile(value):
            raise serializers.ValidationError("Enter a valid 10-digit mobile number.")
        return value.strip()

    def get_resellers_count(self, obj):
        val = getattr(obj, "resellers_count", None)
        if isinstance(val, int):
            return val
        try:
            return obj.resellers.count()
        except Exception:
            return 0

    def get_users_count(self, obj):
        val = getattr(obj, "users_count", None)
        if isinstance(val, int):
            return val
        try:
            return obj.cloud_users.count()
        except Exception:
            return 0

    def get_privileges(self, obj):
        try:
            if getattr(obj, "account", None):
                return list(obj.account.privileges.values_list("privilege", flat=True))
        except ObjectDoesNotExist:
            pass
        return []

    def get_delegatable_privileges(self, obj):
        try:
            if getattr(obj, "account", None):
                return list(obj.account.delegatable_privileges.values_list("privilege", flat=True))
        except ObjectDoesNotExist:
            pass
        return []

    def get_privileges(self, obj):
        try:
            if getattr(obj, "account", None):
                return list(obj.account.privileges.values_list("privilege", flat=True))
        except ObjectDoesNotExist:
            pass
        return []

    def get_delegatable_privileges(self, obj):
        try:
            if getattr(obj, "account", None):
                return list(obj.account.delegatable_privileges.values_list("privilege", flat=True))
        except ObjectDoesNotExist:
            pass
        return []

    def update(self, instance: Partner, validated_data: dict) -> Partner:
        new_status = validated_data.get("status", instance.status)

        for attr, value in validated_data.items():
            setattr(instance, attr, value)

        account = getattr(instance, "account", None)
        first_name, last_name = _split_full_name(instance.name)

        if not account:
            raw = self.initial_data.get("account_username") or (
                instance.email.split("@")[0] if instance.email else ""
            )
            clean = _unique_username(raw, "partner")
            pwd = self.initial_data.get("account_password") or None

            account = User.objects.create_user(
                username=clean, email=instance.email, password=pwd,
                first_name=first_name, last_name=last_name,
            )
            if not pwd:
                account.set_unusable_password()
            account.role = User.Role.PARTNER
            account.is_active = (new_status == "ACTIVE")
            account.save()
            instance.account = account
        else:
            fields = []
            if instance.email and account.email != instance.email:
                account.email = instance.email; fields.append("email")
            if account.first_name != first_name:
                account.first_name = first_name; fields.append("first_name")
            if account.last_name != last_name:
                account.last_name = last_name; fields.append("last_name")
            if new_status == "ACTIVE" and not account.is_active:
                account.is_active = True; fields.append("is_active")
            elif new_status == "SUSPENDED" and account.is_active:
                account.is_active = False; fields.append("is_active")
            if fields:
                account.save(update_fields=fields)

            new_pwd = self.initial_data.get("account_password", "")
            if new_pwd:
                _validate_min_password_length(new_pwd)
                account.set_password(new_pwd)
                account.save(update_fields=["password"])

        instance.save()
        return instance


class CreatePartnerSerializer(serializers.Serializer):
    """Legacy direct-create endpoint. Prefer MasterAccountSerializer + AssignRoleSerializer."""
    name = serializers.CharField(max_length=128)
    company_name = serializers.CharField(max_length=128, required=False, allow_blank=True, default="")
    email = serializers.EmailField()
    phone = serializers.CharField(max_length=32, required=False, allow_blank=True, default="")
    country = serializers.CharField(max_length=100, required=False, allow_blank=True, default="")
    state = serializers.CharField(max_length=100, required=False, allow_blank=True, default="")
    district = serializers.CharField(max_length=100, required=False, allow_blank=True, default="")
    locality = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")
    gst_no = serializers.CharField(max_length=50, required=False, allow_blank=True, default="")
    badge = serializers.ChoiceField(choices=Partner.Badge.choices, default=Partner.Badge.BASE)
    account_username = serializers.CharField(max_length=64)
    account_password = serializers.CharField(write_only=True, required=True)
    notes = serializers.CharField(required=False, allow_blank=True, default="")

    def validate_account_username(self, v):
        v = v.strip()
        if not v:
            raise serializers.ValidationError("Account username is required")
        if User.objects.filter(username__iexact=v).exists():
            raise serializers.ValidationError("Username already taken")
        return v

    def validate_email(self, v):
        v = v.strip()
        if User.objects.filter(email__iexact=v).exists():
            raise serializers.ValidationError("Email already registered")
        return v

    def validate_phone(self, value):
        if value and not is_valid_mobile(value):
            raise serializers.ValidationError("Enter a valid 10-digit mobile number.")
        return value.strip()

    def validate_account_password(self, value: str) -> str:
        if not value:
            raise serializers.ValidationError("Password is required")
        return _validate_min_password_length(value)

    @transaction.atomic
    def create(self, validated: dict[str, Any]) -> Partner:
        creator = self.context["request"].user
        first, last = _split_full_name(validated.get("name", ""))

        account = User.objects.create_user(
            username=validated["account_username"],
            email=validated["email"],
            password=validated["account_password"],
            first_name=first, last_name=last,
        )
        account.role = User.Role.PARTNER
        account.is_active = True
        account.save()

        _apply_creator(account, creator)

        return Partner.objects.create(
            name=validated["name"],
            company_name=validated.get("company_name", ""),
            email=validated["email"],
            phone=validated.get("phone", ""),
            country=validated.get("country", ""),
            state=validated.get("state", ""),
            district=validated.get("district", ""),
            locality=validated.get("locality", ""),
            gst_no=validated.get("gst_no", ""),
            badge=validated.get("badge", Partner.Badge.BASE),
            account=account,
            status="ACTIVE",
            notes=validated.get("notes", ""),
        )


# ═══════════════════════════════════════════════════════════════════
# Reseller (legacy — kept for edit/detail flows)
# ═══════════════════════════════════════════════════════════════════
class ResellerSerializer(serializers.ModelSerializer):
    partner_name = serializers.SerializerMethodField()
    account_username = serializers.SerializerMethodField()
    users_count = serializers.SerializerMethodField()
    privileges = serializers.SerializerMethodField()
    delegatable_privileges = serializers.SerializerMethodField()

    class Meta:
        model = Reseller
        fields = (
            "id", "name", "company_name", "email", "phone",
            "country", "state", "district", "locality", "gst_no",
            "partner", "partner_name",
            "account", "account_username", "status", "notes",
            "users_count", "privileges", "delegatable_privileges",
            "created_at", "updated_at",
        )
        read_only_fields = ("account", "created_at", "updated_at")

    def get_account_username(self, obj):
        try:
            return obj.account.username if getattr(obj, "account", None) else ""
        except ObjectDoesNotExist:
            return ""

    def validate_phone(self, value):
        if value and not is_valid_mobile(value):
            raise serializers.ValidationError("Enter a valid 10-digit mobile number.")
        return value.strip()

    def get_partner_name(self, obj):
        try:
            return obj.partner.name if getattr(obj, "partner", None) else ""
        except ObjectDoesNotExist:
            return ""

    def get_users_count(self, obj):
        val = getattr(obj, "users_count", None)
        if isinstance(val, int):
            return val
        try:
            return obj.cloud_users.count()
        except Exception:
            return 0

    def get_privileges(self, obj):
        try:
            if getattr(obj, "account", None):
                return list(obj.account.privileges.values_list("privilege", flat=True))
        except ObjectDoesNotExist:
            pass
        return []

    def get_delegatable_privileges(self, obj):
        try:
            if getattr(obj, "account", None):
                return list(obj.account.delegatable_privileges.values_list("privilege", flat=True))
        except ObjectDoesNotExist:
            pass
        return []

    def update(self, instance: Reseller, validated_data: dict) -> Reseller:
        new_status = validated_data.get("status", instance.status)

        for attr, value in validated_data.items():
            setattr(instance, attr, value)

        account = getattr(instance, "account", None)
        first, last = _split_full_name(instance.name)

        if not account:
            raw = self.initial_data.get("account_username") or (
                instance.email.split("@")[0] if instance.email else ""
            )
            clean = _unique_username(raw, "reseller")
            pwd = self.initial_data.get("account_password") or None

            account = User.objects.create_user(
                username=clean, email=instance.email, password=pwd,
                first_name=first, last_name=last,
            )
            if not pwd:
                account.set_unusable_password()
            account.role = User.Role.RESELLER
            account.is_active = (new_status == "ACTIVE")
            account.save()
            instance.account = account
        else:
            fields = []
            if instance.email and account.email != instance.email:
                account.email = instance.email; fields.append("email")
            if account.first_name != first:
                account.first_name = first; fields.append("first_name")
            if account.last_name != last:
                account.last_name = last; fields.append("last_name")
            if new_status == "ACTIVE" and not account.is_active:
                account.is_active = True; fields.append("is_active")
            elif new_status == "SUSPENDED" and account.is_active:
                account.is_active = False; fields.append("is_active")
            if fields:
                account.save(update_fields=fields)

            new_pwd = self.initial_data.get("account_password", "")
            if new_pwd:
                _validate_min_password_length(new_pwd)
                account.set_password(new_pwd)
                account.save(update_fields=["password"])

        instance.save()
        return instance


class CreateResellerSerializer(serializers.Serializer):
    """Legacy direct-create endpoint. Prefer MasterAccountSerializer + AssignRoleSerializer."""
    name = serializers.CharField(max_length=128)
    company_name = serializers.CharField(max_length=128, required=False, allow_blank=True, default="")
    email = serializers.EmailField()
    phone = serializers.CharField(max_length=32, required=False, allow_blank=True, default="")
    country = serializers.CharField(max_length=100, required=False, allow_blank=True, default="")
    state = serializers.CharField(max_length=100, required=False, allow_blank=True, default="")
    district = serializers.CharField(max_length=100, required=False, allow_blank=True, default="")
    locality = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")
    gst_no = serializers.CharField(max_length=50, required=False, allow_blank=True, default="")
    account_username = serializers.CharField(max_length=64)
    account_password = serializers.CharField(write_only=True, required=True)
    partner_id = serializers.UUIDField(required=False)
    notes = serializers.CharField(required=False, allow_blank=True, default="")

    def validate_account_username(self, v):
        v = v.strip()
        if not v:
            raise serializers.ValidationError("Account username is required")
        if User.objects.filter(username__iexact=v).exists():
            raise serializers.ValidationError("Username already taken")
        return v

    def validate_email(self, v):
        v = v.strip()
        if User.objects.filter(email__iexact=v).exists():
            raise serializers.ValidationError("Email already registered")
        return v

    def validate_phone(self, value):
        if value and not is_valid_mobile(value):
            raise serializers.ValidationError("Enter a valid 10-digit mobile number.")
        return value.strip()

    def validate_account_password(self, value: str) -> str:
        if not value:
            raise serializers.ValidationError("Password is required")
        return _validate_min_password_length(value)

    def validate(self, attrs):
        creator = self.context["request"].user
        if not getattr(creator, "is_partner", False):
            if not attrs.get("partner_id"):
                raise serializers.ValidationError(
                    {"partner_id": "Required when creator is not a Partner"}
                )
        return attrs

    @transaction.atomic
    def create(self, validated: dict[str, Any]) -> Reseller:
        creator = self.context["request"].user

        if getattr(creator, "is_partner", False):
            try:
                partner = creator.partner_profile
            except ObjectDoesNotExist:
                raise serializers.ValidationError(
                    {"partner_id": "Creator has no linked partner profile"}
                )
        else:
            try:
                partner = Partner.objects.get(id=validated["partner_id"])
            except Partner.DoesNotExist:
                raise serializers.ValidationError({"partner_id": "Partner not found"})

        first, last = _split_full_name(validated.get("name", ""))

        account = User.objects.create_user(
            username=validated["account_username"],
            email=validated["email"],
            password=validated["account_password"],
            first_name=first, last_name=last,
        )
        account.role = User.Role.RESELLER
        account.is_active = True
        account.save()

        _apply_creator(account, creator)

        return Reseller.objects.create(
            name=validated["name"],
            company_name=validated.get("company_name", ""),
            email=validated["email"],
            phone=validated.get("phone", ""),
            country=validated.get("country", ""),
            state=validated.get("state", ""),
            district=validated.get("district", ""),
            locality=validated.get("locality", ""),
            gst_no=validated.get("gst_no", ""),
            partner=partner,
            account=account,
            status="ACTIVE",
            notes=validated.get("notes", ""),
        )


# ═══════════════════════════════════════════════════════════════════
# Privilege Group
# ═══════════════════════════════════════════════════════════════════
class PrivilegeGroupSerializer(serializers.ModelSerializer):
    created_by_username = serializers.SerializerMethodField()

    class Meta:
        model = PrivilegeGroup
        fields = (
            "id", "name", "description", "type", "privileges",
            "created_by", "created_by_username",
            "created_at", "updated_at",
        )
        read_only_fields = ("created_by", "created_at", "updated_at")

    def get_created_by_username(self, obj: PrivilegeGroup) -> str:
        return obj.created_by.username if obj.created_by else ""

    def validate_privileges(self, v: list[str]) -> list[str]:
        if not isinstance(v, list):
            raise serializers.ValidationError("Privileges must be a list of codes.")

        codes = [str(c).strip() for c in v if str(c).strip()]

        type_ = self.initial_data.get("type") or (
            self.instance.type if self.instance else PrivilegeGroup.GroupType.SYSTEM_EMPLOYEE
        )
        if type_ == PrivilegeGroup.GroupType.PARTNER:
            valid = _partner_codes()
        elif type_ == PrivilegeGroup.GroupType.RESELLER:
            valid = _reseller_codes()
        else:
            valid = _system_employee_codes()

        if valid:
            invalid = [c for c in codes if c not in valid]
            if invalid:
                raise serializers.ValidationError(
                    f"Invalid privileges for type {type_}: {invalid}"
                )
        return list(dict.fromkeys(codes))  # de-dupe

    def create(self, validated_data: dict) -> PrivilegeGroup:
        request = self.context.get("request")
        if request and request.user and request.user.is_authenticated:
            validated_data["created_by"] = request.user
        return super().create(validated_data)


class ChangeRoleSerializer(serializers.Serializer):
    """
    Reset a user's role. Wipes existing assignments (Partner/Reseller rows,
    SubAdminPrivileges), sets role back to PENDING so the wizard can be
    reused to assign the new role and its config.
    """
    confirm = serializers.BooleanField(required=True)

    def validate_confirm(self, v):
        if not v:
            raise serializers.ValidationError("Confirmation is required")
        return v
