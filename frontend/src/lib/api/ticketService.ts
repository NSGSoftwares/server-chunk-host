import { api, type PaginatedResponse } from "./client";

export type TicketStatus = "OPEN" | "IN_PROGRESS" | "RESOLVED" | "CLOSED";
export type TicketPriority = "LOW" | "NORMAL" | "HIGH" | "URGENT";

export interface Ticket {
    id: string;
    subject: string;
    description: string;
    customer_phone: string;
    customer_name: string;
    account_type: string;
    server_name: string;
    cloud_user_name?: string;
    status: TicketStatus;
    priority: TicketPriority;
    created_by_name: string;
    assigned_to_name: string | null;
    created_at: string;
    updated_at: string;
}

export interface TicketMessage {
    id: string;
    message: string;
    sender_name: string;
    is_staff: boolean;
    created_at: string;
}

export const ticketService = {
    list: async (params: { search?: string; status?: string } = {}) => {
        const { data } = await api.get<PaginatedResponse<Ticket>>("/tickets/", { params });
        return data;
    },
    get: async (id: string) => {
        const { data } = await api.get<Ticket>(`/tickets/${id}/`);
        return data;
    },
    create: async (payload: { subject?: string; description: string; priority?: TicketPriority; customer_phone?: string; customer_name?: string; account_type?: "VM" | "RENTAL" | ""; server_name?: string }) => {
        const { data } = await api.post<Ticket>("/tickets/", payload);
        return data;
    },
    cloudUsers: async () => {
        const { data } = await api.get<Array<{id:string;name:string;phone:string;account_type:string;server_name:string}>>("/tickets/cloud-users/");
        return data;
    },
    update: async (id: string, payload: Partial<Ticket>) => {
        const { data } = await api.patch<Ticket>(`/tickets/${id}/`, payload);
        return data;
    },
    updateStatus: async (id: string, status: TicketStatus) => {
        const { data } = await api.patch<Ticket>(`/tickets/${id}/`, { status });
        return data;
    },
    delete: async (id: string) => {
        await api.delete(`/tickets/${id}/`);
    },
    bulkDelete: async (ids: string[]) => {
        await api.post(`/tickets/bulk-delete/`, { ids });
    },
    listMessages: async (id: string) => {
        const { data } = await api.get<TicketMessage[]>(`/tickets/${id}/messages/`);
        return data;
    },
    addMessage: async (id: string, message: string) => {
        const { data } = await api.post<TicketMessage>(`/tickets/${id}/messages/`, { message });
        return data;
    },
};
