"use client";

import { useState } from "react";
import Link from "next/link";
import { Plus, Search, Ticket as TicketIcon, Trash2, Edit } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Textarea } from "@/components/ui/Textarea";
import { Select } from "@/components/ui/Select";
import { Badge } from "@/components/ui/Badge";
import { Skeleton } from "@/components/ui/Spinner";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import {
    Table, TableHeader, TableBody, TableRow, TableHead, TableCell, TableEmpty,
} from "@/components/ui/Table";
import { formatRelative } from "@/lib/utils";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
    ticketService,
    type TicketPriority,
    type TicketStatus,
    type Ticket,
} from "@/lib/api";
import { toast } from "sonner";
import { useAuthStore } from "@/store/authStore";

const statusVariant: Record<string, "info" | "warning" | "success" | "muted"> = {
    OPEN: "info",
    IN_PROGRESS: "warning",
    RESOLVED: "success",
    CLOSED: "muted",
};

const STATUS_OPTIONS = [
    { label: "Open", value: "OPEN" },
    { label: "In progress", value: "IN_PROGRESS" },
    { label: "Resolved", value: "RESOLVED" },
    { label: "Closed", value: "CLOSED" },
];

export default function TicketsPage() {
    const user = useAuthStore((s) => s.user);
    const isCloudUser = user?.role === "CLOUD_USER";
    const qc = useQueryClient();
    const [search, setSearch] = useState("");

    const [showCreate, setShowCreate] = useState(false);
    const [editTicket, setEditTicket] = useState<Ticket | null>(null);
    const [submitting, setSubmitting] = useState(false);
    const [updatingStatusId, setUpdatingStatusId] = useState<string | null>(null);

    const [selectedIds, setSelectedIds] = useState<string[]>([]);

    const [form, setForm] = useState({
        subject: "",
        description: "",
        priority: "NORMAL" as TicketPriority,
        customer_phone: "",
        customer_name: "",
        account_type: "" as "VM" | "RENTAL" | "",
        server_name: "",
    });

    const { data: cloudUsers = [] } = useQuery({ queryKey: ["ticket-cloud-users"], queryFn: ticketService.cloudUsers, enabled: !isCloudUser });

    const { data, isLoading } = useQuery({
        queryKey: ["tickets", search],
        queryFn: () => ticketService.list({ search: search || undefined }),
        refetchInterval: 10000,
    });

    const rows = data?.results ?? [];

    const handleFormSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setSubmitting(true);
        try {
            if (editTicket) {
                await ticketService.update(editTicket.id, form);
                toast.success("Ticket updated successfully");
            } else {
                await ticketService.create(form);
                toast.success("Ticket created successfully");
            }
            setShowCreate(false);
            setEditTicket(null);
            setForm({ subject: "", description: "", priority: "NORMAL", customer_phone: "", customer_name: "", account_type: "", server_name: "" });
            qc.invalidateQueries({ queryKey: ["tickets"] });
        } catch {
            toast.error(editTicket ? "Failed to update ticket" : "Failed to create ticket");
        } finally {
            setSubmitting(false);
        }
    };

    const handleEditClick = (ticket: Ticket) => {
        setForm({
            subject: ticket.subject,
            description: ticket.description,
            priority: ticket.priority,
            customer_phone: ticket.customer_phone,
            customer_name: ticket.customer_name,
            account_type: ticket.account_type as "VM" | "RENTAL" | "",
            server_name: ticket.server_name,
        });
        setEditTicket(ticket);
        setShowCreate(false);
    };

    const handleStatusChange = async (id: string, status: TicketStatus) => {
        setUpdatingStatusId(id);
        try {
            await ticketService.updateStatus(id, status);
            toast.success("Status updated");
            qc.invalidateQueries({ queryKey: ["tickets"] });
            // keep detail cache in sync if that ticket is open elsewhere
            qc.invalidateQueries({ queryKey: ["ticket", id] });
        } catch {
            toast.error("Failed to update status");
        } finally {
            setUpdatingStatusId(null);
        }
    };

    const handleDelete = async (id: string) => {
        if (!confirm("Are you sure you want to delete this ticket?")) return;
        try {
            await ticketService.delete(id);
            toast.success("Ticket deleted");
            setSelectedIds((prev) => prev.filter((x) => x !== id));
            qc.invalidateQueries({ queryKey: ["tickets"] });
        } catch {
            toast.error("Failed to delete ticket");
        }
    };

    const handleBulkDelete = async () => {
        if (!confirm(`Delete ${selectedIds.length} selected ticket(s)?`)) return;
        try {
            await ticketService.bulkDelete(selectedIds);
            toast.success("Selected tickets deleted");
            setSelectedIds([]);
            qc.invalidateQueries({ queryKey: ["tickets"] });
        } catch {
            toast.error("Failed to delete tickets");
        }
    };

    const toggleAll = (checked: boolean) => {
        if (checked) setSelectedIds(rows.map((r) => r.id));
        else setSelectedIds([]);
    };

    const toggleOne = (id: string) => {
        setSelectedIds((prev) =>
            prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
        );
    };

    const closeForm = () => {
        setShowCreate(false);
        setEditTicket(null);
        setForm({ subject: "", description: "", priority: "NORMAL", customer_phone: "", customer_name: "", account_type: "", server_name: "" });
    };

    return (
        <div className="space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                    <h2 className="text-xl font-bold text-[var(--color-foreground)] flex items-center gap-2">
                        <TicketIcon className="h-5 w-5" /> Tickets
                    </h2>
                    <p className="text-sm text-[var(--color-muted-foreground)]">
                        Raise and track support requests
                    </p>
                </div>
                <div className="flex gap-2">
                    {selectedIds.length > 0 && (
                        <Button
                            variant="danger"
                            icon={<Trash2 className="h-4 w-4" />}
                            onClick={handleBulkDelete}
                        >
                            Delete Selected ({selectedIds.length})
                        </Button>
                    )}
                    <Button
                        icon={<Plus className="h-4 w-4" />}
                        onClick={() => {
                            setEditTicket(null);
                            setForm({ subject: "", description: "", priority: "NORMAL", customer_phone: "", customer_name: "", account_type: "", server_name: "" });
                            setShowCreate((v) => !v);
                        }}
                    >
                        New Ticket
                    </Button>
                </div>
            </div>

            {(showCreate || editTicket) && (
                <Card>
                    <CardHeader>
                        <CardTitle className="text-base">
                            {editTicket ? "Edit Ticket" : "Create Ticket"}
                        </CardTitle>
                    </CardHeader>
                    <CardContent>
                        <form onSubmit={handleFormSubmit} className="space-y-3">
                            {!isCloudUser && <>
                                <Input label="Phone no." required value={form.customer_phone} onChange={(e) => setForm((p) => ({ ...p, customer_phone: e.target.value }))} />
                                <Input label="Customer name" required value={form.customer_name} onChange={(e) => setForm((p) => ({ ...p, customer_name: e.target.value }))} />
                                <Select label="User" required value={form.account_type} onChange={(e) => setForm((p) => ({ ...p, account_type: e.target.value as "VM" | "RENTAL" | "" }))} options={[{label:"Select user type",value:""},{label:"VM",value:"VM"},{label:"Rental",value:"RENTAL"}]} />
                                <Input label="Server name" value={form.server_name} onChange={(e) => setForm((p) => ({ ...p, server_name: e.target.value }))} />
                            </>}
                            <Textarea
                                label="Problem description"
                                required
                                value={form.description}
                                onChange={(e) =>
                                    setForm((p) => ({ ...p, description: e.target.value }))
                                }
                            />
                            {!isCloudUser && <Select
                                label="Priority"
                                value={form.priority}
                                onChange={(e) =>
                                    setForm((p) => ({
                                        ...p,
                                        priority: e.target.value as TicketPriority,
                                    }))
                                }
                                options={[
                                    { label: "Low", value: "LOW" },
                                    { label: "Normal", value: "NORMAL" },
                                    { label: "High", value: "HIGH" },
                                    { label: "Urgent", value: "URGENT" },
                                ]}
                            />}
                            <div className="flex justify-end gap-2">
                                <Button type="button" variant="outline" onClick={closeForm}>
                                    Cancel
                                </Button>
                                <Button type="submit" loading={submitting}>
                                    {editTicket ? "Save Changes" : "Submit"}
                                </Button>
                            </div>
                        </form>
                    </CardContent>
                </Card>
            )}

            <Card>
                <CardContent className="py-3">
                    <Input
                        placeholder="Search tickets…"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        leftIcon={<Search className="h-4 w-4" />}
                    />
                </CardContent>
            </Card>

            <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-card)] overflow-hidden">
                <Table>
                    <TableHeader>
                        <TableRow>
                            <TableHead className="w-12 text-center">
                                <input
                                    type="checkbox"
                                    className="rounded border-gray-300"
                                    checked={rows.length > 0 && selectedIds.length === rows.length}
                                    onChange={(e) => toggleAll(e.target.checked)}
                                />
                            </TableHead>
                            <TableHead>Customer / Problem</TableHead>
                            <TableHead className="w-44">Status</TableHead>
                            <TableHead className="hidden md:table-cell">Priority</TableHead>
                            <TableHead className="hidden lg:table-cell">Updated</TableHead>
                            <TableHead className="text-right">Actions</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {isLoading ? (
                            Array.from({ length: 3 }).map((_, i) => (
                                <TableRow key={i}>
                                    <TableCell colSpan={6}>
                                        <Skeleton className="h-10 w-full" />
                                    </TableCell>
                                </TableRow>
                            ))
                        ) : rows.length === 0 ? (
                            <TableEmpty message="No tickets yet" />
                        ) : (
                            rows.map((t) => (
                                <TableRow key={t.id}>
                                    <TableCell className="text-center">
                                        <input
                                            type="checkbox"
                                            className="rounded border-gray-300 cursor-pointer"
                                            checked={selectedIds.includes(t.id)}
                                            onChange={() => toggleOne(t.id)}
                                        />
                                    </TableCell>
                                    <TableCell>
                                        <p className="font-medium text-[var(--color-foreground)]">
                                            {t.customer_name || t.cloud_user_name || t.subject}
                                        </p>
                                        <p className="text-xs text-[var(--color-muted-foreground)]">
                                            {[t.customer_phone, t.account_type, t.server_name].filter(Boolean).join(" · ") || t.created_by_name}
                                        </p>
                                        <p className="mt-1 max-w-lg truncate text-xs text-[var(--color-muted-foreground)]">{t.description}</p>
                                    </TableCell>
                                    <TableCell>
                                        <div className="flex items-center gap-2 min-w-[9.5rem]">
                                                <Select
                                                value={t.status}
                                                    disabled={isCloudUser || updatingStatusId === t.id}
                                                onChange={(e) =>
                                                    handleStatusChange(
                                                        t.id,
                                                        e.target.value as TicketStatus
                                                    )
                                                }
                                                options={STATUS_OPTIONS}
                                            />
                                        </div>
                                    </TableCell>
                                    <TableCell className="hidden md:table-cell">
                                        <Badge variant="info">{t.priority}</Badge>
                                    </TableCell>
                                    <TableCell className="hidden lg:table-cell text-xs text-[var(--color-muted-foreground)]">
                                        {formatRelative(t.updated_at)}
                                    </TableCell>
                                    <TableCell className="text-right">
                                        <div className="flex justify-end gap-1 items-center">
                                            <Button
                                                size="xs"
                                                variant="ghost"
                                                icon={<Edit className="h-3.5 w-3.5" />}
                                                onClick={() => handleEditClick(t)}
                                                disabled={isCloudUser}
                                            />
                                            <Button
                                                size="xs"
                                                variant="ghost"
                                                className="text-[var(--color-destructive)] hover:opacity-80"
                                                icon={<Trash2 className="h-3.5 w-3.5" />}
                                                onClick={() => handleDelete(t.id)}
                                                disabled={isCloudUser}
                                            />
                                            <Link href={`/tickets/${t.id}`}>
                                                <Button size="xs" variant="outline">
                                                    View
                                                </Button>
                                            </Link>
                                        </div>
                                    </TableCell>
                                </TableRow>
                            ))
                        )}
                    </TableBody>
                </Table>
            </div>
        </div>
    );
}
