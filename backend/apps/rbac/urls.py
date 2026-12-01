from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .views import (
    EmployeeViewSet, PartnerViewSet, ResellerViewSet,
    PrivilegeGroupViewSet, MasterAccountViewSet,
    privilege_catalog, my_privileges,
)

router = DefaultRouter()
router.register(r"employees", EmployeeViewSet, basename="employee")
router.register(r"partners", PartnerViewSet, basename="partner")
router.register(r"resellers", ResellerViewSet, basename="reseller")
router.register(r"privilege-groups", PrivilegeGroupViewSet, basename="privilege-groups")
router.register(r"accounts", MasterAccountViewSet, basename="accounts")

urlpatterns = [
    path("catalog/", privilege_catalog, name="privilege-catalog"),
    path("me/privileges/", my_privileges, name="my-privileges"),
    path("", include(router.urls)),
]