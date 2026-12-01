from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [("rbac", "0002_alter_privilegegroup_type_accountprivilege_and_more")]

    operations = [
        migrations.AlterField(
            model_name="partner", name="badge",
            field=models.CharField(choices=[("BASE", "Base"), ("BRONZE", "Bronze"), ("SILVER", "Silver"), ("GOLD", "Gold"), ("PLATINUM", "Platinum"), ("DIAMOND", "Diamond")], default="BASE", max_length=20),
        ),
    ]
