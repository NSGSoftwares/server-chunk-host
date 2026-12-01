import { api } from "./client";
import type {
    MasterAccount, CreateAccountPayload, AssignRolePayload,
} from "@/types/account.types";

interface Paginated<T> { results: T[]; count?: number }

export const masterAccountService = {
    list: async (params: { pending?: boolean; search?: string } = {}) => {
        const { data } = await api.get<Paginated<MasterAccount>>("/rbac/accounts/", {
            params: { pending: params.pending, search: params.search },
        });
        return data.results ?? [];
    },

    get: async (id: string) => {
        const { data } = await api.get<MasterAccount>(`/rbac/accounts/${id}/`);
        return data;
    },

    create: async (payload: CreateAccountPayload): Promise<MasterAccount> => {
        const { data } = await api.post<MasterAccount>("/rbac/accounts/", payload);
        return data;
    },

    assignRole: async (id: string, payload: AssignRolePayload): Promise<MasterAccount> => {
        const { data } = await api.post<MasterAccount>(
            `/rbac/accounts/${id}/assign-role/`,
            payload
        );
        return data;
    },

     changeRole: async (id: string): Promise<MasterAccount> => {
        const { data } = await api.post<MasterAccount>(
            `/rbac/accounts/change-role/${id}/`,
            { confirm: true },
        );
        return data;
    },

    remove: async (id: string): Promise<void> => {
        await api.delete(`/rbac/accounts/${id}/`);
    },
};