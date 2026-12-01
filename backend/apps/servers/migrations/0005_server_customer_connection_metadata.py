from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [("servers", "0004_server_shutdown_auto_enabled_server_shutdown_reason_and_more")]

    operations = [
        migrations.AddField(
            model_name="server",
            name="bm_machine",
            field=models.CharField(blank=True, default="", max_length=255),
        ),
        migrations.AddField(
            model_name="server",
            name="user_connection_host",
            field=models.CharField(blank=True, default="", max_length=255),
        ),
        migrations.AddField(
            model_name="server",
            name="user_connection_ip",
            field=models.GenericIPAddressField(blank=True, null=True),
        ),
    ]
