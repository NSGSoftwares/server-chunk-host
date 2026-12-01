import uuid
from django.db import models
from django.contrib.auth import get_user_model

User = get_user_model()

class Report(models.Model):
    class ReportType(models.TextChoices):
        BILLING = "BILLING", "Billing"
        USAGE = "USAGE", "Usage"
        AUDIT = "AUDIT", "Audit"
        USERS = "USERS", "Users"

    class ReportStatus(models.TextChoices):
        READY = "READY", "Ready"
        GENERATING = "GENERATING", "Generating"
        FAILED = "FAILED", "Failed"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    title = models.CharField(max_length=255)
    report_type = models.CharField(max_length=20, choices=ReportType.choices, default=ReportType.USAGE)
    date_from = models.DateField()
    date_to = models.DateField()
    status = models.CharField(max_length=20, choices=ReportStatus.choices, default=ReportStatus.GENERATING)
    file = models.FileField(upload_to="reports/", null=True, blank=True)
    created_by = models.ForeignKey(User, on_delete=models.CASCADE, related_name="reports")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return self.title