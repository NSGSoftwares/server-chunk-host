"use client";

import {
    useQuery, useMutation, useQueryClient,
} from "@tanstack/react-query";
import { userService }       from "@/lib/api";
import { qk }                from "./keys";
import { getErrorMessage }   from "@/lib/api";
import { toast }             from "sonner";
import type {
    CreateUserPayload,
    UpdateUserPayload,
} from "@/types/user.types";

// ─── Shared list params type ─────────────────────────────
export interface UsersListParams {
    page?:      number;
    page_size?: number;
    search?:    string;
    status?:    string;
    ordering?:  string;
}

// ─── List ────────────────────────────────────────────────
export function useUsers(params: UsersListParams = {}) {
    return useQuery({
        queryKey: qk.users(params),
        queryFn:  () => userService.list(params),
    });
}

// ─── Detail ──────────────────────────────────────────────
export function useUser(id: string | undefined) {
    return useQuery({
        queryKey: qk.user(id ?? ""),
        queryFn:  () => userService.get(id!),
        enabled:  !!id,
    });
}

// ─── Create ──────────────────────────────────────────────
export function useCreateUser() {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: (payload: CreateUserPayload) => userService.create(payload),
        onSuccess: (user) => {
            qc.invalidateQueries({ queryKey: ["users"] });
            toast.success(`User "${user.windows_username}" created`, {
                description: "Agent command dispatched for provisioning.",
            });
        },
        onError: (err) => toast.error(getErrorMessage(err)),
    });
}

// ─── Update ──────────────────────────────────────────────
export function useUpdateUser(id: string) {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: (payload: UpdateUserPayload) => userService.update(id, payload),
        onSuccess: (user) => {
            qc.invalidateQueries({ queryKey: qk.user(id) });
            qc.invalidateQueries({ queryKey: ["users"] });
            toast.success(`User "${user.windows_username}" updated`);
        },
        onError: (err) => toast.error(getErrorMessage(err)),
    });
}

// ─── Delete ──────────────────────────────────────────────
export function useDeleteUser() {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: (id: string) => userService.remove(id),
        onSuccess: () => {
            qc.invalidateQueries({ queryKey: ["users"] });
            toast.success("User deleted");
        },
        onError: (err) => toast.error(getErrorMessage(err)),
    });
}

// ─── Suspend / Activate ─────────────────────────────────
export function useSuspendUser() {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: (id: string) => userService.suspend(id),
        onSuccess: (user) => {
            qc.invalidateQueries({ queryKey: ["users"] });
            qc.invalidateQueries({ queryKey: qk.user(user.id) });
            toast.success(`${user.full_name} suspended`);
        },
        onError: (err) => toast.error(getErrorMessage(err)),
    });
}

export function useActivateUser() {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: (id: string) => userService.activate(id),
        onSuccess: (user) => {
            qc.invalidateQueries({ queryKey: ["users"] });
            qc.invalidateQueries({ queryKey: qk.user(user.id) });
            toast.success(`${user.full_name} activated`);
        },
        onError: (err) => toast.error(getErrorMessage(err)),
    });
}

// ─── Reset password ─────────────────────────────────────
export function useResetPassword(id: string) {
    return useMutation({
        mutationFn: (payload: { new_password: string; user_must_change_password?: boolean }) =>
            userService.resetPassword(id, payload),
        onSuccess: () => toast.success("Password reset command queued"),
        onError:   (err) => toast.error(getErrorMessage(err)),
    });
}