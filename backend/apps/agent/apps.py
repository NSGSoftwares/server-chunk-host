from django.apps import AppConfig

class AgentConfig(AppConfig):
    default_auto_field = 'django.db.models.BigAutoField'
    name = 'apps.agent'

    def ready(self):
        # Register cross-app database change notifications once Django has
        # loaded every model. The notifications contain no record data.
        from server import realtime_signals  # noqa: F401
