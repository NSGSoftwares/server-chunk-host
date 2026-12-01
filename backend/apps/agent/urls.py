from django.urls import path
from . import views
from . import heartbeat

urlpatterns = [
    path("download/", views.download_page, name="agent-download-page"),
    path("setup.exe", views.setup_exe, name="agent-setup-exe"),
    path("config/<uuid:server_id>/", views.agent_config, name="agent-config"),
    path("install.ps1", views.install_script, name="agent-install-script"),
]

heartbeat_urlpatterns = [
    path("heartbeat/", heartbeat.agent_heartbeat, name="agent-heartbeat"),
    path("commands/poll/", heartbeat.poll_agent_command, name="agent-command-poll"),
    path("commands/complete/", heartbeat.complete_agent_command, name="agent-command-complete"),
]