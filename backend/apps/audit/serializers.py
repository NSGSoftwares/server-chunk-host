from rest_framework import serializers

from .models import AuditLog


class AuditLogSerializer(serializers.ModelSerializer):
    actor_name = serializers.CharField(
        source="actor.username", read_only=True, default="system",
    )

    class Meta:
        model  = AuditLog
        fields = (
            "id", "actor", "actor_name",
            "action", "target", "target_type", "details",
            "ip_address", "user_agent", "created_at",
        )
        read_only_fields = fields