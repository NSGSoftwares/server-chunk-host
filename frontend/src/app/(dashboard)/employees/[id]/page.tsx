"use client";

import { use } from "react";
import Link from "next/link";
import { ArrowLeft, Pencil, Shield, Clock, Mail, User } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Skeleton } from "@/components/ui/Spinner";
import { formatDate, formatRelative } from "@/lib/utils";
import { useEmployee } from "@/lib/queries/useRbac";
import { ROUTES } from "@/lib/routes";

export default function EmployeeViewPage({
    params,
}: {
    params: Promise<{ id: string }>;
}) {
    const { id } = use(params);
    const { data: user, isLoading } = useEmployee(id);

    if (isLoading) {
        return (
            <div className="space-y-5 p-4 md:p-0">
                <Skeleton className="h-10 w-1/3" />
                <Skeleton className="h-40 w-full" />
            </div>
        );
    }

    if (!user) {
        return (
            <div className="flex flex-col items-center justify-center py-32 px-4 text-center">
                <p className="text-lg font-semibold text-[var(--color-foreground)]">Employee not found</p>
                <Link href={ROUTES.EMPLOYEES} className="mt-4">
                    <Button variant="outline">Back to Employees</Button>
                </Link>
            </div>
        );
    }

    return (
        <div className="max-w-3xl space-y-5 px-2 sm:px-0">
            {/* Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                    <Link href={ROUTES.EMPLOYEES}>
                        <Button variant="ghost" size="sm" className="hidden sm:flex">
                            <ArrowLeft className="h-4 w-4" />
                        </Button>
                    </Link>
                    <div className="flex items-center gap-3">
                        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[var(--color-accent)] text-lg font-bold text-[var(--color-primary)]">
                            {user.username.charAt(0).toUpperCase()}
                        </div>
                        <div>
                            <div className="flex items-center gap-2">
                                <h2 className="text-xl font-bold text-[var(--color-foreground)] break-all">
                                    {user.username}
                                </h2>
                                <Badge variant={user.is_active ? "success" : "muted"} dot className="shrink-0">
                                    {user.is_active ? "Active" : "Disabled"}
                                </Badge>
                            </div>
                            <p className="text-sm text-[var(--color-muted-foreground)] break-all">
                                {user.email}
                            </p>
                        </div>
                    </div>
                </div>

                <div className="flex items-center gap-2 w-full sm:w-auto">
                    <Link href={ROUTES.EMPLOYEES_EDIT(user.id)} className="flex-1 sm:flex-none">
                        <Button variant="outline" size="sm" icon={<Pencil className="h-4 w-4" />} className="w-full">
                            Edit
                        </Button>
                    </Link>
                    <Link href={ROUTES.EMPLOYEES_PRIVILEGES(user.id)} className="flex-1 sm:flex-none">
                        <Button size="sm" icon={<Shield className="h-4 w-4" />} className="w-full">
                            Privileges
                        </Button>
                    </Link>
                </div>
            </div>

            {/* Content Grid */}
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {/* Account Details */}
                <Card>
                    <CardHeader>
                        <CardTitle className="text-base flex items-center gap-2">
                            <User className="h-4 w-4 text-[var(--color-primary)]" />
                            Account Details
                        </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-3">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between py-2 border-b border-[var(--color-border)] gap-1 sm:gap-0">
                            <span className="text-xs text-[var(--color-muted-foreground)]">Username</span>
                            <span className="text-sm font-medium text-[var(--color-foreground)] break-all">{user.username}</span>
                        </div>
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between py-2 border-b border-[var(--color-border)] gap-1 sm:gap-0">
                            <span className="text-xs text-[var(--color-muted-foreground)] flex items-center gap-1"><Mail className="h-3 w-3" /> Email</span>
                            <span className="text-sm font-medium text-[var(--color-foreground)] break-all">{user.email}</span>
                        </div>
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between py-2 border-b border-[var(--color-border)] gap-1 sm:gap-0">
                            <span className="text-xs text-[var(--color-muted-foreground)]">Employer Type</span>
                            <Badge variant="info">
                                {user.employer_type}
                                {user.parent_partner_name ? ` — ${user.parent_partner_name}` : ""}
                                {user.parent_reseller_name ? ` — ${user.parent_reseller_name}` : ""}
                            </Badge>
                        </div>
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between py-2 gap-1 sm:gap-0">
                            <span className="text-xs text-[var(--color-muted-foreground)]">Status</span>
                            <Badge variant={user.is_active ? "success" : "danger"}>
                                {user.is_active ? "Active" : "Suspended"}
                            </Badge>
                        </div>
                    </CardContent>
                </Card>

                {/* System Info */}
                <Card>
                    <CardHeader>
                        <CardTitle className="text-base flex items-center gap-2">
                            <Clock className="h-4 w-4 text-[var(--color-primary)]" />
                            System Info
                        </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-3">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between py-2 border-b border-[var(--color-border)] gap-1 sm:gap-0">
                            <span className="text-xs text-[var(--color-muted-foreground)]">Created</span>
                            <span className="text-sm font-medium text-[var(--color-foreground)]">{formatDate(user.date_joined)}</span>
                        </div>
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between py-2 border-b border-[var(--color-border)] gap-1 sm:gap-0">
                            <span className="text-xs text-[var(--color-muted-foreground)]">Last Login</span>
                            <span className="text-sm font-medium text-[var(--color-foreground)]">
                                {user.last_login ? formatRelative(user.last_login) : "Never logged in"}
                            </span>
                        </div>
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between py-2 gap-1 sm:gap-0">
                            <span className="text-xs text-[var(--color-muted-foreground)]">Assigned Privileges</span>
                            <Badge variant="info">{user.privileges?.length ?? 0} total</Badge>
                        </div>
                    </CardContent>
                </Card>
            </div>
        </div>
    );
}
