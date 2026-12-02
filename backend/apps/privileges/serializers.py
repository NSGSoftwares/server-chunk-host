from rest_framework import serializers

from .models import Privilege


class PrivilegeSerializer(serializers.ModelSerializer):
    user_name = serializers.CharField(source="user.full_name", read_only=True)

    class Meta:
        model  = Privilege
        fields = (
            "id", "user", "user_name",
            "rdp_access", "storage_quota_gb", "ram_limit_gb",
            "max_connections", "allowed_groups", "updated_at",
        )
        read_only_fields = ("updated_at",)

    def to_representation(self, instance: Privilege) -> dict[str, object]:
        data = super().to_representation(instance)
        if instance.user.subscription_type == instance.user.SubscriptionType.RENTAL:
            data["rdp_access"] = False
            data["allowed_groups"] = []
            return data
        # CloudUser is the canonical record for account privileges; retain the
        # legacy Privilege value only for older users whose field is still NULL.
        if instance.user.rdp_access is not None:
            data["rdp_access"] = bool(instance.user.rdp_access)
        return data


class GroupSerializer(serializers.Serializer):
    group_name = serializers.CharField(max_length=64)
