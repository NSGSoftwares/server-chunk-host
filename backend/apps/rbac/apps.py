from django.apps import AppConfig


class RbacConfig(AppConfig):
    default_auto_field = "django.db.models.BigAutoField"
    name               = "apps.rbac"
    verbose_name       = "Roles & Permissions"

    def ready(self) -> None:
        from . import signals  # noqa: F401