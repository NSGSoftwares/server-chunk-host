import { api, type PaginatedResponse } from "./client";
import type {
    Employee, Partner, Reseller,
    PrivilegeCatalog,
} from "@/types/rbac.types";

// Re-export employeeService from its own module so callers can import from either location
export { employeeService } from "./employeeService";interface ListParams {
    page?:      number;
    page_size?: number;
    search?:    string;
    status?:    string;
    ordering?:  string;
}

// ─── Partners ───────────────────────────────────────
export const partnerService = {
    list: async (params: ListParams = {}): Promise<PaginatedResponse<Partner>> => {
        const { data } = await api.get<PaginatedResponse<Partner>>("/rbac/partners/", { params });
        return data;
    },

    get: async (id: string): Promise<Partner> => {
        const { data } = await api.get<Partner>(`/rbac/partners/${id}/`);
        return data;
    },

    create: async (payload: {
        name:              string;
        company_name?:     string;
        email:             string;
        phone?:            string;
        country?:          string;
        state?:            string;
        district?:         string;
        locality?:         string;
        gst_no?:           string;
        address?:          string;
        aadhaar_no?:       string;
        dob?:              string | null;
        badge?:            string;
        account_username:  string;
        account_password?: string;
        notes?:            string;
        privileges?:       string[];
        delegatable_privileges?: string[];
    }): Promise<Partner> => {
        const { data } = await api.post<Partner>("/rbac/partners/", payload);
        return data;
    },

    update: async (
        id: string,
        payload: {
            name?:             string;
            company_name?:     string;
            email?:            string;
            phone?:            string;
            country?:          string;
            state?:            string;
            district?:         string;
            locality?:         string;
            gst_no?:           string;
            address?:          string;
            aadhaar_no?:       string;
            dob?:              string | null;
            badge?:            string;
            status?:           string;
            notes?:            string;
            is_active?:        boolean;
            account_password?: string;
        }
    ): Promise<Partner> => {
        const { data } = await api.patch<Partner>(`/rbac/partners/${id}/`, payload);
        return data;
    },

    updatePrivileges: async (
        id: string,
        privileges: string[],
        delegatable_privileges?: string[]
    ): Promise<Partner> => {
        const { data } = await api.put<Partner>(
            `/rbac/partners/${id}/privileges/`,
            { privileges, ...(delegatable_privileges !== undefined ? { delegatable_privileges } : {}) }
        );
        return data;
    },

    suspend:  async (id: string) => (await api.post(`/rbac/partners/${id}/suspend/`)).data,
    activate: async (id: string) => (await api.post(`/rbac/partners/${id}/activate/`)).data,

    remove: async (id: string): Promise<void> => {
        await api.delete(`/rbac/partners/${id}/`);
    },
};


// ─── Resellers ──────────────────────────────────────
export const resellerService = {
    list: async (params: ListParams = {}): Promise<PaginatedResponse<Reseller>> => {
        const { data } = await api.get<PaginatedResponse<Reseller>>("/rbac/resellers/", { params });
        return data;
    },

    get: async (id: string): Promise<Reseller> => {
        const { data } = await api.get<Reseller>(`/rbac/resellers/${id}/`);
        return data;
    },

    create: async (payload: {
        name:              string;
        company_name?:     string;
        email:             string;
        phone?:            string;
        country?:          string;
        state?:            string;
        district?:         string;
        locality?:         string;
        gst_no?:           string;
        address?:          string;
        aadhaar_no?:       string;
        dob?:              string | null;
        account_username:  string;
        account_password?: string;
        partner_id?:       string;
        notes?:            string;
        privileges?:       string[];
        delegatable_privileges?: string[];
    }): Promise<Reseller> => {
        const { data } = await api.post<Reseller>("/rbac/resellers/", payload);
        return data;
    },

    update: async (
        id: string,
        payload: {
            name?:             string;
            company_name?:     string;
            email?:            string;
            phone?:            string;
            country?:          string;
            state?:            string;
            district?:         string;
            locality?:         string;
            gst_no?:           string;
            address?:          string;
            aadhaar_no?:       string;
            dob?:              string | null;
            partner_id?:       string;
            account_password?: string;
            is_active?:        boolean;
            status?:           string;
            notes?:            string;
        }
    ): Promise<Reseller> => {
        const { data } = await api.patch<Reseller>(`/rbac/resellers/${id}/`, payload);
        return data;
    },

    updatePrivileges: async (
        id: string,
        privileges: string[],
        delegatable_privileges?: string[]
    ): Promise<Reseller> => {
        const { data } = await api.put<Reseller>(
            `/rbac/resellers/${id}/privileges/`,
            { privileges, ...(delegatable_privileges !== undefined ? { delegatable_privileges } : {}) }
        );
        return data;
    },

    suspend:  async (id: string) => (await api.post(`/rbac/resellers/${id}/suspend/`)).data,
    activate: async (id: string) => (await api.post(`/rbac/resellers/${id}/activate/`)).data,

    remove: async (id: string): Promise<void> => {
        await api.delete(`/rbac/resellers/${id}/`);
    },
};


// ─── Privilege Catalog ──────────────────────────────
// Backend: GET /api/v1/rbac/catalog/
export const privilegeCatalogService = {
    fetch: async (): Promise<PrivilegeCatalog> => {
        try {
            const { data } = await api.get<PrivilegeCatalog>("/rbac/catalog/");
            return {
                employee_groups: data?.employee_groups ?? [],
                partner_groups:  data?.partner_groups  ?? [],
                reseller_groups: data?.reseller_groups ?? [],
            };
        } catch (error) {
            console.error("Failed to fetch privilege catalog:", error);
            return {
                employee_groups: [],
                partner_groups:  [],
                reseller_groups: [],
            };
        }
    },
};

/**
 * Convenience facade used by Access Control pages.
 */
import { employeeService } from "./employeeService";

export const rbacService = {
    catalog:   privilegeCatalogService.fetch,
    employees: employeeService,
    partners:  partnerService,
    resellers: resellerService,
};
