"""Persistent MySQL backup jobs for the database settings screen."""
import base64
import ftplib
import gzip
import hashlib
import hmac
import logging
import os
import posixpath
import shutil
import ssl
import subprocess
import tempfile
from datetime import timedelta
from pathlib import Path

from celery import shared_task
from django.core.cache import cache
from django.utils import timezone

from apps.settings.models import SystemSettings

log = logging.getLogger(__name__)
BACKUP_LOCK_KEY = "cloudpanel:database-backup:running"


def _sftp_fingerprint(key) -> str:
    digest = hashlib.sha256(key.asbytes()).digest()
    encoded = base64.b64encode(digest).decode("ascii").rstrip("=")
    return f"SHA256:{encoded}"


def _upload_sftp_backup(cfg: SystemSettings, backup_path: Path) -> None:
    import paramiko

    transport = paramiko.Transport(
        (cfg.remote_backup_host, cfg.remote_backup_port)
    )
    transport.banner_timeout = 20
    transport.auth_timeout = 20
    try:
        transport.start_client(timeout=20)
        actual_fingerprint = _sftp_fingerprint(transport.get_remote_server_key())
        expected_fingerprint = cfg.sftp_host_key_fingerprint.strip()
        if not hmac.compare_digest(actual_fingerprint, expected_fingerprint):
            raise RuntimeError("SFTP server host-key fingerprint does not match the configured value.")

        transport.auth_password(
            cfg.remote_backup_username,
            cfg.remote_backup_password,
            fallback=False,
        )
        if not transport.is_authenticated():
            raise RuntimeError("SFTP server rejected the configured credentials.")

        sftp = paramiko.SFTPClient.from_transport(transport)
        try:
            remote_path = posixpath.join(
                cfg.remote_backup_path.rstrip("/") or "/",
                backup_path.name,
            )
            sftp.put(str(backup_path), remote_path, confirm=True)
            if sftp.stat(remote_path).st_size != backup_path.stat().st_size:
                raise RuntimeError("SFTP upload size does not match the server backup.")

            cutoff = timezone.now().timestamp() - max(1, cfg.retention_days) * 86400
            remote_dir = posixpath.dirname(remote_path) or "/"
            for entry in sftp.listdir_attr(remote_dir):
                if (
                    entry.filename.startswith("cloudpanel-")
                    and entry.filename.endswith(".sql.gz")
                    and entry.st_mtime
                    and entry.st_mtime < cutoff
                ):
                    sftp.remove(posixpath.join(remote_dir, entry.filename))
        finally:
            sftp.close()
    finally:
        transport.close()


def _upload_ftp_backup(cfg: SystemSettings, backup_path: Path) -> None:
    if cfg.ftp_use_tls:
        ftp = ftplib.FTP_TLS(context=ssl.create_default_context(), timeout=30)
    else:
        ftp = ftplib.FTP(timeout=30)
    try:
        ftp.connect(
            cfg.remote_backup_host,
            cfg.remote_backup_port,
            timeout=30,
        )
        ftp.login(cfg.remote_backup_username, cfg.remote_backup_password)
        if cfg.ftp_use_tls:
            ftp.prot_p()
        ftp.cwd(cfg.remote_backup_path)
        with backup_path.open("rb") as source:
            ftp.storbinary(f"STOR {backup_path.name}", source)
        ftp.quit()
    except Exception:
        ftp.close()
        raise


def _upload_remote_backup(cfg: SystemSettings, backup_path: Path) -> None:
    if cfg.remote_backup_protocol == "SFTP":
        _upload_sftp_backup(cfg, backup_path)
    elif cfg.remote_backup_protocol == "FTP":
        _upload_ftp_backup(cfg, backup_path)
    else:
        raise RuntimeError("Unsupported remote backup protocol.")


@shared_task(name="celery_tasks.database_tasks.check_database_backup_schedule")
def check_database_backup_schedule() -> None:
    """
    Deprecated periodic task handler preserved for backwards compatibility and clean migration.
    Purges any stale periodic task entry from the database and discards residual queue messages.
    """
    log.warning(
        "Received obsolete periodic task 'celery_tasks.database_tasks.check_database_backup_schedule'. "
        "Purging legacy periodic tasks."
    )
    try:
        from apps.settings.backup import cleanup_legacy_database_backup_tasks

        cleanup_legacy_database_backup_tasks()
    except Exception as exc:
        log.warning("Could not purge legacy periodic tasks: %s", exc)


@shared_task(
    name="celery_tasks.database_tasks.run_database_backup",
    bind=True,
    time_limit=21600,
    soft_time_limit=21000,
)
def run_database_backup(self, automatic: bool = False) -> dict:
    if not cache.add(BACKUP_LOCK_KEY, self.request.id or "running", timeout=6 * 60 * 60):
        raise RuntimeError("A database backup is already running.")

    backup_dir = Path(os.environ.get("DATABASE_BACKUP_DIR", "/app/backups"))
    stamp = timezone.now().strftime("%Y%m%dT%H%M%SZ")
    final_path = backup_dir / f"cloudpanel-{stamp}.sql.gz"
    raw_path = None
    backup_created = False
    try:
        backup_dir.mkdir(parents=True, exist_ok=True)
        executable = shutil.which("mysqldump")
        if not executable:
            raise RuntimeError("mysqldump is not installed in the backend image.")
        db_name = os.environ.get("DB_NAME", "")
        db_user = os.environ.get("DB_USER", "")
        db_host = os.environ.get("DB_HOST", "db")
        db_port = os.environ.get("DB_PORT", "3306")
        db_password = os.environ.get("DB_PASSWORD", "")
        if not db_name or not db_user:
            raise RuntimeError("Database name and user must be configured before backups can run.")

        with tempfile.NamedTemporaryFile(prefix="cloudpanel-backup-", suffix=".sql", dir=backup_dir, delete=False) as raw_file:
            raw_path = Path(raw_file.name)
            process = subprocess.run(
                [
                    executable,
                    "--single-transaction",
                    "--routines",
                    "--triggers",
                    "--events",
                    "--host", db_host,
                    "--port", db_port,
                    "--user", db_user,
                    db_name,
                ],
                stdout=raw_file,
                stderr=subprocess.PIPE,
                env={**os.environ, "MYSQL_PWD": db_password},
                check=False,
                timeout=6 * 60 * 60,
            )
        if process.returncode:
            message = process.stderr.decode("utf-8", errors="replace")[-2000:]
            raise RuntimeError(f"mysqldump failed with exit code {process.returncode}: {message}")
        if raw_path.stat().st_size == 0:
            raise RuntimeError("mysqldump produced an empty backup file.")

        with raw_path.open("rb") as source, gzip.open(final_path, "wb", compresslevel=6) as target:
            shutil.copyfileobj(source, target)

        backup_created = True
        cfg = SystemSettings.load()
        backup_at = timezone.now()
        cfg.last_server_backup_at = backup_at
        cfg.last_backup_at = backup_at
        cfg.save(
            update_fields=[
                "last_server_backup_at",
                "last_backup_at",
                "updated_at",
            ]
        )
        if cfg.remote_backup_enabled:
            _upload_remote_backup(cfg, final_path)
            cfg.last_remote_backup_at = timezone.now()
            cfg.last_backup_at = cfg.last_remote_backup_at
            cfg.save(
                update_fields=[
                    "last_remote_backup_at",
                    "last_backup_at",
                    "updated_at",
                ]
            )

        cutoff = timezone.now() - timedelta(days=max(1, cfg.retention_days))
        for old_backup in backup_dir.glob("cloudpanel-*.sql.gz"):
            if old_backup != final_path and old_backup.stat().st_mtime < cutoff.timestamp():
                old_backup.unlink(missing_ok=True)

        log.info(
            "Database backup completed: %s (automatic=%s, remote=%s)",
            final_path.name,
            automatic,
            cfg.remote_backup_protocol if cfg.remote_backup_enabled else "disabled",
        )
        return {
            "file": final_path.name,
            "last_backup_at": cfg.last_backup_at.isoformat(),
            "last_server_backup_at": cfg.last_server_backup_at.isoformat(),
            "last_remote_backup_at": (
                cfg.last_remote_backup_at.isoformat()
                if cfg.last_remote_backup_at
                else None
            ),
            "remote_uploaded": cfg.remote_backup_enabled,
            "remote_protocol": (
                cfg.remote_backup_protocol if cfg.remote_backup_enabled else None
            ),
        }
    except Exception:
        if not backup_created:
            final_path.unlink(missing_ok=True)
        log.exception("Database backup failed (automatic=%s)", automatic)
        raise
    finally:
        if raw_path:
            raw_path.unlink(missing_ok=True)
        cache.delete(BACKUP_LOCK_KEY)
