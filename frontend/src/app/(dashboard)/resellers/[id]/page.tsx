"use client";

import { use } from "react";
import Link from "next/link";
import {
    ArrowLeft, Handshake, Mail, Phone,
    Users, Calendar, User, Building,
    Pencil, MapPin, FileText,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Spinner } from "@/components/ui/Spinner";
import {
    Card, CardHeader, CardTitle,
    CardDescription, CardContent,
} from "@/components/ui/Card";
import { formatDate, formatRelative } from "@/lib/utils";
import { useReseller } from "@/lib/queries/useRbac";
import { useUsers } from "@/lib/queries/useUsers";
import { Can } from "@/components/rbac/Can";
import { Privilege, PartnerPrivilege } from "@/lib/privileges";

export default function ResellerDetailPage({
    params,
}: {
    params: Promise<{ id: string }>;
}) {
    const { id } = use(params);

    const { data: reseller, isLoading } = useReseller(id);
    const { data: users, isLoading: usLoad } = useUsers({ page_size: 100 });

    const resellerUsers = (users?.results ?? []).filter(
        (u) => u.owner_reseller === id
    );

    if (isLoading) {
        return (
            <div className="flex flex-col items-center justify-center py-32">
                <Spinner size="lg" />
                <p className="mt-3 text-sm text-[var(--color-muted-foreground)]">
                    Loading reseller…
                </p>
            </div>
        );
    }

    if (!reseller) {
        return (
            <div className="flex flex-col items-center justify-center py-32 px-4 text-center">
                <p className="text-lg font-semibold text-[var(--color-foreground)]">
                    Reseller not found
                </p>
                <Link href="/resellers" className="mt-4">
                    <Button variant="outline">Back to Resellers</Button>
                </Link>
            </div>
        );
    }

    const addressParts = [
        reseller.locality,
        reseller.district,
        reseller.state,
        reseller.country,
    ].filter(Boolean);
    const fullAddress = addressParts.join(", ") || "—";

    return (
        <div className="max-w-4xl space-y-5 px-2 sm:px-0 pb-10">
            {/* Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                    <Link href="/resellers">
                        <Button variant="ghost" size="sm" className="hidden sm:flex">
                            <ArrowLeft className="h-4 w-4" />
                        </Button>
                    </Link>
                    <div className="flex items-center gap-3 min-w-0">
                        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-purple-100 dark:bg-purple-950/50">
                            <Handshake className="h-6 w-6 text-purple-600 dark:text-purple-400" />
                        </div>
                        <div className="min-w-0">
                            <div className="flex items-center gap-2">
                                <h2 className="text-xl font-bold text-[var(--color-foreground)] truncate">
                                    {reseller.name}
                                </h2>
                                <Badge variant={reseller.status === "ACTIVE" ? "success" : "warning"} dot className="shrink-0">
                                    {reseller.status}
                                </Badge>
                            </div>
                            <p className="text-sm text-[var(--color-muted-foreground)] truncate">
                                Reseller under{" "}
                                <Link href={`/partners/${reseller.partner}`}
                                    className="text-[var(--color-primary)] hover:underline font-medium">
                                    {reseller.partner_name}
                                </Link>
                            </p>
                        </div>
                    </div>
                </div>

                <div className="flex items-center gap-2 w-full sm:w-auto shrink-0">
                    <Can privilege={[Privilege.UPDATE_ALL_RESELLERS, Privilege.UPDATE_OWN_RESELLERS]} partnerPrivilege={PartnerPrivilege.PARTNER_UPDATE_RESELLER}>
                        <Link href={`/resellers/${reseller.id}/edit`} className="flex-1 sm:flex-none">
                            <Button variant="outline" size="sm" icon={<Pencil className="h-4 w-4" />} className="w-full">
                                Edit Profile
                            </Button>
                        </Link>
                    </Can>
                    <Link href={`/users?reseller=${reseller.id}`} className="flex-1 sm:flex-none">
                        <Button size="sm" icon={<Users className="h-4 w-4" />} className="w-full">
                            View Customers
                        </Button>
                    </Link>
                </div>
            </div>

            {/* Summary Stats */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {[
                    {
                        label: "Server Users", value: reseller.users_count ?? 0,
                        icon: Users, color: "text-emerald-600", bg: "bg-emerald-100 dark:bg-emerald-950/50"
                    },
                    {
                        label: "Member Since", value: formatDate(reseller.created_at),
                        icon: Calendar, color: "text-blue-600", bg: "bg-blue-100 dark:bg-blue-950/50"
                    },
                ].map(({ label, value, icon: Ic, color, bg }) => (
                    <div key={label} className="flex items-center gap-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-card)] p-4">
                        <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${bg}`}>
                            <Ic className={`h-5 w-5 ${color}`} />
                        </div>
                        <div className="min-w-0">
                            <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--color-muted-foreground)] truncate">
                                {label}
                            </p>
                            <p className={`text-sm font-bold ${color} truncate`}>{value}</p>
                        </div>
                    </div>
                ))}
            </div>

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                {/* Contact Info */}
                <Card>
                    <CardHeader>
                        <CardTitle className="text-base">Contact Information</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-3">
                        {[
                            { icon: User, label: "Contact Name", value: reseller.name },
                            { icon: Building, label: "Company", value: reseller.company_name || "—" },
                            { icon: Mail, label: "Email", value: reseller.email },
                            { icon: Phone, label: "WhatsApp / Phone", value: reseller.phone || "—" },
                            { icon: MapPin, label: "Address", value: fullAddress },
                            { icon: FileText, label: "GST No.", value: reseller.gst_no || "—" },
                            { icon: Calendar, label: "Created", value: formatRelative(reseller.created_at) },
                            { icon: Calendar, label: "Last Updated", value: formatRelative(reseller.updated_at) },
                        ].map(({ icon: Ic, label, value }) => (
                            <div
                                key={label}
                                className="flex flex-col sm:flex-row sm:items-center justify-between py-2 border-b border-[var(--color-border)] last:border-0 gap-1 sm:gap-0"
                            >
                                <div className="flex items-center gap-2 text-xs text-[var(--color-muted-foreground)]">
                                    <Ic className="h-3.5 w-3.5" />
                                    {label}
                                </div>
                                <span className="text-sm font-medium text-[var(--color-foreground)] break-all sm:text-right">
                                    {value}
                                </span>
                            </div>
                        ))}
                    </CardContent>
                </Card>

                {/* Login Account */}
                <Card>
                    <CardHeader>
                        <CardTitle className="text-base">Login Account</CardTitle>
                        <CardDescription>Credentials & hierarchy</CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-3">
                        <div className="flex items-center justify-between py-2 border-b border-[var(--color-border)]">
                            <span className="text-xs text-[var(--color-muted-foreground)]">Username</span>
                            <code className="rounded bg-[var(--color-muted)] px-1.5 py-0.5 text-xs font-mono text-[var(--color-foreground)]">
                                {reseller.account_username || "—"}
                            </code>
                        </div>
                        <div className="flex items-center justify-between py-2 border-b border-[var(--color-border)]">
                            <span className="text-xs text-[var(--color-muted-foreground)]">Role</span>
                            <Badge variant="info">RESELLER</Badge>
                        </div>
                        <div className="flex items-center justify-between py-2 border-b border-[var(--color-border)]">
                            <span className="text-xs text-[var(--color-muted-foreground)]">Parent Partner</span>
                            <Link href={`/partners/${reseller.partner}`}>
                                <Badge variant="muted" className="hover:bg-[var(--color-primary)] hover:text-[var(--color-primary-foreground)] transition-colors cursor-pointer">
                                    {reseller.partner_name}
                                </Badge>
                            </Link>
                        </div>
                        <div className="flex items-center justify-between py-2">
                            <span className="text-xs text-[var(--color-muted-foreground)]">Status</span>
                            <Badge variant={reseller.status === "ACTIVE" ? "success" : "warning"} dot>
                                {reseller.status}
                            </Badge>
                        </div>
                        {reseller.notes && (
                            <div className="mt-3 rounded-lg border border-[var(--color-border)] bg-[var(--color-muted)] p-3">
                                <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--color-muted-foreground)] mb-1">
                                    Admin Notes
                                </p>
                                <p className="text-xs text-[var(--color-foreground)] break-words">{reseller.notes}</p>
                            </div>
                        )}
                    </CardContent>
                </Card>

                {/* Users list */}
                <Card className="lg:col-span-2">
                    <CardHeader>
                        <div className="flex items-center justify-between">
                            <CardTitle className="text-base">Customers (Server Users)</CardTitle>
                            <Badge variant="muted">{resellerUsers.length}</Badge>
                        </div>
                    </CardHeader>
                    <CardContent>
                        {usLoad ? (
                            <div className="flex justify-center py-6"><Spinner /></div>
                        ) : resellerUsers.length === 0 ? (
                            <p className="py-6 text-center text-sm text-[var(--color-muted-foreground)]">
                                No customers registered yet
                            </p>
                        ) : (
                            <div className="space-y-2">
                                {resellerUsers.map((u) => (
                                    <Link key={u.id} href={`/users/${u.id}`}>
                                        <div className="flex flex-col sm:flex-row sm:items-center justify-between rounded-lg border border-[var(--color-border)] p-3 hover:bg-[var(--color-muted)] transition-colors cursor-pointer gap-2 sm:gap-0">
                                            <div className="flex items-center gap-3 min-w-0">
                                                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--color-accent)] text-xs font-semibold text-[var(--color-primary)]">
                                                    {(u.full_name || u.username).charAt(0)}
                                                </div>
                                                <div className="min-w-0">
                                                    <p className="text-sm font-medium text-[var(--color-foreground)] truncate">
                                                        {u.full_name}
                                                    </p>
                                                    <p className="text-xs text-[var(--color-muted-foreground)] font-mono truncate">
                                                        {u.windows_username}
                                                    </p>
                                                </div>
                                            </div>
                                            <div className="self-end sm:self-auto">
                                                <Badge variant={u.status === "ACTIVE" ? "success" : "warning"} dot>
                                                    {u.status}
                                                </Badge>
                                            </div>
                                        </div>
                                    </Link>
                                ))}
                            </div>
                        )}
                    </CardContent>
                </Card>
            </div>
        </div>
    );
}
