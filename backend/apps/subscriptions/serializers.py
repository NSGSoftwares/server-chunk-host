from rest_framework import serializers

from .models import Subscription


class SubscriptionSerializer(serializers.ModelSerializer):
    user_name        = serializers.CharField(source="user.full_name", read_only=True)
    user_email       = serializers.CharField(source="user.email",     read_only=True)
    days_remaining   = serializers.IntegerField(read_only=True)
    is_expiring_soon = serializers.BooleanField(read_only=True)
    currency = serializers.CharField(read_only=True)

    class Meta:
        model  = Subscription
        fields = (
            "id", "user", "user_name", "user_email",
            "plan_name", "status",
            "valid_from", "valid_until",
            "price", "currency", "auto_renew", "renewed_at",
            "days_remaining", "is_expiring_soon",
            "created_at", "updated_at",
        )
        read_only_fields = ("created_at", "updated_at", "renewed_at")


class RenewSerializer(serializers.Serializer):
    extend_days = serializers.IntegerField(min_value=1, max_value=3650)
