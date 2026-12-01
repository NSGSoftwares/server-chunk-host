import os, django
os.environ.setdefault("DJANGO_SETTINGS_MODULE", "server.settings")
django.setup()
from django.apps import apps
print("labels:", sorted(apps.app_configs.keys()))
print("rbac installed:", "rbac" in apps.app_configs)
if "rbac" in apps.app_configs:
    c = apps.get_app_config("rbac")
    print("name=", c.name, "path=", c.path)
    print("models=", list(c.get_models()))