import type { ServerStatus } from "@/types/server.types";

const COLORS: Record<ServerStatus, string> = {
    ONLINE: "bg-emerald-500",
    DEGRADED: "bg-amber-500",
    OFFLINE: "bg-gray-400",
    UNREGISTERED: "bg-slate-500",
};

const LABELS: Record<ServerStatus, string> = {
    ONLINE: "Online",
    DEGRADED: "Degraded",
    OFFLINE: "Offline",
    UNREGISTERED: "Unregistered",
};

export function ServerStatusDot({ status, size = "md" }: { status: ServerStatus; size?: "sm" | "md" | "lg" }) {
    const sizeCls = size === "sm" ? "h-2.5 w-2.5" : size === "lg" ? "h-4 w-4" : "h-3 w-3";
    return (
        <span
            title={LABELS[status]}
            className={`inline-block rounded-full ${sizeCls} ${COLORS[status]} ${status === "ONLINE" ? "shadow-[0_0_0_3px_rgba(16,185,129,0.15)]" : ""
                }`}
        />
    );
}

export function ServerStatusBadge({ status }: { status: ServerStatus }) {
    return (
        <span className="inline-flex items-center gap-2 rounded-full border border-[var(--color-border)] bg-[var(--color-card)] px-2.5 py-1 text-xs font-medium text-[var(--color-foreground)]">
            <ServerStatusDot status={status} size="sm" />
            {LABELS[status]}
        </span>
    );
}