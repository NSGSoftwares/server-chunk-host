from django.contrib import admin

from .models import Privilege


@admin.register(Privilege)
class PrivilegeAdmin(admin.ModelAdmin):
    list_display  = ("user", "rdp_access", "storage_quota_gb", "ram_limit_gb")
    list_filter   = ("rdp_access",)
    search_fields = ("user__username",)