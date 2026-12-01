"use client";

import { use, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Save, Shield, Pencil, AlertTriangle, Layers } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Spinner } from "@/components/ui/Spinner";
import { Select } from "@/components/ui/Select";
import { toast } from "sonner";
import { useQueryClient, useQuery } from "@tanstack/react-query";
import {
    privilegeCatalogService, partnerService, getErrorMessage,
} from "@/lib/api";
import { privilegeGroupService } from "@/lib/api/privilegeGroupService";
import { PrivilegeEditor } from "@/components/rbac/PrivilegeEditor";
import { PageGuard } from "@/components/rbac/PageGuard";
import { Privilege } from "@/lib/privileges";
import { ROUTES } from "@/lib/routes";

export default function PartnerPrivilegesPage({
    params,
}: {
    params: Promise<{ id: string }>;
}) {
    return (
        <PageGuard
            roles={["SUPER_ADMIN", "EMPLOYEE"]}
            privilege={[Privilege.MANAGE_PARTNER_PRIVILEGES, Privilege.MANAGE_PRIVILEGES]}
        >
            <PartnerPrivilegesForm params={params} />
        </PageGuard>
    );
}

function PartnerPrivilegesForm({
    params,
}: {
    params: Promise<{ id: string }>;
}) {
    const { id } = use(params);
    const router = useRouter();
    const qc = useQueryClient();

    const { data: partner, isLoading: partnerLoading } = useQuery({
        queryKey: ["partner", id],
        queryFn: () => partnerService.get(id),
    });

    const { data: catalog, isLoading: catalogLoading } = useQuery({
        queryKey: ["privilege-catalog"],
        queryFn: privilegeCatalogService.fetch,
    });

    // Fetch partner privilege groups
    const { data: groups = [] } = useQuery({
        queryKey: ["privilege-groups", "PARTNER"],
        queryFn: () => privilegeGroupService.list("PARTNER"),
    });

    const [selected, setSelected] = useState<Set<string>>(new Set());
    const [delegatableSelected, setDelegatableSelected] = useState<Set<string>>(new Set());
    const [hasChanges, setHasChanges] = useState(false);
    const [saving, setSaving] = useState(false);
    const [selectedGroupId, setSelectedGroupId] = useState("");

    useEffect(() => {
        if (partner?.privileges) {
            setSelected(new Set(partner.privileges));
            setDelegatableSelected(new Set(partner.delegatable_privileges ?? []));
            setHasChanges(false);
        }
    }, [partner]);

    const handleChange = (next: Set<string>) => {
        setSelected(next);
        setHasChanges(true);
    };

    const handleDelegatableChange = (next: Set<string>) => {
        setDelegatableSelected(next);
        setHasChanges(true);
    };

    const applyGroup = () => {
        const g = groups.find(x => x.id === selectedGroupId);
        if (!g) return;
        const next = new Set(selected);
        g.privileges.forEach(p => next.add(p));
        handleChange(next);
        toast.success(`Added ${g.privileges.length} privileges from "${g.name}"`);
        setSelectedGroupId("");
    };

    if (partnerLoading || catalogLoading) {
        return (
            <div className="py-32 flex justify-center">
                <Spinner size="lg" />
            </div>
        );
    }

    if (!partner) {
        return (
            <div className="flex flex-col items-center py-24">
                <p className="font-semibold">Partner not found</p>
                <Link href={ROUTES.SELLERS.PARTNERS} className="mt-3">
                    <Button variant="outline">Back</Button>
                </Link>
            </div>
        );
    }

    const submit = async (e: React.FormEvent) => {
        e.preventDefault();
        setSaving(true);
        try {
            await partnerService.updatePrivileges(
                id,
                Array.from(selected),
                Array.from(delegatableSelected)
            );
            toast.success(
                selected.size === 0
                    ? "All privileges revoked. Partner has no permissions."
                    : `${selected.size} privilege${selected.size === 1 ? "" : "s"} assigned to ${partner.name}`
            );
            qc.invalidateQueries({ queryKey: ["partners"] });
            qc.invalidateQueries({ queryKey: ["partner", id] });
            setHasChanges(false);
            router.push(`${ROUTES.SELLERS.PARTNERS}/${id}`);
        } catch (error) {
            toast.error(getErrorMessage(error));
        } finally {
            setSaving(false);
        }
    };

    return (
        <div className="max-w-5xl space-y-5 px-2 sm:px-0 pb-10">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                    <Link href={`${ROUTES.SELLERS.PARTNERS}/${id}`}>
                        <Button variant="ghost" size="sm" className="hidden sm:flex">
                            <ArrowLeft className="h-4 w-4" />
                        </Button>
                    </Link>
                    <div className="min-w-0">
                        <h2 className="text-xl font-bold text-[var(--color-foreground)] break-all flex items-center gap-2">
                            <Shield className="h-5 w-5 text-purple-500 shrink-0" />
                            Privileges — {partner.name}
                        </h2>
                        <p className="text-sm text-[var(--color-muted-foreground)] mt-0.5">
                            Grant business capabilities to this partner
                        </p>
                        <div className="flex flex-wrap gap-2 mt-1.5">
                            <Badge variant="info">{partner.badge || "BASE"}</Badge>
                            <Badge variant={partner.status === "ACTIVE" ? "success" : "muted"} dot>
                                {partner.status}
                            </Badge>
                            <code className="text-[10px] font-mono text-[var(--color-muted-foreground)] px-2 py-0.5 rounded bg-[var(--color-muted)]">
                                @{partner.account_username}
                            </code>
                        </div>
                    </div>
                </div>
                <Link href={`${ROUTES.SELLERS.PARTNERS}/${id}/edit`} className="shrink-0">
                    <Button variant="outline" size="sm" icon={<Pencil className="h-4 w-4" />}>
                        Edit profile
                    </Button>
                </Link>
            </div>

            <div
                className="rounded-lg border p-3 flex items-start gap-2"
                style={{
                    backgroundColor: "var(--color-info-subtle)",
                    borderColor: "var(--color-info-border)",
                }}
            >
                <Shield className="h-4 w-4 mt-0.5 shrink-0 text-blue-500" />
                <div className="text-xs text-[var(--color-foreground)]">
                    <p className="font-semibold">Zero-default privilege policy</p>
                    <p className="mt-0.5 text-[var(--color-muted-foreground)]">
                        Partners have <strong>no privileges by default</strong>. Each capability must be
                        explicitly assigned. Downstream resellers inherit from the partner only what's granted here.
                    </p>
                </div>
            </div>

            {hasChanges && (
                <div
                    className="rounded-lg border p-3 flex items-start gap-2"
                    style={{
                        backgroundColor: "var(--color-warning-subtle)",
                        borderColor: "var(--color-warning-border)",
                    }}
                >
                    <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0 text-amber-500" />
                    <div className="text-xs text-[var(--color-foreground)]">
                        You have unsaved changes. Click <strong>Save Privileges</strong> to apply.
                    </div>
                </div>
            )}

            <form onSubmit={submit} className="space-y-4 dashboard-sticky-form">
                {/* Apply Privilege Group Selector */}
                {groups.length > 0 && (
                    <div className="rounded-lg border border-[var(--color-border)] bg-[var(--color-card)] p-4 flex flex-col sm:flex-row sm:items-center gap-4">
                        <div className="flex-1">
                            <p className="text-sm font-semibold text-[var(--color-foreground)] flex items-center gap-2">
                                <Layers className="h-4 w-4 text-blue-500" />
                                Apply Privilege Group
                            </p>
                            <p className="text-xs text-[var(--color-muted-foreground)] mt-1">
                                Select a predefined Partner group to quickly add its privileges to the selection.
                            </p>
                        </div>
                        <div className="flex items-center gap-2 w-full sm:w-auto">
                            <Select
                                className="w-full sm:w-64"
                                value={selectedGroupId}
                                onChange={(e) => setSelectedGroupId(e.target.value)}
                                options={[
                                    { label: "Select a group...", value: "" },
                                    ...groups.map(g => ({ label: g.name, value: g.id }))
                                ]}
                            />
                            <Button
                                type="button"
                                variant="secondary"
                                disabled={!selectedGroupId}
                                onClick={applyGroup}
                            >
                                Apply
                            </Button>
                        </div>
                    </div>
                )}

                <PrivilegeEditor
                    groups={catalog?.partner_groups ?? []}
                    selected={selected}
                    onChange={handleChange}
                />

                <div className="pt-4 space-y-2">
                    <h3 className="text-base font-semibold text-[var(--color-foreground)] flex items-center gap-2">
                        <Shield className="h-4 w-4 text-purple-500" />
                        Delegatable Employee Privileges
                    </h3>
                    <p className="text-xs text-[var(--color-muted-foreground)]">
                        Privileges this Partner is permitted to assign to their own employees.
                    </p>
                    <PrivilegeEditor
                        groups={catalog?.partner_groups ?? []}
                        selected={delegatableSelected}
                        onChange={handleDelegatableChange}
                    />
                </div>

                <div className="flex justify-end dashboard-sticky-actions">
                    <div className="inline-flex mr-3.5 flex-col-reverse sm:flex-row items-stretch sm:items-center gap-2 rounded-xl border border-[var(--color-border)] px-3 py-2.5 shadow-xl" style={{ backgroundColor: "var(--color-card)" }}>
                        <Link href={`${ROUTES.SELLERS.PARTNERS}/${id}`} className="w-full sm:w-auto">
                            <Button variant="outline" type="button" className="w-full" disabled={saving}>
                                Cancel
                            </Button>
                        </Link>
                        <Button
                            type="submit"
                            loading={saving}
                            disabled={!hasChanges}
                            icon={<Save className="h-4 w-4" />}
                            className="w-full sm:w-auto"
                        >
                            Save Privileges ({selected.size})
                        </Button>
                    </div>
                </div>
            </form>
        </div>
    );
}