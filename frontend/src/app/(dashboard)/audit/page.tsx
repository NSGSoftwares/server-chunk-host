"use client";

import { useMemo, useState } from "react";
import {
    Search, Download, Filter,
    UserPlus, UserMinus, ShieldCheck,
    ShieldOff, RefreshCw, Settings,
    LogIn, Terminal, Building, Handshake, Key,
    Trash2, X,
} from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Card, CardContent } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Spinner";
import {
    Table, TableHeader, TableBody,
    TableRow, TableHead, TableCell, TableEmpty,
} from "@/components/ui/Table";
import { formatDateTime, formatRelative } from "@/lib/utils";
import { toast } from "sonner";
import { Privilege } from "@/lib/privileges";
import { PageGuard } from "@/components/rbac/PageGuard";

// ─── Live data hooks ────────────────────────────────────────
import {
    useAudit, useDeleteAuditLog, useBulkDeleteAuditLogs, useClearAuditLog,
} from "@/lib/queries/useAudit";
import { useQueryClient } from "@tanstack/react-query";

// ─── Icon map for known action types ────────────────────────
const ACTION_ICON: Record<string, React.ElementType> = {
    USER_CREATED: UserPlus,
    USER_DELETED: UserMinus,
    USER_SUSPENDED: UserMinus,
    USER_ACTIVATED: UserPlus,
    RDP_GRANTED: ShieldCheck,
    RDP_REVOKED: ShieldOff,
    SUBSCRIPTION_RENEWED: RefreshCw,
    PRIVILEGE_UPDATED: Settings,
    ADMIN_LOGIN: LogIn,
    COMMAND_DISPATCHED: Terminal,
    PARTNER_CREATED: Building,
    PARTNER_DELETED: Building,
    RESELLER_CREATED: Handshake,
    SUB_ADMIN_CREATED: UserPlus,
    PRIVILEGE_GRANTED: ShieldCheck,
    PRIVILEGE_REVOKED: ShieldOff,
    PRIVILEGES_UPDATED: Settings,
    PARTNER_PRIVILEGE_GRANTED: ShieldCheck,
    PARTNER_PRIVILEGE_REVOKED: ShieldOff,
    PARTNER_PRIVILEGES_UPDATED: Settings,
    PASSWORD_RESET: Key,
};

type BadgeVariant = "success" | "danger" | "warning" | "info" | "muted" | "default";

const ACTION_VARIANT: Record<string, BadgeVariant> = {
    USER_CREATED: "success",
    USER_DELETED: "danger",
    USER_SUSPENDED: "warning",
    USER_ACTIVATED: "success",
    RDP_GRANTED: "info",
    RDP_REVOKED: "warning",
    SUBSCRIPTION_RENEWED: "success",
    PRIVILEGE_UPDATED: "info",
    ADMIN_LOGIN: "muted",
    COMMAND_DISPATCHED: "default",
    PARTNER_CREATED: "success",
    PARTNER_DELETED: "danger",
    RESELLER_CREATED: "success",
    SUB_ADMIN_CREATED: "success",
    PRIVILEGE_GRANTED: "info",
    PRIVILEGE_REVOKED: "warning",
    PRIVILEGES_UPDATED: "info",
    PARTNER_PRIVILEGE_GRANTED: "info",
    PARTNER_PRIVILEGE_REVOKED: "warning",
    PARTNER_PRIVILEGES_UPDATED: "info",
    PASSWORD_RESET: "warning",
};

// Human-readable labels
function formatAction(raw: string): string {
    return raw
        .toLowerCase()
        .split("_")
        .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
        .join(" ");
}

// NOTE: these values are sent as `category`, NOT `target_type`. The old
// code filtered on target_type directly, but "PRIVILEGE" was never a real
// target_type in the data (privilege actions log against PARTNER/USER/etc
// instead) — so that tab always returned 0 rows. The backend's `category`
// filter now maps each of these to the right underlying match (either
// target_type == value, or action IN <privilege-related actions> for
// "PRIVILEGE"). Keep this list in sync with AuditLogFilter.filter_category.
type CategoryType = "USER" | "SUBSCRIPTION" | "PRIVILEGE" | "SYSTEM" | "ALL";
const TARGET_FILTERS: { label: string; value: CategoryType }[] = [
    { label: "All", value: "ALL" },
    { label: "Users", value: "USER" },
    { label: "Subscriptions", value: "SUBSCRIPTION" },
    { label: "Privileges", value: "PRIVILEGE" },
    { label: "System", value: "SYSTEM" },
];

// ═══════════════════════════════════════════════════════════
// Page
// ═══════════════════════════════════════════════════════════
export default function AuditPage() {
    const [search, setSearch] = useState("");
    const [typeF, setTypeF] = useState<CategoryType>("ALL");
    const [dateFrom, setDateFrom] = useState(""); // yyyy-mm-dd from <input type="date">
    const [dateTo, setDateTo] = useState("");
    const [selected, setSelected] = useState<Set<string>>(new Set());
    const qc = useQueryClient();

    // ─── Live data ─────────────────────────────────────────
    const apiParams = useMemo(() => ({
        search: search || undefined,
        category: typeF === "ALL" ? undefined : typeF,
        // Start-of-day for "from", end-of-day for "to" so the range is inclusive
        created_from: dateFrom ? `${dateFrom}T00:00:00` : undefined,
        created_to: dateTo ? `${dateTo}T23:59:59` : undefined,
    }), [search, typeF, dateFrom, dateTo]);

    const { data, isLoading, isFetching } = useAudit(apiParams);
    const deleteMutation = useDeleteAuditLog();
    const bulkDeleteMutation = useBulkDeleteAuditLogs();
    const clearMutation = useClearAuditLog();
    const rows = data?.results ?? [];

    const allSelected = rows.length > 0 && rows.every((r) => selected.has(r.id));

    const handleRefresh = () => {
        qc.invalidateQueries({ queryKey: ["audit"] });
    };

    const handleClearDateRange = () => {
        setDateFrom("");
        setDateTo("");
    };

    const toggleRow = (id: string) => {
        setSelected((prev) => {
            const next = new Set(prev);
            next.has(id) ? next.delete(id) : next.add(id);
            return next;
        });
    };

    const toggleSelectAll = () => {
        setSelected((prev) => {
            if (allSelected) return new Set();
            const next = new Set(prev);
            rows.forEach((r) => next.add(r.id));
            return next;
        });
    };

    const handleDelete = (id: string) => {
        if (!window.confirm("Delete this audit log entry? This can't be undone.")) return;
        deleteMutation.mutate(id, {
            onSuccess: () => {
                setSelected((prev) => {
                    const next = new Set(prev);
                    next.delete(id);
                    return next;
                });
            },
        });
    };

    const handleDeleteSelected = () => {
        const ids = Array.from(selected);
        if (ids.length === 0) return;
        if (!window.confirm(`Delete ${ids.length} selected log entr${ids.length === 1 ? "y" : "ies"}? This can't be undone.`)) return;
        bulkDeleteMutation.mutate(ids, {
            onSuccess: () => setSelected(new Set()),
        });
    };

    const handleClearAll = () => {
        if (!window.confirm(
            "Clear the ENTIRE audit log history? This deletes every entry and can't be undone."
        )) return;
        clearMutation.mutate(undefined, {
            onSuccess: () => setSelected(new Set()),
        });
    };

    const handleExport = () => {
        if (!rows.length) {
            toast.info("No audit records to export");
            return;
        }

        // Build CSV
        const header = ["Action", "Actor", "Target", "Type", "Details", "IP", "Timestamp"];
        const csv = [
            header.join(","),
            ...rows.map((r) => [
                r.action,
                r.actor_name || "system",
                `"${(r.target || "").replace(/"/g, '""')}"`,
                r.target_type,
                `"${(r.details || "").replace(/"/g, '""')}"`,
                r.ip_address,
                r.created_at,
            ].join(",")),
        ].join("\n");

        // Download
        const blob = new Blob([csv], { type: "text/csv" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `audit-log-${new Date().toISOString().slice(0, 10)}.csv`;
        a.click();
        URL.revokeObjectURL(url);

        toast.success(`Exported ${rows.length} audit records`);
    };

    return (
        <PageGuard privilege={Privilege.VIEW_AUDIT_LOG} roles={["SUPER_ADMIN", "EMPLOYEE"]}>
            <div className="space-y-5">

                {/* Header */}
                <div className="flex items-center justify-between">
                    <div>
                        <h2 className="text-xl font-bold text-[var(--color-foreground)]">Audit Log</h2>
                        <p className="text-sm text-[var(--color-muted-foreground)]">
                            Full history of all admin and system actions · {data?.count ?? 0} entries
                        </p>
                    </div>
                    <div className="flex gap-2">
                        <Button
                            variant="outline"
                            size="sm"
                            icon={<Trash2 className="h-4 w-4" />}
                            loading={clearMutation.isPending}
                            onClick={handleClearAll}
                        >
                            Clear history
                        </Button>
                        <Button
                            variant="outline"
                            size="sm"
                            icon={<RefreshCw className={`h-4 w-4 ${isFetching ? "animate-spin" : ""}`} />}
                            onClick={handleRefresh}
                        >
                            Refresh
                        </Button>
                        <Button
                            variant="outline"
                            size="sm"
                            icon={<Download className="h-4 w-4" />}
                            onClick={handleExport}
                        >
                            Export CSV
                        </Button>
                    </div>
                </div>

                {/* Filters */}
                <Card>
                    <CardContent className="py-3 space-y-3">
                        <div className="flex flex-wrap items-center gap-3">
                            <div className="flex-1 min-w-[180px] max-w-xs">
                                <Input
                                    placeholder="Search audit log…"
                                    value={search}
                                    onChange={(e) => setSearch(e.target.value)}
                                    leftIcon={<Search className="h-4 w-4" />}
                                />
                            </div>
                            <div className="flex items-center gap-1.5">
                                <Filter className="h-4 w-4 text-[var(--color-muted-foreground)]" />
                                {TARGET_FILTERS.map((f) => (
                                    <button
                                        key={f.value}
                                        onClick={() => setTypeF(f.value)}
                                        className={[
                                            "rounded-full px-3 py-1 text-xs font-medium transition-colors",
                                            typeF === f.value
                                                ? "bg-[var(--color-primary)] text-[var(--color-primary-foreground)]"
                                                : "bg-[var(--color-muted)] text-[var(--color-muted-foreground)] hover:bg-[var(--color-secondary)]",
                                        ].join(" ")}
                                    >
                                        {f.label}
                                    </button>
                                ))}
                            </div>
                        </div>

                        {/* Date range filter */}
                        <div className="flex flex-wrap items-center gap-2 border-t pt-3" style={{ borderColor: "var(--color-border)" }}>
                            <span className="shrink-0 text-xs font-medium text-[var(--color-muted-foreground)]">Date range:</span>
                            <input
                                type="date"
                                value={dateFrom}
                                onChange={(e) => setDateFrom(e.target.value)}
                                max={dateTo || undefined}
                                className="w-[140px] shrink-0 rounded-md border bg-transparent px-2 py-1 text-xs text-[var(--color-foreground)]"
                                style={{ borderColor: "var(--color-border)" }}
                                aria-label="From date"
                            />
                            <span className="shrink-0 text-xs text-[var(--color-muted-foreground)]">to</span>
                            <input
                                type="date"
                                value={dateTo}
                                onChange={(e) => setDateTo(e.target.value)}
                                min={dateFrom || undefined}
                                className="w-[140px] shrink-0 rounded-md border bg-transparent px-2 py-1 text-xs text-[var(--color-foreground)]"
                                style={{ borderColor: "var(--color-border)" }}
                                aria-label="To date"
                            />
                            {(dateFrom || dateTo) && (
                                <button
                                    onClick={handleClearDateRange}
                                    className="flex shrink-0 items-center gap-1 text-xs text-[var(--color-muted-foreground)] hover:text-[var(--color-foreground)]"
                                >
                                    <X className="h-3 w-3" /> Clear dates
                                </button>
                            )}
                        </div>
                    </CardContent>
                </Card>

                {/* Bulk action bar */}
                {selected.size > 0 && (
                    <div
                        className="flex items-center justify-between rounded-lg border px-4 py-2.5"
                        style={{
                            backgroundColor: "var(--color-danger-subtle)",
                            borderColor: "var(--color-danger-border)",
                        }}
                    >
                        <p className="text-sm font-medium" style={{ color: "var(--color-danger)" }}>
                            {selected.size} entr{selected.size === 1 ? "y" : "ies"} selected
                        </p>
                        <div className="flex items-center gap-2">
                            <Button
                                variant="outline"
                                size="xs"
                                icon={<X className="h-3.5 w-3.5" />}
                                onClick={() => setSelected(new Set())}
                            >
                                Clear selection
                            </Button>
                            <Button
                                variant="danger"
                                size="xs"
                                icon={<Trash2 className="h-3.5 w-3.5" />}
                                loading={bulkDeleteMutation.isPending}
                                onClick={handleDeleteSelected}
                            >
                                Delete selected
                            </Button>
                        </div>
                    </div>
                )}

                {/* Table */}
                <div className="overflow-x-auto rounded-lg border" style={{ borderColor: "var(--color-border)" }}>
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead
                                    className="sticky left-0 z-10 w-8 bg-[var(--color-card)]"
                                >
                                    <input
                                        type="checkbox"
                                        checked={allSelected}
                                        onChange={toggleSelectAll}
                                        disabled={rows.length === 0}
                                        aria-label="Select all"
                                    />
                                </TableHead>
                                <TableHead className="whitespace-nowrap">Action</TableHead>
                                <TableHead className="whitespace-nowrap">Actor</TableHead>
                                <TableHead className="whitespace-nowrap">Target</TableHead>
                                <TableHead className="whitespace-nowrap">Type</TableHead>
                                <TableHead>Details</TableHead>
                                <TableHead className="whitespace-nowrap">IP Address</TableHead>
                                <TableHead className="whitespace-nowrap">When</TableHead>
                                <TableHead
                                    className="sticky right-0 z-10 whitespace-nowrap bg-[var(--color-card)] text-right"
                                >
                                    Action
                                </TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {isLoading
                                ? Array.from({ length: 6 }).map((_, i) => (
                                    <TableRow key={i}>
                                        <TableCell colSpan={9}><Skeleton className="h-10 w-full" /></TableCell>
                                    </TableRow>
                                ))
                                : rows.length === 0
                                    ? <TableEmpty message="No audit logs match your search" />
                                    : rows.map((log) => {
                                        const Icon = ACTION_ICON[log.action] ?? Settings;
                                        const variant = ACTION_VARIANT[log.action] ?? "default";
                                        const isDeleting = deleteMutation.isPending && deleteMutation.variables === log.id;

                                        const iconBg =
                                            variant === "success" ? "bg-emerald-100 dark:bg-emerald-950/50" :
                                                variant === "danger" ? "bg-red-100 dark:bg-red-950/50" :
                                                    variant === "warning" ? "bg-amber-100 dark:bg-amber-950/50" :
                                                        variant === "info" ? "bg-blue-100 dark:bg-blue-950/50" :
                                                            "bg-[var(--color-muted)]";

                                        const iconColor =
                                            variant === "success" ? "text-emerald-600 dark:text-emerald-400" :
                                                variant === "danger" ? "text-red-600 dark:text-red-400" :
                                                    variant === "warning" ? "text-amber-600 dark:text-amber-400" :
                                                        variant === "info" ? "text-blue-600 dark:text-blue-400" :
                                                            "text-[var(--color-muted-foreground)]";

                                        return (
                                            <TableRow key={log.id}>
                                                {/* Select */}
                                                <TableCell className="sticky left-0 z-10 bg-[var(--color-card)]">
                                                    <input
                                                        type="checkbox"
                                                        checked={selected.has(log.id)}
                                                        onChange={() => toggleRow(log.id)}
                                                        aria-label={`Select log ${log.id}`}
                                                    />
                                                </TableCell>

                                                {/* Action */}
                                                <TableCell className="whitespace-nowrap">
                                                    <div className="flex items-center gap-2">
                                                        <div className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${iconBg}`}>
                                                            <Icon className={`h-3.5 w-3.5 ${iconColor}`} />
                                                        </div>
                                                        <Badge variant={variant}>{formatAction(log.action)}</Badge>
                                                    </div>
                                                </TableCell>

                                                {/* Actor */}
                                                <TableCell className="whitespace-nowrap font-medium text-[var(--color-foreground)]">
                                                    <div className="flex items-center gap-1.5">
                                                        <span className={`h-1.5 w-1.5 rounded-full shrink-0 ${log.actor_name === "system"
                                                            ? "bg-purple-500"
                                                            : "bg-blue-500"
                                                            }`} />
                                                        <span className="text-sm font-medium text-[var(--color-foreground)]">
                                                            {log.actor_name || "system"}
                                                        </span>
                                                    </div>
                                                </TableCell>

                                                {/* Target */}
                                                <TableCell className="whitespace-nowrap text-sm font-medium text-[var(--color-foreground)]">
                                                    {log.target || "—"}
                                                </TableCell>

                                                {/* Target type */}
                                                <TableCell className="whitespace-nowrap">
                                                    <Badge variant="muted" className="text-[10px]">
                                                        {log.target_type}
                                                    </Badge>
                                                </TableCell>

                                                {/* Details */}
                                                <TableCell className="max-w-[200px]">
                                                    <p className="truncate text-xs text-[var(--color-muted-foreground)]"
                                                        title={log.details}>
                                                        {log.details || "—"}
                                                    </p>
                                                </TableCell>

                                                {/* IP */}
                                                <TableCell className="whitespace-nowrap">
                                                    <code className="text-xs font-mono text-[var(--color-muted-foreground)]">
                                                        {log.ip_address || "—"}
                                                    </code>
                                                </TableCell>

                                                {/* When */}
                                                <TableCell className="whitespace-nowrap">
                                                    <p className="text-xs text-[var(--color-foreground)]">
                                                        {formatRelative(log.created_at)}
                                                    </p>
                                                    <p className="text-[10px] text-[var(--color-muted-foreground)]">
                                                        {formatDateTime(log.created_at)}
                                                    </p>
                                                </TableCell>

                                                {/* Delete */}
                                                <TableCell className="sticky right-0 z-10 whitespace-nowrap bg-[var(--color-card)] text-right">
                                                    <Button
                                                        variant="ghost"
                                                        size="xs"
                                                        loading={isDeleting}
                                                        icon={<Trash2 className="h-3.5 w-3.5" />}
                                                        onClick={() => handleDelete(log.id)}
                                                        aria-label="Delete log entry"
                                                    />
                                                </TableCell>
                                            </TableRow>
                                        );
                                    })
                            }
                        </TableBody>
                    </Table>
                </div>
            </div>
        </PageGuard>
    );
}
