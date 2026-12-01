from decimal import Decimal

from django.db import migrations


OLD_DIVIDED_RATES = (
    Decimal("246.33"), Decimal("66.00"), Decimal("197.33"), Decimal("15.67")
)
ANNUAL_RATES = (
    Decimal("2956.00"), Decimal("792.00"), Decimal("2368.00"), Decimal("188.00")
)


def correct_rates(apps, schema_editor):
    SystemSettings = apps.get_model("system_settings", "SystemSettings")
    for settings in SystemSettings.objects.all().iterator():
        current = (
            Decimal(settings.cpu_price), Decimal(settings.ram_price1),
            Decimal(settings.ram_price2), Decimal(settings.ssd_price),
        )
        if current == OLD_DIVIDED_RATES:
            settings.cpu_price, settings.ram_price1, settings.ram_price2, settings.ssd_price = ANNUAL_RATES
            settings.save(update_fields=["cpu_price", "ram_price1", "ram_price2", "ssd_price"])


def reverse_rates(apps, schema_editor):
    SystemSettings = apps.get_model("system_settings", "SystemSettings")
    for settings in SystemSettings.objects.all().iterator():
        current = (
            Decimal(settings.cpu_price), Decimal(settings.ram_price1),
            Decimal(settings.ram_price2), Decimal(settings.ssd_price),
        )
        if current == ANNUAL_RATES:
            settings.cpu_price, settings.ram_price1, settings.ram_price2, settings.ssd_price = OLD_DIVIDED_RATES
            settings.save(update_fields=["cpu_price", "ram_price1", "ram_price2", "ssd_price"])


class Migration(migrations.Migration):
    dependencies = [("system_settings", "0012_annual_pricing_rates")]
    operations = [migrations.RunPython(correct_rates, reverse_rates)]
