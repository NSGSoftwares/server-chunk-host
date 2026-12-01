"use client";

import { useMemo, useState } from "react";
import {
    BarChart3, Download, Plus, Search, FileText, Calendar,
    Loader2, AlertCircle, Trash2, CheckSquare, Square,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Badge } from "@/components/ui/Badge";
import { Skeleton } from "@/components/ui/Spinner";
import { Card, CardContent } from "@/components/ui/Card";
import {
    Table, TableHeader, TableBody,
    TableRow, TableHead, TableCell, TableEmpty,
} from "@/components/ui/Table";
import { formatDate, formatDateTime } from "@/lib/utils";
import { useAuthStore } from "@/store/authStore";
import { Privilege, PartnerPrivilege } from "@/lib/privileges";
import { useReports } from "@/lib/queries/useReports";
import { reportService, type Report } from "@/lib/api/reportService";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";

export default function ReportsPage() {
    const hasRole = useAuthStore((s) => s.hasRole);
    const role = useAuthStore((s) => s.user?.role);
    const can = useAuthStore((s) => s.can);
    const canView = role === "SUPER_ADMIN"
        || (role === "EMPLOYEE" && can(Privilege.VIEW_REPORTS))
        || (role === "PARTNER" && can(PartnerPrivilege.PARTNER_VIEW_MY_REPORTS));
    const canExport = role === "SUPER_ADMIN"
        || (role === "EMPLOYEE" && can(Privilege.EXPORT_REPORTS))
        || (role === "PARTNER" && can(PartnerPrivilege.PARTNER_EXPORT_REPORTS));
    const canDelete = role === "SUPER_ADMIN";
    const qc = useQueryClient();

    const [search, setSearch] = useState("");
    const [isGenerating, setIsGenerating] = useState(false);
    const [downloadingId, setDownloadingId] = useState<string | null>(null);
    const [deletingId, setDeletingId] = useState<string | null>(null);
    const [selected, setSelected] = useState<Set<string>>(new Set());
    const [bulkDeleting, setBulkDeleting] = useState(false);

    const { data, isLoading } = useReports({ search: search || undefined });
    const rows = data?.results ?? [];

    const allSelected = rows.length > 0 && rows.every((r) => selected.has(r.id));
    const someSelected = selected.size > 0;

    const selectedCount = useMemo(() => selected.size, [selected]);

    if (!canView || (!hasRole("SUPER_ADMIN") && !hasRole("PARTNER") && !hasRole("EMPLOYEE"))) {
        return (
            <div className="flex flex-col items-center justify-center py-32 px-4 text-center">
                <AlertCircle className="h-12 w-12 text-red-500 mb-4" />
                <p className="text-xl font-semibold text-[var(--color-foreground)]">Access Denied</p>
                <p className="text-sm text-[var(--color-muted-foreground)] mt-1">
                    You do not have permission to view reports.
                </p>
            </div>
        );
    }

    const toggleOne = (id: string) => {
        setSelected((prev) => {
            const next = new Set(prev);
            if (next.has(id)) next.delete(id);
            else next.add(id);
            return next;
        });
    };

    const toggleAll = () => {
        if (allSelected) {
            setSelected(new Set());
            return;
        }
        setSelected(new Set(rows.map((r) => r.id)));
    };

    const invalidate = () => qc.invalidateQueries({ queryKey: ["reports"] });

    const handleGenerate = async () => {
        setIsGenerating(true);
        try {
            const dTo = new Date();
            const dFrom = new Date();
            dFrom.setDate(dFrom.getDate() - 30);

            await reportService.generate({
                report_type: "USAGE",
                date_from: dFrom.toISOString().split("T")[0],
                date_to: dTo.toISOString().split("T")[0],
            });
            toast.success("Report generated successfully");
            invalidate();
        } catch {
            toast.error("Failed to generate report");
        } finally {
            setIsGenerating(false);
        }
    };

    const handleDownload = async (report: Report) => {
        if (report.status !== "READY") {
            toast.error("Report is not ready yet");
            return;
        }
        setDownloadingId(report.id);
        try {
            await reportService.download(report);
            toast.success("Download started");
        } catch (err) {
            toast.error(err instanceof Error ? err.message : "Failed to download report");
        } finally {
            setDownloadingId(null);
        }
    };

    const handleDeleteOne = async (report: Report) => {
        if (!confirm(`Delete report "${report.title}"?`)) return;
        setDeletingId(report.id);
        try {
            await reportService.remove(report.id);
            setSelected((prev) => {
                const next = new Set(prev);
                next.delete(report.id);
                return next;
            });
            toast.success("Report deleted");
            invalidate();
        } catch {
            toast.error("Failed to delete report");
        } finally {
            setDeletingId(null);
        }
    };

    const handleBulkDelete = async () => {
        const ids = Array.from(selected);
        if (ids.length === 0) return;
        if (!confirm(`Delete ${ids.length} selected report(s)? This cannot be undone.`)) return;

        setBulkDeleting(true);
        try {
            await reportService.bulkRemove(ids);
            setSelected(new Set());
            toast.success(`Deleted ${ids.length} report(s)`);
            invalidate();
        } catch {
            // Fallback: delete one-by-one if bulk endpoint missing
            try {
                await Promise.all(ids.map((id) => reportService.remove(id)));
                setSelected(new Set());
                toast.success(`Deleted ${ids.length} report(s)`);
                invalidate();
            } catch {
                toast.error("Failed to delete selected reports");
            }
        } finally {
            setBulkDeleting(false);
        }
    };

    return (
        <div className="space-y-5 px-2 sm:px-0">
            {/* Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                    <h2 className="text-xl font-bold text-[var(--color-foreground)]">My Reports</h2>
                    <p className="text-sm text-[var(--color-muted-foreground)] mt-0.5">
                        Generate, download, and manage billing & usage reports
                    </p>
                </div>

                <div className="flex flex-col sm:flex-row gap-2 w-full sm:w-auto">
                    {canDelete && someSelected && (
                        <Button
                            variant="danger"
                            icon={bulkDeleting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
                            className="w-full sm:w-auto"
                            disabled={bulkDeleting}
                            onClick={handleBulkDelete}
                        >
                            Delete selected ({selectedCount})
                        </Button>
                    )}
                    {canView && <Button
                        icon={isGenerating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
                        className="w-full sm:w-auto"
                        onClick={handleGenerate}
                        disabled={isGenerating}
                    >
                        {isGenerating ? "Generating…" : "Generate New Report"}
                    </Button>}
                </div>
            </div>

            {/* Stats */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                <div className="flex items-center gap-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-card)] p-4">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-100 dark:bg-blue-950/50">
                        <BarChart3 className="h-5 w-5 text-blue-600 dark:text-blue-400" />
                    </div>
                    <div className="min-w-0">
                        <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--color-muted-foreground)]">
                            Total Reports
                        </p>
                        <p className="text-lg font-bold text-blue-600 dark:text-blue-400">
                            {data?.count ?? 0}
                        </p>
                    </div>
                </div>
            </div>

            {/* Search */}
            <Card>
                <CardContent className="py-3">
                    <div className="max-w-md">
                        <Input
                            placeholder="Search reports by title…"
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
                                <TableHead className="w-10">
                                    <button
                                        type="button"
                                        onClick={toggleAll}
                                        className="p-1 text-[var(--color-muted-foreground)] hover:text-[var(--color-foreground)]"
                                        title={allSelected ? "Deselect all" : "Select all"}
                                        disabled={rows.length === 0}
                                    >
                                        {allSelected ? (
                                            <CheckSquare className="h-4 w-4 text-[var(--color-primary)]" />
                                        ) : (
                                            <Square className="h-4 w-4" />
                                        )}
                                    </button>
                                </TableHead>
                                <TableHead className="min-w-[200px]">Report Title</TableHead>
                                <TableHead className="hidden md:table-cell">Type</TableHead>
                                <TableHead className="hidden lg:table-cell">Date Range</TableHead>
                                <TableHead className="min-w-[110px]">Status</TableHead>
                                <TableHead className="hidden sm:table-cell">Created</TableHead>
                                <TableHead className="text-right min-w-[160px]">Actions</TableHead>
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
                                <TableEmpty message="No reports generated yet." />
                            ) : (
                                rows.map((r) => {
                                    const isChecked = selected.has(r.id);
                                    return (
                                        <TableRow key={r.id} className="group hover:bg-[var(--color-muted)]/20">
                                            <TableCell>
                                                <button
                                                    type="button"
                                                    onClick={() => toggleOne(r.id)}
                                                    className="p-1 text-[var(--color-muted-foreground)] hover:text-[var(--color-foreground)]"
                                                >
                                                    {isChecked ? (
                                                        <CheckSquare className="h-4 w-4 text-[var(--color-primary)]" />
                                                    ) : (
                                                        <Square className="h-4 w-4" />
                                                    )}
                                                </button>
                                            </TableCell>

                                            <TableCell>
                                                <div className="flex items-center gap-3 min-w-0">
                                                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--color-muted)]">
                                                        <FileText className="h-4 w-4 text-[var(--color-foreground)]" />
                                                    </div>
                                                    <div className="min-w-0">
                                                        <p className="font-medium text-[var(--color-foreground)] truncate">
                                                            {r.title}
                                                        </p>
                                                        <p className="text-[10px] font-mono text-[var(--color-muted-foreground)] md:hidden mt-0.5">
                                                            {r.report_type}
                                                        </p>
                                                    </div>
                                                </div>
                                            </TableCell>

                                            <TableCell className="hidden md:table-cell">
                                                <Badge variant="info">{r.report_type}</Badge>
                                            </TableCell>

                                            <TableCell className="hidden lg:table-cell text-xs text-[var(--color-muted-foreground)]">
                                                <div className="flex items-center gap-1.5">
                                                    <Calendar className="h-3.5 w-3.5" />
                                                    {formatDate(r.date_from)} – {formatDate(r.date_to)}
                                                </div>
                                            </TableCell>

                                            <TableCell>
                                                <Badge
                                                    variant={
                                                        r.status === "READY"
                                                            ? "success"
                                                            : r.status === "FAILED"
                                                                ? "danger"
                                                                : "warning"
                                                    }
                                                    dot
                                                >
                                                    {r.status}
                                                </Badge>
                                            </TableCell>

                                            <TableCell className="hidden sm:table-cell text-sm text-[var(--color-muted-foreground)]">
                                                {formatDateTime(r.created_at)}
                                            </TableCell>

                                            <TableCell className="text-right">
                                                <div className="flex items-center justify-end gap-1">
                                                    {canExport && <Button
                                                        variant="outline"
                                                        size="xs"
                                                        icon={
                                                            downloadingId === r.id ? (
                                                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                                            ) : (
                                                                <Download className="h-3.5 w-3.5" />
                                                            )
                                                        }
                                                        disabled={r.status !== "READY" || downloadingId === r.id}
                                                        onClick={() => handleDownload(r)}
                                                    >
                                                        Download
                                                    </Button>}
                                                    {canDelete && <Button
                                                        variant="ghost"
                                                        size="xs"
                                                        title="Delete"
                                                        disabled={deletingId === r.id}
                                                        onClick={() => handleDeleteOne(r)}
                                                    >
                                                        {deletingId === r.id ? (
                                                            <Loader2 className="h-4 w-4 animate-spin text-red-500" />
                                                        ) : (
                                                            <Trash2 className="h-4 w-4 text-red-500" />
                                                        )}
                                                    </Button>}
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
    );
}
