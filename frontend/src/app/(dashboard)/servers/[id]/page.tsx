"use client";

import { use, useState } from "react";
import Link from "next/link";
import {
    LineChart, Line, AreaChart, Area,
    XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend,
} from "recharts";
import {
    ArrowLeft, HardDrive, Activity, Cpu, MemoryStick, Network, ListChecks,
    Bell, AlertOctagon, Clock, ChevronDown, ChevronUp, PowerOff, RefreshCw, AlertTriangle, Calendar,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Spinner";
import {
    Table, TableHeader, TableBody, TableRow, TableHead, TableCell,
} from "@/components/ui/Table";
import { formatRelative, formatUptime, formatDateTime } from "@/lib/utils";
import {
    useServer, useServerHistory, useServerDisks,
    useServerProcesses, useServerIncidents,
} from "@/lib/queries/useServers";
import { serverService } from "@/lib/api/serverService";
import { ServerStatusDot } from "@/components/servers/ServerStatusBadge";
import { OSIcon } from "@/components/servers/OSIcon";
import { ROUTES } from "@/lib/routes";
import { PageGuard } from "@/components/rbac/PageGuard";
import { Privilege } from "@/lib/privileges";
import type { MetricPeriod } from "@/types/monitoring.types";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useAuthStore } from "@/store/authStore";
import { Modal } from "@/components/ui/Modal";
import { Input } from "@/components/ui/Input";
import { toast } from "sonner";
import { api } from "@/lib/api/client";

type Tab = "overview" | "cpu" | "ram" | "disks" | "network" | "processes" | "alerting" | "incidents";

const TABS: { key: Tab; label: string; icon: React.ElementType }[] = [
    { key: "overview", label: "Overview", icon: Activity },
    { key: "cpu", label: "CPU", icon: Cpu },
    { key: "ram", label: "RAM", icon: MemoryStick },
    { key: "disks", label: "Disks", icon: HardDrive },
    { key: "network", label: "Network", icon: Network },
    { key: "processes", label: "Processes", icon: ListChecks },
    { key: "alerting", label: "Alerting", icon: Bell },
    { key: "incidents", label: "Incidents", icon: AlertOctagon },
];

const CHART_TOOLTIP: React.CSSProperties = {
    background: "var(--color-card)",
    border: "1px solid var(--color-border)",
    borderRadius: "8px",
    fontSize: "12px",
    padding: "8px 12px",
};

export default function ServerDetailPage({ params }: { params: Promise<{ id: string }> }) {
    const { id } = use(params);
    return (
        <PageGuard roles={["SUPER_ADMIN", "EMPLOYEE", "PARTNER"]} privilege={[Privilege.VIEW_SERVERS]}>
            <ServerDetail id={id} />
        </PageGuard>
    );
}

function ServerDetail({ id }: { id: string }) {
    const [tab, setTab] = useState<Tab>("overview");
    const [period, setPeriod] = useState<MetricPeriod>("24h");
    const [infoOpen, setInfoOpen] = useState(true);
    const [diskCardOpen, setDiskCardOpen] = useState(true);

    const qc = useQueryClient();
    const isSuperAdmin = useAuthStore((s) => s.hasRole("SUPER_ADMIN"));
    const [shutdownOpen, setShutdownOpen] = useState(false);
    const [shutdownMode, setShutdownMode] = useState<"immediate" | "validity" | "datetime">("immediate");
    const [shutdownReason, setShutdownReason] = useState("");
    const [shutdownDelay, setShutdownDelay] = useState("30");
    const [shutdownValidityDays, setShutdownValidityDays] = useState("7");
    const [shutdownDateTime, setShutdownDateTime] = useState("");
    const [shutdownResult, setShutdownResult] = useState<{ impacted_users?: string[] } | null>(null);

    const shutdownMutation = useMutation({
        mutationFn: () => serverService.shutdown(id, {
            reason: shutdownReason || "Maintenance shutdown by Super Admin",
            delay_seconds: Number(shutdownDelay),
        }),
        onSuccess: (data: any) => {
            setShutdownResult(data);
            qc.invalidateQueries({ queryKey: ["server", id] });
            toast.success("Shutdown command queued successfully");
        },
        onError: () => toast.error("Failed to dispatch shutdown command"),
    });

    const scheduleShutdownMutation = useMutation({
        mutationFn: () => {
            if (shutdownMode === "validity") {
                return serverService.scheduleShutdown(id, {
                    validity_days: Number(shutdownValidityDays),
                    reason: shutdownReason || `Scheduled validity shutdown after ${shutdownValidityDays} days`,
                });
            } else {
                return serverService.scheduleShutdown(id, {
                    scheduled_at: new Date(shutdownDateTime).toISOString(),
                    reason: shutdownReason || `Scheduled shutdown at ${shutdownDateTime}`,
                });
            }
        },
        onSuccess: (data: any) => {
            toast.success(data?.message || "Server shutdown scheduled successfully");
            setShutdownOpen(false);
            qc.invalidateQueries({ queryKey: ["server", id] });
        },
        onError: (err: any) => {
            toast.error(err?.response?.data?.detail || "Failed to schedule shutdown");
        },
    });

    const cancelShutdownMutation = useMutation({
        mutationFn: () => serverService.cancelShutdown(id),
        onSuccess: (data: any) => {
            toast.success(data?.message || "Scheduled shutdown cancelled");
            qc.invalidateQueries({ queryKey: ["server", id] });
        },
        onError: () => toast.error("Failed to cancel scheduled shutdown"),
    });

    const refreshMetricsMutation = useMutation({
        mutationFn: () => serverService.refreshMetrics(id),
        onSuccess: () => {
            toast.success("Server metrics & ping latency refreshed");
            qc.invalidateQueries({ queryKey: ["server", id] });
        },
        onError: () => toast.error("Could not refresh metrics from server"),
    });

    const { data: server, isLoading } = useServer(id);
    const { data: history = [], isLoading: histLoading } = useServerHistory(id, period);
    const { data: disks = [] } = useServerDisks(id);

    if (isLoading || !server) {
        return (
            <div className="space-y-4">
                <Skeleton className="h-16 w-full" />
                <Skeleton className="h-96 w-full" />
            </div>
        );
    }

    const chartData = history.map((h) => ({
        ts: new Date(h.timestamp).getTime(),
        time: new Date(h.timestamp).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: true }),
        cpu: Math.round(h.cpu_percent),
        ram_used: Math.round(h.ram_used_mb || 0),
        buffers: Math.round(h.buffers_mb || 0),
        caches: Math.round(h.caches_mb || 0),
        load_1: h.load_1,
        load_5: h.load_5,
        load_15: h.load_15,
        net_in_mbps: Number(((h.net_in_bps ?? 0) * 8 / 1_000_000).toFixed(2)),
        net_out_mbps: Number(((h.net_out_bps ?? 0) * 8 / 1_000_000).toFixed(2)),
    }));

    return (
        <div className="grid grid-cols-1 xl:grid-cols-[1fr_360px] gap-5">
            {/* ── Left column ─────────────────────────── */}
            <div className="space-y-5 min-w-0">
                {/* Header */}
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                    <div className="flex items-start gap-3">
                        <Link href={ROUTES.SERVERS}>
                            <Button variant="ghost" size="sm">
                                <ArrowLeft className="h-4 w-4" />
                            </Button>
                        </Link>
                        <div className="min-w-0">
                            <h2 className="text-2xl font-bold text-[var(--color-foreground)] flex items-center gap-3">
                                <ServerStatusDot status={server.status} size="lg" />
                                {server.hostname || server.name}
                                <span className="text-xs font-normal text-[var(--color-muted-foreground)]">
                                    {server.last_seen_at ? `${formatRelative(server.last_seen_at)}` : "Never seen"}
                                </span>
                            </h2>
                            <p className="text-xs text-[var(--color-muted-foreground)] mt-1">
                                Home · Servers · <span className="text-[var(--color-foreground)]">{server.hostname || server.name}</span>
                            </p>
                        </div>
                    </div>

                    <div className="flex items-center gap-2 flex-wrap">
                        {isSuperAdmin && (
                            <button
                                type="button"
                                onClick={() => { setShutdownResult(null); setShutdownOpen(true); }}
                                className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium text-red-600 border border-red-500/40 bg-red-500/8 hover:bg-red-500/15 transition-colors"
                            >
                                <PowerOff className="h-3.5 w-3.5" />
                                Shutdown / Validity
                            </button>
                        )}
                        {/* Period picker */}
                        <div
                            className="inline-flex rounded-lg p-1"
                            style={{ backgroundColor: "var(--color-muted)" }}
                        >
                        {(["1h", "24h", "7d", "30d"] as MetricPeriod[]).map((p) => (
                            <button
                                key={p}
                                onClick={() => setPeriod(p)}
                                className={[
                                    "rounded-md px-3 py-1 text-xs font-medium transition-colors",
                                    period === p
                                        ? "bg-[var(--color-card)] text-[var(--color-foreground)] shadow-sm"
                                        : "text-[var(--color-muted-foreground)] hover:text-[var(--color-foreground)]",
                                ].join(" ")}
                            >
                                {p.toUpperCase()}
                            </button>
                        ))}
                        </div>
                    </div>
                </div>

                {/* Scheduled Shutdown Banner */}
                {server.shutdown_auto_enabled && server.shutdown_scheduled_at && (
                    <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-sm">
                        <div className="flex items-center gap-3">
                            <AlertTriangle className="h-5 w-5 text-amber-500 shrink-0" />
                            <div>
                                <p className="text-sm font-semibold text-amber-700 dark:text-amber-400">
                                    Automatic Shutdown Scheduled
                                </p>
                                <p className="text-xs text-[var(--color-muted-foreground)] mt-0.5">
                                    This server will shut down automatically on <b>{formatDateTime(server.shutdown_scheduled_at)}</b>
                                    {server.shutdown_validity_days ? ` (${server.shutdown_validity_days} days validity)` : ""}.
                                    {server.shutdown_reason ? ` — "${server.shutdown_reason}"` : ""}
                                </p>
                            </div>
                        </div>
                        {isSuperAdmin && (
                            <Button
                                variant="outline"
                                size="sm"
                                className="border-amber-500/40 text-amber-600 hover:bg-amber-500/10 text-xs shrink-0"
                                loading={cancelShutdownMutation.isPending}
                                onClick={() => cancelShutdownMutation.mutate()}
                            >
                                Cancel Automatic Shutdown
                            </Button>
                        )}
                    </div>
                )}

                {/* Tabs */}
                <div className="border-b border-[var(--color-border)] overflow-x-auto">
                    <div className="flex gap-1 min-w-max">
                        {TABS.map(({ key, label, icon: Icon }) => {
                            const active = tab === key;
                            return (
                                <button
                                    key={key}
                                    onClick={() => setTab(key)}
                                    className={[
                                        "inline-flex items-center gap-2 rounded-t-lg px-4 py-2.5 text-sm font-medium border-b-2 transition-colors whitespace-nowrap",
                                        active
                                            ? "border-[var(--color-primary)] bg-[var(--color-accent)] text-[var(--color-primary)]"
                                            : "border-transparent text-[var(--color-muted-foreground)] hover:bg-[var(--color-muted)] hover:text-[var(--color-primary)]",
                                    ].join(" ")}
                                >
                                    <Icon className="h-4 w-4" />
                                    {label}
                                </button>
                            );
                        })}
                    </div>
                </div>

                {/* Tab content */}
                {tab === "overview" && (
                    <div className="space-y-5">
                        {/* CPU Usage */}
                        <ChartCard title="CPU Usage" loading={histLoading}>
                            <ResponsiveContainer width="100%" height={220}>
                                <AreaChart data={chartData} margin={{ top: 10, right: 20, left: 0, bottom: 0 }}>
                                    <defs>
                                        <linearGradient id="cpu-grad" x1="0" y1="0" x2="0" y2="1">
                                            <stop offset="0%" stopColor="#3b82f6" stopOpacity={0.4} />
                                            <stop offset="100%" stopColor="#3b82f6" stopOpacity={0.02} />
                                        </linearGradient>
                                    </defs>
                                    <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" vertical={false} opacity={0.5} />
                                    <XAxis dataKey="time" tick={{ fontSize: 11, fill: "var(--color-muted-foreground)" }} tickLine={false} axisLine={false} />
                                    <YAxis domain={[0, 100]} tickFormatter={(v) => `${v}%`} tick={{ fontSize: 11, fill: "var(--color-muted-foreground)" }} tickLine={false} axisLine={false} width={44} />
                                    <Tooltip contentStyle={CHART_TOOLTIP} formatter={(v) => [`${v}%`, "Aggregated Usage"]} />
                                    <Legend iconType="rect" iconSize={12} wrapperStyle={{ fontSize: 12 }} />
                                    <Area type="monotone" dataKey="cpu" name="Aggregated Usage" stroke="#3b82f6" strokeWidth={2} fill="url(#cpu-grad)" isAnimationActive={false} />
                                </AreaChart>
                            </ResponsiveContainer>
                        </ChartCard>

                        {/* Load Averages */}
                        <ChartCard title="Load Averages" loading={histLoading}>
                            <ResponsiveContainer width="100%" height={200}>
                                <LineChart data={chartData} margin={{ top: 10, right: 20, left: 0, bottom: 0 }}>
                                    <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" vertical={false} opacity={0.5} />
                                    <XAxis dataKey="time" tick={{ fontSize: 11, fill: "var(--color-muted-foreground)" }} tickLine={false} axisLine={false} />
                                    <YAxis tick={{ fontSize: 11, fill: "var(--color-muted-foreground)" }} tickLine={false} axisLine={false} width={44} />
                                    <Tooltip contentStyle={CHART_TOOLTIP} />
                                    <Legend iconType="rect" iconSize={12} wrapperStyle={{ fontSize: 12 }} />
                                    <Line type="monotone" dataKey="load_1" name="1 Min" stroke="#3b82f6" strokeWidth={2} dot={false} isAnimationActive={false} />
                                    <Line type="monotone" dataKey="load_5" name="5 Min" stroke="#64748b" strokeWidth={2} dot={false} isAnimationActive={false} />
                                    <Line type="monotone" dataKey="load_15" name="15 Min" stroke="#22c55e" strokeWidth={2} dot={false} isAnimationActive={false} />
                                </LineChart>
                            </ResponsiveContainer>
                        </ChartCard>

                        {/* RAM Usage */}
                        <ChartCard title="RAM Usage" loading={histLoading}>
                            <ResponsiveContainer width="100%" height={220}>
                                <AreaChart data={chartData} margin={{ top: 10, right: 20, left: 0, bottom: 0 }}>
                                    <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" vertical={false} opacity={0.5} />
                                    <XAxis dataKey="time" tick={{ fontSize: 11, fill: "var(--color-muted-foreground)" }} tickLine={false} axisLine={false} />
                                    <YAxis tickFormatter={(v) => `${v} MB`} tick={{ fontSize: 11, fill: "var(--color-muted-foreground)" }} tickLine={false} axisLine={false} width={72} />
                                    <Tooltip contentStyle={CHART_TOOLTIP} formatter={(v) => `${v} MB`} />
                                    <Legend iconType="rect" iconSize={12} wrapperStyle={{ fontSize: 12 }} />
                                    <Area type="monotone" dataKey="buffers" name="Buffers" stackId="ram" stroke="#22c55e" fill="#22c55e" fillOpacity={0.6} isAnimationActive={false} />
                                    <Area type="monotone" dataKey="caches" name="Caches" stackId="ram" stroke="#64748b" fill="#64748b" fillOpacity={0.6} isAnimationActive={false} />
                                    <Area type="monotone" dataKey="ram_used" name="Used" stackId="ram" stroke="#3b82f6" fill="#3b82f6" fillOpacity={0.6} isAnimationActive={false} />
                                </AreaChart>
                            </ResponsiveContainer>
                        </ChartCard>
                    </div>
                )}

                {tab === "cpu" && <SingleSeriesTab title="CPU %" data={chartData} dataKey="cpu" color="#3b82f6" unit="%" />}
                {tab === "ram" && <SingleSeriesTab title="RAM Used (MB)" data={chartData} dataKey="ram_used" color="#22c55e" unit=" MB" />}
                {tab === "network" && (
                    <ChartCard title="Network Throughput (Mbps)" loading={histLoading}>
                        <ResponsiveContainer width="100%" height={280}>
                            <LineChart data={chartData} margin={{ top: 10, right: 20, left: 0, bottom: 0 }}>
                                <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" vertical={false} opacity={0.5} />
                                <XAxis dataKey="time" tick={{ fontSize: 11, fill: "var(--color-muted-foreground)" }} tickLine={false} axisLine={false} />
                                <YAxis tick={{ fontSize: 11, fill: "var(--color-muted-foreground)" }} tickLine={false} axisLine={false} width={50} />
                                <Tooltip contentStyle={CHART_TOOLTIP} formatter={(v) => `${v} Mbps`} />
                                <Legend iconType="rect" iconSize={12} wrapperStyle={{ fontSize: 12 }} />
                                <Line type="monotone" dataKey="net_in_mbps" name="Inbound" stroke="#22c55e" strokeWidth={2} dot={false} isAnimationActive={false} />
                                <Line type="monotone" dataKey="net_out_mbps" name="Outbound" stroke="#3b82f6" strokeWidth={2} dot={false} isAnimationActive={false} />
                            </LineChart>
                        </ResponsiveContainer>
                    </ChartCard>
                )}

                {tab === "disks" && <DisksTab serverId={id} />}
                {tab === "processes" && <ProcessesTab serverId={id} />}
                {tab === "alerting" && <PlaceholderTab label="Alerting rules for this server" />}
                {tab === "incidents" && <IncidentsTab serverId={id} />}
            </div>

            {/* ── Right sidebar: Server Info + Disk Usage ── */}
            <div className="space-y-5">
                <Card>
                    <CardHeader
                        className="flex flex-row items-center justify-between cursor-pointer"
                        onClick={() => setInfoOpen((v) => !v)}
                    >
                        <div className="flex items-center gap-2">
                            <CardTitle className="text-base">Server Info</CardTitle>
                            <button
                                type="button"
                                title="Refresh server metrics & ping latency"
                                disabled={refreshMetricsMutation.isPending}
                                onClick={(e) => {
                                    e.stopPropagation();
                                    refreshMetricsMutation.mutate();
                                }}
                                className="p-1 rounded text-[var(--color-muted-foreground)] hover:text-[var(--color-foreground)] hover:bg-[var(--color-muted)] transition-colors"
                            >
                                <RefreshCw className={`h-3.5 w-3.5 ${refreshMetricsMutation.isPending ? "animate-spin text-blue-500" : ""}`} />
                            </button>
                        </div>
                        {infoOpen ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                    </CardHeader>
                    {infoOpen && (
                        <CardContent className="space-y-0 divide-y divide-[var(--color-border)] pt-0">
                            {isSuperAdmin && <InfoRow label="Hostname" value={server.hostname || "—"} />}
                            <InfoRow label="Agent Connection" value="Outbound HTTPS to portal" />
                            <InfoRow label="Operating System" value={
                                <span className="flex items-center gap-2">
                                    <OSIcon os={server.os_family} size={16} />
                                    {server.os_version || server.os_family}
                                </span>
                            } />
                            <InfoRow label="Kernel" value={server.kernel || "—"} />
                            <InfoRow label="Arch" value={server.arch || "—"} />
                            <InfoRow label="Server Time" value={server.server_time ? formatDateTime(server.server_time) : "—"} />
                            <InfoRow label="Uptime" value={server.uptime_seconds ? formatUptime(server.uptime_seconds) : "—"} />
                            <InfoRow label="CPU Model" value={server.cpu_model || "—"} />
                            <InfoRow label="CPU Cores" value={
                                server.cpu_cores ? `${server.cpu_cores} Cores${server.cpu_mhz ? ` @ ${server.cpu_mhz.toFixed(0)} MHz` : ""}` : "—"
                            } />
                            <InfoRow label="Load" value={
                                server.load_1 != null ? (
                                    <span className="tabular-nums">
                                        <b>{server.load_1.toFixed(2)}</b> (1 Min) <b>{server.load_5?.toFixed(2)}</b> (5 Min) <b>{server.load_15?.toFixed(2)}</b> (15 Min)
                                    </span>
                                ) : server.cpu_percent != null ? `${server.cpu_percent.toFixed(1)}%` : "—"
                            } />
                            <InfoRow label="RAM" value={
                                server.ram_total_mb ? (
                                    <span className="tabular-nums">
                                        <b>{Math.round(server.ram_used_mb ?? 0)} MB</b> / {Math.round(server.ram_total_mb)} MB Total
                                        <span className="ml-1 text-[11px] text-[var(--color-muted-foreground)]">
                                            ({Math.round(((server.ram_used_mb ?? 0) / server.ram_total_mb) * 100)}%)
                                        </span>
                                    </span>
                                ) : "—"
                            } />
                            <InfoRow label="Swap" value={
                                server.swap_total_mb ? (
                                    <span className="tabular-nums">
                                        <b>{Math.round(server.swap_used_mb ?? 0)} MB</b> / {Math.round(server.swap_total_mb)} MB Total
                                        <span className="ml-1 text-[11px] text-[var(--color-muted-foreground)]">
                                            ({Math.round(((server.swap_used_mb ?? 0) / server.swap_total_mb) * 100)}%)
                                        </span>
                                    </span>
                                ) : "—"
                            } />
                            {isSuperAdmin && <>
                                <InfoRow label="IP Address" value={server.ip_address || "—"} />
                                <InfoRow label="BM (Base Machine)" value={server.bm_machine || "—"} />
                                <InfoRow label="User Connection Host" value={server.user_connection_host || "—"} />
                                <InfoRow label="User Connection IP" value={server.user_connection_ip || "—"} />
                            </>}
                            <InfoRow label="SSH Sessions" value={server.ssh_sessions ?? 0} />
                            <InfoRow label="Active Connections" value={server.active_connections ?? 0} />
                            <InfoRow label="PING Latency" value={server.ping_latency_ms != null ? `${server.ping_latency_ms.toFixed(2)} ms` : "—"} />
                            <InfoRow label="Agent Version" value={server.agent_version || "—"} />
                        </CardContent>
                    )}
                </Card>

                <Card>
                    <CardHeader
                        className="flex flex-row items-center justify-between cursor-pointer"
                        onClick={() => setDiskCardOpen((v) => !v)}
                    >
                        <CardTitle className="text-base">Disk Usage</CardTitle>
                        {diskCardOpen ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                    </CardHeader>
                    {diskCardOpen && (
                        <CardContent className="pt-0">
                            {disks.length === 0 ? (
                                <p className="py-6 text-center text-sm text-[var(--color-muted-foreground)]">
                                    No disk data
                                </p>
                            ) : (
                                <Table>
                                    <TableHeader>
                                        <TableRow>
                                            <TableHead>Mount</TableHead>
                                            <TableHead className="text-right">Used</TableHead>
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                        {disks.map((d) => (
                                             <TableRow key={d.mount}>
                                                <TableCell className="font-mono text-xs">{d.mount}</TableCell>
                                                <TableCell className="text-right">
                                                    <div className="flex items-center justify-end gap-2">
                                                        <div className="w-16 h-1.5 rounded-full bg-[var(--color-muted)] overflow-hidden">
                                                            <div
                                                                className={`h-full ${d.percent >= 90 ? "bg-red-500" : d.percent >= 75 ? "bg-amber-500" : "bg-emerald-500"}`}
                                                                style={{ width: `${Math.min(100, d.percent)}%` }}
                                                            />
                                                        </div>
                                                        <span className="text-xs tabular-nums font-semibold">
                                                            {d.percent.toFixed(0)}%
                                                        </span>
                                                    </div>
                                                </TableCell>
                                            </TableRow>
                                        ))}
                                    </TableBody>
                                </Table>
                            )}
                        </CardContent>
                    )}
                </Card>
            </div>

            {/* Shutdown & Validity Modal */}
            {isSuperAdmin && (
                <Modal
                    open={shutdownOpen}
                    onClose={() => setShutdownOpen(false)}
                    title="Shutdown Server / Schedule Validity"
                    description={`Manage immediate shutdown or schedule automatic shutdown for ${server?.hostname || server?.name || "this server"}.`}
                    size="md"
                >
                    <div className="space-y-4">
                        {shutdownResult ? (
                            <div className="space-y-3">
                                <div className="rounded-lg bg-green-500/10 border border-green-500/30 px-4 py-3 text-sm text-green-700 dark:text-green-400">
                                    <p className="font-semibold">Shutdown command queued successfully.</p>
                                    {shutdownResult.impacted_users && shutdownResult.impacted_users.length > 0 && (
                                        <p className="mt-1 text-xs">Notified users: {shutdownResult.impacted_users.join(", ")}</p>
                                    )}
                                </div>
                                <Button onClick={() => setShutdownOpen(false)} className="w-full">Close</Button>
                            </div>
                        ) : (
                            <>
                                {/* Mode Selector */}
                                <div className="grid grid-cols-3 gap-2 p-1 rounded-lg bg-[var(--color-muted)] text-xs font-medium">
                                    <button
                                        type="button"
                                        onClick={() => setShutdownMode("immediate")}
                                        className={`py-1.5 px-2 rounded-md transition-colors text-center ${shutdownMode === "immediate" ? "bg-[var(--color-card)] text-[var(--color-foreground)] shadow-sm font-semibold" : "text-[var(--color-muted-foreground)] hover:text-[var(--color-foreground)]"}`}
                                    >
                                        Immediate
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setShutdownMode("validity")}
                                        className={`py-1.5 px-2 rounded-md transition-colors text-center ${shutdownMode === "validity" ? "bg-[var(--color-card)] text-[var(--color-foreground)] shadow-sm font-semibold" : "text-[var(--color-muted-foreground)] hover:text-[var(--color-foreground)]"}`}
                                    >
                                        Validity Days
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setShutdownMode("datetime")}
                                        className={`py-1.5 px-2 rounded-md transition-colors text-center ${shutdownMode === "datetime" ? "bg-[var(--color-card)] text-[var(--color-foreground)] shadow-sm font-semibold" : "text-[var(--color-muted-foreground)] hover:text-[var(--color-foreground)]"}`}
                                    >
                                        Date & Time
                                    </button>
                                </div>

                                {shutdownMode === "immediate" && (
                                    <>
                                        <Input
                                            label="Delay (seconds)"
                                            type="number"
                                            min="0"
                                            value={shutdownDelay}
                                            onChange={(e) => setShutdownDelay(e.target.value)}
                                            hint="0 = immediate. 30 = 30s grace period before shutdown."
                                        />
                                        <Input
                                            label="Shutdown Reason"
                                            placeholder="e.g. Scheduled emergency maintenance"
                                            value={shutdownReason}
                                            onChange={(e) => setShutdownReason(e.target.value)}
                                        />
                                    </>
                                )}

                                {shutdownMode === "validity" && (
                                    <>
                                        <Input
                                            label="Shutdown Validity (Days)"
                                            type="number"
                                            min="1"
                                            value={shutdownValidityDays}
                                            onChange={(e) => setShutdownValidityDays(e.target.value)}
                                            hint="Server will automatically shut down after these days complete."
                                        />
                                        <Input
                                            label="Reason / Notes"
                                            placeholder="e.g. Server rental validity completed"
                                            value={shutdownReason}
                                            onChange={(e) => setShutdownReason(e.target.value)}
                                        />
                                    </>
                                )}

                                {shutdownMode === "datetime" && (
                                    <>
                                        <Input
                                            label="Shutdown Date & Time"
                                            type="datetime-local"
                                            value={shutdownDateTime}
                                            onChange={(e) => setShutdownDateTime(e.target.value)}
                                            hint="Server will shut down automatically on this exact date and time."
                                        />
                                        <Input
                                            label="Reason / Notes"
                                            placeholder="e.g. Maintenance shutdown at specified window"
                                            value={shutdownReason}
                                            onChange={(e) => setShutdownReason(e.target.value)}
                                        />
                                    </>
                                )}

                                <div className="flex gap-3 pt-2">
                                    <Button
                                        variant="outline"
                                        className="flex-1"
                                        onClick={() => setShutdownOpen(false)}
                                        disabled={shutdownMutation.isPending || scheduleShutdownMutation.isPending}
                                    >
                                        Cancel
                                    </Button>
                                    {shutdownMode === "immediate" ? (
                                        <Button
                                            className="flex-1 bg-red-600 hover:bg-red-700 text-white"
                                            loading={shutdownMutation.isPending}
                                            icon={<PowerOff className="h-4 w-4" />}
                                            onClick={() => shutdownMutation.mutate()}
                                        >
                                            Confirm Shutdown
                                        </Button>
                                    ) : (
                                        <Button
                                            className="flex-1 bg-amber-600 hover:bg-amber-700 text-white"
                                            loading={scheduleShutdownMutation.isPending}
                                            disabled={shutdownMode === "datetime" && !shutdownDateTime}
                                            icon={<Calendar className="h-4 w-4" />}
                                            onClick={() => scheduleShutdownMutation.mutate()}
                                        >
                                            Schedule Shutdown
                                        </Button>
                                    )}
                                </div>
                            </>
                        )}
                    </div>
                </Modal>
            )}
        </div>
    );
}

/* ─── helpers ───────────────────────────────────────────────── */

function InfoRow({ label, value }: { label: string; value: React.ReactNode }) {
    return (
        <div className="flex items-start justify-between gap-4 py-2.5">
            <span className="text-xs font-semibold text-[var(--color-muted-foreground)] shrink-0">
                {label}
            </span>
            <span className="text-xs text-[var(--color-foreground)] text-right break-words">
                {value ?? "—"}
            </span>
        </div>
    );
}

function ChartCard({
    title, children, loading,
}: {
    title: string;
    children: React.ReactNode;
    loading?: boolean;
}) {
    return (
        <Card>
            <CardContent className="pt-4">
                <p className="mb-2 text-center text-sm font-semibold text-[var(--color-foreground)]">
                    {title}
                </p>
                {loading ? <Skeleton className="h-56 w-full" /> : children}
            </CardContent>
        </Card>
    );
}

function SingleSeriesTab({
    title, data, dataKey, color, unit,
}: {
    title: string;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    data: any[];
    dataKey: string;
    color: string;
    unit: string;
}) {
    return (
        <ChartCard title={title}>
            <ResponsiveContainer width="100%" height={320}>
                <AreaChart data={data} margin={{ top: 10, right: 20, left: 0, bottom: 0 }}>
                    <defs>
                        <linearGradient id={`single-${dataKey}`} x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor={color} stopOpacity={0.4} />
                            <stop offset="100%" stopColor={color} stopOpacity={0.02} />
                        </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" vertical={false} opacity={0.5} />
                    <XAxis dataKey="time" tick={{ fontSize: 11 }} tickLine={false} axisLine={false} />
                    <YAxis tick={{ fontSize: 11 }} tickLine={false} axisLine={false} width={60} />
                    <Tooltip contentStyle={CHART_TOOLTIP} formatter={(v) => `${v}${unit}`} />
                    <Area type="monotone" dataKey={dataKey} stroke={color} strokeWidth={2} fill={`url(#single-${dataKey})`} isAnimationActive={false} />
                </AreaChart>
            </ResponsiveContainer>
        </ChartCard>
    );
}

function DisksTab({ serverId }: { serverId: string }) {
    const { data: disks = [], isLoading } = useServerDisks(serverId);
    if (isLoading) return <Skeleton className="h-40 w-full" />;
    return (
        <Card>
            <CardContent className="pt-4">
                <Table>
                    <TableHeader>
                        <TableRow>
                            <TableHead>Mount</TableHead>
                            <TableHead>Filesystem</TableHead>
                            <TableHead className="text-right">Used</TableHead>
                            <TableHead className="text-right">Total</TableHead>
                            <TableHead className="text-right">% Used</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {disks.map((d) => (
                            <TableRow key={d.mount}>
                                <TableCell className="font-mono text-sm">{d.mount}</TableCell>
                                <TableCell className="text-xs text-[var(--color-muted-foreground)]">
                                    {d.filesystem || "—"}
                                </TableCell>
                                <TableCell className="text-right tabular-nums">{d.used_gb.toFixed(1)} GB</TableCell>
                                <TableCell className="text-right tabular-nums">{d.total_gb.toFixed(1)} GB</TableCell>
                                <TableCell className="text-right">
                                    <span className={`font-semibold ${d.percent >= 90 ? "text-red-500" : d.percent >= 75 ? "text-amber-500" : "text-emerald-500"}`}>
                                        {d.percent.toFixed(1)}%
                                    </span>
                                </TableCell>
                            </TableRow>
                        ))}
                    </TableBody>
                </Table>
            </CardContent>
        </Card>
    );
}

function ProcessesTab({ serverId }: { serverId: string }) {
    const { data: procs = [], isLoading } = useServerProcesses(serverId);
    if (isLoading) return <Skeleton className="h-40 w-full" />;
    return (
        <Card>
            <CardContent className="pt-4">
                <Table>
                    <TableHeader>
                        <TableRow>
                            <TableHead>PID</TableHead>
                            <TableHead>User</TableHead>
                            <TableHead>Command</TableHead>
                            <TableHead className="text-right">CPU %</TableHead>
                            <TableHead className="text-right">RAM %</TableHead>
                            <TableHead className="text-right">RAM (MB)</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {procs.map((p) => (
                            <TableRow key={p.pid}>
                                <TableCell className="tabular-nums">{p.pid}</TableCell>
                                <TableCell>{p.user}</TableCell>
                                <TableCell className="font-mono text-xs truncate max-w-md" title={p.command}>
                                    {p.command}
                                </TableCell>
                                <TableCell className="text-right tabular-nums">{p.cpu_percent.toFixed(1)}</TableCell>
                                <TableCell className="text-right tabular-nums">{p.ram_percent.toFixed(1)}</TableCell>
                                <TableCell className="text-right tabular-nums">{p.ram_mb.toFixed(0)}</TableCell>
                            </TableRow>
                        ))}
                    </TableBody>
                </Table>
            </CardContent>
        </Card>
    );
}

function IncidentsTab({ serverId }: { serverId: string }) {
    const { data: incidents = [], isLoading } = useServerIncidents(serverId);
    if (isLoading) return <Skeleton className="h-40 w-full" />;
    if (incidents.length === 0) {
        return (
            <Card>
                <CardContent className="py-12 text-center text-sm text-[var(--color-muted-foreground)]">
                    No incidents recorded for this server.
                </CardContent>
            </Card>
        );
    }
    return (
        <Card>
            <CardContent className="pt-4">
                <Table>
                    <TableHeader>
                        <TableRow>
                            <TableHead>Severity</TableHead>
                            <TableHead>Message</TableHead>
                            <TableHead>Started</TableHead>
                            <TableHead>Resolved</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {incidents.map((i) => (
                            <TableRow key={i.id}>
                                <TableCell>
                                    <span className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold ${i.severity === "CRITICAL" ? "bg-red-500/10 text-red-500" :
                                        i.severity === "WARNING" ? "bg-amber-500/10 text-amber-500" :
                                            "bg-blue-500/10 text-blue-500"
                                        }`}>
                                        {i.severity}
                                    </span>
                                </TableCell>
                                <TableCell className="text-sm">{i.message}</TableCell>
                                <TableCell className="text-xs text-[var(--color-muted-foreground)]">
                                    {formatRelative(i.started_at)}
                                </TableCell>
                                <TableCell className="text-xs text-[var(--color-muted-foreground)]">
                                    {i.resolved_at ? formatRelative(i.resolved_at) : (
                                        <span className="text-red-500 font-semibold">Active</span>
                                    )}
                                </TableCell>
                            </TableRow>
                        ))}
                    </TableBody>
                </Table>
            </CardContent>
        </Card>
    );
}

function PlaceholderTab({ label }: { label: string }) {
    return (
        <Card>
            <CardContent className="py-16 flex flex-col items-center gap-2 text-center">
                <Clock className="h-8 w-8 text-[var(--color-muted-foreground)]" />
                <p className="text-sm text-[var(--color-muted-foreground)]">{label}</p>
                <p className="text-xs text-[var(--color-muted-foreground)]/70">Coming soon</p>
            </CardContent>
        </Card>
    );
}
