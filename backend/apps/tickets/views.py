from rest_framework import viewsets, status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.decorators import action
from rest_framework.views import APIView
from rest_framework.permissions import AllowAny
from django.conf import settings
from django.utils.crypto import constant_time_compare
from django.db.models import Q
from apps.rbac.constants import PartnerPrivilege, Privilege
from apps.rbac.permissions import HasAnyPrivilege
from apps.rbac.scoping import scope_cloud_users
from apps.users.models import CloudUser
from .models import Ticket, TicketMessage
from .serializers import TicketSerializer, TicketMessageSerializer
from .integration import create_support_token

class TicketViewSet(viewsets.ModelViewSet):
    serializer_class = TicketSerializer

    def get_permissions(self):
        role = getattr(self.request.user, "role", "")
        if self.action in ("list", "retrieve", "create", "cloud_users"):
            return [IsAuthenticated()]
        if role == "CLOUD_USER":
            return [HasAnyPrivilege()]
        if role in ("RESELLER", "PARTNER") or (role == "EMPLOYEE" and getattr(self.request.user, "employer_type", "") in ("PARTNER", "RESELLER")):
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
        queryset = Ticket.objects.select_related('created_by', 'cloud_user', 'owner_partner', 'owner_reseller').all().order_by('-created_at')
        role = getattr(self.request.user, "role", "")
        user = self.request.user
        emp_type = getattr(user, "employer_type", "")
        if role == "CLOUD_USER":
            queryset = queryset.filter(cloud_user_id=user.id)
        elif role == "PARTNER":
            queryset = queryset.filter(owner_partner_id=user.partner_profile.id)
        elif role == "RESELLER":
            queryset = queryset.filter(owner_reseller_id=user.reseller_profile.id)
        elif role == "EMPLOYEE" and emp_type == "PARTNER":
            queryset = queryset.filter(owner_partner_id=user.parent_partner_id)
        elif role == "EMPLOYEE" and emp_type == "RESELLER":
            queryset = queryset.filter(owner_reseller_id=user.parent_reseller_id)
        elif role == "EMPLOYEE" and not user.has_privilege(Privilege.VIEW_ALL_TICKETS):
            queryset = queryset.filter(Q(assigned_to=user) | Q(created_by=user))
        search = self.request.query_params.get('search', None)
        if search:
            queryset = queryset.filter(
                Q(subject__icontains=search) | Q(description__icontains=search)
            )
        return queryset

    def perform_create(self, serializer):
        user = self.request.user
        role = getattr(user, "role", "")
        data = serializer.validated_data
        subject = data.get('subject') or data.get('server_name') or 'Support request'
        if role == 'CLOUD_USER':
            cloud_user = CloudUser.objects.select_related('target_server').get(pk=user.id)
            server_name = cloud_user.server_name or cloud_user.vm_name or (cloud_user.target_server.name if cloud_user.target_server else '')
            ticket = serializer.save(
                created_by=None, cloud_user=cloud_user,
                customer_phone=cloud_user.phone, customer_name=cloud_user.full_name,
                account_type=cloud_user.subscription_type or '', server_name=server_name,
                subject=subject,
            )
            try:
                ticket.external_token_id = create_support_token(ticket)
            except Exception:
                ticket.delete()
                raise
            ticket.save(update_fields=["external_token_id", "updated_at"])
            return
        partner = reseller = None
        if role == 'PARTNER': partner = user.partner_profile
        elif role == 'RESELLER': reseller = user.reseller_profile; partner = reseller.partner
        elif role == 'EMPLOYEE' and user.parent_partner_id: partner = user.parent_partner
        elif role == 'EMPLOYEE' and user.parent_reseller_id: reseller = user.parent_reseller; partner = reseller.partner
        ticket = serializer.save(created_by=user, owner_partner=partner, owner_reseller=reseller, subject=subject)
        try:
            ticket.external_token_id = create_support_token(ticket)
        except Exception:
            ticket.delete()
            raise
        ticket.save(update_fields=["external_token_id", "updated_at"])

    @action(detail=False, methods=['get'], url_path='cloud-users')
    def cloud_users(self, request):
        users = scope_cloud_users(CloudUser.objects.select_related('target_server').filter(status__in=['ACTIVE', 'EXPIRED']), request.user)
        return Response([{
            'id': str(user.id), 'name': user.full_name, 'phone': user.phone,
            'account_type': user.subscription_type or '',
            'server_name': user.server_name or user.vm_name or (user.target_server.name if user.target_server else ''),
        } for user in users.order_by('first_name', 'last_name')])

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


class PortalTicketStatusView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]

    def post(self, request):
        expected = getattr(settings, "PORTAL_SYNC_SECRET", "")
        provided = request.headers.get("X-Portal-Sync-Secret", "")
        if not expected or not constant_time_compare(expected, provided):
            return Response({"detail": "Integration authentication failed."}, status=status.HTTP_401_UNAUTHORIZED)
        ticket_id = str(request.data.get("server_ticket_id", "")).strip()
        token_id = str(request.data.get("support_token_id", "")).strip()
        ticket_status = str(request.data.get("status", "")).strip()
        status_map = {"OPEN": "OPEN", "IN_PROGRESS": "IN_PROGRESS", "RESOLVED": "RESOLVED"}
        if not ticket_id or not token_id or ticket_status not in status_map:
            return Response({"detail": "A valid ticket id and status are required."}, status=status.HTTP_422_UNPROCESSABLE_ENTITY)
        ticket = Ticket.objects.filter(id=ticket_id, external_token_id=token_id).first()
        if not ticket:
            return Response({"detail": "Linked ticket not found."}, status=status.HTTP_404_NOT_FOUND)
        if ticket.status != status_map[ticket_status]:
            ticket.status = status_map[ticket_status]
            ticket.save(update_fields=["status", "updated_at"])
        return Response({"status": status_map[ticket_status]})
