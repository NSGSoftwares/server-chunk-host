"use client";

import { use } from "react";
import Link from "next/link";
import {
    ArrowLeft, Building, Mail, Phone,
    Users, Handshake, Calendar, User,
    Pencil, Shield, MapPin, FileText,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Spinner } from "@/components/ui/Spinner";
import {
    Card, CardHeader, CardTitle,
    CardDescription, CardContent,
} from "@/components/ui/Card";
import { formatDate, formatRelative } from "@/lib/utils";
import { usePartner, useResellers } from "@/lib/queries/useRbac";
import { useUsers } from "@/lib/queries/useUsers";
import { Can } from "@/components/rbac/Can";
import { Privilege } from "@/lib/privileges";

export default function PartnerDetailPage({
    params,
}: {
    params: Promise<{ id: string }>;
}) {
    const { id } = use(params);

    const { data: partner, isLoading } = usePartner(id);
    const { data: resellers, isLoading: rsLoad } = useResellers({ page: 1 });
    const { data: users, isLoading: usLoad } = useUsers({ page_size: 100 });

    const partnerResellers = (resellers?.results ?? []).filter(
        (r) => r.partner === id
    );
    const partnerUsers = (users?.results ?? []).filter(
        (u) => u.owner_partner === id
    );

    if (isLoading) {
        return (
            <div className="flex flex-col items-center justify-center py-32">
                <Spinner size="lg" />
                <p className="mt-3 text-sm text-[var(--color-muted-foreground)]">
                    Loading partner details…
                </p>
            </div>
        );
    }

    if (!partner) {
        return (
            <div className="flex flex-col items-center justify-center py-32 px-4 text-center">
                <p className="text-lg font-semibold text-[var(--color-foreground)]">
                    Partner not found
                </p>
                <Link href="/partners" className="mt-4">
                    <Button variant="outline">Back to Partners</Button>
                </Link>
            </div>
        );
    }

    // Build address string from location fields
    const addressParts = [
        partner.locality,
        partner.district,
        partner.state,
        partner.country,
    ].filter(Boolean);
    const fullAddress = addressParts.join(", ") || "—";

    return (
        <div className="max-w-4xl space-y-5 px-2 sm:px-0">
            {/* Header Area */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                    <Link href="/partners">
                        <Button variant="ghost" size="sm" className="hidden sm:flex">
                            <ArrowLeft className="h-4 w-4" />
                        </Button>
                    </Link>
                    <div className="flex items-center gap-3 min-w-0">
                        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-blue-100 dark:bg-blue-950/50">
                            <Building className="h-6 w-6 text-blue-600 dark:text-blue-400" />
                        </div>
                        <div className="min-w-0">
                            <div className="flex items-center gap-2">
                                <h2 className="text-xl font-bold text-[var(--color-foreground)] truncate">
                                    {partner.name}
                                </h2>
                                <Badge variant={partner.status === "ACTIVE" ? "success" : "warning"} dot className="shrink-0">
                                    {partner.status}
                                </Badge>
                                <Badge variant="info" className="shrink-0">
                                    {partner.badge || "BASE"}
                                </Badge>
                            </div>
                            <p className="text-sm text-[var(--color-muted-foreground)] truncate">
                                {partner.company_name || partner.email}
                            </p>
                        </div>
                    </div>
                </div>

                {/* Action Buttons */}
                <div className="flex items-center gap-2 w-full sm:w-auto shrink-0">
                    <Can privilege={[Privilege.UPDATE_ALL_PARTNERS, Privilege.UPDATE_OWN_PARTNERS]}>
                        <Link href={`/partners/${partner.id}/edit`} className="flex-1 sm:flex-none">
                            <Button variant="outline" size="sm" icon={<Pencil className="h-4 w-4" />} className="w-full">
                                Edit
                            </Button>
                        </Link>
                    </Can>
                    <Can privilege={Privilege.MANAGE_PARTNER_PRIVILEGES}>
                        <Link href={`/partners/${partner.id}/privileges`} className="flex-1 sm:flex-none">
                            <Button size="sm" icon={<Shield className="h-4 w-4" />} className="w-full">
                                Privileges
                            </Button>
                        </Link>
                    </Can>
                </div>
            </div>

            {/* Summary stats */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {[
                    {
                        label: "Resellers", value: partner.resellers_count ?? 0,
                        icon: Handshake, color: "text-purple-600", bg: "bg-purple-100 dark:bg-purple-950/50"
                    },
                    {
                        label: "Server Users", value: partner.users_count ?? 0,
                        icon: Users, color: "text-emerald-600", bg: "bg-emerald-100 dark:bg-emerald-950/50"
                    },
                    {
                        label: "Member Since", value: formatDate(partner.created_at),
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
                            { icon: User, label: "Contact Name", value: partner.name },
                            { icon: Building, label: "Company", value: partner.company_name || "—" },
                            { icon: Mail, label: "Email", value: partner.email },
                            { icon: Phone, label: "WhatsApp / Phone", value: partner.phone || "—" },
                            { icon: MapPin, label: "Address", value: fullAddress },
                            { icon: FileText, label: "GST No.", value: partner.gst_no || "—" },
                            { icon: Calendar, label: "Created", value: formatRelative(partner.created_at) },
                            { icon: Calendar, label: "Last Updated", value: formatRelative(partner.updated_at) },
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
                        <CardDescription>Credentials used to sign into the panel</CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-3">
                        <div className="flex items-center justify-between py-2 border-b border-[var(--color-border)]">
                            <span className="text-xs text-[var(--color-muted-foreground)]">Username</span>
                            <code className="rounded bg-[var(--color-muted)] px-1.5 py-0.5 text-xs font-mono text-[var(--color-foreground)]">
                                {partner.account_username || "—"}
                            </code>
                        </div>
                        <div className="flex items-center justify-between py-2 border-b border-[var(--color-border)]">
                            <span className="text-xs text-[var(--color-muted-foreground)]">Role</span>
                            <Badge variant="info">PARTNER</Badge>
                        </div>
                        <div className="flex items-center justify-between py-2 border-b border-[var(--color-border)]">
                            <span className="text-xs text-[var(--color-muted-foreground)]">Badge Tier</span>
                            <Badge variant="warning">{partner.badge || "BASE"}</Badge>
                        </div>
                        <div className="flex items-center justify-between py-2">
                            <span className="text-xs text-[var(--color-muted-foreground)]">Status</span>
                            <Badge variant={partner.status === "ACTIVE" ? "success" : "warning"} dot>
                                {partner.status}
                            </Badge>
                        </div>
                        {partner.notes && (
                            <div className="mt-3 rounded-lg border border-[var(--color-border)] bg-[var(--color-muted)] p-3">
                                <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--color-muted-foreground)] mb-1">
                                    Admin Notes
                                </p>
                                <p className="text-xs text-[var(--color-foreground)] break-words">{partner.notes}</p>
                            </div>
                        )}
                    </CardContent>
                </Card>

                {/* Resellers */}
                <Card className="lg:col-span-2">
                    <CardHeader>
                        <div className="flex items-center justify-between">
                            <CardTitle className="text-base">Resellers under this Partner</CardTitle>
                            <Badge variant="muted">{partnerResellers.length}</Badge>
                        </div>
                    </CardHeader>
                    <CardContent>
                        {rsLoad ? (
                            <div className="flex justify-center py-6"><Spinner /></div>
                        ) : partnerResellers.length === 0 ? (
                            <p className="py-6 text-center text-sm text-[var(--color-muted-foreground)]">
                                No resellers yet
                            </p>
                        ) : (
                            <div className="space-y-2">
                                {partnerResellers.map((r) => (
                                    <Link key={r.id} href={`/resellers/${r.id}`}>
                                        <div className="flex flex-col sm:flex-row sm:items-center justify-between rounded-lg border border-[var(--color-border)] p-3 hover:bg-[var(--color-muted)] transition-colors cursor-pointer gap-3 sm:gap-0">
                                            <div className="flex items-center gap-3 min-w-0">
                                                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-purple-100 dark:bg-purple-950/50">
                                                    <Handshake className="h-4 w-4 text-purple-600 dark:text-purple-400" />
                                                </div>
                                                <div className="min-w-0">
                                                    <p className="text-sm font-medium text-[var(--color-foreground)] truncate">
                                                        {r.name}
                                                    </p>
                                                    <p className="text-xs text-[var(--color-muted-foreground)] truncate">
                                                        {r.company_name || r.email}
                                                    </p>
                                                </div>
                                            </div>
                                            <div className="flex items-center gap-2 self-end sm:self-auto">
                                                <Badge variant="muted">{r.users_count ?? 0} users</Badge>
                                                <Badge variant={r.status === "ACTIVE" ? "success" : "warning"}>
                                                    {r.status}
                                                </Badge>
                                            </div>
                                        </div>
                                    </Link>
                                ))}
                            </div>
                        )}
                    </CardContent>
                </Card>

                {/* Direct Server Users */}
                <Card className="lg:col-span-2">
                    <CardHeader>
                        <div className="flex items-center justify-between">
                            <CardTitle className="text-base">Direct Server Users</CardTitle>
                            <Badge variant="muted">{partnerUsers.length}</Badge>
                        </div>
                        <CardDescription>
                            Users created directly by this partner (not through a reseller)
                        </CardDescription>
                    </CardHeader>
                    <CardContent>
                        {usLoad ? (
                            <div className="flex justify-center py-6"><Spinner /></div>
                        ) : partnerUsers.length === 0 ? (
                            <p className="py-6 text-center text-sm text-[var(--color-muted-foreground)]">
                                No direct users
                            </p>
                        ) : (
                            <div className="space-y-2">
                                {partnerUsers.slice(0, 10).map((u) => (
                                    <Link key={u.id} href={`/users/${u.id}`}>
                                        <div className="flex items-center justify-between rounded-lg border border-[var(--color-border)] p-3 hover:bg-[var(--color-muted)] transition-colors cursor-pointer">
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
                                            <Badge variant={u.status === "ACTIVE" ? "success" : "warning"} dot>
                                                {u.status}
                                            </Badge>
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
