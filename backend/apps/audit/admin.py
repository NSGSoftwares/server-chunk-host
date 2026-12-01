from django.contrib import admin

from .models import AuditLog


@admin.register(AuditLog)
class AuditLogAdmin(admin.ModelAdmin):
    list_display    = ("action", "actor", "target", "target_type", "ip_address", "created_at")
    list_filter     = ("action", "target_type")
    search_fields   = ("action", "target", "details")
    readonly_fields = [f.name for f in AuditLog._meta.fields]