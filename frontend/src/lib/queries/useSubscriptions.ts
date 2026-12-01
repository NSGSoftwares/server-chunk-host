"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { subscriptionService, getErrorMessage }  from "@/lib/api";
import { qk }                                    from "./keys";
import { toast }                                 from "sonner";

// ─── List ──────────────────────────────────────────────────
export function useSubscriptions(params: { search?: string; status?: string } = {}) {
    return useQuery({
        queryKey: qk.subscriptions(params),
        queryFn:  () => subscriptionService.list(params),
    });
}

// ─── Detail ─────────────────────────────────────────────────
export function useSubscription(id: string | undefined) {
    return useQuery({
        queryKey: qk.subscription(id ?? ""),
        queryFn:  () => subscriptionService.get(id!),
        enabled:  !!id,
    });
}

// ─── Renew ──────────────────────────────────────────────────
export function useRenewSubscription() {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: ({ id, days }: { id: string; days: number }) =>
            subscriptionService.renew(id, days),
        onSuccess: (_, vars) => {
            qc.invalidateQueries({ queryKey: ["subscriptions"] });
            qc.invalidateQueries({ queryKey: qk.subscription(vars.id) });
            qc.invalidateQueries({ queryKey: ["users"] });
            toast.success("Subscription renewed");
        },
        onError: (err) => toast.error(getErrorMessage(err)),
    });
}

// ─── Cancel ────────────────────────────────────────────────
export function useCancelSubscription() {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: (id: string) => subscriptionService.cancel(id),
        onSuccess: (_, id) => {
            qc.invalidateQueries({ queryKey: ["subscriptions"] });
            qc.invalidateQueries({ queryKey: qk.subscription(id) });
            toast.success("Subscription cancelled");
        },
        onError: (err) => toast.error(getErrorMessage(err)),
    });
}

// ─── Suspend ───────────────────────────────────────────────
export function useSuspendSubscription() {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: (id: string) => subscriptionService.suspend(id),
        onSuccess: (_, id) => {
            qc.invalidateQueries({ queryKey: ["subscriptions"] });
            qc.invalidateQueries({ queryKey: qk.subscription(id) });
            toast.success("Subscription suspended");
        },
        onError: (err) => toast.error(getErrorMessage(err)),
    });
}