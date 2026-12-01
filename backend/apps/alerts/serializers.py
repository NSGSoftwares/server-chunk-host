from rest_framework import serializers

from .models import Alert, AlertThreshold


class AlertSerializer(serializers.ModelSerializer):
    class Meta:
        model  = Alert
        fields = (
            "id", "alert_type", "severity", "message",
            "metric_value", "threshold_value",
            "is_resolved", "resolved_at", "created_at",
            "target_user",
        )
        read_only_fields = ("created_at", "resolved_at", "target_user")


class AlertThresholdSerializer(serializers.ModelSerializer):
    class Meta:
        model  = AlertThreshold
        fields = (
            "id", "metric_name", "warning_threshold",
            "critical_threshold", "is_active", "updated_at",
        )
