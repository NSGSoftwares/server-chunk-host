"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { alertService, api } from "@/lib/api";
import type { AlertListParams } from "@/types/alert.types";

export function useAlerts(params: AlertListParams = {}, enabled = true) {
    return useQuery({
        queryKey: ["alerts", params],
        queryFn: () => alertService.list(params),
        enabled,
        staleTime: 15_000,
    });
}

export function useResolveAlert() {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: (id: string) => alertService.resolve(id),
        onSuccess: () => {
            qc.invalidateQueries({ queryKey: ["alerts"] });
        },
    });
}

export function useResolveAllAlerts() {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: () => api.post("/alerts/resolve-all/"),
        onSuccess: () => {
            qc.invalidateQueries({ queryKey: ["alerts"] });
        },
    });
}

export function useClearResolvedAlerts() {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: () => api.post("/alerts/clear-all/"),
        onSuccess: () => {
            qc.invalidateQueries({ queryKey: ["alerts"] });
        },
    });
}

export function useDeleteAlert() {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: (id: string) => api.delete(`/alerts/${id}/`),
        onSuccess: () => {
            qc.invalidateQueries({ queryKey: ["alerts"] });
        },
    });
}

export function useBulkDeleteAlerts() {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: (ids: string[]) =>
            api.post("/alerts/bulk-delete/", { ids }),
        onSuccess: () => {
            qc.invalidateQueries({ queryKey: ["alerts"] });
        },
    });
}
