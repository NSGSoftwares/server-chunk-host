import django_filters as df
from django_filters.rest_framework import DjangoFilterBackend
from rest_framework                import mixins, status, viewsets
from rest_framework.decorators     import action
from rest_framework.filters        import OrderingFilter, SearchFilter
from rest_framework.request        import Request
from rest_framework.response       import Response
from apps.rbac.constants import Privilege
from apps.rbac.permissions import HasAnyPrivilege, IsSuperAdmin

from .models      import AuditLog
from .serializers import AuditLogSerializer

# Actions that represent a "privilege" change. There is no standalone
# target_type == "PRIVILEGE" in the data — privilege actions are logged
# against whichever entity they modified (PARTNER, USER, SUB_ADMIN...).
# The old filter compared target_type == "PRIVILEGE", which never matches
# anything, hence the "Privileges" tab always returning 0 rows.
PRIVILEGE_ACTIONS = [
    "PRIVILEGE_UPDATED",
    "PRIVILEGE_GRANTED",
    "PRIVILEGE_REVOKED",
    "PRIVILEGES_UPDATED",
    "PARTNER_PRIVILEGE_GRANTED",
    "PARTNER_PRIVILEGE_REVOKED",
    "PARTNER_PRIVILEGES_UPDATED",
]


class AuditLogFilter(df.FilterSet):
    # UI-facing "category" — maps to the right underlying column/values
    # depending on which tab was clicked, instead of assuming target_type
    # covers every category directly.
    category = df.CharFilter(method="filter_category")

    # Date/time range filtering
    created_from = df.DateTimeFilter(field_name="created_at", lookup_expr="gte")
    created_to   = df.DateTimeFilter(field_name="created_at", lookup_expr="lte")

    class Meta:
        model  = AuditLog
        fields = ["action", "target_type", "actor"]

    def filter_category(self, queryset, name, value):
        value = (value or "").upper()
        if value == "PRIVILEGE":
            return queryset.filter(action__in=PRIVILEGE_ACTIONS)
        if value in ("USER", "SUBSCRIPTION", "SYSTEM", "PARTNER"):
            return queryset.filter(target_type=value)
        return queryset


class AuditLogViewSet(
    mixins.DestroyModelMixin,
    viewsets.ReadOnlyModelViewSet,
):
    queryset           = AuditLog.objects.select_related("actor").all()
    serializer_class   = AuditLogSerializer
    filter_backends    = [DjangoFilterBackend, SearchFilter, OrderingFilter]
    filterset_class    = AuditLogFilter
    search_fields      = ["action", "target", "details", "ip_address"]
    ordering_fields    = ["created_at"]
    ordering           = ["-created_at"]

    def get_permissions(self):
        if self.action in ("destroy", "bulk_delete", "clear_all"):
            return [IsSuperAdmin()]
        self.required_privilege = Privilege.VIEW_AUDIT_LOG
        self.required_partner_privilege = None
        self.allow_reseller = False
        return [HasAnyPrivilege()]

    @action(detail=False, methods=["post"], url_path="bulk-delete")
    def bulk_delete(self, request: Request) -> Response:
        """Delete multiple audit log entries at once. Body: {"ids": [...]}"""
        ids = request.data.get("ids")
        if not ids or not isinstance(ids, list):
            return Response(
                {"message": "Provide a non-empty list of log IDs under 'ids'"},
                status=status.HTTP_400_BAD_REQUEST,
            )
        deleted_count, _ = self.get_queryset().filter(id__in=ids).delete()
        return Response(
            {"message": f"Deleted {deleted_count} log entr{'y' if deleted_count == 1 else 'ies'}",
             "deleted_count": deleted_count},
            status=status.HTTP_200_OK,
        )

    @action(detail=False, methods=["post"], url_path="clear-all")
    def clear_all(self, request: Request) -> Response:
        """Delete ALL audit log entries. Irreversible — confirm on the frontend."""
        deleted_count, _ = self.get_queryset().delete()
        return Response(
            {"message": f"Cleared {deleted_count} log entries", "deleted_count": deleted_count},
            status=status.HTTP_200_OK,
        )
