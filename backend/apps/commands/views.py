from django.db.models import Q
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from apps.commands.completion import (
    command_failure_response,
    reconcile_command_if_offline_or_stalled,
    wait_for_command_completion,
)
from apps.rbac.constants import Privilege
from apps.rbac.permissions import HasAnyPrivilege

from .models import AgentCommand
from .serializers import AgentCommandSerializer


class AgentCommandViewSet(viewsets.ModelViewSet):
    serializer_class = AgentCommandSerializer

    def get_permissions(self):
        if self.action == "command_status":
            return [IsAuthenticated()]
        action_privileges = {
            "list": Privilege.VIEW_AGENT_COMMANDS,
            "retrieve": Privilege.VIEW_AGENT_COMMANDS,
            "pending": Privilege.VIEW_AGENT_COMMANDS,
            "create": Privilege.EXECUTE_AGENT_COMMANDS,
            "retry": Privilege.RETRY_AGENT_COMMANDS,
            "destroy": Privilege.CANCEL_AGENT_COMMANDS,
            "bulk_delete": Privilege.CANCEL_AGENT_COMMANDS,
            "clear_all": Privilege.CANCEL_AGENT_COMMANDS,
        }
        self.required_privilege = action_privileges.get(self.action)
        self.required_partner_privilege = None
        self.allow_reseller = False
        return [HasAnyPrivilege()]

    def get_queryset(self):
        qs = AgentCommand.objects.all().select_related("user", "target_server").order_by("-created_at")
        search = self.request.query_params.get("search")
        cmd_status = self.request.query_params.get("status")
        server_id = self.request.query_params.get("server_id") or self.request.query_params.get("serverId")

        if search:
            qs = qs.filter(
                Q(command_type__icontains=search) |
                Q(user__username__icontains=search) |
                Q(error_message__icontains=search)
            )
        if cmd_status and cmd_status.upper() != "ALL":
            qs = qs.filter(status=cmd_status.upper())
        if server_id and server_id.lower() != "all":
            qs = qs.filter(target_server_id=server_id)

        return qs

    def list(self, request, *args, **kwargs):
        queryset = self.filter_queryset(self.get_queryset())
        page = self.paginate_queryset(queryset)
        items = page if page is not None else list(queryset)
        for cmd in items:
            if cmd.status in (
                AgentCommand.Status.PENDING,
                AgentCommand.Status.RUNNING,
                AgentCommand.Status.RETRYING,
            ):
                reconcile_command_if_offline_or_stalled(cmd)
        if page is not None:
            serializer = self.get_serializer(page, many=True)
            return self.get_paginated_response(serializer.data)
        serializer = self.get_serializer(items, many=True)
        return Response(serializer.data)

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        cmd = serializer.save(created_by=request.user)
        cmd = wait_for_command_completion(cmd)
        err = command_failure_response(cmd)
        if err is not None:
            return err
        return Response(self.get_serializer(cmd).data, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=["post"])
    def retry(self, request, pk=None):
        cmd = self.get_object()
        cmd.status = AgentCommand.Status.PENDING
        cmd.error_message = ""
        cmd.attempts = 0
        cmd.result = None
        cmd.dispatched_at = None
        cmd.completed_at = None
        cmd.save()

        cmd = wait_for_command_completion(cmd)
        err = command_failure_response(cmd)
        if err is not None:
            return err
        return Response({"status": "ok", "message": "Command executed successfully"})

    @action(detail=False, methods=["post"], url_path="bulk-delete")
    def bulk_delete(self, request):
        ids = request.data.get("ids", [])
        if not ids:
            return Response({"error": "No command IDs provided"}, status=status.HTTP_400_BAD_REQUEST)
        AgentCommand.objects.filter(id__in=ids).exclude(status__in=["PENDING", "RUNNING"]).delete()
        return Response(status=status.HTTP_204_NO_CONTENT)

    @action(detail=False, methods=["post"], url_path="clear-all")
    def clear_all(self, request):
        AgentCommand.objects.exclude(status__in=["PENDING", "RUNNING"]).delete()
        return Response({"message": "Command history cleared"}, status=status.HTTP_200_OK)

    @action(detail=False, methods=["get"])
    def pending(self, request):
        qs = self.get_queryset().filter(status=AgentCommand.Status.PENDING)[:50]
        return Response(self.get_serializer(qs, many=True).data)

    @action(detail=True, methods=["get"], url_path="status")
    def command_status(self, request, pk=None):
        cmd = AgentCommand.objects.select_related("target_server").filter(pk=pk).first()
        if cmd is None:
            return Response({"detail": "Command not found"}, status=status.HTTP_404_NOT_FOUND)
        is_super = getattr(request.user, "role", "") == "SUPER_ADMIN" or getattr(request.user, "is_super_admin", False) or getattr(request.user, "is_superuser", False)
        if not is_super and cmd.created_by_id != request.user.id:
            if not HasAnyPrivilege.user_has_privilege(request.user, Privilege.VIEW_AGENT_COMMANDS):
                return Response({"detail": "Permission denied"}, status=status.HTTP_403_FORBIDDEN)
        cmd = reconcile_command_if_offline_or_stalled(cmd)
        return Response({
            "id": str(cmd.id),
            "command_type": cmd.command_type,
            "status": cmd.status,
            "attempts": cmd.attempts,
            "max_attempts": cmd.max_attempts,
            "error_message": cmd.error_message or "",
            "user_id": str(cmd.user_id) if cmd.user_id else None,
        })
