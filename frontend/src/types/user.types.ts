// src/types/user.types.ts
import type { Subscription } from "./subscription.types";
import type { Privilege } from "./privilege.types";

/* ═══════════════════════════════════════════════════════════
 *  Enums
 * ═══════════════════════════════════════════════════════════ */
export type UserStatus = "PENDING" | "ACTIVE" | "EXPIRED" | "SUSPENDED" | "DELETED";
export type SubscriptionType = "VM" | "RENTAL";

/* ═══════════════════════════════════════════════════════════
 *  Main CloudUser (read model)
 *  Mirrors apps/users/models.py → CloudUser
 * ═══════════════════════════════════════════════════════════ */
export interface CloudUser {
    /* ── Identity ─────────────────────────────────────────── */
    id: string;
    username: string;
    windows_username: string;
    first_name: string;
    last_name: string;
    /** Computed by backend @property */
    full_name?: string;

    email: string;
    company_name?: string;

    /* ── Phone (split + combined read view) ───────────────── */
    /** Combined display, e.g. "+91 7063504480" — read-only */
    phone?: string | null;
    phone_country_code?: string; // e.g. "+91"
    phone_number?: string;       // local digits only

    /* ── Subscription / Infrastructure ────────────────────── */
    subscription_type?: SubscriptionType | null;

    // 👇 Target Server Linkage
    target_server_id?: string | null;
    target_server_name?: string | null;
    
    host_ip?: string;
    bm_machine?: string;

    // VM-specific
    vm_name?: string;
    description?: string;

    // Rental-specific
    server_name?: string;
    rental_name?: string;
    max_connections?: number;

    /* ── Subscription dates & amount ──────────────────────── */
    start_date?: string | null; // YYYY-MM-DD
    end_date?: string | null;
    subscription_amount?: number | string;

    /* ── Drive & Resource allocation ──────────────────────── */
    assigned_drive?: string;   // "C:" default
    home_directory?: string;   // e.g. "C:\Users\suman123"
    cpu_cores?: number;
    ram_limit_gb?: number;
    storage_quota_gb?: number;

    /* ── Account options & privileges ─────────────────────── */
    user_must_change_password?: boolean;
    user_cannot_change_password?: boolean;
    password_never_expires?: boolean;
    is_disabled?: boolean;
    block_main_drive?: boolean;
    block_control_panel?: boolean;
    rdp_access?: boolean;

    /* ── Ownership (RBAC) ─────────────────────────────────── */
    owner_partner?: string | null;
    owner_partner_id?: string | null;
    owner_partner_name?: string | null;
    owner_reseller?: string | null;
    owner_reseller_id?: string | null;
    owner_reseller_name?: string | null;
    owner_partner_badge?: string;
    assigned_employee_id?: string | null;
    assigned_employee_name?: string | null;

    /* ── Status / meta ────────────────────────────────────── */
    status: UserStatus;
    notes?: string;
    created_at: string;
    updated_at?: string;

    /* ── Nested read-only relations ───────────────────────── */
    subscription?: Subscription;
    privileges?: Privilege;
}

/* ═══════════════════════════════════════════════════════════
 *  Step 1 payload — Create PENDING user
 *  Backend: POST /users/  → CreateCloudUserSerializer
 * ═══════════════════════════════════════════════════════════ */
export interface CreatePendingUserPayload {
    first_name: string;
    last_name: string;
    email: string;

    /** Preferred split phone */
    phone_country_code?: string;
    phone_number?: string;
    /** Legacy convenience: backend will split if provided */
    phone?: string;

    username: string;
    password: string;
    confirm_password: string;
}

/** Backwards-compatible name used by the shared user mutation hook. */
export type CreateUserPayload = CreatePendingUserPayload;

/* ═══════════════════════════════════════════════════════════
 *  Step 2 payload — Configure VM/Rental & activate
 *  Backend: POST /users/{id}/configure/ → ConfigureCloudUserSerializer
 * ═══════════════════════════════════════════════════════════ */
export interface ConfigureUserPayload {
    subscription_type: SubscriptionType;

    // Shared infra
    host_ip: string;
    bm_machine: string;
    start_date: string;
    end_date: string;
    subscription_amount: number;

    // Drive (both)
    assigned_drive?: string;

    // ── VM-specific ──
    vm_name?: string;
    description?: string;
    cpu_cores?: number;
    ram_limit_gb?: number;
    storage_quota_gb?: number;
    user_must_change_password?: boolean;
    user_cannot_change_password?: boolean;
    password_never_expires?: boolean;
    is_disabled?: boolean;
    block_main_drive?: boolean;
    block_control_panel?: boolean;
    rdp_access?: boolean;

    // ── Rental-specific ──
    server_name?: string;
    rental_name?: string;
    max_connections?: number;
}

/* ═══════════════════════════════════════════════════════════
 *  Update payload — Profile patch (used on pending edit + admin edit)
 *  Backend: PATCH /users/{id}/ → UpdateCloudUserSerializer
 * ═══════════════════════════════════════════════════════════ */
export interface UpdateUserPayload {
    first_name?: string;
    last_name?: string;
    email?: string;

    /** Split phone (preferred) */
    phone_country_code?: string;
    phone_number?: string;
    /** Legacy combined phone — backend auto-splits */
    phone?: string;

    description?: string;
    notes?: string;

    // Account options & privileges
    user_must_change_password?: boolean;
    user_cannot_change_password?: boolean;
    password_never_expires?: boolean;
    is_disabled?: boolean;
    block_main_drive?: boolean;
    block_control_panel?: boolean;
    rdp_access?: boolean;

    // Drive & resource limits
    assigned_drive?: string;
    cpu_cores?: number;
    ram_limit_gb?: number;
    storage_quota_gb?: number;
    max_connections?: number;
}

/* ═══════════════════════════════════════════════════════════
 *  Password reset payload
 * ═══════════════════════════════════════════════════════════ */
export interface ResetPasswordPayload {
    new_password: string;
    user_must_change_password?: boolean;
}
