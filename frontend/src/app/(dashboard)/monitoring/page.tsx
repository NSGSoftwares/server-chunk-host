"use client";

import { useState, useMemo, useEffect } from "react";
import {
    LineChart, Line,
    AreaChart, Area,
    BarChart, Bar,
    ComposedChart,
    PieChart, Pie, Cell,
    XAxis, YAxis,
    CartesianGrid, Tooltip, ResponsiveContainer, Legend,
    ReferenceArea,
} from "recharts";
import { ServerPickerField } from "@/components/servers/ServerPickerField";
import { MetricGauge } from "@/components/monitoring/MetricGauge";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Skeleton } from "@/components/ui/Spinner";
import { Privilege } from "@/lib/privileges";
import {
    formatUptime, formatMbps, formatBytes, formatDateTime,
} from "@/lib/utils";
import {
    Activity, RefreshCw, WifiOff, Calendar, TrendingUp, EyeOff,
    LineChart as LineIcon, AreaChart as AreaIcon,
    BarChart3, PieChart as PieIcon, Combine,
} from "lucide-react";
import {
    useCurrentMetrics,
    useMetricsHistory,
} from "@/lib/queries/useMonitoring";
import { useQueryClient } from "@tanstack/react-query";
import type { MetricPeriod } from "@/types/monitoring.types";
import { PageGuard } from "@/components/rbac/PageGuard";

type Period = MetricPeriod;
type ChartType = "line" | "area" | "bar" | "composed" | "donut";

const PERIODS: { label: string; short: string; value: Period }[] = [
    { label: "1 Hour", short: "1H", value: "1h" },
    { label: "24 Hours", short: "24H", value: "24h" },
    { label: "7 Days", short: "7D", value: "7d" },
    { label: "30 Days", short: "30D", value: "30d" },
];

const CHART_TYPES: { label: string; value: ChartType; icon: React.ReactNode }[] = [
    { label: "Line", value: "line", icon: <LineIcon className="h-3.5 w-3.5" /> },
    { label: "Area", value: "area", icon: <AreaIcon className="h-3.5 w-3.5" /> },
    { label: "Bar", value: "bar", icon: <BarChart3 className="h-3.5 w-3.5" /> },
    { label: "Composed", value: "composed", icon: <Combine className="h-3.5 w-3.5" /> },
    { label: "Donut", value: "donut", icon: <PieIcon className="h-3.5 w-3.5" /> },
];

const CHART_MARGIN = { top: 12, right: 16, left: 4, bottom: 4 };

const COLORS = {
    cpu: "var(--color-chart-cpu, #3b82f6)",
    ram: "var(--color-chart-ram, #22c55e)",
    disk: "var(--color-chart-disk, #f59e0b)",
    netIn: "var(--color-chart-net-in, #a855f7)",
    netOut: "var(--color-chart-net-out, #ec4899)",
    free: "var(--color-muted-foreground, #64748b)",
};

const CHART_TOOLTIP_STYLE: React.CSSProperties = {
    background: "var(--color-card)",
    border: "1px solid var(--color-border)",
    borderRadius: "10px",
    fontSize: "12px",
    padding: "10px 12px",
    boxShadow: "0 8px 24px rgba(0,0,0,0.35)",
};

const DATA_STALE_THRESHOLD_MS = 30_000;

/** How much a value must change between samples to count as "activity" (per series) */
const ACTIVITY_THRESHOLDS = {
    CPU: 3,      // %
    RAM: 2,      // %
    Disk: 1,     // %
    "Net ↓": 0.5, // Mbps
    "Net ↑": 0.5, // Mbps
};

type DataRow = {
    ts: number;
    CPU: number;
    RAM: number;
    Disk: number;
    "Net ↓": number;
    "Net ↑": number;
};

export default function MonitoringPage() {
    const [period, setPeriod] = useState<Period>("24h");
    const [chartType, setChartType] = useState<ChartType>("line");
    const [showOnlyActivity, setShowOnlyActivity] = useState(false);
    const [customRange, setCustomRange] = useState<{ from: string; to: string }>({
        from: "",
        to: "",
    });
    const [useCustomRange, setUseCustomRange] = useState(false);

    const [selectedServerId, setSelectedServerId] = useState<string>("");

    const qc = useQueryClient();

    const {
        data: metrics,
        isLoading: currentLoading,
        isFetching: currentFetching,
        isError: currentError,
    } = useCurrentMetrics(true, selectedServerId || undefined);

    const {
        data: history,
        isLoading: historyLoading,
    } = useMetricsHistory(period, selectedServerId || undefined);

    // Initialize custom range once history loads
    useEffect(() => {
        if (history && history.length > 0 && !customRange.from && !customRange.to) {
            const first = new Date(history[0].timestamp);
            const last = new Date(history[history.length - 1].timestamp);
            setCustomRange({
                from: toDateTimeLocal(first),
                to: toDateTimeLocal(last),
            });
        }
    }, [history, customRange.from, customRange.to]);

    /** Raw dataset from server */
    const rawData: DataRow[] = useMemo(() => {
        if (!history || history.length === 0) return [];
        return history
            .map((h) => {
                const ts = new Date(h.timestamp).getTime();
                if (Number.isNaN(ts)) return null;
                return {
                    ts,
                    CPU: Math.round(h.cpu_percent),
                    RAM: Math.round(h.ram_percent),
                    Disk: Math.round(h.disk_percent),
                    "Net ↓": Number(h.net_in_mbps.toFixed(2)),
                    "Net ↑": Number(h.net_out_mbps.toFixed(2)),
                };
            })
            .filter(Boolean) as DataRow[];
    }, [history]);

    /** Data limited to selected custom range */
    const rangedData = useMemo(() => {
        if (!useCustomRange || rawData.length === 0) return rawData;
        const from = customRange.from ? new Date(customRange.from).getTime() : -Infinity;
        const to = customRange.to ? new Date(customRange.to).getTime() : Infinity;
        return rawData.filter((r) => r.ts >= from && r.ts <= to);
    }, [rawData, customRange, useCustomRange]);

    /** Actual date span of the visible data */
    const dataSpan = useMemo(() => {
        if (rangedData.length === 0) return null;
        return {
            from: new Date(rangedData[0].ts),
            to: new Date(rangedData[rangedData.length - 1].ts),
            samples: rangedData.length,
        };
    }, [rangedData]);

    /**
     * Detect "active" segments per series: where consecutive samples change
     * more than the threshold. Segments without activity are hidden if the
     * "only activity" toggle is on.
     */
    const activeSegments = useMemo(() => {
        return detectActiveSegments(rangedData);
    }, [rangedData]);

    /** Per-series datasets, optionally filtered to activity-only rows */
    const buildSeriesData = (seriesKeys: (keyof typeof ACTIVITY_THRESHOLDS)[]) => {
        if (!showOnlyActivity) return rangedData;
        const activeSet = new Set<number>();
        seriesKeys.forEach((k) => {
            activeSegments[k].forEach((seg) => {
                for (let i = seg.startIdx; i <= seg.endIdx; i++) {
                    activeSet.add(rangedData[i].ts);
                }
            });
        });
        return rangedData.filter((r) => activeSet.has(r.ts));
    };

    const cpuRamData = useMemo(
        () => buildSeriesData(["CPU", "RAM"]),
        [rangedData, showOnlyActivity, activeSegments]
    );
    const netData = useMemo(
        () => buildSeriesData(["Net ↓", "Net ↑"]),
        [rangedData, showOnlyActivity, activeSegments]
    );
    const diskData = useMemo(
        () => buildSeriesData(["Disk"]),
        [rangedData, showOnlyActivity, activeSegments]
    );

    /** Averages for donut / summary views (uses ranged, not activity-filtered) */
    const averages = useMemo(() => {
        if (rangedData.length === 0) {
            return { cpu: 0, ram: 0, disk: 0, netIn: 0, netOut: 0 };
        }
        const n = rangedData.length;
        const sum = rangedData.reduce(
            (acc, row) => ({
                cpu: acc.cpu + row.CPU,
                ram: acc.ram + row.RAM,
                disk: acc.disk + row.Disk,
                netIn: acc.netIn + row["Net ↓"],
                netOut: acc.netOut + row["Net ↑"],
            }),
            { cpu: 0, ram: 0, disk: 0, netIn: 0, netOut: 0 }
        );
        return {
            cpu: Math.round(sum.cpu / n),
            ram: Math.round(sum.ram / n),
            disk: Math.round(sum.disk / n),
            netIn: Number((sum.netIn / n).toFixed(2)),
            netOut: Number((sum.netOut / n).toFixed(2)),
        };
    }, [rangedData]);

    /** Peaks per series */
    const peaks = useMemo(() => {
        if (rangedData.length === 0) {
            return { cpu: 0, ram: 0, disk: 0, netIn: 0, netOut: 0 };
        }
        return rangedData.reduce(
            (acc, row) => ({
                cpu: Math.max(acc.cpu, row.CPU),
                ram: Math.max(acc.ram, row.RAM),
                disk: Math.max(acc.disk, row.Disk),
                netIn: Math.max(acc.netIn, row["Net ↓"]),
                netOut: Math.max(acc.netOut, row["Net ↑"]),
            }),
            { cpu: 0, ram: 0, disk: 0, netIn: 0, netOut: 0 }
        );
    }, [rangedData]);

    const donutResourceData = useMemo(
        () => [
            { name: "CPU", value: averages.cpu, fill: COLORS.cpu },
            { name: "RAM", value: averages.ram, fill: COLORS.ram },
            { name: "Disk", value: averages.disk, fill: COLORS.disk },
        ],
        [averages]
    );

    const donutCpuParts = useMemo(
        () => [
            { name: "Used", value: averages.cpu, fill: COLORS.cpu },
            { name: "Free", value: Math.max(0, 100 - averages.cpu), fill: COLORS.free },
        ],
        [averages.cpu]
    );
    const donutRamParts = useMemo(
        () => [
            { name: "Used", value: averages.ram, fill: COLORS.ram },
            { name: "Free", value: Math.max(0, 100 - averages.ram), fill: COLORS.free },
        ],
        [averages.ram]
    );
    const donutDiskParts = useMemo(
        () => [
            { name: "Used", value: averages.disk, fill: COLORS.disk },
            { name: "Free", value: Math.max(0, 100 - averages.disk), fill: COLORS.free },
        ],
        [averages.disk]
    );
    const donutNetData = useMemo(
        () => [
            { name: "Net ↓", value: averages.netIn || 0.001, fill: COLORS.netIn },
            { name: "Net ↑", value: averages.netOut || 0.001, fill: COLORS.netOut },
        ],
        [averages]
    );

    const xTicks = useMemo(() => {
        if (rangedData.length === 0) return [];
        if (rangedData.length === 1) return [rangedData[0].ts];

        const min = rangedData[0].ts;
        const max = rangedData[rangedData.length - 1].ts;
        if (max <= min) return [min];

        const count =
            period === "1h" ? 6 :
                period === "24h" ? 7 :
                    period === "7d" ? 7 : 6;

        const step = (max - min) / (count - 1);
        return Array.from({ length: count }, (_, i) => Math.round(min + step * i));
    }, [rangedData, period]);

    const handleRefresh = () => {
        qc.invalidateQueries({ queryKey: ["metrics"] });
    };

    const handleResetRange = () => {
        setUseCustomRange(false);
        if (rawData.length > 0) {
            setCustomRange({
                from: toDateTimeLocal(new Date(rawData[0].ts)),
                to: toDateTimeLocal(new Date(rawData[rawData.length - 1].ts)),
            });
        }
    };

    const isLive =
        !!metrics &&
        !currentLoading &&
        !currentError &&
        Date.now() - new Date(metrics.timestamp).getTime() < DATA_STALE_THRESHOLD_MS;

    return (
        <PageGuard privilege={Privilege.VIEW_SERVER_METRICS} roles={["SUPER_ADMIN", "EMPLOYEE"]}>
            <div className="space-y-6">
                {/* Header */}
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0">
                        <h2 className="text-xl font-bold text-[var(--color-foreground)] flex items-center gap-2">
                            <Activity className="h-5 w-5 text-[var(--color-primary)] shrink-0" />
                            Server Monitoring
                        </h2>
                        <p className="mt-0.5 text-sm text-[var(--color-muted-foreground)]">
                            Real-time metrics from the Windows agent
                            {metrics && (
                                <span className="whitespace-nowrap">
                                    {" · "}Last updated {formatDateTime(metrics.timestamp)}
                                </span>
                            )}
                        </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                        <div
                            className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold"
                            style={{
                                backgroundColor: isLive
                                    ? "var(--color-success-subtle)"
                                    : "var(--color-danger-subtle)",
                                borderColor: isLive
                                    ? "var(--color-success-border)"
                                    : "var(--color-danger-border)",
                                color: isLive
                                    ? "var(--color-success)"
                                    : "var(--color-danger)",
                            }}
                        >
                            {isLive ? (
                                <>
                                    <span className="pulse-dot scale-75" />
                                    Live
                                </>
                            ) : (
                                <>
                                    <WifiOff className="h-3 w-3" />
                                    Offline
                                </>
                            )}
                        </div>
                        <Button
                            variant="outline"
                            size="sm"
                            icon={
                                <RefreshCw
                                    className={`h-4 w-4 ${currentFetching ? "animate-spin" : ""}`}
                                />
                            }
                            onClick={handleRefresh}
                        >
                            Refresh
                        </Button>
                    </div>
                </div>

                {/* Server selector */}
                <Card>
                    <CardContent className="py-3">
                        <ServerPickerField
                            value={selectedServerId}
                            onChange={setSelectedServerId}
                            label="Viewing metrics for"
                            onlyOnline={false}
                            hint="Select which server's metrics to display"
                        />
                    </CardContent>
                </Card>

                {/* Gauges */}
                <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
                    {currentLoading || !metrics ? (
                        Array.from({ length: 4 }).map((_, i) => (
                            <Card key={i} className="min-h-[200px]">
                                <CardContent className="flex h-full items-center justify-center py-6">
                                    <div style={{ height: 112 }} className="w-full flex items-center justify-center">
                                        <Skeleton className="h-28 w-28 rounded-full" />
                                    </div>
                                </CardContent>
                            </Card>
                        ))
                    ) : (
                        <>
                            <Card className="min-h-[200px]">
                                <CardContent className="flex h-full flex-col items-center justify-center py-5">
                                    <MetricGauge
                                        label="CPU"
                                        value={metrics.cpu_percent}
                                        detail={`${metrics.active_connections} procs`}
                                    />
                                </CardContent>
                            </Card>
                            <Card className="min-h-[200px]">
                                <CardContent className="flex h-full flex-col items-center justify-center py-5">
                                    <MetricGauge
                                        label="RAM"
                                        value={metrics.ram_percent}
                                        detail={`${metrics.ram_used_gb.toFixed(1)} / ${metrics.ram_total_gb} GB`}
                                    />
                                </CardContent>
                            </Card>
                            <Card className="min-h-[200px]">
                                <CardContent className="flex h-full flex-col items-center justify-center py-5">
                                    <MetricGauge
                                        label="Disk"
                                        value={metrics.disk_percent}
                                        detail={`${formatBytes(metrics.disk_used_gb)} used`}
                                    />
                                </CardContent>
                            </Card>
                            <Card className="min-h-[200px]">
                                <CardContent className="flex h-full flex-col justify-center gap-5 py-5">
                                    <div className="text-center">
                                        <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--color-muted-foreground)]">
                                            Uptime
                                        </p>
                                        <p className="mt-1.5 text-2xl font-bold tabular-nums text-[var(--color-foreground)]">
                                            {formatUptime(metrics.uptime_seconds)}
                                        </p>
                                        <p className="mt-0.5 text-xs text-[var(--color-muted-foreground)]">
                                            Server running
                                        </p>
                                    </div>
                                    <div
                                        className="grid grid-cols-2 gap-3 border-t pt-4"
                                        style={{ borderColor: "var(--color-border)" }}
                                    >
                                        <div className="text-center">
                                            <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--color-muted-foreground)]">
                                                In
                                            </p>
                                            <p className="mt-1 text-sm font-bold tabular-nums text-emerald-500">
                                                {formatMbps(metrics.net_in_mbps)}
                                            </p>
                                        </div>
                                        <div className="text-center">
                                            <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--color-muted-foreground)]">
                                                Out
                                            </p>
                                            <p className="mt-1 text-sm font-bold tabular-nums text-blue-500">
                                                {formatMbps(metrics.net_out_mbps)}
                                            </p>
                                        </div>
                                    </div>
                                </CardContent>
                            </Card>
                        </>
                    )}
                </div>

                {/* Performance History */}
                <Card>
                    <CardHeader className="border-b border-[var(--color-border)] pb-4">
                        <div className="flex flex-col gap-4">
                            {/* Title row */}
                            <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
                                <div>
                                    <CardTitle className="flex items-center gap-2">
                                        <TrendingUp className="h-4 w-4 text-[var(--color-primary)]" />
                                        Performance History
                                    </CardTitle>
                                    <p className="mt-0.5 text-xs text-[var(--color-muted-foreground)]">
                                        CPU, memory & network trends
                                        {dataSpan && (
                                            <>
                                                {" · "}
                                                <span className="tabular-nums">
                                                    {formatSpan(dataSpan.from, dataSpan.to)}
                                                </span>
                                                {" · "}
                                                <span>{dataSpan.samples} samples</span>
                                            </>
                                        )}
                                    </p>
                                </div>

                                {/* Period pills */}
                                <div
                                    className="inline-flex self-start rounded-lg p-1 lg:self-auto"
                                    style={{ backgroundColor: "var(--color-muted)" }}
                                    role="tablist"
                                >
                                    {PERIODS.map((p) => {
                                        const active = period === p.value && !useCustomRange;
                                        return (
                                            <button
                                                key={p.value}
                                                type="button"
                                                role="tab"
                                                aria-selected={active}
                                                onClick={() => {
                                                    setPeriod(p.value);
                                                    setUseCustomRange(false);
                                                }}
                                                className={[
                                                    "rounded-md px-2.5 py-1.5 text-xs font-medium transition-all sm:px-3",
                                                    active
                                                        ? "bg-[var(--color-accent)] text-[var(--color-primary)] shadow-sm ring-1 ring-[var(--color-info-border)]"
                                                        : "text-[var(--color-muted-foreground)] hover:bg-[var(--color-card)] hover:text-[var(--color-primary)]",
                                                ].join(" ")}
                                            >
                                                <span className="sm:hidden">{p.short}</span>
                                                <span className="hidden sm:inline">{p.label}</span>
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>

                            {/* Controls row */}
                            <div className="flex flex-col gap-3 rounded-lg border border-[var(--color-border)] bg-[var(--color-muted)]/30 p-3 xl:flex-row xl:items-center xl:justify-between">
                                {/* Date range */}
                                <div className="flex flex-wrap items-center gap-2">
                                    <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[var(--color-muted-foreground)]">
                                        <Calendar className="h-3.5 w-3.5" />
                                        Range
                                    </div>
                                    <input
                                        type="datetime-local"
                                        value={customRange.from}
                                        onChange={(e) => {
                                            setCustomRange((p) => ({ ...p, from: e.target.value }));
                                            setUseCustomRange(true);
                                        }}
                                        className="rounded-md border border-[var(--color-border)] bg-[var(--color-card)] px-2 py-1 text-xs text-[var(--color-foreground)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]/30"
                                    />
                                    <span className="text-xs text-[var(--color-muted-foreground)]">→</span>
                                    <input
                                        type="datetime-local"
                                        value={customRange.to}
                                        onChange={(e) => {
                                            setCustomRange((p) => ({ ...p, to: e.target.value }));
                                            setUseCustomRange(true);
                                        }}
                                        className="rounded-md border border-[var(--color-border)] bg-[var(--color-card)] px-2 py-1 text-xs text-[var(--color-foreground)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]/30"
                                    />
                                    {useCustomRange && (
                                        <Button size="xs" variant="ghost" onClick={handleResetRange}>
                                            Reset
                                        </Button>
                                    )}
                                </div>

                                {/* Right controls */}
                                <div className="flex flex-wrap items-center gap-3">
                                    {/* Activity-only toggle */}
                                    <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-[var(--color-foreground)]">
                                        <input
                                            type="checkbox"
                                            checked={showOnlyActivity}
                                            onChange={(e) => setShowOnlyActivity(e.target.checked)}
                                            className="rounded border-gray-300"
                                        />
                                        <EyeOff className="h-3.5 w-3.5 text-[var(--color-muted-foreground)]" />
                                        Show only when active
                                    </label>

                                    {/* Chart type */}
                                    <div className="flex items-center gap-2">
                                        <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--color-muted-foreground)]">
                                            Chart
                                        </span>
                                        <div
                                            className="inline-flex rounded-lg p-1"
                                            style={{ backgroundColor: "var(--color-card)" }}
                                        >
                                            {CHART_TYPES.map((t) => {
                                                const active = chartType === t.value;
                                                return (
                                                    <button
                                                        key={t.value}
                                                        type="button"
                                                        title={t.label}
                                                        aria-label={t.label}
                                                        onClick={() => setChartType(t.value)}
                                                        className={[
                                                            "inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium transition-all",
                                                            active
                                                                ? "bg-[var(--color-primary)]/10 text-[var(--color-primary)]"
                                                                : "text-[var(--color-muted-foreground)] hover:text-[var(--color-foreground)]",
                                                        ].join(" ")}
                                                    >
                                                        {t.icon}
                                                        <span className="hidden lg:inline">{t.label}</span>
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    </div>
                                </div>
                            </div>

                            {/* Peaks strip */}
                            {rangedData.length > 0 && (
                                <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                                    <StatPill label="CPU peak" value={`${peaks.cpu}%`} color={COLORS.cpu} />
                                    <StatPill label="RAM peak" value={`${peaks.ram}%`} color={COLORS.ram} />
                                    <StatPill label="Disk peak" value={`${peaks.disk}%`} color={COLORS.disk} />
                                    <StatPill label="Net ↓ peak" value={`${peaks.netIn} Mbps`} color={COLORS.netIn} />
                                    <StatPill label="Net ↑ peak" value={`${peaks.netOut} Mbps`} color={COLORS.netOut} />
                                </div>
                            )}
                        </div>
                    </CardHeader>

                    <CardContent className="space-y-8 pt-5">
                        {chartType === "donut" ? (
                            <div className="space-y-6">
                                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                                    <DonutCard
                                        title="CPU"
                                        centerLabel={`${averages.cpu}%`}
                                        subtitle="avg used"
                                        loading={historyLoading}
                                        empty={rangedData.length === 0}
                                        data={donutCpuParts}
                                    />
                                    <DonutCard
                                        title="RAM"
                                        centerLabel={`${averages.ram}%`}
                                        subtitle="avg used"
                                        loading={historyLoading}
                                        empty={rangedData.length === 0}
                                        data={donutRamParts}
                                    />
                                    <DonutCard
                                        title="Disk"
                                        centerLabel={`${averages.disk}%`}
                                        subtitle="avg used"
                                        loading={historyLoading}
                                        empty={rangedData.length === 0}
                                        data={donutDiskParts}
                                    />
                                    <DonutCard
                                        title="Network share"
                                        centerLabel="I/O"
                                        subtitle={`${averages.netIn}↓ / ${averages.netOut}↑ Mbps`}
                                        loading={historyLoading}
                                        empty={rangedData.length === 0}
                                        data={donutNetData}
                                        showPercent={false}
                                    />
                                </div>

                                <ChartBlock
                                    title="Resource mix (avg %)"
                                    unit="%"
                                    loading={historyLoading}
                                    empty={rangedData.length === 0}
                                    emptyLabel="No metrics for this range"
                                    height={260}
                                >
                                    <ResponsiveContainer width="100%" height={260}>
                                        <PieChart>
                                            <Pie
                                                data={donutResourceData}
                                                dataKey="value"
                                                nameKey="name"
                                                cx="50%"
                                                cy="50%"
                                                innerRadius={68}
                                                outerRadius={100}
                                                paddingAngle={3}
                                                stroke="var(--color-card)"
                                                strokeWidth={2}
                                            >
                                                {donutResourceData.map((entry) => (
                                                    <Cell key={entry.name} fill={entry.fill} />
                                                ))}
                                            </Pie>
                                            <Tooltip
                                                contentStyle={CHART_TOOLTIP_STYLE}
                                                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                                                formatter={(value: any, name: any) => [`${value}%`, String(name)]}
                                            />
                                            <Legend
                                                {...({ verticalAlign: "bottom" } as any)}
                                                height={28}
                                                iconType="circle"
                                                iconSize={8}
                                                wrapperStyle={{ fontSize: "12px", paddingTop: 8 }}
                                            />
                                        </PieChart>
                                    </ResponsiveContainer>
                                </ChartBlock>
                            </div>
                        ) : (
                            <>
                                <ChartBlock
                                    title="CPU & RAM"
                                    unit="%"
                                    loading={historyLoading}
                                    empty={cpuRamData.length === 0}
                                    emptyLabel={
                                        showOnlyActivity
                                            ? "No activity detected in this range"
                                            : "No metrics recorded for this range"
                                    }
                                    height={260}
                                    activityBadge={
                                        showOnlyActivity
                                            ? `${cpuRamData.length} active samples`
                                            : undefined
                                    }
                                >
                                    <TimeSeriesChart
                                        type={chartType}
                                        data={cpuRamData}
                                        fullData={rangedData}
                                        xTicks={xTicks}
                                        period={period}
                                        yDomain={[0, 100]}
                                        yFormatter={(v) => `${v}%`}
                                        valueFormatter={(v) => `${v}%`}
                                        series={[
                                            { key: "CPU", color: COLORS.cpu, kind: "line" },
                                            { key: "RAM", color: COLORS.ram, kind: "line" },
                                        ]}
                                        activitySegments={
                                            showOnlyActivity
                                                ? []
                                                : mergeSegments([
                                                    ...activeSegments.CPU,
                                                    ...activeSegments.RAM,
                                                ])
                                        }
                                        height={260}
                                    />
                                </ChartBlock>

                                <ChartBlock
                                    title="Network Throughput"
                                    unit="Mbps"
                                    loading={historyLoading}
                                    empty={netData.length === 0}
                                    emptyLabel={
                                        showOnlyActivity
                                            ? "No network activity in this range"
                                            : "No network data for this range"
                                    }
                                    height={210}
                                    activityBadge={
                                        showOnlyActivity
                                            ? `${netData.length} active samples`
                                            : undefined
                                    }
                                >
                                    <TimeSeriesChart
                                        type={chartType}
                                        data={netData}
                                        fullData={rangedData}
                                        xTicks={xTicks}
                                        period={period}
                                        yFormatter={(v) => `${v}`}
                                        valueFormatter={(v) => `${v} Mbps`}
                                        series={[
                                            { key: "Net ↓", color: COLORS.netIn, kind: "line" },
                                            { key: "Net ↑", color: COLORS.netOut, kind: "bar" },
                                        ]}
                                        activitySegments={
                                            showOnlyActivity
                                                ? []
                                                : mergeSegments([
                                                    ...activeSegments["Net ↓"],
                                                    ...activeSegments["Net ↑"],
                                                ])
                                        }
                                        height={210}
                                    />
                                </ChartBlock>

                                {(chartType === "bar" || chartType === "composed") && (
                                    <ChartBlock
                                        title="Disk Usage"
                                        unit="%"
                                        loading={historyLoading}
                                        empty={diskData.length === 0}
                                        emptyLabel="No disk data for this range"
                                        height={200}
                                    >
                                        <TimeSeriesChart
                                            type={chartType === "composed" ? "area" : "bar"}
                                            data={diskData}
                                            fullData={rangedData}
                                            xTicks={xTicks}
                                            period={period}
                                            yDomain={[0, 100]}
                                            yFormatter={(v) => `${v}%`}
                                            valueFormatter={(v) => `${v}%`}
                                            series={[{ key: "Disk", color: COLORS.disk, kind: "bar" }]}
                                            activitySegments={
                                                showOnlyActivity ? [] : activeSegments.Disk
                                            }
                                            height={200}
                                        />
                                    </ChartBlock>
                                )}
                            </>
                        )}
                    </CardContent>
                </Card>
            </div>
        </PageGuard>
    );
}

/* ─── Time-series renderer ────────────────────────────────────────── */

type SeriesDef = { key: string; color: string; kind: "line" | "bar" | "area" };

function TimeSeriesChart({
    type,
    data,
    fullData,
    xTicks,
    period,
    yDomain,
    yFormatter,
    valueFormatter,
    series,
    activitySegments,
    height,
}: {
    type: Exclude<ChartType, "donut">;
    data: DataRow[];
    fullData: DataRow[];
    xTicks: number[];
    period: Period;
    yDomain?: [number, number];
    yFormatter: (v: number) => string;
    valueFormatter: (v: number) => string;
    series: SeriesDef[];
    activitySegments: Array<{ startIdx: number; endIdx: number }>;
    height: number;
}) {
    const referenceAreas = activitySegments.map((seg, i) => (
        <ReferenceArea
            key={`act-${i}`}
            x1={fullData[seg.startIdx]?.ts}
            x2={fullData[seg.endIdx]?.ts}
            fill="var(--color-primary)"
            fillOpacity={0.06}
            stroke="var(--color-primary)"
            strokeOpacity={0.15}
            strokeDasharray="3 3"
            ifOverflow="hidden"
        />
    ));

    const commonAxis = (
        <>
            <CartesianGrid
                strokeDasharray="3 3"
                stroke="var(--color-border)"
                vertical={false}
                opacity={0.7}
            />
            <XAxis
                dataKey="ts"
                type="number"
                domain={["dataMin", "dataMax"]}
                ticks={xTicks}
                tickFormatter={(ts) => formatAxisTime(ts, period)}
                tick={{ fontSize: 11, fill: "var(--color-muted-foreground)" }}
                tickLine={false}
                axisLine={false}
                minTickGap={28}
                dy={6}
                height={36}
            />
            <YAxis
                domain={yDomain}
                width={44}
                tick={{ fontSize: 11, fill: "var(--color-muted-foreground)" }}
                tickLine={false}
                axisLine={false}
                tickFormatter={yFormatter}
            />
            <Tooltip
                contentStyle={CHART_TOOLTIP_STYLE}
                labelStyle={{
                    color: "var(--color-foreground)",
                    fontWeight: 600,
                    marginBottom: 6,
                }}
                itemStyle={{ padding: "2px 0" }}
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                labelFormatter={(ts: any) => formatTooltipTime(Number(ts), period)}
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                formatter={(value: any, name: any) => [valueFormatter(Number(value)), String(name)]}
            />
            <Legend
                {...({ verticalAlign: "bottom" } as any)}
                height={28}
                iconType="circle"
                iconSize={8}
                wrapperStyle={{ fontSize: "12px", paddingTop: 8 }}
            />
            {referenceAreas}
        </>
    );

    if (type === "area") {
        return (
            <ResponsiveContainer width="100%" height={height}>
                <AreaChart data={data} margin={CHART_MARGIN}>
                    <defs>
                        {series.map((s) => (
                            <linearGradient key={s.key} id={`grad-${s.key}`} x1="0" y1="0" x2="0" y2="1">
                                <stop offset="0%" stopColor={s.color} stopOpacity={0.35} />
                                <stop offset="100%" stopColor={s.color} stopOpacity={0.02} />
                            </linearGradient>
                        ))}
                    </defs>
                    {commonAxis}
                    {series.map((s) => (
                        <Area
                            key={s.key}
                            type="monotone"
                            dataKey={s.key}
                            stroke={s.color}
                            fill={`url(#grad-${s.key})`}
                            strokeWidth={2}
                            dot={false}
                            activeDot={{ r: 4, strokeWidth: 0 }}
                            isAnimationActive={false}
                            connectNulls
                        />
                    ))}
                </AreaChart>
            </ResponsiveContainer>
        );
    }

    if (type === "bar") {
        return (
            <ResponsiveContainer width="100%" height={height}>
                <BarChart data={data} margin={CHART_MARGIN} barGap={2} barCategoryGap="20%">
                    {commonAxis}
                    {series.map((s) => (
                        <Bar
                            key={s.key}
                            dataKey={s.key}
                            fill={s.color}
                            radius={[3, 3, 0, 0]}
                            maxBarSize={18}
                            isAnimationActive={false}
                        />
                    ))}
                </BarChart>
            </ResponsiveContainer>
        );
    }

    if (type === "composed") {
        return (
            <ResponsiveContainer width="100%" height={height}>
                <ComposedChart data={data} margin={CHART_MARGIN}>
                    <defs>
                        {series.map((s) => (
                            <linearGradient key={s.key} id={`grad-${s.key}`} x1="0" y1="0" x2="0" y2="1">
                                <stop offset="0%" stopColor={s.color} stopOpacity={0.3} />
                                <stop offset="100%" stopColor={s.color} stopOpacity={0.02} />
                            </linearGradient>
                        ))}
                    </defs>
                    {commonAxis}
                    {series.map((s, idx) => {
                        if (idx === 1) {
                            return (
                                <Bar
                                    key={s.key}
                                    dataKey={s.key}
                                    fill={s.color}
                                    radius={[3, 3, 0, 0]}
                                    maxBarSize={16}
                                    opacity={0.85}
                                    isAnimationActive={false}
                                />
                            );
                        }
                        return (
                            <Area
                                key={s.key}
                                type="monotone"
                                dataKey={s.key}
                                stroke={s.color}
                                fill={`url(#grad-${s.key})`}
                                strokeWidth={2}
                                dot={false}
                                isAnimationActive={false}
                                connectNulls
                            />
                        );
                    })}
                </ComposedChart>
            </ResponsiveContainer>
        );
    }

    return (
        <ResponsiveContainer width="100%" height={height}>
            <LineChart data={data} margin={CHART_MARGIN}>
                {commonAxis}
                {series.map((s) => (
                    <Line
                        key={s.key}
                        type="monotone"
                        dataKey={s.key}
                        stroke={s.color}
                        strokeWidth={2}
                        dot={false}
                        activeDot={{ r: 4, strokeWidth: 0 }}
                        isAnimationActive={false}
                        connectNulls
                    />
                ))}
            </LineChart>
        </ResponsiveContainer>
    );
}

/* ─── Presentational helpers ──────────────────────────────────────── */

function StatPill({ label, value, color }: { label: string; value: string; color: string }) {
    return (
        <div className="flex items-center gap-2 rounded-lg border border-[var(--color-border)] bg-[var(--color-card)] px-3 py-2">
            <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: color }} />
            <div className="min-w-0">
                <p className="truncate text-[10px] font-semibold uppercase tracking-wider text-[var(--color-muted-foreground)]">
                    {label}
                </p>
                <p className="truncate text-xs font-bold tabular-nums text-[var(--color-foreground)]">
                    {value}
                </p>
            </div>
        </div>
    );
}

function DonutCard({
    title, centerLabel, subtitle, data, loading, empty, showPercent = true,
}: {
    title: string;
    centerLabel: string;
    subtitle: string;
    data: Array<{ name: string; value: number; fill: string }>;
    loading: boolean;
    empty: boolean;
    showPercent?: boolean;
}) {
    return (
        <Card className="overflow-hidden">
            <CardContent className="pt-4 pb-3">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--color-muted-foreground)]">
                    {title}
                </p>
                {loading ? (
                    <div className="flex justify-center py-6">
                        <Skeleton className="h-28 w-28 rounded-full" />
                    </div>
                ) : empty ? (
                    <div className="flex h-[140px] items-center justify-center">
                        <p className="text-xs text-[var(--color-muted-foreground)]">No data</p>
                    </div>
                ) : (
                    <div className="relative mx-auto mt-1 h-[140px] w-full max-w-[160px]">
                        <ResponsiveContainer width="100%" height="100%">
                            <PieChart>
                                <Pie
                                    data={data}
                                    dataKey="value"
                                    nameKey="name"
                                    cx="50%"
                                    cy="50%"
                                    innerRadius={42}
                                    outerRadius={58}
                                    paddingAngle={2}
                                    stroke="var(--color-card)"
                                    strokeWidth={2}
                                    isAnimationActive={false}
                                >
                                    {data.map((entry) => (
                                        <Cell key={entry.name} fill={entry.fill} />
                                    ))}
                                </Pie>
                                <Tooltip
                                    contentStyle={CHART_TOOLTIP_STYLE}
                                    // eslint-disable-next-line @typescript-eslint/no-explicit-any
                                    formatter={(value: any, name: any) => [
                                        showPercent ? `${value}%` : `${value}`,
                                        String(name),
                                    ]}
                                />
                            </PieChart>
                        </ResponsiveContainer>
                        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                            <span className="text-lg font-bold tabular-nums text-[var(--color-foreground)]">
                                {centerLabel}
                            </span>
                            <span className="text-[10px] text-[var(--color-muted-foreground)]">
                                {subtitle}
                            </span>
                        </div>
                    </div>
                )}
            </CardContent>
        </Card>
    );
}

function ChartBlock({
    title, unit, loading, empty, emptyLabel, height, children, activityBadge,
}: {
    title: string;
    unit: string;
    loading: boolean;
    empty: boolean;
    emptyLabel: string;
    height: number;
    children: React.ReactNode;
    activityBadge?: string;
}) {
    return (
        <div>
            <div className="mb-3 flex items-baseline justify-between gap-2">
                <div className="flex items-center gap-2">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--color-muted-foreground)]">
                        {title}
                    </p>
                    {activityBadge && (
                        <span className="rounded-full bg-[var(--color-primary)]/10 px-2 py-0.5 text-[10px] font-semibold text-[var(--color-primary)]">
                            {activityBadge}
                        </span>
                    )}
                </div>
                <span className="text-[10px] font-medium text-[var(--color-muted-foreground)]/70">
                    {unit}
                </span>
            </div>

            {loading ? (
                <div style={{ height }} className="w-full">
                    <Skeleton className="h-full w-full rounded-lg" />
                </div>
            ) : empty ? (
                <div
                    className="flex items-center justify-center rounded-lg border border-dashed border-[var(--color-border)] bg-[var(--color-muted)]/20"
                    style={{ height }}
                >
                    <p className="text-sm text-[var(--color-muted-foreground)]">{emptyLabel}</p>
                </div>
            ) : (
                <div className="w-full" style={{ height }}>
                    {children}
                </div>
            )}
        </div>
    );
}

/* ─── Activity detection ──────────────────────────────────────────── */

type Segment = { startIdx: number; endIdx: number };

function detectActiveSegments(data: DataRow[]) {
    const keys = Object.keys(ACTIVITY_THRESHOLDS) as (keyof typeof ACTIVITY_THRESHOLDS)[];
    const out = {} as Record<keyof typeof ACTIVITY_THRESHOLDS, Segment[]>;

    keys.forEach((k) => {
        const segs: Segment[] = [];
        if (data.length < 2) {
            out[k] = segs;
            return;
        }
        const threshold = ACTIVITY_THRESHOLDS[k];
        let inSeg = false;
        let start = 0;

        for (let i = 1; i < data.length; i++) {
            const delta = Math.abs(data[i][k] - data[i - 1][k]);
            const active = delta >= threshold;

            if (active && !inSeg) {
                inSeg = true;
                start = Math.max(0, i - 1);
            } else if (!active && inSeg) {
                // extend one sample for context
                segs.push({ startIdx: start, endIdx: Math.min(data.length - 1, i) });
                inSeg = false;
            }
        }
        if (inSeg) {
            segs.push({ startIdx: start, endIdx: data.length - 1 });
        }
        out[k] = segs;
    });

    return out;
}

function mergeSegments(segs: Segment[]): Segment[] {
    if (segs.length === 0) return [];
    const sorted = [...segs].sort((a, b) => a.startIdx - b.startIdx);
    const merged: Segment[] = [sorted[0]];
    for (let i = 1; i < sorted.length; i++) {
        const last = merged[merged.length - 1];
        if (sorted[i].startIdx <= last.endIdx + 1) {
            last.endIdx = Math.max(last.endIdx, sorted[i].endIdx);
        } else {
            merged.push(sorted[i]);
        }
    }
    return merged;
}

/* ─── Time / span formatters ──────────────────────────────────────── */

function toDateTimeLocal(d: Date): string {
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function formatSpan(from: Date, to: Date): string {
    const sameDay =
        from.getFullYear() === to.getFullYear() &&
        from.getMonth() === to.getMonth() &&
        from.getDate() === to.getDate();

    const timeOpts: Intl.DateTimeFormatOptions = {
        hour: "numeric",
        minute: "2-digit",
        hour12: true,
    };
    const dateOpts: Intl.DateTimeFormatOptions = { month: "short", day: "numeric" };

    if (sameDay) {
        return `${from.toLocaleDateString([], dateOpts)} · ${from.toLocaleTimeString([], timeOpts)} → ${to.toLocaleTimeString([], timeOpts)}`;
    }

    const diffDays = Math.round((to.getTime() - from.getTime()) / 86_400_000);
    return `${from.toLocaleDateString([], dateOpts)} → ${to.toLocaleDateString([], dateOpts)} (${diffDays} day${diffDays === 1 ? "" : "s"})`;
}

function formatAxisTime(ts: number, period: Period): string {
    const d = new Date(ts);
    if (period === "1h" || period === "24h") {
        return d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit", hour12: true });
    }
    if (period === "7d") {
        return `${d.toLocaleDateString([], { weekday: "short" })} ${d.toLocaleTimeString([], { hour: "numeric", hour12: true })}`;
    }
    return d.toLocaleDateString([], { month: "short", day: "numeric" });
}

function formatTooltipTime(ts: number, period: Period): string {
    const d = new Date(ts);
    if (period === "1h" || period === "24h") {
        return d.toLocaleString([], {
            weekday: "short",
            hour: "numeric",
            minute: "2-digit",
            second: period === "1h" ? "2-digit" : undefined,
            hour12: true,
        });
    }
    return d.toLocaleString([], {
        month: "short",
        day: "numeric",
        weekday: "short",
        hour: "numeric",
        minute: "2-digit",
        hour12: true,
    });
}
