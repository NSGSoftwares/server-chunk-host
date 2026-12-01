from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [("system_settings", "0013_correct_divided_annual_rates")]

    operations = [
        migrations.AddField(
            model_name="systemsettings",
            name="payment_config",
            field=models.JSONField(blank=True, default=dict),
        ),
    ]
