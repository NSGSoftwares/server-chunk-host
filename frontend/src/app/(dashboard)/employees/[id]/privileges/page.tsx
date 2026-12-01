"use client";

import { use, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Save, Shield, Pencil, AlertTriangle, Layers } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Spinner } from "@/components/ui/Spinner";
import { Select } from "@/components/ui/Select";
import { toast } from "sonner";
import { useQuery } from "@tanstack/react-query";
import {
    useEmployee, usePrivilegeCatalog, useUpdateEmployeePrivileges,
} from "@/lib/queries/useRbac";
import { PrivilegeEditor } from "@/components/rbac/PrivilegeEditor";
import { PageGuard } from "@/components/rbac/PageGuard";
import { privilegeGroupService } from "@/lib/api/privilegeGroupService";
import { useAuthStore } from "@/store/authStore";
import { ROUTES } from "@/lib/routes";
import { Privilege, PartnerPrivilege, ResellerPrivilege } from "@/lib/privileges";

export default function EmployeePrivilegesPage({
    params,
}: {
    params: Promise<{ id: string }>;
}) {
    return (
        <PageGuard
            roles={["SUPER_ADMIN", "EMPLOYEE", "PARTNER", "RESELLER"]}
            privilege={[Privilege.MANAGE_EMPLOYEE_PRIVILEGES]}
            partnerPrivilege={[PartnerPrivilege.PARTNER_MANAGE_EMPLOYEE_PRIVILEGES]}
            resellerPrivilege={[ResellerPrivilege.RESELLER_MANAGE_EMPLOYEE_PRIVILEGES]}
        >
            <EmployeePrivilegesForm params={params} />
        </PageGuard>
    );
}

function EmployeePrivilegesForm({
    params,
}: {
    params: Promise<{ id: string }>;
}) {
    const { id } = use(params);
    const router = useRouter();
    const currentUser = useAuthStore((s) => s.user);

    const { data: employee, isLoading: userLoading } = useEmployee(id);
    const { data: catalog, isLoading: catalogLoading } = usePrivilegeCatalog();
    const updatePriv = useUpdateEmployeePrivileges(id);

    const groupType =
        employee?.employer_type === "PARTNER"
            ? "PARTNER"
            : employee?.employer_type === "RESELLER"
                ? "RESELLER"
                : "SYSTEM_EMPLOYEE";

    const { data: groups = [] } = useQuery({
        queryKey: ["privilege-groups", groupType],
        queryFn: () => privilegeGroupService.list(groupType),
        enabled: !!employee,
    });

    const [selected, setSelected] = useState<Set<string>>(new Set());
    const [hasChanges, setHasChanges] = useState(false);
    const [selectedGroupId, setSelectedGroupId] = useState("");

    useEffect(() => {
        if (employee?.privileges) {
            setSelected(new Set(employee.privileges));
            setHasChanges(false);
        }
    }, [employee]);

    // Filter catalog groups based on employee's employer_type and, for Partner/Reseller
    // operators, constrain to their delegatable_privileges pool.
    const filteredCatalogGroups = useMemo(() => {
        if (!catalog || !employee) return [];
        const rawGroups =
            employee.employer_type === "PARTNER"
                ? catalog.partner_groups ?? []
                : employee.employer_type === "RESELLER"
                    ? catalog.reseller_groups ?? []
                    : catalog.employee_groups ?? [];

        const isDelegatedScope =
            currentUser?.role === "PARTNER" ||
            currentUser?.role === "RESELLER" ||
            (currentUser?.role === "EMPLOYEE" && currentUser.employer_type !== "SYSTEM");

        if (!isDelegatedScope) return rawGroups;

        const allowed = new Set(currentUser?.delegatable_privileges ?? []);
        return rawGroups
            .map((g) => ({
                ...g,
                privileges: g.privileges.filter((p) => allowed.has(p.code)),
            }))
            .filter((g) => g.privileges.length > 0);
    }, [catalog, employee, currentUser]);

    const handleChange = (next: Set<string>) => {
        setSelected(next);
        setHasChanges(true);
    };

    const applyGroup = () => {
        const g = groups.find((x) => x.id === selectedGroupId);
        if (!g) return;
        const allowedCodes = new Set(
            filteredCatalogGroups.flatMap((cg) => cg.privileges.map((p) => p.code))
        );
        const next = new Set(selected);
        let added = 0;
        g.privileges.forEach((p) => {
            if (allowedCodes.has(p)) {
                next.add(p);
                added += 1;
            }
        });
        handleChange(next);
        toast.success(`Added ${added} privileges from "${g.name}"`);
        setSelectedGroupId("");
    };

    if (userLoading || catalogLoading) {
        return (
            <div className="flex justify-center py-32">
                <Spinner size="lg" />
            </div>
        );
    }

    if (!employee) {
        return (
            <div className="flex flex-col items-center justify-center py-32 text-center px-4">
                <p className="text-lg font-semibold text-[var(--color-foreground)]">
                    Employee not found
                </p>
                <Link href={ROUTES.EMPLOYEES} className="mt-4">
                    <Button variant="outline">Back to Employees</Button>
                </Link>
            </div>
        );
    }

    const submit = async (e: React.FormEvent) => {
        e.preventDefault();
        try {
            await updatePriv.mutateAsync(Array.from(selected));
            toast.success(
                selected.size === 0
                    ? "All privileges revoked. Employee has no permissions."
                    : `${selected.size} privilege${selected.size === 1 ? "" : "s"} assigned to ${employee.username}`
            );
            setHasChanges(false);
            router.push(ROUTES.EMPLOYEES_DETAIL(id));
        } catch {
            // handled by mutation wrapper
        }
    };

    return (
        <div className="max-w-5xl space-y-5 px-2 sm:px-0 pb-10">
            {/* Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                    <Link href={ROUTES.EMPLOYEES_DETAIL(id)}>
                        <Button variant="ghost" size="sm" className="hidden sm:flex">
                            <ArrowLeft className="h-4 w-4" />
                        </Button>
                    </Link>
                    <div className="min-w-0">
                        <h2 className="text-xl font-bold text-[var(--color-foreground)] break-all flex items-center gap-2">
                            <Shield className="h-5 w-5 text-purple-500 shrink-0" />
                            Privileges — {employee.username}
                        </h2>
                        <p className="text-sm text-[var(--color-muted-foreground)] mt-0.5">
                            Grant specific operational capabilities to this {employee.employer_type.toLowerCase()} employee
                        </p>
                        <div className="flex flex-wrap gap-2 mt-1.5">
                            <Badge variant={employee.is_active ? "success" : "muted"} dot>
                                {employee.is_active ? "Active" : "Disabled"}
                            </Badge>
                            <Badge variant="info">{employee.employer_type}</Badge>
                            <code className="text-[10px] font-mono text-[var(--color-muted-foreground)] px-2 py-0.5 rounded bg-[var(--color-muted)]">
                                {employee.email}
                            </code>
                        </div>
                    </div>
                </div>
                <Link href={ROUTES.EMPLOYEES_EDIT(id)} className="shrink-0">
                    <Button variant="outline" size="sm" icon={<Pencil className="h-4 w-4" />}>
                        Edit profile
                    </Button>
                </Link>
            </div>

            {/* Info banner about zero-default policy */}
            <div
                className="rounded-lg border p-3 flex items-start gap-2"
                style={{
                    backgroundColor: "var(--color-info-subtle)",
                    borderColor: "var(--color-info-border)",
                }}
            >
                <Shield className="h-4 w-4 mt-0.5 shrink-0 text-blue-500" />
                <div className="text-xs text-[var(--color-foreground)]">
                    <p className="font-semibold">Zero-default hierarchical privilege policy</p>
                    <p className="mt-0.5 text-[var(--color-muted-foreground)]">
                        Employees have <strong>no privileges by default</strong>. Capabilities are bounded by
                        what the parent organization is permitted to delegate.
                    </p>
                </div>
            </div>

            {hasChanges && (
                <div
                    className="rounded-lg border p-3 flex items-start gap-2"
                    style={{
                        backgroundColor: "var(--color-warning-subtle)",
                        borderColor: "var(--color-warning-border)",
                    }}
                >
                    <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0 text-amber-500" />
                    <div className="text-xs text-[var(--color-foreground)] flex-1">
                        You have unsaved changes. Click <strong>Save Privileges</strong> to apply.
                    </div>
                </div>
            )}

            <form onSubmit={submit} className="space-y-4 dashboard-sticky-form">
                {/* Apply Privilege Group Selector */}
                {groups.length > 0 && (
                    <div className="rounded-lg border border-[var(--color-border)] bg-[var(--color-card)] p-4 flex flex-col sm:flex-row sm:items-center gap-4">
                        <div className="flex-1">
                            <p className="text-sm font-semibold text-[var(--color-foreground)] flex items-center gap-2">
                                <Layers className="h-4 w-4 text-blue-500" />
                                Apply Privilege Group
                            </p>
                            <p className="text-xs text-[var(--color-muted-foreground)] mt-1">
                                Select a predefined group to quickly add its privileges to the selection.
                            </p>
                        </div>
                        <div className="flex items-center gap-2 w-full sm:w-auto">
                            <Select
                                className="w-full sm:w-64"
                                value={selectedGroupId}
                                onChange={(e) => setSelectedGroupId(e.target.value)}
                                options={[
                                    { label: "Select a group...", value: "" },
                                    ...groups.map((g) => ({ label: g.name, value: g.id })),
                                ]}
                            />
                            <Button
                                type="button"
                                variant="secondary"
                                disabled={!selectedGroupId}
                                onClick={applyGroup}
                            >
                                Apply
                            </Button>
                        </div>
                    </div>
                )}

                <PrivilegeEditor
                    groups={filteredCatalogGroups}
                    selected={selected}
                    onChange={handleChange}
                />

                {/* Actions */}
                <div className="flex justify-end dashboard-sticky-actions">
                    <div
                        className="inline-flex mr-3.5 flex-col-reverse sm:flex-row items-stretch sm:items-center gap-2 rounded-xl border border-[var(--color-border)] px-3 py-2.5 shadow-xl"
                        style={{ backgroundColor: "var(--color-card)" }}
                    >
                        <Link href={ROUTES.EMPLOYEES_DETAIL(id)} className="w-full sm:w-auto">
                            <Button
                                variant="outline"
                                type="button"
                                disabled={updatePriv.isPending}
                                className="w-full"
                            >
                                Cancel
                            </Button>
                        </Link>
                        <Button
                            type="submit"
                            loading={updatePriv.isPending}
                            disabled={!hasChanges}
                            icon={<Save className="h-4 w-4" />}
                            className="w-full sm:w-auto"
                        >
                            Save Privileges ({selected.size})
                        </Button>
                    </div>
                </div>
            </form>
        </div>
    );
}
