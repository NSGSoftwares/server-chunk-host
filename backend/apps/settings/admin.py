# apps/settings/admin.py
from django.contrib import admin
from .models import PricingTier, SystemSettings

@admin.register(PricingTier)
class PricingTierAdmin(admin.ModelAdmin):
    list_display = ("badge", "cpu_price_per_core", "ram_price_per_gb", "ssd_price_per_gb", "is_active")

@admin.register(SystemSettings)
class SystemSettingsAdmin(admin.ModelAdmin):
    def has_add_permission(self, request):
        return not SystemSettings.objects.exists()

    def has_delete_permission(self, request, obj=None):
        return False