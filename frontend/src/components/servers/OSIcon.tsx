import type { OSFamily } from "@/types/server.types";
import { Server as ServerIcon } from "lucide-react";

const COLORS: Record<OSFamily, string> = {
    windows: "text-blue-500",
    ubuntu: "text-orange-500",
    debian: "text-rose-500",
    centos: "text-purple-500",
    cloudlinux: "text-cyan-500",
    rhel: "text-red-500",
    fedora: "text-blue-600",
    alpine: "text-blue-400",
    arch: "text-sky-500",
    linux: "text-yellow-500",
    unknown: "text-[var(--color-muted-foreground)]",
};

const LABELS: Record<OSFamily, string> = {
    windows: "Windows",
    ubuntu: "Ubuntu",
    debian: "Debian",
    centos: "CentOS",
    cloudlinux: "CloudLinux",
    rhel: "RHEL",
    fedora: "Fedora",
    alpine: "Alpine",
    arch: "Arch",
    linux: "Linux",
    unknown: "Unknown OS",
};

export function OSIcon({ os, size = 20 }: { os: OSFamily; size?: number }) {
    return (
        <div
            title={LABELS[os]}
            className={`inline-flex items-center justify-center rounded ${COLORS[os]}`}
            style={{ width: size, height: size }}
        >
            <ServerIcon style={{ width: size * 0.8, height: size * 0.8 }} />
        </div>
    );
}