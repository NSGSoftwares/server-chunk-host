from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [("system_settings", "0014_payment_config")]

    operations = [
        migrations.AddField(
            model_name="systemsettings",
            name="user_import_mapping",
            field=models.JSONField(blank=True, default=dict),
        ),
    ]
