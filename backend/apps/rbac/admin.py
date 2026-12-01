from django.contrib import admin

from .models import Partner, Reseller, AccountPrivilege, DelegatablePrivilege


@admin.register(Partner)
class PartnerAdmin(admin.ModelAdmin):
    list_display  = ("name", "company_name", "email", "status", "created_at")
    list_filter   = ("status",)
    search_fields = ("name", "company_name", "email")


@admin.register(Reseller)
class ResellerAdmin(admin.ModelAdmin):
    list_display  = ("name", "partner", "email", "status", "created_at")
    list_filter   = ("status", "partner")
    search_fields = ("name", "email")


@admin.register(AccountPrivilege)
class AccountPrivilegeAdmin(admin.ModelAdmin):
    list_display  = ("account", "privilege", "granted_by", "granted_at")
    list_filter   = ("privilege",)
    search_fields = ("account__username", "privilege")


@admin.register(DelegatablePrivilege)
class DelegatablePrivilegeAdmin(admin.ModelAdmin):
    list_display  = ("account", "privilege", "granted_by", "granted_at")
    list_filter   = ("privilege",)
    search_fields = ("account__username", "privilege")