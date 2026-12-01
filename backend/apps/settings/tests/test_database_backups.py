import os
import sys
import tempfile
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import Mock, patch

from django.test import SimpleTestCase
from rest_framework.test import APIRequestFactory, force_authenticate

from apps.settings.backup import (
    cleanup_legacy_database_backup_tasks,
    sync_database_backup_schedule,
)
from apps.settings.models import SystemSettings
from apps.settings.serializers import DatabaseSettingsSerializer
from apps.settings.views import database_local_backup_view
from celery_tasks.database_tasks import (
    _sftp_fingerprint,
    _upload_ftp_backup,
    _upload_sftp_backup,
    check_database_backup_schedule,
    run_database_backup,
)


class DatabaseBackupSettingsTests(SimpleTestCase):
    @patch("apps.settings.backup.PeriodicTask.objects.update_or_create")
    @patch("apps.settings.backup.CrontabSchedule.objects.get_or_create")
    def test_weekly_schedule_is_written_as_a_database_crontab(
        self, get_schedule, update_task
    ):
        schedule = object()
        get_schedule.return_value = (schedule, False)
        settings = SimpleNamespace(
            auto_backup_enabled=True,
            auto_backup_hour=3,
            auto_backup_frequency="WEEKLY",
            auto_backup_weekday=2,
            auto_backup_month_day=1,
        )

        sync_database_backup_schedule(settings)

        schedule_options = get_schedule.call_args.kwargs
        self.assertEqual(schedule_options["hour"], "3")
        self.assertEqual(schedule_options["day_of_week"], "wed")
        self.assertEqual(schedule_options["day_of_month"], "*")
        self.assertEqual(update_task.call_args.kwargs["defaults"]["crontab"], schedule)

    @patch("apps.settings.backup.PeriodicTask.objects.filter")
    def test_disabled_schedule_removes_the_database_periodic_task(self, filter_tasks):
        settings = SimpleNamespace(auto_backup_enabled=False)

        sync_database_backup_schedule(settings)

        filter_tasks.assert_any_call(name="Scheduled database backup")
        self.assertGreaterEqual(filter_tasks.return_value.delete.call_count, 1)

    @patch("apps.settings.backup.PeriodicTask.objects.filter")
    def test_cleanup_legacy_database_backup_tasks_removes_obsolete_tasks(
        self, filter_tasks
    ):
        cleanup_legacy_database_backup_tasks()

        filter_tasks.assert_any_call(name__in=("check-database-backup-schedule",))
        filter_tasks.assert_any_call(
            task__in=("celery_tasks.database_tasks.check_database_backup_schedule",)
        )
        self.assertEqual(filter_tasks.return_value.delete.call_count, 2)

    @patch("apps.settings.backup.cleanup_legacy_database_backup_tasks")
    def test_legacy_check_database_backup_schedule_task_calls_cleanup(
        self, mock_cleanup
    ):
        check_database_backup_schedule()
        mock_cleanup.assert_called_once()

    def test_enabled_sftp_requires_credentials_and_host_key_pin(self):
        serializer = DatabaseSettingsSerializer(
            data={
                "remote_backup_enabled": True,
                "remote_backup_protocol": "SFTP",
                "remote_backup_host": "backup.example.com",
                "remote_backup_port": 22,
                "remote_backup_username": "backup-user",
                "remote_backup_path": "/backups",
            },
            partial=True,
        )

        self.assertFalse(serializer.is_valid())
        self.assertIn("remote_backup_password", serializer.errors)
        self.assertIn("sftp_host_key_fingerprint", serializer.errors)

    def test_ftp_backup_does_not_require_an_sftp_host_key(self):
        serializer = DatabaseSettingsSerializer(
            data={
                "remote_backup_enabled": True,
                "remote_backup_protocol": "FTP",
                "remote_backup_host": "ftp.example.com",
                "remote_backup_port": 21,
                "remote_backup_username": "backup-user",
                "remote_backup_password": "secret",
                "remote_backup_path": "/backups",
                "ftp_use_tls": True,
            },
            partial=True,
        )

        self.assertTrue(serializer.is_valid(), serializer.errors)

    def test_sftp_password_is_not_returned_by_settings_api(self):
        settings = SystemSettings(remote_backup_password="secret")

        payload = DatabaseSettingsSerializer(settings).data

        self.assertNotIn("remote_backup_password", payload)
        self.assertTrue(payload["remote_backup_password_configured"])

    def test_blank_password_keeps_existing_sftp_credential(self):
        settings = SystemSettings(
            remote_backup_enabled=True,
            remote_backup_protocol="SFTP",
            remote_backup_host="backup.example.com",
            remote_backup_username="backup-user",
            remote_backup_password="saved-password",
            sftp_host_key_fingerprint=f"SHA256:{'A' * 43}",
        )
        serializer = DatabaseSettingsSerializer(
            settings,
            data={"remote_backup_password": ""},
            partial=True,
        )

        self.assertTrue(serializer.is_valid(), serializer.errors)

    def test_sftp_fingerprint_uses_openssh_sha256_format(self):
        key = SimpleNamespace(asbytes=lambda: b"host public key")

        self.assertRegex(_sftp_fingerprint(key), r"^SHA256:[A-Za-z0-9+/]{43}$")

    @patch("apps.settings.views.SystemSettings.load")
    @patch("apps.settings.views._has_settings_privilege", return_value=True)
    @patch("apps.settings.views.call_command")
    def test_local_backup_returns_json_and_updates_its_timestamp(
        self, call_dumpdata, _privilege, load_settings
    ):
        call_dumpdata.side_effect = lambda *args, **kwargs: kwargs["stdout"].write("[]")
        settings = Mock()
        load_settings.return_value = settings
        request = APIRequestFactory().get("/settings/database/local-backup/")
        force_authenticate(request, user=SimpleNamespace(is_authenticated=True))

        response = database_local_backup_view(request)
        self.addCleanup(response.close)

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response["Content-Type"], "application/json")
        self.assertIn("attachment; filename=", response["Content-Disposition"])
        self.assertEqual(b"".join(response.streaming_content), b"[]")
        self.assertIsNotNone(settings.last_local_backup_at)
        self.assertEqual(settings.last_backup_at, settings.last_local_backup_at)
        settings.save.assert_called_once_with(
            update_fields=["last_local_backup_at", "last_backup_at", "updated_at"]
        )

    @patch("apps.settings.views.SystemSettings.load")
    @patch("apps.settings.views._has_settings_privilege", return_value=True)
    @patch("apps.settings.views._create_access_database")
    @patch("apps.settings.views.call_command")
    def test_local_backup_returns_access_file_and_updates_its_timestamp(
        self, call_dumpdata, create_access, _privilege, load_settings
    ):
        call_dumpdata.side_effect = lambda *args, **kwargs: kwargs["stdout"].write("[]")
        create_access.side_effect = lambda _json_path, access_path: access_path.write_bytes(
            b"Microsoft Access database"
        )
        settings = Mock()
        load_settings.return_value = settings
        request = APIRequestFactory().get(
            "/settings/database/local-backup/?export_format=accdb"
        )
        force_authenticate(request, user=SimpleNamespace(is_authenticated=True))

        response = database_local_backup_view(request)
        self.addCleanup(response.close)

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response["Content-Type"], "application/vnd.ms-access")
        self.assertIn(".accdb", response["Content-Disposition"])
        self.assertEqual(
            b"".join(response.streaming_content), b"Microsoft Access database"
        )
        self.assertIsNotNone(settings.last_local_backup_at)
        self.assertEqual(settings.last_backup_at, settings.last_local_backup_at)

    @patch("apps.settings.views._has_settings_privilege", return_value=True)
    @patch("apps.settings.views.call_command")
    def test_local_backup_rejects_unknown_export_format(
        self, call_dumpdata, _privilege
    ):
        request = APIRequestFactory().get(
            "/settings/database/local-backup/?export_format=csv"
        )
        force_authenticate(request, user=SimpleNamespace(is_authenticated=True))

        response = database_local_backup_view(request)

        self.assertEqual(response.status_code, 400)
        call_dumpdata.assert_not_called()

    def test_sftp_fingerprint_mismatch_prevents_password_authentication(self):
        transport = Mock()
        transport.get_remote_server_key.return_value = SimpleNamespace(
            asbytes=lambda: b"untrusted host key"
        )
        fake_paramiko = SimpleNamespace(Transport=Mock(return_value=transport))
        with patch.dict(sys.modules, {"paramiko": fake_paramiko}):
            settings = SimpleNamespace(
                remote_backup_host="backup.example.com",
                remote_backup_port=22,
                sftp_host_key_fingerprint=f"SHA256:{'A' * 43}",
            )
            with self.assertRaisesMessage(RuntimeError, "fingerprint does not match"):
                _upload_sftp_backup(settings, Path("backup.sql.gz"))

        transport.auth_password.assert_not_called()
        transport.close.assert_called_once()

    def test_sftp_upload_uses_the_configured_remote_directory(self):
        key = SimpleNamespace(asbytes=lambda: b"trusted host key")
        sftp = Mock()
        transport = Mock()
        transport.get_remote_server_key.return_value = key
        transport.is_authenticated.return_value = True
        fake_paramiko = SimpleNamespace(
            Transport=Mock(return_value=transport),
            SFTPClient=SimpleNamespace(from_transport=Mock(return_value=sftp)),
        )
        with tempfile.TemporaryDirectory() as directory:
            backup = Path(directory) / "cloudpanel-test.sql.gz"
            backup.write_bytes(b"backup")
            sftp.stat.return_value = SimpleNamespace(st_size=backup.stat().st_size)
            sftp.listdir_attr.return_value = []
            settings = SimpleNamespace(
                remote_backup_host="backup.example.com",
                remote_backup_port=22,
                sftp_host_key_fingerprint=_sftp_fingerprint(key),
                remote_backup_username="backup-user",
                remote_backup_password="secret",
                remote_backup_path="/backups",
                retention_days=14,
            )
            with patch.dict(sys.modules, {"paramiko": fake_paramiko}):
                _upload_sftp_backup(settings, backup)

        sftp.put.assert_called_once_with(
            str(backup),
            "/backups/cloudpanel-test.sql.gz",
            confirm=True,
        )
        transport.auth_password.assert_called_once_with(
            "backup-user", "secret", fallback=False
        )
        sftp.close.assert_called_once()
        transport.close.assert_called_once()

    @patch("celery_tasks.database_tasks.ftplib.FTP_TLS")
    def test_ftp_backup_uses_tls_and_the_selected_directory(self, ftp_tls_class):
        ftp = ftp_tls_class.return_value
        with tempfile.TemporaryDirectory() as directory:
            backup = Path(directory) / "cloudpanel-test.sql.gz"
            backup.write_bytes(b"backup")
            settings = SimpleNamespace(
                ftp_use_tls=True,
                remote_backup_host="ftp.example.com",
                remote_backup_port=21,
                remote_backup_username="backup-user",
                remote_backup_password="secret",
                remote_backup_path="/backups",
            )

            _upload_ftp_backup(settings, backup)

        ftp.connect.assert_called_once_with(
            "ftp.example.com", 21, timeout=30
        )
        ftp.login.assert_called_once_with("backup-user", "secret")
        ftp.prot_p.assert_called_once()
        ftp.cwd.assert_called_once_with("/backups")
        self.assertEqual(ftp.storbinary.call_args.args[0], "STOR cloudpanel-test.sql.gz")
        ftp.quit.assert_called_once()

    def test_server_backup_updates_server_and_remote_timestamps(self):
        with tempfile.TemporaryDirectory() as directory:
            settings = Mock(
                remote_backup_enabled=True,
                remote_backup_protocol="FTP",
                retention_days=14,
            )

            def write_dump(*args, **kwargs):
                kwargs["stdout"].write(b"sql dump")
                return SimpleNamespace(returncode=0, stderr=b"")

            with (
                patch.dict(
                    os.environ,
                    {
                        "DATABASE_BACKUP_DIR": directory,
                        "DB_NAME": "test-db",
                        "DB_USER": "test-user",
                        "DB_PASSWORD": "test-password",
                    },
                ),
                patch("celery_tasks.database_tasks.cache.add", return_value=True),
                patch("celery_tasks.database_tasks.cache.delete"),
                patch("celery_tasks.database_tasks.shutil.which", return_value="mysqldump"),
                patch("celery_tasks.database_tasks.subprocess.run", side_effect=write_dump),
                patch("celery_tasks.database_tasks.SystemSettings.load", return_value=settings),
                patch("celery_tasks.database_tasks._upload_remote_backup") as upload,
            ):
                result = run_database_backup.run(automatic=False)

        upload.assert_called_once()
        self.assertIsNotNone(settings.last_server_backup_at)
        self.assertIsNotNone(settings.last_remote_backup_at)
        self.assertEqual(settings.last_backup_at, settings.last_remote_backup_at)
        self.assertTrue(result["remote_uploaded"])
        self.assertEqual(result["remote_protocol"], "FTP")
