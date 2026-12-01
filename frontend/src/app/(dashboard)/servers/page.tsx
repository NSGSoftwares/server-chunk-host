"use client";

import { useState } from "react";
import Link from "next/link";
import {
    Plus, Search, HardDrive, Trash2, Eye, Edit, RefreshCw,
    ArrowDown, ArrowUp,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Card, CardContent } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Spinner";
import {
    Table, TableHeader, TableBody, TableRow, TableHead, TableCell, TableEmpty,
} from "@/components/ui/Table";
import { formatRelative, formatUptime } from "@/lib/utils";
import { useQueryClient } from "@tanstack/react-query";
import { useServers } from "@/lib/queries/useServers";
import { serverService } from "@/lib/api/serverService";
import { ServerStatusDot } from "@/components/servers/ServerStatusBadge";
import { OSIcon } from "@/components/servers/OSIcon";
import { MiniGauge } from "@/components/servers/MiniGauge";
import { toast } from "sonner";
import { ROUTES } from "@/lib/routes";
import { PageGuard } from "@/components/rbac/PageGuard";
import { Can } from "@/components/rbac/Can";
import { Privilege, PartnerPrivilege } from "@/lib/privileges";

export default function ServersPage() {
    return (
        <PageGuard
            roles={["SUPER_ADMIN", "EMPLOYEE", "PARTNER"]}
            privilege={[Privilege.VIEW_SERVERS]}
            partnerPrivilege={[PartnerPrivilege.PARTNER_VIEW_SERVERS]}
        >
            <ServersList />
        </PageGuard>
    );
}

function ServersList() {
    const qc = useQueryClient();
    const [search, setSearch] = useState("");
    const { data, isLoading, isFetching } = useServers({ search: search || undefined });
    const rows = data?.results ?? [];

    const remove = async (id: string, name: string) => {
        if (!confirm(`Remove server "${name}"? The agent will be flagged for uninstall.`)) return;
        try {
            await serverService.remove(id);
            toast.success("Server removed");
            qc.invalidateQueries({ queryKey: ["servers"] });
        } catch {
            toast.error("Failed to remove server");
        }
    };

    const fmtBps = (bps: number | null) => {
        if (bps == null) return "—";
        if (bps < 1024) return `${bps} B/s`;
        if (bps < 1024 * 1024) return `${(bps / 1024).toFixed(2)} KB/s`;
        return `${(bps / 1024 / 1024).toFixed(2)} MB/s`;
    };

    return (
        <div className="space-y-5">
            {/* Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                    <h2 className="text-xl font-bold text-[var(--color-foreground)] flex items-center gap-2">
                        <HardDrive className="h-5 w-5 text-[var(--color-primary)]" />
                        Servers
                        <span className="text-sm font-normal text-[var(--color-muted-foreground)]">
                            Manage servers
                        </span>
                    </h2>
                    <p className="text-sm text-[var(--color-muted-foreground)]">
                        All machines with the CloudPanel agent installed
                    </p>
                </div>
                <div className="flex gap-2">
                    <Button
                        variant="outline"
                        size="sm"
                        icon={<RefreshCw className={`h-4 w-4 ${isFetching ? "animate-spin" : ""}`} />}
                        onClick={() => qc.invalidateQueries({ queryKey: ["servers"] })}
                    >
                        Refresh
                    </Button>
                    <Can roles={["SUPER_ADMIN", "EMPLOYEE"]} privilege={Privilege.REGISTER_SERVER}>
                        <Link href={ROUTES.SERVERS_REGISTER}>
                            <Button icon={<Plus className="h-4 w-4" />}>Add Server</Button>
                        </Link>
                    </Can>
                </div>
            </div>

            {/* Search */}
            <Card>
                <CardContent className="py-3">
                    <Input
                        placeholder="Search by name, hostname, IP, group…"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        leftIcon={<Search className="h-4 w-4" />}
                    />
                </CardContent>
            </Card>

            {/* Table */}
            <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-card)] overflow-x-auto">
                <Table>
                    <TableHeader>
                        <TableRow>
                            <TableHead className="w-10"></TableHead>
                            <TableHead className="w-14">ID</TableHead>
                            <TableHead>Name</TableHead>
                            <TableHead>Group</TableHead>
                            <TableHead className="text-center">OS</TableHead>
                            <TableHead className="text-center">CPU</TableHead>
                            <TableHead className="text-center">RAM</TableHead>
                            <TableHead className="text-center">Disk</TableHead>
                            <TableHead className="text-center">Load</TableHead>
                            <TableHead>Net</TableHead>
                            <TableHead className="text-center">Uptime</TableHead>
                            <TableHead>Last Seen</TableHead>
                            <TableHead className="text-right">Actions</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {isLoading ? (
                            Array.from({ length: 5 }).map((_, i) => (
                                <TableRow key={i}>
                                    <TableCell colSpan={13}>
                                        <Skeleton className="h-10 w-full" />
                                    </TableCell>
                                </TableRow>
                            ))
                        ) : rows.length === 0 ? (
                            <TableEmpty message="No servers registered yet. Click 'Add Server' to install the agent on a new machine." />
                        ) : (
                            rows.map((s, i) => (
                                <TableRow key={s.id} className="hover:bg-[var(--color-muted)]/30">
                                    {/* Status dot */}
                                    <TableCell>
                                        <ServerStatusDot status={s.status} />
                                    </TableCell>

                                    {/* ID */}
                                    <TableCell className="text-xs text-[var(--color-muted-foreground)] tabular-nums">
                                        {i + 1}
                                    </TableCell>

                                    {/* Name */}
                                    <TableCell>
                                        <Link
                                            href={`${ROUTES.SERVERS}/${s.id}`}
                                            className="font-medium text-[var(--color-foreground)] hover:text-[var(--color-primary)] hover:underline"
                                        >
                                            {s.name || s.hostname}
                                        </Link>
                                        {s.is_default && (
                                            <span className="ml-2 rounded-full bg-[var(--color-primary)]/10 px-1.5 py-0.5 text-[9px] font-semibold text-[var(--color-primary)]">
                                                DEFAULT
                                            </span>
                                        )}
                                    </TableCell>

                                    {/* Group */}
                                    <TableCell className="text-sm text-[var(--color-muted-foreground)]">
                                        {s.group || "—"}
                                    </TableCell>

                                    {/* OS icon */}
                                    <TableCell className="text-center">
                                        <div className="inline-block">
                                            <OSIcon os={s.os_family} size={22} />
                                        </div>
                                    </TableCell>

                                    {/* CPU gauge */}
                                    <TableCell className="text-center">
                                        <MiniGauge value={s.cpu_percent} />
                                    </TableCell>

                                    {/* RAM gauge */}
                                    <TableCell className="text-center">
                                        <MiniGauge value={s.ram_percent} />
                                    </TableCell>

                                    {/* Disk gauge */}
                                    <TableCell className="text-center">
                                        <MiniGauge value={s.disk_percent} />
                                    </TableCell>

                                    {/* Load */}
                                    <TableCell className="text-center text-sm font-semibold tabular-nums">
                                        {s.load_1?.toFixed(2) ?? "—"}
                                    </TableCell>

                                    {/* Net */}
                                    <TableCell className="text-xs">
                                        {s.net_in_bps != null || s.net_out_bps != null ? (
                                            <div className="space-y-0.5">
                                                <div className="flex items-center gap-1 text-emerald-500">
                                                    <ArrowDown className="h-3 w-3" />
                                                    <span className="tabular-nums">{fmtBps(s.net_in_bps)}</span>
                                                </div>
                                                <div className="flex items-center gap-1 text-blue-500">
                                                    <ArrowUp className="h-3 w-3" />
                                                    <span className="tabular-nums">{fmtBps(s.net_out_bps)}</span>
                                                </div>
                                            </div>
                                        ) : (
                                            <span className="text-[var(--color-muted-foreground)]">—</span>
                                        )}
                                    </TableCell>

                                    {/* Uptime dots */}
                                    <TableCell className="text-center">
                                        <div className="inline-flex gap-1">
                                            {[0, 1, 2].map((idx) => (
                                                <ServerStatusDot
                                                    key={idx}
                                                    status={s.status === "ONLINE" ? "ONLINE" : "OFFLINE"}
                                                    size="sm"
                                                />
                                            ))}
                                        </div>
                                    </TableCell>

                                    {/* Last seen */}
                                    <TableCell className="text-xs text-[var(--color-muted-foreground)]">
                                        {s.last_seen_at ? (
                                            formatRelative(s.last_seen_at)
                                        ) : (
                                            <>
                                                <span>—</span>
                                                <br />
                                                <span className="italic">Never Seen</span>
                                            </>
                                        )}
                                    </TableCell>

                                    {/* Actions */}
                                    <TableCell className="text-right">
                                        <div className="flex justify-end gap-1">
                                            <Link href={`${ROUTES.SERVERS}/${s.id}`}>
                                                <Button size="xs" variant="outline" icon={<Eye className="h-3.5 w-3.5" />} />
                                            </Link>
                                            <Can roles={["SUPER_ADMIN", "EMPLOYEE"]} privilege={Privilege.MANAGE_SERVERS}>
                                                <Link href={ROUTES.SERVERS_EDIT(s.id)}>
                                                    <Button size="xs" variant="outline" icon={<Edit className="h-3.5 w-3.5" />} />
                                                </Link>
                                            </Can>
                                            <Can roles={["SUPER_ADMIN", "EMPLOYEE"]} privilege={Privilege.DELETE_SERVER}>
                                                <Button
                                                    size="xs"
                                                    variant="danger"
                                                    icon={<Trash2 className="h-3.5 w-3.5" />}
                                                    onClick={() => remove(s.id, s.name)}
                                                />
                                            </Can>
                                        </div>
                                    </TableCell>
                                </TableRow>
                            ))
                        )}
                    </TableBody>
                </Table>
            </div>

            {rows.length > 0 && (
                <p className="text-xs text-[var(--color-muted-foreground)]">
                    Showing 1 to {rows.length} of {data?.count ?? rows.length} entries
                </p>
            )}
        </div>
    );
}
