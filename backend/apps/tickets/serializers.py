from rest_framework import serializers
from .models import Ticket, TicketMessage

class TicketSerializer(serializers.ModelSerializer):
    created_by_name = serializers.CharField(source='created_by.username', read_only=True)
    assigned_to_name = serializers.CharField(source='assigned_to.username', read_only=True, default=None)

    class Meta:
        model = Ticket
        fields = '__all__'
        read_only_fields = ['id', 'created_by', 'assigned_to', 'created_at', 'updated_at']

class TicketMessageSerializer(serializers.ModelSerializer):
    sender_name = serializers.CharField(source='sender.username', read_only=True)

    class Meta:
        model = TicketMessage
        fields = '__all__'
        read_only_fields = ['id', 'ticket', 'sender', 'is_staff', 'created_at']