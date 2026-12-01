// src/app/(dashboard)/users/page.tsx
"use client";

import { useState } from "react";
import Link from "next/link";
import {
    Users, Search, Server, Cloud, Eye, Pencil, Ban, CheckCircle, KeyRound,
    UserPlus2, Clock, Trash2, AlertTriangle,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Badge } from "@/components/ui/Badge";
import { Skeleton } from "@/components/ui/Spinner";
import { Card, CardContent } from "@/components/ui/Card";
import { Modal } from "@/components/ui/Modal";
import {
    Table, TableHeader, TableBody,
    TableRow, TableHead, TableCell, TableEmpty,
} from "@/components/ui/Table";
import { formatDate } from "@/lib/utils";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { userService, getErrorMessage } from "@/lib/api";
import { toast } from "sonner";
import { Can } from "@/components/rbac/Can";
import { Privilege, PartnerPrivilege } from "@/lib/privileges";
import { PageGuard } from "@/components/rbac/PageGuard";
import { useAuthStore } from "@/store/authStore";

type FilterType = "ALL" | "VM" | "RENTAL";
type StatusFilter = "ALL" | "ACTIVE" | "EXPIRED" | "SUSPENDED";

export default function UsersDirectoryPage() {
    const [search, setSearch] = useState("");
    const [type, setType] = useState<FilterType>("ALL");
    const [statusF, setStatusF] = useState<StatusFilter>("ALL");
    const [busyId, setBusyId] = useState<string | null>(null);
    const [purgeTarget, setPurgeTarget] = useState<{ id: string; name: string } | null>(null);
    const [confirmText, setConfirmText] = useState("");

    const qc = useQueryClient();
    const role = useAuthStore((s) => s.user?.role);

    // ── Directory: excludes PENDING (they live in /users/pending) ──
    const { data, isLoading } = useQuery({
        queryKey: ["users", "directory", search, type, statusF],
        queryFn: () =>
            userService.list({
                search: search || undefined,
                status: statusF !== "ALL" ? statusF : undefined,
                exclude_status: statusF === "ALL" ? "PENDING" : undefined,
            }),
    });

    // ── Pending badge count ──
    const { data: pendingData } = useQuery({
        queryKey: ["users", "pending-count"],
        queryFn: () => userService.list({ status: "PENDING", page_size: 1 }),
    });

    const pendingCount =
        pendingData?.count ?? (Array.isArray(pendingData) ? pendingData.length : 0);

    // ── Rows normalization ──
    let rows = Array.isArray(data) ? data : (data?.results ?? []);
    if (type !== "ALL") {
        rows = rows.filter(
            (u: any) => u.subscription_type === type || u.subscription?.type === type
        );
    }
    // Never leak PENDING into directory
    rows = rows.filter((u: any) => u.status !== "PENDING");

    const invalidate = () => qc.invalidateQueries({ queryKey: ["users"] });

    const suspend = async (id: string) => {
        setBusyId(id);
        try {
            await userService.suspend(id);
            toast.success("User suspended");
            invalidate();
        } catch (err) {
            toast.error(getErrorMessage(err) || "Failed to suspend");
        } finally {
            setBusyId(null);
        }
    };

    const activate = async (id: string) => {
        setBusyId(id);
        try {
            await userService.activate(id);
            toast.success("User activated");
            invalidate();
        } catch (err) {
            toast.error(getErrorMessage(err) || "Failed to activate");
        } finally {
            setBusyId(null);
        }
    };

    // ── Permanent delete (destroy = purge on backend) ──
    const purgeUser = async () => {
        if (!purgeTarget) return;
        if (confirmText !== purgeTarget.name) {
            toast.error("Confirmation text does not match the user's name");
            return;
        }
        setBusyId(purgeTarget.id);
        try {
            await userService.remove(purgeTarget.id);
            toast.success(`"${purgeTarget.name}" permanently deleted`);
            invalidate();
            setPurgeTarget(null);
            setConfirmText("");
        } catch (err) {
            toast.error(getErrorMessage(err) || "Failed to delete user");
        } finally {
            setBusyId(null);
        }
    };

    const statusVariant = (s: string): "success" | "muted" | "warning" => {
        if (s === "ACTIVE") return "success";
        if (s === "SUSPENDED") return "warning";
        return "muted";
    };

    return (
        <PageGuard
            privilege={[Privilege.VIEW_ALL_CLOUD_USERS, Privilege.VIEW_OWN_CLOUD_USERS]}
            partnerPrivilege={PartnerPrivilege.PARTNER_VIEW_ALL_USERS}
            roles={["SUPER_ADMIN", "EMPLOYEE", "PARTNER", "RESELLER"]}
            allowReseller
        >
            <div className="space-y-5">
                {/* ── Header ── */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div>
                        <h2 className="text-xl font-bold text-[var(--color-foreground)] flex items-center gap-2">
                            <Users className="h-5 w-5" /> User Directory
                        </h2>
                        <p className="text-sm text-[var(--color-muted-foreground)]">
                            {role === "PARTNER" || role === "RESELLER"
                                ? "Customers in your hierarchy only"
                                : "Approved users across VM and Rental subscriptions"}
                        </p>
                    </div>

                    <div className="flex flex-wrap gap-2">
                        <Can
                            privilege={[Privilege.VIEW_ALL_CLOUD_USERS, Privilege.VIEW_OWN_CLOUD_USERS]}
                            partnerPrivilege={PartnerPrivilege.PARTNER_VIEW_ALL_USERS}
                            roles={["SUPER_ADMIN", "EMPLOYEE", "PARTNER", "RESELLER"]}
                        >
                            <Link href="/users/pending">
                                <Button
                                    size="sm"
                                    variant="outline"
                                    icon={<Clock className="h-4 w-4 text-amber-500" />}
                                >
                                    Pending Users
                                    {pendingCount > 0 && (
                                        <Badge variant="warning" size="sm" className="ml-2">
                                            {pendingCount}
                                        </Badge>
                                    )}
                                </Button>
                            </Link>
                        </Can>

                        <Can
                            privilege={[Privilege.ASSIGN_VM_SERVER, Privilege.ASSIGN_RENTAL_SERVER]}
                            partnerPrivilege={[PartnerPrivilege.PARTNER_ASSIGN_VM, PartnerPrivilege.PARTNER_ASSIGN_RENTAL]}
                            roles={["SUPER_ADMIN", "EMPLOYEE", "PARTNER", "RESELLER"]}
                            allowReseller
                        >
                            <Link href="/users/create">
                                <Button size="sm" icon={<UserPlus2 className="h-4 w-4" />}>
                                    Create User
                                </Button>
                            </Link>
                        </Can>
                    </div>
                </div>

                {/* ── Filters ── */}
                <div className="flex flex-col sm:flex-row gap-3 items-start sm:items-center flex-wrap">
                    <div className="flex gap-1 rounded-lg border border-[var(--color-border)] p-1 bg-[var(--color-card)]">
                        {(["ALL", "VM", "RENTAL"] as const).map((t) => (
                            <button
                                key={t}
                                type="button"
                                onClick={() => setType(t)}
                                className={`text-xs px-3 py-1.5 rounded-md font-medium transition-colors ${type === t
                                    ? "bg-[var(--color-primary)] text-[var(--color-primary-foreground)]"
                                    : "text-[var(--color-muted-foreground)] hover:bg-[var(--color-muted)]"
                                    }`}
                            >
                                {t === "ALL" ? "All" : t === "VM" ? "VM" : "Rental"}
                            </button>
                        ))}
                    </div>

                    <div className="flex gap-1 rounded-lg border border-[var(--color-border)] p-1 bg-[var(--color-card)]">
                        {(["ALL", "ACTIVE", "EXPIRED", "SUSPENDED"] as const).map((s) => (
                            <button
                                key={s}
                                type="button"
                                onClick={() => setStatusF(s)}
                                className={`text-xs px-3 py-1.5 rounded-md font-medium transition-colors ${statusF === s
                                    ? "bg-[var(--color-primary)] text-[var(--color-primary-foreground)]"
                                    : "text-[var(--color-muted-foreground)] hover:bg-[var(--color-muted)]"
                                    }`}
                            >
                                {s === "ALL" ? "All Status" : s.charAt(0) + s.slice(1).toLowerCase()}
                            </button>
                        ))}
                    </div>
                </div>

                {/* ── Search ── */}
                <Card>
                    <CardContent className="py-3">
                        <Input
                            placeholder="Search users..."
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            leftIcon={<Search className="h-4 w-4" />}
                        />
                    </CardContent>
                </Card>

                {/* ── Table ── */}
                <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-card)] overflow-hidden">
                    <div className="overflow-x-auto">
                        <Table>
                            <TableHeader>
                                <TableRow className="bg-[var(--color-muted)]/50">
                                    <TableHead>User</TableHead>
                                    <TableHead className="hidden md:table-cell">Contact</TableHead>
                                    <TableHead>Type</TableHead>
                                    <TableHead>Status</TableHead>
                                    <TableHead className="hidden lg:table-cell">Owner</TableHead>
                                    <TableHead className="hidden sm:table-cell">Joined</TableHead>
                                    <TableHead className="text-right">Actions</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {isLoading ? (
                                    Array.from({ length: 4 }).map((_, i) => (
                                        <TableRow key={i}>
                                            <TableCell colSpan={7}>
                                                <Skeleton className="h-12 w-full" />
                                            </TableCell>
                                        </TableRow>
                                    ))
                                ) : rows.length === 0 ? (
                                    <TableEmpty message="No users match your filters." />
                                ) : (
                                    rows.map((u: any) => {
                                        const subType = u.subscription_type || u.subscription?.type || "VM";
                                        const busy = busyId === u.id;
                                        const displayName =
                                            u.full_name ||
                                            `${u.first_name ?? ""} ${u.last_name ?? ""}`.trim() ||
                                            u.username;

                                        return (
                                            <TableRow
                                                key={u.id}
                                                className="group hover:bg-[var(--color-muted)]/20"
                                            >
                                                <TableCell>
                                                    <div className="flex items-center gap-3">
                                                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full font-bold bg-[var(--color-accent)] text-[var(--color-primary)]">
                                                            {displayName?.charAt(0).toUpperCase() || "U"}
                                                        </div>
                                                        <div className="min-w-0">
                                                            <p className="font-medium truncate">
                                                                {displayName}
                                                            </p>
                                                            <p className="text-[10px] font-mono text-[var(--color-muted-foreground)]">
                                                                @{u.username}
                                                            </p>
                                                        </div>
                                                    </div>
                                                </TableCell>

                                                <TableCell className="hidden md:table-cell">
                                                    <p className="text-sm truncate">{u.email}</p>
                                                    <p className="text-xs text-[var(--color-muted-foreground)]">
                                                        {u.phone || "—"}
                                                    </p>
                                                </TableCell>

                                                <TableCell>
                                                    <Badge variant={subType === "VM" ? "info" : "warning"}>
                                                        {subType === "VM" ? (
                                                            <>
                                                                <Server className="h-3 w-3 mr-1 inline" /> VM
                                                            </>
                                                        ) : (
                                                            <>
                                                                <Cloud className="h-3 w-3 mr-1 inline" /> Rental
                                                            </>
                                                        )}
                                                    </Badge>
                                                </TableCell>

                                                <TableCell>
                                                    <Badge variant={statusVariant(u.status)} dot>
                                                        {u.status}
                                                    </Badge>
                                                </TableCell>

                                                <TableCell className="hidden lg:table-cell text-xs text-[var(--color-muted-foreground)]">
                                                    {u.owner_partner_name ||
                                                        u.owner_reseller_name ||
                                                        "Direct"}
                                                </TableCell>

                                                <TableCell className="hidden sm:table-cell text-xs text-[var(--color-muted-foreground)]">
                                                    {formatDate(u.created_at)}
                                                </TableCell>

                                                <TableCell className="text-right">
                                                    <div className="flex items-center justify-end gap-1.5 flex-wrap">
                                                        <Link href={`/users/${u.id}`}>
                                                            <Button
                                                                size="xs"
                                                                variant="outline"
                                                                icon={<Eye className="h-3.5 w-3.5" />}
                                                            >
                                                                View
                                                            </Button>
                                                        </Link>

                                                        <Can
                                                            privilege={[Privilege.UPDATE_ALL_CLOUD_USERS, Privilege.UPDATE_OWN_CLOUD_USERS]}
                                                            partnerPrivilege={PartnerPrivilege.PARTNER_UPDATE_USER}
                                                            roles={["SUPER_ADMIN", "EMPLOYEE", "PARTNER"]}
                                                        >
                                                            <Link href={`/users/${u.id}/edit`}>
                                                                <Button
                                                                    size="xs"
                                                                    variant="outline"
                                                                    icon={<Pencil className="h-3.5 w-3.5" />}
                                                                >
                                                                    Edit
                                                                </Button>
                                                            </Link>
                                                        </Can>

                                                        <Can
                                                            privilege={Privilege.SUSPEND_CLOUD_USER}
                                                            partnerPrivilege={PartnerPrivilege.PARTNER_SUSPEND_USER}
                                                            roles={["SUPER_ADMIN", "EMPLOYEE", "PARTNER"]}
                                                        >
                                                            {u.status === "ACTIVE" ? (
                                                                <Button
                                                                    size="xs"
                                                                    variant="outline"
                                                                    disabled={busy}
                                                                    onClick={() => suspend(u.id)}
                                                                    icon={<Ban className="h-3.5 w-3.5" />}
                                                                >
                                                                    Suspend
                                                                </Button>
                                                            ) : u.status === "SUSPENDED" ? (
                                                                <Button
                                                                    size="xs"
                                                                    variant="outline"
                                                                    disabled={busy}
                                                                    onClick={() => activate(u.id)}
                                                                    icon={<CheckCircle className="h-3.5 w-3.5" />}
                                                                >
                                                                    Activate
                                                                </Button>
                                                            ) : null}
                                                        </Can>

                                                        <Can
                                                            privilege={Privilege.RESET_USER_PASSWORD}
                                                            partnerPrivilege={PartnerPrivilege.PARTNER_RESET_PASSWORD}
                                                            roles={["SUPER_ADMIN", "EMPLOYEE", "PARTNER"]}
                                                        >
                                                            <Link href={`/users/${u.id}?action=reset-password`}>
                                                                <Button
                                                                    size="xs"
                                                                    variant="ghost"
                                                                    icon={<KeyRound className="h-3.5 w-3.5" />}
                                                                    title="Reset password"
                                                                />
                                                            </Link>
                                                        </Can>

                                                        <Can
                                                            privilege={Privilege.RENEW_SUBSCRIPTION}
                                                            partnerPrivilege={PartnerPrivilege.PARTNER_RENEW_SUBSCRIPTION}
                                                            roles={["SUPER_ADMIN", "EMPLOYEE", "PARTNER", "RESELLER"]}
                                                        >
                                                            {u.subscription?.id && (
                                                                <Link href={`/subscriptions/${u.subscription.id}`}>
                                                                    <Button size="xs" variant="outline">
                                                                        Renew
                                                                    </Button>
                                                                </Link>
                                                            )}
                                                        </Can>

                                                        <Can
                                                            privilege={[Privilege.DELETE_ALL_CLOUD_USERS, Privilege.DELETE_OWN_CLOUD_USERS]}
                                                            partnerPrivilege={PartnerPrivilege.PARTNER_DELETE_USER}
                                                            roles={["SUPER_ADMIN", "EMPLOYEE", "PARTNER"]}
                                                        >
                                                            <Button
                                                                size="xs"
                                                                variant="ghost"
                                                                disabled={busy}
                                                                onClick={() =>
                                                                    setPurgeTarget({ id: u.id, name: displayName })
                                                                }
                                                                icon={<Trash2 className="h-3.5 w-3.5 text-red-500" />}
                                                                title="Delete permanently"
                                                            />
                                                        </Can>
                                                    </div>
                                                </TableCell>
                                            </TableRow>
                                        );
                                    })
                                )}
                            </TableBody>
                        </Table>
                    </div>
                </div>
            </div>

            {/* ── Purge Confirmation Modal ── */}
            {purgeTarget && (
                <Modal
                    open={true}
                    onClose={() => {
                        setPurgeTarget(null);
                        setConfirmText("");
                    }}
                    title="Permanently Delete User"
                    description="This action is IRREVERSIBLE."
                    size="md"
                    disableOverlayClose
                    footer={
                        <>
                            <Button
                                variant="outline"
                                onClick={() => {
                                    setPurgeTarget(null);
                                    setConfirmText("");
                                }}
                            >
                                Cancel
                            </Button>
                            <Button
                                onClick={purgeUser}
                                disabled={confirmText !== purgeTarget.name || busyId === purgeTarget.id}
                                loading={busyId === purgeTarget.id}
                                className="!bg-red-500 hover:!bg-red-600"
                                icon={<Trash2 className="h-4 w-4" />}
                            >
                                Permanently Delete
                            </Button>
                        </>
                    }
                >
                    <div className="space-y-4">
                        <div
                            className="rounded-lg border p-3 flex items-start gap-2"
                            style={{
                                backgroundColor: "var(--color-danger-subtle)",
                                borderColor: "var(--color-danger-border)",
                            }}
                        >
                            <AlertTriangle className="h-5 w-5 text-red-500 shrink-0 mt-0.5" />
                            <div className="text-xs text-[var(--color-foreground)]">
                                <p className="font-semibold">This will permanently delete:</p>
                                <ul className="list-disc pl-4 mt-1 space-y-0.5 text-[var(--color-muted-foreground)]">
                                    <li>The user record from the database</li>
                                    <li>Their subscriptions, privileges, and audit trail links</li>
                                    <li>The Windows account (if provisioned)</li>
                                </ul>
                            </div>
                        </div>

                        <div>
                            <label className="text-xs font-semibold text-[var(--color-muted-foreground)] uppercase tracking-wider">
                                Type{" "}
                                <span className="text-red-500 font-mono">
                                    {purgeTarget.name}
                                </span>{" "}
                                to confirm
                            </label>
                            <Input
                                value={confirmText}
                                onChange={(e) => setConfirmText(e.target.value)}
                                placeholder={purgeTarget.name}
                                className="mt-2"
                                autoFocus
                            />
                        </div>
                    </div>
                </Modal>
            )}
        </PageGuard>
    );
}
