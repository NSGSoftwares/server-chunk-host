"use client";

import { use, useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
    ArrowLeft, Save, Copy, Check, RefreshCw, Download,
    HardDrive, Terminal, ShieldAlert,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Textarea } from "@/components/ui/Textarea";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Spinner";
import { serverService } from "@/lib/api/serverService";
import { useServer } from "@/lib/queries/useServers";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ROUTES } from "@/lib/routes";
import { PageGuard } from "@/components/rbac/PageGuard";
import { Privilege } from "@/lib/privileges";
import { useAuthStore } from "@/store/authStore";

export const dynamic = "force-dynamic";

/** Safely resolve backend root URL (e.g. http://localhost:8000) */
function getBackendBaseUrl(): string {
    const apiUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000/api/v1";
    return apiUrl.replace(/\/api\/v1\/?$/, "").replace(/\/$/, "");
}

export default function EditServerPage({ params }: { params: Promise<{ id: string }> }) {
    const { id } = use(params);
    return (
        <PageGuard roles={["SUPER_ADMIN", "EMPLOYEE"]} privilege={[Privilege.MANAGE_SERVERS]}>
            <EditServerForm id={id} />
        </PageGuard>
    );
}

function EditServerForm({ id }: { id: string }) {
    const router = useRouter();
    const qc = useQueryClient();
    const { data: server, isLoading } = useServer(id);
    const isSuperAdmin = useAuthStore((s) => s.hasRole("SUPER_ADMIN"));

    const [saving, setSaving] = useState(false);
    const [regenerating, setRegenerating] = useState(false);
    const [copied, setCopied] = useState<string | null>(null);

    const [form, setForm] = useState({
        name: "",
        group: "",
        notes: "",
        is_default: false,
        bm_machine: "",
        user_connection_host: "",
        user_connection_ip: "",
    });

    useEffect(() => {
        if (server) {
            setForm({
                name: server.name || "",
                group: server.group || "",
                notes: server.notes || "",
                is_default: server.is_default || false,
                bm_machine: server.bm_machine || "",
                user_connection_host: server.user_connection_host || "",
                user_connection_ip: server.user_connection_ip || "",
            });
        }
    }, [server]);

    const handleSave = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!form.name.trim()) return toast.error("Server name is required");

        setSaving(true);
        try {
            await serverService.update(id, {
                name: form.name.trim(),
                group: form.group || null,
                notes: form.notes || null,
                is_default: form.is_default,
                ...(isSuperAdmin ? { bm_machine: form.bm_machine, user_connection_host: form.user_connection_host, user_connection_ip: form.user_connection_ip || null } : {}),
            });
            toast.success("Server details updated successfully");
            qc.invalidateQueries({ queryKey: ["server", id] });
            qc.invalidateQueries({ queryKey: ["servers"] });
            router.push(ROUTES.SERVERS);
        } catch {
            toast.error("Failed to update server details");
        } finally {
            setSaving(false);
        }
    };

    const handleRegenerateKey = async () => {
        if (!confirm("Regenerating the API Key will invalidate the previous key. You will need to update the agent's appsettings.json. Continue?")) {
            return;
        }

        setRegenerating(true);
        try {
            await serverService.regenerateKey(id);
            toast.success("API Key regenerated");
            qc.invalidateQueries({ queryKey: ["server", id] });
            qc.invalidateQueries({ queryKey: ["servers"] });
        } catch {
            toast.error("Failed to regenerate API key");
        } finally {
            setRegenerating(false);
        }
    };

    const copyToClipboard = (text: string, label: string) => {
        navigator.clipboard.writeText(text);
        setCopied(label);
        setTimeout(() => setCopied(null), 1500);
        toast.success(`${label} copied to clipboard`);
    };

    if (isLoading || !server) {
        return (
            <div className="max-w-3xl space-y-4">
                <Skeleton className="h-10 w-48" />
                <Skeleton className="h-64 w-full" />
            </div>
        );
    }

    // Direct Django Backend URLs (Port 8000)
    const backendBaseUrl = getBackendBaseUrl();
    const installCommand = `powershell -ExecutionPolicy Bypass -Command "iwr -useb '${backendBaseUrl}/agent/install.ps1?server_id=${server.id}' | iex"`;
    const configUrl = `${backendBaseUrl}/agent/config/${server.id}/`;
    const setupExeUrl = `${backendBaseUrl}/agent/setup.exe`;

    return (
        <div className="max-w-3xl space-y-6 pb-10">
            {/* Header */}
            <div className="flex items-center gap-3">
                <Link href={ROUTES.SERVERS}>
                    <Button variant="ghost" size="sm">
                        <ArrowLeft className="h-4 w-4" />
                    </Button>
                </Link>
                <div>
                    <h2 className="text-xl font-bold text-[var(--color-foreground)] flex items-center gap-2">
                        <HardDrive className="h-5 w-5 text-[var(--color-primary)]" />
                        Edit Server: {server.name}
                    </h2>
                    <p className="text-sm text-[var(--color-muted-foreground)]">
                        Update server metadata and manage agent installation credentials
                    </p>
                </div>
            </div>

            {/* Form */}
            <form onSubmit={handleSave} className="space-y-6 dashboard-sticky-form">
                <Card>
                    <CardHeader>
                        <CardTitle className="text-base">Server Details</CardTitle>
                        <CardDescription>General information used for identification and grouping.</CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-4">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <Input
                                label="Server Name"
                                required
                                value={form.name}
                                onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                            />
                            <Input
                                label="Group / Category (Optional)"
                                placeholder="e.g. Production, Nero IT"
                                value={form.group}
                                onChange={(e) => setForm((p) => ({ ...p, group: e.target.value }))}
                            />
                        </div>

                        <p className="text-sm text-[var(--color-muted-foreground)]">
                            The agent connects outbound to the portal over HTTPS; no agent host or public IP is configured here.
                        </p>

                        <Textarea
                            label="Notes (Optional)"
                            placeholder="Location, hardware specs, contacts..."
                            value={form.notes}
                            onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))}
                        />
                        {isSuperAdmin && <div className="space-y-4 border-t border-[var(--color-border)] pt-4">
                            <p className="text-sm font-semibold text-[var(--color-foreground)]">Internal user connection details (Super Admin only)</p>
                            <div className="grid gap-4 sm:grid-cols-2">
                                <Input label="BM (Base Machine)" value={form.bm_machine} onChange={(e) => setForm((p) => ({ ...p, bm_machine: e.target.value }))} />
                                <Input label="User Connection Host" placeholder="e.g. server.example.com" value={form.user_connection_host} onChange={(e) => setForm((p) => ({ ...p, user_connection_host: e.target.value }))} />
                                <Input label="User Connection IP" placeholder="e.g. 203.0.113.10" value={form.user_connection_ip} onChange={(e) => setForm((p) => ({ ...p, user_connection_ip: e.target.value }))} />
                            </div>
                        </div>}

                        <label className="flex items-center justify-between rounded-lg border border-[var(--color-border)] p-3 hover:bg-[var(--color-muted)]/20 transition-colors cursor-pointer">
                            <div>
                                <p className="text-sm font-medium text-[var(--color-foreground)]">Set as Default Server</p>
                                <p className="text-xs text-[var(--color-muted-foreground)]">
                                    Default server used for global metrics & new user allocations
                                </p>
                            </div>
                            <input
                                type="checkbox"
                                checked={form.is_default}
                                onChange={(e) => setForm((p) => ({ ...p, is_default: e.target.checked }))}
                                className="h-4 w-4 rounded border-[var(--color-border)] text-[var(--color-primary)]"
                            />
                        </label>

                        <div className="flex justify-end pt-2 dashboard-sticky-actions">
                            <Button type="submit" loading={saving} icon={<Save className="h-4 w-4" />}>
                                Save Changes
                            </Button>
                        </div>
                    </CardContent>
                </Card>
            </form>

            {/* Agent Installation & Configuration Panel */}
            <Card>
                <CardHeader>
                    <CardTitle className="text-base flex items-center gap-2">
                        <Terminal className="h-4 w-4 text-[var(--color-primary)]" />
                        Agent Re-installation & Credentials
                    </CardTitle>
                    <CardDescription>
                        Use these credentials to install or re-configure the CloudPanel Agent on this server.
                    </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                    {/* Server ID */}
                    <div>
                        <p className="mb-1 text-xs font-semibold uppercase tracking-wider text-[var(--color-muted-foreground)]">
                            Server ID
                        </p>
                        <div className="flex items-center gap-2">
                            <code className="flex-1 truncate rounded-md border border-[var(--color-border)] bg-[var(--color-muted)]/40 px-3 py-2 text-xs font-mono">
                                {server.id}
                            </code>
                            <Button
                                size="sm"
                                variant="outline"
                                icon={copied === "Server ID" ? <Check className="h-4 w-4 text-green-500" /> : <Copy className="h-4 w-4" />}
                                onClick={() => copyToClipboard(server.id, "Server ID")}
                            />
                        </div>
                    </div>

                    {/* Quick Install Command */}
                    <div>
                        <p className="mb-1 text-xs font-semibold uppercase tracking-wider text-[var(--color-muted-foreground)]">
                            PowerShell Quick-Install Command
                        </p>
                        <div className="flex items-center gap-2">
                            <code className="flex-1 truncate rounded-md border border-[var(--color-border)] bg-[var(--color-muted)]/40 px-3 py-2 text-xs font-mono text-purple-400">
                                {installCommand}
                            </code>
                            <Button
                                size="sm"
                                variant="outline"
                                icon={copied === "Install Command" ? <Check className="h-4 w-4 text-green-500" /> : <Copy className="h-4 w-4" />}
                                onClick={() => copyToClipboard(installCommand, "Install Command")}
                            />
                        </div>
                        <p className="mt-1 text-[11px] text-[var(--color-muted-foreground)]">
                            Paste into PowerShell as Administrator to automatically download and set up the agent.
                        </p>
                    </div>

                    {/* Direct Action & Download Buttons */}
                    <div className="flex flex-wrap items-center gap-3 pt-3 border-t border-[var(--color-border)]">
                        {/* 1. Download Setup Executable */}
                        <a href={setupExeUrl} target="_blank" rel="noreferrer">
                            <Button variant="outline" size="sm" icon={<Download className="h-4 w-4" />}>
                                Download Agent Installer (.exe)
                            </Button>
                        </a>

                        {/* 2. Download Pre-configured appsettings.json */}
                        <a href={configUrl} target="_blank" rel="noreferrer">
                            <Button variant="outline" size="sm" icon={<Download className="h-4 w-4 text-blue-400" />}>
                                Download appsettings.json
                            </Button>
                        </a>

                        {/* 3. Regenerate Key */}
                        <Button
                            variant="outline"
                            size="sm"
                            loading={regenerating}
                            icon={<RefreshCw className="h-4 w-4 text-amber-500" />}
                            onClick={handleRegenerateKey}
                        >
                            Regenerate API Key
                        </Button>
                    </div>
                </CardContent>
            </Card>
        </div>
    );
}
