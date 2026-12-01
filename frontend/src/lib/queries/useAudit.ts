"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { auditService, api } from "@/lib/api"; // ← confirm `api` matches your actual client export
import { qk } from "./keys";

export function useAudit(params: {
    search?:       string;
    category?:     string;   // renamed from target_type — see AuditPage for why
    action?:       string;
    created_from?: string;   // ISO datetime string
    created_to?:   string;   // ISO datetime string
} = {}) {
    return useQuery({
        queryKey: qk.audit(params),
        queryFn:  () => auditService.list(params),
    });
}

export function useDeleteAuditLog() {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: (id: string) => api.delete(`/audit/${id}/`),
        onSuccess: () => {
            qc.invalidateQueries({ queryKey: ["audit"] });
        },
    });
}

export function useBulkDeleteAuditLogs() {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: (ids: string[]) =>
            api.post("/audit/bulk-delete/", { ids }),
        onSuccess: () => {
            qc.invalidateQueries({ queryKey: ["audit"] });
        },
    });
}

export function useClearAuditLog() {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: () => api.post("/audit/clear-all/"),
        onSuccess: () => {
            qc.invalidateQueries({ queryKey: ["audit"] });
        },
    });
}