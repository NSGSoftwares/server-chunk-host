from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .views import AssignRentalView, AssignVmView, SubscriptionViewSet

router = DefaultRouter()
router.register(r"", SubscriptionViewSet, basename="subscription")

urlpatterns = [
    # Static endpoints must come before router include
    path("assign-vm/", AssignVmView.as_view(), name="assign-vm"),
    path("assign-rental/", AssignRentalView.as_view(), name="assign-rental"),
    path("", include(router.urls)),
]