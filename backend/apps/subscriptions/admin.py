from django.contrib import admin
from .models import Subscription


@admin.register(Subscription)
class SubscriptionAdmin(admin.ModelAdmin):
    list_display = [
        "user",
        "type",
        "status",
        "cpu_cores",
        "ram_gb",
        "storage_gb",
        "amount_inr",
        "valid_until",
        "created_at",
    ]
    list_filter = ["type", "status"]
    search_fields = ["user__username", "user__full_name", "user__email"]
    readonly_fields = ["id", "created_at", "updated_at"]