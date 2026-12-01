"use client";

import { useState } from "react";
import { Megaphone, Plus, Pin, Trash2, Edit } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Textarea } from "@/components/ui/Textarea";
import { Badge } from "@/components/ui/Badge";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Spinner";
import { formatRelative } from "@/lib/utils";
import { useAuthStore } from "@/store/authStore";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { noticeService, type Notice } from "@/lib/api";
import { toast } from "sonner";

export default function NoticeBoardPage() {
    const qc = useQueryClient();
    const hasRole = useAuthStore((s) => s.hasRole);
    const canManage = hasRole("SUPER_ADMIN", "EMPLOYEE");

    // UI & Form State
    const [showCreate, setShowCreate] = useState(false);
    const [editNotice, setEditNotice] = useState<Notice | null>(null);
    const [submitting, setSubmitting] = useState(false);
    const [selectedIds, setSelectedIds] = useState<string[]>([]);

    const [form, setForm] = useState({ title: "", body: "", is_pinned: false });

    const { data, isLoading } = useQuery({
        queryKey: ["notices"],
        queryFn: () => noticeService.list(),
    });

    const notices = data?.results ?? [];

    const handleFormSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setSubmitting(true);
        try {
            if (editNotice) {
                await noticeService.update(editNotice.id, form);
                toast.success("Notice updated successfully");
            } else {
                await noticeService.create(form);
                toast.success("Notice published");
            }
            closeForm();
            qc.invalidateQueries({ queryKey: ["notices"] });
        } catch {
            toast.error(editNotice ? "Failed to update notice" : "Failed to publish notice");
        } finally {
            setSubmitting(false);
        }
    };

    const handleEditClick = (n: Notice) => {
        setForm({ title: n.title, body: n.body, is_pinned: n.is_pinned });
        setEditNotice(n);
        setShowCreate(false);
    };

    const closeForm = () => {
        setShowCreate(false);
        setEditNotice(null);
        setForm({ title: "", body: "", is_pinned: false });
    };

    const remove = async (id: string) => {
        if (!confirm("Delete this notice?")) return;
        try {
            await noticeService.remove(id);
            toast.success("Notice deleted");
            setSelectedIds((prev) => prev.filter((x) => x !== id));
            qc.invalidateQueries({ queryKey: ["notices"] });
        } catch {
            toast.error("Delete failed");
        }
    };

    const handleBulkDelete = async () => {
        if (!confirm(`Delete ${selectedIds.length} selected notice(s)?`)) return;
        try {
            await noticeService.bulkDelete(selectedIds);
            toast.success("Selected notices deleted");
            setSelectedIds([]);
            qc.invalidateQueries({ queryKey: ["notices"] });
        } catch {
            toast.error("Failed to delete notices");
        }
    };

    const toggleAll = (checked: boolean) => {
        if (checked) setSelectedIds(notices.map((n) => n.id));
        else setSelectedIds([]);
    };

    const toggleOne = (id: string) => {
        setSelectedIds((prev) =>
            prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
        );
    };

    return (
        <div className="space-y-5 max-w-3xl">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                    <h2 className="text-xl font-bold text-[var(--color-foreground)] flex items-center gap-2">
                        <Megaphone className="h-5 w-5" /> Notice Board
                    </h2>
                    <p className="text-sm text-[var(--color-muted-foreground)]">Announcements for all panel users</p>
                </div>
                {canManage && (
                    <div className="flex gap-2">
                        <Button
                            icon={<Plus className="h-4 w-4" />}
                            onClick={() => {
                                setEditNotice(null);
                                setForm({ title: "", body: "", is_pinned: false });
                                setShowCreate((v) => !v);
                            }}
                        >
                            New Notice
                        </Button>
                    </div>
                )}
            </div>

            {(showCreate || editNotice) && canManage && (
                <Card>
                    <CardHeader>
                        <CardTitle className="text-base">
                            {editNotice ? "Edit notice" : "Publish notice"}
                        </CardTitle>
                    </CardHeader>
                    <CardContent>
                        <form onSubmit={handleFormSubmit} className="space-y-3">
                            <Input
                                label="Title"
                                required
                                value={form.title}
                                onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
                            />
                            <Textarea
                                label="Body"
                                required
                                value={form.body}
                                onChange={(e) => setForm((p) => ({ ...p, body: e.target.value }))}
                            />
                            <label className="flex items-center gap-2 text-sm text-[var(--color-muted-foreground)]">
                                <input
                                    type="checkbox"
                                    className="rounded border-gray-300"
                                    checked={form.is_pinned}
                                    onChange={(e) => setForm((p) => ({ ...p, is_pinned: e.target.checked }))}
                                />
                                Pin to top
                            </label>
                            <div className="flex justify-end gap-2">
                                <Button type="button" variant="outline" onClick={closeForm}>
                                    Cancel
                                </Button>
                                <Button type="submit" loading={submitting}>
                                    {editNotice ? "Save Changes" : "Publish"}
                                </Button>
                            </div>
                        </form>
                    </CardContent>
                </Card>
            )}

            <div className="space-y-3">
                {/* Bulk Select Header */}
                {canManage && notices.length > 0 && !isLoading && (
                    <div className="flex items-center gap-3 bg-[var(--color-card)] p-3 rounded-lg border border-[var(--color-border)]">
                        <input
                            type="checkbox"
                            className="rounded border-gray-300 ml-1 cursor-pointer"
                            checked={selectedIds.length > 0 && selectedIds.length === notices.length}
                            onChange={(e) => toggleAll(e.target.checked)}
                        />
                        <span className="text-sm font-medium text-[var(--color-foreground)]">
                            Select All
                        </span>
                        {selectedIds.length > 0 && (
                            <Button
                                size="xs"
                                variant="danger"
                                icon={<Trash2 className="h-3.5 w-3.5" />}
                                onClick={handleBulkDelete}
                            >
                                Delete ({selectedIds.length})
                            </Button>
                        )}
                    </div>
                )}

                {isLoading ? (
                    Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-28 w-full" />)
                ) : notices.length === 0 ? (
                    <Card>
                        <CardContent className="py-12 text-center text-sm text-[var(--color-muted-foreground)]">
                            No notices yet
                        </CardContent>
                    </Card>
                ) : (
                    notices.map((n) => (
                        <Card key={n.id} className={selectedIds.includes(n.id) ? "ring-2 ring-[var(--color-primary)]" : ""}>
                            <CardContent className="py-4 space-y-2">
                                <div className="flex items-start justify-between gap-3">
                                    <div className="flex items-start gap-3 min-w-0">
                                        {canManage && (
                                            <input
                                                type="checkbox"
                                                className="rounded border-gray-300 mt-1 cursor-pointer"
                                                checked={selectedIds.includes(n.id)}
                                                onChange={() => toggleOne(n.id)}
                                            />
                                        )}
                                        <div>
                                            <div className="flex flex-wrap items-center gap-2">
                                                <h3 className="font-semibold text-[var(--color-foreground)]">
                                                    {n.title}
                                                </h3>
                                                {n.is_pinned && (
                                                    <Badge variant="warning">
                                                        <Pin className="h-3 w-3 mr-1 inline" />
                                                        Pinned
                                                    </Badge>
                                                )}
                                            </div>
                                            <p className="text-[10px] text-[var(--color-muted-foreground)] mt-0.5">
                                                {n.created_by_name} · {formatRelative(n.created_at)}
                                            </p>
                                        </div>
                                    </div>
                                    {canManage && (
                                        <div className="flex items-center gap-1 shrink-0">
                                            <Button
                                                variant="ghost"
                                                size="xs"
                                                icon={<Edit className="h-4 w-4" />}
                                                onClick={() => handleEditClick(n)}
                                            />
                                            <Button
                                                variant="ghost"
                                                size="xs"
                                                className="text-[var(--color-destructive)] hover:opacity-80"
                                                icon={<Trash2 className="h-4 w-4" />}
                                                onClick={() => remove(n.id)}
                                            />
                                        </div>
                                    )}
                                </div>
                                <div className={canManage ? "ml-7" : ""}>
                                    <p className="text-sm text-[var(--color-foreground)] whitespace-pre-wrap">
                                        {n.body}
                                    </p>
                                </div>
                            </CardContent>
                        </Card>
                    ))
                )}
            </div>
        </div>
    );
}