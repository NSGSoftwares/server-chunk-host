// src/lib/api/employeeService.ts
// Employees = System Employees (employer_type=SYSTEM), Partner Employees, Reseller Employees
import { api, type PaginatedResponse } from "./client";
import type { Employee } from "@/types/rbac.types";

export interface EmployeeListParams {
    page?:         number;
    page_size?:    number;
    search?:       string;
    status?:       string;
    employer_type?: "SYSTEM" | "PARTNER" | "RESELLER";
    ordering?:     string;
}

export const employeeService = {
    list: async (params: EmployeeListParams = {}): Promise<PaginatedResponse<Employee>> => {
        const { data } = await api.get<PaginatedResponse<Employee>>("/rbac/employees/", { params });
        return data;
    },

    get: async (id: string): Promise<Employee> => {
        const { data } = await api.get<Employee>(`/rbac/employees/${id}/`);
        return data;
    },

    update: async (
        id: string,
        payload: {
            username?:   string;
            first_name?: string;
            last_name?:  string;
            email?:      string;
            phone?:      string;
            password?:   string;
            is_active?:  boolean;
        }
    ): Promise<Employee> => {
        const { data } = await api.patch<Employee>(`/rbac/employees/${id}/`, payload);
        return data;
    },

    updatePrivileges: async (
        id: string,
        privileges: string[],
        delegatable_privileges?: string[]
    ): Promise<Employee> => {
        const { data } = await api.put<Employee>(
            `/rbac/employees/${id}/privileges/`,
            { privileges, ...(delegatable_privileges !== undefined ? { delegatable_privileges } : {}) }
        );
        return data;
    },

    suspend:  async (id: string) => (await api.post(`/rbac/employees/${id}/suspend/`)).data,
    activate: async (id: string) => (await api.post(`/rbac/employees/${id}/activate/`)).data,

    remove: async (id: string): Promise<void> => {
        await api.delete(`/rbac/employees/${id}/`);
    },
};
