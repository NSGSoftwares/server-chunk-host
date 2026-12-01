"use client";

import { useState, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { privilegeGroupService } from "@/lib/api/privilegeGroupService";
import {
    Shield, AlertTriangle, Search,
    ChevronDown, ChevronUp, X,
    Layers, Lock,
} from "lucide-react";
import { Select } from "../ui/Select";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Input } from "@/components/ui/Input";
import {
    Card, CardHeader, CardTitle, CardDescription, CardContent,
} from "@/components/ui/Card";
import type { PrivilegeItem, PrivilegeGroupCatalog } from "@/types/privilege.types";

interface Props {
    groups: PrivilegeGroupCatalog[];
    selected: Set<string>;
    onChange: (next: Set<string>) => void;
    isLoading?: boolean;
    showZeroWarning?: boolean;
}

/* ────────────────────────────────────────────────────────── */
/*  Apply-group bar (top helper)                              */
/* ────────────────────────────────────────────────────────── */
export function ApplyGroupBar({
    type,
    onApply,
}: {
    type: "SYSTEM_EMPLOYEE" | "PARTNER" | "RESELLER";
    onApply: (codes: string[], mode: "replace" | "merge") => void;
}) {
    const [groupId, setGroupId] = useState("");
    const { data: groups = [] } = useQuery({
        queryKey: ["privilege-groups", type],
        queryFn: () => privilegeGroupService.list(type),
    });

    const apply = (mode: "replace" | "merge") => {
        const g = groups.find((x) => x.id === groupId);
        if (!g) return;
        onApply(g.privileges, mode);
    };

    if (!groups.length) return null;

    return (
        <div className="flex flex-col sm:flex-row gap-2 items-stretch sm:items-end p-3 rounded-md bg-[var(--color-muted)]/40 border border-[var(--color-border)]">
            <div className="flex-1">
                <Select
                    label="Apply Privilege Group"
                    value={groupId}
                    onChange={(e) => setGroupId(e.target.value)}
                    options={[
                        { label: "-- Select a group --", value: "" },
                        ...groups.map((g) => ({
                            label: `${g.name} (${g.privileges.length})`,
                            value: g.id,
                        })),
                    ]}
                    hint="Quickly load a saved bundle of privileges."
                />
            </div>
            <div className="flex gap-2">
                <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={!groupId}
                    onClick={() => apply("merge")}
                    icon={<Layers className="h-4 w-4" />}
                >
                    Add to Selection
                </Button>
                <Button
                    type="button"
                    size="sm"
                    disabled={!groupId}
                    onClick={() => apply("replace")}
                >
                    Replace Selection
                </Button>
            </div>
        </div>
    );
}

/* ────────────────────────────────────────────────────────── */
/*  Main editor                                               */
/* ────────────────────────────────────────────────────────── */
export function PrivilegeEditor({
    groups,
    selected,
    onChange,
    isLoading = false,
    showZeroWarning = true,
}: Props) {
    const [search, setSearch] = useState("");
    const [collapsed, setCollapsed] = useState<Set<string>>(new Set());

    // A privilege is *visible* only if its meta.requires_any (if present)
    // has at least one currently-selected code.
    const isVisible = (p: PrivilegeItem, sel: Set<string>): boolean => {
        const req = p.meta?.requires_any;
        if (!req || req.length === 0) return true;
        return req.some((c) => sel.has(c));
    };

    // Groups filtered by (a) search and (b) visibility gating
    const filtered = useMemo(() => {
        const q = search.toLowerCase().trim();
        return groups
            .map((g) => ({
                ...g,
                privileges: g.privileges.filter((p) => {
                    if (!isVisible(p, selected)) return false;
                    if (!q) return true;
                    return (
                        p.label.toLowerCase().includes(q) ||
                        p.code.toLowerCase().includes(q)
                    );
                }),
            }))
            .filter((g) => g.privileges.length > 0);
    }, [groups, search, selected]);

    // Total visible count for the badge
    const totalVisible = useMemo(() => {
        return groups.reduce(
            (s, g) => s + g.privileges.filter((p) => isVisible(p, selected)).length,
            0
        );
    }, [groups, selected]);

    const toggle = (code: string) => {
        const next = new Set(selected);
        if (next.has(code)) {
            next.delete(code);
            // Cascade: drop any dependents whose requires_any no longer satisfied
            groups.forEach((g) =>
                g.privileges.forEach((p) => {
                    const req = p.meta?.requires_any;
                    if (req && next.has(p.code)) {
                        if (!req.some((c) => next.has(c))) {
                            next.delete(p.code);
                        }
                    }
                })
            );
        } else {
            next.add(code);
        }
        onChange(next);
    };

    const toggleGroup = (name: string) => {
        const group = filtered.find((g) => g.name === name);
        if (!group) return;
        const allOn = group.privileges.every((p) => selected.has(p.code));
        const next = new Set(selected);
        group.privileges.forEach((p) =>
            allOn ? next.delete(p.code) : next.add(p.code)
        );
        // Cascade cleanup after removal
        if (allOn) {
            groups.forEach((g) =>
                g.privileges.forEach((p) => {
                    const req = p.meta?.requires_any;
                    if (req && next.has(p.code)) {
                        if (!req.some((c) => next.has(c))) {
                            next.delete(p.code);
                        }
                    }
                })
            );
        }
        onChange(next);
    };

    const toggleCollapse = (name: string) => {
        setCollapsed((prev) => {
            const next = new Set(prev);
            next.has(name) ? next.delete(name) : next.add(name);
            return next;
        });
    };

    const selectAll = () => {
        const all = new Set<string>();
        // Multiple passes to cover dep chains (visibility depends on selection)
        for (let i = 0; i < 3; i++) {
            groups.forEach((g) =>
                g.privileges.forEach((p) => {
                    if (isVisible(p, all)) all.add(p.code);
                })
            );
        }
        onChange(all);
    };

    return (
        <Card>
            <CardHeader>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-purple-500/10">
                            <Shield className="h-4 w-4 text-purple-500" />
                        </div>
                        <div>
                            <CardTitle className="text-base">Assign Privileges</CardTitle>
                            <CardDescription>
                                No defaults — every capability must be explicitly granted.
                            </CardDescription>
                        </div>
                    </div>

                    <div className="flex items-center gap-2">
                        <Badge variant={selected.size === 0 ? "danger" : "info"}>
                            {selected.size}/{totalVisible} granted
                        </Badge>
                        <Button
                            type="button"
                            variant="ghost"
                            size="xs"
                            onClick={selectAll}
                        >
                            Select all
                        </Button>
                        <Button
                            type="button"
                            variant="ghost"
                            size="xs"
                            onClick={() => onChange(new Set())}
                        >
                            Clear
                        </Button>
                    </div>
                </div>
            </CardHeader>

            <CardContent className="space-y-3">
                {/* Search */}
                <div className="relative">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[var(--color-muted-foreground)]" />
                    <Input
                        placeholder="Search privileges…"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        className="pl-9"
                    />
                    {search && (
                        <button
                            onClick={() => setSearch("")}
                            className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 hover:bg-[var(--color-muted)]"
                        >
                            <X className="h-3.5 w-3.5 text-[var(--color-muted-foreground)]" />
                        </button>
                    )}
                </div>

                {/* Zero-default warning */}
                {showZeroWarning && selected.size === 0 && (
                    <div className="rounded-lg border border-[var(--color-warning-border)] bg-[var(--color-warning-subtle)] p-3 flex items-start gap-2">
                        <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0 text-amber-500" />
                        <p className="text-xs text-[var(--color-foreground)]">
                            <strong>No privileges selected.</strong> This account will not
                            be able to perform any operations until privileges are
                            explicitly granted.
                        </p>
                    </div>
                )}

                {/* Info about locked-until-dep privileges */}
                <p className="text-xs text-[var(--color-muted-foreground)] flex items-center gap-1.5">
                    <Lock className="h-3 w-3" />
                    Some privileges will unlock once their required parent privilege is
                    selected (e.g. role-change privileges appear after enabling
                    &quot;Create&quot;).
                </p>

                {/* Groups */}
                {isLoading ? (
                    Array.from({ length: 3 }).map((_, i) => (
                        <div
                            key={i}
                            className="h-24 w-full animate-pulse rounded-lg bg-[var(--color-muted)]"
                        />
                    ))
                ) : filtered.length === 0 ? (
                    <p className="py-8 text-center text-sm text-[var(--color-muted-foreground)]">
                        {search
                            ? `No privileges match "${search}"`
                            : "No privileges available."}
                    </p>
                ) : (
                    filtered.map((group) => {
                        const isCollapsed = collapsed.has(group.name);
                        const granted = group.privileges.filter((p) =>
                            selected.has(p.code)
                        ).length;
                        const allOn = granted === group.privileges.length;
                        const someOn = granted > 0 && !allOn;

                        return (
                            <div
                                key={group.name}
                                className="rounded-lg border border-[var(--color-border)] overflow-hidden"
                            >
                                <div className="flex items-center justify-between border-b border-[var(--color-border)] px-4 py-2.5 bg-[var(--color-muted)]/40">
                                    <button
                                        type="button"
                                        onClick={() => toggleCollapse(group.name)}
                                        className="flex items-center gap-2 flex-1 text-left"
                                    >
                                        {isCollapsed ? (
                                            <ChevronDown className="h-3.5 w-3.5 text-[var(--color-muted-foreground)]" />
                                        ) : (
                                            <ChevronUp className="h-3.5 w-3.5 text-[var(--color-muted-foreground)]" />
                                        )}
                                        <span className="text-sm font-semibold text-[var(--color-foreground)]">
                                            {group.name}
                                        </span>
                                        <Badge
                                            variant={
                                                allOn
                                                    ? "success"
                                                    : someOn
                                                        ? "warning"
                                                        : "muted"
                                            }
                                            size="sm"
                                        >
                                            {granted}/{group.privileges.length}
                                        </Badge>
                                    </button>

                                    {!isCollapsed && (
                                        <button
                                            type="button"
                                            onClick={() => toggleGroup(group.name)}
                                            className="text-xs font-medium text-[var(--color-primary)] hover:underline"
                                        >
                                            {allOn ? "Deselect all" : "Select all"}
                                        </button>
                                    )}
                                </div>

                                {!isCollapsed && (
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 p-3">
                                        {group.privileges.map((priv) => {
                                            const on = selected.has(priv.code);
                                            const isDependent =
                                                (priv.meta?.requires_any?.length ?? 0) > 0;
                                            return (
                                                <label
                                                    key={priv.code}
                                                    className={[
                                                        "flex items-start gap-2.5 rounded-md px-2.5 py-2 cursor-pointer transition-colors border",
                                                        on
                                                            ? "bg-[var(--color-accent)]/60 border-[var(--color-primary)]/30"
                                                            : "border-transparent hover:bg-[var(--color-muted)]/60",
                                                    ].join(" ")}
                                                >
                                                    <input
                                                        type="checkbox"
                                                        checked={on}
                                                        onChange={() => toggle(priv.code)}
                                                        className="mt-0.5 h-4 w-4 rounded border-[var(--color-border)] text-[var(--color-primary)] focus-visible:ring-2 focus-visible:ring-[var(--color-ring)]"
                                                    />
                                                    <span className="min-w-0 flex-1">
                                                        <span className="flex items-center gap-1.5 text-sm text-[var(--color-foreground)]">
                                                            {priv.label}
                                                            {isDependent && (
                                                                <span
                                                                    title="Dependent privilege"
                                                                    className="inline-flex items-center gap-0.5 text-[9px] font-medium text-purple-500"
                                                                >
                                                                    <Lock className="h-2.5 w-2.5" />
                                                                </span>
                                                            )}
                                                        </span>
                                                        <span className="block text-[10px] font-mono text-[var(--color-muted-foreground)] truncate">
                                                            {priv.code}
                                                        </span>
                                                    </span>
                                                </label>
                                            );
                                        })}
                                    </div>
                                )}
                            </div>
                        );
                    })
                )}
            </CardContent>
        </Card>
    );
}