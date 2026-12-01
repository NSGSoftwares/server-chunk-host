from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [
        ("system_settings", "0008_cleanup_legacy_backup_periodic_tasks"),
    ]

    operations = [
        migrations.AddField(
            model_name="systemsettings",
            name="expiry_relaxation_days",
            field=models.PositiveIntegerField(default=3),
        ),
        migrations.AddField(
            model_name="systemsettings",
            name="expiry_notify_days",
            field=models.PositiveIntegerField(default=7),
        ),
    ]
