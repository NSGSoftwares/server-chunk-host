from django.urls            import include, path
from rest_framework.routers import DefaultRouter

from .views import PrivilegeViewSet

router = DefaultRouter()
router.register(r"", PrivilegeViewSet, basename="privilege")

urlpatterns = [path("", include(router.urls))]