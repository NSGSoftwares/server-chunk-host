from rest_framework import viewsets, status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.decorators import action
from django.db.models import Q
from apps.rbac.constants import PartnerPrivilege, Privilege
from apps.rbac.permissions import HasAnyPrivilege
from .models import Ticket, TicketMessage
from .serializers import TicketSerializer, TicketMessageSerializer

class TicketViewSet(viewsets.ModelViewSet):
    serializer_class = TicketSerializer

    def get_permissions(self):
        role = getattr(self.request.user, "role", "")
        if role in ("CLOUD_USER", "RESELLER"):
            return [IsAuthenticated()]
        admin_codes = {
            "list": Privilege.VIEW_ALL_TICKETS,
            "retrieve": Privilege.VIEW_ALL_TICKETS,
            "create": Privilege.MANAGE_TICKETS,
            "update": Privilege.MANAGE_TICKETS,
            "partial_update": Privilege.MANAGE_TICKETS,
            "destroy": Privilege.MANAGE_TICKETS,
            "bulk_delete": Privilege.MANAGE_TICKETS,
            "messages": Privilege.VIEW_ALL_TICKETS if self.request.method == "GET" else Privilege.REPLY_TICKETS,
        }
        partner_codes = {
            "list": PartnerPrivilege.PARTNER_MANAGE_TICKETS,
            "retrieve": PartnerPrivilege.PARTNER_MANAGE_TICKETS,
            "create": PartnerPrivilege.PARTNER_MANAGE_TICKETS,
            "update": PartnerPrivilege.PARTNER_MANAGE_TICKETS,
            "partial_update": PartnerPrivilege.PARTNER_MANAGE_TICKETS,
            "destroy": PartnerPrivilege.PARTNER_MANAGE_TICKETS,
            "bulk_delete": PartnerPrivilege.PARTNER_MANAGE_TICKETS,
            "messages": PartnerPrivilege.PARTNER_MANAGE_TICKETS if self.request.method == "GET" else PartnerPrivilege.PARTNER_REPLY_TICKETS,
        }
        self.required_privilege = admin_codes.get(self.action)
        self.required_partner_privilege = partner_codes.get(self.action)
        self.allow_reseller = False
        return [HasAnyPrivilege()]
    
    def get_queryset(self):
        queryset = Ticket.objects.all().order_by('-created_at')
        role = getattr(self.request.user, "role", "")
        if role in ("CLOUD_USER", "RESELLER", "PARTNER"):
            queryset = queryset.filter(created_by=self.request.user)
        elif role == "EMPLOYEE" and getattr(self.request.user, "employer_type", "") == "SYSTEM" and not self.request.user.has_privilege(Privilege.VIEW_ALL_TICKETS):
            queryset = queryset.filter(Q(assigned_to=self.request.user) | Q(created_by=self.request.user))
        search = self.request.query_params.get('search', None)
        if search:
            queryset = queryset.filter(
                Q(subject__icontains=search) | Q(description__icontains=search)
            )
        return queryset

    def perform_create(self, serializer):
        serializer.save(created_by=self.request.user)

    @action(detail=False, methods=['post'], url_path='bulk-delete')
    def bulk_delete(self, request):
        ids = request.data.get('ids', [])
        if not ids:
            return Response({"error": "No IDs provided"}, status=status.HTTP_400_BAD_REQUEST)
        self.get_queryset().filter(id__in=ids).delete()
        return Response(status=status.HTTP_204_NO_CONTENT)

    @action(detail=True, methods=['get', 'post'])
    def messages(self, request, pk=None):
        ticket = self.get_object()
        
        if request.method == 'GET':
            messages = ticket.messages.all().order_by('created_at')
            serializer = TicketMessageSerializer(messages, many=True)
            return Response(serializer.data)
        
        elif request.method == 'POST':
            message_text = request.data.get('message')
            if not message_text:
                return Response({"error": "Message is required"}, status=status.HTTP_400_BAD_REQUEST)
            
            msg = TicketMessage.objects.create(
                ticket=ticket,
                sender=request.user,
                message=message_text,
                is_staff=getattr(request.user, 'is_staff', False)
            )
            serializer = TicketMessageSerializer(msg)
            return Response(serializer.data, status=status.HTTP_201_CREATED)
