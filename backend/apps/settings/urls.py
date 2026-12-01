from django.urls import path
from . import views

urlpatterns = [
    path("public/", views.public_settings_view, name="settings-public"),
    path("pricing/", views.pricing_view, name="settings-pricing"),
    path("pricing/quote/", views.pricing_quote_view, name="settings-pricing-quote"),
    path("payments/", views.payment_settings_view, name="settings-payments"),
    path("payment-info/", views.payment_info_view, name="settings-payment-info"),
    path("whatsapp/", views.whatsapp_view, name="settings-whatsapp"),
    path("whatsapp/test/", views.whatsapp_test_view, name="settings-whatsapp-test"),
    path("smtp/", views.smtp_view, name="settings-smtp"),
    path("smtp/test/", views.smtp_test_view, name="settings-smtp-test"),
    path("security/", views.security_view, name="settings-security"),
    path("alerts/", views.alerts_view, name="settings-alerts"),
    path("database/", views.database_view, name="settings-database"),
    path("database/backup/", views.database_backup_view, name="settings-backup"),
    path("database/backup/<str:task_id>/", views.database_backup_status_view, name="settings-backup-status"),
    path("database/local-backup/", views.database_local_backup_view, name="settings-local-backup"),
    path("database/user-import/mapping/", views.database_user_import_mapping_view, name="settings-user-import-mapping"),
    path("database/user-import/preview/", views.database_user_import_preview_view, name="settings-user-import-preview"),
    path("database/user-import/", views.database_user_import_view, name="settings-user-import"),
    path("database/user-import/template/", views.database_user_import_template_view, name="settings-user-import-template"),
    path("rental/", views.rental_settings_view, name="settings-rental"),
]
