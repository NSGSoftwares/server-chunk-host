"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { commandService, getErrorMessage, api } from "@/lib/api";
import { qk } from "./keys";
import { toast } from "sonner";
import { useAuthStore } from "@/store/authStore";
import type { CommandListParams } from "@/types/command.types";

export function useCommands(params: CommandListParams = {}) {
    const isAuthenticated = useAuthStore((s) => s.isAuthenticated);

    return useQuery({
        queryKey: qk.commands(params),
        queryFn: () => commandService.list(params),
        enabled: isAuthenticated, // Prevents 401 Docker log spam when logged out
    });
}

export function useRetryCommand() {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: (id: string) => commandService.retry(id),
        onSuccess: () => {
            qc.invalidateQueries({ queryKey: ["commands"] });
            toast.success("Command executed successfully");
        },
        onError: (err) => toast.error(getErrorMessage(err)),
    });
}

export function useDeleteCommand() {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: (id: string) => api.delete(`/commands/${id}/`),
        onSuccess: () => {
            qc.invalidateQueries({ queryKey: ["commands"] });
        },
    });
}

export function useBulkDeleteCommands() {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: (ids: string[]) =>
            api.post("/commands/bulk-delete/", { ids }),
        onSuccess: () => {
            qc.invalidateQueries({ queryKey: ["commands"] });
        },
    });
}

export function useClearAllCommands() {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: () => api.post("/commands/clear-all/"),
        onSuccess: () => {
            qc.invalidateQueries({ queryKey: ["commands"] });
        },
    });
}
