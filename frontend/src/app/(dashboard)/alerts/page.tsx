"use client";

import { useState, useMemo } from "react";
import {
    AlertTriangle, AlertOctagon,
    Info, CheckCircle2, Bell, RefreshCw, Trash2, X,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Card, CardContent } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Spinner";
import {
    Table, TableHeader, TableBody,
    TableRow, TableHead, TableCell, TableEmpty,
} from "@/components/ui/Table";
import { formatRelative, ALERT_SEVERITY } from "@/lib/utils";
import type { AlertSeverity } from "@/types/alert.types";
import { PageGuard } from "@/components/rbac/PageGuard";
import { Privilege } from "@/lib/privileges";
import { useServerStore } from "@/store/serverStore"; // 👈 Global Store

import {
    useAlerts, useResolveAlert, useResolveAllAlerts,
    useDeleteAlert, useBulkDeleteAlerts, useClearResolvedAlerts,
} from "@/lib/queries/useAlerts";
import { useQueryClient } from "@tanstack/react-query";
import { useAuthStore } from "@/store/authStore";

const SEV_ICON: Record<AlertSeverity, React.ElementType> = {
    INFO: Info,
    WARNING: AlertTriangle,
    CRITICAL: AlertOctagon,
};

const SEV_COLOR: Record<AlertSeverity, string> = {
    INFO: "text-blue-500",
    WARNING: "text-amber-500",
    CRITICAL: "text-red-500",
};

const SEV_SUBTLE: Record<AlertSeverity, string> = {
    INFO: "info",
    WARNING: "warning",
    CRITICAL: "danger",
};

type FilterVal = AlertSeverity | "ALL" | "ACTIVE" | "RESOLVED";
const FILTERS: { label: string; value: FilterVal }[] = [
    { label: "All", value: "ALL" },
    { label: "Active", value: "ACTIVE" },
    { label: "Resolved", value: "RESOLVED" },
    { label: "Critical", value: "CRITICAL" },
    { label: "Warning", value: "WARNING" },
    { label: "Info", value: "INFO" },
];

export default function AlertsPage() {
    const [filter, setFilter] = useState<FilterVal>("ALL");
    const [selected, setSelected] = useState<Set<string>>(new Set());
    const qc = useQueryClient();
    const role = useAuthStore((s) => s.user?.role);
    const can = useAuthStore((s) => s.can);
    const canResolve = role === "SUPER_ADMIN" || can(Privilege.RESOLVE_ALERTS);
    const canDismiss = role === "SUPER_ADMIN" || can(Privilege.DISMISS_ALERTS);

    const { activeServerId } = useServerStore(); // 👈 Use TopBar Server

    const apiParams = useMemo(() => {
        let params: any = { server_id: activeServerId || undefined };
        if (filter === "ACTIVE") params.is_resolved = false;
        else if (filter === "RESOLVED") params.is_resolved = true;
        else if (filter !== "ALL") params.severity = filter;
        return params;
    }, [filter, activeServerId]);

    const { data, isLoading, isFetching } = useAlerts(apiParams);
    const resolveMutation = useResolveAlert();
    const resolveAllMutation = useResolveAllAlerts();
    const deleteMutation = useDeleteAlert();
    const bulkDeleteMutation = useBulkDeleteAlerts();
    const clearResolvedMutation = useClearResolvedAlerts();
    const alerts = data?.results ?? [];

    const active = alerts.filter((a) => !a.is_resolved).length;
    const critical = alerts.filter((a) => a.severity === "CRITICAL" && !a.is_resolved).length;
    const warnings = alerts.filter((a) => a.severity === "WARNING" && !a.is_resolved).length;

    const deletableAlerts = useMemo(() => alerts.filter((a) => a.is_resolved), [alerts]);
    const allDeletableSelected = deletableAlerts.length > 0 && deletableAlerts.every((a) => selected.has(a.id));

    const handleResolve = (id: string) => resolveMutation.mutate(id);
    const handleRefresh = () => qc.invalidateQueries({ queryKey: ["alerts"] });

    const handleDelete = (id: string) => {
        if (!window.confirm("Delete this alert from history? This can't be undone.")) return;
        deleteMutation.mutate(id, {
            onSuccess: () => setSelected((prev) => { const next = new Set(prev); next.delete(id); return next; }),
        });
    };

    const toggleRow = (id: string) => setSelected((prev) => { const next = new Set(prev); next.has(id) ? next.delete(id) : next.add(id); return next; });
    const toggleSelectAll = () => setSelected((prev) => {
        if (allDeletableSelected) return new Set();
        const next = new Set(prev);
        deletableAlerts.forEach((a) => next.add(a.id));
        return next;
    });

    const handleDeleteSelected = () => {
        const ids = Array.from(selected);
        if (ids.length === 0) return;
        if (!window.confirm(`Delete ${ids.length} selected alert(s)? This can't be undone.`)) return;
        bulkDeleteMutation.mutate(ids, { onSuccess: () => setSelected(new Set()) });
    };

    const handleResolveAll = () => {
        if (!window.confirm(`Resolve all ${active} active alert(s)?`)) return;
        resolveAllMutation.mutate();
    };

    const handleClearHistory = () => {
        if (!window.confirm("Clear all resolved alerts? Active alerts will be kept. This can't be undone.")) return;
        clearResolvedMutation.mutate(undefined, { onSuccess: () => setSelected(new Set()) });
    };

    return (
        <PageGuard privilege={Privilege.VIEW_ALERTS} roles={["SUPER_ADMIN", "EMPLOYEE"]}>
            <div className="space-y-5">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                        <h2 className="text-xl font-bold text-[var(--color-foreground)]">Alerts</h2>
                        <p className="text-sm text-[var(--color-muted-foreground)]">
                            System alerts and threshold breaches {activeServerId && "for selected server"}
                        </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                        {active > 0 && (
                            <div className="flex items-center gap-1.5 rounded-full border px-3 py-1" style={{ backgroundColor: "var(--color-danger-subtle)", borderColor: "var(--color-danger-border)" }}>
                                <Bell className="h-3.5 w-3.5 text-[var(--color-destructive)]" />
                                <span className="text-xs font-semibold text-[var(--color-destructive)]">{active} active</span>
                            </div>
                        )}
                        {canResolve && active > 0 && <Button variant="outline" size="sm" icon={<CheckCircle2 className="h-4 w-4" />} loading={resolveAllMutation.isPending} onClick={handleResolveAll}>Resolve all</Button>}
                        {canDismiss && <Button variant="outline" size="sm" icon={<Trash2 className="h-4 w-4" />} loading={clearResolvedMutation.isPending} onClick={handleClearHistory}>Clear history</Button>}
                        <Button variant="outline" size="sm" icon={<RefreshCw className={`h-4 w-4 ${isFetching ? "animate-spin" : ""}`} />} onClick={handleRefresh}>Refresh</Button>
                    </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    {[
                        { label: "Active Alerts", value: isLoading ? "—" : active, bg: "bg-[var(--color-danger-subtle)]", border: "border-[var(--color-danger-border)]", color: "text-red-600 dark:text-red-400" },
                        { label: "Critical", value: isLoading ? "—" : critical, bg: "bg-[var(--color-danger-subtle)]", border: "border-[var(--color-danger-border)]", color: "text-red-600 dark:text-red-400" },
                        { label: "Warnings", value: isLoading ? "—" : warnings, bg: "bg-[var(--color-warning-subtle)]", border: "border-[var(--color-warning-border)]", color: "text-amber-600 dark:text-amber-400" },
                    ].map(({ label, value, bg, border, color }) => (
                        <div key={label} className={`rounded-xl border px-4 py-3 ${bg} ${border}`}>
                            <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--color-muted-foreground)]">{label}</p>
                            <p className={`mt-1 text-2xl font-bold ${color}`}>{value}</p>
                        </div>
                    ))}
                </div>

                <Card>
                    <CardContent className="py-3">
                        <div className="flex flex-wrap gap-1.5">
                            {FILTERS.map((f) => (
                                <button key={f.value} onClick={() => setFilter(f.value)} className={["rounded-full px-3 py-1 text-xs font-medium transition-colors", filter === f.value ? "bg-[var(--color-primary)] text-[var(--color-primary-foreground)]" : "bg-[var(--color-muted)] text-[var(--color-muted-foreground)] hover:bg-[var(--color-secondary)]",].join(" ")}>{f.label}</button>
                            ))}
                        </div>
                    </CardContent>
                </Card>

                {filter !== "ACTIVE" && filter !== "CRITICAL" && selected.size > 0 && (
                    <div className="flex items-center justify-between rounded-lg border px-4 py-2.5" style={{ backgroundColor: "var(--color-danger-subtle)", borderColor: "var(--color-danger-border)" }}>
                        <p className="text-sm font-medium" style={{ color: "var(--color-danger)" }}>{selected.size} alert(s) selected</p>
                        <div className="flex items-center gap-2">
                            <Button variant="outline" size="xs" icon={<X className="h-3.5 w-3.5" />} onClick={() => setSelected(new Set())}>Clear selection</Button>
                            {canDismiss && <Button variant="danger" size="xs" icon={<Trash2 className="h-3.5 w-3.5" />} loading={bulkDeleteMutation.isPending} onClick={handleDeleteSelected}>Delete selected</Button>}
                        </div>
                    </div>
                )}

                {isLoading ? (
                    <div className="space-y-3">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-20 w-full" />)}</div>
                ) : filter === "ACTIVE" || filter === "CRITICAL" ? (
                    <div className="space-y-3">
                        {alerts.length === 0 ? (
                            <div className="rounded-xl border border-[var(--color-border)] py-16 text-center">
                                <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-500" />
                                <p className="mt-3 text-sm font-medium text-[var(--color-foreground)]">All clear — no active alerts</p>
                            </div>
                        ) : (
                            alerts.map((alert) => {
                                const Icon = SEV_ICON[alert.severity];
                                const cfg = ALERT_SEVERITY[alert.severity];
                                const isBusy = resolveMutation.isPending && resolveMutation.variables === alert.id;
                                const sevKey = SEV_SUBTLE[alert.severity];

                                return (
                                    <div key={alert.id} className="flex items-start gap-4 rounded-xl border p-4 animate-fade-in" style={{ backgroundColor: `var(--color-${sevKey}-subtle)`, borderColor: `var(--color-${sevKey}-border)` }}>
                                        <Icon className={`mt-0.5 h-5 w-5 shrink-0 ${SEV_COLOR[alert.severity]}`} />
                                        <div className="flex-1 min-w-0">
                                            <div className="flex items-start justify-between gap-2">
                                                <p className="text-sm font-semibold text-[var(--color-foreground)]">{alert.message}</p>
                                                <Badge variant={cfg.variant} className="shrink-0">{cfg.label}</Badge>
                                            </div>
                                            <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-[var(--color-muted-foreground)]">
                                                {/* 👇 NEW: Target Server Display */}
                                                {!activeServerId && <span className="font-semibold">{alert.server_name ?? "—"}</span>}
                                                <span>{alert.alert_type}</span>
                                                {alert.metric_value > 0 && <span>Value: <strong>{alert.metric_value}</strong> / Threshold: {alert.threshold_value}</span>}
                                                <span>{formatRelative(alert.created_at)}</span>
                                            </div>
                                        </div>
                                        {canResolve && !alert.is_resolved && <Button variant="outline" size="xs" loading={isBusy} onClick={() => handleResolve(alert.id)} className="shrink-0">Resolve</Button>}
                                    </div>
                                );
                            })
                        )}
                    </div>
                ) : (
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead className="w-8"><input type="checkbox" checked={allDeletableSelected} onChange={toggleSelectAll} disabled={deletableAlerts.length === 0} aria-label="Select all deletable alerts" /></TableHead>
                                <TableHead>Severity</TableHead>
                                {!activeServerId && <TableHead>Server</TableHead>}
                                <TableHead>Type</TableHead>
                                <TableHead>Message</TableHead>
                                <TableHead>Value / Threshold</TableHead>
                                <TableHead>Status</TableHead>
                                <TableHead>When</TableHead>
                                <TableHead className="text-right">Action</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {alerts.length === 0 ? (
                                <TableEmpty message="No alerts found" />
                            ) : (
                                alerts.map((alert) => {
                                    const Icon = SEV_ICON[alert.severity];
                                    const cfg = ALERT_SEVERITY[alert.severity];
                                    const isBusy = resolveMutation.isPending && resolveMutation.variables === alert.id;
                                    const isDeleting = deleteMutation.isPending && deleteMutation.variables === alert.id;

                                    return (
                                        <TableRow key={alert.id}>
                                            <TableCell>{canDismiss && <input type="checkbox" checked={selected.has(alert.id)} onChange={() => toggleRow(alert.id)} disabled={!alert.is_resolved} aria-label={`Select alert ${alert.id}`} />}</TableCell>
                                            <TableCell><div className="flex items-center gap-1.5"><Icon className={`h-4 w-4 ${SEV_COLOR[alert.severity]}`} /><Badge variant={cfg.variant}>{cfg.label}</Badge></div></TableCell>

                                            {/* 👇 NEW: Server Column */}
                                            {!activeServerId && (
                                                <TableCell className="text-xs text-[var(--color-muted-foreground)]">
                                                    {alert.server_name ?? <span>—</span>}
                                                </TableCell>
                                            )}

                                            <TableCell><code className="text-xs bg-[var(--color-muted)] px-1.5 py-0.5 rounded font-mono text-[var(--color-foreground)]">{alert.alert_type}</code></TableCell>
                                            <TableCell className="max-w-[260px]"><p className="truncate text-sm text-[var(--color-foreground)]" title={alert.message}>{alert.message}</p></TableCell>
                                            <TableCell className="text-sm text-[var(--color-foreground)]">{alert.metric_value > 0 ? <span><strong>{alert.metric_value}</strong> / {alert.threshold_value}</span> : <span className="text-[var(--color-muted-foreground)]">—</span>}</TableCell>
                                            <TableCell>{alert.is_resolved ? <Badge variant="success" dot>Resolved</Badge> : <Badge variant="danger" dot>Active</Badge>}</TableCell>
                                            <TableCell className="text-xs text-[var(--color-muted-foreground)]">{formatRelative(alert.created_at)}</TableCell>
                                            <TableCell className="text-right">
                                                <div className="flex items-center justify-end gap-1.5">
                                                    {canResolve && !alert.is_resolved && <Button variant="ghost" size="xs" loading={isBusy} onClick={() => handleResolve(alert.id)}>Resolve</Button>}
                                                    {canDismiss && alert.is_resolved && <Button variant="ghost" size="xs" loading={isDeleting} icon={<Trash2 className="h-3.5 w-3.5" />} onClick={() => handleDelete(alert.id)} aria-label="Delete alert" />}
                                                </div>
                                            </TableCell>
                                        </TableRow>
                                    );
                                })
                            )}
                        </TableBody>
                    </Table>
                )}
            </div>
        </PageGuard>
    );
}
