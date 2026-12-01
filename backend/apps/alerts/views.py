from django.utils                  import timezone
from django_filters.rest_framework import DjangoFilterBackend
from rest_framework                import mixins, status, viewsets
from rest_framework.decorators     import action
from rest_framework.request        import Request
from rest_framework.response       import Response
from rest_framework.permissions    import BasePermission

from .models      import Alert, AlertThreshold
from .serializers import AlertSerializer, AlertThresholdSerializer


def _is_super(user):
    return bool(getattr(user, "is_super_admin", False) or getattr(user, "is_superuser", False))


def _has_code(user, code):
    if _is_super(user):
        return True
    if hasattr(user, "has_privilege") and user.has_privilege(code):
        return True
    try:
        return user.privileges.filter(privilege=code).exists()
    except Exception:
        return False


class AlertAccessPermission(BasePermission):
    message = "You do not have permission to access these notifications."

    def has_permission(self, request, view):
        user = request.user
        if not user or not user.is_authenticated:
            return False
        if _is_super(user):
            return True
        action = view.action
        role = getattr(user, "role", "")
        if role == "EMPLOYEE" and getattr(user, "employer_type", "") == "SYSTEM":
            code = "view_alerts" if action in ("list", "retrieve", "metadata") else (
                "resolve_alerts" if action in ("resolve", "resolve_all") else "dismiss_alerts"
            )
            return _has_code(user, code)
        if role == "PARTNER":
            return False
        if role == "RESELLER":
            return False
        return False


class AlertViewSet(
    mixins.DestroyModelMixin,
    viewsets.ReadOnlyModelViewSet,
):
    queryset         = Alert.objects.select_related("target_user", "target_user__owner_partner", "target_user__owner_reseller").all()
    serializer_class = AlertSerializer
    permission_classes = [AlertAccessPermission]
    filter_backends  = [DjangoFilterBackend]
    filterset_fields = ["severity", "is_resolved", "alert_type"]

    def get_queryset(self):
        user = self.request.user
        role = getattr(user, "role", "")
        qs = super().get_queryset()
        if _is_super(user):
            return qs
        if role == "EMPLOYEE" and getattr(user, "employer_type", "") == "SYSTEM" and _has_code(user, "view_alerts"):
            return qs
        if role == "PARTNER":
            try:
                partner = user.partner_profile
            except Exception:
                return qs.none()
            return (qs.filter(target_user__owner_partner=partner) | qs.filter(target_user__owner_reseller__partner=partner)).distinct()
        if role == "RESELLER":
            try:
                reseller = user.reseller_profile
            except Exception:
                return qs.none()
            return qs.filter(target_user__owner_reseller=reseller)
        return qs.none()

    def destroy(self, request: Request, *args, **kwargs) -> Response:
        alert = self.get_object()
        if not alert.is_resolved:
            return Response(
                {"message": "Resolve this alert before deleting it"},
                status=status.HTTP_400_BAD_REQUEST,
            )
        return super().destroy(request, *args, **kwargs)

    @action(detail=True, methods=["post"])
    def resolve(self, request: Request, pk: str | None = None) -> Response:
        alert = self.get_object()
        alert.is_resolved = True
        alert.resolved_at = timezone.now()
        alert.resolved_by = request.user
        alert.save(update_fields=["is_resolved", "resolved_at", "resolved_by"])
        return Response(AlertSerializer(alert).data)

    @action(detail=False, methods=["post"], url_path="resolve-all")
    def resolve_all(self, request: Request) -> Response:
        """Resolve every currently active (unresolved) alert in one go."""
        qs = self.get_queryset().filter(is_resolved=False)
        resolved_count = qs.update(
            is_resolved=True,
            resolved_at=timezone.now(),
            resolved_by=request.user,
        )
        return Response(
            {"message": f"Resolved {resolved_count} alert(s)", "resolved_count": resolved_count},
            status=status.HTTP_200_OK,
        )

    @action(detail=False, methods=["post"], url_path="bulk-delete")
    def bulk_delete(self, request: Request) -> Response:
        """Delete multiple alerts at once. Body: {"ids": ["uuid1", "uuid2", ...]}"""
        ids = request.data.get("ids")
        if not ids or not isinstance(ids, list):
            return Response(
                {"message": "Provide a non-empty list of alert IDs under 'ids'"},
                status=status.HTTP_400_BAD_REQUEST,
            )

        qs = self.get_queryset().filter(id__in=ids)

        unresolved_ids = list(qs.filter(is_resolved=False).values_list("id", flat=True))
        if unresolved_ids:
            return Response(
                {
                    "message": "Some selected alerts are still active and were not deleted — resolve them first",
                    "skipped_ids": [str(i) for i in unresolved_ids],
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        deleted_count, _ = qs.delete()
        return Response(
            {"message": f"Deleted {deleted_count} alert(s)", "deleted_count": deleted_count},
            status=status.HTTP_200_OK,
        )

    @action(detail=False, methods=["post"], url_path="clear-all")
    def clear_all(self, request: Request) -> Response:
        """Delete all resolved alerts. Active (unresolved) alerts are always kept."""
        qs = self.get_queryset().filter(is_resolved=True)
        deleted_count, _ = qs.delete()
        return Response(
            {"message": f"Cleared {deleted_count} resolved alert(s)", "deleted_count": deleted_count},
            status=status.HTTP_200_OK,
        )


class AlertThresholdViewSet(viewsets.ModelViewSet):
    queryset          = AlertThreshold.objects.all()
    serializer_class  = AlertThresholdSerializer
    http_method_names = ["get", "patch", "put"]

    def get_permissions(self):
        from rest_framework.permissions import IsAuthenticated
        from apps.rbac.permissions import HasPrivilege
        from apps.rbac.constants import Privilege

        if _is_super(self.request.user):
            return [IsAuthenticated()]
        self.required_privilege = Privilege.MANAGE_THRESHOLDS
        return [HasPrivilege()]
