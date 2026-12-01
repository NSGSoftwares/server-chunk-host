from django.urls import path

from server.realtime import DashboardUpdatesConsumer

websocket_urlpatterns = [
    path("ws/updates/", DashboardUpdatesConsumer.as_asgi()),
]
