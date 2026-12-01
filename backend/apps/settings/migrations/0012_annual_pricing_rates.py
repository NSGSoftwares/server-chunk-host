from decimal import Decimal

from django.db import migrations, models


def convert_existing_base_rates_to_annual(apps, schema_editor):
    SystemSettings = apps.get_model("system_settings", "SystemSettings")
    for settings in SystemSettings.objects.all().iterator():
        old_base_values = (
            Decimal(settings.basic_cpu), Decimal(settings.basic_ram), Decimal(settings.basic_ssd)
        )
        updates = ["basic_cpu", "basic_ram", "basic_ssd"]
        # Correct the old sample/default amounts and the values visible in the
        # previous settings screen to the annual rates specified by the owner.
        annual_base = (Decimal("3000"), Decimal("3000"), Decimal("360"))
        if old_base_values == annual_base:
            pass  # Already annual; don't multiply it again.
        elif old_base_values in {
            (Decimal("100"), Decimal("50"), Decimal("10")),
            (Decimal("250"), Decimal("250"), Decimal("30")),
        }:
            settings.basic_cpu, settings.basic_ram, settings.basic_ssd = (
                annual_base
            )
        else:
            settings.basic_cpu = Decimal(settings.basic_cpu) * 12
            settings.basic_ram = Decimal(settings.basic_ram) * 12
            settings.basic_ssd = Decimal(settings.basic_ssd) * 12
        old_extra_values = (
            Decimal(settings.cpu_price), Decimal(settings.ram_price1),
            Decimal(settings.ram_price2), Decimal(settings.ssd_price),
        )
        if old_extra_values in {
            (Decimal("80"), Decimal("30"), Decimal("60"), Decimal("5")),
            (Decimal("0"), Decimal("0"), Decimal("60"), Decimal("5")),
        }:
            settings.cpu_price = Decimal("2956")
            settings.ram_price1 = Decimal("792")
            settings.ram_price2 = Decimal("2368")
            settings.ssd_price = Decimal("188")
            updates.extend(["cpu_price", "ram_price1", "ram_price2", "ssd_price"])
        settings.save(update_fields=updates)


def convert_annual_rates_back_to_monthly(apps, schema_editor):
    SystemSettings = apps.get_model("system_settings", "SystemSettings")
    for settings in SystemSettings.objects.all().iterator():
        settings.basic_cpu = Decimal(settings.basic_cpu) / 12
        settings.basic_ram = Decimal(settings.basic_ram) / 12
        settings.basic_ssd = Decimal(settings.basic_ssd) / 12
        settings.save(update_fields=["basic_cpu", "basic_ram", "basic_ssd"])


class Migration(migrations.Migration):
    dependencies = [("system_settings", "0011_pricing_pipeline")]

    operations = [
        migrations.RunPython(convert_existing_base_rates_to_annual, convert_annual_rates_back_to_monthly),
        migrations.AlterField(model_name="systemsettings", name="basic_cpu", field=models.DecimalField(decimal_places=2, default=3000, max_digits=12)),
        migrations.AlterField(model_name="systemsettings", name="basic_ram", field=models.DecimalField(decimal_places=2, default=3000, max_digits=12)),
        migrations.AlterField(model_name="systemsettings", name="basic_ssd", field=models.DecimalField(decimal_places=2, default=360, max_digits=12)),
        migrations.AlterField(model_name="systemsettings", name="cpu_price", field=models.DecimalField(decimal_places=2, default=2956, max_digits=12)),
        migrations.AlterField(model_name="systemsettings", name="ram_price1", field=models.DecimalField(decimal_places=2, default=792, max_digits=12)),
        migrations.AlterField(model_name="systemsettings", name="ram_price2", field=models.DecimalField(decimal_places=2, default=2368, max_digits=12)),
        migrations.AlterField(model_name="systemsettings", name="ssd_price", field=models.DecimalField(decimal_places=2, default=188, max_digits=12)),
    ]
