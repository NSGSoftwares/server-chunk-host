import httpx
from decouple import config
from rest_framework.exceptions import APIException


class PortalSyncUnavailable(APIException):
    status_code = 503
    default_detail = "Portal synchronization is unavailable."


def create_support_token(ticket):
    endpoint = config("SUPPORT_PORTAL_TOKEN_URL", default="").strip()
    secret = config("PORTAL_SYNC_SECRET", default="").strip()
    if not endpoint or not secret:
        raise PortalSyncUnavailable("Portal synchronization is not configured.")
    payload = {
        "server_ticket_id": str(ticket.id),
        "token_type": "cloud",
        "customer_name": ticket.customer_name,
        "phone": ticket.customer_phone,
        "cloud_user_type": "Rental" if ticket.account_type == "RENTAL" else "VM",
        "server_name": ticket.server_name,
        "problem_description": ticket.description,
        "priority": ticket.priority.title(),
    }
    try:
        response = httpx.post(endpoint, json=payload, headers={"X-Portal-Sync-Secret": secret}, timeout=12)
        response.raise_for_status()
        body = response.json()
        token = body.get("data") or {}
        token_id = token.get("id")
        if not token_id:
            raise ValueError("The support portal did not return a token id.")
        return str(token_id)
    except (httpx.HTTPError, ValueError) as exc:
        raise PortalSyncUnavailable("Could not create the linked support token. Please retry.") from exc
