from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [
        ("system_settings", "0005_systemsettings_otp_template_category"),
    ]

    operations = [
        migrations.AddField(
            model_name="systemsettings",
            name="auto_backup_frequency",
            field=models.CharField(
                choices=[
                    ("DAILY", "Daily"),
                    ("WEEKLY", "Weekly"),
                    ("MONTHLY", "Monthly"),
                ],
                default="DAILY",
                max_length=16,
            ),
        ),
        migrations.AddField(
            model_name="systemsettings",
            name="auto_backup_weekday",
            field=models.PositiveSmallIntegerField(default=0),
        ),
        migrations.AddField(
            model_name="systemsettings",
            name="auto_backup_month_day",
            field=models.PositiveSmallIntegerField(default=1),
        ),
        migrations.AddField(
            model_name="systemsettings",
            name="sftp_backup_enabled",
            field=models.BooleanField(default=False),
        ),
        migrations.AddField(
            model_name="systemsettings",
            name="sftp_host",
            field=models.CharField(blank=True, default="", max_length=255),
        ),
        migrations.AddField(
            model_name="systemsettings",
            name="sftp_port",
            field=models.PositiveIntegerField(default=22),
        ),
        migrations.AddField(
            model_name="systemsettings",
            name="sftp_username",
            field=models.CharField(blank=True, default="", max_length=255),
        ),
        migrations.AddField(
            model_name="systemsettings",
            name="sftp_password",
            field=models.CharField(blank=True, default="", max_length=1024),
        ),
        migrations.AddField(
            model_name="systemsettings",
            name="sftp_remote_path",
            field=models.CharField(blank=True, default="/", max_length=512),
        ),
        migrations.AddField(
            model_name="systemsettings",
            name="sftp_host_key_fingerprint",
            field=models.CharField(blank=True, default="", max_length=64),
        ),
    ]
