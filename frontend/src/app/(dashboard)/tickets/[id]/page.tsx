"use client";

import { use, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Send } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Textarea } from "@/components/ui/Textarea";
import { Select } from "@/components/ui/Select";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/Card";
import { Spinner } from "@/components/ui/Spinner";
import { formatDateTime } from "@/lib/utils";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ticketService, type TicketStatus } from "@/lib/api";
import { toast } from "sonner";
import { ROUTES } from "@/lib/routes";
import { useAuthStore } from "@/store/authStore";

export default function TicketDetailPage({ params }: { params: Promise<{ id: string }> }) {
    const { id } = use(params);
    const qc = useQueryClient();
    const [message, setMessage] = useState("");
    const [sending, setSending] = useState(false);
    const isCloudUser = useAuthStore((s) => s.user?.role === "CLOUD_USER");

    const { data: ticket, isLoading } = useQuery({
        queryKey: ["ticket", id],
        queryFn: () => ticketService.get(id),
        refetchInterval: 10000,
    });

    const { data: messages = [] } = useQuery({
        queryKey: ["ticket-messages", id],
        queryFn: () => ticketService.listMessages(id),
        enabled: !isCloudUser,
    });

    const send = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!message.trim()) return;
        setSending(true);
        try {
            await ticketService.addMessage(id, message.trim());
            setMessage("");
            qc.invalidateQueries({ queryKey: ["ticket-messages", id] });
        } catch {
            toast.error("Failed to send message");
        } finally {
            setSending(false);
        }
    };

    const changeStatus = async (status: TicketStatus) => {
        try {
            await ticketService.updateStatus(id, status);
            qc.invalidateQueries({ queryKey: ["ticket", id] });
            toast.success("Status updated");
        } catch {
            toast.error("Failed to update status");
        }
    };

    if (isLoading || !ticket) {
        return (
            <div className="flex justify-center py-24">
                <Spinner size="lg" />
            </div>
        );
    }

    return (
        <div className="max-w-3xl space-y-5">
            {/* Header – forced theme colors so title + back are always visible */}
            <div className="flex items-center gap-3">
                <Link href={ROUTES.TICKETS}>
                    <Button
                        variant="ghost"
                        size="sm"
                        className="shrink-0 hover:bg-muted"
                        style={{ color: "var(--color-foreground)" }}
                    >
                        <ArrowLeft
                            className="h-4 w-4"
                            style={{ color: "var(--color-foreground)" }}
                        />
                    </Button>
                </Link>

                <div className="flex-1 min-w-0">
                    <h2
                        className="text-xl font-bold tracking-tight break-words"
                        style={{ color: "var(--color-foreground)" }}
                    >
                        {ticket.subject}
                    </h2>
                    <div className="mt-1.5 flex flex-wrap gap-2">
                        <Badge variant="info">{ticket.priority}</Badge>
                        <Badge variant="muted">{ticket.status}</Badge>
                        {ticket.customer_phone && <Badge variant="muted">{ticket.customer_phone}</Badge>}
                    </div>
                </div>
            </div>

            {isCloudUser && (
                <Card><CardContent className="py-4">
                    <p className="mb-2 text-sm font-semibold">Problem description</p>
                    <p className="whitespace-pre-wrap text-sm">{ticket.description}</p>
                </CardContent></Card>
            )}
            {!isCloudUser && <>
            {/* Conversation card – forced theme colors */}
            <Card
                className="border"
                style={{
                    backgroundColor: "var(--color-card)",
                    color: "var(--color-card-foreground)",
                    borderColor: "var(--color-border)",
                }}
            >
                <CardHeader className="flex flex-row items-center justify-between gap-3 space-y-0 pb-3">
                    <CardTitle
                        className="text-base font-semibold"
                        style={{ color: "var(--color-card-foreground)" }}
                    >
                        Conversation
                    </CardTitle>
                    <div className="w-[150px] shrink-0">
                        <Select
                            value={ticket.status}
                            disabled={isCloudUser}
                            onChange={(e) => changeStatus(e.target.value as TicketStatus)}
                            options={[
                                { label: "Open", value: "OPEN" },
                                { label: "In progress", value: "IN_PROGRESS" },
                                { label: "Resolved", value: "RESOLVED" },
                                { label: "Closed", value: "CLOSED" },
                            ]}
                        />
                    </div>
                </CardHeader>

                <CardContent className="space-y-4">
                    {/* Original description */}
                    <div
                        className="rounded-lg border px-4 py-3 text-sm"
                        style={{
                            backgroundColor: "var(--color-secondary)",
                            color: "var(--color-secondary-foreground)",
                            borderColor: "var(--color-border)",
                        }}
                    >
                        {ticket.description}
                    </div>

                    {/* Messages */}
                    {messages.map((m) => (
                        <div
                            key={m.id}
                            className="rounded-lg border px-4 py-3 text-sm"
                            style={
                                m.is_staff
                                    ? {
                                        backgroundColor: "color-mix(in oklab, var(--color-primary) 12%, transparent)",
                                        borderColor: "color-mix(in oklab, var(--color-primary) 40%, transparent)",
                                        color: "var(--color-foreground)",
                                    }
                                    : {
                                        backgroundColor: "var(--color-muted)",
                                        borderColor: "var(--color-border)",
                                        color: "var(--color-foreground)",
                                    }
                            }
                        >
                            <div className="mb-1.5 flex items-center justify-between gap-2 text-xs">
                                <span
                                    className="font-semibold"
                                    style={{ color: "var(--color-foreground)" }}
                                >
                                    {m.sender_name}
                                </span>
                                <span style={{ color: "var(--color-muted-foreground)" }}>
                                    {formatDateTime(m.created_at)}
                                </span>
                            </div>
                            <p
                                className="whitespace-pre-wrap leading-relaxed"
                                style={{ color: "var(--color-foreground)" }}
                            >
                                {m.message}
                            </p>
                        </div>
                    ))}

                    {/* Reply */}
                    <form onSubmit={send} className="space-y-3 pt-1">
                        <Textarea
                            placeholder="Write a reply…"
                            value={message}
                            onChange={(e) => setMessage(e.target.value)}
                            className="min-h-[90px]"
                        />
                        <div className="flex justify-end">
                            <Button
                                type="submit"
                                loading={sending}
                                icon={<Send className="h-4 w-4" />}
                            >
                                Send
                            </Button>
                        </div>
                    </form>
                </CardContent>
            </Card>
            </>}
        </div>
    );
}
