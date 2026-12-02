import django.db.models.deletion
from django.conf import settings
from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
        ("tickets", "0001_initial"),
        ("users", "0006_restrict_rental_windows_access"),
        ("rbac", "0003_partner_bronze_badge"),
    ]

    operations = [
        migrations.AlterField(
            model_name="ticket", name="created_by",
            field=models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name="tickets", to=settings.AUTH_USER_MODEL),
        ),
        migrations.AddField("ticket", "customer_phone", models.CharField(blank=True, default="", max_length=32)),
        migrations.AddField("ticket", "customer_name", models.CharField(blank=True, default="", max_length=255)),
        migrations.AddField("ticket", "account_type", models.CharField(blank=True, default="", max_length=20)),
        migrations.AddField("ticket", "server_name", models.CharField(blank=True, default="", max_length=255)),
        migrations.AddField("ticket", "external_token_id", models.CharField(blank=True, default="", max_length=64)),
        migrations.AddField("ticket", "cloud_user", models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name="tickets", to="users.clouduser")),
        migrations.AddField("ticket", "owner_partner", models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name="tickets", to="rbac.partner")),
        migrations.AddField("ticket", "owner_reseller", models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name="tickets", to="rbac.reseller")),
    ]
