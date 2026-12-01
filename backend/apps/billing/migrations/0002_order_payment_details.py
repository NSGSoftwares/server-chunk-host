from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [("billing", "0001_initial")]

    operations = [
        migrations.AlterField(
            model_name="orderhistory",
            name="billing_cycle",
            field=models.CharField(
                choices=[
                    ("HOURLY", "Hourly"), ("DAILY", "Daily"), ("MONTHLY", "Monthly"),
                    ("QUARTERLY", "Quarterly"), ("SEMIANNUAL", "Semiannual"), ("YEARLY", "Yearly"),
                ],
                default="MONTHLY",
                max_length=20,
            ),
        ),
        migrations.AddField(
            model_name="orderhistory",
            name="payment_method",
            field=models.CharField(blank=True, default="", max_length=20),
        ),
        migrations.AddField(
            model_name="orderhistory",
            name="resource_snapshot",
            field=models.JSONField(blank=True, default=dict),
        ),
    ]
