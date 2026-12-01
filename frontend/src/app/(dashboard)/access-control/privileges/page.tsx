"use client";

import { useState } from "react";
import {
    Shield, HardDrive, Cpu,
    Monitor, Users, Edit2, Save, X,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Badge } from "@/components/ui/Badge";
import { Toggle } from "@/components/ui/Toggle";
import { Skeleton } from "@/components/ui/Spinner";
import {
    Card, CardHeader, CardTitle,
    CardDescription, CardContent,
} from "@/components/ui/Card";
import {
    Table, TableHeader, TableBody,
    TableRow, TableHead, TableCell, TableEmpty,
} from "@/components/ui/Table";
import { formatBytes } from "@/lib/utils";

// ─── Live data hooks ───────────────────────────────────────
import {
    useUserPrivileges, useUpdatePrivilege,
    useGrantRdp, useRevokeRdp,
} from "@/lib/queries/usePrivileges";

interface EditState {
    storage_quota_gb: string;
    ram_limit_gb: string;
    max_connections: string;
    rdp_access: boolean;
}

const EMPTY_EDIT: EditState = {
    storage_quota_gb: "",
    ram_limit_gb: "",
    max_connections: "",
    rdp_access: false,
};

export default function PrivilegesPage() {
    const [editId, setEditId] = useState<string | null>(null);
    const [editForm, setEditForm] = useState<EditState>(EMPTY_EDIT);

    // ─── Fetch live data ─────────────────────────────────────
    const { data, isLoading } = useUserPrivileges();
    const updatePriv = useUpdatePrivilege();
    const grantRdp = useGrantRdp();
    const revokeRdp = useRevokeRdp();

    const privileges = data?.results ?? [];

    // ─── Start editing a row ─────────────────────────────────
    const startEdit = (privId: string) => {
        const p = privileges.find((x) => x.id === privId);
        if (!p) return;
        setEditForm({
            storage_quota_gb: String(p.storage_quota_gb),
            ram_limit_gb: String(p.ram_limit_gb),
            max_connections: String(p.max_connections),
            rdp_access: p.rdp_access,
        });
        setEditId(privId);
    };

    // ─── Save changes ────────────────────────────────────────
    const saveEdit = async (privId: string) => {
        try {
            await updatePriv.mutateAsync({
                id: privId,
                payload: {
                    storage_quota_gb: Number(editForm.storage_quota_gb),
                    ram_limit_gb: Number(editForm.ram_limit_gb),
                    max_connections: Number(editForm.max_connections),
                    rdp_access: editForm.rdp_access,
                },
            });
            setEditId(null);
            setEditForm(EMPTY_EDIT);
        } catch {
            /* toast handled */
        }
    };

    // ─── Quick RDP toggle ────────────────────────────────────
    const toggleRdp = (privId: string, currentlyGranted: boolean) => {
        if (currentlyGranted) revokeRdp.mutate(privId);
        else grantRdp.mutate(privId);
    };

    // ─── Overview totals ─────────────────────────────────────
    const totalCount = privileges.length;
    const rdpCount = privileges.filter((p) => p.rdp_access).length;
    const totalStorage = privileges.reduce((a, p) => a + p.storage_quota_gb, 0);
    const activeCount = privileges.length;   // all listed privileges belong to active-linked users

    return (
        <div className="space-y-5">

            {/* Header */}
            <div>
                <h2 className="text-xl font-bold text-[var(--color-foreground)]">Privilege Management</h2>
                <p className="text-sm text-[var(--color-muted-foreground)]">
                    Manage storage, RAM limits, RDP access and group memberships
                </p>
            </div>

            {/* Overview cards */}
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                {[
                    {
                        label: "RDP Enabled",
                        value: isLoading ? "—" : rdpCount,
                        icon: Monitor,
                        color: "text-blue-600 dark:text-blue-400",
                        bg: "bg-blue-100 dark:bg-blue-950/50",
                    },
                    {
                        label: "Total Users",
                        value: isLoading ? "—" : totalCount,
                        icon: Users,
                        color: "text-purple-600 dark:text-purple-400",
                        bg: "bg-purple-100 dark:bg-purple-950/50",
                    },
                    {
                        label: "Total Storage Allocated",
                        value: isLoading ? "—" : formatBytes(totalStorage),
                        icon: HardDrive,
                        color: "text-amber-600 dark:text-amber-400",
                        bg: "bg-amber-100 dark:bg-amber-950/50",
                    },
                    {
                        label: "Privileges Active",
                        value: isLoading ? "—" : activeCount,
                        icon: Shield,
                        color: "text-emerald-600 dark:text-emerald-400",
                        bg: "bg-emerald-100 dark:bg-emerald-950/50",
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

            {/* Table */}
            <Table>
                <TableHeader>
                    <TableRow>
                        <TableHead>User</TableHead>
                        <TableHead>RDP</TableHead>
                        <TableHead>Storage</TableHead>
                        <TableHead>RAM Limit</TableHead>
                        <TableHead>Max Sessions</TableHead>
                        <TableHead>Groups</TableHead>
                        <TableHead className="text-right">Edit</TableHead>
                    </TableRow>
                </TableHeader>
                <TableBody>
                    {isLoading
                        ? Array.from({ length: 4 }).map((_, i) => (
                            <TableRow key={i}>
                                <TableCell colSpan={7}><Skeleton className="h-10 w-full" /></TableCell>
                            </TableRow>
                        ))
                        : privileges.length === 0
                            ? <TableEmpty message="No privilege records found" />
                            : privileges.map((priv) => {
                                const isEditing = editId === priv.id;

                                return (
                                    <TableRow key={priv.id}>

                                        {/* User */}
                                        <TableCell>
                                            <div className="flex items-center gap-2.5">
                                                <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--color-accent)] text-xs font-semibold text-[var(--color-primary)]">
                                                    {(priv.user_name ?? "?").charAt(0)}
                                                </div>
                                                <div>
                                                    <p className="text-sm font-medium text-[var(--color-foreground)]">
                                                        {priv.user_name ?? "—"}
                                                    </p>
                                                    <p className="text-xs text-[var(--color-muted-foreground)] font-mono">
                                                        {priv.user.slice(0, 8)}…
                                                    </p>
                                                </div>
                                            </div>
                                        </TableCell>

                                        {/* RDP */}
                                        <TableCell>
                                            {isEditing ? (
                                                <Toggle
                                                    checked={editForm.rdp_access}
                                                    onChange={(v) => setEditForm((p) => ({ ...p, rdp_access: v }))}
                                                />
                                            ) : (
                                                <Badge variant={priv.rdp_access ? "success" : "muted"}>
                                                    {priv.rdp_access ? "Granted" : "Revoked"}
                                                </Badge>
                                            )}
                                        </TableCell>

                                        {/* Storage */}
                                        <TableCell>
                                            {isEditing ? (
                                                <Input
                                                    type="number" min="1" max="2000"
                                                    value={editForm.storage_quota_gb}
                                                    onChange={(e) => setEditForm((p) => ({ ...p, storage_quota_gb: e.target.value }))}
                                                    className="w-24"
                                                />
                                            ) : (
                                                <div className="flex items-center gap-1.5">
                                                    <HardDrive className="h-3.5 w-3.5 text-[var(--color-muted-foreground)]" />
                                                    <span className="text-sm text-[var(--color-foreground)]">
                                                        {formatBytes(priv.storage_quota_gb)}
                                                    </span>
                                                </div>
                                            )}
                                        </TableCell>

                                        {/* RAM */}
                                        <TableCell>
                                            {isEditing ? (
                                                <Input
                                                    type="number" min="1" max="128"
                                                    value={editForm.ram_limit_gb}
                                                    onChange={(e) => setEditForm((p) => ({ ...p, ram_limit_gb: e.target.value }))}
                                                    className="w-20"
                                                />
                                            ) : (
                                                <div className="flex items-center gap-1.5">
                                                    <Cpu className="h-3.5 w-3.5 text-[var(--color-muted-foreground)]" />
                                                    <span className="text-sm text-[var(--color-foreground)]">
                                                        {priv.ram_limit_gb} GB
                                                    </span>
                                                </div>
                                            )}
                                        </TableCell>

                                        {/* Max connections */}
                                        <TableCell>
                                            {isEditing ? (
                                                <Input
                                                    type="number" min="1" max="20"
                                                    value={editForm.max_connections}
                                                    onChange={(e) => setEditForm((p) => ({ ...p, max_connections: e.target.value }))}
                                                    className="w-20"
                                                />
                                            ) : (
                                                <span className="text-sm text-[var(--color-foreground)]">
                                                    {priv.max_connections}
                                                </span>
                                            )}
                                        </TableCell>

                                        {/* Groups */}
                                        <TableCell>
                                            <div className="flex flex-wrap gap-1">
                                                {priv.allowed_groups.length === 0 ? (
                                                    <span className="text-xs text-[var(--color-muted-foreground)]">None</span>
                                                ) : (
                                                    priv.allowed_groups.map((g) => (
                                                        <Badge key={g} variant="info" className="text-[10px]">
                                                            {g}
                                                        </Badge>
                                                    ))
                                                )}
                                            </div>
                                        </TableCell>

                                        {/* Edit / Save */}
                                        <TableCell className="text-right">
                                            {isEditing ? (
                                                <div className="flex items-center justify-end gap-1.5">
                                                    <Button
                                                        size="xs"
                                                        loading={updatePriv.isPending}
                                                        icon={<Save className="h-3.5 w-3.5" />}
                                                        onClick={() => saveEdit(priv.id)}
                                                    >
                                                        Save
                                                    </Button>
                                                    <Button
                                                        variant="ghost"
                                                        size="xs"
                                                        onClick={() => {
                                                            setEditId(null);
                                                            setEditForm(EMPTY_EDIT);
                                                        }}
                                                    >
                                                        <X className="h-3.5 w-3.5" />
                                                    </Button>
                                                </div>
                                            ) : (
                                                <Button
                                                    variant="outline"
                                                    size="xs"
                                                    icon={<Edit2 className="h-3.5 w-3.5" />}
                                                    onClick={() => startEdit(priv.id)}
                                                >
                                                    Edit
                                                </Button>
                                            )}
                                        </TableCell>
                                    </TableRow>
                                );
                            })
                    }
                </TableBody>
            </Table>

            {/* Inline RDP quick-action cards */}
            <Card>
                <CardHeader>
                    <CardTitle>Quick RDP Actions</CardTitle>
                    <CardDescription>Grant permits interactive Windows sign-in; revoke blocks local console and Remote Desktop sign-in.</CardDescription>
                </CardHeader>
                <CardContent>
                    {isLoading ? (
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                            {Array.from({ length: 6 }).map((_, i) => (
                                <Skeleton key={i} className="h-14 w-full" />
                            ))}
                        </div>
                    ) : privileges.length === 0 ? (
                        <p className="py-6 text-center text-sm text-[var(--color-muted-foreground)]">
                            No users found
                        </p>
                    ) : (
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                            {privileges.map((priv) => {
                                const isBusy =
                                    (grantRdp.isPending && grantRdp.variables === priv.id) ||
                                    (revokeRdp.isPending && revokeRdp.variables === priv.id);

                                return (
                                    <div
                                        key={priv.id}
                                        className="flex items-center justify-between rounded-lg border border-[var(--color-border)] p-3"
                                    >
                                        <div className="flex items-center gap-2.5">
                                            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--color-accent)] text-xs font-semibold text-[var(--color-primary)]">
                                                {(priv.user_name ?? "?").charAt(0)}
                                            </div>
                                            <div>
                                                <p className="text-xs font-medium text-[var(--color-foreground)]">
                                                    {priv.user_name ?? "—"}
                                                </p>
                                                <p className="text-[10px] text-[var(--color-muted-foreground)]">
                                                    {priv.rdp_access ? "RDP enabled" : "RDP disabled"}
                                                </p>
                                            </div>
                                        </div>
                                        <Button
                                            size="xs"
                                            loading={isBusy}
                                            variant={priv.rdp_access ? "danger" : "primary"}
                                            onClick={() => toggleRdp(priv.id, priv.rdp_access)}
                                        >
                                            {priv.rdp_access ? "Revoke" : "Grant"}
                                        </Button>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </CardContent>
            </Card>
        </div>
    );
}
