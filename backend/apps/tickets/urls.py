from django.urls import path, include
from rest_framework.routers import DefaultRouter
from .views import PortalTicketStatusView, TicketViewSet

router = DefaultRouter()
router.register(r'', TicketViewSet, basename='ticket')

urlpatterns = [
    path('integration/status/', PortalTicketStatusView.as_view(), name='portal-ticket-status'),
    path('', include(router.urls)),
]
