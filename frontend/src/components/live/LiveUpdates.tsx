"use client";

import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useAuthStore } from "@/store/authStore";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000/api/v1";
const QUERY_ROOTS: Record<string, string[]> = {
    users: ["users", "user"],
    servers: ["servers", "server"],
    metrics: ["metrics"],
    commands: ["commands", "command"],
    rbac: ["accounts", "employees", "employee", "partners", "partner", "resellers", "reseller", "privilege-catalog", "privilege-groups", "privilegeGroups", "userPrivileges"],
    privileges: ["userPrivileges", "users", "commands"],
    subscriptions: ["subscriptions", "subscription"],
    alerts: ["alerts"],
    tickets: ["tickets", "ticket", "ticket-messages"],
    notices: ["notices", "notice-board"],
    reports: ["reports"],
    audit: ["audit"],
    settings: ["settings"],
    billing: ["billing", "payments", "purchase", "cart", "history"],
};

export function LiveUpdates() {
    const queryClient = useQueryClient();
    const authenticated = useAuthStore((state) => state.isAuthenticated);
    const accessToken = useAuthStore((state) => state.accessToken);
    const refreshPrivileges = useAuthStore((state) => state.refreshPrivileges);

    useEffect(() => {
        if (!authenticated || !accessToken) return;

        let stopped = false;
        let retryDelay = 1_000;
        let retryTimer: number | undefined;
        let socket: WebSocket | undefined;
        let batchTimer: number | undefined;
        const pendingResources = new Set<string>();

        const flush = () => {
            batchTimer = undefined;
            const roots = new Set<string>();
            for (const resource of pendingResources) {
                for (const root of QUERY_ROOTS[resource] ?? []) roots.add(root);
                if (resource === "rbac") void refreshPrivileges();
            }
            pendingResources.clear();
            for (const queryKey of roots) {
                void queryClient.invalidateQueries({ queryKey: [queryKey] });
            }
        };

        const connect = () => {
            if (stopped) return;
            if (socket?.readyState === WebSocket.OPEN || socket?.readyState === WebSocket.CONNECTING) return;
            const url = new URL(API_URL, window.location.origin);
            url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
            url.pathname = `${url.pathname.replace(/\/api\/v1\/?$/, "").replace(/\/$/, "")}/ws/updates/`;
            url.search = "";
            socket = new WebSocket(url, ["cloudpanel", `bearer.${accessToken}`]);

            socket.onopen = () => {
                retryDelay = 1_000;
            };
            socket.onmessage = (event) => {
                try {
                    const message = JSON.parse(event.data) as { type?: string; resource?: string };
                    if (message.type !== "data_changed" || !message.resource) return;
                    pendingResources.add(message.resource);
                    if (batchTimer === undefined) batchTimer = window.setTimeout(flush, 40);
                } catch {
                    // Ignore malformed frames; the connection remains usable.
                }
            };
            socket.onclose = () => {
                if (stopped) return;
                void refreshPrivileges();
                retryTimer = window.setTimeout(connect, retryDelay);
                retryDelay = Math.min(retryDelay * 2, 30_000);
            };
            socket.onerror = () => socket?.close();
        };

        const handleVisibility = () => {
            if (document.visibilityState === "visible" && socket?.readyState !== WebSocket.OPEN) {
                window.clearTimeout(retryTimer);
                if (!socket || socket.readyState === WebSocket.CLOSED) connect();
                void queryClient.refetchQueries({ type: "active" });
                void refreshPrivileges();
            }
        };

        connect();
        document.addEventListener("visibilitychange", handleVisibility);
        return () => {
            stopped = true;
            document.removeEventListener("visibilitychange", handleVisibility);
            window.clearTimeout(retryTimer);
            window.clearTimeout(batchTimer);
            socket?.close();
        };
    }, [authenticated, accessToken, queryClient, refreshPrivileges]);

    return null;
}
