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

    def validate(self, attrs):
        attrs = super().validate(attrs)
        user = attrs.get("user")
        command_type = attrs.get("command_type")
        payload = dict(attrs.get("payload") or {})
        if user and user.subscription_type == user.SubscriptionType.RENTAL:
            if command_type in {"GRANT_RDP", "ADD_GROUP"}:
                raise serializers.ValidationError(
                    {"command_type": "Rental accounts cannot receive RDP or Windows group privileges."}
                )
            if command_type in {"CREATE_WINDOWS_USER", "UPDATE_WINDOWS_USER"}:
                payload.update({
                    "rdp_access": False,
                    "grant_rdp": False,
                    "block_main_drive": True,
                    "block_control_panel": True,
                    "groups": [],
                })
                attrs["payload"] = payload
            elif command_type == "APPLY_GROUP_POLICY":
                payload.update({
                    "grant_rdp": False,
                    "rdp_access": False,
                    "block_main_drive": True,
                    "block_control_panel": True,
                })
                attrs["payload"] = payload
        return attrs

    def get_user_name(self, obj: AgentCommand) -> str | None:
        if obj.user:
            return obj.user.username
        return None
