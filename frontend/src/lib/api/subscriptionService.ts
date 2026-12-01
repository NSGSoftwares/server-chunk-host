import { api, type PaginatedResponse } from "./client";
import type { Subscription } from "@/types/subscription.types";

export interface AssignVmPayload {
    userId: string | null;
    full_name: string;
    email: string;
    phone: string;
    vm_name: string;
    host_name: string;
    vm_username: string;
    bm?: string;
    start_date: string;
    end_date: string;
    amount: string | number;
    description?: string;
    target_server_id: string;
    assigned_drive: string;
    cpu_cores: string | number;
    storage_quota_gb: string | number;
    ram_limit_gb: string | number;
    opt_must_change_pass?: boolean;
    opt_cannot_change_pass?: boolean;
    opt_pass_never_expires?: boolean;
    opt_disabled?: boolean;
    block_main_drive?: boolean;
    block_control_panel?: boolean;
    grant_rdp?: boolean;
}

export interface AssignRentalPayload {
    userId: string | null;
    full_name: string;
    email: string;
    phone: string;
    server_name: string;
    host_name: string;
    username: string;
    rental_name: string;
    bm?: string;
    start_date: string;
    end_date: string;
    amount: string | number;
    max_connections: string | number;
}

export const subscriptionService = {
  list: async (params: { search?: string; status?: string } = {}): Promise<PaginatedResponse<Subscription>> => {
    const { data } = await api.get<PaginatedResponse<Subscription>>("/subscriptions/", { params });
    return data;
  },

  get: async (id: string): Promise<Subscription> => {
    const { data } = await api.get<Subscription>(`/subscriptions/${id}/`);
    return data;
  },

  renew: async (id: string, extend_days: number): Promise<Subscription> => {
    const { data } = await api.post<Subscription>(`/subscriptions/${id}/renew/`, { extend_days });
    return data;
  },

  suspend: async (id: string) => (await api.post(`/subscriptions/${id}/suspend/`)).data,
  cancel:  async (id: string) => (await api.post(`/subscriptions/${id}/cancel/`)).data,
  expiring: async (): Promise<Subscription[]> => (await api.get<Subscription[]>("/subscriptions/expiring/")).data,

  // ─── Added for Subscription Assignment Workflows ─────────────────
  assignVm: async (payload: AssignVmPayload) => {
    const { data } = await api.post("/subscriptions/assign-vm/", payload);
    return data;
  },

  assignRental: async (payload: AssignRentalPayload) => {
    const { data } = await api.post("/subscriptions/assign-rental/", payload);
    return data;
  },
};