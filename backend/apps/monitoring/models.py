import uuid

from django.db import models


class ServerMetric(models.Model):
    id                 = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    timestamp          = models.DateTimeField(auto_now_add=True, db_index=True)

    server             = models.ForeignKey('servers.Server', on_delete=models.CASCADE, related_name='metrics', null=True, blank=True)
    cpu_percent        = models.FloatField()
    ram_total_gb       = models.FloatField()
    ram_used_gb        = models.FloatField()
    ram_percent        = models.FloatField()
    disk_total_gb      = models.FloatField()
    disk_used_gb       = models.FloatField()
    disk_percent       = models.FloatField()
    net_in_mbps        = models.FloatField(default=0)
    net_out_mbps       = models.FloatField(default=0)
    active_connections = models.PositiveIntegerField(default=0)
    uptime_seconds     = models.BigIntegerField(default=0)

    class Meta:
        db_table = "server_metrics"
        ordering = ["-timestamp"]
        indexes  = [models.Index(fields=["-timestamp"])]

    def __str__(self) -> str:
        return f"Metric @ {self.timestamp:%Y-%m-%d %H:%M}"