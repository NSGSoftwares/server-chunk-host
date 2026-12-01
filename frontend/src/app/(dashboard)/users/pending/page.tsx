// src/app/(dashboard)/users/pending/page.tsx
"use client";

import { useState } from "react";
import Link from "next/link";
import {
    Clock, Search, Trash2, UserPlus2, ShieldAlert, Pencil, AlertTriangle,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Skeleton } from "@/components/ui/Spinner";
import { Card, CardContent } from "@/components/ui/Card";
import { Modal } from "@/components/ui/Modal";
import {
    Table, TableHeader, TableBody,
    TableRow, TableHead, TableCell, TableEmpty,
} from "@/components/ui/Table";
import { PhoneInput, buildFullPhone, isValidLocalPhone } from "@/components/ui/PhoneInput";
import { formatDate } from "@/lib/utils";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { userService } from "@/lib/api";
import { toast } from "sonner";
import { PageGuard } from "@/components/rbac/PageGuard";
import { Privilege, PartnerPrivilege } from "@/lib/privileges";

export default function PendingUsersPage() {
    const [search, setSearch] = useState("");
    const [busyId, setBusyId] = useState<string | null>(null);

    // Delete modal state
    const [deleteTarget, setDeleteTarget] = useState<{ id: string; name: string } | null>(null);

    // Edit modal state
    const [editTarget, setEditTarget] = useState<any | null>(null);

    const qc = useQueryClient();

    // Fetch ONLY Pending users
    const { data, isLoading } = useQuery({
        queryKey: ["users", "pending", search],
        queryFn: () =>
            userService.list({
                search: search || undefined,
                status: "PENDING",
            }),
    });

    const rows = Array.isArray(data) ? data : (data?.results ?? []);

    const invalidate = () => qc.invalidateQueries({ queryKey: ["users"] });

    const handleDelete = async () => {
        if (!deleteTarget) return;
        setBusyId(deleteTarget.id);
        try {
            await userService.remove(deleteTarget.id);
            toast.success(`"${deleteTarget.name}" permanently deleted`);
            invalidate();
            setDeleteTarget(null);
        } catch {
            toast.error("Failed to delete user");
        } finally {
            setBusyId(null);
        }
    };

    return (
        <PageGuard
            privilege={[Privilege.VIEW_ALL_CLOUD_USERS, Privilege.VIEW_OWN_CLOUD_USERS]}
            partnerPrivilege={PartnerPrivilege.PARTNER_VIEW_ALL_USERS}
            roles={["SUPER_ADMIN", "EMPLOYEE", "PARTNER", "RESELLER"]}
            allowReseller
        >
            <div className="space-y-5">
                {/* Header */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div>
                        <h2 className="text-xl font-bold text-[var(--color-foreground)] flex items-center gap-2">
                            <Clock className="h-5 w-5 text-amber-500" /> Pending Server Users
                        </h2>
                        <p className="text-sm text-[var(--color-muted-foreground)]">
                            Users who have been created but lack a finalized subscription setup.
                        </p>
                    </div>
                </div>

                {/* Info banner */}
                <div
                    className="rounded-lg border p-3 flex items-start gap-3"
                    style={{
                        backgroundColor: "var(--color-warning-subtle)",
                        borderColor: "var(--color-warning-border)",
                    }}
                >
                    <ShieldAlert className="h-5 w-5 text-amber-500 shrink-0 mt-0.5" />
                    <div>
                        <p className="text-sm font-semibold text-[var(--color-foreground)]">
                            Finish configurations to activate accounts
                        </p>
                        <p className="text-xs text-[var(--color-muted-foreground)] mt-0.5">
                            These user accounts exist in the database but have no active VM or Rental infrastructure attached to them yet.
                            Click <strong>Continue Setup</strong> to define their environment and activate them, or <strong>Edit</strong> to fix
                            base details before proceeding.
                        </p>
                    </div>
                </div>

                {/* Search */}
                <Card>
                    <CardContent className="py-3">
                        <Input
                            placeholder="Search pending users by name or email..."
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            leftIcon={<Search className="h-4 w-4" />}
                        />
                    </CardContent>
                </Card>

                {/* Table */}
                <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-card)] overflow-hidden">
                    <div className="overflow-x-auto">
                        <Table>
                            <TableHeader>
                                <TableRow className="bg-[var(--color-muted)]/50">
                                    <TableHead>User Details</TableHead>
                                    <TableHead className="hidden md:table-cell">Contact</TableHead>
                                    <TableHead className="hidden lg:table-cell">Owner</TableHead>
                                    <TableHead className="hidden sm:table-cell">Created At</TableHead>
                                    <TableHead className="text-right">Actions</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {isLoading ? (
                                    Array.from({ length: 4 }).map((_, i) => (
                                        <TableRow key={i}>
                                            <TableCell colSpan={5}>
                                                <Skeleton className="h-12 w-full" />
                                            </TableCell>
                                        </TableRow>
                                    ))
                                ) : rows.length === 0 ? (
                                    <TableEmpty message="No pending users found." />
                                ) : (
                                    rows.map((u: any) => {
                                        const busy = busyId === u.id;
                                        const displayName =
                                            u.full_name ||
                                            `${u.first_name ?? ""} ${u.last_name ?? ""}`.trim() ||
                                            u.username;
                                        return (
                                            <TableRow key={u.id} className="group hover:bg-[var(--color-muted)]/20">
                                                <TableCell>
                                                    <div className="flex items-center gap-3">
                                                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-amber-500/10 text-amber-600 font-bold">
                                                            {displayName?.charAt(0).toUpperCase() || "U"}
                                                        </div>
                                                        <div className="min-w-0">
                                                            <p className="font-medium truncate">{displayName}</p>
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
                                                <TableCell className="hidden lg:table-cell text-xs text-[var(--color-muted-foreground)]">
                                                    {u.owner_partner_name || u.owner_reseller_name || "Direct"}
                                                </TableCell>
                                                <TableCell className="hidden sm:table-cell text-xs text-[var(--color-muted-foreground)]">
                                                    {formatDate(u.created_at)}
                                                </TableCell>
                                                <TableCell className="text-right">
                                                    <div className="flex items-center justify-end gap-2 flex-wrap">
                                                        <Link href={`/users/create?id=${u.id}`}>
                                                            <Button
                                                                size="sm"
                                                                icon={<UserPlus2 className="h-4 w-4" />}
                                                            >
                                                                Continue Setup
                                                            </Button>
                                                        </Link>

                                                        <Button
                                                            size="sm"
                                                            variant="outline"
                                                            disabled={busy}
                                                            onClick={() => setEditTarget(u)}
                                                            icon={<Pencil className="h-4 w-4" />}
                                                        >
                                                            Edit
                                                        </Button>

                                                        <Button
                                                            size="sm"
                                                            variant="outline"
                                                            disabled={busy}
                                                            onClick={() => setDeleteTarget({ id: u.id, name: displayName })}
                                                            className="text-red-500 hover:bg-red-500/10 hover:text-red-600 border-red-500/20"
                                                            title="Delete permanently"
                                                        >
                                                            <Trash2 className="h-4 w-4" />
                                                        </Button>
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

            {/* ── Edit Modal ── */}
            {editTarget && (
                <EditPendingUserModal
                    user={editTarget}
                    onClose={() => setEditTarget(null)}
                    onSaved={() => {
                        invalidate();
                        setEditTarget(null);
                    }}
                />
            )}

            {/* ── Delete Confirmation Modal ── */}
            {deleteTarget && (
                <Modal
                    open={true}
                    onClose={() => setDeleteTarget(null)}
                    title="Delete Pending User"
                    description="This action cannot be undone."
                    size="sm"
                    disableOverlayClose
                    footer={
                        <>
                            <Button variant="outline" onClick={() => setDeleteTarget(null)}>
                                Cancel
                            </Button>
                            <Button
                                onClick={handleDelete}
                                loading={busyId === deleteTarget.id}
                                className="!bg-red-500 hover:!bg-red-600"
                                icon={<Trash2 className="h-4 w-4" />}
                            >
                                Delete Permanently
                            </Button>
                        </>
                    }
                >
                    <div
                        className="rounded-lg border p-3 flex items-start gap-2"
                        style={{
                            backgroundColor: "var(--color-danger-subtle)",
                            borderColor: "var(--color-danger-border)",
                        }}
                    >
                        <AlertTriangle className="h-5 w-5 text-red-500 shrink-0 mt-0.5" />
                        <p className="text-xs text-[var(--color-foreground)]">
                            Are you sure you want to permanently delete{" "}
                            <strong>{deleteTarget.name}</strong>? This will remove them from the
                            database entirely.
                        </p>
                    </div>
                </Modal>
            )}
        </PageGuard>
    );
}

/* ═════════════════════════════════════════════════════════ */
/*  Edit Pending User Modal                                   */
/* ═════════════════════════════════════════════════════════ */
function EditPendingUserModal({
    user, onClose, onSaved,
}: {
    user: any;
    onClose: () => void;
    onSaved: () => void;
}) {
    // Parse existing phone into country code + local number
    const parseInitialPhone = (raw: string): [string, string] => {
        if (!raw) return ["+91", ""];
        const match = raw.match(/^(\+\d{1,4})(.*)$/);
        if (match) return [match[1], match[2].trim()];
        return ["+91", raw];
    };
    const [initialCC, initialLocal] = parseInitialPhone(user.phone || "");

    const [form, setForm] = useState({
        first_name: user.first_name || "",
        last_name: user.last_name || "",
        email: user.email || "",
        countryCode: user.phone_country_code || "+91",
        localNumber: user.phone_number || "",
    });
    const [saving, setSaving] = useState(false);

    const set = <K extends keyof typeof form>(k: K, v: typeof form[K]) =>
        setForm((p) => ({ ...p, [k]: v }));

    const submit = async () => {
        if (!form.first_name.trim() || !form.last_name.trim())
            return toast.error("First and Last name are required");
        if (!form.email.trim()) return toast.error("Email is required");
        if (!isValidLocalPhone(form.countryCode, form.localNumber))
            return toast.error("Enter a valid phone number");

        setSaving(true);
        try {
            await userService.update(user.id, {
                first_name: form.first_name,
                last_name: form.last_name,
                email: form.email,
                phone_country_code: form.countryCode,
                phone_number: form.localNumber,
            } as any);
            toast.success("Pending user updated");
            onSaved();
        } catch (err: any) {
            toast.error(
                err?.response?.data?.detail ||
                Object.values(err?.response?.data || {})[0]?.toString() ||
                "Failed to update user"
            );
        } finally {
            setSaving(false);
        }
    };

    return (
        <Modal
            open={true}
            onClose={onClose}
            title="Edit Pending User"
            description={`Update base details for @${user.username}. Username & password cannot be changed here.`}
            size="lg"
            disableOverlayClose
            footer={
                <>
                    <Button variant="outline" onClick={onClose} disabled={saving}>
                        Cancel
                    </Button>
                    <Button onClick={submit} loading={saving}>
                        Save Changes
                    </Button>
                </>
            }
        >
            <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <Input
                        label="First Name"
                        required
                        value={form.first_name}
                        onChange={(e) => set("first_name", e.target.value)}
                    />
                    <Input
                        label="Last Name"
                        required
                        value={form.last_name}
                        onChange={(e) => set("last_name", e.target.value)}
                    />
                    <Input
                        label="Email Address"
                        type="email"
                        required
                        value={form.email}
                        onChange={(e) => set("email", e.target.value)}
                    />
                    <PhoneInput
                        label="Mobile No. (WhatsApp Linked)"
                        required
                        countryCode={form.countryCode}
                        number={form.localNumber}
                        onCountryCodeChange={(v) => set("countryCode", v)}
                        onNumberChange={(v) => set("localNumber", v)}
                    />
                </div>

                <div
                    className="rounded-lg border p-3 text-xs"
                    style={{
                        backgroundColor: "var(--color-info-subtle)",
                        borderColor: "var(--color-info-border)",
                    }}
                >
                    <p className="text-[var(--color-muted-foreground)]">
                        <strong className="text-[var(--color-foreground)]">Note:</strong>{" "}
                        Login username <code className="font-mono">@{user.username}</code> is fixed.
                        To reset the password use the reset-password action after activation.
                    </p>
                </div>
            </div>
        </Modal>
    );
}
