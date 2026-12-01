"use client";

import { useState, useMemo } from "react";
import {
    Search, RefreshCw, CreditCard,
    Calendar, RotateCcw, Ban,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Badge } from "@/components/ui/Badge";
import { Card, CardContent } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Spinner";
import {
    Table, TableHeader, TableBody,
    TableRow, TableHead, TableCell, TableEmpty,
} from "@/components/ui/Table";
import { Modal } from "@/components/ui/Modal";
import { Select } from "@/components/ui/Select";
import {
    formatDate, formatCurrency,
    SUBSCRIPTION_STATUS,
} from "@/lib/utils";
import type { SubscriptionStatus } from "@/types/subscription.types";
import { toast } from "sonner";

// ─── Live data hooks & services ─────────────────────────────
import { useSubscriptions, useRenewSubscription } from "@/lib/queries/useSubscriptions";
import { subscriptionService, getErrorMessage } from "@/lib/api";
import { useQueryClient } from "@tanstack/react-query";

type FilterVal = SubscriptionStatus | "ALL" | "EXPIRING";
const FILTERS: { label: string; value: FilterVal }[] = [
    { label: "All", value: "ALL" },
    { label: "Active", value: "ACTIVE" },
    { label: "Expiring Soon", value: "EXPIRING" },
    { label: "Expired", value: "EXPIRED" },
    { label: "Suspended", value: "SUSPENDED" },
    { label: "Cancelled", value: "CANCELLED" },
];

const EXTEND_OPTIONS = [
    { label: "30 days", value: "30" },
    { label: "60 days", value: "60" },
    { label: "90 days", value: "90" },
    { label: "180 days", value: "180" },
    { label: "365 days", value: "365" },
];

export default function SubscriptionsPage() {
    const [search, setSearch] = useState("");
    const [filter, setFilter] = useState<FilterVal>("ALL");
    const [renewId, setRenewId] = useState<string | null>(null);
    const [extendDays, setExtendDays] = useState("30");
    const qc = useQueryClient();

    // ─── Fetch live data ─────────────────────────────────────
    const apiParams = {
        search: search || undefined,
        status: filter === "ALL" || filter === "EXPIRING" ? undefined : filter,
    };

    const { data, isLoading, isFetching, refetch } = useSubscriptions(apiParams);
    const renewMutation = useRenewSubscription();

    const subs = data?.results ?? [];

    // ─── Client-side EXPIRING filter (backend has status only) ──
    const rows = useMemo(() =>
        filter === "EXPIRING"
            ? subs.filter((s) => s.is_expiring_soon)
            : subs,
        [subs, filter]
    );

    const renewTarget = renewId
        ? subs.find((s) => s.id === renewId)
        : null;

    // ─── Renew ──────────────────────────────────────────────
    const handleRenew = async () => {
        if (!renewTarget) return;
        try {
            await renewMutation.mutateAsync({
                id: renewTarget.id,
                days: Number(extendDays),
            });
            setRenewId(null);
        } catch {
            /* toast handled */
        }
    };

    // ─── Suspend ────────────────────────────────────────────
    const handleSuspend = async (subId: string, userName: string) => {
        try {
            await subscriptionService.suspend(subId);
            qc.invalidateQueries({ queryKey: ["subscriptions"] });
            toast.success(`Suspended subscription for ${userName}`);
        } catch (err) {
            toast.error(getErrorMessage(err));
        }
    };

    // ─── Totals ─────────────────────────────────────────────
    const activeCount = subs.filter((s) => s.status === "ACTIVE").length;
    const expiringCount = subs.filter((s) => s.is_expiring_soon).length;
    const expiredCount = subs.filter((s) => s.status === "EXPIRED").length;
    const totalRevenue = subs
        .filter((s) => s.status === "ACTIVE")
        .reduce((acc, s) => acc + Number(s.price), 0);

    return (
        <div className="space-y-5">

            {/* Header */}
            <div className="flex items-center justify-between">
                <div>
                    <h2 className="text-xl font-bold text-[var(--color-foreground)]">Subscriptions</h2>
                    <p className="text-sm text-[var(--color-muted-foreground)]">
                        Manage user plans, validity and renewals
                    </p>
                </div>
                <Button
                    variant="outline"
                    size="sm"
                    icon={<RefreshCw className={`h-4 w-4 ${isFetching ? "animate-spin" : ""}`} />}
                    onClick={() => refetch()}
                >
                    Refresh
                </Button>
            </div>

            {/* Summary */}
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                {[
                    {
                        label: "Active Plans",
                        value: isLoading ? "—" : activeCount,
                        icon: CreditCard,
                        color: "text-emerald-600 dark:text-emerald-400",
                        bg: "bg-emerald-100 dark:bg-emerald-950/50",
                    },
                    {
                        label: "Expiring Soon",
                        value: isLoading ? "—" : expiringCount,
                        icon: Calendar,
                        color: "text-amber-600 dark:text-amber-400",
                        bg: "bg-amber-100 dark:bg-amber-950/50",
                    },
                    {
                        label: "Expired",
                        value: isLoading ? "—" : expiredCount,
                        icon: Ban,
                        color: "text-red-600 dark:text-red-400",
                        bg: "bg-red-100 dark:bg-red-950/50",
                    },
                    {
                        label: "Monthly Revenue",
                        value: isLoading ? "—" : formatCurrency(totalRevenue),
                        icon: CreditCard,
                        color: "text-blue-600 dark:text-blue-400",
                        bg: "bg-blue-100 dark:bg-blue-950/50",
                    },
                ].map(({ label, value, icon: Ic, color, bg }) => (
                    <div
                        key={label}
                        className="flex items-center gap-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-card)] p-4"
                    >
                        <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${bg}`}>
                            <Ic className={`h-5 w-5 ${color}`} />
                        </div>
                        <div>
                            <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--color-muted-foreground)]">
                                {label}
                            </p>
                            <p className={`text-lg font-bold ${color}`}>{value}</p>
                        </div>
                    </div>
                ))}
            </div>

            {/* Filters */}
            <Card>
                <CardContent className="py-3">
                    <div className="flex flex-wrap items-center gap-3">
                        <div className="flex-1 min-w-[180px] max-w-xs">
                            <Input
                                placeholder="Search subscriptions…"
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                leftIcon={<Search className="h-4 w-4" />}
                            />
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                            {FILTERS.map((f) => (
                                <button
                                    key={f.value}
                                    onClick={() => setFilter(f.value)}
                                    className={[
                                        "rounded-full px-3 py-1 text-xs font-medium transition-colors",
                                        filter === f.value
                                            ? "bg-[var(--color-primary)] text-[var(--color-primary-foreground)]"
                                            : "bg-[var(--color-muted)] text-[var(--color-muted-foreground)] hover:bg-[var(--color-secondary)]",
                                    ].join(" ")}
                                >
                                    {f.label}
                                </button>
                            ))}
                        </div>
                    </div>
                </CardContent>
            </Card>

            {/* Table */}
            <Table>
                <TableHeader>
                    <TableRow>
                        <TableHead>User</TableHead>
                        <TableHead>Plan</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead>Valid From</TableHead>
                        <TableHead>Valid Until</TableHead>
                        <TableHead>Days Left</TableHead>
                        <TableHead>Price</TableHead>
                        <TableHead>Auto Renew</TableHead>
                        <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                </TableHeader>
                <TableBody>
                    {isLoading
                        ? Array.from({ length: 5 }).map((_, i) => (
                            <TableRow key={i}>
                                <TableCell colSpan={9}><Skeleton className="h-10 w-full" /></TableCell>
                            </TableRow>
                        ))
                        : rows.length === 0
                            ? <TableEmpty message="No subscriptions match your filter" />
                            : rows.map((sub) => {
                                const cfg = SUBSCRIPTION_STATUS[sub.status];
                                return (
                                    <TableRow key={sub.id}>

                                        {/* User */}
                                        <TableCell>
                                            <div className="flex items-center gap-2.5">
                                                <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--color-accent)] text-xs font-semibold text-[var(--color-primary)]">
                                                    {(sub.user_name ?? "?").charAt(0)}
                                                </div>
                                                <div>
                                                    <p className="text-sm font-medium text-[var(--color-foreground)]">{sub.user_name ?? "—"}</p>
                                                    <p className="text-xs text-[var(--color-muted-foreground)]">{sub.user_email ?? ""}</p>
                                                </div>
                                            </div>
                                        </TableCell>

                                        {/* Plan */}
                                        <TableCell>
                                            <span className="text-sm font-semibold text-[var(--color-foreground)]">
                                                {sub.plan_name}
                                            </span>
                                        </TableCell>

                                        {/* Status */}
                                        <TableCell>
                                            <Badge variant={cfg.variant} dot>{cfg.label}</Badge>
                                        </TableCell>

                                        {/* Valid From */}
                                        <TableCell className="text-sm text-[var(--color-muted-foreground)]">
                                            {formatDate(sub.valid_from)}
                                        </TableCell>

                                        {/* Valid Until */}
                                        <TableCell>
                                            <p className="text-sm text-[var(--color-foreground)]">{formatDate(sub.valid_until)}</p>
                                            {sub.status === "EXPIRED" && (
                                                <p className="text-xs font-medium text-red-500">Expired</p>
                                            )}
                                        </TableCell>

                                        {/* Days left */}
                                        <TableCell>
                                            {sub.status === "ACTIVE" ? (
                                                <span className={`text-sm font-bold ${sub.is_expiring_soon
                                                    ? "text-amber-600 dark:text-amber-400"
                                                    : "text-emerald-600 dark:text-emerald-400"
                                                    }`}>
                                                    {sub.days_remaining}d
                                                </span>
                                            ) : (
                                                <span className="text-sm text-[var(--color-muted-foreground)]">—</span>
                                            )}
                                        </TableCell>

                                        {/* Price */}
                                        <TableCell className="text-sm font-medium text-[var(--color-foreground)]">
                                            {formatCurrency(Number(sub.price))}
                                            <span className="text-xs text-[var(--color-muted-foreground)]">/mo</span>
                                        </TableCell>

                                        {/* Auto renew */}
                                        <TableCell>
                                            <Badge variant={sub.auto_renew ? "success" : "muted"}>
                                                {sub.auto_renew ? "On" : "Off"}
                                            </Badge>
                                        </TableCell>

                                        {/* Actions */}
                                        <TableCell className="text-right">
                                            <div className="flex items-center justify-end gap-1.5">
                                                <Button
                                                    variant="outline"
                                                    size="xs"
                                                    icon={<RotateCcw className="h-3.5 w-3.5" />}
                                                    onClick={() => setRenewId(sub.id)}
                                                >
                                                    Renew
                                                </Button>
                                                {sub.status === "ACTIVE" && (
                                                    <Button
                                                        variant="ghost"
                                                        size="xs"
                                                        onClick={() => handleSuspend(sub.id, sub.user_name ?? "user")}
                                                    >
                                                        Suspend
                                                    </Button>
                                                )}
                                            </div>
                                        </TableCell>
                                    </TableRow>
                                );
                            })
                    }
                </TableBody>
            </Table>

            {/* Renew Modal */}
            <Modal
                open={!!renewId}
                onClose={() => setRenewId(null)}
                title="Renew Subscription"
                description={renewTarget
                    ? `Extend access for ${renewTarget.user_name}`
                    : ""}
                footer={
                    <>
                        <Button variant="outline" onClick={() => setRenewId(null)}>Cancel</Button>
                        <Button
                            loading={renewMutation.isPending}
                            onClick={handleRenew}
                            icon={<RotateCcw className="h-4 w-4" />}
                        >
                            {renewMutation.isPending ? "Processing…" : "Confirm Renewal"}
                        </Button>
                    </>
                }
            >
                {renewTarget && (
                    <div className="space-y-4">
                        <div
                            className="rounded-lg border p-3 text-sm"
                            style={{
                                backgroundColor: "var(--color-muted)",
                                borderColor: "var(--color-border)",
                            }}
                        >
                            <div className="grid grid-cols-2 gap-2 text-xs">
                                <div>
                                    <p className="text-[var(--color-muted-foreground)]">Current Plan</p>
                                    <p className="font-semibold text-[var(--color-foreground)]">{renewTarget.plan_name}</p>
                                </div>
                                <div>
                                    <p className="text-[var(--color-muted-foreground)]">Expires</p>
                                    <p className={`font-semibold ${renewTarget.status === "EXPIRED"
                                        ? "text-red-500"
                                        : "text-[var(--color-foreground)]"
                                        }`}>
                                        {formatDate(renewTarget.valid_until)}
                                    </p>
                                </div>
                                <div>
                                    <p className="text-[var(--color-muted-foreground)]">Price</p>
                                    <p className="font-semibold text-[var(--color-foreground)]">
                                        {formatCurrency(Number(renewTarget.price))}/mo
                                    </p>
                                </div>
                                <div>
                                    <p className="text-[var(--color-muted-foreground)]">Status</p>
                                    <Badge variant={SUBSCRIPTION_STATUS[renewTarget.status].variant}>
                                        {renewTarget.status}
                                    </Badge>
                                </div>
                            </div>
                        </div>

                        <Select
                            label="Extend by"
                            options={EXTEND_OPTIONS}
                            value={extendDays}
                            onChange={(e) => setExtendDays(e.target.value)}
                        />

                        <div
                            className="rounded-lg border p-3 text-xs"
                            style={{
                                backgroundColor: "var(--color-info-subtle)",
                                borderColor: "var(--color-info-border)",
                            }}
                        >
                            <p className="text-[var(--color-muted-foreground)]">
                                New expiry will be set to{" "}
                                <strong className="text-[var(--color-foreground)]">
                                    {formatDate(
                                        new Date(
                                            new Date(renewTarget.valid_until).getTime() +
                                            parseInt(extendDays) * 86400_000
                                        ).toISOString()
                                    )}
                                </strong>{" "}
                                and the Windows account will be re-enabled if suspended.
                            </p>
                        </div>
                    </div>
                )}
            </Modal>
        </div>
    );
}
