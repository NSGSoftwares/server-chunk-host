"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
    employeeService, partnerService, resellerService, privilegeCatalogService,
    getErrorMessage,
} from "@/lib/api";
import type { EmployeeListParams } from "@/lib/api/employeeService";
import { toast } from "sonner";

// ─── Shared list-params type ────────────────────────────────
export interface RbacListParams {
    page?: number;
    page_size?: number;
    search?: string;
    status?: string;
}

// ═══════════════════════════════════════════════════════
// Employees
// ═══════════════════════════════════════════════════════
export function useEmployees(params: EmployeeListParams = {}) {
    return useQuery({
        queryKey: ["employees", params],
        queryFn: () => employeeService.list(params),
    });
}

export function useEmployee(id: string | undefined) {
    return useQuery({
        queryKey: ["employee", id],
        queryFn: () => employeeService.get(id!),
        enabled: !!id,
    });
}

export function useUpdateEmployeePrivileges(id: string) {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: (payload: string[] | { privileges: string[]; delegatable_privileges?: string[] }) => {
            if (Array.isArray(payload)) {
                return employeeService.updatePrivileges(id, payload);
            }
            return employeeService.updatePrivileges(id, payload.privileges, payload.delegatable_privileges);
        },
        onSuccess: () => {
            qc.invalidateQueries({ queryKey: ["employee", id] });
            qc.invalidateQueries({ queryKey: ["employees"] });
        },
        onError: (err) => toast.error(getErrorMessage(err)),
    });
}

// ═══════════════════════════════════════════════════════
// Partners
// ═══════════════════════════════════════════════════════
export function usePartners(params: RbacListParams = {}, options?: { enabled?: boolean }) {
    return useQuery({
        queryKey: ["partners", params],
        queryFn: () => partnerService.list(params),
        ...options,
    });
}

export function usePartner(id: string | undefined) {
    return useQuery({
        queryKey: ["partner", id],
        queryFn: () => partnerService.get(id!),
        enabled: !!id,
    });
}

export function useCreatePartner() {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: partnerService.create,
        onSuccess: () => {
            qc.invalidateQueries({ queryKey: ["partners"] });
        },
        onError: (err) => toast.error(getErrorMessage(err)),
    });
}

export function useUpdatePartnerPrivileges(id: string) {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: (payload: string[] | { privileges: string[]; delegatable_privileges?: string[] }) => {
            if (Array.isArray(payload)) {
                return partnerService.updatePrivileges(id, payload);
            }
            return partnerService.updatePrivileges(id, payload.privileges, payload.delegatable_privileges);
        },
        onSuccess: () => {
            qc.invalidateQueries({ queryKey: ["partner", id] });
            qc.invalidateQueries({ queryKey: ["partners"] });
        },
        onError: (err) => toast.error(getErrorMessage(err)),
    });
}

// ═══════════════════════════════════════════════════════
// Resellers
// ═══════════════════════════════════════════════════════
export function useResellers(params: RbacListParams = {}, options?: { enabled?: boolean }) {
    return useQuery({
        queryKey: ["resellers", params],
        queryFn: () => resellerService.list(params),
        ...options,
    });
}

export function useReseller(id: string | undefined) {
    return useQuery({
        queryKey: ["reseller", id],
        queryFn: () => resellerService.get(id!),
        enabled: !!id,
    });
}

export function useCreateReseller() {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: resellerService.create,
        onSuccess: () => {
            qc.invalidateQueries({ queryKey: ["resellers"] });
        },
        onError: (err) => toast.error(getErrorMessage(err)),
    });
}

export function useUpdateResellerPrivileges(id: string) {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: (payload: string[] | { privileges: string[]; delegatable_privileges?: string[] }) => {
            if (Array.isArray(payload)) {
                return resellerService.updatePrivileges(id, payload);
            }
            return resellerService.updatePrivileges(id, payload.privileges, payload.delegatable_privileges);
        },
        onSuccess: () => {
            qc.invalidateQueries({ queryKey: ["reseller", id] });
            qc.invalidateQueries({ queryKey: ["resellers"] });
        },
        onError: (err) => toast.error(getErrorMessage(err)),
    });
}

// ═══════════════════════════════════════════════════════
// Privilege Catalog
// ═══════════════════════════════════════════════════════
export function usePrivilegeCatalog() {
    return useQuery({
        queryKey: ["privilege-catalog"],
        queryFn: privilegeCatalogService.fetch,
        staleTime: 15 * 60 * 1000, // Cache for 15 minutes
    });
}
