import os
import django

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "server.settings")
django.setup()

from django.db import connection
from django.utils import timezone

# --- A) Fix django_migrations history ---
rows = [
    ("contenttypes", "0001_initial"),
    ("contenttypes", "0002_remove_content_type_name"),
    ("auth", "0001_initial"),
    ("auth", "0002_alter_permission_name_max_length"),
    ("auth", "0003_alter_user_email_max_length"),
    ("auth", "0004_alter_user_username_opts"),
    ("auth", "0005_alter_user_last_login_null"),
    ("auth", "0006_require_contenttypes_0002"),
    ("auth", "0007_alter_validators_add_error_messages"),
    ("auth", "0008_alter_user_username_max_length"),
    ("auth", "0009_alter_user_last_name_max_length"),
    ("auth", "0010_alter_group_name_max_length"),
    ("auth", "0011_update_proxy_permissions"),
    ("auth", "0012_alter_user_first_name_max_length"),
    ("authentication", "0001_initial"),
    ("rbac", "0001_initial"),
]

now = timezone.now()
with connection.cursor() as c:
    for app, name in rows:
        c.execute(
            "SELECT 1 FROM django_migrations WHERE app=%s AND name=%s",
            [app, name],
        )
        if c.fetchone():
            print("exists", app, name)
        else:
            c.execute(
                "INSERT INTO django_migrations (app, name, applied) VALUES (%s, %s, %s)",
                [app, name, now],
            )
            print("inserted", app, name)

# --- B) Drop leftover ContentType.name if present ---
with connection.cursor() as c:
    c.execute("SHOW COLUMNS FROM django_content_type LIKE %s", ["name"])
    r = c.fetchall()
    print("name column exists:", bool(r))
    if r:
        c.execute("ALTER TABLE django_content_type DROP COLUMN name")
        print("dropped name")
    else:
        print("name already absent")

print("ALL FIXES DONE")
