from django.utils import timezone
from rest_framework import serializers

from .models import Server


class ServerSerializer(serializers.ModelSerializer):
    active_users = serializers.SerializerMethodField()
    active_vms = serializers.SerializerMethodField()
    active_rentals = serializers.SerializerMethodField()
    tags = serializers.SerializerMethodField()
    server_time = serializers.SerializerMethodField()
    is_vm_reserved = serializers.SerializerMethodField()
    reserved_by_vm_user = serializers.SerializerMethodField()
    can_assign_vm = serializers.SerializerMethodField()
    can_assign_rental = serializers.SerializerMethodField()

    class Meta:
        model = Server
        exclude = [
            "api_key",
        ]

    def _is_super_admin(self):
        request = self.context.get("request")
        actor = getattr(request, "user", None)
        return bool(actor and (getattr(actor, "is_super_admin", False) or getattr(actor, "is_superuser", False) or getattr(actor, "role", "") == "SUPER_ADMIN"))

    def to_representation(self, instance):
        data = super().to_representation(instance)
        if not self._is_super_admin():
            for field in ("bm_machine", "user_connection_host", "user_connection_ip", "agent_host", "hostname", "ip_address"):
                data.pop(field, None)
        return data

    def validate(self, attrs):
        if not self._is_super_admin():
            protected = {"bm_machine", "user_connection_host", "user_connection_ip", "agent_host", "hostname", "ip_address"}
            supplied = protected.intersection(self.initial_data.keys())
            if supplied:
                raise serializers.ValidationError({field: "Only the Super Admin can manage internal server connection details." for field in supplied})
        return attrs

    def get_active_users(self, obj):
        return obj.cloud_users.filter(
            status="ACTIVE"
        ).count()

    def get_active_vms(self, obj):
        return obj.cloud_users.filter(
            status="ACTIVE",
            subscription_type="VM",
        ).count()

    def get_active_rentals(self, obj):
        return obj.cloud_users.filter(
            status="ACTIVE",
            subscription_type="RENTAL",
        ).count()

    def get_tags(self, obj):
        return []

    def get_server_time(self, obj):
        return timezone.now().isoformat()

    def get_is_vm_reserved(self, obj):
        return obj.cloud_users.filter(
            subscription_type="VM"
        ).exclude(status="DELETED").exists()

    def get_reserved_by_vm_user(self, obj):
        vm_user = obj.cloud_users.filter(
            subscription_type="VM"
        ).exclude(status="DELETED").first()
        if vm_user:
            return {
                "id": str(vm_user.id),
                "username": vm_user.username,
                "full_name": vm_user.full_name or vm_user.username,
                "status": vm_user.status,
            }
        return None

    def get_can_assign_vm(self, obj):
        return not obj.cloud_users.exclude(status="DELETED").exists()

    def get_can_assign_rental(self, obj):
        return not obj.cloud_users.filter(
            subscription_type="VM"
        ).exclude(status="DELETED").exists()


class RegisterServerSerializer(serializers.ModelSerializer):
    def _is_super_admin(self):
        actor = getattr(self.context.get("request"), "user", None)
        return bool(actor and (getattr(actor, "is_super_admin", False) or getattr(actor, "is_superuser", False) or getattr(actor, "role", "") == "SUPER_ADMIN"))

    class Meta:
        model = Server
        fields = [
            "name",
            "group",
            "notes",
            "bm_machine",
            "user_connection_host",
            "user_connection_ip",
        ]

    def validate(self, attrs):
        if not self._is_super_admin() and any(attrs.get(field) for field in ("bm_machine", "user_connection_host", "user_connection_ip")):
            raise serializers.ValidationError("Only the Super Admin can set internal server connection details.")
        return attrs
