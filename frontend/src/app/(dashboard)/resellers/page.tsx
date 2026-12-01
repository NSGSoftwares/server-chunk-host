"use client";

import { useState } from "react";
import Link from "next/link";
import {
    Plus, Search, Handshake, Users,
    Eye, Pencil, UserCheck, UserX, Trash2, RefreshCw,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Badge } from "@/components/ui/Badge";
import { Skeleton } from "@/components/ui/Spinner";
import { Card, CardContent } from "@/components/ui/Card";
import {
    Table, TableHeader, TableBody,
    TableRow, TableHead, TableCell, TableEmpty,
} from "@/components/ui/Table";
import { formatDate } from "@/lib/utils";
import { Privilege, PartnerPrivilege } from "@/lib/privileges";
import { PageGuard } from "@/components/rbac/PageGuard";
import { Can } from "@/components/rbac/Can";
import { useAuthStore } from "@/store/authStore";
import { useResellers } from "@/lib/queries/useRbac";
import { resellerService, getErrorMessage } from "@/lib/api";
import { masterAccountService } from "@/lib/api/masterAccountService";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ROUTES } from "@/lib/routes";

export default function ResellersPage() {
    const [search, setSearch] = useState("");
    const [deletingId, setDeletingId] = useState<string | null>(null);
    const [changingRoleId, setChangingRoleId] = useState<string | null>(null);
    const user = useAuthStore((s) => s.user);
    const can = useAuthStore((s) => s.can);
    const qc = useQueryClient();

    const { data, isLoading } = useResellers({ search: search || undefined });
    const rows = Array.isArray(data) ? data : (data?.results ?? []);

    const canCreate =
        user?.role === "SUPER_ADMIN" ||
        (user?.role === "PARTNER" && can(PartnerPrivilege.PARTNER_CREATE_RESELLER)) ||
        (user?.role === "EMPLOYEE" &&
            user.privileges?.includes(Privilege.CREATE_RESELLER));

    const canManage =
        user?.role === "SUPER_ADMIN" ||
        (user?.role === "PARTNER" && can(PartnerPrivilege.PARTNER_UPDATE_RESELLER)) ||
        (user?.role === "EMPLOYEE" &&
            (user.privileges?.includes(Privilege.UPDATE_OWN_RESELLERS) ||
                user.privileges?.includes(Privilege.UPDATE_ALL_RESELLERS) ||
                user.privileges?.includes(Privilege.CREATE_RESELLER)));

    const canDelete =
        user?.role === "SUPER_ADMIN" ||
        (user?.role === "PARTNER" && can(PartnerPrivilege.PARTNER_DELETE_RESELLER)) ||
        (user?.role === "EMPLOYEE" &&
            (user.privileges?.includes(Privilege.DELETE_OWN_RESELLERS) ||
                user.privileges?.includes(Privilege.DELETE_ALL_RESELLERS)));

    const canSuspend = user?.role === "SUPER_ADMIN"
        || (user?.role === "PARTNER" && can(PartnerPrivilege.PARTNER_SUSPEND_RESELLER))
        || (user?.role === "EMPLOYEE" && can(Privilege.SUSPEND_RESELLER));

    const toggleStatus = async (id: string, currentStatus: string) => {
        try {
            const isActive = currentStatus === "ACTIVE";
            if (isActive) await resellerService.suspend(id);
            else await resellerService.activate(id);
            toast.success(isActive ? "Reseller suspended" : "Reseller activated");
            qc.invalidateQueries({ queryKey: ["resellers"] });
        } catch (err) {
            toast.error(getErrorMessage(err));
        }
    };

    const handleDelete = async (id: string, name: string) => {
        if (
            !confirm(
                `Permanently delete reseller "${name}"?\nThis cannot be undone.`
            )
        ) {
            return;
        }
        setDeletingId(id);
        try {
            await resellerService.remove(id);
            toast.success(`Deleted ${name}`);
            qc.invalidateQueries({ queryKey: ["resellers"] });
        } catch (err) {
            toast.error(getErrorMessage(err));
        } finally {
            setDeletingId(null);
        }
    };

    const handleChangeRole = async (id: string, name: string) => {
        if (!confirm(
            `Reset role for "${name}"?\n\n` +
            `All privileges and reseller profile will be permanently removed.\n` +
            `The account will be set to PENDING for role reassignment.\n\nContinue?`
        )) return;

        setChangingRoleId(id);
        try {
            const updated = await masterAccountService.changeRole(id);
            toast.success(`Role reset. Redirecting to reassign role for ${name}…`);
            qc.invalidateQueries({ queryKey: ["resellers"] });
            window.location.href = `${ROUTES.ACCOUNTS.CREATE}?id=${updated.id}`;
        } catch (err) {
            toast.error(getErrorMessage(err) || "Failed to change role");
        } finally {
            setChangingRoleId(null);
        }
    };

    return (
        <PageGuard privilege={[Privilege.VIEW_ALL_RESELLERS, Privilege.VIEW_OWN_RESELLERS]} partnerPrivilege={PartnerPrivilege.PARTNER_VIEW_ALL_RESELLERS} roles={["SUPER_ADMIN", "EMPLOYEE", "PARTNER"]}>
            <div className="space-y-5">
                {/* Header */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div>
                        <h2 className="text-xl font-bold text-[var(--color-foreground)]">
                            Resellers
                        </h2>
                        <p className="text-sm text-[var(--color-muted-foreground)] mt-0.5">
                            {user?.role === "PARTNER"
                                ? "Your resellers — they can add users only"
                                : "Manage reseller accounts (users only, no privileges)"}
                        </p>
                    </div>
                    {canCreate && (
                        <Link href={ROUTES.ACCOUNTS.CREATE} className="shrink-0">
                            <Button icon={<Plus className="h-4 w-4" />} className="w-full sm:w-auto">
                                Add Reseller
                            </Button>
                        </Link>
                    )}
                </div>

                {/* Search */}
                <Card>
                    <CardContent className="py-3">
                        <div className="max-w-md">
                            <Input
                                placeholder="Search resellers…"
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                leftIcon={<Search className="h-4 w-4" />}
                            />
                        </div>
                    </CardContent>
                </Card>

                {/* Table */}
                <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-card)] overflow-hidden">
                    <div className="overflow-x-auto">
                        <Table>
                            <TableHeader>
                                <TableRow className="bg-[var(--color-muted)]/50 hover:bg-[var(--color-muted)]/50">
                                    <TableHead className="min-w-[180px]">
                                        Reseller
                                    </TableHead>
                                    <TableHead className="min-w-[120px] hidden md:table-cell">
                                        Partner
                                    </TableHead>
                                    <TableHead className="min-w-[110px] hidden sm:table-cell">
                                        Login
                                    </TableHead>
                                    <TableHead className="min-w-[90px]">
                                        Status
                                    </TableHead>
                                    <TableHead className="min-w-[100px] hidden lg:table-cell">
                                        Users
                                    </TableHead>
                                    <TableHead className="min-w-[100px] hidden xl:table-cell">
                                        Created
                                    </TableHead>
                                    <TableHead className="text-right min-w-[200px]">
                                        Actions
                                    </TableHead>
                                </TableRow>
                            </TableHeader>

                            <TableBody>
                                {isLoading ? (
                                    Array.from({ length: 4 }).map((_, i) => (
                                        <TableRow key={i}>
                                            <TableCell colSpan={7}>
                                                <Skeleton className="h-12 w-full" />
                                            </TableCell>
                                        </TableRow>
                                    ))
                                ) : rows.length === 0 ? (
                                    <TableEmpty message="No resellers found matching your search." />
                                ) : (
                                    rows.map((r) => (
                                        <TableRow
                                            key={r.id}
                                            className="group hover:bg-[var(--color-muted)]/20"
                                        >
                                            <TableCell>
                                                <div className="flex items-center gap-3">
                                                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-purple-100 dark:bg-purple-950/50">
                                                        <Handshake className="h-4 w-4 text-purple-600 dark:text-purple-400" />
                                                    </div>
                                                    <div className="min-w-0">
                                                        <p className="font-medium text-[var(--color-foreground)] truncate">
                                                            {r.name}
                                                        </p>
                                                        <p className="text-xs text-[var(--color-muted-foreground)] truncate">
                                                            {r.company_name || r.email}
                                                        </p>
                                                        <div className="flex flex-wrap items-center gap-1.5 mt-1 sm:hidden">
                                                            <span className="text-[10px] font-mono text-[var(--color-muted-foreground)]">
                                                                @{r.account_username}
                                                            </span>
                                                            {r.partner_name && (
                                                                <Badge
                                                                    variant="info"
                                                                    className="text-[10px] px-1.5 py-0"
                                                                >
                                                                    {r.partner_name}
                                                                </Badge>
                                                            )}
                                                        </div>
                                                    </div>
                                                </div>
                                            </TableCell>

                                            <TableCell className="hidden md:table-cell">
                                                <Badge variant="info">
                                                    {r.partner_name || "—"}
                                                </Badge>
                                            </TableCell>

                                            <TableCell className="hidden sm:table-cell">
                                                <code className="rounded bg-[var(--color-muted)] px-1.5 py-0.5 text-xs font-mono text-[var(--color-foreground)]">
                                                    {r.account_username}
                                                </code>
                                            </TableCell>

                                            <TableCell>
                                                <Badge
                                                    variant={
                                                        r.status === "ACTIVE"
                                                            ? "success"
                                                            : "muted"
                                                    }
                                                    dot
                                                >
                                                    {r.status === "ACTIVE"
                                                        ? "Active"
                                                        : "Disabled"}
                                                </Badge>
                                            </TableCell>

                                            <TableCell className="hidden lg:table-cell">
                                                <div className="flex items-center gap-1.5">
                                                    <Users className="h-3.5 w-3.5 text-[var(--color-muted-foreground)]" />
                                                    <span className="text-sm font-medium text-[var(--color-foreground)]">
                                                        {r.users_count ?? 0}
                                                    </span>
                                                </div>
                                            </TableCell>

                                            <TableCell className="hidden xl:table-cell text-sm text-[var(--color-muted-foreground)]">
                                                {formatDate(r.created_at)}
                                            </TableCell>

                                            <TableCell className="text-right">
                                                <div className="flex items-center justify-end gap-1 opacity-100 sm:opacity-70 group-hover:opacity-100 transition-opacity">
                                                    <Link href={`${ROUTES.SELLERS.RESELLERS}/${r.id}`}>
                                                        <Button
                                                            variant="ghost"
                                                            size="xs"
                                                            title="View"
                                                        >
                                                            <Eye className="h-4 w-4 text-[var(--color-muted-foreground)] hover:text-[var(--color-foreground)]" />
                                                        </Button>
                                                    </Link>

                                                    {canManage && (
                                                        <>
                                                            <Link
                                                                href={`${ROUTES.SELLERS.RESELLERS}/${r.id}/edit`}
                                                            >
                                                                <Button
                                                                    variant="ghost"
                                                                    size="xs"
                                                                    title="Edit"
                                                                >
                                                                    <Pencil className="h-4 w-4 text-[var(--color-muted-foreground)] hover:text-blue-500" />
                                                                </Button>
                                                            </Link>

                                                            {canSuspend && <Button
                                                                variant="ghost"
                                                                size="xs"
                                                                title={
                                                                    r.status === "ACTIVE"
                                                                        ? "Suspend"
                                                                        : "Activate"
                                                                }
                                                                onClick={() =>
                                                                    toggleStatus(r.id, r.status)
                                                                }
                                                            >
                                                                {r.status === "ACTIVE" ? (
                                                                    <UserX className="h-4 w-4 text-amber-500" />
                                                                ) : (
                                                                    <UserCheck className="h-4 w-4 text-emerald-500" />
                                                                )}
                                                            </Button>}
                                                        </>
                                                    )}

                                                    {/* Change Role — per row */}
                                                    <Can
                                                        privilege={[
                                                            Privilege.CHANGE_ROLE_ALL_RESELLERS,
                                                            Privilege.CHANGE_ROLE_OWN_RESELLERS,
                                                        ]}
                                                    >
                                                        <Button
                                                            variant="ghost"
                                                            size="xs"
                                                            title="Change Role"
                                                            disabled={changingRoleId === r.id}
                                                            onClick={() =>
                                                                handleChangeRole(r.id, r.name)
                                                            }
                                                        >
                                                            <RefreshCw className="h-4 w-4 text-orange-500" />
                                                        </Button>
                                                    </Can>

                                                    {canDelete && (
                                                        <Button
                                                            variant="ghost"
                                                            size="xs"
                                                            title="Delete"
                                                            disabled={deletingId === r.id}
                                                            onClick={() =>
                                                                handleDelete(r.id, r.name)
                                                            }
                                                        >
                                                            <Trash2 className="h-4 w-4 text-red-500" />
                                                        </Button>
                                                    )}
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
        </PageGuard>
    );
}
