from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [
        ("system_settings", "0004_systemsettings_otp_template_language_and_more"),
    ]

    operations = [
        migrations.AddField(
            model_name="systemsettings",
            name="otp_template_category",
            field=models.CharField(
                choices=[("AUTHENTICATION", "Authentication")],
                default="AUTHENTICATION",
                max_length=32,
            ),
        ),
        migrations.AddField(
            model_name="systemsettings",
            name="wa_notification_template_name",
            field=models.CharField(blank=True, default="", max_length=128),
        ),
        migrations.AddField(
            model_name="systemsettings",
            name="wa_notification_template_language",
            field=models.CharField(blank=True, default="en", max_length=16),
        ),
    ]
