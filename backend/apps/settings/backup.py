from zoneinfo import ZoneInfo

from django_celery_beat.models import CrontabSchedule, PeriodicTask

DATABASE_BACKUP_TASK_NAME = "Scheduled database backup"
LEGACY_BACKUP_TASK_NAMES = ("check-database-backup-schedule",)
LEGACY_BACKUP_TASK_FUNCS = (
    "celery_tasks.database_tasks.check_database_backup_schedule",
)


def cleanup_legacy_database_backup_tasks() -> None:
    """Remove legacy periodic backup task records from django-celery-beat."""
    try:
        PeriodicTask.objects.filter(name__in=LEGACY_BACKUP_TASK_NAMES).delete()
        PeriodicTask.objects.filter(task__in=LEGACY_BACKUP_TASK_FUNCS).delete()
    except Exception:
        # Guard against startup errors if django_celery_beat tables are not ready
        pass


def sync_database_backup_schedule(settings):
    cleanup_legacy_database_backup_tasks()
    tasks = PeriodicTask.objects.filter(name=DATABASE_BACKUP_TASK_NAME)
    if not settings.auto_backup_enabled:
        tasks.delete()
        return

    weekdays = ("mon", "tue", "wed", "thu", "fri", "sat", "sun")
    schedule_options = {
        "minute": "0",
        "hour": str(settings.auto_backup_hour),
        "day_of_month": (
            str(settings.auto_backup_month_day)
            if settings.auto_backup_frequency == "MONTHLY"
            else "*"
        ),
        "day_of_week": (
            weekdays[settings.auto_backup_weekday]
            if settings.auto_backup_frequency == "WEEKLY"
            else "*"
        ),
        "month_of_year": "*",
        "timezone": ZoneInfo("UTC"),
    }
    schedule, _ = CrontabSchedule.objects.get_or_create(**schedule_options)
    PeriodicTask.objects.update_or_create(
        name=DATABASE_BACKUP_TASK_NAME,
        defaults={
            "task": "celery_tasks.database_tasks.run_database_backup",
            "crontab": schedule,
            "interval": None,
            "solar": None,
            "clocked": None,
            "args": "[]",
            "kwargs": '{"automatic": true}',
            "enabled": True,
            "description": "Configured server database backup schedule.",
        },
    )
