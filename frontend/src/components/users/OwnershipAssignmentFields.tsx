"use client";

import { useEffect, useMemo, useState } from "react";
import { Select } from "@/components/ui/Select";
import { employeeService, partnerService, resellerService } from "@/lib/api";
import { Privilege, PartnerPrivilege, ResellerPrivilege } from "@/lib/privileges";
import { useAuthStore } from "@/store/authStore";
import type { Employee, Partner, Reseller } from "@/types/rbac.types";

export interface OwnershipSelection {
    owner_partner_id: string;
    owner_reseller_id: string;
    assigned_employee_id: string;
}

export function OwnershipAssignmentFields({ value, onChange }: {
    value: OwnershipSelection;
    onChange: (value: OwnershipSelection) => void;
}) {
    const actor = useAuthStore((state) => state.user);
    const superAdmin = actor?.role === "SUPER_ADMIN";
    const partnerContext = actor?.role === "PARTNER" || (actor?.role === "EMPLOYEE" && actor.employer_type === "PARTNER");
    const resellerContext = actor?.role === "RESELLER" || (actor?.role === "EMPLOYEE" && actor.employer_type === "RESELLER");
    const systemContext = actor?.role === "EMPLOYEE" && (actor.employer_type ?? "SYSTEM") === "SYSTEM";
    const codes = actor?.privileges || [];
    const mayChoosePartner = superAdmin || (systemContext && (codes.includes(Privilege.VIEW_ALL_PARTNERS) || codes.includes(Privilege.VIEW_OWN_PARTNERS)));
    const mayChooseReseller = superAdmin || partnerContext || (systemContext && (codes.includes(Privilege.VIEW_ALL_RESELLERS) || codes.includes(Privilege.VIEW_OWN_RESELLERS)));
    const mayChooseEmployee = superAdmin ||
        (systemContext && (codes.includes(Privilege.CREATE_EMPLOYEE) || codes.includes(Privilege.VIEW_ALL_EMPLOYEES) || codes.includes(Privilege.VIEW_OWN_EMPLOYEES))) ||
        (partnerContext && codes.includes(PartnerPrivilege.PARTNER_CREATE_EMPLOYEE)) ||
        (resellerContext && codes.includes(ResellerPrivilege.RESELLER_CREATE_EMPLOYEE));
    const employeeType = partnerContext ? "PARTNER" : resellerContext ? "RESELLER" : "SYSTEM";
    const [partners, setPartners] = useState<Partner[]>([]);
    const [resellers, setResellers] = useState<Reseller[]>([]);
    const [employees, setEmployees] = useState<Employee[]>([]);

    useEffect(() => {
        if (mayChoosePartner) partnerService.list({ page_size: 500, status: "ACTIVE" }).then((result) => setPartners(result.results)).catch(() => setPartners([]));
    }, [mayChoosePartner]);
    useEffect(() => {
        if (mayChooseReseller) resellerService.list({ page_size: 500, status: "ACTIVE" }).then((result) => setResellers(result.results)).catch(() => setResellers([]));
    }, [mayChooseReseller]);
    useEffect(() => {
        if (mayChooseEmployee) employeeService.list({ page_size: 500, employer_type: employeeType, status: "ACTIVE" }).then((result) => setEmployees(result.results.filter((employee) => employee.is_active))).catch(() => setEmployees([]));
    }, [mayChooseEmployee, employeeType]);

    const visibleResellers = useMemo(() => value.owner_partner_id
        ? resellers.filter((reseller) => reseller.partner === value.owner_partner_id)
        : resellers, [resellers, value.owner_partner_id]);

    if (!mayChoosePartner && !mayChooseReseller && !mayChooseEmployee) return null;
    const update = (key: keyof OwnershipSelection, next: string) => onChange({ ...value, [key]: next, ...(key === "owner_partner_id" ? { owner_reseller_id: "" } : {}) });

    return <section className="col-span-full space-y-3 rounded-lg border border-[var(--color-border)] p-4">
        <div><h3 className="text-sm font-semibold">Optional account assignment</h3><p className="text-xs text-[var(--color-muted-foreground)]">Select owners and an employee from the available hierarchy.</p></div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {mayChoosePartner && <Select label="Partner (optional)" value={value.owner_partner_id} onChange={(event) => update("owner_partner_id", event.target.value)} placeholder="No partner / direct account" options={partners.map((partner) => ({ value: partner.id, label: partner.company_name || partner.name }))} />}
            {mayChooseReseller && <Select label="Reseller (optional)" value={value.owner_reseller_id} onChange={(event) => update("owner_reseller_id", event.target.value)} placeholder="No reseller" options={visibleResellers.map((reseller) => ({ value: reseller.id, label: reseller.company_name || reseller.name }))} />}
            {mayChooseEmployee && <Select label="Employee (optional)" value={value.assigned_employee_id} onChange={(event) => update("assigned_employee_id", event.target.value)} placeholder="No employee" options={employees.map((employee) => ({ value: employee.id, label: `${employee.first_name || ""} ${employee.last_name || ""}`.trim() || employee.username }))} />}
        </div>
    </section>;
}
