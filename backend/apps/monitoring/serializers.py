from rest_framework import serializers

from .models import ServerMetric


class ServerMetricSerializer(serializers.ModelSerializer):
    class Meta:
        model  = ServerMetric
        fields = (
            "id", "timestamp",
            "cpu_percent", "ram_total_gb", "ram_used_gb", "ram_percent",
            "disk_total_gb", "disk_used_gb", "disk_percent",
            "net_in_mbps", "net_out_mbps",
            "active_connections", "uptime_seconds",
        )