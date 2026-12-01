"use client";

import { usePathname } from "next/navigation";
import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import { useTheme } from "next-themes";
import {
    Menu,
    Bell,
    Sun,
    Moon,
    RefreshCw,
    Wifi,
    WifiOff,
    Server as ServerIcon,
    ChevronDown,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Select } from "@/components/ui/Select";
import { useAlerts } from "@/lib/queries/useAlerts";
import { useServerOptions } from "@/lib/queries/useServers";
import { useServerStore } from "@/store/serverStore";
import { useAuthStore } from "@/store/authStore";
import { Privilege } from "@/lib/privileges";
import { toast } from "sonner";
import { useCallback, useEffect, useState, useMemo } from "react";

const TITLES: Record<string, string> = {
    "/dashboard": "Dashboard",
    "/employees": "Employees",
    "/partners": "Partners",
    "/resellers": "Resellers",
    "/users": "Server Users",
    "/subscriptions": "Subscriptions",
    "/privileges": "Privilege Management",
    "/monitoring": "Server Monitoring",
    "/commands": "Agent Commands",
    "/alerts": "Alerts",
    "/audit": "Audit Log",
    "/settings": "Settings",
    "/servers": "Servers",
};

export function TopBar({ onToggle }: { onToggle: () => void }) {
    const pathname = usePathname();
    const queryClient = useQueryClient();
    const { setTheme, resolvedTheme } = useTheme();
    const [mounted, setMounted] = useState(false);
    const role = useAuthStore((state) => state.user?.role);
    const showServerControls = role === "SUPER_ADMIN";
    const can = useAuthStore((state) => state.can);
    const empType = useAuthStore((state) => state.user?.employer_type);
    const canSeeNotifications = role === "SUPER_ADMIN"
        || (role === "EMPLOYEE" && (empType ?? "SYSTEM") === "SYSTEM" && can(Privilege.VIEW_ALERTS));

    // ─── Global Server State ────────────────────────────────
    const { activeServerId, setActiveServerId } = useServerStore();
    const { data: serverOpts = [], isLoading: optsLoading } = useServerOptions(showServerControls, true);

    // Auto-select default server on initial load
    useEffect(() => {
        if (!activeServerId && serverOpts.length > 0) {
            const defaultServer = serverOpts.find((o) => o.raw.is_default);
            setActiveServerId(defaultServer ? defaultServer.value : serverOpts[0].value);
        }
    }, [serverOpts, activeServerId, setActiveServerId]);

    const serverDropdownOptions = [
        { label: "All Servers (Global View)", value: "" },
        ...serverOpts.map((o) => ({ label: o.label, value: o.value })),
    ];

    // Get active server display name for mobile pill
    const activeServerName = useMemo(() => {
        if (!activeServerId) return "All Servers";
        const found = serverOpts.find((o) => o.value === activeServerId);
        return found?.raw.name || found?.raw.hostname || "Server";
    }, [activeServerId, serverOpts]);

    // ─── Data Scoped to Selected Server ─────────────────────
    const { data: alertsRes } = useAlerts({
        is_resolved: false,
        server_id: activeServerId || undefined,
    }, canSeeNotifications);

    const unresolved = alertsRes?.count ?? 0;

    useEffect(() => {
        const frame = window.requestAnimationFrame(() => {
            setMounted(true);
        });
        return () => {
            window.cancelAnimationFrame(frame);
        };
    }, []);

    const agentOnline = useMemo(() => {
        if (activeServerId) {
            return serverOpts.find((server) => server.value === activeServerId)?.raw.status === "ONLINE";
        }
        return serverOpts.some((server) => server.raw.status === "ONLINE");
    }, [activeServerId, serverOpts]);

    // ────────────────────────────────────────────────────────

    const toggleTheme = useCallback(() => {
        setTheme(resolvedTheme === "dark" ? "light" : "dark");
    }, [resolvedTheme, setTheme]);

    const refreshWorkspace = useCallback(() => {
        void queryClient.refetchQueries({ type: "active" });
        toast.info("Refreshing current view…");
    }, [queryClient]);

    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            const isModifier = e.ctrlKey || e.metaKey;
            if (isModifier && e.key.toLowerCase() === "m") {
                e.preventDefault();
                toggleTheme();
                toast.success(
                    `Switched to ${resolvedTheme === "dark" ? "light" : "dark"} mode`
                );
            }
        };

        window.addEventListener("keydown", handleKeyDown);
        return () => window.removeEventListener("keydown", handleKeyDown);
    }, [toggleTheme, resolvedTheme]);

    const title =
        Object.entries(TITLES).find(([p]) => pathname.startsWith(p))?.[1] ??
        "CloudPanel";

    return (
        <header
            className="sticky top-0 z-40 flex h-14 sm:h-16 items-center justify-between px-3 sm:px-5 lg:px-6 border-b shrink-0 transition-colors duration-200 select-none"
            style={{
                backgroundColor: "var(--color-card)",
                borderColor: "var(--color-border)",
            }}
        >
            {/* ─── LEFT SECTION: Sidebar Toggle & Title ─── */}
            <div className="flex items-center gap-2 sm:gap-3 shrink-0 h-full">
                <Button
                    variant="ghost"
                    size="sm"
                    onClick={onToggle}
                    className="h-9 w-9 p-0 text-[var(--color-muted-foreground)] hover:text-[var(--color-foreground)] hover:bg-[var(--color-muted)]/50"
                    title="Toggle Sidebar"
                    aria-label="Toggle Sidebar"
                >
                    <Menu className="h-5 w-5" />
                </Button>
                <h1 className="hidden sm:block text-sm font-semibold tracking-tight text-[var(--color-foreground)] truncate max-w-[120px] lg:max-w-[180px]">
                    {title}
                </h1>
            </div>

            {/* ─── CENTER SECTION: Strictly Vertically Centered Server Selector ─── */}
            {showServerControls && <div className="flex-1 flex items-center justify-center px-2 h-full">
                {/* Desktop Mode (md+): Clean centered Select dropdown */}
                <div className="hidden md:flex w-full max-w-[280px] items-center justify-center lg:max-w-[360px]">
                    <Select
                        value={activeServerId}
                        onChange={(e) => setActiveServerId(e.target.value)}
                        options={
                            optsLoading
                                ? [{ label: "Loading servers…", value: "" }]
                                : serverDropdownOptions
                        }
                        leadingIcon={<ServerIcon className="h-4 w-4 shrink-0 text-[var(--color-primary)]" />}
                        className="w-full"
                        buttonClassName="h-10 rounded-xl border-[var(--color-border)] pl-3.5 pr-3 font-semibold shadow-none hover:border-[var(--color-ring)]/50"
                    />
                </div>

                {/* Mobile / Tablet Mode (< md): Compact Icon Pill with Native Select Overlay */}
                <div className="relative md:hidden flex items-center justify-center">
                    <div className="flex h-9 items-center gap-2 rounded-xl border border-[var(--color-border)] bg-[var(--color-card)] px-3 text-xs font-semibold text-[var(--color-foreground)] transition-colors">
                        <ServerIcon className="h-3.5 w-3.5 text-[var(--color-primary)] shrink-0" />
                        <span className="max-w-[110px] sm:max-w-[160px] truncate font-medium">
                            {optsLoading ? "Loading…" : activeServerName}
                        </span>
                        <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[var(--color-muted-foreground)]" />
                    </div>
                    {/* Native select overlay triggers mobile native picker on tap */}
                    <select
                        value={activeServerId}
                        onChange={(e) => setActiveServerId(e.target.value)}
                        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer text-base"
                        aria-label="Select Server"
                    >
                        <option value="">All Servers (Global View)</option>
                        {serverOpts.map((o) => (
                            <option key={o.value} value={o.value}>
                                {o.label}
                            </option>
                        ))}
                    </select>
                </div>
            </div>}

            {/* ─── RIGHT SECTION: Agent Status & Actions ─── */}
            <div className="flex items-center justify-end gap-1 sm:gap-2 shrink-0 h-full">
                {/* Full Status Badge for lg+ screens */}
                {showServerControls && <div
                    className="hidden lg:inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors"
                    style={
                        agentOnline
                            ? {
                                backgroundColor: "var(--color-success-subtle)",
                                borderColor: "var(--color-success-border)",
                                color: "var(--color-success)",
                            }
                            : {
                                backgroundColor: "var(--color-danger-subtle)",
                                borderColor: "var(--color-danger-border)",
                                color: "var(--color-danger)",
                            }
                    }
                >
                    {agentOnline ? (
                        <Wifi className="h-3.5 w-3.5 shrink-0" />
                    ) : (
                        <WifiOff className="h-3.5 w-3.5 shrink-0" />
                    )}
                    <span>Agent {agentOnline ? "Online" : "Offline"}</span>
                </div>}

                {/* Compact dot status indicator for < lg */}
                {showServerControls && <div
                    className="lg:hidden flex items-center justify-center h-8 w-8 shrink-0"
                    title={`Agent ${agentOnline ? "Online" : "Offline"}`}
                >
                    <span
                        className={`h-2.5 w-2.5 rounded-full ring-2 ring-offset-2 ring-offset-[var(--color-card)] ${agentOnline
                            ? "bg-[var(--color-success)] ring-[var(--color-success)]/30"
                            : "bg-[var(--color-danger)] ring-[var(--color-danger)]/30"
                            }`}
                    />
                </div>}

                {/* Vertical Divider */}
                {showServerControls && <div
                    className="hidden sm:block h-5 w-px mx-0.5 shrink-0"
                    style={{ backgroundColor: "var(--color-border)" }}
                />}

                {/* Action Buttons */}
                <Button
                    variant="ghost"
                    size="sm"
                    onClick={refreshWorkspace}
                    title="Refresh"
                    aria-label="Refresh current view"
                    className="h-8 w-8 p-0 text-[var(--color-muted-foreground)] hover:text-[var(--color-foreground)]"
                >
                    <RefreshCw className="h-4 w-4" />
                </Button>

                {canSeeNotifications && <div className="relative">
                    <Link href="/alerts" aria-label="Open notifications" title="Notifications" className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--color-muted-foreground)] transition-colors hover:bg-[var(--color-muted)] hover:text-[var(--color-foreground)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)]">
                        <Bell className="h-4 w-4" />
                    </Link>
                    {unresolved > 0 && (
                        <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--color-destructive)] px-1 text-[10px] font-bold leading-none text-[var(--color-destructive-foreground)] shadow-sm ring-2 ring-[var(--color-card)]">
                            {unresolved > 9 ? "9+" : unresolved}
                        </span>
                    )}
                </div>}

                <Button
                    variant="ghost"
                    size="sm"
                    onClick={toggleTheme}
                    title={
                        resolvedTheme === "dark"
                            ? "Switch to Light (Ctrl+M)"
                            : "Switch to Dark (Ctrl+M)"
                    }
                    className="h-8 w-8 p-0 text-[var(--color-muted-foreground)] hover:text-[var(--color-foreground)]"
                >
                    {mounted ? (
                        resolvedTheme === "dark" ? (
                            <Sun className="h-4 w-4 text-amber-400" />
                        ) : (
                            <Moon className="h-4 w-4 text-slate-600 dark:text-slate-300" />
                        )
                    ) : (
                        <div className="h-4 w-4" />
                    )}
                </Button>
                </div>
        </header>
    );
}
