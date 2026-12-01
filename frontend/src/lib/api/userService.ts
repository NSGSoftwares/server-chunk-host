// src/lib/api/userService.ts
import { api, type PaginatedResponse } from "./client";
import type {
    CloudUser,
    CreatePendingUserPayload,
    ConfigureUserPayload,
    UpdateUserPayload,
    ResetPasswordPayload,
    UserStatus,
    SubscriptionType,
} from "@/types/user.types";

/* ═══════════════════════════════════════════════════════════
 *  Query params
 * ═══════════════════════════════════════════════════════════ */
export interface UserListParams {
    page?: number;
    page_size?: number;
    search?: string;

    /** Filter by exact status */
    status?: UserStatus | string;
    /** Exclude a status (e.g. "PENDING" on the main directory) */
    exclude_status?: UserStatus | string;

    subscription_type?: SubscriptionType | string;
    ordering?: string;
}

/* ═══════════════════════════════════════════════════════════
 *  Service
 * ═══════════════════════════════════════════════════════════ */
export const userService = {
    /* ───── List / Read ──────────────────────────────────── */

    list: async (params: UserListParams = {}): Promise<PaginatedResponse<CloudUser>> => {
        const { data } = await api.get<PaginatedResponse<CloudUser>>("/users/", { params });
        return data;
    },

    /** Convenience: PENDING users only — used by /users/pending */
    listPending: async (
        params: Omit<UserListParams, "status" | "exclude_status"> = {}
    ): Promise<PaginatedResponse<CloudUser>> => {
        return userService.list({ ...params, status: "PENDING" });
    },

    /** Convenience: directory list — excludes PENDING by default */
    listDirectory: async (params: UserListParams = {}): Promise<PaginatedResponse<CloudUser>> => {
        return userService.list({ exclude_status: "PENDING", ...params });
    },

    get: async (id: string): Promise<CloudUser> => {
        const { data } = await api.get<CloudUser>(`/users/${id}/`);
        return data;
    },

    /* ───── Step 1: Create as PENDING ────────────────────── */

    /**
     * Saves identity + credentials only.
     * Backend sets status = PENDING. No Windows account created yet.
     * → POST /users/
     */
    create: async (payload: CreatePendingUserPayload): Promise<CloudUser> => {
        const { data } = await api.post<CloudUser>("/users/", payload);
        return data;
    },

    /* ───── Step 2: Configure & Activate ─────────────────── */

    /**
     * Attaches VM/Rental infra + subscription dates,
     * sets status = ACTIVE, queues CREATE_WINDOWS_USER on the agent.
     * → POST /users/{id}/configure/
     */
    configure: async (id: string, payload: ConfigureUserPayload): Promise<CloudUser> => {
        const { data } = await api.post<CloudUser>(`/users/${id}/configure/`, payload);
        return data;
    },

    /* ───── Update (profile patch) ───────────────────────── */

    /**
     * Patch basic profile fields (name, email, phone, notes, flags, resources).
     * → PATCH /users/{id}/
     */
    update: async (id: string, payload: UpdateUserPayload): Promise<CloudUser> => {
        const { data } = await api.patch<CloudUser>(`/users/${id}/`, payload);
        return data;
    },

    /* ───── Permanent delete (destroy = purge) ───────────── */

    /**
     * Permanently delete a user (irreversible).
     * Wipes DB row + related data. Queues agent DELETE_WINDOWS_USER
     * if the user was provisioned.
     * → DELETE /users/{id}/   (backend alias: /users/{id}/purge/)
     */
    remove: async (id: string): Promise<void> => {
        await api.delete(`/users/${id}/`);
    },

    /* ───── Status actions ───────────────────────────────── */

    suspend: async (id: string): Promise<CloudUser> => {
        const { data } = await api.post<CloudUser>(`/users/${id}/suspend/`);
        return data;
    },

    /**
     * Re-enable a SUSPENDED user.
     * Fails if the user was never configured (no `subscription_type`).
     */
    activate: async (id: string): Promise<CloudUser> => {
        const { data } = await api.post<CloudUser>(`/users/${id}/activate/`);
        return data;
    },

    /** Reject a PENDING registration (permanent delete under the hood). */
    reject: async (id: string): Promise<void> => {
        await api.post(`/users/${id}/reject/`);
    },

    /* ───── Password ─────────────────────────────────────── */

    resetPassword: async (
        id: string,
        payload: ResetPasswordPayload
    ): Promise<{ detail?: string; message?: string }> => {
        const { data } = await api.post(`/users/${id}/reset-password/`, payload);
        return data;
    },
};