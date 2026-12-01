"use client";

import { useState, useMemo } from "react";
import {
    Search, RefreshCw, RotateCcw, Trash2, X,
    CheckCircle2, XCircle, Clock,
    Loader2, AlertTriangle,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Badge } from "@/components/ui/Badge";
import { Skeleton } from "@/components/ui/Spinner";
import { Privilege } from "@/lib/privileges";
import {
    Table, TableHeader, TableBody,
    TableRow, TableHead, TableCell, TableEmpty,
} from "@/components/ui/Table";
import { Card, CardContent } from "@/components/ui/Card";
import {
    formatDateTime,
    COMMAND_STATUS, COMMAND_LABELS,
} from "@/lib/utils";
import type { CommandStatus } from "@/types/command.types";
import { PageGuard } from "@/components/rbac/PageGuard";
import { useServerStore } from "@/store/serverStore"; // 👈 Global Store

import {
    useCommands, useRetryCommand,
    useDeleteCommand, useBulkDeleteCommands, useClearAllCommands,
} from "@/lib/queries/useCommands";
import { useQueryClient } from "@tanstack/react-query";

const FILTERS: { label: string; value: CommandStatus | "ALL" }[] = [
    { label: "All", value: "ALL" },
    { label: "Pending", value: "PENDING" },
    { label: "Running", value: "RUNNING" },
    { label: "Success", value: "SUCCESS" },
    { label: "Failed", value: "FAILED" },
    { label: "Retrying", value: "RETRYING" },
];

const STATUS_ICON: Record<CommandStatus, React.ElementType> = {
    SUCCESS: CheckCircle2,
    FAILED: XCircle,
    PENDING: Clock,
    RUNNING: Loader2,
    RETRYING: AlertTriangle,
};

const STATUS_COLOR: Record<CommandStatus, string> = {
    SUCCESS: "text-emerald-500",
    FAILED: "text-red-500",
    PENDING: "text-blue-500",
    RUNNING: "text-purple-500",
    RETRYING: "text-amber-500",
};

const PRIORITY_VARIANT = {
    URGENT: "danger",
    HIGH: "danger",
    NORMAL: "info",
    LOW: "muted",
} as const;

const ACTIVE_STATUSES: CommandStatus[] = ["PENDING", "RUNNING"];

export default function CommandsPage() {
    const [search, setSearch] = useState("");
    const [active, setActive] = useState<CommandStatus | "ALL">("ALL");
    const [selected, setSelected] = useState<Set<string>>(new Set());
    const qc = useQueryClient();

    const { activeServerId } = useServerStore(); // 👈 Use TopBar Server

    const apiParams = {
        search: search || undefined,
        status: active === "ALL" ? undefined : active,
        server_id: activeServerId || undefined, // 👈 Apply Filter
    };

    const { data, isLoading, isFetching } = useCommands(apiParams);
    const retryMutation = useRetryCommand();
    const deleteMutation = useDeleteCommand();
    const bulkDeleteMutation = useBulkDeleteCommands();
    const clearAllMutation = useClearAllCommands();

    const rows = useMemo(() => data?.results ?? [], [data?.results]);

    const counts = useMemo(() => ({
        total: data?.count ?? 0,
        success: rows.filter((c) => c.status === "SUCCESS").length,
        failed: rows.filter((c) => c.status === "FAILED").length,
        pending: rows.filter((c) => c.status === "PENDING").length,
    }), [rows, data]);

    const deletableRows = useMemo(
        () => rows.filter((c) => !ACTIVE_STATUSES.includes(c.status)),
        [rows],
    );
    const allDeletableSelected =
        deletableRows.length > 0 && deletableRows.every((c) => selected.has(c.id));

    const handleRefresh = () => qc.invalidateQueries({ queryKey: ["commands"] });
    const handleRetry = (id: string) => retryMutation.mutate(id);

    const handleDelete = (id: string) => {
        if (!window.confirm("Delete this command from history? This can't be undone.")) return;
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

    const toggleRow = (id: string) => {
        setSelected((prev) => {
            const next = new Set(prev);
            if (next.has(id)) next.delete(id);
            else next.add(id);
            return next;
        });
    };

    const toggleSelectAll = () => {
        setSelected((prev) => {
            if (allDeletableSelected) return new Set();
            const next = new Set(prev);
            deletableRows.forEach((c) => next.add(c.id));
            return next;
        });
    };

    const handleDeleteSelected = () => {
        const ids = Array.from(selected);
        if (ids.length === 0) return;
        if (!window.confirm(`Delete ${ids.length} selected command(s)? This can't be undone.`)) return;
        bulkDeleteMutation.mutate(ids, {
            onSuccess: () => setSelected(new Set()),
        });
    };

    const handleClearAll = () => {
        if (!window.confirm("Clear ALL command history? Pending/running commands will be kept. This can't be undone.")) return;
        clearAllMutation.mutate(undefined, {
            onSuccess: () => setSelected(new Set()),
        });
    };

    return (
        <PageGuard privilege={Privilege.VIEW_AGENT_COMMANDS} roles={["SUPER_ADMIN", "EMPLOYEE"]}>
            <div className="space-y-5">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                        <h2 className="text-xl font-bold text-[var(--color-foreground)]">Agent Commands</h2>
                        <p className="text-sm text-[var(--color-muted-foreground)]">
                            Dispatched commands and execution results {activeServerId && "for selected server"}
                        </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                        <Button variant="outline" size="sm" icon={<Trash2 className="h-4 w-4" />} loading={clearAllMutation.isPending} onClick={handleClearAll}>
                            Clear history
                        </Button>
                        <Button variant="outline" size="sm" icon={<RefreshCw className={`h-4 w-4 ${isFetching ? "animate-spin" : ""}`} />} onClick={handleRefresh}>
                            Refresh
                        </Button>
                    </div>
                </div>

                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    {[
                        { label: "Total", value: isLoading ? "—" : counts.total, color: "text-[var(--color-foreground)]", bg: "bg-[var(--color-muted)]" },
                        { label: "Success", value: isLoading ? "—" : counts.success, color: "text-emerald-600 dark:text-emerald-400", bg: "bg-emerald-50 dark:bg-emerald-950/40" },
                        { label: "Failed", value: isLoading ? "—" : counts.failed, color: "text-red-600 dark:text-red-400", bg: "bg-red-50 dark:bg-red-950/40" },
                        { label: "Pending", value: isLoading ? "—" : counts.pending, color: "text-blue-600 dark:text-blue-400", bg: "bg-blue-50 dark:bg-blue-950/40" },
                    ].map(({ label, value, color, bg }) => (
                        <div key={label} className={`rounded-xl border border-[var(--color-border)] px-4 py-3 ${bg}`}>
                            <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--color-muted-foreground)]">{label}</p>
                            <p className={`mt-1 text-2xl font-bold ${color}`}>{value}</p>
                        </div>
                    ))}
                </div>

                <Card>
                    <CardContent className="py-3">
                        <div className="flex flex-wrap items-center gap-3">
                            <div className="flex-1 min-w-[180px] max-w-xs">
                                <Input placeholder="Search commands…" value={search} onChange={(e) => setSearch(e.target.value)} leftIcon={<Search className="h-4 w-4" />} />
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                                {FILTERS.map((f) => (
                                    <button
                                        key={f.value}
                                        onClick={() => setActive(f.value)}
                                        className={[
                                            "rounded-full px-3 py-1 text-xs font-medium transition-colors",
                                            active === f.value ? "bg-[var(--color-primary)] text-[var(--color-primary-foreground)]" : "bg-[var(--color-muted)] text-[var(--color-muted-foreground)] hover:bg-[var(--color-secondary)]",
                                        ].join(" ")}
                                    >
                                        {f.label}
                                    </button>
                                ))}
                            </div>
                        </div>
                    </CardContent>
                </Card>

                {selected.size > 0 && (
                    <div className="flex items-center justify-between rounded-lg border px-4 py-2.5" style={{ backgroundColor: "var(--color-danger-subtle)", borderColor: "var(--color-danger-border)" }}>
                        <p className="text-sm font-medium" style={{ color: "var(--color-danger)" }}>{selected.size} command(s) selected</p>
                        <div className="flex items-center gap-2">
                            <Button variant="outline" size="xs" icon={<X className="h-3.5 w-3.5" />} onClick={() => setSelected(new Set())}>Clear selection</Button>
                            <Button variant="danger" size="xs" icon={<Trash2 className="h-3.5 w-3.5" />} loading={bulkDeleteMutation.isPending} onClick={handleDeleteSelected}>Delete selected</Button>
                        </div>
                    </div>
                )}

                <Table>
                    <TableHeader>
                        <TableRow>
                            <TableHead className="w-8">
                                <input type="checkbox" checked={allDeletableSelected} onChange={toggleSelectAll} disabled={deletableRows.length === 0} aria-label="Select all deletable commands" />
                            </TableHead>
                            <TableHead>Command</TableHead>
                            {!activeServerId && <TableHead className="hidden sm:table-cell">Server</TableHead>}
                            <TableHead>User</TableHead>
                            <TableHead>Status</TableHead>
                            <TableHead className="hidden md:table-cell">Priority</TableHead>
                            <TableHead>Attempts</TableHead>
                            <TableHead className="hidden lg:table-cell">Dispatched</TableHead>
                            <TableHead className="hidden xl:table-cell">Result / Error</TableHead>
                            <TableHead className="text-right">Action</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {isLoading
                            ? Array.from({ length: 5 }).map((_, i) => (
                                <TableRow key={i}><TableCell colSpan={10}><Skeleton className="h-10 w-full" /></TableCell></TableRow>
                            ))
                            : rows.length === 0
                                ? <TableEmpty message="No commands match your filter" />
                                : rows.map((cmd) => {
                                    const stCfg = COMMAND_STATUS[cmd.status];
                                    const Icon = STATUS_ICON[cmd.status];
                                    const isRetrying = retryMutation.isPending && retryMutation.variables === cmd.id;
                                    const isDeleting = deleteMutation.isPending && deleteMutation.variables === cmd.id;
                                    const isDeletable = !ACTIVE_STATUSES.includes(cmd.status);

                                    return (
                                        <TableRow key={cmd.id}>
                                            <TableCell>
                                                <input type="checkbox" checked={selected.has(cmd.id)} onChange={() => toggleRow(cmd.id)} disabled={!isDeletable} aria-label={`Select command ${cmd.id}`} />
                                            </TableCell>
                                            <TableCell>
                                                <div className="flex items-center gap-2">
                                                    <Icon className={["h-4 w-4 shrink-0", cmd.status === "RUNNING" ? "animate-spin" : "", STATUS_COLOR[cmd.status]].join(" ")} />
                                                    <code className="rounded bg-[var(--color-muted)] px-1.5 py-0.5 text-xs font-mono text-[var(--color-foreground)]">
                                                        {COMMAND_LABELS[cmd.command_type] ?? cmd.command_type}
                                                    </code>
                                                </div>
                                            </TableCell>

                                            {/* 👇 NEW: Server Column */}
                                            {!activeServerId && (
                                                <TableCell className="text-xs text-[var(--color-muted-foreground)] hidden sm:table-cell">
                                                    {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                                                    {(cmd as any).target_server_name ?? <span>—</span>}
                                                </TableCell>
                                            )}

                                            <TableCell className="font-medium text-[var(--color-foreground)]">
                                                {cmd.user_name ?? <span className="text-[var(--color-muted-foreground)]">—</span>}
                                            </TableCell>
                                            <TableCell><Badge variant={stCfg.variant} dot>{stCfg.label}</Badge></TableCell>
                                            <TableCell className="hidden md:table-cell"><Badge variant={PRIORITY_VARIANT[cmd.priority]}>{cmd.priority}</Badge></TableCell>
                                            <TableCell>
                                                <span className={`text-sm font-medium ${cmd.attempts === cmd.max_attempts && cmd.status === "FAILED" ? "text-red-500" : "text-[var(--color-foreground)]"}`}>
                                                    {cmd.attempts}/{cmd.max_attempts}
                                                </span>
                                            </TableCell>
                                            <TableCell className="text-xs text-[var(--color-muted-foreground)] hidden lg:table-cell">
                                                {cmd.dispatched_at ? formatDateTime(cmd.dispatched_at) : <span className="text-[var(--color-muted-foreground)]">—</span>}
                                            </TableCell>
                                            <TableCell className="max-w-[180px] hidden xl:table-cell">
                                                {cmd.error_message ? (
                                                    <p className="truncate text-xs text-red-500" title={cmd.error_message}>{cmd.error_message}</p>
                                                ) : cmd.result ? (
                                                    <p className="truncate text-xs text-emerald-600 dark:text-emerald-400" title={(cmd.result as { message?: string }).message ?? ""}>
                                                        {(cmd.result as { message?: string }).message ?? "OK"}
                                                    </p>
                                                ) : <span className="text-xs text-[var(--color-muted-foreground)]">—</span>}
                                            </TableCell>
                                            <TableCell className="text-right">
                                                <div className="flex items-center justify-end gap-1.5">
                                                    {cmd.status === "FAILED" && (
                                                        <Button variant="outline" size="xs" loading={isRetrying} icon={<RotateCcw className="h-3.5 w-3.5" />} onClick={() => handleRetry(cmd.id)}>Retry</Button>
                                                    )}
                                                    {isDeletable && (
                                                        <Button variant="ghost" size="xs" loading={isDeleting} icon={<Trash2 className="h-3.5 w-3.5" />} onClick={() => handleDelete(cmd.id)} />
                                                    )}
                                                </div>
                                            </TableCell>
                                        </TableRow>
                                    );
                                })
                        }
                    </TableBody>
                </Table>
            </div>
        </PageGuard>
    );
}
