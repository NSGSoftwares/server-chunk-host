"""Authenticated WebSocket delivery for committed dashboard changes."""

from channels.db import database_sync_to_async
from channels.generic.websocket import AsyncJsonWebsocketConsumer
from django.contrib.auth import get_user_model
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.tokens import AccessToken


@database_sync_to_async
def _user_from_token(raw_token):
    try:
        token = AccessToken(raw_token)
        user_id = token.get("user_id")
        if user_id is None:
            return None
        return get_user_model().objects.filter(pk=user_id, is_active=True).first()
    except (TokenError, TypeError, ValueError):
        return None


class JWTSubprotocolAuthMiddleware:
    """Authenticate browser WebSockets using a short-lived JWT access token."""

    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        protocols = next(
            (value for name, value in scope.get("headers", []) if name == b"sec-websocket-protocol"),
            b"",
        ).decode("ascii", errors="ignore").split(",")
        bearer_protocol = next((value.strip() for value in protocols if value.strip().startswith("bearer.")), None)
        raw_token = bearer_protocol.removeprefix("bearer.") if bearer_protocol else None
        user = await _user_from_token(raw_token) if raw_token else None
        return await self.app({**scope, "user": user}, receive, send)


class DashboardUpdatesConsumer(AsyncJsonWebsocketConsumer):
    group_name = "dashboard_updates"

    async def connect(self):
        user = self.scope.get("user")
        if user is None or not user.is_authenticated:
            await self.close(code=4401)
            return

        await self.channel_layer.group_add(self.group_name, self.channel_name)
        await self.accept(subprotocol="cloudpanel")
        await self.send_json({"type": "connected"})

    async def disconnect(self, close_code):
        if self.channel_layer:
            await self.channel_layer.group_discard(self.group_name, self.channel_name)

    async def dashboard_change(self, event):
        await self.send_json({"type": "data_changed", "resource": event["resource"]})
