"""
URL configuration for server project.

The `urlpatterns` list routes URLs to views. For more information please see:
    https://docs.djangoproject.com/en/6.1/topics/http/urls/
Examples:
Function views
    1. Add an import:  from my_app import views
    2. Add a URL to urlpatterns:  path('', views.home, name='home')
Class-based views
    1. Add an import:  from other_app.views import Home
    2. Add a URL to urlpatterns:  path('', Home.as_view(), name='home')
Including another URLconf
    1. Import the include() function: from django.urls import include, path
    2. Add a URL to urlpatterns:  path('blog/', include('blog.urls'))
"""
from django.contrib import admin
from django.urls import include, path
from drf_spectacular.views import SpectacularAPIView, SpectacularSwaggerView
from apps.agent.urls import heartbeat_urlpatterns
from server.health import healthz

api_v1 = [
    path("auth/",          include("apps.authentication.urls")),
    path("rbac/",          include("apps.rbac.urls")),
    path("users/",         include("apps.users.urls")),
    path("subscriptions/", include("apps.subscriptions.urls")),
    path("privileges/",    include("apps.privileges.urls")),
    path("commands/",      include("apps.commands.urls")),
    path("monitoring/",    include("apps.monitoring.urls")),
    path("servers/",       include("apps.servers.urls")),
    path("reports/",       include("apps.reports.urls")),
    path("alerts/",        include("apps.alerts.urls")),
    path("audit/",         include("apps.audit.urls")),
    path("settings/",      include("apps.settings.urls")),
    path("billing/",       include("apps.billing.urls")),
    path("tickets/",       include("apps.tickets.urls")),
    path("notices/",       include("apps.notices.urls")),
    path("agent/",         include((heartbeat_urlpatterns, "agent_api"))),
]

urlpatterns = [
    path("django-admin/", admin.site.urls),
    path("healthz", healthz, name="healthz"),
    path("api/v1/",     include(api_v1)),
    path("api/schema/", SpectacularAPIView.as_view(),   name="schema"),
    path("api/docs/",   SpectacularSwaggerView.as_view(url_name="schema"), name="swagger"),

    # Agent distribution endpoints (NOT under /api — public downloads)
    path("agent/",      include("apps.agent.urls")),
]
