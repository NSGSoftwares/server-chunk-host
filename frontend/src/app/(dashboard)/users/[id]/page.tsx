"use client";

import { use, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
    ArrowLeft, Edit2, Trash2,
    Monitor, HardDrive, Cpu,
    Calendar, CreditCard, Shield,
    Users, Clock, UserCheck, UserX,
    Loader2, Server, Cloud,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/Card";
import { UserStatusBadge } from "@/components/users/UserStatusBadge";
import {
    formatDate, formatRelative,
    formatBytes, formatCurrency,
    SUBSCRIPTION_STATUS, COMMAND_STATUS, COMMAND_LABELS,
} from "@/lib/utils";
import { getErrorMessage } from "@/lib/api/client";
import { userService } from "@/lib/api/userService";
import { commandService } from "@/lib/api/commandService";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ROUTES } from "@/lib/routes";

export default function UserDetailPage({
    params,
}: {
    params: Promise<{ id: string }>;
}) {
    const { id } = use(params);
    const router = useRouter();
    const qc = useQueryClient();
    const [isUpdating, setIsUpdating] = useState(false);

    // ─── Fetch User Data via React Query ───────────────────
    const { data: user, isLoading: userLoading, isError } = useQuery({
        queryKey: ["user", id],
        queryFn: () => userService.get(id),
        retry: 1,
    });

    // ─── Fetch Command History via React Query ─────────────
    const { data: cmdsRes } = useQuery({
        queryKey: ["commands", "user", user?.username],
        queryFn: () => commandService.list({ search: user?.username }),
        enabled: !!user?.username,
    });

    const cmds = cmdsRes?.results ?? [];

    // ─── Status Actions ────────────────────────────────────
    const handleStatusToggle = async (action: "suspend" | "activate") => {
        if (!user) return;
        setIsUpdating(true);
        try {
            if (action === "suspend") {
                await userService.suspend(id);
                toast.success(`${user.username} has been suspended`);
            } else {
                await userService.activate(id);
                toast.success(`${user.username} has been activated`);
            }
            qc.invalidateQueries({ queryKey: ["user", id] });
        } catch (err) {
            toast.error(getErrorMessage(err) || `Failed to ${action} user`);
        } finally {
            setIsUpdating(false);
        }
    };

    const handleDelete = async () => {
        if (!user) return;
        const displayName = user.full_name || user.username;
        if (!confirm(`Are you sure you want to permanently delete ${displayName}?`)) return;

        setIsUpdating(true);
        try {
            await userService.remove(id);
            toast.success(`Deleted ${displayName}`);
            router.push(ROUTES.USERS);
        } catch (err) {
            toast.error(getErrorMessage(err) || "Failed to delete user");
            setIsUpdating(false);
        }
    };

    if (userLoading) {
        return (
            <div className="flex flex-col items-center justify-center py-32 space-y-3">
                <Loader2 className="h-8 w-8 animate-spin text-[var(--color-primary)]" />
                <p className="text-sm text-[var(--color-muted-foreground)]">Loading user data...</p>
            </div>
        );
    }

    if (isError || !user) {
        return (
            <div className="flex flex-col items-center justify-center py-32 space-y-3">
                <p className="text-lg font-semibold text-[var(--color-foreground)]">User not found</p>
                <Link href={ROUTES.USERS}>
                    <Button variant="outline" size="sm">Back to Users</Button>
                </Link>
            </div>
        );
    }

    const sub = user.subscription;
    const priv = user.privileges;
    const subStatusKey = sub?.status as keyof typeof SUBSCRIPTION_STATUS;
    const subConfig = sub && subStatusKey in SUBSCRIPTION_STATUS ? SUBSCRIPTION_STATUS[subStatusKey] : null;

    const displayName = user.full_name || user.username;
    const targetServerDisplay = user.target_server_name || user.server_name || "—";

    return (
        <div className="space-y-5 max-w-4xl pb-10">
            {/* Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                    <Link href={ROUTES.USERS}>
                        <Button variant="ghost" size="sm">
                            <ArrowLeft className="h-4 w-4" />
                        </Button>
                    </Link>
                    <div className="flex items-center gap-3">
                        <div className="flex h-10 w-10 sm:h-12 sm:w-12 items-center justify-center rounded-full bg-[var(--color-accent)] text-base sm:text-lg font-bold text-[var(--color-primary)]">
                            {displayName.charAt(0).toUpperCase()}
                        </div>
                        <div>
                            <div className="flex flex-wrap items-center gap-2">
                                <h2 className="text-lg sm:text-xl font-bold text-[var(--color-foreground)]">
                                    {displayName}
                                </h2>
                                <UserStatusBadge status={user.status} />
                            </div>
                            <p className="text-xs sm:text-sm text-[var(--color-muted-foreground)] truncate max-w-[200px] sm:max-w-none">
                                {user.email}
                            </p>
                        </div>
                    </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <Link href={`/users/${id}/edit`}>
                        <Button variant="outline" size="sm" disabled={isUpdating} icon={<Edit2 className="h-4 w-4" />}>
                            Edit
                        </Button>
                    </Link>
                    {user.status === "ACTIVE" ? (
                        <Button
                            variant="outline"
                            size="sm"
                            disabled={isUpdating}
                            icon={<UserX className="h-4 w-4" />}
                            onClick={() => handleStatusToggle("suspend")}
                        >
                            Suspend
                        </Button>
                    ) : user.status === "SUSPENDED" ? (
                        <Button
                            size="sm"
                            disabled={isUpdating}
                            icon={<UserCheck className="h-4 w-4" />}
                            onClick={() => handleStatusToggle("activate")}
                        >
                            Activate
                        </Button>
                    ) : null}
                    <Button
                        variant="danger"
                        size="sm"
                        disabled={isUpdating}
                        icon={<Trash2 className="h-4 w-4" />}
                        onClick={handleDelete}
                    >
                        Delete
                    </Button>
                </div>
            </div>

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                {/* Account info */}
                <Card>
                    <CardHeader>
                        <CardTitle className="text-base">Account Information</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-3">
                        {[
                            { label: "Login Username", value: user.username },
                            { label: "Windows Account", value: user.windows_username, mono: true },
                            { label: "Email", value: user.email },
                            { label: "Phone", value: user.phone || `${user.phone_country_code || "+91"} ${user.phone_number || ""}`.trim() || "—" },
                            { label: "Target Server", value: targetServerDisplay },
                            { label: "Subscription Type", value: user.subscription_type || "—" },
                            { label: "Partner Assignment", value: user.owner_partner_name || "Direct / unassigned" },
                            { label: "Reseller Assignment", value: user.owner_reseller_name || "—" },
                            { label: "Employee Assignment", value: user.assigned_employee_name || "—" },
                            { label: "Partner Tier", value: user.owner_partner_badge || "BASE" },
                            { label: "Status", value: null, badge: <UserStatusBadge status={user.status} /> },
                            { label: "Created", value: formatDate(user.created_at) },
                            { label: "Last Updated", value: user.updated_at ? formatRelative(user.updated_at) : "—" },
                            { label: "Notes", value: user.notes || "—" },
                        ].map(({ label, value, mono, badge }) => (
                            <div
                                key={label}
                                className="flex items-center justify-between py-1.5 border-b border-[var(--color-border)] last:border-0"
                            >
                                <span className="text-xs text-[var(--color-muted-foreground)]">{label}</span>
                                {badge ?? (
                                    <span
                                        className={`text-sm text-[var(--color-foreground)] ${mono
                                            ? "font-mono bg-[var(--color-muted)] px-1.5 py-0.5 rounded text-xs"
                                            : "font-medium"
                                            }`}
                                    >
                                        {value || "—"}
                                    </span>
                                )}
                            </div>
                        ))}
                    </CardContent>
                </Card>

                {/* Subscription */}
                <Card>
                    <CardHeader>
                        <div className="flex items-center justify-between">
                            <CardTitle className="text-base flex items-center gap-2">
                                {user.subscription_type === "VM" ? <Server className="h-4 w-4 text-blue-500" /> : <Cloud className="h-4 w-4 text-purple-500" />}
                                Subscription
                            </CardTitle>
                            {subConfig && (
                                <Badge variant={subConfig.variant} dot>
                                    {subConfig.label}
                                </Badge>
                            )}
                        </div>
                    </CardHeader>
                    <CardContent className="space-y-3">
                        {sub ? (
                            <>
                                {[
                                    { icon: CreditCard, label: "Plan", value: sub.plan_name || user.subscription_type || "—" },
                                    {
                                        icon: CreditCard,
                                        label: "Price",
                                        value: `${formatCurrency(Number(sub.price || user.subscription_amount) || 0)}/mo`,
                                    },
                                    { icon: Calendar, label: "Valid From", value: sub.valid_from ? formatDate(sub.valid_from) : user.start_date ? formatDate(user.start_date) : "—" },
                                    { icon: Calendar, label: "Valid Until", value: sub.valid_until ? formatDate(sub.valid_until) : user.end_date ? formatDate(user.end_date) : "—" },
                                    { icon: Clock, label: "Days Left", value: `${sub.days_remaining ?? 0} days` },
                                ].map(({ icon: Ic, label, value }) => (
                                    <div
                                        key={label}
                                        className="flex items-center justify-between py-1.5 border-b border-[var(--color-border)] last:border-0"
                                    >
                                        <div className="flex items-center gap-2 text-xs text-[var(--color-muted-foreground)]">
                                            <Ic className="h-3.5 w-3.5" />
                                            {label}
                                        </div>
                                        <span className="text-sm font-medium text-[var(--color-foreground)]">{value}</span>
                                    </div>
                                ))}

                                <div className="flex items-center justify-between py-1.5">
                                    <span className="text-xs text-[var(--color-muted-foreground)]">Auto Renew</span>
                                    <Badge variant={sub.auto_renew ? "success" : "muted"}>
                                        {sub.auto_renew ? "Enabled" : "Disabled"}
                                    </Badge>
                                </div>

                                {sub.is_expiring_soon && (
                                    <div
                                        className="mt-2 rounded-lg border p-3 text-xs"
                                        style={{
                                            backgroundColor: "var(--color-warning-subtle)",
                                            borderColor: "var(--color-warning-border)",
                                        }}
                                    >
                                        <p className="font-semibold text-amber-600 dark:text-amber-400">
                                            ⚠ Expires in {sub.days_remaining} days
                                        </p>
                                        <p className="mt-0.5 text-[var(--color-muted-foreground)]">
                                            Consider renewing to avoid service interruption.
                                        </p>
                                    </div>
                                )}
                            </>
                        ) : (
                            <p className="py-6 text-center text-sm text-[var(--color-muted-foreground)]">
                                No active subscription found
                            </p>
                        )}
                    </CardContent>
                </Card>

                {/* Privileges & Resources */}
                <Card>
                    <CardHeader>
                        <CardTitle className="text-base">Privileges & Resources</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-3">
                        {user.subscription_type ? (
                            <>
                                {[
                                    {
                                        icon: Monitor,
                                        label: user.subscription_type === "RENTAL" ? "RDP Access (Rental policy)" : "RDP Access",
                                        badge: (
                                            <Badge variant={user.rdp_access ? "success" : "danger"}>
                                                {user.rdp_access ? "Granted" : user.subscription_type === "RENTAL" ? "Not granted" : "Revoked"}
                                            </Badge>
                                        ),
                                    },
                                    ...(user.subscription_type === "RENTAL" ? [
                                        { icon: HardDrive, label: "C: Drive", value: "Restricted" },
                                        { icon: Shield, label: "Control Panel", value: "Restricted" },
                                        { icon: Shield, label: "Windows Groups", value: "None assigned" },
                                    ] : []),
                                    { icon: HardDrive, label: "Storage Quota", value: user.storage_quota_gb ? formatBytes(user.storage_quota_gb) : "—" },
                                    { icon: Cpu, label: "RAM Limit", value: user.ram_limit_gb ? `${user.ram_limit_gb} GB` : "—" },
                                    { icon: Cpu, label: "CPU Cores", value: user.cpu_cores ? `${user.cpu_cores} Cores` : "—" },
                                    { icon: Users, label: "Max Connections", value: user.subscription_type === "VM" && !user.max_connections ? "Unlimited" : user.max_connections ? String(user.max_connections) : "—" },
                                ].map(({ icon: Ic, label, value, badge }) => (
                                    <div
                                        key={label}
                                        className="flex items-center justify-between py-1.5 border-b border-[var(--color-border)] last:border-0"
                                    >
                                        <div className="flex items-center gap-2 text-xs text-[var(--color-muted-foreground)]">
                                            <Ic className="h-3.5 w-3.5" />
                                            {label}
                                        </div>
                                        {badge ?? (
                                            <span className="text-sm font-medium text-[var(--color-foreground)]">{value}</span>
                                        )}
                                    </div>
                                ))}

                                <div className="pt-2">
                                    <p className="text-xs text-[var(--color-muted-foreground)] mb-2">
                                        <Shield className="inline h-3.5 w-3.5 mr-1" />
                                        Allowed Groups
                                    </p>
                                    <div className="flex flex-wrap gap-1.5">
                                        {(priv?.allowed_groups?.length ?? 0) === 0 ? (
                                            <span className="text-xs text-[var(--color-muted-foreground)]">No groups assigned</span>
                                        ) : (
                                            priv?.allowed_groups.map((g) => (
                                                <Badge key={g} variant="info" className="text-[10px]">{g}</Badge>
                                            ))
                                        )}
                                    </div>
                                </div>
                            </>
                        ) : (
                            <p className="py-6 text-center text-sm text-[var(--color-muted-foreground)]">
                                No privileges or resources configured
                            </p>
                        )}
                    </CardContent>
                </Card>

                {/* Command history */}
                <Card>
                    <CardHeader>
                        <div className="flex items-center justify-between">
                            <CardTitle className="text-base">Command History</CardTitle>
                            <Badge variant="muted">{cmds.length} total</Badge>
                        </div>
                    </CardHeader>
                    <CardContent className="space-y-2">
                        {cmds.length === 0 ? (
                            <p className="py-6 text-center text-sm text-[var(--color-muted-foreground)]">
                                No commands dispatched
                            </p>
                        ) : (
                            cmds.map((cmd) => {
                                const cmdStatusKey = cmd.status as keyof typeof COMMAND_STATUS;
                                const cmdTypeKey = cmd.command_type as keyof typeof COMMAND_LABELS;

                                const cfg = COMMAND_STATUS[cmdStatusKey] || {
                                    label: cmd.status,
                                    variant: "muted" as const,
                                    dot: "bg-gray-400",
                                };
                                const commandLabel = COMMAND_LABELS[cmdTypeKey] || cmd.command_type;

                                const resultMsg =
                                    cmd.result && typeof cmd.result === "object" && "message" in cmd.result && typeof cmd.result.message === "string"
                                        ? cmd.result.message
                                        : null;

                                return (
                                    <div
                                        key={cmd.id}
                                        className="flex items-start gap-3 rounded-lg border border-[var(--color-border)] p-3"
                                    >
                                        <span className={`mt-1 h-2 w-2 shrink-0 rounded-full ${cfg.dot}`} />
                                        <div className="flex-1 min-w-0">
                                            <div className="flex items-center gap-2">
                                                <code className="rounded bg-[var(--color-muted)] px-1.5 py-0.5 text-[10px] font-mono text-[var(--color-foreground)]">
                                                    {commandLabel}
                                                </code>
                                                <Badge variant={cfg.variant} className="text-[10px]">
                                                    {cfg.label}
                                                </Badge>
                                            </div>
                                            {cmd.error_message && (
                                                <p className="mt-1 truncate text-[10px] text-red-500">
                                                    {cmd.error_message}
                                                </p>
                                            )}
                                            {resultMsg && (
                                                <p className="mt-1 truncate text-[10px] text-emerald-600 dark:text-emerald-400">
                                                    {resultMsg}
                                                </p>
                                            )}
                                        </div>
                                        <span className="shrink-0 text-[10px] text-[var(--color-muted-foreground)]">
                                            {formatRelative(cmd.created_at)}
                                        </span>
                                    </div>
                                );
                            })
                        )}
                    </CardContent>
                </Card>
            </div>
        </div>
    );
}
