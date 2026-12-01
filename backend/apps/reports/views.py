import csv
import io
from django.http import FileResponse, HttpResponse
from rest_framework import viewsets, status
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated
from apps.rbac.constants import PartnerPrivilege, Privilege
from apps.rbac.permissions import HasAnyPrivilege, IsSuperAdmin

from .models import Report
from .serializers import ReportSerializer, GenerateReportSerializer


class ReportViewSet(viewsets.ModelViewSet):
    serializer_class = ReportSerializer
    http_method_names = ["get", "post", "delete", "head", "options"]

    def get_permissions(self):
        if self.action in ("destroy", "bulk_delete"):
            return [IsSuperAdmin()]
        admin_codes = {
            "list": Privilege.VIEW_REPORTS,
            "retrieve": Privilege.VIEW_REPORTS,
            "generate": Privilege.VIEW_REPORTS,
            "download": Privilege.EXPORT_REPORTS,
        }
        partner_codes = {
            "list": PartnerPrivilege.PARTNER_VIEW_MY_REPORTS,
            "retrieve": PartnerPrivilege.PARTNER_VIEW_MY_REPORTS,
            "generate": PartnerPrivilege.PARTNER_VIEW_MY_REPORTS,
            "download": PartnerPrivilege.PARTNER_EXPORT_REPORTS,
        }
        self.required_privilege = admin_codes.get(self.action)
        self.required_partner_privilege = partner_codes.get(self.action)
        self.allow_reseller = False
        return [HasAnyPrivilege()]

    def get_queryset(self):
        user = self.request.user
        qs = Report.objects.all()
        if getattr(user, "is_super_admin", False) or (
            getattr(user, "role", "") == "EMPLOYEE" and getattr(user, "employer_type", "") == "SYSTEM"
        ):
            return qs
        return qs.filter(created_by=user)

    def destroy(self, request, *args, **kwargs):
        instance = self.get_object()
        # delete file from storage if present
        if instance.file:
            instance.file.delete(save=False)
        instance.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)

    @action(detail=False, methods=["post"], url_path="generate")
    def generate(self, request):
        srz = GenerateReportSerializer(data=request.data)
        srz.is_valid(raise_exception=True)
        data = srz.validated_data
        report_type = data["report_type"]

        report = Report.objects.create(
            title=f"{report_type.capitalize()} Report ({data['date_from']} to {data['date_to']})",
            report_type=report_type,
            date_from=data["date_from"],
            date_to=data["date_to"],
            status=Report.ReportStatus.READY,
            created_by=request.user,
        )
        return Response(
            ReportSerializer(report, context={"request": request}).data,
            status=status.HTTP_201_CREATED,
        )

    @action(detail=True, methods=["get"], url_path="download")
    def download(self, request, pk=None):
        report = self.get_object()

        # 1) Real uploaded file
        if report.file:
            return FileResponse(
                report.file.open("rb"),
                as_attachment=True,
                filename=report.file.name.split("/")[-1],
            )

        # 2) Fallback CSV so Download always works even without a stored file
        buffer = io.StringIO()
        writer = csv.writer(buffer)
        writer.writerow(["Report ID", "Title", "Type", "Date From", "Date To", "Status", "Created At"])
        writer.writerow([
            str(report.id),
            report.title,
            report.report_type,
            report.date_from.isoformat(),
            report.date_to.isoformat(),
            report.status,
            report.created_at.isoformat(),
        ])
        writer.writerow([])
        writer.writerow(["Note", "No binary file attached — exported metadata CSV fallback"])

        response = HttpResponse(buffer.getvalue(), content_type="text/csv")
        safe_name = report.title.replace(" ", "_").replace("/", "-")
        response["Content-Disposition"] = f'attachment; filename="{safe_name}.csv"'
        return response

    @action(detail=False, methods=["post"], url_path="bulk-delete")
    def bulk_delete(self, request):
        ids = request.data.get("ids") or []
        if not isinstance(ids, list) or not ids:
            return Response({"message": "ids must be a non-empty list"}, status=400)

        qs = self.get_queryset().filter(id__in=ids)
        # clean files
        for r in qs:
            if r.file:
                r.file.delete(save=False)
        deleted, _ = qs.delete()
        return Response({"deleted": deleted}, status=status.HTTP_200_OK)
