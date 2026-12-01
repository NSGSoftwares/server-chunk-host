from django.urls import path

from .views import SubmitPaymentOrderView

urlpatterns = [
    path("orders/", SubmitPaymentOrderView.as_view(), name="submit-payment-order"),
]
