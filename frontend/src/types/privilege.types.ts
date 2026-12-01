export interface UserResourcePrivilege {
    id: string;
    user: string;
    user_name: string | null;
    rdp_access: boolean;
    storage_quota_gb: number;
    ram_limit_gb: number;
    max_connections: number;
    allowed_groups: string[];
    updated_at: string;
}

export interface UpdateResourcePrivilegePayload {
    rdp_access?: boolean;
    storage_quota_gb?: number;
    ram_limit_gb?: number;
    max_connections?: number;
    allowed_groups?: string[];
}

export type Privilege = UserResourcePrivilege;
export type UpdatePrivilegePayload = UpdateResourcePrivilegePayload;


// ═══════════════════════════════════════════════════════════
// Privilege Group
// ═══════════════════════════════════════════════════════════
export type PrivilegeGroupType = "SYSTEM_EMPLOYEE" | "PARTNER" | "RESELLER";

export interface PrivilegeGroup {
    id: string;
    name: string;
    description: string;
    type: PrivilegeGroupType;
    privileges: string[];
    created_by: string | null;
    created_by_username: string;
    created_at: string;
    updated_at: string;
}

export interface CreatePrivilegeGroupPayload {
    name: string;
    description?: string;
    type: PrivilegeGroupType;
    privileges: string[];
}

// ═══════════════════════════════════════════════════════════
// Privilege Catalog (from backend)
// ═══════════════════════════════════════════════════════════
export interface PrivilegeItem {
    code: string;
    label: string;
    meta?: {
        requires_any?: string[];
    };
}

export interface PrivilegeGroupCatalog {
    name: string;
    privileges: PrivilegeItem[];
}

export interface PrivilegeCatalog {
    employee_groups: PrivilegeGroupCatalog[];
    partner_groups: PrivilegeGroupCatalog[];
    reseller_groups: PrivilegeGroupCatalog[];
}