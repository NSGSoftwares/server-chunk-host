import logging
from datetime import timedelta
from django.utils import timezone
from rest_framework import permissions, status, viewsets
from rest_framework.decorators import action, api_view, permission_classes
from rest_framework.response import Response
from rest_framework.views import APIView
from apps.rbac.constants import Privilege
from apps.rbac.permissions import HasAnyPrivilege

from .models import ServerMetric
from .serializers import ServerMetricSerializer

log = logging.getLogger(__name__)


def _can_view_metrics(user):
    if not user or not getattr(user, "is_authenticated", False):
        return False
    if (getattr(user, "is_super_admin", False)
            or getattr(user, "is_superuser", False)
            or getattr(user, "role", "") == "SUPER_ADMIN"):
        return True
    return (
        getattr(user, "role", "") == "EMPLOYEE"
        and getattr(user, "employer_type", "") == "SYSTEM"
        and hasattr(user, "has_privilege")
        and user.has_privilege(Privilege.VIEW_SERVER_METRICS)
    )


# ─── Helper Functions ────────────────────────────────────────────────────────
def _filter_metrics_queryset(qs, server_id=None, period=None):
    """
    Applies server_id and period filtering to a ServerMetric QuerySet.
    """
    if server_id and server_id.lower() != "all":
        # Support both direct ForeignKey field or raw server_id / host string
        if hasattr(ServerMetric, "server"):
            qs = qs.filter(server_id=server_id)
        else:
            qs = qs.filter(host_name=server_id)

    if period:
        now = timezone.now()
        period_map = {
            "1h": timedelta(hours=1),
            "24h": timedelta(hours=24),
            "7d": timedelta(days=7),
            "30d": timedelta(days=30),
        }
        delta = period_map.get(period.lower(), timedelta(hours=24))
        qs = qs.filter(timestamp__gte=now - delta)

    return qs


# ─── ViewSet (Router-based endpoint mapping) ─────────────────────────────────
class ServerMetricViewSet(viewsets.ReadOnlyModelViewSet):
    """
    API endpoint for server metrics monitoring.
    Supports filtering by ?server_id=<UUID> and ?period=1h|24h|7d|30d
    """
    queryset = ServerMetric.objects.order_by("-timestamp")
    serializer_class = ServerMetricSerializer

    def get_permissions(self):
        self.required_privilege = Privilege.VIEW_SERVER_METRICS
        self.required_partner_privilege = None
        self.allow_reseller = False
        return [HasAnyPrivilege()]

    def get_queryset(self):
        qs = super().get_queryset()
        server_id = self.request.query_params.get("server_id") or self.request.query_params.get("serverId")
        return _filter_metrics_queryset(qs, server_id=server_id)

    @action(detail=False, methods=["get"])
    def current(self, request):
        """
        GET /api/v1/monitoring/current/?server_id=<uuid>
        Returns the latest metrics snapshot for the selected server (or latest global).
        """
        latest = self.get_queryset().first()
        if not latest:
            return Response(None, status=status.HTTP_200_OK)
        return Response(self.get_serializer(latest).data, status=status.HTTP_200_OK)

    @action(detail=False, methods=["get"])
    def history(self, request):
        """
        GET /api/v1/monitoring/history/?period=24h&server_id=<uuid>
        Returns chronological historical metric points for performance charting.
        """
        period = request.query_params.get("period", "24h")
        server_id = request.query_params.get("server_id") or request.query_params.get("serverId")
        
        qs = ServerMetric.objects.order_by("timestamp")
        qs = _filter_metrics_queryset(qs, server_id=server_id, period=period)
        
        # Limit max points to prevent browser chart lag on 30d queries
        metrics = qs[:1000]
        return Response(self.get_serializer(metrics, many=True).data, status=status.HTTP_200_OK)

    @action(detail=False, methods=["get"])
    def summary(self, request):
        """
        GET /api/v1/monitoring/summary/?server_id=<uuid>
        Returns summary utilization stats for the selected server.
        """
        latest = self.get_queryset().first()
        if not latest:
            return Response({}, status=status.HTTP_200_OK)
        return Response(self.get_serializer(latest).data, status=status.HTTP_200_OK)


# ─── Class-Based APIViews (Direct URL mapping support) ──────────────────────
class CurrentMetricsView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        if not _can_view_metrics(request.user):
            return Response({"detail": "You do not have permission to view server metrics."}, status=status.HTTP_403_FORBIDDEN)
        server_id = request.query_params.get("server_id") or request.query_params.get("serverId")
        qs = ServerMetric.objects.order_by("-timestamp")
        qs = _filter_metrics_queryset(qs, server_id=server_id)
        
        latest = qs.first()
        if not latest:
            return Response(None, status=status.HTTP_200_OK)
        return Response(ServerMetricSerializer(latest).data, status=status.HTTP_200_OK)


class HistoryMetricsView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        if not _can_view_metrics(request.user):
            return Response({"detail": "You do not have permission to view server metrics."}, status=status.HTTP_403_FORBIDDEN)
        period = request.query_params.get("period", "24h")
        server_id = request.query_params.get("server_id") or request.query_params.get("serverId")
        
        qs = ServerMetric.objects.order_by("timestamp")
        qs = _filter_metrics_queryset(qs, server_id=server_id, period=period)
        
        metrics = qs[:1000]
        return Response(ServerMetricSerializer(metrics, many=True).data, status=status.HTTP_200_OK)


# ─── Legacy Standalone Function Views ────────────────────────────────────────
@api_view(["GET"])
@permission_classes([permissions.IsAuthenticated])
def current_metrics_view(request):
    if not _can_view_metrics(request.user):
        return Response({"detail": "You do not have permission to view server metrics."}, status=status.HTTP_403_FORBIDDEN)
    server_id = request.query_params.get("server_id") or request.query_params.get("serverId")
    qs = ServerMetric.objects.order_by("-timestamp")
    qs = _filter_metrics_queryset(qs, server_id=server_id)
    
    latest = qs.first()
    if not latest:
        return Response(None, status=status.HTTP_200_OK)
    return Response(ServerMetricSerializer(latest).data, status=status.HTTP_200_OK)


@api_view(["GET"])
@permission_classes([permissions.IsAuthenticated])
def list_agents_view(request):
    """
    GET /api/v1/monitoring/agents/
    Returns list of machines with CloudPanel .NET Agent installed.
    Priority:
      1. Registered servers from `apps.servers.models.Server`
      2. Agents from `apps.commands.models.Agent`
      3. Distinct hostnames from `ServerMetric` history
    """
    if not _can_view_metrics(request.user):
        return Response({"detail": "You do not have permission to view server metrics."}, status=status.HTTP_403_FORBIDDEN)
    results = []

    # Priority 1: Primary Servers App
    try:
        from apps.servers.models import Server
        servers = Server.objects.all().order_by("name")
        for s in servers:
            results.append({
                "id": str(s.id),
                "host_name": s.hostname or s.name,
                "ip_address": s.ip_address or "",
                "status": s.status,
            })
        if results:
            return Response({"results": results}, status=status.HTTP_200_OK)
    except ImportError:
        log.debug("apps.servers.models.Server not available, checking fallbacks.")
    except Exception as e:
        log.warning("Failed to query Server model: %s", e)

    # Priority 2: Commands Agent Model
    try:
        from apps.commands.models import Agent  # type: ignore
        for a in Agent.objects.all().order_by("host_name"):
            results.append({
                "id": str(a.id),
                "host_name": getattr(a, "host_name", "") or getattr(a, "hostname", ""),
                "ip_address": getattr(a, "ip_address", "") or "",
                "status": getattr(a, "status", "") or "",
            })
        if results:
            return Response({"results": results}, status=status.HTTP_200_OK)
    except Exception as e:
        log.debug("Agent fallback model not available: %s", e)

    # Priority 3: Fallback to distinct metric record hosts
    try:
        seen: set[str] = set()
        for m in ServerMetric.objects.order_by("-timestamp")[:200]:
            host = (
                getattr(m, "host_name", None)
                or getattr(m, "hostname", None)
                or getattr(m, "server_name", None)
                or ""
            )
            if host and host not in seen:
                seen.add(host)
                results.append({
                    "id": host,
                    "host_name": host,
                    "ip_address": getattr(m, "ip_address", "") or "",
                    "status": "ONLINE",
                })
    except Exception as inner:
        log.exception("Fallback agent listing failed: %s", inner)

    return Response({"results": results}, status=status.HTTP_200_OK)
