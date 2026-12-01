import django.db.models.deletion
from django.conf import settings
from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [
        ("users", "0004_clouduser_created_by"),
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
    ]

    operations = [
        migrations.AddField(
            model_name="clouduser",
            name="assigned_employee",
            field=models.ForeignKey(
                blank=True,
                limit_choices_to={"role": "EMPLOYEE"},
                null=True,
                on_delete=django.db.models.deletion.SET_NULL,
                related_name="assigned_cloud_users",
                to=settings.AUTH_USER_MODEL,
            ),
        ),
    ]
