from django.contrib import admin
from .models import CloudUser


@admin.register(CloudUser)
class CloudUserAdmin(admin.ModelAdmin):
    list_display = [
        "username",
        "full_name",
        "windows_username",
        "email",
        "status",
        "assigned_drive",
        "is_disabled",
        "created_at",
    ]
    list_filter = ["status", "is_disabled", "assigned_drive"]
    search_fields = ["username", "full_name", "email", "windows_username"]
    readonly_fields = ["id", "created_at", "updated_at"]