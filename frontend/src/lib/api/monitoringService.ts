// src/lib/api/monitoringService.ts
import { isAxiosError } from "axios";
import { api } from "./client";
import type { ServerMetrics, MetricPeriod } from "@/types/monitoring.types";

export interface AgentSummary {
    id: string;
    host_name?: string;
    hostname?: string;
    ip_address?: string;
    status?: string;
}

export const monitoringService = {
    /**
     * Latest metrics reading. If `serverId` is given, backend scopes
     * to that server; else returns aggregated / default host.
     */
    current: async (serverId?: string): Promise<ServerMetrics | null> => {
        try {
            const { data } = await api.get<ServerMetrics>("/monitoring/current/", {
                params: serverId ? { server_id: serverId } : {},
            });
            return data;
        } catch (error) {
            if (isAxiosError(error) && error.response?.status === 404) return null;
            throw error;
        }
    },

    /**
     * Historical metrics over `period`. Optionally scoped to `serverId`.
     */
    history: async (
        period: MetricPeriod = "24h",
        serverId?: string,
    ): Promise<ServerMetrics[]> => {
        try {
            const { data } = await api.get<ServerMetrics[]>("/monitoring/history/", {
                params: {
                    period,
                    ...(serverId ? { server_id: serverId } : {}),
                },
            });
            return data;
        } catch (error) {
            if (isAxiosError(error) && error.response?.status === 404) return [];
            throw error;
        }
    },

    summary: async () => {
        try {
            const { data } = await api.get("/monitoring/summary/");
            return data;
        } catch (error) {
            if (isAxiosError(error) && error.response?.status === 404) return null;
            throw error;
        }
    },

    listAgents: async (): Promise<{ results: AgentSummary[] }> => {
        try {
            const { data } = await api.get<{ results: AgentSummary[] } | AgentSummary[]>(
                "/monitoring/agents/"
            );
            if (Array.isArray(data)) return { results: data };
            return data ?? { results: [] };
        } catch (error) {
            if (isAxiosError(error) && error.response?.status === 404) {
                return { results: [] };
            }
            throw error;
        }
    },
};