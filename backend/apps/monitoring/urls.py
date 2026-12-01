# apps/monitoring/urls.py
from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .views import ServerMetricViewSet, current_metrics_view, list_agents_view

router = DefaultRouter()
router.register(r"", ServerMetricViewSet, basename="metric")

urlpatterns = [
    path("current/", current_metrics_view, name="current-metrics"),
    path("agents/", list_agents_view, name="monitoring-agents"),
    path("", include(router.urls)),
]