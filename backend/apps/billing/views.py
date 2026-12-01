from rest_framework import permissions, status
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.rbac.constants import PartnerPrivilege, Privilege, ResellerPrivilege
from apps.rbac.scoping import scope_cloud_users
from apps.settings.services import calculate_price
from apps.settings.models import SystemSettings
from apps.users.models import CloudUser

from .models import OrderHistory


def _can_purchase(user):
    role = getattr(user, "role", "")
    if role == "SUPER_ADMIN" or getattr(user, "is_super_admin", False) or getattr(user, "is_superuser", False):
        return True
    if role == "EMPLOYEE":
        code = {
            "SYSTEM": Privilege.MANAGE_PURCHASES,
            "PARTNER": PartnerPrivilege.PARTNER_MANAGE_PURCHASES,
            "RESELLER": ResellerPrivilege.RESELLER_MANAGE_PURCHASES,
        }.get(getattr(user, "employer_type", ""))
        return bool(code and user.has_privilege(code))
    code = PartnerPrivilege.PARTNER_MANAGE_PURCHASES if role == "PARTNER" else ResellerPrivilege.RESELLER_MANAGE_PURCHASES
    return role in ("PARTNER", "RESELLER") and user.has_privilege(code)


def _can_view_orders(user):
    role = getattr(user, "role", "")
    if role == "SUPER_ADMIN" or getattr(user, "is_super_admin", False) or getattr(user, "is_superuser", False):
        return True
    if role == "EMPLOYEE":
        codes = {
            "SYSTEM": (Privilege.MANAGE_PURCHASES, Privilege.VIEW_PAYMENT_HISTORY),
            "PARTNER": (PartnerPrivilege.PARTNER_MANAGE_PURCHASES, PartnerPrivilege.PARTNER_VIEW_BILLING),
            "RESELLER": (ResellerPrivilege.RESELLER_MANAGE_PURCHASES, ResellerPrivilege.RESELLER_VIEW_BILLING),
        }.get(getattr(user, "employer_type", ""), ())
        return any(user.has_privilege(code) for code in codes)
    codes = (PartnerPrivilege.PARTNER_MANAGE_PURCHASES, PartnerPrivilege.PARTNER_VIEW_BILLING) if role == "PARTNER" else (ResellerPrivilege.RESELLER_MANAGE_PURCHASES, ResellerPrivilege.RESELLER_VIEW_BILLING)
    return role in ("PARTNER", "RESELLER") and any(user.has_privilege(code) for code in codes)


class SubmitPaymentOrderView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        if not _can_view_orders(request.user):
            return Response({"detail": "You do not have purchase history permission."}, status=status.HTTP_403_FORBIDDEN)
        visible_users = scope_cloud_users(CloudUser.objects.all(), request.user)
        orders = OrderHistory.objects.select_related("target_cloud_user").filter(target_cloud_user__in=visible_users)
        return Response([{
            "id": str(order.pk), "type": order.order_type,
            "username": order.target_cloud_user.username if order.target_cloud_user else "—",
            "user_name": order.target_cloud_user.full_name if order.target_cloud_user else "—",
            "billing_cycle": order.billing_cycle, "amount": str(order.amount_inr),
            "payment_method": order.payment_method, "payment_reference": order.payment_reference,
            "status": order.status, "date": order.created_at.isoformat(),
        } for order in orders[:500]])

    def post(self, request):
        if not _can_purchase(request.user):
            return Response({"detail": "You do not have purchase permission."}, status=status.HTTP_403_FORBIDDEN)
        user_id = request.data.get("user_id")
        order_type = str(request.data.get("type", "")).upper()
        duration = str(request.data.get("billing_cycle", "YEARLY")).upper()
        method_code = str(request.data.get("payment_method", "")).upper()
        reference = str(request.data.get("payment_reference", "")).strip()
        if order_type not in ("VM", "RENTAL") or duration not in ("MONTHLY", "QUARTERLY", "SEMIANNUAL", "YEARLY"):
            return Response({"detail": "Invalid subscription type or billing cycle."}, status=400)
        if method_code not in ("UPI", "BANK", "OTHER") or not reference:
            return Response({"detail": "Select a payment method and enter the payment reference / transaction ID."}, status=400)

        cfg = SystemSettings.load().payment_config or {}
        if not any(m.get("code") == method_code and m.get("enabled") for m in cfg.get("methods", [])):
            return Response({"detail": "That payment method is not currently enabled."}, status=400)
        cloud_user = scope_cloud_users(
            CloudUser.objects.select_related("target_server", "owner_partner"), request.user
        ).filter(pk=user_id).first()
        if not cloud_user:
            return Response({"detail": "User not found or not accessible."}, status=404)
        if cloud_user.subscription_type != order_type:
            return Response({"detail": "Selected user does not match this subscription type."}, status=400)

        cpu, ram, ssd = cloud_user.cpu_cores, cloud_user.ram_limit_gb, cloud_user.storage_quota_gb
        if order_type == "VM" and cloud_user.target_server:
            from apps.users.serializers import resolve_vm_server_specs
            specs = resolve_vm_server_specs(cloud_user.target_server)
            cpu = specs["cpu_cores"] or cpu
            ram = specs["ram_limit_gb"] or ram
            ssd = specs["storage_quota_gb"] if specs["storage_quota_gb"] is not None else ssd
        if not cpu or not ram or not ssd:
            return Response({"detail": "This user does not have complete CPU, RAM, and storage configuration."}, status=400)
        badge = cloud_user.owner_partner.badge if cloud_user.owner_partner_id else "BASE"
        quote = calculate_price(cpu, ram, ssd, badge, duration)
        order = OrderHistory.objects.create(
            user=request.user,
            target_cloud_user=cloud_user,
            order_type=order_type,
            billing_cycle=duration,
            base_amount=quote["base_price"],
            discount_amount=quote["discount_amount"],
            maintenance_amount=quote["maintenance_charge"],
            tax_amount=quote["gst_amount"],
            amount_inr=quote["total"],
            status="PENDING",
            payment_method=method_code,
            payment_reference=reference[:255],
            resource_snapshot={"cpu": cpu, "ram_gb": ram, "ssd_gb": ssd, "badge": badge},
        )
        return Response({"id": str(order.pk), "status": order.status, "amount_inr": str(order.amount_inr)}, status=status.HTTP_201_CREATED)
