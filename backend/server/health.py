import logging

from django.core.cache import cache
from django.core.exceptions import ImproperlyConfigured
from django.db import DatabaseError, connection
from django.http import JsonResponse
from django.views.decorators.cache import never_cache
from django.views.decorators.http import require_GET
from redis.exceptions import RedisError

log = logging.getLogger(__name__)


@require_GET
@never_cache
def healthz(request):
    try:
        with connection.cursor() as cursor:
            cursor.execute("SELECT 1")
            cursor.fetchone()
        cache.set("cloudpanel:healthz", "ok", timeout=5)
    except (DatabaseError, RedisError, ImproperlyConfigured) as error:
        log.warning("Health dependency check failed: %s", type(error).__name__)
        return JsonResponse({"status": "unavailable"}, status=503)

    return JsonResponse({"status": "ok"})
