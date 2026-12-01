from django.db import migrations, models


def clear_placeholder_gateway_url(apps, schema_editor):
    SystemSettings = apps.get_model("system_settings", "SystemSettings")
    SystemSettings.objects.filter(
        wa_api_url="https://wacrm.xyzcompany.com/api/v1/send-text"
    ).update(wa_api_url="")


class Migration(migrations.Migration):
    dependencies = [
        ("system_settings", "0001_initial"),
    ]

    operations = [
        migrations.RunPython(clear_placeholder_gateway_url, migrations.RunPython.noop),
        migrations.RenameField(
            model_name="systemsettings",
            old_name="wa_instance_id",
            new_name="wa_vendor_uid",
        ),
        migrations.AlterField(
            model_name="systemsettings",
            name="wa_api_url",
            field=models.URLField(blank=True, default="", max_length=512),
        ),
        migrations.RemoveField(
            model_name="systemsettings",
            name="require_2fa_admins",
        ),
    ]
