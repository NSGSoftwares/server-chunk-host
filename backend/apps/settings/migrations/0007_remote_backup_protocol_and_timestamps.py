from django.db import migrations, models
from django.db.models import F


def backfill_server_backup_timestamp(apps, schema_editor):
    settings_model = apps.get_model("system_settings", "SystemSettings")
    settings_model.objects.filter(
        last_server_backup_at__isnull=True,
        last_backup_at__isnull=False,
    ).update(last_server_backup_at=F("last_backup_at"))


class Migration(migrations.Migration):
    dependencies = [
        ("system_settings", "0006_database_backup_schedule_and_sftp"),
    ]

    operations = [
        migrations.RenameField(
            model_name="systemsettings",
            old_name="sftp_backup_enabled",
            new_name="remote_backup_enabled",
        ),
        migrations.RenameField(
            model_name="systemsettings",
            old_name="sftp_host",
            new_name="remote_backup_host",
        ),
        migrations.RenameField(
            model_name="systemsettings",
            old_name="sftp_port",
            new_name="remote_backup_port",
        ),
        migrations.RenameField(
            model_name="systemsettings",
            old_name="sftp_username",
            new_name="remote_backup_username",
        ),
        migrations.RenameField(
            model_name="systemsettings",
            old_name="sftp_password",
            new_name="remote_backup_password",
        ),
        migrations.RenameField(
            model_name="systemsettings",
            old_name="sftp_remote_path",
            new_name="remote_backup_path",
        ),
        migrations.AddField(
            model_name="systemsettings",
            name="last_server_backup_at",
            field=models.DateTimeField(blank=True, null=True),
        ),
        migrations.AddField(
            model_name="systemsettings",
            name="last_local_backup_at",
            field=models.DateTimeField(blank=True, null=True),
        ),
        migrations.AddField(
            model_name="systemsettings",
            name="last_remote_backup_at",
            field=models.DateTimeField(blank=True, null=True),
        ),
        migrations.AddField(
            model_name="systemsettings",
            name="remote_backup_protocol",
            field=models.CharField(
                choices=[("SFTP", "SFTP"), ("FTP", "FTP")],
                default="SFTP",
                max_length=8,
            ),
        ),
        migrations.AddField(
            model_name="systemsettings",
            name="ftp_use_tls",
            field=models.BooleanField(default=True),
        ),
        migrations.RunPython(
            backfill_server_backup_timestamp,
            migrations.RunPython.noop,
        ),
    ]
