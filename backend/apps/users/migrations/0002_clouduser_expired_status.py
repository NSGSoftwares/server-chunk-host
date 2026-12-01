from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [("users", "0001_initial")]

    operations = [
        migrations.AlterField(
            model_name="clouduser",
            name="status",
            field=models.CharField(
                choices=[
                    ("PENDING", "Pending"),
                    ("ACTIVE", "Active"),
                    ("EXPIRED", "Expired"),
                    ("SUSPENDED", "Suspended"),
                    ("DELETED", "Deleted"),
                ],
                default="PENDING",
                max_length=20,
            ),
        ),
    ]
