"use client";

import { useState } from "react";
import Link from "next/link";
import {
    Plus, Search, Shield, UserCheck, UserX,
    Pencil, Trash2, Eye, RefreshCw, UserCog,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { Badge } from "@/components/ui/Badge";
import { Skeleton } from "@/components/ui/Spinner";
import { masterAccountService } from "@/lib/api/masterAccountService";
import {
    Table, TableHeader, TableBody,
    TableRow, TableHead, TableCell, TableEmpty,
} from "@/components/ui/Table";
import { Card, CardContent } from "@/components/ui/Card";
import { formatDate, formatRelative } from "@/lib/utils";
import { useAuthStore } from "@/store/authStore";
import { useEmployees } from "@/lib/queries/useRbac";
import { employeeService, getErrorMessage } from "@/lib/api";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ROUTES } from "@/lib/routes";
import { PageGuard } from "@/components/rbac/PageGuard";
import { Privilege, PartnerPrivilege, ResellerPrivilege } from "@/lib/privileges";
import type { EmployerType } from "@/types/rbac.types";

export default function EmployeesPage() {
    return (
        <PageGuard
            roles={["SUPER_ADMIN", "EMPLOYEE", "PARTNER", "RESELLER"]}
            privilege={[Privilege.VIEW_ALL_EMPLOYEES, Privilege.VIEW_OWN_EMPLOYEES, Privilege.CREATE_EMPLOYEE]}
            partnerPrivilege={[PartnerPrivilege.PARTNER_VIEW_EMPLOYEES, PartnerPrivilege.PARTNER_CREATE_EMPLOYEE]}
            resellerPrivilege={[ResellerPrivilege.RESELLER_VIEW_EMPLOYEES, ResellerPrivilege.RESELLER_CREATE_EMPLOYEE]}
        >
            <EmployeesContent />
        </PageGuard>
    );
}

function EmployeesContent() {
    const user = useAuthStore((s) => s.user);
    const hasRole = useAuthStore((s) => s.hasRole);
    const can = useAuthStore((s) => s.can);

    const [search, setSearch] = useState("");
    const [employerTypeFilter, setEmployerTypeFilter] = useState<"" | EmployerType>("");
    const [deletingId, setDeletingId] = useState<string | null>(null);
    const [changingRoleId, setChangingRoleId] = useState<string | null>(null);
    const qc = useQueryClient();

    const isSystemSide =
        user?.role === "SUPER_ADMIN" ||
        (user?.role === "EMPLOYEE" && (user.employer_type ?? "SYSTEM") === "SYSTEM");

    const { data, isLoading } = useEmployees({
        search: search || undefined,
        employer_type: employerTypeFilter || undefined,
    });

    const rows = Array.isArray(data) ? data : (data?.results ?? []);

    const canCreate =
        hasRole("SUPER_ADMIN") ||
        can(Privilege.CREATE_EMPLOYEE) ||
        can(PartnerPrivilege.PARTNER_CREATE_EMPLOYEE) ||
        can(ResellerPrivilege.RESELLER_CREATE_EMPLOYEE);

    const canManagePrivs =
        hasRole("SUPER_ADMIN") ||
        can(Privilege.MANAGE_EMPLOYEE_PRIVILEGES) ||
        can(PartnerPrivilege.PARTNER_MANAGE_EMPLOYEE_PRIVILEGES) ||
        can(ResellerPrivilege.RESELLER_MANAGE_EMPLOYEE_PRIVILEGES);

    const toggle = async (id: string, isActive: boolean) => {
        try {
            if (isActive) await employeeService.suspend(id);
            else await employeeService.activate(id);
            toast.success(isActive ? "Employee suspended" : "Employee activated");
            qc.invalidateQueries({ queryKey: ["employees"] });
        } catch (err) {
            toast.error(getErrorMessage(err));
        }
    };

    const handleChangeRole = async (id: string, username: string) => {
        if (
            !confirm(
                `Reset role for "${username}"?\n\n` +
                `All current privileges and role-specific data will be permanently removed.\n` +
                `The account will be set to PENDING for role reassignment.\n\n` +
                `Continue?`
            )
        ) {
            return;
        }

        setChangingRoleId(id);
        try {
            const updated = await masterAccountService.changeRole(id);
            toast.success(`Role reset. Redirecting to reassign role for ${username}…`);
            qc.invalidateQueries({ queryKey: ["employees"] });
            window.location.href = `${ROUTES.ACCOUNTS.CREATE}?id=${updated?.id || id}`;
        } catch (err) {
            toast.error(getErrorMessage(err) || "Failed to change role");
        } finally {
            setChangingRoleId(null);
        }
    };

    const handleDelete = async (id: string, username: string) => {
        if (!confirm(`Permanently delete employee "${username}"?\nThis action cannot be undone.`)) {
            return;
        }
        setDeletingId(id);
        try {
            await employeeService.remove(id);
            toast.success(`Deleted ${username}`);
            qc.invalidateQueries({ queryKey: ["employees"] });
        } catch (err) {
            toast.error(getErrorMessage(err));
        } finally {
            setDeletingId(null);
        }
    };

    const employerBadge = (empType: EmployerType, parentPartnerName?: string, parentResellerName?: string) => {
        if (empType === "PARTNER") {
            return (
                <Badge variant="info" size="sm">
                    Partner{parentPartnerName ? ` (${parentPartnerName})` : ""}
                </Badge>
            );
        }
        if (empType === "RESELLER") {
            return (
                <Badge variant="success" size="sm">
                    Reseller{parentResellerName ? ` (${parentResellerName})` : ""}
                </Badge>
            );
        }
        return <Badge variant="muted" size="sm">System</Badge>;
    };

    return (
        <div className="space-y-5">
            {/* Header */}
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                    <h2 className="text-xl font-bold text-[var(--color-foreground)] flex items-center gap-2">
                        <UserCog className="h-5 w-5 text-purple-500" />
                        Employees
                    </h2>
                    <p className="text-sm text-[var(--color-muted-foreground)] mt-0.5">
                        Manage hierarchical employee accounts with granular privileges
                    </p>
                </div>
                {canCreate && (
                    <Link href={ROUTES.ACCOUNTS.CREATE} className="shrink-0">
                        <Button icon={<Plus className="h-4 w-4" />} className="w-full sm:w-auto">
                            Add Employee
                        </Button>
                    </Link>
                )}
            </div>

            {/* Search & Filters */}
            <Card>
                <CardContent className="py-3 flex flex-col sm:flex-row gap-3">
                    <div className="flex-1">
                        <Input
                            placeholder="Search by username or email…"
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            leftIcon={<Search className="h-4 w-4" />}
                        />
                    </div>
                    {isSystemSide && (
                        <div className="w-full sm:w-52">
                            <Select
                                value={employerTypeFilter}
                                onChange={(e) => setEmployerTypeFilter(e.target.value as "" | EmployerType)}
                                options={[
                                    { label: "All Employer Types", value: "" },
                                    { label: "System Employees", value: "SYSTEM" },
                                    { label: "Partner Employees", value: "PARTNER" },
                                    { label: "Reseller Employees", value: "RESELLER" },
                                ]}
                            />
                        </div>
                    )}
                </CardContent>
            </Card>

            {/* ── Mobile cards (< md) ── */}
            <div className="space-y-3 md:hidden">
                {isLoading ? (
                    Array.from({ length: 3 }).map((_, i) => (
                        <Skeleton key={i} className="h-28 w-full rounded-xl" />
                    ))
                ) : rows.length === 0 ? (
                    <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-card)] py-12 text-center text-sm text-[var(--color-muted-foreground)]">
                        No employees found
                    </div>
                ) : (
                    rows.map((u) => (
                        <div
                            key={u.id}
                            className="rounded-xl border border-[var(--color-border)] bg-[var(--color-card)] p-4 space-y-3"
                        >
                            <div className="flex items-start justify-between gap-3">
                                <div className="flex items-center gap-3 min-w-0">
                                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--color-accent)] text-sm font-semibold text-[var(--color-primary)]">
                                        {u.username.charAt(0).toUpperCase()}
                                    </div>
                                    <div className="min-w-0">
                                        <p className="font-medium text-[var(--color-foreground)] truncate">
                                            {u.username}
                                        </p>
                                        <p className="text-xs text-[var(--color-muted-foreground)] truncate">
                                            {u.email}
                                        </p>
                                    </div>
                                </div>
                                <Badge variant={u.is_active ? "success" : "muted"} dot>
                                    {u.is_active ? "Active" : "Disabled"}
                                </Badge>
                            </div>

                            <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--color-muted-foreground)]">
                                {employerBadge(u.employer_type, u.parent_partner_name, u.parent_reseller_name)}
                                <Badge variant="info" size="sm">
                                    {u.privileges?.length ?? 0} privileges
                                </Badge>
                                <span>
                                    Login: {u.last_login ? formatRelative(u.last_login) : "Never"}
                                </span>
                            </div>

                            <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-[var(--color-border)]">
                                <Link href={ROUTES.EMPLOYEES_DETAIL(u.id)}>
                                    <Button variant="outline" size="xs" icon={<Eye className="h-3.5 w-3.5" />}>
                                        View
                                    </Button>
                                </Link>
                                <Link href={ROUTES.EMPLOYEES_EDIT(u.id)}>
                                    <Button variant="outline" size="xs" icon={<Pencil className="h-3.5 w-3.5" />}>
                                        Edit
                                    </Button>
                                </Link>
                                {canManagePrivs && (
                                    <Link href={ROUTES.EMPLOYEES_PRIVILEGES(u.id)}>
                                        <Button variant="outline" size="xs" icon={<Shield className="h-3.5 w-3.5" />}>
                                            Privileges
                                        </Button>
                                    </Link>
                                )}
                                <div className="flex-1" />
                                {hasRole("SUPER_ADMIN") && (
                                    <Button
                                        variant="ghost"
                                        size="xs"
                                        title="Change Role"
                                        disabled={changingRoleId === u.id}
                                        onClick={() => handleChangeRole(u.id, u.username)}
                                    >
                                        <RefreshCw className="h-3.5 w-3.5 text-orange-500" />
                                    </Button>
                                )}
                                <Button
                                    variant="ghost"
                                    size="xs"
                                    title={u.is_active ? "Suspend" : "Activate"}
                                    onClick={() => toggle(u.id, u.is_active)}
                                >
                                    {u.is_active ? (
                                        <UserX className="h-3.5 w-3.5 text-amber-500" />
                                    ) : (
                                        <UserCheck className="h-3.5 w-3.5 text-emerald-500" />
                                    )}
                                </Button>
                                <Button
                                    variant="ghost"
                                    size="xs"
                                    title="Delete"
                                    disabled={deletingId === u.id}
                                    onClick={() => handleDelete(u.id, u.username)}
                                >
                                    <Trash2 className="h-3.5 w-3.5 text-red-500" />
                                </Button>
                            </div>
                        </div>
                    ))
                )}
            </div>

            {/* ── Desktop table (≥ md) ── */}
            <div className="hidden md:block rounded-xl border border-[var(--color-border)] bg-[var(--color-card)] overflow-hidden">
                <div className="overflow-x-auto">
                    <Table className="w-full">
                        <TableHeader>
                            <TableRow className="hover:bg-transparent">
                                <TableHead>Employee</TableHead>
                                <TableHead className="hidden lg:table-cell">Email</TableHead>
                                <TableHead className="text-center">Employer</TableHead>
                                <TableHead className="text-center">Status</TableHead>
                                <TableHead className="text-center">Privileges</TableHead>
                                <TableHead className="hidden xl:table-cell text-center">Last Login</TableHead>
                                <TableHead className="hidden xl:table-cell text-center">Created</TableHead>
                                <TableHead className="text-right font-medium">Actions</TableHead>
                            </TableRow>
                        </TableHeader>

                        <TableBody>
                            {isLoading ? (
                                Array.from({ length: 4 }).map((_, i) => (
                                    <TableRow key={i}>
                                        <TableCell colSpan={8}>
                                            <Skeleton className="h-12 w-full" />
                                        </TableCell>
                                    </TableRow>
                                ))
                            ) : rows.length === 0 ? (
                                <TableEmpty message="No employees found" />
                            ) : (
                                rows.map((u) => (
                                    <TableRow key={u.id}>
                                        <TableCell>
                                            <div className="flex items-center gap-3 min-w-0">
                                                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--color-accent)] text-sm font-semibold text-[var(--color-primary)]">
                                                    {u.username.charAt(0).toUpperCase()}
                                                </div>
                                                <div className="min-w-0">
                                                    <p className="font-medium text-[var(--color-foreground)] truncate">
                                                        {u.username}
                                                    </p>
                                                    <p className="text-xs text-[var(--color-muted-foreground)] truncate lg:hidden">
                                                        {u.email}
                                                    </p>
                                                </div>
                                            </div>
                                        </TableCell>
                                        <TableCell className="hidden lg:table-cell">
                                            <span className="text-sm text-[var(--color-muted-foreground)]">
                                                {u.email}
                                            </span>
                                        </TableCell>
                                        <TableCell className="text-center">
                                            {employerBadge(u.employer_type, u.parent_partner_name, u.parent_reseller_name)}
                                        </TableCell>
                                        <TableCell className="text-center">
                                            <Badge variant={u.is_active ? "success" : "muted"} dot>
                                                {u.is_active ? "Active" : "Disabled"}
                                            </Badge>
                                        </TableCell>
                                        <TableCell className="text-center">
                                            <Badge variant="info">{u.privileges?.length ?? 0}</Badge>
                                        </TableCell>
                                        <TableCell className="hidden xl:table-cell text-center">
                                            <span className="text-sm text-[var(--color-muted-foreground)]">
                                                {u.last_login ? formatRelative(u.last_login) : "Never"}
                                            </span>
                                        </TableCell>
                                        <TableCell className="hidden xl:table-cell text-center">
                                            <span className="text-sm text-[var(--color-muted-foreground)]">
                                                {formatDate(u.date_joined)}
                                            </span>
                                        </TableCell>
                                        <TableCell>
                                            <div className="flex items-center justify-end gap-0.5">
                                                <Link href={ROUTES.EMPLOYEES_DETAIL(u.id)}>
                                                    <Button variant="ghost" size="xs" title="View">
                                                        <Eye className="h-3.5 w-3.5" />
                                                    </Button>
                                                </Link>
                                                <Link href={ROUTES.EMPLOYEES_EDIT(u.id)}>
                                                    <Button variant="ghost" size="xs" title="Edit">
                                                        <Pencil className="h-3.5 w-3.5" />
                                                    </Button>
                                                </Link>
                                                {canManagePrivs && (
                                                    <Link href={ROUTES.EMPLOYEES_PRIVILEGES(u.id)}>
                                                        <Button variant="ghost" size="xs" title="Privileges">
                                                            <Shield className="h-3.5 w-3.5" />
                                                        </Button>
                                                    </Link>
                                                )}
                                                {hasRole("SUPER_ADMIN") && (
                                                    <Button
                                                        variant="ghost"
                                                        size="xs"
                                                        title="Change Role"
                                                        disabled={changingRoleId === u.id}
                                                        onClick={() => handleChangeRole(u.id, u.username)}
                                                    >
                                                        <RefreshCw className="h-3.5 w-3.5 text-orange-500" />
                                                    </Button>
                                                )}
                                                <Button
                                                    variant="ghost"
                                                    size="xs"
                                                    title={u.is_active ? "Suspend" : "Activate"}
                                                    onClick={() => toggle(u.id, u.is_active)}
                                                >
                                                    {u.is_active ? (
                                                        <UserX className="h-3.5 w-3.5 text-amber-500" />
                                                    ) : (
                                                        <UserCheck className="h-3.5 w-3.5 text-emerald-500" />
                                                    )}
                                                </Button>
                                                <Button
                                                    variant="ghost"
                                                    size="xs"
                                                    title="Delete"
                                                    disabled={deletingId === u.id}
                                                    onClick={() => handleDelete(u.id, u.username)}
                                                >
                                                    <Trash2 className="h-3.5 w-3.5 text-red-500" />
                                                </Button>
                                            </div>
                                        </TableCell>
                                    </TableRow>
                                ))
                            )}
                        </TableBody>
                    </Table>
                </div>
            </div>
        </div>
    );
}
