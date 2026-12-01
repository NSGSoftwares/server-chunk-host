"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { privilegeService, getErrorMessage }     from "@/lib/api";
import { qk }                                    from "./keys";
import { toast }                                 from "sonner";
import type { Privilege, UpdatePrivilegePayload } from "@/types/privilege.types";

// ─── List ──────────────────────────────────────────────────
export function useUserPrivileges(params: object = {}) {
    return useQuery({
        queryKey: qk.userPrivileges(params),
        queryFn:  () => privilegeService.list(),
    });
}

// ─── Update (dispatches commands as needed) ────────────────
export function useUpdatePrivilege() {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: ({ id, payload }: { id: string; payload: UpdatePrivilegePayload }) =>
            privilegeService.update(id, payload),
        onSuccess: () => {
            qc.invalidateQueries({ queryKey: ["userPrivileges"] });
            qc.invalidateQueries({ queryKey: ["users"] });
            toast.success("Privileges updated — agent command dispatched");
        },
        onError: (err) => toast.error(getErrorMessage(err)),
    });
}

// ─── Grant / Revoke RDP ────────────────────────────────────
export function useGrantRdp() {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: (id: string) => privilegeService.grantRdp(id),
        onSuccess: (_, id) => {
            qc.invalidateQueries({ queryKey: ["userPrivileges"] });
            qc.invalidateQueries({ queryKey: ["users"] });
            toast.success("RDP access granted");
        },
        onError: (err) => toast.error(getErrorMessage(err)),
    });
}

export function useRevokeRdp() {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: (id: string) => privilegeService.revokeRdp(id),
        onSuccess: () => {
            qc.invalidateQueries({ queryKey: ["userPrivileges"] });
            qc.invalidateQueries({ queryKey: ["users"] });
            toast.success("RDP access revoked");
        },
        onError: (err) => toast.error(getErrorMessage(err)),
    });
}

// ─── Add / Remove Group ────────────────────────────────────
export function useAddGroup() {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: ({ id, group_name }: { id: string; group_name: string }) =>
            privilegeService.addGroup(id, group_name),
        onSuccess: () => {
            qc.invalidateQueries({ queryKey: ["userPrivileges"] });
            toast.success("Group added");
        },
        onError: (err) => toast.error(getErrorMessage(err)),
    });
}

export function useRemoveGroup() {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: ({ id, group_name }: { id: string; group_name: string }) =>
            privilegeService.removeGroup(id, group_name),
        onSuccess: () => {
            qc.invalidateQueries({ queryKey: ["userPrivileges"] });
            toast.success("Group removed");
        },
        onError: (err) => toast.error(getErrorMessage(err)),
    });
}