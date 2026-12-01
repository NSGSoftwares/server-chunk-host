from django.db import migrations


def force_inr(apps, schema_editor):
    Subscription = apps.get_model("subscriptions", "Subscription")
    Subscription.objects.exclude(currency="INR").update(currency="INR")


class Migration(migrations.Migration):
    dependencies = [("subscriptions", "0001_initial")]

    operations = [migrations.RunPython(force_inr, migrations.RunPython.noop)]
