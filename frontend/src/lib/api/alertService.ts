import { api, type PaginatedResponse } from "./client";
import type { Alert, AlertListParams } from "@/types/alert.types";

export const alertService = {
    list: async (params: AlertListParams = {}): Promise<PaginatedResponse<Alert>> => {
        const { data } = await api.get<PaginatedResponse<Alert>>("/alerts/", { params });
        return data;
    },

    resolve: async (id: string): Promise<Alert> => {
        const { data } = await api.post<Alert>(`/alerts/${id}/resolve/`);
        return data;
    },
};