"use client";

import {
    Activity, CalendarDays, CheckCircle2, Cloud, Cpu, HardDrive,
    KeyRound, LockKeyhole, Monitor, Server, ShieldAlert,
} from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Skeleton } from "@/components/ui/Spinner";
import { cloudDashboardService } from "@/lib/api";
import { formatCurrency, formatDate } from "@/lib/utils";
import { useAuthStore } from "@/store/authStore";

function display(value: number | null | undefined, suffix = "") {
    return value == null ? "Not allocated" : `${value}${suffix}`;
}

export function CloudUserDashboard() {
    const username = useAuthStore((state) => state.user?.username);
    const { data, isLoading, isError, refetch, isFetching } = useQuery({
        queryKey: ["cloud-user-dashboard"],
        queryFn: cloudDashboardService.get,
        staleTime: 15_000,
        refetchInterval: 30_000,
        retry: 1,
    });

    if (isLoading) {
        return <div className="space-y-5">{["h-24", "h-44", "h-72"].map((height) => <Skeleton key={height} className={`${height} w-full rounded-2xl`} />)}</div>;
    }

    if (isError || !data) {
        return (
            <Card>
                <CardContent className="flex flex-col items-center gap-3 py-16 text-center">
                    <ShieldAlert className="h-9 w-9 text-amber-500" />
                    <h2 className="text-lg font-semibold text-[var(--color-foreground)]">Your server dashboard is unavailable</h2>
                    <p className="max-w-md text-sm text-[var(--color-muted-foreground)]">We could not load your account and allocated server details. Refresh to try again or contact support if the problem continues.</p>
                    <button type="button" onClick={() => void refetch()} className="rounded-lg border border-[var(--color-border)] px-4 py-2 text-sm font-semibold text-[var(--color-foreground)] hover:bg-[var(--color-muted)]">Try again</button>
                </CardContent>
            </Card>
        );
    }

    const { user, server, access, resources, subscription } = data;
    const serviceType = user.subscription_type === "RENTAL" ? "Rental service" : "VM service";
    const endDate = subscription?.valid_until || user.end_date;

    return (
        <div className="space-y-5 sm:space-y-6">
            <section className="flex flex-col gap-4 rounded-2xl border border-[var(--color-border)] bg-[var(--color-card)] p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between sm:p-6">
                <div className="min-w-0">
                    <div className="mb-2 flex flex-wrap items-center gap-2">
                        <Badge variant={user.status === "ACTIVE" ? "success" : user.status === "EXPIRED" ? "warning" : "muted"} dot>{user.status}</Badge>
                        <Badge variant="info">{serviceType}</Badge>
                    </div>
                    <h2 className="text-2xl font-bold tracking-tight text-[var(--color-foreground)]">Welcome, {user.first_name || username}</h2>
                    <p className="mt-1 text-sm text-[var(--color-muted-foreground)]">Your account, subscription, access details, and allocated server health.</p>
                </div>
                <button type="button" onClick={() => void refetch()} disabled={isFetching} className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg border border-[var(--color-border)] px-3 py-2 text-sm font-semibold text-[var(--color-foreground)] hover:bg-[var(--color-muted)] disabled:opacity-60">
                    <Activity className={`h-4 w-4 ${isFetching ? "animate-pulse" : ""}`} /> Refresh status
                </button>
            </section>

            <section className="grid grid-cols-1 gap-4 xl:grid-cols-3">
                <Card className="xl:col-span-2">
                    <CardHeader className="flex flex-row items-center justify-between gap-3 border-b border-[var(--color-border)] bg-[var(--color-muted)]/20">
                        <div>
                            <CardTitle>Your resource allocation</CardTitle>
                            <p className="mt-1 text-xs text-[var(--color-muted-foreground)]">{server ? server.name : "No server assigned"}{server?.os_version ? ` · ${server.os_version}` : ""}</p>
                        </div>
                        {server && <Badge variant={server.online ? "success" : "danger"} dot>{server.online ? "Online" : "Offline"}</Badge>}
                    </CardHeader>
                    <CardContent className="space-y-4 p-4 sm:p-5">
                        {!server && <p className="text-sm text-[var(--color-muted-foreground)]">A server has not been assigned to your account yet.</p>}
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                            <QuotaItem icon={Cpu} label="CPU allocation" value={display(resources.cpu_cores, " cores")} usage="Per-account CPU usage is not reported." />
                            <QuotaItem icon={Cloud} label="Memory limit" value={display(resources.ram_limit_gb, " GB")} usage="Per-account memory usage is not reported." />
                            <QuotaItem
                                icon={HardDrive}
                                label="Storage quota"
                                value={
                                    user.subscription_type === "VM" && (!resources.storage_quota_gb || resources.storage_quota_gb <= 0)
                                        ? "Full Server"
                                        : display(resources.storage_quota_gb, " GB")
                                }
                                usage="Per-account storage usage is not reported."
                            />
                            <QuotaItem
                                icon={Monitor}
                                label="Maximum connections"
                                value={
                                    user.subscription_type === "VM" && (!resources.max_connections || resources.max_connections <= 0)
                                        ? "Unlimited"
                                        : display(resources.max_connections)
                                }
                                usage={access.rdp_access ? "Remote Desktop is enabled for your account." : "Remote Desktop is not enabled for your account."}
                            />
                        </div>
                        <p className="rounded-lg border border-[var(--color-border)] bg-[var(--color-muted)]/20 p-3 text-xs text-[var(--color-muted-foreground)]">
                            Usage figures are shown only when the Windows agent reports account-level measurements. Host-wide readings are not displayed as your personal usage.
                        </p>
                    </CardContent>
                </Card>

                <Card>
                    <CardHeader className="border-b border-[var(--color-border)] bg-[var(--color-muted)]/20"><CardTitle>Subscription</CardTitle></CardHeader>
                    <CardContent className="space-y-4 p-4 sm:p-5">
                        <Detail label="Plan" value={subscription?.plan_name || serviceType} />
                        <Detail label="Status" value={subscription?.status || user.status} />
                        <Detail label="Price" value={subscription ? `${formatCurrency(Number(subscription.price))}/mo` : "—"} />
                        <Detail label="Started" value={subscription?.valid_from ? formatDate(subscription.valid_from) : user.start_date ? formatDate(user.start_date) : "—"} />
                        <Detail label="Renewal / expiry" value={endDate ? formatDate(endDate) : "No expiry date"} />
                        <Detail label="Days remaining" value={subscription ? String(subscription.days_remaining) : "—"} />
                    </CardContent>
                </Card>
            </section>

            <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                <Card>
                    <CardHeader className="border-b border-[var(--color-border)] bg-[var(--color-muted)]/20"><CardTitle>Windows access</CardTitle></CardHeader>
                    <CardContent className="space-y-4 p-4 sm:p-5">
                        <Detail icon={KeyRound} label="Windows username" value={access.windows_username} />
                        <Detail icon={Monitor} label="Remote Desktop" value={access.rdp_access ? "Enabled" : "Not enabled"} />
                        {server?.connection_host && <Detail icon={Server} label="Connection host" value={server.connection_host} />}
                        <Detail icon={HardDrive} label="Assigned drive" value={access.assigned_drive} />
                        <Detail icon={LockKeyhole} label="C: drive access" value={access.block_main_drive ? "Restricted" : "Allowed by account policy"} />
                        <Detail icon={LockKeyhole} label="Control Panel" value={access.block_control_panel ? "Restricted" : "Available by account policy"} />
                        {!access.rdp_access && <p className="rounded-lg border border-amber-500/30 bg-amber-500/5 p-3 text-xs text-[var(--color-muted-foreground)]">Remote Desktop is not enabled for this account. Contact your service provider if you need access.</p>}
                    </CardContent>
                </Card>

                <Card>
                    <CardHeader className="border-b border-[var(--color-border)] bg-[var(--color-muted)]/20"><CardTitle>Account details</CardTitle></CardHeader>
                    <CardContent className="space-y-4 p-4 sm:p-5">
                        <Detail label="CloudPanel username" value={user.username} />
                        <Detail label="Name" value={user.full_name || `${user.first_name} ${user.last_name}`.trim()} />
                        <Detail label="Email" value={user.email} />
                        <Detail icon={CalendarDays} label="Service start" value={user.start_date ? formatDate(user.start_date) : "—"} />
                        <Detail icon={CalendarDays} label="Service end" value={user.end_date ? formatDate(user.end_date) : "—"} />
                        <p className="flex items-start gap-2 rounded-lg border border-[var(--color-border)] bg-[var(--color-muted)]/30 p-3 text-xs text-[var(--color-muted-foreground)]">
                            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" /> Your passwords are private and are never displayed in this dashboard.
                        </p>
                    </CardContent>
                </Card>
            </section>
        </div>
    );
}

function QuotaItem({ icon: Icon, label, value, usage }: { icon: React.ElementType; label: string; value: string; usage: string }) {
    return (
        <div className="flex min-w-0 items-start gap-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-card)] p-4">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-500/10 text-blue-500"><Icon className="h-4 w-4" /></div>
            <div className="min-w-0">
                <p className="text-xs text-[var(--color-muted-foreground)]">{label}</p>
                <p className="mt-1 text-lg font-bold text-[var(--color-foreground)]">{value}</p>
                <p className="mt-1 text-xs text-[var(--color-muted-foreground)]">{usage}</p>
            </div>
        </div>
    );
}

function Detail({ icon: Icon, label, value }: { icon?: React.ElementType; label: string; value: string }) {
    return <div className="flex items-start justify-between gap-4 border-b border-[var(--color-border)]/70 pb-3 last:border-0 last:pb-0"> <span className="flex min-w-0 items-center gap-2 text-xs text-[var(--color-muted-foreground)]">{Icon && <Icon className="h-3.5 w-3.5 shrink-0" />}{label}</span><span className="max-w-[60%] break-words text-right text-sm font-medium text-[var(--color-foreground)]">{value || "—"}</span></div>;
}

