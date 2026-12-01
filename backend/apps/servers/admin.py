from django.contrib import admin

from .models import Server


@admin.register(Server)
class ServerAdmin(admin.ModelAdmin):

    list_display = (
        "name",
        "hostname",
        "ip_address",
        "port",
        "use_https",
        "status",
        "agent_version",
        "last_seen_at",
        "is_default",
    )

    list_filter = (
        "status",
        "os_family",
        "use_https",
        "is_default",
    )

    search_fields = (
        "name",
        "hostname",
        "ip_address",
    )

    readonly_fields = (
        "id",
        "api_key",
        "registered_at",
        "last_seen_at",
    )

    ordering = (
        "name",
    )

    fieldsets = (
        (
            "Server Information",
            {
                "fields": (
                    "id",
                    "name",
                    "group",
                    "hostname",
                    "ip_address",
                    "port",
                    "use_https",
                    "notes",
                ),
            },
        ),
        (
            "Agent Authentication",
            {
                "fields": (
                    "api_key",
                    "is_default",
                ),
            },
        ),
        (
            "Agent Status",
            {
                "fields": (
                    "status",
                    "agent_version",
                    "last_seen_at",
                    "registered_at",
                ),
            },
        ),
        (
            "Hardware Specification",
            {
                "classes": (
                    "collapse",
                ),
                "fields": (
                    "cpu_model",
                    "cpu_cores",
                    "cpu_mhz",
                    "ram_total_mb",
                    "swap_total_mb",
                    "disk_total_gb",
                ),
            },
        ),
        (
            "Live Metrics",
            {
                "classes": (
                    "collapse",
                ),
                "fields": (
                    "cpu_percent",
                    "ram_used_mb",
                    "ram_percent",
                    "swap_used_mb",
                    "disk_used_gb",
                    "disk_percent",
                    "load_1",
                    "load_5",
                    "load_15",
                    "net_in_bps",
                    "net_out_bps",
                    "ping_latency_ms",
                    "uptime_seconds",
                    "ssh_sessions",
                    "active_connections",
                ),
            },
        ),
    )