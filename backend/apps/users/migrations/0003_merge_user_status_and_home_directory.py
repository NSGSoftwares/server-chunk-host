from django.db import migrations


class Migration(migrations.Migration):
    dependencies = [
        ("users", "0002_clouduser_expired_status"),
        ("users", "0002_remove_clouduser_home_directory"),
    ]

    operations = []
