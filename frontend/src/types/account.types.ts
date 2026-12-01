export type AccountRole = "EMPLOYEE" | "PARTNER" | "RESELLER";
export type Badge = "BASE" | "BRONZE" | "SILVER" | "GOLD" | "PLATINUM" | "DIAMOND";

export interface MasterAccount {
    id: string;
    username: string;
    email: string;
    first_name: string;
    last_name: string;
    phone: string;
    company_name: string;
    country: string;
    state: string;
    district: string;
    locality: string;
    gst_no: string;
    role: AccountRole | "PENDING" | "SUPER_ADMIN";
    employer_type?: "SYSTEM" | "PARTNER" | "RESELLER";
    parent_partner?: string | null;
    parent_reseller?: string | null;
    role_assigned: boolean;
    is_active: boolean;
    date_joined: string;
}

export interface CreateAccountPayload {
    first_name: string;
    last_name: string;
    username: string;
    email: string;
    phone: string;
    company_name?: string;
    country?: string;
    state?: string;
    district?: string;
    locality?: string;
    gst_no?: string;
    password: string;
    confirm_password: string;
}

export interface AssignRolePayload {
    role: AccountRole;
    privileges?: string[];
    delegatable_privileges?: string[];
    privilege_group_id?: string | null;
    badge?: Badge;
    partner_id?: string | null;
    reseller_id?: string | null;
}
