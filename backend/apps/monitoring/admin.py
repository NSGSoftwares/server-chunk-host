from django.contrib import admin

from .models import ServerMetric


@admin.register(ServerMetric)
class ServerMetricAdmin(admin.ModelAdmin):
    list_display    = ("timestamp", "cpu_percent", "ram_percent", "disk_percent")
    list_filter     = ("timestamp",)
    readonly_fields = [f.name for f in ServerMetric._meta.fields]