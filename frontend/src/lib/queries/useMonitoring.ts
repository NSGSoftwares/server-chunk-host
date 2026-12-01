"use client";

import { useQuery } from "@tanstack/react-query";
import { monitoringService } from "@/lib/api/monitoringService";
import { qk } from "./keys";
import type { MetricPeriod } from "@/types/monitoring.types";

/**
 * Live current metrics — optionally scoped to a single server.
 * @param enabled toggle the query on/off
 * @param serverId scope metrics to a specific registered server
 */
export function useCurrentMetrics(
    enabled = true,
    serverId?: string,
) {
    return useQuery({
        queryKey: [...qk.metricsCurrent, serverId ?? "all"],
        queryFn: () => monitoringService.current(serverId),
        retry: false,
        enabled,
    });
}

/**
 * Historical metrics for a period, optionally scoped to a server.
 */
export function useMetricsHistory(
    period: MetricPeriod = "24h",
    serverId?: string,
) {
    return useQuery({
        queryKey: [...qk.metricsHistory(period), serverId ?? "all"],
        queryFn: () => monitoringService.history(period, serverId),
        staleTime: 30_000,
        retry: false,
    });
}
