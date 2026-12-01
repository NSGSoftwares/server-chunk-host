# apps/settings/apps.py
from django.apps import AppConfig
from django.db.models.signals import post_migrate


def sync_existing_database_backup_schedule(sender, **kwargs):
    if sender.label != "system_settings":
        return

    from apps.settings.backup import (
        cleanup_legacy_database_backup_tasks,
        sync_database_backup_schedule,
    )
    from apps.settings.models import SystemSettings

    try:
        cleanup_legacy_database_backup_tasks()
        settings = SystemSettings.objects.filter(pk=1).first()
        if settings:
            sync_database_backup_schedule(settings)
    except Exception:
        # Guard against post_migrate firing before all column migrations are
        # applied (e.g. during the very first `migrate` after adding new fields).
        # The backup schedule will be synced on the next successful startup.
        pass


class SettingsConfig(AppConfig):
    default_auto_field = "django.db.models.BigAutoField"
    name = "apps.settings"
    label = "system_settings"  # Prevents clash with django.conf.settings

    def ready(self):
        post_migrate.connect(
            sync_existing_database_backup_schedule,
            dispatch_uid="sync_existing_database_backup_schedule",
        )
