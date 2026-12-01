import { api, type PaginatedResponse } from "./client";

export interface Notice {
    id: string;
    title: string;
    body: string;
    is_pinned: boolean;
    is_active: boolean;
    created_by_name: string;
    created_at: string;
}

export const noticeService = {
    list: async (params: { search?: string } = {}) => {
        const { data } = await api.get<PaginatedResponse<Notice>>("/notices/", { params });
        return data;
    },
    create: async (payload: { title: string; body: string; is_pinned?: boolean }) => {
        const { data } = await api.post<Notice>("/notices/", payload);
        return data;
    },
    update: async (id: string, payload: Partial<Notice>) => {
        const { data } = await api.patch<Notice>(`/notices/${id}/`, payload);
        return data;
    },
    remove: async (id: string) => {
        await api.delete(`/notices/${id}/`);
    },
    bulkDelete: async (ids: string[]) => {
        await api.post(`/notices/bulk-delete/`, { ids });
    },
};