from django.contrib import admin

from .models import AgentCommand


@admin.register(AgentCommand)
class AgentCommandAdmin(admin.ModelAdmin):
    list_display    = ("command_type", "user", "status", "attempts", "created_at")
    list_filter     = ("status", "command_type", "priority")
    search_fields   = ("user__username",)
    readonly_fields = ("id", "created_at", "dispatched_at", "completed_at")