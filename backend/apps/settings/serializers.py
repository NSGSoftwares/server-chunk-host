import re

from rest_framework import serializers

from .models import PricingTier, SystemSettings


class PricingTierSerializer(serializers.ModelSerializer):
    class Meta:
        model = PricingTier
        fields = (
            "id",
            "badge",
            "cpu_price_per_core",
            "ram_price_per_gb",
            "ssd_price_per_gb",
            "is_active",
        )


class PricingBulkSerializer(serializers.Serializer):
    tiers = PricingTierSerializer(many=True)


class WhatsappSettingsSerializer(serializers.ModelSerializer):
    api_url = serializers.CharField(source="wa_api_url")
    api_token = serializers.CharField(source="wa_api_token", write_only=True, allow_blank=True)
    vendor_uid = serializers.CharField(source="wa_vendor_uid", allow_blank=True)
    is_enabled = serializers.BooleanField(source="wa_enabled")

    class Meta:
        model = SystemSettings
        fields = (
            "api_url",
            "api_token",
            "vendor_uid",
            "is_enabled",
        )


class SmtpSettingsSerializer(serializers.ModelSerializer):
    host = serializers.CharField(source="smtp_host")
    port = serializers.IntegerField(source="smtp_port")
    username = serializers.CharField(source="smtp_username")
    password = serializers.CharField(source="smtp_password", allow_blank=True, write_only=True)
    use_tls = serializers.BooleanField(source="smtp_use_tls")
    from_email = serializers.EmailField(source="smtp_from_email", allow_blank=True)
    from_name = serializers.CharField(source="smtp_from_name")

    class Meta:
        model = SystemSettings
        fields = (
            "host",
            "port",
            "username",
            "password",
            "use_tls",
            "from_email",
            "from_name",
        )


class SecuritySettingsSerializer(serializers.ModelSerializer):
    class Meta:
        model = SystemSettings
        fields = (
            "session_timeout_minutes",
            "max_login_attempts",
            "lockout_minutes",
            "password_min_length",
            "force_password_change_days",
        )


class AlertThresholdsSerializer(serializers.ModelSerializer):
    class Meta:
        model = SystemSettings
        fields = (
            "cpu_threshold",
            "ram_threshold",
            "disk_threshold",
            "notify_email",
            "notify_whatsapp",
        )


class DatabaseSettingsSerializer(serializers.ModelSerializer):
    remote_backup_password = serializers.CharField(
        write_only=True, required=False, allow_blank=True, trim_whitespace=False
    )
    clear_remote_backup_password = serializers.BooleanField(
        write_only=True, required=False
    )
    remote_backup_password_configured = serializers.SerializerMethodField()

    class Meta:
        model = SystemSettings
        fields = (
            "last_backup_at",
            "auto_backup_enabled",
            "auto_backup_hour",
            "auto_backup_frequency",
            "auto_backup_weekday",
            "auto_backup_month_day",
            "retention_days",
            "last_server_backup_at",
            "last_local_backup_at",
            "last_remote_backup_at",
            "remote_backup_enabled",
            "remote_backup_protocol",
            "remote_backup_host",
            "remote_backup_port",
            "remote_backup_username",
            "remote_backup_password",
            "clear_remote_backup_password",
            "remote_backup_password_configured",
            "remote_backup_path",
            "ftp_use_tls",
            "sftp_host_key_fingerprint",
        )
        read_only_fields = (
            "last_backup_at",
            "last_server_backup_at",
            "last_local_backup_at",
            "last_remote_backup_at",
            "remote_backup_password_configured",
        )

    def get_remote_backup_password_configured(self, obj):
        return bool(obj.remote_backup_password)

    def validate_auto_backup_hour(self, value):
        if value > 23:
            raise serializers.ValidationError("Backup hour must be between 0 and 23.")
        return value

    def validate_auto_backup_weekday(self, value):
        if value > 6:
            raise serializers.ValidationError("Backup weekday must be between 0 and 6.")
        return value

    def validate_auto_backup_month_day(self, value):
        if not 1 <= value <= 28:
            raise serializers.ValidationError("Backup day of month must be between 1 and 28.")
        return value

    def validate_retention_days(self, value):
        if not 1 <= value <= 365:
            raise serializers.ValidationError("Backup retention must be between 1 and 365 days.")
        return value

    def validate_remote_backup_port(self, value):
        if not 1 <= value <= 65535:
            raise serializers.ValidationError("Remote backup port must be between 1 and 65535.")
        return value

    def validate_remote_backup_path(self, value):
        value = value.strip() or "/"
        if not value.startswith("/") or "\\" in value or ".." in value.split("/"):
            raise serializers.ValidationError(
                "Remote backup path must be an absolute POSIX path without '..' segments."
            )
        return value.rstrip("/") or "/"

    def validate_sftp_host_key_fingerprint(self, value):
        value = value.strip()
        if value and not re.fullmatch(r"SHA256:[A-Za-z0-9+/]{43}", value):
            raise serializers.ValidationError(
                "Enter a SHA256 host-key fingerprint (SHA256: followed by 43 Base64 characters)."
            )
        return value

    def validate(self, attrs):
        instance = self.instance
        remote_enabled = attrs.get(
            "remote_backup_enabled",
            getattr(instance, "remote_backup_enabled", False),
        )
        protocol = attrs.get(
            "remote_backup_protocol",
            getattr(instance, "remote_backup_protocol", "SFTP"),
        )
        if remote_enabled:
            host = attrs.get(
                "remote_backup_host",
                getattr(instance, "remote_backup_host", ""),
            ).strip()
            username = attrs.get(
                "remote_backup_username",
                getattr(instance, "remote_backup_username", ""),
            ).strip()
            fingerprint = attrs.get(
                "sftp_host_key_fingerprint",
                getattr(instance, "sftp_host_key_fingerprint", ""),
            ).strip()
            clear_password = attrs.get("clear_remote_backup_password", False)
            password = attrs.get("remote_backup_password") or getattr(
                instance, "remote_backup_password", ""
            )
            if clear_password:
                password = ""
            errors = {}
            if not host:
                errors["remote_backup_host"] = (
                    "A host is required when remote backups are enabled."
                )
            if not username:
                errors["remote_backup_username"] = (
                    "A username is required when remote backups are enabled."
                )
            if protocol == "SFTP" and not fingerprint:
                errors["sftp_host_key_fingerprint"] = (
                    "Pin the SFTP server's SHA256 host-key fingerprint before enabling uploads."
                )
            if clear_password or not password:
                errors["remote_backup_password"] = (
                    "A password is required when remote backups are enabled."
                )
            if errors:
                raise serializers.ValidationError(errors)
        return attrs

    def update(self, instance, validated_data):
        clear_password = validated_data.pop("clear_remote_backup_password", False)
        password = validated_data.pop("remote_backup_password", "")
        if clear_password:
            instance.remote_backup_password = ""
        elif password:
            instance.remote_backup_password = password
        return super().update(instance, validated_data)
