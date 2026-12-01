from django.urls            import include, path
from rest_framework.routers import DefaultRouter

from .views import AgentCommandViewSet

router = DefaultRouter()
router.register(r"", AgentCommandViewSet, basename="command")

urlpatterns = [path("", include(router.urls))]