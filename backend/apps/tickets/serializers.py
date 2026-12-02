from rest_framework import serializers
from .models import Ticket, TicketMessage

class TicketSerializer(serializers.ModelSerializer):
    subject = serializers.CharField(required=False, allow_blank=True, max_length=255)
    assigned_to_name = serializers.CharField(source='assigned_to.username', read_only=True, default=None)
    cloud_user_name = serializers.CharField(source='cloud_user.full_name', read_only=True, default="")
    created_by_name = serializers.SerializerMethodField()

    def get_created_by_name(self, obj):
        return obj.created_by.username if obj.created_by else (obj.cloud_user.username if obj.cloud_user else "Cloud user")

    def validate(self, attrs):
        request = self.context.get('request')
        is_cloud = getattr(getattr(request, 'user', None), 'role', '') == 'CLOUD_USER'
        if is_cloud:
            attrs['priority'] = 'NORMAL'
        elif self.instance is None:
            if not attrs.get('customer_phone', '').strip():
                raise serializers.ValidationError({'customer_phone': 'Phone number is required.'})
            if attrs.get('account_type') not in ('VM', 'RENTAL'):
                raise serializers.ValidationError({'account_type': 'Select VM or Rental.'})
        return attrs

    class Meta:
        model = Ticket
        fields = '__all__'
        read_only_fields = ['id', 'created_by', 'assigned_to', 'cloud_user', 'external_token_id', 'owner_partner', 'owner_reseller', 'created_at', 'updated_at']

class TicketMessageSerializer(serializers.ModelSerializer):
    sender_name = serializers.CharField(source='sender.username', read_only=True)

    class Meta:
        model = TicketMessage
        fields = '__all__'
        read_only_fields = ['id', 'ticket', 'sender', 'is_staff', 'created_at']
