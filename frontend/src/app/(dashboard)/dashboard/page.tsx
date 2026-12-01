"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
    Users, UserCheck, UserX, Clock,
    Terminal, Bell, Server, Zap,
    Handshake, TrendingUp, Building,
    ChevronRight, ShoppingBag, Ticket,
    Shield, BarChart3, Cloud, WifiOff,
    AlertTriangle
} from "lucide-react";

import { MetricGauge } from "@/components/monitoring/MetricGauge";
import { CloudUserDashboard } from "@/components/dashboard/CloudUserDashboard";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Skeleton } from "@/components/ui/Spinner";
import { Can } from "@/components/rbac/Can";

import {
    formatUptime, formatMbps,
    formatRelative, COMMAND_LABELS,
    ALERT_SEVERITY,
} from "@/lib/utils";
import { Privilege, PartnerPrivilege } from "@/lib/privileges";
import { ROUTES } from "@/lib/routes";
import type { AlertSeverity } from "@/types/alert.types";

import { useCurrentMetrics } from "@/lib/queries/useMonitoring";
import { useUsers } from "@/lib/queries/useUsers";
import { useCommands } from "@/lib/queries/useCommands";
import { useAlerts } from "@/lib/queries/useAlerts";
import { useResellers, usePartners } from "@/lib/queries/useRbac";
import { useAuthStore } from "@/store/authStore";
import { useServerStore } from "@/store/serverStore";

// ─── Constants ─────────────────────────────────────────────
const SEV_SUBTLE: Record<AlertSeverity, string> = {
    INFO: "info",
    WARNING: "warning",
    CRITICAL: "danger",
};

const CMD_DOT_COLOR = {
    SUCCESS: "bg-emerald-500",
    FAILED: "bg-red-500",
    PENDING: "bg-blue-500",
    RUNNING: "bg-purple-500",
    RETRYING: "bg-amber-500",
} as const;

// ─── Reusable stat card (Upgraded UI) ──────────────────────
function StatCard({
    title, value, sub, color, bg, icon: Icon, loading,
}: {
    title: string; value: string | number; sub: React.ReactNode;
    color: string; bg: string; icon: React.ElementType;
    loading?: boolean;
}) {
    return (
        <Card className="shadow-sm hover:shadow-md transition-shadow duration-200">
            <CardContent className="p-4 sm:p-5">
                <div className="flex items-start justify-between gap-3">
                    <div className="flex-1 min-w-0">
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--color-muted-foreground)] truncate">
                            {title}
                        </p>
                        {loading
                            ? <Skeleton className="h-8 w-20 mt-1.5" />
                            : <p className="mt-1.5 text-2xl sm:text-3xl font-bold text-[var(--color-foreground)] tabular-nums tracking-tight">
                                {value}
                            </p>
                        }
                        <div className="mt-1.5 text-xs text-[var(--color-muted-foreground)] truncate">
                            {sub}
                        </div>
                    </div>
                    <div className={`flex h-10 w-10 sm:h-12 sm:w-12 shrink-0 items-center justify-center rounded-xl ${bg}`}>
                        <Icon className={`h-5 w-5 sm:h-6 sm:w-6 ${color}`} />
                    </div>
                </div>
            </CardContent>
        </Card>
    );
}

// ─── Quick Action Item ─────────────────────────────────────
function QuickActionItem({
    href, icon: Icon, iconColor, iconBg, label, description,
}: {
    href: string; icon: React.ElementType; iconColor: string; iconBg: string;
    label: string; description: string;
}) {
    return (
        <Link href={href}>
            <div className="group flex items-center gap-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-card)] p-3 hover:bg-[var(--color-muted)]/40 hover:border-[var(--color-primary)]/30 transition-all cursor-pointer shadow-sm hover:shadow">
                <div className={`flex h-9 w-9 items-center justify-center rounded-lg ${iconBg}`}>
                    <Icon className={`h-4 w-4 ${iconColor}`} />
                </div>
                <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold text-[var(--color-foreground)]">{label}</p>
                    <p className="text-[11px] text-[var(--color-muted-foreground)] truncate">{description}</p>
                </div>
                <ChevronRight className="h-4 w-4 text-[var(--color-muted-foreground)] opacity-0 group-hover:opacity-100 transition-opacity" />
            </div>
        </Link>
    );
}

// ═══════════════════════════════════════════════════════════
// UNIFIED DASHBOARD
// ═══════════════════════════════════════════════════════════
export default function DashboardPage() {
    const role = useAuthStore((s) => s.user?.role);
    if (role === "CLOUD_USER") return <CloudUserDashboard />;
    return <AdminDashboardPage />;
}

function AdminDashboardPage() {
    const user = useAuthStore((s) => s.user);
    const can = useAuthStore((s) => s.can);
    const role = user?.role;
    const qc = useQueryClient();

    // ── Global Server Context ──
    const { activeServerId } = useServerStore();

    const isSuperAdmin = role === "SUPER_ADMIN";
    const isSubAdmin = role === "EMPLOYEE";
    const isPartner = role === "PARTNER";
    const isReseller = role === "RESELLER";

    // ── Privileges ──
    const canSeeUsers = can(Privilege.VIEW_ALL_CLOUD_USERS) || can(PartnerPrivilege.PARTNER_VIEW_ALL_USERS);
    const canSeeMetrics = can(Privilege.VIEW_SERVER_METRICS);
    const canSeeCommands = can(Privilege.VIEW_AGENT_COMMANDS);
    const canSeeAlerts = can(Privilege.VIEW_ALERTS);
    const canSeeBilling = can(Privilege.VIEW_BILLING) || can(PartnerPrivilege.PARTNER_VIEW_BILLING) || can(Privilege.RENEW_SUBSCRIPTION) || can(PartnerPrivilege.PARTNER_RENEW_SUBSCRIPTION);
    const canSeeResellers = can(Privilege.VIEW_ALL_RESELLERS) || can(PartnerPrivilege.PARTNER_VIEW_ALL_RESELLERS);
    const canSeeReports = can(Privilege.VIEW_REPORTS) || can(PartnerPrivilege.PARTNER_VIEW_MY_REPORTS);

    // ── Data ──
    const { data: metrics } = useCurrentMetrics(true, activeServerId || undefined);
    const { data: usersRes, isLoading: usersLoading } = useUsers({ page_size: 500 });
    const { data: cmdsRes, isLoading: cmdsLoading } = useCommands({ server_id: activeServerId || undefined });
    const { data: alertsRes, isLoading: alertsLoading } = useAlerts({ server_id: activeServerId || undefined });

    const { data: resellersRes, isLoading: resellersLoading } = useResellers({});
    const { data: partnersRes, isLoading: partnersLoading } = usePartners({}, { enabled: isSuperAdmin || isSubAdmin });

    // ── Agent Liveness Heartbeat Check ──
    const [now, setNow] = useState(Date.now());

    useEffect(() => {
        qc.invalidateQueries({ queryKey: ["metrics"] });
        qc.invalidateQueries({ queryKey: ["alerts"] });
        const interval = setInterval(() => setNow(Date.now()), 10_000);
        return () => clearInterval(interval);
    }, [qc, activeServerId]);

    const isAgentLive = useMemo(() => {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const ts = metrics?.timestamp || (metrics as any)?.created_at;
        if (!ts) return false;
        return (now - new Date(ts).getTime()) < 90_000;
    }, [metrics, now]);

    // 👇 FIXED: Safely expose users array to the entire component
    const users = useMemo(() => usersRes?.results ?? [], [usersRes]);

    // ── Lifecycle User Categorization Logic ──
    const userStats = useMemo(() => {
        let totalVm = 0, totalRental = 0;
        let activeVm = 0, activeRental = 0;
        let suspendedVm = 0, suspendedRental = 0;
        let expiringVm = 0, expiringRental = 0;
        let expiredVm = 0, expiredRental = 0;

        const today = new Date();
        today.setHours(0, 0, 0, 0);

        const in7Days = new Date(today);
        in7Days.setDate(today.getDate() + 7);

        const ago3Days = new Date(today);
        ago3Days.setDate(today.getDate() - 3);

        users.forEach((u) => {
            const isVm = u.subscription_type === "VM";
            const isRental = u.subscription_type === "RENTAL";

            if (isVm) totalVm++;
            if (isRental) totalRental++;

            if (u.status === "ACTIVE") {
                if (u.end_date) {
                    const end = new Date(u.end_date);
                    end.setHours(0, 0, 0, 0);

                    if (end >= today && end <= in7Days) {
                        expiringVm += isVm ? 1 : 0;
                        expiringRental += isRental ? 1 : 0;
                        activeVm += isVm ? 1 : 0;
                        activeRental += isRental ? 1 : 0;
                    } else if (end < today && end >= ago3Days) {
                        expiredVm += isVm ? 1 : 0;
                        expiredRental += isRental ? 1 : 0;
                    } else if (end < ago3Days) {
                        suspendedVm += isVm ? 1 : 0;
                        suspendedRental += isRental ? 1 : 0;
                    } else {
                        activeVm += isVm ? 1 : 0;
                        activeRental += isRental ? 1 : 0;
                    }
                } else {
                    activeVm += isVm ? 1 : 0;
                    activeRental += isRental ? 1 : 0;
                }
            } else if (u.status === "SUSPENDED") {
                suspendedVm += isVm ? 1 : 0;
                suspendedRental += isRental ? 1 : 0;
            }
        });

        return {
            totalUsers: totalVm + totalRental,
            totalVm, totalRental,
            activeUsers: activeVm + activeRental,
            activeVm, activeRental,
            suspendedUsers: suspendedVm + suspendedRental,
            suspendedVm, suspendedRental,
            expiringUsers: expiringVm + expiringRental,
            expiringVm, expiringRental,
            expiredUsers: expiredVm + expiredRental,
            expiredVm, expiredRental,
        };
    }, [users]);

    const commands = cmdsRes?.results ?? [];
    const alerts = alertsRes?.results ?? [];
    const activeAlerts = alerts.filter((a) => !a.is_resolved);

    // Sellers
    const resellerCount = resellersRes?.count ?? 0;
    const partnerCount = partnersRes?.count ?? 0;
    const totalSellers = resellerCount + partnerCount;

    const m = metrics;

    const greeting = isSuperAdmin
        ? "Here's what's happening on your platform right now."
        : isSubAdmin
            ? "Here's your operational overview."
            : isPartner
                ? "Here's an overview of your customer base."
                : "Manage your customers.";

    // ── Helper to perfectly align the subtext ──
    const formatSubtext = (vmCount: number, rentalCount: number) => (
        <span className="flex items-center gap-1.5 whitespace-nowrap">
            <span><strong className="text-[var(--color-foreground)]">{vmCount}</strong> VM</span>
            <span className="text-[var(--color-border)]">•</span>
            <span><strong className="text-[var(--color-foreground)]">{rentalCount}</strong> Rental</span>
        </span>
    );

    // ── Build stat cards dynamically ──
    const statCards: React.ReactNode[] = [];

    if (canSeeUsers) {
        statCards.push(
            <StatCard
                key="total"
                title={isSuperAdmin || isSubAdmin ? "Total Users" : "My Customers"}
                value={userStats.totalUsers}
                sub={formatSubtext(userStats.totalVm, userStats.totalRental)}
                icon={Users}
                color="text-blue-600 dark:text-blue-400"
                bg="bg-blue-100 dark:bg-blue-950/50"
                loading={usersLoading}
            />
        );
        statCards.push(
            <StatCard
                key="active"
                title="Active"
                value={userStats.activeUsers}
                sub={formatSubtext(userStats.activeVm, userStats.activeRental)}
                icon={UserCheck}
                color="text-emerald-600 dark:text-emerald-400"
                bg="bg-emerald-100 dark:bg-emerald-950/50"
                loading={usersLoading}
            />
        );

        if (canSeeBilling) {
            statCards.push(
                <StatCard
                    key="expiring"
                    title="Expiring Soon"
                    value={userStats.expiringUsers}
                    sub={formatSubtext(userStats.expiringVm, userStats.expiringRental)}
                    icon={Clock}
                    color="text-amber-600 dark:text-amber-400"
                    bg="bg-amber-100 dark:bg-amber-950/50"
                    loading={usersLoading}
                />
            );
            statCards.push(
                <StatCard
                    key="expired"
                    title="Expired (Grace)"
                    value={userStats.expiredUsers}
                    sub={formatSubtext(userStats.expiredVm, userStats.expiredRental)}
                    icon={AlertTriangle}
                    color="text-orange-600 dark:text-orange-400"
                    bg="bg-orange-100 dark:bg-orange-950/50"
                    loading={usersLoading}
                />
            );
        }

        statCards.push(
            <StatCard
                key="suspended"
                title="Suspended"
                value={userStats.suspendedUsers}
                sub={formatSubtext(userStats.suspendedVm, userStats.suspendedRental)}
                icon={UserX}
                color="text-red-600 dark:text-red-400"
                bg="bg-red-100 dark:bg-red-950/50"
                loading={usersLoading}
            />
        );
    }

    if (canSeeResellers) {
        statCards.push(
            <StatCard
                key="sellers"
                title={isSuperAdmin || isSubAdmin ? "Total Sellers" : "My Resellers"}
                value={isSuperAdmin || isSubAdmin ? totalSellers : resellerCount}
                sub={
                    isSuperAdmin || isSubAdmin ? (
                        <span className="flex items-center gap-1.5 whitespace-nowrap">
                            <span><strong className="text-[var(--color-foreground)]">{partnerCount}</strong> Partners</span>
                            <span className="text-[var(--color-border)]">•</span>
                            <span><strong className="text-[var(--color-foreground)]">{resellerCount}</strong> Resellers</span>
                        </span>
                    ) : (
                        <span><strong className="text-[var(--color-foreground)]">{resellerCount}</strong> Resellers downstream</span>
                    )
                }
                icon={Handshake}
                color="text-purple-600 dark:text-purple-400"
                bg="bg-purple-100 dark:bg-purple-950/50"
                loading={resellersLoading || partnersLoading}
            />
        );
    }

    // Dynamic columns for perfectly responsive stat cards
    const statCols = statCards.length === 6
        ? "grid-cols-2 md:grid-cols-3 2xl:grid-cols-6"
        : statCards.length === 5
            ? "grid-cols-2 md:grid-cols-3 xl:grid-cols-5"
            : statCards.length === 4
                ? "grid-cols-2 lg:grid-cols-4"
                : "grid-cols-2 lg:grid-cols-3";

    // ── Build quick actions dynamically ──
    const quickActions: React.ReactNode[] = [];

    if (isSuperAdmin || can(Privilege.CREATE_PARTNER)) {
        quickActions.push(
            <QuickActionItem
                key="create-partner"
                href={ROUTES.ACCOUNTS.CREATE}
                icon={Building}
                iconColor="text-indigo-600 dark:text-indigo-400"
                iconBg="bg-indigo-100 dark:bg-indigo-950/50"
                label="Create Partner"
                description="Onboard a new business partner directly"
            />
        );
    }

    if (isSuperAdmin || can(Privilege.CREATE_RESELLER) || can(PartnerPrivilege.PARTNER_CREATE_RESELLER)) {
        quickActions.push(
            <QuickActionItem
                key="create-reseller"
                href={ROUTES.ACCOUNTS.CREATE}
                icon={Handshake}
                iconColor="text-purple-600 dark:text-purple-400"
                iconBg="bg-purple-100 dark:bg-purple-950/50"
                label="Create Reseller"
                description="Expand downstream network"
            />
        );
    }

    if (isSuperAdmin || isReseller || can(Privilege.ASSIGN_VM_SERVER) || can(Privilege.CREATE_CLOUD_USER) || can(PartnerPrivilege.PARTNER_ASSIGN_VM) || can(PartnerPrivilege.PARTNER_CREATE_USER)) {
        quickActions.push(
            <QuickActionItem
                key="assign-vm"
                href={ROUTES.SUBSCRIPTIONS.VM_ASSIGN}
                icon={Server}
                iconColor="text-blue-600 dark:text-blue-400"
                iconBg="bg-blue-100 dark:bg-blue-950/50"
                label="Create / Assign VM User"
                description="Create customer & allocate VM"
            />
        );
    }

    if (isSuperAdmin || isReseller || can(Privilege.ASSIGN_RENTAL_SERVER) || can(Privilege.CREATE_CLOUD_USER) || can(PartnerPrivilege.PARTNER_ASSIGN_RENTAL) || can(PartnerPrivilege.PARTNER_CREATE_USER)) {
        quickActions.push(
            <QuickActionItem
                key="assign-rental"
                href={ROUTES.SUBSCRIPTIONS.RENTAL_ASSIGN}
                icon={Cloud}
                iconColor="text-purple-600 dark:text-purple-400"
                iconBg="bg-purple-100 dark:bg-purple-950/50"
                label="Create / Assign Rental User"
                description="Create customer & allocate rental"
            />
        );
    }

    if (can(Privilege.RENEW_SUBSCRIPTION) || can(PartnerPrivilege.PARTNER_RENEW_SUBSCRIPTION)) {
        quickActions.push(
            <QuickActionItem
                key="renew"
                href={ROUTES.SUBSCRIPTIONS.VM_USERS}
                icon={TrendingUp}
                iconColor="text-emerald-600 dark:text-emerald-400"
                iconBg="bg-emerald-100 dark:bg-emerald-950/50"
                label="Renew Subscriptions"
                description="Extend expiring customer plans"
            />
        );
    }

    if (can(Privilege.MANAGE_PURCHASES) || can(PartnerPrivilege.PARTNER_MANAGE_PURCHASES)) {
        quickActions.push(
            <QuickActionItem
                key="purchase"
                href={ROUTES.PURCHASE}
                icon={ShoppingBag}
                iconColor="text-teal-600 dark:text-teal-400"
                iconBg="bg-teal-100 dark:bg-teal-950/50"
                label="Purchase Plans"
                description="Buy new subscriptions"
            />
        );
    }

    if (can(Privilege.MANAGE_TICKETS) || can(PartnerPrivilege.PARTNER_MANAGE_TICKETS)) {
        quickActions.push(
            <QuickActionItem
                key="tickets"
                href={ROUTES.TICKETS}
                icon={Ticket}
                iconColor="text-pink-600 dark:text-pink-400"
                iconBg="bg-pink-100 dark:bg-pink-950/50"
                label="Support Tickets"
                description="View and manage tickets"
            />
        );
    }

    if (can(Privilege.VIEW_REPORTS) || can(PartnerPrivilege.PARTNER_VIEW_MY_REPORTS)) {
        quickActions.push(
            <QuickActionItem
                key="reports"
                href={ROUTES.MY_REPORTS}
                icon={BarChart3}
                iconColor="text-slate-600 dark:text-slate-400"
                iconBg="bg-slate-100 dark:bg-slate-950/50"
                label="View Reports"
                description="Analyze business statistics"
            />
        );
    }

    if (can(Privilege.MANAGE_PRIVILEGES) || can(Privilege.MANAGE_PARTNER_PRIVILEGES)) {
        quickActions.push(
            <QuickActionItem
                key="access"
                href={ROUTES.ACCESS_CONTROL.PRIVILEGES}
                icon={Shield}
                iconColor="text-rose-600 dark:text-rose-400"
                iconBg="bg-rose-100 dark:bg-rose-950/50"
                label="Access Control"
                description="Manage roles and privileges"
            />
        );
    }

    return (
        <div className="space-y-6">
            {/* ─── Greeting ──────────────────────────────── */}
            <div>
                <h2 className="text-2xl font-bold text-[var(--color-foreground)] tracking-tight">
                    Hello, {user?.username}
                </h2>
                <p className="mt-1 text-sm text-[var(--color-muted-foreground)]">
                    {greeting}
                </p>
            </div>

            {/* ─── Stat Cards ────────────────────────────── */}
            {statCards.length > 0 && (
                <div className={`grid gap-4 ${statCols}`}>
                    {statCards}
                </div>
            )}

            {/* ─── Server Health + Quick Stats ────────────── */}
            {canSeeMetrics && (
                <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
                    <Card className="lg:col-span-2 shadow-sm">
                        <CardHeader className="border-b border-[var(--color-border)] bg-[var(--color-muted)]/20 pb-4">
                            <div className="flex items-center justify-between">
                                <CardTitle>Server Health</CardTitle>
                                {isAgentLive ? (
                                    <div className="flex items-center gap-1.5 bg-[var(--color-success-subtle)] px-2.5 py-1 rounded-full border border-[var(--color-success-border)]">
                                        <span className="pulse-dot" />
                                        <span className="text-xs font-semibold text-[var(--color-success)]">Live</span>
                                    </div>
                                ) : (
                                    <Badge variant="danger">Offline</Badge>
                                )}
                            </div>
                        </CardHeader>
                        <CardContent className="pt-6">
                            {m && isAgentLive ? (
                                <>
                                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                                        <MetricGauge label="CPU" value={m.cpu_percent} detail="Realtime" />
                                        <MetricGauge label="RAM" value={m.ram_percent} detail={`${m.ram_used_gb.toFixed(1)} / ${m.ram_total_gb} GB`} />
                                        <MetricGauge label="Disk" value={m.disk_percent} detail={`${m.disk_used_gb} / ${m.disk_total_gb} GB`} />
                                    </div>
                                    <div className="mt-6 grid grid-cols-1 gap-3 border-t pt-5 sm:grid-cols-3" style={{ borderColor: "var(--color-border)" }}>
                                        {[
                                            { label: "Network ↓", value: formatMbps(m.net_in_mbps), color: "text-emerald-500" },
                                            { label: "Network ↑", value: formatMbps(m.net_out_mbps), color: "text-blue-500" },
                                            { label: "Uptime", value: formatUptime(m.uptime_seconds), color: "text-[var(--color-foreground)]" },
                                        ].map((item) => (
                                            <div key={item.label} className="text-center">
                                                <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--color-muted-foreground)]">
                                                    {item.label}
                                                </p>
                                                <p className={`mt-1 text-base font-bold ${item.color}`}>{item.value}</p>
                                            </div>
                                        ))}
                                    </div>
                                </>
                            ) : (
                                <div className="py-14 flex flex-col items-center justify-center text-center space-y-3">
                                    <div className="flex h-12 w-12 items-center justify-center rounded-full bg-red-100 dark:bg-red-950/30">
                                        <WifiOff className="h-6 w-6 text-red-600 dark:text-red-400" />
                                    </div>
                                    <div>
                                        <p className="text-sm font-medium text-[var(--color-foreground)]">Server Offline</p>
                                        <p className="mt-1 text-xs text-[var(--color-muted-foreground)]">
                                            The Windows Agent is uninstalled or unreachable.
                                        </p>
                                    </div>
                                </div>
                            )}
                        </CardContent>
                    </Card>

                    {/* Quick Stats sidebar */}
                    <Card className="shadow-sm">
                        <CardHeader className="border-b border-[var(--color-border)] bg-[var(--color-muted)]/20 pb-4">
                            <CardTitle>Quick Stats</CardTitle>
                        </CardHeader>
                        <CardContent className="space-y-5 pt-6">
                            {canSeeCommands && (
                                <div className="flex items-center justify-between">
                                    <div className="flex items-center gap-3">
                                        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-purple-100 dark:bg-purple-950/50">
                                            <Terminal className="h-4 w-4 text-purple-600 dark:text-purple-400" />
                                        </div>
                                        <div>
                                            <p className="text-xs text-[var(--color-muted-foreground)] font-medium">Commands Today</p>
                                            <p className="text-base font-bold text-[var(--color-foreground)]">
                                                {cmdsLoading ? "—" : commands.length}
                                            </p>
                                        </div>
                                    </div>
                                    <Badge variant={commands.filter((c) => c.status === "FAILED").length > 0 ? "danger" : "success"}>
                                        {commands.filter((c) => c.status === "FAILED").length} failed
                                    </Badge>
                                </div>
                            )}

                            {canSeeAlerts && (
                                <div className="flex items-center justify-between">
                                    <div className="flex items-center gap-3">
                                        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-amber-100 dark:bg-amber-950/50">
                                            <Bell className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                                        </div>
                                        <div>
                                            <p className="text-xs text-[var(--color-muted-foreground)] font-medium">Active Alerts</p>
                                            <p className="text-base font-bold text-[var(--color-foreground)]">
                                                {alertsLoading ? "—" : activeAlerts.length}
                                            </p>
                                        </div>
                                    </div>
                                    <Badge variant={activeAlerts.length > 0 ? "warning" : "success"}>
                                        {activeAlerts.length > 0 ? "Attention" : "Clear"}
                                    </Badge>
                                </div>
                            )}

                            <div className="flex items-center justify-between">
                                <div className="flex items-center gap-3">
                                    <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-100 dark:bg-emerald-950/50">
                                        <Server className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                                    </div>
                                    <div>
                                        <p className="text-xs text-[var(--color-muted-foreground)] font-medium">Server Status</p>
                                        <p className="text-base font-bold text-[var(--color-foreground)]">
                                            {isAgentLive ? "Online" : "Offline"}
                                        </p>
                                    </div>
                                </div>
                                <Badge variant={isAgentLive ? "success" : "danger"}>
                                    {isAgentLive ? "OK" : "Down"}
                                </Badge>
                            </div>

                            <div className="flex items-center justify-between">
                                <div className="flex items-center gap-3">
                                    <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-100 dark:bg-blue-950/50">
                                        <Zap className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                                    </div>
                                    <div>
                                        <p className="text-xs text-[var(--color-muted-foreground)] font-medium">Connections</p>
                                        <p className="text-base font-bold text-[var(--color-foreground)]">
                                            {isAgentLive ? (m?.active_connections ?? 0) : "—"}
                                        </p>
                                    </div>
                                </div>
                                <Badge variant={isAgentLive ? "info" : "muted"}>
                                    {isAgentLive ? "Active" : "None"}
                                </Badge>
                            </div>
                        </CardContent>
                    </Card>
                </div>
            )}

            {/* ─── Bottom Row: Commands, Expiring, Alerts ── */}
            {(canSeeCommands || canSeeBilling || canSeeAlerts) && (
                <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">

                    {/* Recent Commands */}
                    {canSeeCommands && (
                        <Card className="shadow-sm">
                            <CardHeader className="border-b border-[var(--color-border)] bg-[var(--color-muted)]/20 pb-4">
                                <div className="flex items-center justify-between">
                                    <CardTitle>Recent Commands</CardTitle>
                                    <Link href={ROUTES.COMMANDS} className="text-xs font-semibold text-[var(--color-primary)] hover:underline">
                                        View all
                                    </Link>
                                </div>
                            </CardHeader>
                            <CardContent className="pt-4 space-y-3">
                                {cmdsLoading
                                    ? [1, 2, 3].map((i) => <Skeleton key={i} className="h-8 w-full" />)
                                    : commands.slice(0, 5).length === 0
                                        ? <p className="py-6 text-center text-xs text-[var(--color-muted-foreground)]">No commands yet</p>
                                        : commands.slice(0, 5).map((cmd) => (
                                            <div key={cmd.id} className="flex items-start gap-3">
                                                <span className={`mt-1 h-2 w-2 shrink-0 rounded-full ${CMD_DOT_COLOR[cmd.status]}`} />
                                                <div className="flex-1 min-w-0">
                                                    <p className="truncate text-xs font-semibold text-[var(--color-foreground)]">
                                                        {COMMAND_LABELS[cmd.command_type] ?? cmd.command_type}
                                                        <span className="text-[var(--color-muted-foreground)] font-normal"> → {cmd.user_name ?? "—"}</span>
                                                    </p>
                                                    {cmd.error_message && (
                                                        <p className="truncate text-[10px] text-red-500 mt-0.5">{cmd.error_message}</p>
                                                    )}
                                                </div>
                                                <span className="shrink-0 text-[10px] text-[var(--color-muted-foreground)]">
                                                    {formatRelative(cmd.created_at)}
                                                </span>
                                            </div>
                                        ))
                                }
                            </CardContent>
                        </Card>
                    )}

                    {/* Expiring Soon & Expired Overview */}
                    {canSeeBilling && (
                        <Card className="shadow-sm">
                            <CardHeader className="border-b border-[var(--color-border)] bg-[var(--color-muted)]/20 pb-4">
                                <div className="flex items-center justify-between">
                                    <CardTitle>Needs Renewal</CardTitle>
                                    {(userStats.expiringUsers > 0 || userStats.expiredUsers > 0) && (
                                        <Badge variant="warning" dot>{userStats.expiringUsers + userStats.expiredUsers} users</Badge>
                                    )}
                                </div>
                            </CardHeader>
                            <CardContent className="pt-4 space-y-3">
                                {usersLoading
                                    ? [1, 2, 3].map((i) => <Skeleton key={i} className="h-14 w-full" />)
                                    : (userStats.expiringUsers === 0 && userStats.expiredUsers === 0)
                                        ? <p className="py-6 text-center text-xs text-[var(--color-muted-foreground)]">
                                            No renewals needed right now ✓
                                        </p>
                                        : users.filter(u => {
                                            if (u.status !== "ACTIVE" || !u.end_date) return false;
                                            const end = new Date(u.end_date);
                                            end.setHours(0, 0, 0, 0);
                                            const today = new Date();
                                            today.setHours(0, 0, 0, 0);
                                            const in7Days = new Date(today);
                                            in7Days.setDate(today.getDate() + 7);
                                            const ago3Days = new Date(today);
                                            ago3Days.setDate(today.getDate() - 3);
                                            return end >= ago3Days && end <= in7Days;
                                        }).slice(0, 5).map((u) => {
                                            const end = new Date(u.end_date!);
                                            end.setHours(0, 0, 0, 0);
                                            const today = new Date();
                                            today.setHours(0, 0, 0, 0);

                                            const isExpired = end < today;
                                            const diffTime = Math.abs(end.getTime() - today.getTime());
                                            const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

                                            return (
                                                <div key={u.id}
                                                    className="flex items-center gap-3 rounded-lg border p-3 shadow-sm"
                                                    style={{
                                                        backgroundColor: isExpired ? "var(--color-warning-subtle)" : "var(--color-card)",
                                                        borderColor: isExpired ? "var(--color-warning-border)" : "var(--color-border)",
                                                    }}
                                                >
                                                    <div className="flex-1 min-w-0">
                                                        <p className="truncate text-sm font-semibold text-[var(--color-foreground)]">
                                                            {u.username}
                                                        </p>
                                                        <p className="text-xs text-[var(--color-muted-foreground)] mt-0.5">
                                                            {isExpired ? `Expired ${diffDays}d ago` : `Expires in ${diffDays}d`} ·{" "}
                                                            <span className={`font-semibold ${isExpired ? "text-orange-600 dark:text-orange-400" : "text-amber-600 dark:text-amber-400"}`}>
                                                                {u.subscription_type}
                                                            </span>
                                                        </p>
                                                    </div>
                                                    <Can privilege={Privilege.RENEW_SUBSCRIPTION}>
                                                        <Link href={`/subscriptions/${u.id}`}>
                                                            <Button variant="outline" size="sm">Renew</Button>
                                                        </Link>
                                                    </Can>
                                                </div>
                                            )
                                        })
                                }
                            </CardContent>
                        </Card>
                    )}

                    {/* Active Alerts */}
                    {canSeeAlerts && (
                        <Card className="shadow-sm">
                            <CardHeader className="border-b border-[var(--color-border)] bg-[var(--color-muted)]/20 pb-4">
                                <div className="flex items-center justify-between">
                                    <CardTitle>Active Alerts</CardTitle>
                                    <Link href={ROUTES.ALERTS} className="text-xs font-semibold text-[var(--color-primary)] hover:underline">
                                        View all
                                    </Link>
                                </div>
                            </CardHeader>
                            <CardContent className="pt-4 space-y-3">
                                {alertsLoading
                                    ? [1, 2].map((i) => <Skeleton key={i} className="h-14 w-full" />)
                                    : activeAlerts.length === 0
                                        ? <p className="py-6 text-center text-xs text-[var(--color-muted-foreground)]">All clear ✓</p>
                                        : activeAlerts.slice(0, 4).map((alert) => {
                                            const cfg = ALERT_SEVERITY[alert.severity];
                                            const sevKey = SEV_SUBTLE[alert.severity];
                                            return (
                                                <div key={alert.id}
                                                    className="rounded-lg border p-3 shadow-sm"
                                                    style={{
                                                        backgroundColor: `var(--color-${sevKey}-subtle)`,
                                                        borderColor: `var(--color-${sevKey}-border)`,
                                                    }}
                                                >
                                                    <div className="flex items-start justify-between gap-2">
                                                        <p className="text-xs font-semibold text-[var(--color-foreground)] leading-tight">{alert.message}</p>
                                                        <Badge variant={cfg.variant} className="shrink-0 scale-90 origin-top-right">{alert.severity}</Badge>
                                                    </div>
                                                    <p className="mt-1.5 text-[10px] font-medium text-[var(--color-muted-foreground)]">
                                                        {formatRelative(alert.created_at)}
                                                    </p>
                                                </div>
                                            );
                                        })
                                }
                            </CardContent>
                        </Card>
                    )}
                </div>
            )}

            {/* ─── Quick Actions & Overview ─────────────────────────── */}
            {(quickActions.length > 0 || canSeeUsers || canSeeBilling || canSeeReports || isReseller) && (
                <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                    {quickActions.length > 0 && (
                        <Card className="shadow-sm">
                            <CardHeader className="border-b border-[var(--color-border)] bg-[var(--color-muted)]/20 pb-4">
                                <CardTitle>Quick Actions</CardTitle>
                            </CardHeader>
                            <CardContent className="pt-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
                                {quickActions}
                            </CardContent>
                        </Card>
                    )}

                    {/* Role-specific info card */}
                    <Card className="shadow-sm">
                        <CardHeader className="border-b border-[var(--color-border)] bg-[var(--color-muted)]/20 pb-4">
                            <CardTitle>
                                {isSuperAdmin ? "Platform Overview" :
                                    isSubAdmin ? "Operations" :
                                        isPartner ? "Business Summary" :
                                            "Account Summary"}
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="pt-4 space-y-3">
                            {canSeeUsers && (
                                <div className="flex items-center justify-between rounded-lg border border-[var(--color-border)] p-3 shadow-sm bg-[var(--color-card)]">
                                    <div>
                                        <p className="text-sm font-semibold text-[var(--color-foreground)]">Customer Health</p>
                                        <p className="text-[11px] text-[var(--color-muted-foreground)] mt-0.5">
                                            {userStats.activeUsers} active · {userStats.suspendedUsers} suspended
                                        </p>
                                    </div>
                                    <Badge variant={userStats.suspendedUsers > userStats.activeUsers * 0.3 ? "warning" : "success"}>
                                        {userStats.totalUsers > 0 ? Math.round((userStats.activeUsers / userStats.totalUsers) * 100) : 0}% active
                                    </Badge>
                                </div>
                            )}

                            {canSeeBilling && (
                                <div className="flex items-center justify-between rounded-lg border border-[var(--color-border)] p-3 shadow-sm bg-[var(--color-card)]">
                                    <div>
                                        <p className="text-sm font-semibold text-[var(--color-foreground)]">Renewal Pipeline</p>
                                        <p className="text-[11px] text-[var(--color-muted-foreground)] mt-0.5">
                                            {userStats.expiringUsers + userStats.expiredUsers} subscriptions need attention
                                        </p>
                                    </div>
                                    <Badge variant={(userStats.expiringUsers + userStats.expiredUsers) > 5 ? "danger" : (userStats.expiringUsers + userStats.expiredUsers) > 0 ? "warning" : "success"}>
                                        {(userStats.expiringUsers + userStats.expiredUsers) > 0 ? "Action needed" : "All good"}
                                    </Badge>
                                </div>
                            )}

                            {canSeeReports && (
                                <Link href={ROUTES.MY_REPORTS}>
                                    <div className="flex items-center justify-between rounded-lg border border-[var(--color-border)] p-3 hover:bg-[var(--color-muted)]/50 transition-colors cursor-pointer shadow-sm">
                                        <div>
                                            <p className="text-sm font-semibold text-[var(--color-foreground)]">Reports</p>
                                            <p className="text-[11px] text-[var(--color-muted-foreground)] mt-0.5">
                                                View detailed analytics and export data
                                            </p>
                                        </div>
                                        <ChevronRight className="h-5 w-5 text-[var(--color-muted-foreground)]" />
                                    </div>
                                </Link>
                            )}

                            {isReseller && canSeeUsers && (
                                <div className="rounded-lg border border-[var(--color-border)] p-4 bg-[var(--color-primary)]/5 shadow-sm">
                                    <p className="text-sm font-semibold text-[var(--color-primary)]">Getting Started</p>
                                    <p className="mt-1.5 text-xs text-[var(--color-foreground)] leading-relaxed">
                                        Use Quick Actions to add customers and manage their subscriptions.
                                        Contact your partner for billing support.
                                    </p>
                                </div>
                            )}
                        </CardContent>
                    </Card>
                </div>
            )}
        </div>
    );
}
