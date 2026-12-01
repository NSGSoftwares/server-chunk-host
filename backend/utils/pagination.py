from typing import Any

from rest_framework.pagination import PageNumberPagination
from rest_framework.response   import Response


class StandardResultsSetPagination(PageNumberPagination):
    """20 items per page by default, override with ?page_size=N."""

    page_size             = 20
    page_size_query_param = "page_size"
    max_page_size         = 200

    def get_paginated_response(self, data: list[Any]) -> Response:
        return Response({
            "results":      data,
            "count":        self.page.paginator.count,
            "next":         self.get_next_link(),
            "previous":     self.get_previous_link(),
            "total_pages":  self.page.paginator.num_pages,
            "current_page": self.page.number,
        })