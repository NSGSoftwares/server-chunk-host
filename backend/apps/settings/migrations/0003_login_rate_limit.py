from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [("system_settings", "0002_whatsapp_vendor_uid_remove_2fa")]

    operations = [
        migrations.AddField(
            model_name="systemsettings",
            name="login_rate_limit_per_minute",
            field=models.PositiveSmallIntegerField(default=5),
        ),
    ]
