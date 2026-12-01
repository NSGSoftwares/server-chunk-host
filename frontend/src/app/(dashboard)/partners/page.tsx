"use client";

import { useState } from "react";
import Link from "next/link";
import {
    Search, Building, Users, Handshake,
    Eye, Pencil, Shield, UserCheck, UserX, Trash2,
    RefreshCw, Plus,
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
import { Can } from "@/components/rbac/Can";
import { Privilege } from "@/lib/privileges";
import { useAuthStore } from "@/store/authStore";
import { usePartners } from "@/lib/queries/useRbac";
import { partnerService, getErrorMessage } from "@/lib/api";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { PageGuard } from "@/components/rbac/PageGuard";
import { masterAccountService } from "@/lib/api/masterAccountService";
import { ROUTES } from "@/lib/routes";

export default function PartnersPage() {
    const [search, setSearch] = useState("");
    const [deletingId, setDeletingId] = useState<string | null>(null);
    const [changingRoleId, setChangingRoleId] = useState<string | null>(null);
    const user = useAuthStore((s) => s.user);
    const qc = useQueryClient();

    const { data, isLoading } = usePartners({ search: search || undefined });

    const rows = Array.isArray(data) ? data : (data?.results ?? []);
    const totalPartners = data?.count ?? rows.length;
    const totalResellers = rows.reduce((a, p) => a + (p.resellers_count || 0), 0);
    const totalUsers = rows.reduce((a, p) => a + (p.users_count || 0), 0);

    const toggleStatus = async (id: string, currentStatus: string) => {
        try {
            const isActive = currentStatus === "ACTIVE";
            if (isActive) await partnerService.suspend(id);
            else await partnerService.activate(id);
            toast.success(isActive ? "Partner suspended" : "Partner activated");
            qc.invalidateQueries({ queryKey: ["partners"] });
        } catch (err) {
            toast.error(getErrorMessage(err));
        }
    };

    const handleDelete = async (id: string, name: string) => {
        if (!confirm(`Permanently delete partner "${name}"?\nThis action cannot be undone.`)) {
            return;
        }
        setDeletingId(id);
        try {
            await partnerService.remove(id);
            toast.success(`Deleted ${name}`);
            qc.invalidateQueries({ queryKey: ["partners"] });
        } catch (err) {
            toast.error(getErrorMessage(err));
        } finally {
            setDeletingId(null);
        }
    };

    const handleBadgeChange = async (id: string, badge: string) => {
        try {
            await partnerService.update(id, { badge });
            toast.success(`Partner promoted to ${badge}`);
            qc.invalidateQueries({ queryKey: ["partners"] });
        } catch {
            toast.error("Failed to update badge");
        }
    };

    const handleChangeRole = async (identifier: string | number, name: string) => {
        if (!confirm(
            `Reset role for "${name}"?\n\n` +
            `All privileges, partner profile, and linked resellers/users\n` +
            `will be permanently removed. The account will be set to PENDING\n` +
            `for role reassignment.\n\nContinue?`
        )) return;

        setChangingRoleId(String(identifier));
        try {
            const updated = await masterAccountService.changeRole(String(identifier));
            toast.success(`Role reset. Redirecting to reassign role for ${name}…`);
            qc.invalidateQueries({ queryKey: ["partners"] });
            window.location.href = `${ROUTES.ACCOUNTS.CREATE}?id=${updated.id}`;
        } catch (err) {
            toast.error(getErrorMessage(err) || "Failed to change role");
        } finally {
            setChangingRoleId(null);
        }
    };

    return (
        <PageGuard privilege={Privilege.VIEW_ALL_PARTNERS} roles={["SUPER_ADMIN", "EMPLOYEE"]}>
            <div className="space-y-5">
                {/* Header */}
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                        <h2 className="text-xl font-bold text-[var(--color-foreground)]">Partners</h2>
                        <p className="text-sm text-[var(--color-muted-foreground)] mt-0.5">
                            {user?.role === "PARTNER"
                                ? "Your partner profile"
                                : "Manage partner accounts and their hierarchies"}
                        </p>
                    </div>
                    <Can privilege={Privilege.CREATE_PARTNER}>
                        <Link href={ROUTES.ACCOUNTS.CREATE}>
                            <Button icon={<Plus className="h-4 w-4" />}>Add Partner</Button>
                        </Link>
                    </Can>
                </div>

                {/* Stats */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {[
                        {
                            label: "Total Partners",
                            value: totalPartners,
                            icon: Building,
                            color: "text-blue-600 dark:text-blue-400",
                            bg: "bg-blue-100 dark:bg-blue-950/50",
                        },
                        {
                            label: "Total Resellers",
                            value: totalResellers,
                            icon: Handshake,
                            color: "text-purple-600 dark:text-purple-400",
                            bg: "bg-purple-100 dark:bg-purple-950/50",
                        },
                        {
                            label: "Total Server Users",
                            value: totalUsers,
                            icon: Users,
                            color: "text-emerald-600 dark:text-emerald-400",
                            bg: "bg-emerald-100 dark:bg-emerald-950/50",
                        },
                    ].map(({ label, value, icon: Ic, color, bg }) => (
                        <div
                            key={label}
                            className="flex items-center gap-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-card)] p-4"
                        >
                            <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${bg}`}>
                                <Ic className={`h-5 w-5 ${color}`} />
                            </div>
                            <div className="min-w-0">
                                <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--color-muted-foreground)] truncate">
                                    {label}
                                </p>
                                <p className={`text-lg font-bold ${color}`}>{value}</p>
                            </div>
                        </div>
                    ))}
                </div>

                {/* Search */}
                <Card>
                    <CardContent className="py-3">
                        <Input
                            placeholder="Search partners…"
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            leftIcon={<Search className="h-4 w-4" />}
                        />
                    </CardContent>
                </Card>

                {/* ── Mobile cards (< md) ── */}
                <div className="space-y-3 md:hidden">
                    {isLoading ? (
                        Array.from({ length: 3 }).map((_, i) => (
                            <Skeleton key={i} className="h-36 w-full rounded-xl" />
                        ))
                    ) : rows.length === 0 ? (
                        <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-card)] py-12 text-center text-sm text-[var(--color-muted-foreground)]">
                            No partners found matching your search.
                        </div>
                    ) : (
                        rows.map((p) => (
                            <div
                                key={p.id}
                                className="rounded-xl border border-[var(--color-border)] bg-[var(--color-card)] p-4 space-y-3"
                            >
                                <div className="flex items-start justify-between gap-3">
                                    <div className="flex items-center gap-3 min-w-0">
                                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-blue-100 dark:bg-blue-950/50">
                                            <Building className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                                        </div>
                                        <div className="min-w-0">
                                            <p className="font-medium text-[var(--color-foreground)] truncate">
                                                {p.name}
                                            </p>
                                            <p className="text-xs text-[var(--color-muted-foreground)] truncate">
                                                {p.company_name || p.email}
                                            </p>
                                            <p className="text-[10px] font-mono text-[var(--color-muted-foreground)] mt-0.5">
                                                @{p.account_username}
                                            </p>
                                        </div>
                                    </div>
                                    <Badge variant={p.status === "ACTIVE" ? "success" : "muted"} dot>
                                        {p.status === "ACTIVE" ? "Active" : "Disabled"}
                                    </Badge>
                                </div>

                                <div className="flex flex-wrap items-center gap-2">
                                    <Badge variant="info" size="sm">
                                        {p.badge || "BASE"}
                                    </Badge>
                                    <span className="text-xs text-[var(--color-muted-foreground)]">
                                        {p.resellers_count ?? 0} resellers
                                    </span>
                                    <span className="text-xs text-[var(--color-muted-foreground)]">
                                        {p.users_count ?? 0} users
                                    </span>
                                </div>

                                <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-[var(--color-border)]">
                                    <Link href={`${ROUTES.SELLERS.PARTNERS}/${p.id}`}>
                                        <Button variant="outline" size="xs" icon={<Eye className="h-3.5 w-3.5" />}>
                                            View
                                        </Button>
                                    </Link>
                                    <Can privilege={Privilege.UPDATE_OWN_PARTNERS}>
                                        <Link href={`${ROUTES.SELLERS.PARTNERS}/${p.id}/edit`}>
                                            <Button variant="outline" size="xs" icon={<Pencil className="h-3.5 w-3.5" />}>
                                                Edit
                                            </Button>
                                        </Link>
                                        <Link href={`${ROUTES.SELLERS.PARTNERS}/${p.id}/privileges`}>
                                            <Button variant="outline" size="xs" icon={<Shield className="h-3.5 w-3.5" />}>
                                                Privileges
                                            </Button>
                                        </Link>
                                    </Can>
                                    <div className="flex-1" />
                                    <Can privilege={Privilege.UPDATE_OWN_PARTNERS}>
                                        <Button
                                            variant="ghost"
                                            size="xs"
                                            title={p.status === "ACTIVE" ? "Suspend" : "Activate"}
                                            onClick={() => toggleStatus(p.id, p.status as string)}
                                        >
                                            {p.status === "ACTIVE" ? (
                                                <UserX className="h-3.5 w-3.5 text-amber-500" />
                                            ) : (
                                                <UserCheck className="h-3.5 w-3.5 text-emerald-500" />
                                            )}
                                        </Button>
                                    </Can>
                                    <Can privilege={[
                                        Privilege.CHANGE_ROLE_ALL_PARTNERS,
                                        Privilege.CHANGE_ROLE_OWN_PARTNERS,
                                    ]}>
                                        <Button
                                            variant="ghost"
                                            size="xs"
                                            title="Change Role"
                                            disabled={changingRoleId === p.id}
                                            onClick={() => handleChangeRole(p.id, p.name)}
                                        >
                                            <RefreshCw className="h-3.5 w-3.5 text-orange-500" />
                                        </Button>
                                    </Can>
                                    <Can privilege={Privilege.DELETE_OWN_PARTNERS}>
                                        <Button
                                            variant="ghost"
                                            size="xs"
                                            title="Delete"
                                            disabled={deletingId === p.id}
                                            onClick={() => handleDelete(p.id, p.name)}
                                        >
                                            <Trash2 className="h-3.5 w-3.5 text-red-500" />
                                        </Button>
                                    </Can>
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
                                    <TableHead>Partner</TableHead>
                                    <TableHead className="hidden lg:table-cell">Login</TableHead>
                                    <TableHead>Tier</TableHead>
                                    <TableHead className="text-center">Status</TableHead>
                                    <TableHead className="text-center hidden xl:table-cell">Resellers</TableHead>
                                    <TableHead className="text-center hidden xl:table-cell">Users</TableHead>
                                    <TableHead className="hidden xl:table-cell">Created</TableHead>
                                    <TableHead className="text-right">Actions</TableHead>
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
                                    <TableEmpty message="No partners found matching your search." />
                                ) : (
                                    rows.map((p) => (
                                        <TableRow key={p.id}>
                                            <TableCell>
                                                <div className="flex items-center gap-3 min-w-0">
                                                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-100 dark:bg-blue-950/50">
                                                        <Building className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                                                    </div>
                                                    <div className="min-w-0">
                                                        <p className="font-medium text-[var(--color-foreground)] truncate">
                                                            {p.name}
                                                        </p>
                                                        <p className="text-xs text-[var(--color-muted-foreground)] truncate">
                                                            {p.company_name || p.email}
                                                        </p>
                                                        <p className="text-[10px] font-mono text-[var(--color-muted-foreground)] lg:hidden mt-0.5">
                                                            @{p.account_username}
                                                        </p>
                                                    </div>
                                                </div>
                                            </TableCell>

                                            <TableCell className="hidden lg:table-cell">
                                                <code className="rounded bg-[var(--color-muted)] px-1.5 py-0.5 text-xs font-mono">
                                                    {p.account_username}
                                                </code>
                                            </TableCell>

                                            <TableCell>
                                                <Can
                                                    privilege={Privilege.UPDATE_OWN_PARTNERS}
                                                    fallback={
                                                        <Badge variant="info" size="sm">
                                                            {p.badge || "BASE"}
                                                        </Badge>
                                                    }
                                                >
                                                    <select
                                                        className="text-[10px] font-semibold tracking-wider rounded-md border border-[var(--color-border)] px-2 py-1 outline-none focus:ring-2 focus:ring-[var(--color-ring)] cursor-pointer"
                                                        style={{
                                                            backgroundColor: "var(--color-card)",
                                                            color: "var(--color-foreground)",
                                                        }}
                                                        defaultValue={p.badge || "BASE"}
                                                        onChange={(e) => handleBadgeChange(p.id, e.target.value)}>
                                                        {["BASE", "BRONZE", "SILVER", "GOLD", "PLATINUM", "DIAMOND"].map((b) => (
                                                            <option
                                                                key={b}
                                                                value={b}
                                                                style={{
                                                                    backgroundColor: "var(--color-card)",
                                                                    color: "var(--color-foreground)",
                                                                }}
                                                            >
                                                                {b}
                                                            </option>
                                                        ))}
                                                    </select>
                                                </Can>
                                            </TableCell>

                                            <TableCell className="text-center">
                                                <Badge variant={p.status === "ACTIVE" ? "success" : "muted"} dot>
                                                    {p.status === "ACTIVE" ? "Active" : "Disabled"}
                                                </Badge>
                                            </TableCell>

                                            <TableCell className="text-center hidden xl:table-cell">
                                                <Badge variant="info">{p.resellers_count ?? 0}</Badge>
                                            </TableCell>

                                            <TableCell className="text-center hidden xl:table-cell">
                                                <span className="text-sm font-medium text-[var(--color-foreground)]">
                                                    {p.users_count ?? 0}
                                                </span>
                                            </TableCell>

                                            <TableCell className="hidden xl:table-cell text-sm text-[var(--color-muted-foreground)]">
                                                {formatDate(p.created_at)}
                                            </TableCell>

                                            <TableCell>
                                                <div className="flex items-center justify-end gap-0.5">
                                                    <Link href={`${ROUTES.SELLERS.PARTNERS}/${p.id}`}>
                                                        <Button variant="ghost" size="xs" title="View">
                                                            <Eye className="h-3.5 w-3.5" />
                                                        </Button>
                                                    </Link>
                                                    <Can privilege={Privilege.UPDATE_OWN_PARTNERS}>
                                                        <Link href={`${ROUTES.SELLERS.PARTNERS}/${p.id}/edit`}>
                                                            <Button variant="ghost" size="xs" title="Edit">
                                                                <Pencil className="h-3.5 w-3.5" />
                                                            </Button>
                                                        </Link>
                                                        <Link href={`${ROUTES.SELLERS.PARTNERS}/${p.id}/privileges`}>
                                                            <Button variant="ghost" size="xs" title="Privileges">
                                                                <Shield className="h-3.5 w-3.5" />
                                                            </Button>
                                                        </Link>
                                                        <Button
                                                            variant="ghost"
                                                            size="xs"
                                                            title={p.status === "ACTIVE" ? "Suspend" : "Activate"}
                                                            onClick={() => toggleStatus(p.id, p.status as string)}
                                                        >
                                                            {p.status === "ACTIVE" ? (
                                                                <UserX className="h-3.5 w-3.5 text-amber-500" />
                                                            ) : (
                                                                <UserCheck className="h-3.5 w-3.5 text-emerald-500" />
                                                            )}
                                                        </Button>
                                                    </Can>
                                                    <Can privilege={[
                                                        Privilege.CHANGE_ROLE_ALL_PARTNERS,
                                                        Privilege.CHANGE_ROLE_OWN_PARTNERS,
                                                    ]}>
                                                        <Button
                                                            variant="ghost"
                                                            size="xs"
                                                            title="Change Role"
                                                            disabled={changingRoleId === p.id}
                                                            onClick={() => handleChangeRole(p.id, p.name)}
                                                        >
                                                            <RefreshCw className="h-3.5 w-3.5 text-orange-500" />
                                                        </Button>
                                                    </Can>
                                                    <Can privilege={Privilege.DELETE_OWN_PARTNERS}>
                                                        <Button
                                                            variant="ghost"
                                                            size="xs"
                                                            title="Delete"
                                                            disabled={deletingId === p.id}
                                                            onClick={() => handleDelete(p.id, p.name)}
                                                        >
                                                            <Trash2 className="h-3.5 w-3.5 text-red-500" />
                                                        </Button>
                                                    </Can>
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
