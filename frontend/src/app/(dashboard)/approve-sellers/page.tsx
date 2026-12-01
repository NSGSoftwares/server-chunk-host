"use client";

import { useState } from "react";
import Link from "next/link";
import { Briefcase, Handshake, Search, XCircle, Clock } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Skeleton } from "@/components/ui/Spinner";
import { Badge } from "@/components/ui/Badge";
import { Card, CardContent } from "@/components/ui/Card";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell, TableEmpty } from "@/components/ui/Table";
import { formatDate } from "@/lib/utils";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { partnerService, resellerService } from "@/lib/api";
import { toast } from "sonner";
import { ROUTES } from "@/lib/routes";

type FilterType = "ALL" | "PARTNER" | "RESELLER";

export default function ApproveSellersPage() {
    const [search, setSearch] = useState("");
    const [filter, setFilter] = useState<FilterType>("ALL");
    const [rejectingId, setRejectingId] = useState<string | null>(null);
    const qc = useQueryClient();

    // 1. Fetch pending Partners
    const { data: partnersData, isLoading: isLoadingPartners } = useQuery({
        queryKey: ["partners", "pending", search],
        queryFn: () => partnerService.list({ search: search || undefined, status: "PENDING" } as any),
    });

    // 2. Fetch pending Resellers
    const { data: resellersData, isLoading: isLoadingResellers } = useQuery({
        queryKey: ["resellers", "pending", search],
        queryFn: () => resellerService.list({ search: search || undefined, status: "PENDING" } as any),
    });

    const isLoading = isLoadingPartners || isLoadingResellers;

    // 3. Combine and tag data
    const rawPartners = (partnersData?.results ?? []).map(p => ({ ...p, role_type: "PARTNER" }));
    const rawResellers = (resellersData?.results ?? []).map(r => ({ ...r, role_type: "RESELLER" }));

    // Sort all combined descending by created date
    const allPending = [...rawPartners, ...rawResellers].sort(
        (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    );

    // Apply Tab Filter
    const filteredRows = filter === "ALL"
        ? allPending
        : allPending.filter((row) => row.role_type === filter);

    const handleReject = async (id: string, name: string, roleType: string) => {
        if (!confirm(`Reject and delete the ${roleType.toLowerCase()} application for "${name}"?`)) return;
        setRejectingId(id);
        try {
            if (roleType === "PARTNER") {
                await partnerService.remove(id);
            } else {
                await resellerService.remove(id);
            }
            toast.success(`Rejected application for ${name}`);
            qc.invalidateQueries({ queryKey: ["partners", "pending"] });
            qc.invalidateQueries({ queryKey: ["resellers", "pending"] });
        } catch (error) {
            toast.error("Failed to reject application");
        } finally {
            setRejectingId(null);
        }
    };

    return (
        <div className="space-y-5 px-2 sm:px-0 pb-10">
            {/* Header */}
            <div>
                <h2 className="text-xl font-bold text-[var(--color-foreground)]">Approve Sellers</h2>
                <p className="text-sm text-[var(--color-muted-foreground)] mt-0.5">
                    Review and approve self-registered Partners and Resellers
                </p>
            </div>

            {/* Filter Tabs */}
            <div className="flex gap-1 rounded-lg border border-[var(--color-border)] p-1 bg-[var(--color-card)] w-fit">
                {(["ALL", "PARTNER", "RESELLER"] as const).map((t) => (
                    <button
                        key={t}
                        type="button"
                        onClick={() => setFilter(t)}
                        className={`text-xs px-4 py-2 rounded-md font-medium transition-colors ${filter === t
                            ? "bg-[var(--color-primary)] text-[var(--color-primary-foreground)] shadow"
                            : "text-[var(--color-muted-foreground)] hover:bg-[var(--color-muted)] hover:text-[var(--color-foreground)]"
                            }`}
                    >
                        {t === "ALL" && "All Applications"}
                        {t === "PARTNER" && <><Briefcase className="h-3.5 w-3.5 inline mr-1.5" />Partners</>}
                        {t === "RESELLER" && <><Handshake className="h-3.5 w-3.5 inline mr-1.5" />Resellers</>}
                    </button>
                ))}
            </div>

            {/* Search */}
            <Card>
                <CardContent className="py-3">
                    <div className="max-w-md">
                        <Input
                            placeholder="Search pending applications..."
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            leftIcon={<Search className="h-4 w-4" />}
                        />
                    </div>
                </CardContent>
            </Card>

            {/* Table */}
            <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-card)] overflow-hidden">
                <div className="overflow-x-auto">
                    <Table>
                        <TableHeader>
                            <TableRow className="bg-[var(--color-muted)]/50 hover:bg-[var(--color-muted)]/50">
                                <TableHead className="min-w-[200px]">Applicant</TableHead>
                                <TableHead className="min-w-[150px] hidden sm:table-cell">Contact</TableHead>
                                <TableHead className="w-[120px] text-center">Type</TableHead>
                                <TableHead className="w-[150px] hidden lg:table-cell">Applied Date</TableHead>
                                <TableHead className="text-right min-w-[250px]">Actions</TableHead>
                            </TableRow>
                        </TableHeader>

                        <TableBody>
                            {isLoading ? (
                                Array.from({ length: 4 }).map((_, i) => (
                                    <TableRow key={i}>
                                        <TableCell colSpan={5}><Skeleton className="h-12 w-full" /></TableCell>
                                    </TableRow>
                                ))
                            ) : filteredRows.length === 0 ? (
                                <TableEmpty message={`No pending ${filter === "ALL" ? "seller" : filter.toLowerCase()} applications.`} />
                            ) : (
                                filteredRows.map((s) => (
                                    <TableRow key={s.id} className="group hover:bg-[var(--color-muted)]/20">

                                        {/* Applicant */}
                                        <TableCell>
                                            <div className="flex items-center gap-3">
                                                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--color-muted)]">
                                                    {s.role_type === "PARTNER" ? (
                                                        <Briefcase className="h-4 w-4 text-blue-500" />
                                                    ) : (
                                                        <Handshake className="h-4 w-4 text-purple-500" />
                                                    )}
                                                </div>
                                                <div className="min-w-0">
                                                    <p className="font-medium text-[var(--color-foreground)] truncate">{s.name}</p>
                                                    <p className="text-[10px] font-mono text-[var(--color-muted-foreground)] truncate">@{s.account_username}</p>
                                                </div>
                                            </div>
                                        </TableCell>

                                        {/* Contact */}
                                        <TableCell className="hidden sm:table-cell">
                                            <p className="text-sm truncate text-[var(--color-foreground)]">{s.email}</p>
                                            <p className="text-xs text-[var(--color-muted-foreground)] truncate">{s.phone || "—"}</p>
                                        </TableCell>

                                        {/* Type */}
                                        <TableCell className="text-center">
                                            <Badge variant={s.role_type === "PARTNER" ? "info" : "warning"}>
                                                {s.role_type === "PARTNER" ? "Partner" : "Reseller"}
                                            </Badge>
                                        </TableCell>

                                        {/* Applied Date */}
                                        <TableCell className="hidden lg:table-cell text-sm text-[var(--color-muted-foreground)]">
                                            <div className="flex items-center gap-1.5">
                                                <Clock className="h-3.5 w-3.5" />
                                                {formatDate(s.created_at)}
                                            </div>
                                        </TableCell>

                                        {/* Actions */}
                                        <TableCell className="text-right">
                                            <div className="flex items-center justify-end gap-2">

                                                {s.role_type === "PARTNER" ? (
                                                    <Link href={ROUTES.ACCOUNTS.PENDING}>
                                                        <Button size="xs" variant="outline" icon={<Briefcase className="h-3.5 w-3.5" />}>
                                                            Approve as Partner
                                                        </Button>
                                                    </Link>
                                                ) : (
                                                    <Link href={ROUTES.ACCOUNTS.PENDING}>
                                                        <Button size="xs" variant="outline" icon={<Handshake className="h-3.5 w-3.5" />}>
                                                            Approve as Reseller
                                                        </Button>
                                                    </Link>
                                                )}

                                                <Button
                                                    size="xs"
                                                    variant="ghost"
                                                    title="Reject Application"
                                                    disabled={rejectingId === s.id}
                                                    onClick={() => handleReject(s.id, s.name, s.role_type)}
                                                >
                                                    <XCircle className="h-4 w-4 text-red-500 hover:text-red-600" />
                                                </Button>
                                            </div>
                                        </TableCell>

                                    </TableRow>
                                ))
                            )}
                        </TableBody>
                    </Table>
                </div>
            </div>
        </div>
    );
}
