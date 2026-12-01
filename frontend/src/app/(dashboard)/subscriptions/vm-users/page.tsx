"use client";

import { useState } from "react";
import Link from "next/link";
import { Server, UserX, UserCheck, PowerOff } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/Card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/Table";
import { ROUTES } from "@/lib/routes";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { userService } from "@/lib/api/userService";
import { subscriptionService } from "@/lib/api/subscriptionService";
import { useAuthStore } from "@/store/authStore";
import { toast } from "sonner";
import { formatDateTime } from "@/lib/utils";
import { PageGuard } from "@/components/rbac/PageGuard";
import { Privilege } from "@/lib/privileges";

export const dynamic = "force-dynamic";

function statusBadge(status: string) {
    const map: Record<string, string> = {
        ACTIVE: "bg-green-500/15 text-green-600 border border-green-500/30",
        EXPIRING_SOON: "bg-amber-500/15 text-amber-600 border border-amber-500/30",
        EXPIRED: "bg-red-500/15 text-red-600 border border-red-500/30",
        SUSPENDED: "bg-zinc-500/15 text-zinc-500 border border-zinc-500/30",
        PENDING: "bg-blue-500/15 text-blue-600 border border-blue-500/30",
    };
    return (
        <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold ${map[status] ?? "bg-zinc-100 text-zinc-500"}`}>
            {status.replace("_", " ")}
        </span>
    );
}

export default function VmUsersPage() {
    return (
        <PageGuard
            roles={["SUPER_ADMIN", "EMPLOYEE", "PARTNER", "RESELLER"]}
            privilege={Privilege.ASSIGN_VM_SERVER}
        >
            <VmUsersList />
        </PageGuard>
    );
}

function VmUsersList() {
    const qc = useQueryClient();
    const isSuperAdmin = useAuthStore((s) => s.hasRole("SUPER_ADMIN"));
    const [actionUserId, setActionUserId] = useState<string | null>(null);

    const { data: userData, isLoading } = useQuery({
        queryKey: ["vm-users"],
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        queryFn: () => userService.list({ subscription_type: "VM" } as any),
    });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const users: any[] = Array.isArray(userData) ? userData : (userData as any)?.results || [];

    const suspendMutation = useMutation({
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        mutationFn: (id: string) => (userService as any).suspend(id),
        onSuccess: () => { toast.success("User suspended"); qc.invalidateQueries({ queryKey: ["vm-users"] }); },
        onError: () => toast.error("Failed to suspend user"),
        onSettled: () => setActionUserId(null),
    });

    const activateMutation = useMutation({
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        mutationFn: (id: string) => (userService as any).activate(id),
        onSuccess: () => { toast.success("User activated"); qc.invalidateQueries({ queryKey: ["vm-users"] }); },
        onError: () => toast.error("Failed to activate user"),
        onSettled: () => setActionUserId(null),
    });

    return (
        <div className="space-y-5">
            <div className="flex items-center justify-between gap-4">
                <div>
                    <h2 className="text-xl font-bold text-[var(--color-foreground)] flex items-center gap-2">
                        <Server className="h-5 w-5 text-blue-500" /> VM User/Machine
                    </h2>
                    <p className="text-sm text-[var(--color-muted-foreground)]">
                        Full server subscriptions — RDP access, no storage quota
                    </p>
                </div>
                <Link href={ROUTES.SUBSCRIPTIONS.VM_ASSIGN}>
                    <Button>Assign VM User</Button>
                </Link>
            </div>

            <Card>
                <CardHeader>
                    <CardTitle className="text-base">Assigned VM User/Machine</CardTitle>
                    <CardDescription>
                        Users with full Windows server access via RDP.
                    </CardDescription>
                </CardHeader>
                <CardContent className="p-0">
                    {isLoading ? (
                        <div className="py-12 text-center text-sm text-[var(--color-muted-foreground)] animate-pulse">
                            Loading VM users…
                        </div>
                    ) : users.length === 0 ? (
                        <div className="py-12 text-center text-sm text-[var(--color-muted-foreground)]">
                            No VM User/Machine assignments yet. Use{" "}
                            <Link href={ROUTES.SUBSCRIPTIONS.VM_ASSIGN} className="underline underline-offset-2">
                                Assign VM User
                            </Link>{" "}
                            to get started.
                        </div>
                    ) : (
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>User</TableHead>
                                    <TableHead>Windows Username</TableHead>
                                    <TableHead>Server</TableHead>
                                    <TableHead>Status</TableHead>
                                    <TableHead>Valid Until</TableHead>
                                    {isSuperAdmin && <TableHead className="text-right">Actions</TableHead>}
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                                {users.map((u: any) => (
                                    <TableRow key={u.id}>
                                        <TableCell>
                                            <div>
                                                <p className="font-medium text-sm text-[var(--color-foreground)]">
                                                    {u.full_name || u.username}
                                                </p>
                                                <p className="text-xs text-[var(--color-muted-foreground)]">{u.email}</p>
                                            </div>
                                        </TableCell>
                                        <TableCell className="text-sm font-mono">
                                            {u.windows_username || "—"}
                                        </TableCell>
                                        <TableCell className="text-sm">
                                            {u.subscription?.server_name || u.server_name || "—"}
                                        </TableCell>
                                        <TableCell>{statusBadge(u.status || "ACTIVE")}</TableCell>
                                        <TableCell className="text-sm text-[var(--color-muted-foreground)]">
                                            {u.subscription?.valid_until
                                                ? formatDateTime(u.subscription.valid_until)
                                                : "—"}
                                        </TableCell>
                                        {isSuperAdmin && (
                                            <TableCell className="text-right">
                                                <div className="flex items-center justify-end gap-2">
                                                    {u.status !== "SUSPENDED" && u.status !== "DISABLED" ? (
                                                        <Button
                                                            variant="outline"
                                                            size="sm"
                                                            loading={actionUserId === u.id && suspendMutation.isPending}
                                                            icon={<UserX className="h-3.5 w-3.5" />}
                                                            onClick={() => {
                                                                setActionUserId(u.id);
                                                                suspendMutation.mutate(u.id);
                                                            }}
                                                        >
                                                            Suspend
                                                        </Button>
                                                    ) : (
                                                        <Button
                                                            variant="outline"
                                                            size="sm"
                                                            loading={actionUserId === u.id && activateMutation.isPending}
                                                            icon={<UserCheck className="h-3.5 w-3.5" />}
                                                            onClick={() => {
                                                                setActionUserId(u.id);
                                                                activateMutation.mutate(u.id);
                                                            }}
                                                        >
                                                            Activate
                                                        </Button>
                                                    )}
                                                    <Link href={`${ROUTES.USERS}/${u.id}`}>
                                                        <Button variant="ghost" size="sm" icon={<PowerOff className="h-3.5 w-3.5" />}>
                                                            Details
                                                        </Button>
                                                    </Link>
                                                </div>
                                            </TableCell>
                                        )}
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    )}
                </CardContent>
            </Card>
        </div>
    );
}
