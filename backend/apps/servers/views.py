import socket
import time
from datetime import timedelta
from django.conf import settings
from django.db.models import Q
from django.utils import timezone
from django.utils.crypto import get_random_string
from django.utils.dateparse import parse_datetime
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from apps.monitoring.models import ServerMetric
from apps.monitoring.serializers import ServerMetricSerializer
from apps.rbac.constants import PartnerPrivilege, Privilege
from apps.rbac.permissions import HasAnyPrivilege

from .models import Server
from .serializers import RegisterServerSerializer, ServerSerializer


def measure_ping_latency(host: str, port: int = 8443, timeout: float = 1.5) -> float | None:
    if not host:
        return None
    for p in (port, 443, 80, 3389):
        try:
            t0 = time.perf_counter()
            s = socket.create_connection((host, p), timeout=timeout)
            t1 = time.perf_counter()
            s.close()
            return round((t1 - t0) * 1000.0, 3)
        except Exception:
            continue
    return None


def dispatch_server_shutdown(server: Server, reason: str = "", delay_seconds: int = 10, actor=None, ip_address=None) -> dict:
    from apps.alerts.models import Alert
    from apps.audit.utils import log_action
    from apps.commands.constants import CommandType
    from apps.commands.dispatcher import queue_command
    from apps.users.models import CloudUser

    allocated_users = CloudUser.objects.filter(target_server=server)
    user_list = [
        {
            "id": str(u.id),
            "username": u.username,
            "full_name": u.full_name,
            "subscription_type": u.subscription_type,
            "status": u.status,
        }
        for u in allocated_users
    ]

    reason_text = reason or (f"Shutdown initiated by {actor.username}" if actor else "Scheduled shutdown triggered")

    cmd = queue_command(
        command_type=CommandType.SHUTDOWN_SERVER,
        payload={
            "reason": reason_text,
            "delay_seconds": delay_seconds,
        },
        priority="CRITICAL",
        created_by=actor,
        target_server_id=str(server.id),
    )

    try:
        log_action(
            actor=actor,
            action="SERVER_SHUTDOWN",
            target=server.name,
            target_type="SERVER",
            details=f"Server shutdown triggered for {server.name}. Reason: {reason_text}. Impacted users: {len(user_list)}",
            ip_address=ip_address,
        )
    except Exception:
        pass

    for u in allocated_users:
        try:
            Alert.objects.create(
                target_user=u,
                alert_type="SERVER_SHUTDOWN",
                severity=Alert.Severity.CRITICAL,
                message=f"Server '{server.name}' is being shut down ({reason_text}). Active sessions will be closed.",
            )
        except Exception:
            pass

    server.shutdown_auto_enabled = False
    server.save(update_fields=["shutdown_auto_enabled"])

    return {
        "command_id": str(cmd.id),
        "allocated_users": user_list,
        "allocated_users_count": len(user_list),
        "reason": reason_text,
    }


def _backend_base(request) -> str:
    """
    Public backend base URL that the Windows machine can reach.
    """
    forwarded_host = request.headers.get("x-forwarded-host") or request.get_host()
    forwarded_proto = request.headers.get("x-forwarded-proto") or ("https" if request.is_secure() else "http")
    host_clean = forwarded_host.split(":")[0]

    if host_clean not in ("localhost", "127.0.0.1", "backend", "web", "frontend") and "." in host_clean:
        return f"{forwarded_proto}://{forwarded_host}".rstrip("/")

    configured = (getattr(settings, "BACKEND_URL", "") or "").strip().rstrip("/")
    if configured and not any(h in configured for h in ("localhost", "127.0.0.1")):
        return configured

    # Fallback to request host
    return request.build_absolute_uri("/").rstrip("/")


class ServerViewSet(viewsets.ModelViewSet):
    serializer_class = ServerSerializer
    lookup_field = "pk"

    def get_permissions(self):
        # Keep API access aligned with the sidebar and page guards. A visible
        # navigation item must never be the only thing protecting server data.
        assignment_picker_actions = {"list", "retrieve"}
        operational_read_actions = {"metrics_history", "disks", "processes", "incidents"}
        if self.action in assignment_picker_actions:
            self.required_privilege = Privilege.VIEW_SERVERS
            self.required_partner_privilege = [
                PartnerPrivilege.PARTNER_VIEW_SERVERS,
                PartnerPrivilege.PARTNER_ASSIGN_VM,
                PartnerPrivilege.PARTNER_ASSIGN_RENTAL,
            ]
            self.allow_reseller = True
        elif self.action in operational_read_actions:
            self.required_privilege = Privilege.VIEW_SERVERS
            self.required_partner_privilege = PartnerPrivilege.PARTNER_VIEW_SERVERS
            self.allow_reseller = False
        elif self.action == "install_info":
            # Install info contains the server API key, so it is reserved for
            # Super-Admins and Sub-Admins explicitly allowed to manage servers.
            self.required_privilege = Privilege.MANAGE_SERVERS
            self.required_partner_privilege = None
        elif self.action == "create":
            self.required_privilege = [Privilege.REGISTER_SERVER, Privilege.MANAGE_SERVERS]
            self.required_partner_privilege = None
        elif self.action == "destroy":
            self.required_privilege = Privilege.DELETE_SERVER
            self.required_partner_privilege = None
        elif self.action == "regenerate_key":
            self.required_privilege = Privilege.ROTATE_SERVER_KEY
            self.required_partner_privilege = None
        else:
            self.required_privilege = Privilege.MANAGE_SERVERS
            self.required_partner_privilege = None
        return [HasAnyPrivilege()]

    def get_queryset(self):
        qs = Server.objects.all().order_by("-is_default", "name")

        # Partners only see machines currently assigned to their customers or
        # their resellers' customers. The privilege grants the module; ownership
        # limits which server records the module can return.
        user = self.request.user
        if getattr(user, "role", None) == "PARTNER":
            partner_privileges = set(user.privilege_codes()) if hasattr(user, "privilege_codes") else set()
            if self.action in {"list", "retrieve"} and partner_privileges.intersection({
                PartnerPrivilege.PARTNER_ASSIGN_VM,
                PartnerPrivilege.PARTNER_ASSIGN_RENTAL,
            }):
                return qs
            qs = qs.filter(
                Q(cloud_users__owner_partner__account=user)
                | Q(cloud_users__owner_reseller__partner__account=user)
            ).distinct()

        search = self.request.query_params.get("search")
        if search:
            qs = qs.filter(
                Q(name__icontains=search)
                | Q(hostname__icontains=search)
                | Q(ip_address__icontains=search)
                | Q(group__icontains=search)
            )

        status_filter = self.request.query_params.get("status")
        if status_filter:
            qs = qs.filter(status=status_filter.upper())

        group = self.request.query_params.get("group")
        if group:
            qs = qs.filter(group__icontains=group)

        return qs

    # ─── Register new server ────────────────────────────────────────────────
    def create(self, request, *args, **kwargs):
        serializer = RegisterServerSerializer(data=request.data, context={"request": request})
        serializer.is_valid(raise_exception=True)
        server = serializer.save()

        base = _backend_base(request)

        # Landing page (credentials + buttons)
        install_url = f"{base}/agent/download/?server_id={server.id}"

        # One-line PowerShell install (downloads setup + config + installs)
        install_command = (
            f'powershell -ExecutionPolicy Bypass -Command "iwr -useb \'{base}/agent/install.ps1?server_id={server.id}\' | iex"'
        )

        return Response(
            {
                "server": ServerSerializer(server, context={"request": request}).data,
                "api_key": server.api_key,  # shown once
                "install_url": install_url,
                "install_command": install_command,
            },
            status=status.HTTP_201_CREATED,
        )

    # ─── Rotate API key ─────────────────────────────────────────────────────
    @action(detail=True, methods=["post"], url_path="regenerate-key")
    def regenerate_key(self, request, pk=None):
        server = self.get_object()
        server.api_key = get_random_string(64)
        server.save(update_fields=["api_key"])

        base = _backend_base(request)
        return Response(
            {
                "api_key": server.api_key,
                "install_url": f"{base}/agent/download/?server_id={server.id}",
                "install_command": (
                    f'iwr -useb "{base}/agent/install.ps1?server_id={server.id}" | iex'
                ),
                "config_url": f"{base}/agent/config/{server.id}/",
            }
        )

    # ─── Install helpers (for detail page "Re-download" UI) ─────────────────
    @action(detail=True, methods=["get"], url_path="install-info")
    def install_info(self, request, pk=None):
        server = self.get_object()
        base = _backend_base(request)
        return Response(
            {
                "server_id": str(server.id),
                "api_key": server.api_key,
                "install_url": f"{base}/agent/download/?server_id={server.id}",
                "install_command": (
                    f'iwr -useb "{base}/agent/install.ps1?server_id={server.id}" | iex'
                ),
                "setup_url": f"{base}/agent/setup.exe",
                "config_url": f"{base}/agent/config/{server.id}/",
            }
        )

    # ─── Set default for this server ────────────────────────────────────
    @action(detail=True, methods=["post"], url_path="set-default")
    def set_default(self, request, pk=None):
        server = self.get_object()
        # Remove default from all other servers
        Server.objects.update(is_default=False)
        # Set this server as default
        server.is_default = True
        server.save(update_fields=["is_default"])
        return Response({"status": "ok", "message": f"{server.name} set as default."})

    # ─── Metrics history for this server ────────────────────────────────────
    @action(detail=True, methods=["get"], url_path="metrics/history")
    def metrics_history(self, request, pk=None):
        server = self.get_object()
        period = request.query_params.get("period", "24h")

        from datetime import timedelta

        from django.utils import timezone

        now = timezone.now()
        period_map = {
            "1h": timedelta(hours=1),
            "24h": timedelta(hours=24),
            "7d": timedelta(days=7),
            "30d": timedelta(days=30),
        }
        cutoff = now - period_map.get(period.lower(), timedelta(hours=24))

        if hasattr(ServerMetric, "server"):
            qs = ServerMetric.objects.filter(server=server, timestamp__gte=cutoff)
        else:
            # Fallback if metrics aren't FK-linked yet
            host = server.hostname or server.name
            qs = ServerMetric.objects.filter(
                timestamp__gte=cutoff
            )
            # best-effort host match if field exists
            if hasattr(ServerMetric, "host_name"):
                qs = qs.filter(host_name=host)

        qs = qs.order_by("timestamp")[:1000]
        return Response(ServerMetricSerializer(qs, many=True).data)

    # ─── Detail tabs (stubs until agent reports richer payloads) ────────────
    @action(detail=True, methods=["get"])
    def disks(self, request, pk=None):
        server = self.get_object()
        # Prefer live snapshot if available
        used = server.disk_used_gb
        total = server.disk_total_gb
        percent = server.disk_percent
        if used is not None and total is not None:
            return Response(
                [
                    {
                        "mount": "C:\\",
                        "used_gb": used,
                        "total_gb": total,
                        "percent": percent or 0,
                        "filesystem": "NTFS",
                    }
                ]
            )
        return Response([])

    @action(detail=True, methods=["get"])
    def processes(self, request, pk=None):
        return Response([])

    @action(detail=True, methods=["get"])
    def incidents(self, request, pk=None):
        return Response([])

    @action(detail=True, methods=["post"])
    def shutdown(self, request, pk=None):
        """Allows Super Admin to gracefully shut down a server and notify its allocated users."""
        if getattr(request.user, "role", "") != "SUPER_ADMIN" and not getattr(request.user, "is_superuser", False):
            return Response({"detail": "Only Super Admin can shut down servers."}, status=status.HTTP_403_FORBIDDEN)

        server = self.get_object()
        reason = request.data.get("reason") or f"Shutdown initiated by Super Admin {request.user.username}"
        delay_seconds = int(request.data.get("delay_seconds") or 10)
        res = dispatch_server_shutdown(
            server=server,
            reason=reason,
            delay_seconds=delay_seconds,
            actor=request.user,
            ip_address=request.META.get("REMOTE_ADDR"),
        )
        from apps.commands.completion import command_failure_response, wait_for_command_completion
        from apps.commands.models import AgentCommand

        cmd = AgentCommand.objects.filter(pk=res.get("command_id")).first()
        if cmd is not None:
            cmd = wait_for_command_completion(cmd)
            err = command_failure_response(cmd)
            if err is not None:
                return err

        return Response({
            "message": f"Shutdown command dispatched to server '{server.name}'.",
            "server": ServerSerializer(server, context={"request": request}).data,
            **res,
        })

    @action(detail=True, methods=["post"], url_path="schedule-shutdown")
    def schedule_shutdown(self, request, pk=None):
        """Set server shutdown validity (in days) or pick a specific date-time for automatic shutdown."""
        if getattr(request.user, "role", "") != "SUPER_ADMIN" and not getattr(request.user, "is_superuser", False):
            return Response({"detail": "Only Super Admin can schedule server shutdown."}, status=status.HTTP_403_FORBIDDEN)

        server = self.get_object()
        validity_days = request.data.get("validity_days")
        scheduled_at_str = request.data.get("scheduled_at")
        reason = request.data.get("reason") or f"Scheduled shutdown set by Super Admin {request.user.username}"

        now = timezone.now()
        target_dt = None

        if validity_days is not None and str(validity_days).strip() != "":
            try:
                days = int(validity_days)
                if days < 1:
                    return Response({"detail": "Validity days must be at least 1 day."}, status=status.HTTP_400_BAD_REQUEST)
                target_dt = now + timedelta(days=days)
                server.shutdown_validity_days = days
            except ValueError:
                return Response({"detail": "Invalid validity days value."}, status=status.HTTP_400_BAD_REQUEST)
        elif scheduled_at_str:
            target_dt = parse_datetime(scheduled_at_str)
            if not target_dt:
                return Response({"detail": "Invalid date-time format."}, status=status.HTTP_400_BAD_REQUEST)
            if timezone.is_naive(target_dt):
                target_dt = timezone.make_aware(target_dt)
            if target_dt <= now:
                return Response({"detail": "Scheduled shutdown date-time must be in the future."}, status=status.HTTP_400_BAD_REQUEST)
            server.shutdown_validity_days = None
        else:
            return Response({"detail": "Provide either validity_days or scheduled_at."}, status=status.HTTP_400_BAD_REQUEST)

        server.shutdown_scheduled_at = target_dt
        server.shutdown_auto_enabled = True
        server.shutdown_reason = reason
        server.save(update_fields=["shutdown_scheduled_at", "shutdown_validity_days", "shutdown_auto_enabled", "shutdown_reason"])

        from apps.audit.utils import log_action
        try:
            log_action(
                actor=request.user,
                action="SERVER_SCHEDULE_SHUTDOWN",
                target=server.name,
                target_type="SERVER",
                details=f"Scheduled shutdown for {server.name} at {target_dt.isoformat()}. Reason: {reason}",
                ip_address=request.META.get("REMOTE_ADDR"),
            )
        except Exception:
            pass

        return Response({
            "message": f"Server '{server.name}' scheduled for automatic shutdown on {target_dt.strftime('%Y-%m-%d %H:%M:%S')}.",
            "server": ServerSerializer(server, context={"request": request}).data,
        })

    @action(detail=True, methods=["post"], url_path="cancel-shutdown")
    def cancel_shutdown(self, request, pk=None):
        """Cancel a scheduled automatic shutdown."""
        if getattr(request.user, "role", "") != "SUPER_ADMIN" and not getattr(request.user, "is_superuser", False):
            return Response({"detail": "Only Super Admin can cancel server shutdown."}, status=status.HTTP_403_FORBIDDEN)

        server = self.get_object()
        server.shutdown_auto_enabled = False
        server.shutdown_scheduled_at = None
        server.shutdown_validity_days = None
        server.shutdown_reason = ""
        server.save(update_fields=["shutdown_auto_enabled", "shutdown_scheduled_at", "shutdown_validity_days", "shutdown_reason"])

        from apps.audit.utils import log_action
        try:
            log_action(
                actor=request.user,
                action="SERVER_CANCEL_SHUTDOWN",
                target=server.name,
                target_type="SERVER",
                details=f"Cancelled scheduled shutdown for {server.name}",
                ip_address=request.META.get("REMOTE_ADDR"),
            )
        except Exception:
            pass

        return Response({
            "message": f"Scheduled shutdown for '{server.name}' has been cancelled.",
            "server": ServerSerializer(server, context={"request": request}).data,
        })

    @action(detail=True, methods=["post"], url_path="refresh-metrics")
    def refresh_metrics(self, request, pk=None):
        """Ping server and refresh live metrics."""
        server = self.get_object()
        host = server.get_agent_host()
        latency = measure_ping_latency(host, port=server.port)
        if latency is not None:
            server.ping_latency_ms = latency
            server.save(update_fields=["ping_latency_ms"])
        return Response(ServerSerializer(server, context={"request": request}).data)
