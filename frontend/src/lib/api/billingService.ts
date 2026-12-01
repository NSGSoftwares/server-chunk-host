import { api } from "./client";

export const billingService = {
    listOrders: async (): Promise<Array<{
        id: string; type: string; username: string; user_name: string; billing_cycle: string;
        amount: string; payment_method: string; payment_reference: string; status: string; date: string;
    }>> => (await api.get("/billing/orders/")).data,
    submitPayment: async (payload: {
        user_id: string;
        type: "VM" | "RENTAL";
        billing_cycle: "MONTHLY" | "QUARTERLY" | "SEMIANNUAL" | "YEARLY";
        payment_method: string;
        payment_reference: string;
    }): Promise<{ id: string; status: string; amount_inr: string }> =>
        (await api.post("/billing/orders/", payload)).data,
};
