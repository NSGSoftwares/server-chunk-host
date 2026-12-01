from typing import Any

from rest_framework          import status
from rest_framework.response import Response
from rest_framework.views    import exception_handler


def custom_exception_handler(exc: Exception, context: dict[str, Any]) -> Response:
    """Unified error envelope: {message, code, details}."""
    response = exception_handler(exc, context)

    if response is None:
        return Response(
            {"message": "Internal server error", "code": "server_error"},
            status=status.HTTP_500_INTERNAL_SERVER_ERROR,
        )

    data:    Any = response.data
    message: str = "An error occurred"
    details: dict[str, Any] = {}

    if isinstance(data, dict):
        if "detail" in data:
            message = str(data["detail"])
        else:
            details = data
            message = "Validation error"
    elif isinstance(data, list) and data:
        message = str(data[0])

    return Response(
        {
            "message": message,
            "code":    f"error_{response.status_code}",
            "details": details,
        },
        status=response.status_code,
    )