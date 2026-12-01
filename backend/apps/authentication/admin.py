from django.contrib             import admin
from django.contrib.auth.admin  import UserAdmin

from .models import AdminUser


@admin.register(AdminUser)
class AdminUserAdmin(UserAdmin):
    list_display  = ("username", "email", "role", "is_active", "last_login")
    list_filter   = ("role", "is_active")
    search_fields = ("username", "email")

    fieldsets = (*UserAdmin.fieldsets, ("Panel Role", {"fields": ("role",)}))