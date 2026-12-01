"""Publish small invalidation events after dashboard records commit."""

from asgiref.sync import async_to_sync
from channels.layers import get_channel_layer
from django.db import transaction
from django.db.models.signals import post_delete, post_save


RESOURCE_BY_APP = {
    "authentication": "rbac",
    "users": "users",
    "servers": "servers",
    "monitoring": "metrics",
    "commands": "commands",
    "rbac": "rbac",
    "subscriptions": "subscriptions",
    "alerts": "alerts",
    "tickets": "tickets",
    "notices": "notices",
    "reports": "reports",
    "audit": "audit",
    "settings": "settings",
    "privileges": "privileges",
    "billing": "billing",
}


def _publish(sender, instance, **kwargs):
    # Django model signals pass the model class as ``sender`` and the saved
    # row as ``instance``. Keep both in the signature so post_save/post_delete
    # dispatch can call this receiver without raising during normal saves.
    resource = RESOURCE_BY_APP.get(sender._meta.app_label)
    if resource is None:
        return

    def send_event():
        layer = get_channel_layer()
        if layer is None:
            return
        async_to_sync(layer.group_send)(
            "dashboard_updates",
            {"type": "dashboard.change", "resource": resource},
        )

    transaction.on_commit(send_event)


post_save.connect(_publish, dispatch_uid="dashboard_realtime_post_save", weak=False)
post_delete.connect(_publish, dispatch_uid="dashboard_realtime_post_delete", weak=False)
