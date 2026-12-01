from django.urls            import include, path
from rest_framework.routers import DefaultRouter

from .views import CloudUserViewSet, cloud_user_dashboard_view

router = DefaultRouter()
router.register(r"", CloudUserViewSet, basename="user")

urlpatterns = [
    path("me/dashboard/", cloud_user_dashboard_view, name="cloud-user-dashboard"),
    path("", include(router.urls)),
]
