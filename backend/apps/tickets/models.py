import uuid
from django.db import models
from django.conf import settings

class Ticket(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    subject = models.CharField(max_length=255)
    description = models.TextField()
    status = models.CharField(max_length=20, default="OPEN") # OPEN, IN_PROGRESS, RESOLVED, CLOSED
    priority = models.CharField(max_length=20, default="NORMAL") # LOW, NORMAL, HIGH, URGENT
    customer_phone = models.CharField(max_length=32, blank=True, default="")
    customer_name = models.CharField(max_length=255, blank=True, default="")
    account_type = models.CharField(max_length=20, blank=True, default="")
    server_name = models.CharField(max_length=255, blank=True, default="")
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="tickets")
    cloud_user = models.ForeignKey("users.CloudUser", on_delete=models.SET_NULL, null=True, blank=True, related_name="tickets")
    external_token_id = models.CharField(max_length=64, blank=True, default="")
    owner_partner = models.ForeignKey("rbac.Partner", on_delete=models.SET_NULL, null=True, blank=True, related_name="tickets")
    owner_reseller = models.ForeignKey("rbac.Reseller", on_delete=models.SET_NULL, null=True, blank=True, related_name="tickets")
    assigned_to = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="assigned_tickets")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

class TicketMessage(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    ticket = models.ForeignKey(Ticket, on_delete=models.CASCADE, related_name="messages")
    sender = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE)
    message = models.TextField()
    is_staff = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)
