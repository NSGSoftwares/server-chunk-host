import { useQuery } from "@tanstack/react-query";
import { serverService, type ServerListParams } from "@/lib/api/serverService";
import type { MetricPeriod } from "@/types/monitoring.types";
import type { Server } from "@/types/server.types";

export function useServers(params: ServerListParams = {}) {
    return useQuery({
        queryKey: ["servers", "list", params],
        queryFn: () => serverService.list(params),
    });
}

export function useServer(id: string | undefined) {
    return useQuery({
        queryKey: ["server", id],
        queryFn: () => serverService.get(id!),
        enabled: !!id,
    });
}

export function useServerHistory(
    id: string | undefined,
    period: MetricPeriod = "24h",
) {
    return useQuery({
        queryKey: ["server", id, "history", period],
        queryFn: () => serverService.history(id!, period),
        enabled: !!id,
        staleTime: 30_000,
    });
}

export function useServerDisks(id: string | undefined) {
    return useQuery({
        queryKey: ["server", id, "disks"],
        queryFn: () => serverService.disks(id!),
        enabled: !!id,
    });
}

export function useServerProcesses(id: string | undefined) {
    return useQuery({
        queryKey: ["server", id, "processes"],
        queryFn: () => serverService.processes(id!),
        enabled: !!id,
    });
}

export function useServerIncidents(id: string | undefined) {
    return useQuery({
        queryKey: ["server", id, "incidents"],
        queryFn: () => serverService.incidents(id!),
        enabled: !!id,
    });
}

/** Dropdown-friendly list of registered servers. */
export function useServerOptions(enabled = true, includeUnregistered = false) {
    return useQuery({
        queryKey: ["servers", "options", includeUnregistered],
        queryFn: async () => {
            const all = await serverService.listAll();

            return all
                .filter((s) => includeUnregistered || s.status !== "UNREGISTERED")
                .map((s) => {
                    const online = isAgentOnline(s);
                    return {
                        label: `${s.name} • Agent ${online ? "Online" : "Offline"}`,
                        value: s.id,
                        disabled: !online,
                        raw: {
                            ...s,
                            status: online ? "ONLINE" as const : "OFFLINE" as const,
                        },
                    };
                });
        },
        staleTime: 30_000,
        refetchInterval: includeUnregistered ? 5_000 : false,
        enabled,
    });
}

export function isAgentOnline(server: Server) {
    if (!server.last_seen_at) return false;

    const lastSeen = Date.parse(server.last_seen_at);
    const serverTime = server.server_time ? Date.parse(server.server_time) : Date.now();
    const age = serverTime - lastSeen;

    return Number.isFinite(age) && age >= 0 && age < 15_000;
}
