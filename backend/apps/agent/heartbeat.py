import hashlib
import hmac
import json
import re
import logging
import time

from django.conf import settings
from django.core.exceptions import ValidationError
from django.core.cache import cache
from django.db import DatabaseError, OperationalError, close_old_connections, transaction
from django.db.models import Case, IntegerField, Value, When
from django.http import JsonResponse
from django.utils import timezone
from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_http_methods

from apps.commands.models import AgentCommand
from apps.servers.models import Server

log = logging.getLogger(__name__)


def _record_invalid_key_attempt(api_key: str) -> bool:
    key_id = hashlib.sha256(api_key.encode("utf-8")).hexdigest()
    attempts_key = f"agent:signature-failures:{key_id}"
    cache.add(attempts_key, 0, timeout=900)
    attempts = cache.incr(attempts_key)
    if attempts >= 5:
        cache.set(f"agent:key-lock:{key_id}", True, timeout=900)
        return True
    return False


def _verify_agent_hmac(
    request, api_key: str, server_id: str
) -> tuple[bool, str, int, dict]:
    api_hdr = request.headers.get("X-API-Key", "")
    ts = request.headers.get("X-Timestamp", "")
    nonce = request.headers.get("X-Nonce", "")
    sig = request.headers.get("X-Signature", "")

    if not api_hdr or not ts or not nonce or not sig:
        return False, "Missing auth headers", 401, {}

    key_id = hashlib.sha256(api_hdr.encode("utf-8")).hexdigest()
    if cache.get(f"agent:key-lock:{key_id}"):
        return False, "API key temporarily locked after invalid signatures", 423, {}
    if not hmac.compare_digest(api_hdr, api_key):
        locked = _record_invalid_key_attempt(api_hdr)
        reason = "API key temporarily locked after invalid signatures" if locked else "Invalid API key"
        return False, reason, 401, {}
    try:
        ts_i = int(ts)
    except ValueError:
        return False, "Invalid timestamp", 401, {}

    now = int(time.time())
    tol = int(getattr(settings, "AGENT_HEARTBEAT_TOLERANCE_SECONDS", 300))
    if ts_i < now - tol or ts_i > now + tol:
        return False, "Timestamp outside the accepted clock-skew window", 401, {
            "server_time": now,
        }
    if not re.fullmatch(r"[A-Fa-f0-9]{32,64}", nonce):
        return False, "Invalid nonce", 401, {}

    body = request.body
    body_hash = hashlib.sha256(body).hexdigest()
    signed_message = "\n".join(
        [request.method.upper(), request.path, ts, nonce, body_hash]
    )
    expected = hmac.new(
        api_key.encode("utf-8"),
        signed_message.encode("utf-8"),
        hashlib.sha256,
    ).hexdigest()
    if not hmac.compare_digest(expected, sig.lower()):
        locked = _record_invalid_key_attempt(api_hdr)
        reason = "API key temporarily locked after invalid signatures" if locked else "Invalid signature"
        return False, reason, 401, {}

    rate_key = f"agent:rate:{server_id}:{now // 60}"
    cache.add(rate_key, 0, timeout=120)
    if cache.incr(rate_key) > 240:
        return False, "Agent request rate limit exceeded", 429, {}

    nonce_id = hashlib.sha256(f"{server_id}:{nonce}".encode("utf-8")).hexdigest()
    if not cache.add(
        f"agent:nonce:{nonce_id}",
        True,
        timeout=max(1, tol * 2),
    ):
        return False, "Replayed nonce", 409, {}

    cache.delete(f"agent:signature-failures:{key_id}")
    return True, "ok", 200, {}


def _agent_auth_error(request, server_id: str, api_key: str):
    ok, reason, status_code, details = _verify_agent_hmac(
        request, api_key, server_id
    )
    if ok:
        return None
    log.warning("Agent authentication failed for %s: %s", server_id, reason)
    return JsonResponse({"error": reason, **details}, status=status_code)


@csrf_exempt
@require_http_methods(["POST"])
def agent_heartbeat(request):
    """
    POST /api/v1/agent/heartbeat/
    Headers: X-API-Key, X-Timestamp, X-Signature, X-Server-Id (optional)
    Body: { server_id, hostname, ip_address, agent_version, os_version, metrics: {...} }
    """
    # 1. Close stale DB connections in Gunicorn worker before executing query
    close_old_connections()

    try:
        data = json.loads(request.body.decode("utf-8") or "{}")
    except json.JSONDecodeError:
        return JsonResponse({"error": "Invalid JSON"}, status=400)
    if not isinstance(data, dict):
        return JsonResponse({"error": "JSON object required"}, status=400)

    server_id = data.get("server_id") or request.headers.get("X-Server-Id")
    if not server_id:
        return JsonResponse({"error": "server_id required"}, status=400)

    # 2. Query server with DB error guard
    try:
        server = Server.objects.get(id=server_id)
    except (Server.DoesNotExist, ValidationError, ValueError, TypeError):
        return JsonResponse({"error": "Unknown server"}, status=404)
    except (OperationalError, DatabaseError) as db_err:
        log.warning("Database connection error during heartbeat query: %s", db_err)
        close_old_connections()
        return JsonResponse({"error": "Database temporarily unavailable"}, status=503)

    # 3. Verify HMAC signature
    auth_error = _agent_auth_error(request, str(server.id), server.api_key)
    if auth_error:
        return auth_error

    now = timezone.now()
    m = data.get("metrics") or {}

    # Identity
    if data.get("hostname"):
        server.hostname = data["hostname"][:255]
    if data.get("ip_address"):
        server.ip_address = data["ip_address"]
    if data.get("agent_version"):
        server.agent_version = str(data["agent_version"])[:50]
    if data.get("os_version"):
        server.os_version = str(data["os_version"])[:100]
    if data.get("kernel") or m.get("kernel"):
        server.kernel = str(data.get("kernel") or m.get("kernel"))[:100]
    if data.get("arch") or m.get("arch"):
        server.arch = str(data.get("arch") or m.get("arch"))[:50]
    if data.get("cpu_model") or m.get("cpu_model"):
        server.cpu_model = str(data.get("cpu_model") or m.get("cpu_model"))[:255]
    if data.get("cpu_cores") is not None or m.get("cpu_cores") is not None:
        try:
            server.cpu_cores = int(data.get("cpu_cores") or m.get("cpu_cores"))
        except (TypeError, ValueError):
            pass
    if data.get("cpu_mhz") is not None or m.get("cpu_mhz") is not None:
        try:
            server.cpu_mhz = float(data.get("cpu_mhz") or m.get("cpu_mhz"))
        except (TypeError, ValueError):
            pass

    # Live snapshot fields
    def f(key, attr=None):
        attr = attr or key
        if key in m and m[key] is not None:
            try:
                setattr(server, attr, float(m[key]))
            except (TypeError, ValueError):
                pass

    f("cpu_percent")
    f("ram_percent")
    f("disk_percent")
    f("disk_used_gb")
    f("disk_total_gb")
    f("uptime_seconds")
    f("active_connections")
    f("ssh_sessions")
    f("ping_latency_ms")
    f("load_1")
    f("load_5")
    f("load_15")

    if "swap_total_mb" in m and m["swap_total_mb"] is not None:
        try:
            server.swap_total_mb = float(m["swap_total_mb"])
        except (TypeError, ValueError):
            pass
    elif "swap_total_gb" in m and m["swap_total_gb"] is not None:
        try:
            server.swap_total_mb = float(m["swap_total_gb"]) * 1024.0
        except (TypeError, ValueError):
            pass

    if "swap_used_mb" in m and m["swap_used_mb"] is not None:
        try:
            server.swap_used_mb = float(m["swap_used_mb"])
        except (TypeError, ValueError):
            pass
    elif "swap_used_gb" in m and m["swap_used_gb"] is not None:
        try:
            server.swap_used_mb = float(m["swap_used_gb"]) * 1024.0
        except (TypeError, ValueError):
            pass

    if "net_in_mbps" in m and m["net_in_mbps"] is not None:
        try:
            server.net_in_bps = float(m["net_in_mbps"]) * 1_000_000 / 8.0
        except (TypeError, ValueError):
            pass
    if "net_out_mbps" in m and m["net_out_mbps"] is not None:
        try:
            server.net_out_bps = float(m["net_out_mbps"]) * 1_000_000 / 8.0
        except (TypeError, ValueError):
            pass

    if "ram_used_gb" in m and m["ram_used_gb"] is not None:
        try:
            server.ram_used_mb = float(m["ram_used_gb"]) * 1024.0
        except (TypeError, ValueError):
            pass
    elif "ram_used_mb" in m and m["ram_used_mb"] is not None:
        try:
            server.ram_used_mb = float(m["ram_used_mb"])
        except (TypeError, ValueError):
            pass

    if "ram_total_gb" in m and m["ram_total_gb"] is not None:
        try:
            server.ram_total_mb = float(m["ram_total_gb"]) * 1024.0
        except (TypeError, ValueError):
            pass
    elif "ram_total_mb" in m and m["ram_total_mb"] is not None:
        try:
            server.ram_total_mb = float(m["ram_total_mb"])
        except (TypeError, ValueError):
            pass

    server.status = "ONLINE"
    server.last_seen_at = now

    try:
        server.save()
    except (OperationalError, DatabaseError) as db_err:
        log.warning("Failed to save server heartbeat due to DB error: %s", db_err)
        close_old_connections()
        return JsonResponse({"error": "Database write error"}, status=503)

    # Persist history row
    try:
        from apps.monitoring.models import ServerMetric

        fields = {
            "timestamp": now,
            "cpu_percent": m.get("cpu_percent") or 0,
            "ram_percent": m.get("ram_percent") or 0,
            "disk_percent": m.get("disk_percent") or 0,
        }
        kwargs = dict(fields)
        if hasattr(ServerMetric, "server"):
            kwargs["server"] = server

        for src, dst in [
            ("ram_used_gb", "ram_used_gb"),
            ("ram_total_gb", "ram_total_gb"),
            ("disk_used_gb", "disk_used_gb"),
            ("disk_total_gb", "disk_total_gb"),
            ("net_in_mbps", "net_in_mbps"),
            ("net_out_mbps", "net_out_mbps"),
            ("uptime_seconds", "uptime_seconds"),
            ("active_connections", "active_connections"),
        ]:
            if hasattr(ServerMetric, dst) and src in m:
                kwargs[dst] = m.get(src) or 0

        ServerMetric.objects.create(**kwargs)
    except Exception as ex:
        log.exception("Failed to store ServerMetric: %s", ex)

    return JsonResponse({"status": "ok", "server_id": str(server.id), "received_at": now.isoformat()})


def _authenticated_server(request, data):
    if not isinstance(data, dict):
        return None, JsonResponse({"error": "JSON object required"}, status=400)
    server_id = data.get("server_id") or request.headers.get("X-Server-Id")
    if not server_id:
        return None, JsonResponse({"error": "server_id required"}, status=400)
    try:
        server = Server.objects.get(pk=server_id)
    except (Server.DoesNotExist, ValidationError, ValueError, TypeError):
        return None, JsonResponse({"error": "Unknown server"}, status=404)
    auth_error = _agent_auth_error(request, str(server.id), server.api_key)
    if auth_error:
        return None, auth_error
    return server, None


@csrf_exempt
@require_http_methods(["POST"])
def poll_agent_command(request):
    """Return one pending command to an authenticated outbound-polling agent."""
    try:
        data = json.loads(request.body.decode("utf-8") or "{}")
    except json.JSONDecodeError:
        return JsonResponse({"error": "Invalid JSON"}, status=400)
    if not isinstance(data, dict):
        return JsonResponse({"error": "JSON object required"}, status=400)

    server, error = _authenticated_server(request, data)
    if error:
        return error

    with transaction.atomic():
        command = (
            AgentCommand.objects.select_for_update()
            .filter(
                target_server=server,
                status__in=[
                    AgentCommand.Status.PENDING,
                    AgentCommand.Status.RETRYING,
                ],
            )
            .order_by(
                Case(
                    When(priority=AgentCommand.Priority.HIGH, then=Value(0)),
                    When(priority=AgentCommand.Priority.NORMAL, then=Value(1)),
                    default=Value(2),
                    output_field=IntegerField(),
                ),
                "created_at",
            )
            .first()
        )
        if command is None:
            return JsonResponse({"command": None})

        command.status = AgentCommand.Status.RUNNING
        command.attempts += 1
        command.dispatched_at = timezone.now()
        command.save(update_fields=["status", "attempts", "dispatched_at"])

    return JsonResponse(
        {
            "command": {
                "command_id": str(command.id),
                "command_type": command.command_type,
                "payload": {
                    k: v
                    for k, v in (command.payload or {}).items()
                    if not str(k).startswith("_")
                },
            }
        }
    )


@csrf_exempt
@require_http_methods(["POST"])
def complete_agent_command(request):
    """Persist the result of a command executed by its target server's agent."""
    try:
        data = json.loads(request.body.decode("utf-8") or "{}")
    except json.JSONDecodeError:
        return JsonResponse({"error": "Invalid JSON"}, status=400)
    if not isinstance(data, dict):
        return JsonResponse({"error": "JSON object required"}, status=400)

    server, error = _authenticated_server(request, data)
    if error:
        return error
    command_id = data.get("command_id")
    success = data.get("success")
    if not command_id or not isinstance(success, bool):
        return JsonResponse(
            {"error": "command_id and boolean success are required"},
            status=400,
        )

    with transaction.atomic():
        try:
            command = AgentCommand.objects.select_for_update().get(
                pk=command_id,
                target_server=server,
            )
        except (AgentCommand.DoesNotExist, ValidationError, ValueError, TypeError):
            return JsonResponse({"error": "Command not found"}, status=404)

        if success:
            final_status = AgentCommand.Status.SUCCESS
        elif command.attempts < command.max_attempts:
            final_status = AgentCommand.Status.RETRYING
        else:
            final_status = AgentCommand.Status.FAILED

        if command.status in (AgentCommand.Status.SUCCESS, AgentCommand.Status.FAILED):
            if command.status == final_status:
                return JsonResponse({"status": command.status, "duplicate": True})
            return JsonResponse({"error": "Command already completed"}, status=409)
        if command.status != AgentCommand.Status.RUNNING:
            return JsonResponse({"error": "Command was not dispatched"}, status=409)

        command.status = final_status
        command.result = data.get("result")
        command.error_message = str(data.get("error", ""))[:4000] if not success else ""
        command.completed_at = None if final_status == AgentCommand.Status.RETRYING else timezone.now()
        command.save(
            update_fields=[
                "status",
                "result",
                "error_message",
                "completed_at",
            ]
        )

        if final_status == AgentCommand.Status.SUCCESS:
            from apps.commands.completion import apply_command_success

            apply_command_success(command)

    return JsonResponse({"status": command.status})
