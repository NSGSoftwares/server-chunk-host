#!/usr/bin/env bash
set -e

echo "==========================================="
echo "  CloudPanel Backend — Startup"
echo "==========================================="

DB_HOST="${DB_HOST:-db}"
DB_PORT="${DB_PORT:-3306}"

echo "▶ Waiting for MySQL at ${DB_HOST}:${DB_PORT}..."
until nc -z "${DB_HOST}" "${DB_PORT}"; do
  sleep 1
done
echo "✓ MySQL is reachable"

echo "▶ Waiting for Redis..."
until nc -z redis 6379; do
  sleep 1
done
echo "✓ Redis is reachable"

# ─── 1. Apply checked-in Database Migrations ───────────────
echo "▶ Applying database migrations..."
python manage.py migrate --noinput
echo "✓ Database migrations applied"

# ─── 2. Collect Static Files ────────────────────────────────
echo "▶ Collecting static files..."
python manage.py collectstatic --noinput
echo "✓ Static files collected"

# ─── 3. Sync Super Admin credentials from .env ───────────────
echo "▶ Syncing Single Super Admin credentials..."
python - << 'PYEOF'
import os
import django

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "server.settings")
django.setup()

from django.contrib.auth import get_user_model
User = get_user_model()

username   = (os.environ.get("SUPERADMIN_USERNAME") or "").strip()
email      = (os.environ.get("SUPERADMIN_EMAIL") or "").strip()
password   = (os.environ.get("SUPERADMIN_PASSWORD") or "").strip()
first_name = (os.environ.get("SUPERADMIN_FIRST_NAME") or "").strip()
last_name  = (os.environ.get("SUPERADMIN_LAST_NAME") or "").strip()

if username and password:
    sa = (
        User.objects.filter(role="SUPER_ADMIN").first()
        or User.objects.filter(is_superuser=True).first()
        or User.objects.filter(username=username).first()
    )

    if sa:
        sa.username = username
        sa.email = email
        sa.first_name = first_name
        sa.last_name = last_name
        sa.set_password(password)
        if hasattr(sa, 'role'):
            sa.role = "SUPER_ADMIN"
        sa.is_staff = True
        sa.is_superuser = True
        sa.is_active = True
        sa.save()
        print(f"✓ Updated Single Super Admin: username='{username}', name='{first_name} {last_name}', email='{email}'")
    else:
        sa = User.objects.create_superuser(
            username=username,
            email=email,
            password=password,
            first_name=first_name,
            last_name=last_name
        )
        if hasattr(sa, 'role'):
            sa.role = "SUPER_ADMIN"
            sa.save()
        print(f"✓ Created Single Super Admin '{username}' ({first_name} {last_name})")

    duplicates = User.objects.filter(is_superuser=True).exclude(pk=sa.pk)
    for dup in duplicates:
        dup.is_superuser = False
        if hasattr(dup, 'role') and dup.role == "SUPER_ADMIN":
            dup.role = "SUB_ADMIN"
        dup.save()
        print(f"✓ Demoted duplicate superuser '{dup.username}'")
PYEOF

echo "==========================================="
echo "  Ready to serve!"
echo "==========================================="

exec "$@"
