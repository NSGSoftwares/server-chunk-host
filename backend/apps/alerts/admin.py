from django.contrib import admin

from .models import Alert, AlertThreshold


@admin.register(Alert)
class AlertAdmin(admin.ModelAdmin):
    list_display  = ("alert_type", "severity", "is_resolved", "created_at")
    list_filter   = ("severity", "is_resolved")
    search_fields = ("alert_type", "message")


@admin.register(AlertThreshold)
class AlertThresholdAdmin(admin.ModelAdmin):
    list_display = ("metric_name", "warning_threshold", "critical_threshold", "is_active")