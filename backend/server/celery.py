"""
Celery entry-point for CloudPanel.
"""
import os

from celery import Celery

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "server.settings")

app = Celery("cloudpanel")
app.config_from_object("django.conf:settings", namespace="CELERY")

# Explicitly load all task modules so worker registers them
app.conf.imports = [
    "celery_tasks.command_tasks",
    "celery_tasks.monitoring_tasks",
    "celery_tasks.validity_tasks",
    "celery_tasks.database_tasks",
]

app.conf.beat_schedule = {
    "check-expiring-subscriptions": {
        "task":     "celery_tasks.validity_tasks.check_expiring_subscriptions",
        "schedule": 60.0,
    },
    "collect-server-metrics": {
        "task":     "celery_tasks.monitoring_tasks.collect_metrics",
        "schedule": 30.0,
    },
    "process-pending-commands": {
        "task":     "celery_tasks.command_tasks.process_pending_commands",
        "schedule": 10.0,
    },
    "recover-stuck-commands": {
        "task":     "celery_tasks.command_tasks.recover_stuck_commands",
        "schedule": 60.0,
    },
    "check-scheduled-server-shutdowns": {
        "task":     "celery_tasks.monitoring_tasks.check_scheduled_server_shutdowns",
        "schedule": 30.0,
    },
}


@app.task(bind=True)
def debug_task(self) -> None:
    print(f"Request: {self.request!r}")
