"use client";

import { use, useState } from "react";
import Link from "next/link";
import {
    ArrowLeft, RotateCcw, Ban,
    Calendar, CreditCard, Clock,
    CheckCircle2, AlertTriangle,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Select } from "@/components/ui/Select";
import { Modal } from "@/components/ui/Modal";
import { Spinner } from "@/components/ui/Spinner";
import {
    Card, CardHeader, CardTitle,
    CardDescription, CardContent,
} from "@/components/ui/Card";
import {
    formatDate, formatCurrency, formatRelative,
    SUBSCRIPTION_STATUS, USER_STATUS,
} from "@/lib/utils";

// ─── Live data hooks ───────────────────────────────────────
import {
    useSubscription,
    useRenewSubscription,
    useCancelSubscription,
} from "@/lib/queries/useSubscriptions";
import { useUser } from "@/lib/queries/useUsers";

const EXTEND_OPTIONS = [
    { label: "30 days", value: "30" },
    { label: "60 days", value: "60" },
    { label: "90 days", value: "90" },
    { label: "180 days", value: "180" },
    { label: "365 days", value: "365" },
];

export default function SubscriptionDetailPage({
    params,
}: {
    params: Promise<{ id: string }>;
}) {
    const { id } = use(params);

    // ─── Fetch subscription ──────────────────────────────────
    const {
        data: sub,
        isLoading: subLoading,
        isError: subError,
    } = useSubscription(id);

    // ─── Fetch related user (once we have the sub) ──────────
    const {
        data: user,
        isLoading: userLoading,
    } = useUser(sub?.user);

    // ─── Mutations ──────────────────────────────────────────
    const renewMutation = useRenewSubscription();
    const cancelMutation = useCancelSubscription();

    // ─── Local UI state ─────────────────────────────────────
    const [renewOpen, setRenewOpen] = useState(false);
    const [extendDays, setExtendDays] = useState("30");

    // ─── Loading state ──────────────────────────────────────
    if (subLoading || userLoading) {
        return (
            <div className="flex flex-col items-center justify-center py-32">
                <Spinner size="lg" />
                <p className="mt-3 text-sm text-[var(--color-muted-foreground)]">
                    Loading subscription…
                </p>
            </div>
        );
    }

    // ─── Not found ──────────────────────────────────────────
    if (subError || !sub) {
        return (
            <div className="flex flex-col items-center justify-center py-32">
                <p className="text-lg font-semibold text-[var(--color-foreground)]">
                    Subscription not found
                </p>
                <Link href="/subscriptions" className="mt-3">
                    <Button variant="outline" size="sm">Back</Button>
                </Link>
            </div>
        );
    }

    const subCfg = SUBSCRIPTION_STATUS[sub.status];
    const userCfg = user ? USER_STATUS[user.status] : null;

    // ─── Handlers ───────────────────────────────────────────
    const handleRenew = async () => {
        try {
            await renewMutation.mutateAsync({
                id: sub.id,
                days: Number(extendDays),
            });
            setRenewOpen(false);
        } catch {
            /* toast handled in hook */
        }
    };

    const handleCancel = async () => {
        if (!confirm(`Cancel subscription for ${sub.user_name}?`)) return;
        try {
            await cancelMutation.mutateAsync(sub.id);
        } catch {
            /* toast handled */
        }
    };

    const newExpiry = formatDate(
        new Date(
            new Date(sub.valid_until).getTime() +
            parseInt(extendDays) * 86400_000
        ).toISOString()
    );

    // ─── Build timeline events ──────────────────────────────
    const timelineEvents: Array<{
        icon: typeof CheckCircle2;
        color: string;
        bg: string;
        label: string;
        detail: string;
        time: string;
    }> = [
            {
                icon: CheckCircle2,
                color: "text-emerald-500",
                bg: "bg-emerald-100 dark:bg-emerald-950/50",
                label: "Subscription Created",
                detail: `${sub.plan_name} plan activated`,
                time: formatDate(sub.created_at),
            },
            {
                icon: Calendar,
                color: "text-blue-500",
                bg: "bg-blue-100 dark:bg-blue-950/50",
                label: "Validity Period Started",
                detail: `Valid from ${formatDate(sub.valid_from)}`,
                time: formatDate(sub.valid_from),
            },
        ];

    if (sub.renewed_at) {
        timelineEvents.push({
            icon: RotateCcw,
            color: "text-purple-500",
            bg: "bg-purple-100 dark:bg-purple-950/50",
            label: "Subscription Renewed",
            detail: "Validity extended",
            time: formatDate(sub.renewed_at),
        });
    }

    if (sub.status === "EXPIRED") {
        timelineEvents.push({
            icon: AlertTriangle,
            color: "text-red-500",
            bg: "bg-red-100 dark:bg-red-950/50",
            label: "Subscription Expired",
            detail: "User account automatically suspended",
            time: formatDate(sub.valid_until),
        });
    }

    return (
        <div className="max-w-3xl space-y-5">

            {/* Header */}
            <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                    <Link href="/subscriptions">
                        <Button variant="ghost" size="sm">
                            <ArrowLeft className="h-4 w-4" />
                        </Button>
                    </Link>
                    <div>
                        <div className="flex items-center gap-2">
                            <h2 className="text-xl font-bold text-[var(--color-foreground)]">
                                {sub.user_name ?? "—"} — {sub.plan_name}
                            </h2>
                            <Badge variant={subCfg.variant} dot>{subCfg.label}</Badge>
                        </div>
                        <p className="text-sm text-[var(--color-muted-foreground)]">
                            Subscription #{sub.id.slice(0, 8)}…
                        </p>
                    </div>
                </div>
                <div className="flex gap-2">
                    <Button
                        variant="outline"
                        size="sm"
                        icon={<RotateCcw className="h-4 w-4" />}
                        onClick={() => setRenewOpen(true)}
                    >
                        Renew
                    </Button>
                    {sub.status === "ACTIVE" && (
                        <Button
                            variant="danger"
                            size="sm"
                            icon={<Ban className="h-4 w-4" />}
                            loading={cancelMutation.isPending}
                            onClick={handleCancel}
                        >
                            Cancel
                        </Button>
                    )}
                </div>
            </div>

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">

                {/* Subscription details */}
                <Card>
                    <CardHeader>
                        <CardTitle>Subscription Details</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-3">
                        {[
                            { icon: CreditCard, label: "Plan", value: sub.plan_name },
                            { icon: CreditCard, label: "Price", value: `${formatCurrency(Number(sub.price))}/mo` },
                            { icon: Calendar, label: "Valid From", value: formatDate(sub.valid_from) },
                            { icon: Calendar, label: "Valid Until", value: formatDate(sub.valid_until) },
                            {
                                icon: Clock, label: "Days Left",
                                value: sub.status === "EXPIRED" ? "Expired" : `${sub.days_remaining} days`
                            },
                            { icon: Calendar, label: "Created", value: formatDate(sub.created_at) },
                        ].map(({ icon: Ic, label, value }) => (
                            <div
                                key={label}
                                className="flex items-center justify-between py-1.5 border-b border-[var(--color-border)] last:border-0"
                            >
                                <div className="flex items-center gap-2 text-xs text-[var(--color-muted-foreground)]">
                                    <Ic className="h-3.5 w-3.5" />
                                    {label}
                                </div>
                                <span className="text-sm font-medium text-[var(--color-foreground)]">
                                    {value}
                                </span>
                            </div>
                        ))}

                        <div className="flex items-center justify-between py-1.5">
                            <span className="text-xs text-[var(--color-muted-foreground)]">
                                Auto Renew
                            </span>
                            <Badge variant={sub.auto_renew ? "success" : "muted"}>
                                {sub.auto_renew ? "Enabled" : "Disabled"}
                            </Badge>
                        </div>

                        {sub.renewed_at && (
                            <div className="flex items-center justify-between py-1.5">
                                <span className="text-xs text-[var(--color-muted-foreground)]">
                                    Last Renewed
                                </span>
                                <span className="text-sm text-[var(--color-foreground)]">
                                    {formatRelative(sub.renewed_at)}
                                </span>
                            </div>
                        )}
                    </CardContent>
                </Card>

                {/* User summary */}
                <Card>
                    <CardHeader>
                        <CardTitle>User Account</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-3">
                        {user ? (
                            <>
                                <div className="flex items-center gap-3 mb-4">
                                    <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[var(--color-accent)] text-lg font-bold text-[var(--color-primary)]">
                                        {(user.full_name || user.username).charAt(0)}
                                    </div>
                                    <div>
                                        <p className="font-semibold text-[var(--color-foreground)]">
                                            {user.full_name}
                                        </p>
                                        <p className="text-xs text-[var(--color-muted-foreground)]">
                                            {user.email}
                                        </p>
                                    </div>
                                </div>

                                {[
                                    {
                                        label: "Account Status",
                                        badge: userCfg
                                            ? <Badge variant={userCfg.variant} dot>{userCfg.label}</Badge>
                                            : null,
                                    },
                                    {
                                        label: "Windows Account",
                                        value: user.windows_username,
                                        mono: true,
                                    },
                                    {
                                        label: "RDP Access",
                                        badge: <Badge variant={user.privileges?.rdp_access ? "success" : "danger"}>
                                            {user.privileges?.rdp_access ? "Granted" : "Revoked"}
                                        </Badge>,
                                    },
                                ].map(({ label, value, mono, badge }) => (
                                    <div
                                        key={label}
                                        className="flex items-center justify-between py-1.5 border-b border-[var(--color-border)] last:border-0"
                                    >
                                        <span className="text-xs text-[var(--color-muted-foreground)]">
                                            {label}
                                        </span>
                                        {badge ?? (
                                            <span
                                                className={`text-sm text-[var(--color-foreground)] ${mono
                                                    ? "font-mono bg-[var(--color-muted)] px-1.5 py-0.5 rounded text-xs"
                                                    : "font-medium"
                                                    }`}
                                            >
                                                {value}
                                            </span>
                                        )}
                                    </div>
                                ))}

                                <Link href={`/users/${user.id}`}>
                                    <Button variant="outline" size="sm" className="w-full mt-2">
                                        View Full Profile
                                    </Button>
                                </Link>
                            </>
                        ) : (
                            <p className="py-6 text-center text-sm text-[var(--color-muted-foreground)]">
                                User details unavailable
                            </p>
                        )}
                    </CardContent>
                </Card>

                {/* Status timeline */}
                <Card className="lg:col-span-2">
                    <CardHeader>
                        <CardTitle>Status Timeline</CardTitle>
                        <CardDescription>Subscription lifecycle events</CardDescription>
                    </CardHeader>
                    <CardContent>
                        <div className="space-y-4">
                            {timelineEvents.map(({ icon: Ic, color, bg, label, detail, time }, i) => (
                                <div key={i} className="flex items-start gap-4">
                                    <div className="flex flex-col items-center">
                                        <div className={`flex h-8 w-8 items-center justify-center rounded-full ${bg}`}>
                                            <Ic className={`h-4 w-4 ${color}`} />
                                        </div>
                                        {i < timelineEvents.length - 1 && (
                                            <div className="w-px flex-1 bg-[var(--color-border)] min-h-[24px]" />
                                        )}
                                    </div>
                                    <div className="flex-1 pb-4">
                                        <p className="text-sm font-semibold text-[var(--color-foreground)]">
                                            {label}
                                        </p>
                                        <p className="text-xs text-[var(--color-muted-foreground)]">{detail}</p>
                                        <p className="text-[10px] text-[var(--color-muted-foreground)] mt-0.5">
                                            {time}
                                        </p>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </CardContent>
                </Card>
            </div>

            {/* Renew Modal */}
            <Modal
                open={renewOpen}
                onClose={() => setRenewOpen(false)}
                title="Renew Subscription"
                description={`Extend access for ${sub.user_name ?? "this user"}`}
                footer={
                    <>
                        <Button variant="outline" onClick={() => setRenewOpen(false)}>
                            Cancel
                        </Button>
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
                <div className="space-y-4">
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
                            New expiry:{" "}
                            <strong className="text-[var(--color-foreground)]">{newExpiry}</strong>
                            . Windows account will be re-enabled if suspended.
                        </p>
                    </div>
                </div>
            </Modal>
        </div>
    );
}
