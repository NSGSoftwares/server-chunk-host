from django_filters import rest_framework as filters

from .models import CloudUser


class CloudUserFilter(filters.FilterSet):
    status         = filters.CharFilter(field_name="status", lookup_expr="iexact")
    created_after  = filters.DateFilter(field_name="created_at", lookup_expr="gte")
    created_before = filters.DateFilter(field_name="created_at", lookup_expr="lte")

    class Meta:
        model  = CloudUser
        fields = ["status"]