"use client";

import { useMemo, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
    Plus, Pencil, Trash2, Layers, Search, ShieldCheck, CheckSquare, Square,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Card, CardHeader, CardTitle, CardContent, CardDescription } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Spinner } from "@/components/ui/Spinner";
import { Modal } from "@/components/ui/Modal";
import { Select } from "@/components/ui/Select";
import { Textarea } from "@/components/ui/Textarea";
import { PageGuard } from "@/components/rbac/PageGuard";
import { Privilege } from "@/lib/privileges";
import { privilegeGroupService } from "@/lib/api/privilegeGroupService";
import { privilegeCatalogService } from "@/lib/api/rbacService";
import { getErrorMessage } from "@/lib/api";
import type {
    PrivilegeGroup,
    PrivilegeGroupType,
    CreatePrivilegeGroupPayload,
} from "@/types/privilege.types";

export const dynamic = "force-dynamic";

export default function PrivilegeGroupsPage() {
    return (
        <PageGuard roles={["SUPER_ADMIN", "EMPLOYEE"]} privilege={[Privilege.MANAGE_PRIVILEGES]}>
            <PrivilegeGroupsView />
        </PageGuard>
    );
}

/* ────────────────────────────────────────────────────────── */
/*  Listing view                                              */
/* ────────────────────────────────────────────────────────── */
function PrivilegeGroupsView() {
    const qc = useQueryClient();
    const [filterType, setFilterType] = useState<string>("ALL");
    const [q, setQ] = useState("");
    const [editing, setEditing] = useState<PrivilegeGroup | null>(null);
    const [creating, setCreating] = useState(false);

    const { data: groups = [], isLoading } = useQuery({
        queryKey: ["privilege-groups", filterType],
        queryFn: async () => {
            if (filterType === "ALL") {
                // Assuming backend supports fetching all if no type is passed,
                // or we fetch both and merge to guarantee it works without backend changes.
                try {
                    return await privilegeGroupService.list(undefined as any);
                } catch {
                    const [employees, partners, resellers] = await Promise.all([
                        privilegeGroupService.list("SYSTEM_EMPLOYEE"),
                        privilegeGroupService.list("PARTNER"),
                        privilegeGroupService.list("RESELLER"),
                    ]);
                    return [...(employees || []), ...(partners || []), ...(resellers || [])];
                }
            }
            return privilegeGroupService.list(filterType as PrivilegeGroupType);
        },
    });

    const { data: catalog } = useQuery({
        queryKey: ["privilege-catalog"],
        queryFn: () => privilegeCatalogService.fetch(),
    });

    const filtered = groups.filter(
        (g) =>
            !q ||
            g.name.toLowerCase().includes(q.toLowerCase()) ||
            g.description.toLowerCase().includes(q.toLowerCase())
    );

    const removeMut = useMutation({
        mutationFn: (id: string) => privilegeGroupService.remove(id),
        onSuccess: () => {
            toast.success("Group deleted");
            qc.invalidateQueries({ queryKey: ["privilege-groups"] });
        },
        onError: (e) => toast.error(getErrorMessage(e) || "Delete failed"),
    });

    return (
        <div className="space-y-5 pb-10">
            {/* Header */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div>
                    <h2 className="text-xl font-bold text-[var(--color-foreground)] flex items-center gap-2">
                        <Layers className="h-5 w-5 text-blue-500" />
                        Privilege Groups
                    </h2>
                    <p className="text-sm text-[var(--color-muted-foreground)]">
                        Reusable privilege bundles for one-click assignment to System Employees, Partners & Resellers.
                    </p>
                </div>
                <Button icon={<Plus className="h-4 w-4" />} onClick={() => setCreating(true)}>
                    Create Group
                </Button>
            </div>

            {/* Filters */}
            <Card>
                <CardContent className="py-4 flex flex-col sm:flex-row gap-3">
                    <div className="flex-1 relative">
                        <Search className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--color-muted-foreground)]" />
                        <Input
                            className="pl-9"
                            placeholder="Search by name or description..."
                            value={q}
                            onChange={(e) => setQ(e.target.value)}
                        />
                    </div>
                    <Select
                        value={filterType}
                        onChange={(e) => setFilterType(e.target.value)}
                        options={[
                            { label: "All Groups", value: "ALL" },
                            { label: "System Employee Groups", value: "SYSTEM_EMPLOYEE" },
                            { label: "Partner Groups", value: "PARTNER" },
                            { label: "Reseller Groups", value: "RESELLER" },
                        ]}
                        className="sm:w-56"
                    />
                </CardContent>
            </Card>

            {/* List */}
            {isLoading ? (
                <div className="flex justify-center py-20">
                    <Spinner size="lg" />
                </div>
            ) : filtered.length === 0 ? (
                <Card>
                    <CardContent className="py-20 text-center">
                        <Layers className="h-10 w-10 mx-auto text-[var(--color-muted-foreground)] mb-3" />
                        <p className="text-[var(--color-muted-foreground)]">
                            No privilege groups yet. Create your first group to get started.
                        </p>
                    </CardContent>
                </Card>
            ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {filtered.map((g) => (
                        <Card key={g.id} className="flex flex-col">
                            <CardHeader>
                                <div className="flex items-start justify-between gap-2">
                                    <div className="flex-1 min-w-0">
                                        <CardTitle className="text-base truncate">{g.name}</CardTitle>
                                        <CardDescription className="line-clamp-2">
                                            {g.description || "No description"}
                                        </CardDescription>
                                    </div>
                                    <Badge variant={g.type === "PARTNER" ? "warning" : g.type === "RESELLER" ? "success" : "info"}>
                                        {g.type === "PARTNER" ? "Partner" : g.type === "RESELLER" ? "Reseller" : "System Employee"}
                                    </Badge>
                                </div>
                            </CardHeader>
                            <CardContent className="flex-1 flex flex-col gap-3">
                                <div className="flex items-center gap-2 text-xs text-[var(--color-muted-foreground)]">
                                    <ShieldCheck className="h-3.5 w-3.5" />
                                    <span>
                                        <span className="font-medium text-[var(--color-foreground)]">
                                            {g.privileges.length}
                                        </span>{" "}
                                        privileges
                                    </span>
                                </div>

                                <div className="flex flex-wrap gap-1 max-h-24 overflow-hidden">
                                    {g.privileges.slice(0, 6).map((p) => (
                                        <span
                                            key={p}
                                            className="text-[10px] px-1.5 py-0.5 rounded bg-[var(--color-muted)] text-[var(--color-muted-foreground)] font-mono"
                                        >
                                            {p}
                                        </span>
                                    ))}
                                    {g.privileges.length > 6 && (
                                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-[var(--color-muted)] text-[var(--color-muted-foreground)]">
                                            +{g.privileges.length - 6}
                                        </span>
                                    )}
                                </div>

                                <div className="flex gap-2 mt-auto pt-2 border-t border-[var(--color-border)]">
                                    <Button
                                        variant="outline"
                                        size="sm"
                                        icon={<Pencil className="h-3.5 w-3.5" />}
                                        onClick={() => setEditing(g)}
                                        className="flex-1"
                                    >
                                        Edit
                                    </Button>
                                    <Button
                                        variant="outline"
                                        size="sm"
                                        icon={<Trash2 className="h-3.5 w-3.5" />}
                                        onClick={() => {
                                            if (confirm(`Delete group "${g.name}"?`)) removeMut.mutate(g.id);
                                        }}
                                    >
                                        Delete
                                    </Button>
                                </div>
                            </CardContent>
                        </Card>
                    ))}
                </div>
            )}

            {/* Create / Edit modal */}
            {(creating || editing) && (
                <GroupEditor
                    group={editing}
                    initialType={filterType === "ALL" ? "SYSTEM_EMPLOYEE" : (filterType as PrivilegeGroupType)}
                    catalog={catalog}
                    onClose={() => {
                        setCreating(false);
                        setEditing(null);
                    }}
                    onSaved={() => {
                        qc.invalidateQueries({ queryKey: ["privilege-groups"] });
                        setCreating(false);
                        setEditing(null);
                    }}
                />
            )}
        </div>
    );
}

/* ────────────────────────────────────────────────────────── */
/*  Editor modal                                              */
/* ────────────────────────────────────────────────────────── */

interface EditorProps {
    group: PrivilegeGroup | null;
    initialType: PrivilegeGroupType;
    catalog: any;
    onClose: () => void;
    onSaved: () => void;
}

function GroupEditor({ group, initialType, catalog, onClose, onSaved }: EditorProps) {
    const isEdit = !!group;
    const [name, setName] = useState(group?.name || "");
    const [description, setDescription] = useState(group?.description || "");
    const [type, setType] = useState<PrivilegeGroupType>(group?.type || initialType);
    const [selected, setSelected] = useState<Set<string>>(new Set(group?.privileges || []));
    const [saving, setSaving] = useState(false);
    const [search, setSearch] = useState("");

    const rawGroups: any[] =
        type === "PARTNER"
            ? catalog?.partner_groups ?? []
            : type === "RESELLER"
                ? catalog?.reseller_groups ?? []
                : catalog?.employee_groups ?? [];

    // Total privileges available for current type
    const totalAvailable = useMemo(
        () => rawGroups.reduce((sum, g) => sum + (g.privileges?.length || 0), 0),
        [rawGroups]
    );

    // Filtered by search
    const groups = useMemo(() => {
        if (!search.trim()) return rawGroups;
        const s = search.toLowerCase();
        return rawGroups
            .map((g: any) => ({
                ...g,
                privileges: (g.privileges || []).filter(
                    (p: any) =>
                        p.label?.toLowerCase().includes(s) ||
                        p.code?.toLowerCase().includes(s)
                ),
            }))
            .filter((g: any) => g.privileges.length > 0);
    }, [rawGroups, search]);

    const toggle = (code: string) =>
        setSelected((s) => {
            const next = new Set(s);
            next.has(code) ? next.delete(code) : next.add(code);
            return next;
        });

    const toggleGroup = (codes: string[], allOn: boolean) =>
        setSelected((s) => {
            const next = new Set(s);
            codes.forEach((c) => (allOn ? next.delete(c) : next.add(c)));
            return next;
        });

    const selectAll = () => {
        const next = new Set<string>();
        rawGroups.forEach((g: any) =>
            (g.privileges || []).forEach((p: any) => next.add(p.code))
        );
        setSelected(next);
    };

    const clearAll = () => setSelected(new Set());

    const save = async () => {
        if (!name.trim()) return toast.error("Name is required");
        if (selected.size === 0) return toast.error("Select at least one privilege");

        const payload: CreatePrivilegeGroupPayload = {
            name: name.trim(),
            description: description.trim(),
            type,
            privileges: Array.from(selected),
        };

        setSaving(true);
        try {
            if (isEdit && group) {
                await privilegeGroupService.update(group.id, payload);
                toast.success("Group updated");
            } else {
                await privilegeGroupService.create(payload);
                toast.success("Group created");
            }
            onSaved();
        } catch (e) {
            toast.error(getErrorMessage(e) || "Save failed");
        } finally {
            setSaving(false);
        }
    };

    return (
        <Modal
            open={true}
            onClose={onClose}
            size="2xl"
            title={isEdit ? "Edit Privilege Group" : "Create Privilege Group"}
            description="Bundle related privileges under a single name for one-click assignment."
            disableOverlayClose
            footer={
                <>
                    <Button variant="outline" type="button" onClick={onClose} disabled={saving}>
                        Cancel
                    </Button>
                    <Button loading={saving} onClick={save}>
                        {isEdit ? "Save Changes" : "Create Group"}
                    </Button>
                </>
            }
        >
            <div className="space-y-6">
                {/* Meta section */}
                <section className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                        <div className="sm:col-span-2">
                            <Input
                                label="Group Name"
                                required
                                value={name}
                                onChange={(e) => setName(e.target.value)}
                                placeholder="e.g. Reseller Support Pack"
                            />
                        </div>
                        <Select
                            label="Type"
                            value={type}
                            onChange={(e) => {
                                setType(e.target.value as PrivilegeGroupType);
                                setSelected(new Set()); // codes differ per type
                            }}
                            disabled={isEdit}
                            options={[
                                { label: "System Employee", value: "SYSTEM_EMPLOYEE" },
                                { label: "Partner", value: "PARTNER" },
                                { label: "Reseller", value: "RESELLER" },
                            ]}
                            hint={isEdit ? "Type cannot be changed" : undefined}
                        />
                    </div>

                    <Textarea
                        label="Description (Optional)"
                        value={description}
                        onChange={(e) => setDescription(e.target.value)}
                        rows={2}
                        placeholder="Short summary describing what this bundle grants…"
                    />
                </section>

                {/* Privilege picker */}
                <section className="space-y-3">
                    {/* Sticky summary bar */}
                    <div className="relative z-10 -mx-1 rounded-lg border border-[var(--color-border)] px-3 py-3 bg-[var(--color-card)] shadow-sm">
                        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                            <div className="flex items-center gap-3">
                                <p className="text-sm font-semibold text-[var(--color-foreground)]">
                                    Privileges
                                </p>
                                <Badge variant="info">
                                    {selected.size} / {totalAvailable} selected
                                </Badge>
                            </div>

                            <div className="flex items-center gap-2">
                                <div className="relative">
                                    <Search className="h-3.5 w-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--color-muted-foreground)]" />
                                    <input
                                        type="text"
                                        placeholder="Search privileges…"
                                        value={search}
                                        onChange={(e) => setSearch(e.target.value)}
                                        className="h-8 w-52 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] pl-8 pr-2 text-xs text-[var(--color-foreground)] focus:ring-2 focus:ring-blue-500/40 focus:outline-none"
                                    />
                                </div>
                                <Button
                                    type="button"
                                    variant="ghost"
                                    size="xs"
                                    onClick={selectAll}
                                    icon={<CheckSquare className="h-3.5 w-3.5" />}
                                >
                                    Select all
                                </Button>
                                <Button
                                    type="button"
                                    variant="ghost"
                                    size="xs"
                                    onClick={clearAll}
                                    icon={<Square className="h-3.5 w-3.5" />}
                                >
                                    Clear
                                </Button>
                            </div>
                        </div>
                    </div>

                    {/* Groups list */}
                    {groups.length === 0 ? (
                        <p className="text-sm text-[var(--color-muted-foreground)] py-10 text-center">
                            {rawGroups.length === 0
                                ? "No privileges available for this type."
                                : "No privileges match your search."}
                        </p>
                    ) : (
                        <div className="space-y-3">
                            {groups.map((g: any) => {
                                const codes = (g.privileges || []).map((p: any) => p.code);
                                const selectedInGroup = codes.filter((c: string) => selected.has(c)).length;
                                const allOn = codes.length > 0 && selectedInGroup === codes.length;
                                const partial = selectedInGroup > 0 && !allOn;

                                return (
                                    <div
                                        key={g.name}
                                        className="rounded-lg border border-[var(--color-border)] overflow-hidden bg-[var(--color-card)]"
                                    >
                                        {/* Category header */}
                                        <div className="flex items-center justify-between gap-3 px-4 py-2.5 bg-[var(--color-muted)]/40 border-b border-[var(--color-border)]">
                                            <div className="flex items-center gap-2 min-w-0">
                                                <p className="text-sm font-semibold text-[var(--color-foreground)] truncate">
                                                    {g.name}
                                                </p>
                                                <span className="text-[11px] text-[var(--color-muted-foreground)]">
                                                    {selectedInGroup}/{codes.length}
                                                </span>
                                                {partial && (
                                                    <span className="w-1.5 h-1.5 rounded-full bg-blue-500" />
                                                )}
                                            </div>
                                            <button
                                                type="button"
                                                onClick={() => toggleGroup(codes, allOn)}
                                                className="text-xs font-medium text-blue-500 hover:text-blue-400 hover:underline shrink-0"
                                            >
                                                {allOn ? "Deselect all" : "Select all"}
                                            </button>
                                        </div>

                                        {/* Privilege list */}
                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1 p-3">
                                            {(g.privileges || []).map((p: any) => {
                                                const checked = selected.has(p.code);
                                                return (
                                                    <label
                                                        key={p.code}
                                                        className={`flex items-start gap-2.5 cursor-pointer rounded-md px-2 py-1.5 text-sm transition-colors ${checked
                                                            ? "bg-blue-500/10 text-[var(--color-foreground)]"
                                                            : "hover:bg-[var(--color-muted)]/40 text-[var(--color-foreground)]"
                                                            }`}
                                                    >
                                                        <input
                                                            type="checkbox"
                                                            checked={checked}
                                                            onChange={() => toggle(p.code)}
                                                            className="mt-0.5 h-4 w-4 shrink-0 rounded border-[var(--color-border)] bg-[var(--color-background)] accent-blue-600 focus:ring-2 focus:ring-blue-500/40 cursor-pointer"
                                                        />
                                                        <span className="leading-snug">{p.label}</span>
                                                    </label>
                                                );
                                            })}
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </section>
            </div>
        </Modal>
    );
}
