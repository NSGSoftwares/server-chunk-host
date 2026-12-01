"use client";

import { useMemo } from "react";
import { Select } from "@/components/ui/Select";
import { useServerOptions, isAgentOnline } from "@/lib/queries/useServers";
import { Server as ServerIcon, Cpu, MemoryStick, HardDrive, Activity } from "lucide-react";
import { ServerStatusDot } from "@/components/servers/ServerStatusBadge";
import { OSIcon } from "@/components/servers/OSIcon";
import type { Server } from "@/types/server.types";
import { useAuthStore } from "@/store/authStore";

interface Props {
    value: string;
    onChange: (id: string) => void;
    label?: string;
    required?: boolean;
    hint?: string;
    onlyOnline?: boolean;
    allowedIds?: string[];
    forSubscriptionType?: "VM" | "RENTAL";
}

export function ServerPickerField({
    value, onChange, label = "Target Server",
    required, hint = "Only machines with the CloudPanel agent installed are listed.",
    onlyOnline = true, allowedIds, forSubscriptionType,
}: Props) {
    const { data: opts = [], isLoading } = useServerOptions();
    const isSuperAdmin = useAuthStore((s) => s.hasRole("SUPER_ADMIN"));

    let filtered = onlyOnline ? opts.filter((o) => !o.disabled) : opts;

    // Filter by explicitly allowed IDs if provided
    if (allowedIds) {
        filtered = filtered.filter(o => allowedIds.includes(o.value));
    }

    const options = [
        { label: isLoading ? "Loading servers…" : "-- Select target server --", value: "" },
        ...filtered.map((o) => {
            const raw = o.raw as Server;
            const isReserved = Boolean(raw?.is_vm_reserved);
            const hasRentalConflict = forSubscriptionType === "VM" && raw?.can_assign_vm === false && !isReserved;
            const isDisabled = Boolean(o.disabled) || (forSubscriptionType ? (isReserved || hasRentalConflict) : false);

            let suffix = "";
            if (isReserved) {
                suffix = ` • [RESERVED for VM @${raw?.reserved_by_vm_user?.username || "user"}]`;
            } else if (hasRentalConflict) {
                suffix = ` • [In Use by Cloud/Rental Users]`;
            }

            return {
                label: `${o.label}${suffix}`,
                value: o.value,
                disabled: isDisabled,
            };
        }),
    ];

    const selectedServer = useMemo<Server | null>(() => {
        if (!value) return null;
        const matched = opts.find((o) => o.value === value);
        return (matched?.raw as Server) || null;
    }, [value, opts]);

    return (
        <div className="space-y-3">
            {/* Selected Server Metrics & Basic Details displayed ABOVE the selection */}
            {selectedServer && (
                <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-card)] p-3.5 space-y-2.5 shadow-sm">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--color-border)] pb-2">
                        <div className="flex items-center gap-2">
                            <ServerIcon className="h-4 w-4 text-blue-500 shrink-0" />
                            <span className="text-sm font-semibold text-[var(--color-foreground)]">
                                {selectedServer.name}{isSuperAdmin && (selectedServer.hostname || selectedServer.ip_address) ? ` (${selectedServer.hostname || selectedServer.ip_address})` : ""}
                            </span>
                            <ServerStatusDot status={selectedServer.status} size="sm" />
                        </div>
                        <span className="text-xs text-[var(--color-muted-foreground)] flex items-center gap-1.5">
                            <OSIcon os={selectedServer.os_family} size={14} />
                            {selectedServer.os_version || selectedServer.os_family}
                        </span>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                        <div className="rounded-lg bg-[var(--color-muted)]/30 p-2 border border-[var(--color-border)]/50">
                            <div className="flex items-center gap-1.5 text-[var(--color-muted-foreground)] font-medium mb-1">
                                <Cpu className="h-3.5 w-3.5 text-blue-500 shrink-0" />
                                <span>CPU</span>
                            </div>
                            <p className="font-semibold text-[var(--color-foreground)]">
                                {selectedServer.cpu_cores ? `${selectedServer.cpu_cores} Cores` : "—"}
                                {selectedServer.cpu_percent != null ? ` (${selectedServer.cpu_percent.toFixed(0)}%)` : ""}
                            </p>
                            <p className="text-[10px] text-[var(--color-muted-foreground)] truncate" title={selectedServer.cpu_model || undefined}>
                                {selectedServer.cpu_model || "CPU Model N/A"}
                            </p>
                        </div>

                        <div className="rounded-lg bg-[var(--color-muted)]/30 p-2 border border-[var(--color-border)]/50">
                            <div className="flex items-center gap-1.5 text-[var(--color-muted-foreground)] font-medium mb-1">
                                <MemoryStick className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
                                <span>RAM</span>
                            </div>
                            <p className="font-semibold text-[var(--color-foreground)]">
                                {selectedServer.ram_total_mb
                                    ? `${(selectedServer.ram_total_mb / 1024).toFixed(1)} GB`
                                    : "—"}
                            </p>
                            <p className="text-[10px] text-[var(--color-muted-foreground)] truncate">
                                {selectedServer.ram_used_mb
                                    ? `${(selectedServer.ram_used_mb / 1024).toFixed(1)} GB Used (${selectedServer.ram_percent ?? Math.round(((selectedServer.ram_used_mb || 0) / (selectedServer.ram_total_mb || 1)) * 100)}%)`
                                    : "RAM usage N/A"}
                            </p>
                        </div>

                        <div className="rounded-lg bg-[var(--color-muted)]/30 p-2 border border-[var(--color-border)]/50">
                            <div className="flex items-center gap-1.5 text-[var(--color-muted-foreground)] font-medium mb-1">
                                <HardDrive className="h-3.5 w-3.5 text-purple-500 shrink-0" />
                                <span>Disk</span>
                            </div>
                            <p className="font-semibold text-[var(--color-foreground)]">
                                {selectedServer.disk_total_gb ? `${selectedServer.disk_total_gb.toFixed(0)} GB` : "—"}
                            </p>
                            <p className="text-[10px] text-[var(--color-muted-foreground)] truncate">
                                {selectedServer.disk_used_gb ? `${selectedServer.disk_used_gb.toFixed(0)} GB Used (${selectedServer.disk_percent?.toFixed(0) ?? 0}%)` : "Disk usage N/A"}
                            </p>
                        </div>

                        <div className="rounded-lg bg-[var(--color-muted)]/30 p-2 border border-[var(--color-border)]/50">
                            <div className="flex items-center gap-1.5 text-[var(--color-muted-foreground)] font-medium mb-1">
                                <Activity className="h-3.5 w-3.5 text-amber-500 shrink-0" />
                                <span>Details</span>
                            </div>
                            <p className="font-semibold text-[var(--color-foreground)] truncate">
                                {isSuperAdmin ? (selectedServer.ip_address || selectedServer.hostname || "No IP") : "Server resources"}
                            </p>
                            <p className="text-[10px] text-[var(--color-muted-foreground)]">
                                Ping: {selectedServer.ping_latency_ms != null ? `${selectedServer.ping_latency_ms.toFixed(1)} ms` : "—"} · Agent {isAgentOnline(selectedServer) ? "Online" : "Offline"}
                            </p>
                        </div>
                    </div>
                    {isSuperAdmin && <div className="grid gap-2 border-t border-[var(--color-border)] pt-2 text-xs sm:grid-cols-3">
                        <p><span className="text-[var(--color-muted-foreground)]">BM:</span> {selectedServer.bm_machine || "—"}</p>
                        <p><span className="text-[var(--color-muted-foreground)]">Connection host:</span> {selectedServer.user_connection_host || "—"}</p>
                        <p><span className="text-[var(--color-muted-foreground)]">Connection IP:</span> {selectedServer.user_connection_ip || "—"}</p>
                    </div>}

                    {selectedServer.is_vm_reserved ? (
                        <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-600 dark:text-red-400 font-medium">
                            Reserved exclusively for VM user @{selectedServer.reserved_by_vm_user?.username || "user"}. Cannot be used for another user.
                        </div>
                    ) : forSubscriptionType === "VM" && selectedServer.can_assign_vm === false ? (
                        <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-600 dark:text-amber-400 font-medium">
                            This server already has Cloud/Rental users assigned. A VM user requires a dedicated server.
                        </div>
                    ) : forSubscriptionType === "VM" ? (
                        <div className="rounded-lg border border-blue-500/30 bg-blue-500/10 px-3 py-2 text-xs text-blue-600 dark:text-blue-400 font-medium">
                            Dedicated VM Server: Selecting this server will reserve it exclusively for this VM user. Auto-shutdown on expiry/disablement is enabled.
                        </div>
                    ) : null}
                </div>
            )}

            <Select
                label={label}
                required={required}
                value={value}
                onChange={(e) => onChange(e.target.value)}
                options={options}
                hint={allowedIds && allowedIds.length === 0 && !isLoading ? "No servers are allowed for this type. Check settings." : hint}
            />
        </div>
    );
}
