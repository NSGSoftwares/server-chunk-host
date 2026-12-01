from django.db import migrations


def cleanup_legacy_periodic_tasks(apps, schema_editor):
    try:
        PeriodicTask = apps.get_model("django_celery_beat", "PeriodicTask")
    except LookupError:
        return

    PeriodicTask.objects.filter(
        name__in=["check-database-backup-schedule"]
    ).delete()
    PeriodicTask.objects.filter(
        task__in=["celery_tasks.database_tasks.check_database_backup_schedule"]
    ).delete()


def reverse_cleanup(apps, schema_editor):
    pass


class Migration(migrations.Migration):
    dependencies = [
        ("system_settings", "0007_remote_backup_protocol_and_timestamps"),
    ]

    operations = [
        migrations.RunPython(
            cleanup_legacy_periodic_tasks,
            reverse_code=reverse_cleanup,
        ),
    ]
