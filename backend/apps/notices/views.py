from rest_framework import viewsets, status
from rest_framework.permissions import IsAuthenticated
from apps.rbac.constants import PartnerPrivilege, Privilege
from apps.rbac.permissions import HasAnyPrivilege
from rest_framework.response import Response
from rest_framework.decorators import action
from .models import Notice
from .serializers import NoticeSerializer

class NoticeViewSet(viewsets.ModelViewSet):
    serializer_class = NoticeSerializer

    def get_permissions(self):
        role = getattr(self.request.user, "role", "")
        if role in ("CLOUD_USER", "RESELLER"):
            return [IsAuthenticated()] if self.action in ("list", "retrieve") else [HasAnyPrivilege()]
        admin_codes = {
            "list": Privilege.VIEW_NOTICE_BOARD,
            "retrieve": Privilege.VIEW_NOTICE_BOARD,
            "create": Privilege.PUBLISH_NOTICE,
            "update": Privilege.MANAGE_NOTICE_BOARD,
            "partial_update": Privilege.MANAGE_NOTICE_BOARD,
            "destroy": Privilege.MANAGE_NOTICE_BOARD,
            "bulk_delete": Privilege.MANAGE_NOTICE_BOARD,
        }
        partner_codes = {
            "list": PartnerPrivilege.PARTNER_VIEW_NOTICES,
            "retrieve": PartnerPrivilege.PARTNER_VIEW_NOTICES,
        }
        self.required_privilege = admin_codes.get(self.action)
        self.required_partner_privilege = partner_codes.get(self.action)
        self.allow_reseller = False
        return [HasAnyPrivilege()]
    
    def get_queryset(self):
        return Notice.objects.all().order_by('-is_pinned', '-created_at')

    def perform_create(self, serializer):
        # Automatically assign the current user as the author
        serializer.save(created_by=self.request.user)

    @action(detail=False, methods=['post'], url_path='bulk-delete')
    def bulk_delete(self, request):
        ids = request.data.get('ids', [])
        if not ids:
            return Response({"error": "No IDs provided"}, status=status.HTTP_400_BAD_REQUEST)
        
        self.get_queryset().filter(id__in=ids).delete()
        return Response(status=status.HTTP_204_NO_CONTENT)
