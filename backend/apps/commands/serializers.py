from rest_framework import serializers
from .models import AgentCommand
from apps.servers.models import Server


class AgentCommandSerializer(serializers.ModelSerializer):
    user_name = serializers.SerializerMethodField()
    target_server_id = serializers.PrimaryKeyRelatedField(
        source="target_server",
        queryset=Server.objects.all(),
        required=False,
        allow_null=True,
    )
    target_server_name = serializers.CharField(source="target_server.name", read_only=True, allow_null=True, default=None)

    class Meta:
        model = AgentCommand
        fields = (
            "id",
            "user",
            "user_name",
            "target_server_id",
            "target_server_name",
            "command_type",
            "payload",
            "status",
            "priority",
            "attempts",
            "max_attempts",
            "result",
            "error_message",
            "dispatched_at",
            "completed_at",
            "created_by",
            "created_at",
            "updated_at",
        )

    def get_user_name(self, obj: AgentCommand) -> str | None:
        if obj.user:
            return obj.user.username
        return None
