import { api, type PaginatedResponse } from "./client";
import type {
    Server,
    ServerMetricPoint,
    DiskUsage,
    ServerProcess,
    ServerIncident,
    RegisterServerPayload,
    RegisterServerResponse,
} from "@/types/server.types";
import type { MetricPeriod } from "@/types/monitoring.types";

export interface ServerListParams {
    page?: number;
    page_size?: number;
    search?: string;
    status?: string;
    group?: string;
    ordering?: string;
}

export const serverService = {
    list: async (params: ServerListParams = {}) => {
        const { data } = await api.get<PaginatedResponse<Server>>("/servers/", {
            params,
        });
        return data;
    },

    listAll: async (): Promise<Server[]> => {
        const { data } = await api.get<PaginatedResponse<Server>>("/servers/", {
            params: { page_size: 500 },
        });
        return data.results;
    },

    setDefault: async (id: string) => {
        const { data } = await api.post(`/servers/${id}/set-default/`);
        return data;
    },

    get: async (id: string) => {
        const { data } = await api.get<Server>(`/servers/${id}/`);
        return data;
    },

    register: async (payload: RegisterServerPayload) => {
        const { data } = await api.post<RegisterServerResponse>(
            "/servers/",
            payload,
        );
        return data;
    },

    update: async (id: string, payload: Partial<Server>) => {
        const { data } = await api.patch<Server>(`/servers/${id}/`, payload);
        return data;
    },

    remove: async (id: string) => {
        await api.delete(`/servers/${id}/`);
    },

    regenerateKey: async (id: string) => {
        const { data } = await api.post<{ api_key: string }>(
            `/servers/${id}/regenerate-key/`,
        );
        return data;
    },

    history: async (id: string, period: MetricPeriod = "24h") => {
        const { data } = await api.get<ServerMetricPoint[]>(
            `/servers/${id}/metrics/history/`,
            { params: { period } },
        );
        return data;
    },

    disks: async (id: string) => {
        const { data } = await api.get<DiskUsage[]>(`/servers/${id}/disks/`);
        return data;
    },

    processes: async (id: string) => {
        const { data } = await api.get<ServerProcess[]>(
            `/servers/${id}/processes/`,
        );
        return data;
    },

    incidents: async (id: string) => {
        const { data } = await api.get<ServerIncident[]>(
            `/servers/${id}/incidents/`,
        );
        return data;
    },

    shutdown: async (id: string, payload: { reason?: string; delay_seconds?: number } = {}) => {
        const { data } = await api.post(`/servers/${id}/shutdown/`, payload);
        return data;
    },

    scheduleShutdown: async (id: string, payload: { validity_days?: number; scheduled_at?: string; reason?: string }) => {
        const { data } = await api.post(`/servers/${id}/schedule-shutdown/`, payload);
        return data;
    },

    cancelShutdown: async (id: string) => {
        const { data } = await api.post(`/servers/${id}/cancel-shutdown/`);
        return data;
    },

    refreshMetrics: async (id: string) => {
        const { data } = await api.post<Server>(`/servers/${id}/refresh-metrics/`);
        return data;
    },
};
