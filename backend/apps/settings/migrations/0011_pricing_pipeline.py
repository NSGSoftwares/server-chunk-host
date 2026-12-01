from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [("system_settings", "0010_systemsettings_expiry_daily_delivery_time_and_more")]

    operations = [
        migrations.AlterField(
            model_name="pricingtier", name="badge",
            field=models.CharField(choices=[("BASE", "Base"), ("BRONZE", "Bronze"), ("SILVER", "Silver"), ("GOLD", "Gold"), ("PLATINUM", "Platinum"), ("DIAMOND", "Diamond")], max_length=20, unique=True),
        ),
        migrations.AddField(model_name="systemsettings", name="basic_cpu", field=models.DecimalField(decimal_places=2, default=100, max_digits=12)),
        migrations.AddField(model_name="systemsettings", name="basic_ram", field=models.DecimalField(decimal_places=2, default=50, max_digits=12)),
        migrations.AddField(model_name="systemsettings", name="basic_ssd", field=models.DecimalField(decimal_places=2, default=10, max_digits=12)),
        migrations.AddField(model_name="systemsettings", name="cpu_price", field=models.DecimalField(decimal_places=2, default=80, max_digits=12)),
        migrations.AddField(model_name="systemsettings", name="ram_price1", field=models.DecimalField(decimal_places=2, default=30, max_digits=12)),
        migrations.AddField(model_name="systemsettings", name="ram_price2", field=models.DecimalField(decimal_places=2, default=60, max_digits=12)),
        migrations.AddField(model_name="systemsettings", name="ssd_price", field=models.DecimalField(decimal_places=2, default=5, max_digits=12)),
        migrations.AddField(model_name="systemsettings", name="ram_cpu_ratio", field=models.PositiveSmallIntegerField(default=3)),
        migrations.AddField(model_name="systemsettings", name="add_monthly", field=models.DecimalField(decimal_places=2, default=10, max_digits=6)),
        migrations.AddField(model_name="systemsettings", name="add_quarterly", field=models.DecimalField(decimal_places=2, default=0, max_digits=6)),
        migrations.AddField(model_name="systemsettings", name="add_semiannual", field=models.DecimalField(decimal_places=2, default=0, max_digits=6)),
        migrations.AddField(model_name="systemsettings", name="add_annual", field=models.DecimalField(decimal_places=2, default=0, max_digits=6)),
    ]
