"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, Copy, Download, HardDrive, Check, Terminal } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Textarea } from "@/components/ui/Textarea";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/Card";
import { serverService } from "@/lib/api/serverService";
import { getErrorMessage } from "@/lib/api";
import type { RegisterServerResponse } from "@/types/server.types";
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

export default function RegisterServerPage() {
    return (
        <PageGuard roles={["SUPER_ADMIN", "EMPLOYEE"]} privilege={[Privilege.REGISTER_SERVER]}>
            <RegisterForm />
        </PageGuard>
    );
}

function RegisterForm() {
    const [saving, setSaving] = useState(false);
    const [result, setResult] = useState<RegisterServerResponse | null>(null);
    const [copied, setCopied] = useState<string | null>(null);
    const isSuperAdmin = useAuthStore((s) => s.hasRole("SUPER_ADMIN"));
    const [form, setForm] = useState({ name: "", group: "", notes: "", bm_machine: "", user_connection_host: "", user_connection_ip: "" });

    const submit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!form.name.trim()) return toast.error("Server name is required");
        setSaving(true);
        try {
            const data = await serverService.register({
                name: form.name.trim(),
                group: form.group || undefined,
                notes: form.notes || undefined,
                ...(isSuperAdmin ? {
                    bm_machine: form.bm_machine || undefined,
                    user_connection_host: form.user_connection_host || undefined,
                    user_connection_ip: form.user_connection_ip || undefined,
                } : {}),
            });
            setResult(data);
            toast.success("Server registered — copy the credentials below");
        } catch (error) {
            toast.error(getErrorMessage(error) || "Failed to register server");
        } finally {
            setSaving(false);
        }
    };

    const copy = (text: string, label: string) => {
        navigator.clipboard.writeText(text);
        setCopied(label);
        setTimeout(() => setCopied(null), 1500);
        toast.success(`${label} copied`);
    };

    const backendBaseUrl = getBackendBaseUrl();

    return (
        <div className="max-w-3xl space-y-5 pb-10">
            <div className="flex items-center gap-3">
                <Link href={ROUTES.SERVERS}>
                    <Button variant="ghost" size="sm">
                        <ArrowLeft className="h-4 w-4" />
                    </Button>
                </Link>
                <div>
                    <h2 className="text-xl font-bold text-[var(--color-foreground)] flex items-center gap-2">
                        <HardDrive className="h-5 w-5 text-[var(--color-primary)]" />
                        Register New Server
                    </h2>
                    <p className="text-sm text-[var(--color-muted-foreground)]">
                        Generate credentials to install the CloudPanel agent on a new machine
                    </p>
                </div>
            </div>

            {!result ? (
                <form onSubmit={submit} className="dashboard-sticky-form">
                    <Card>
                        <CardHeader>
                            <CardTitle className="text-base">Server Details</CardTitle>
                            <CardDescription>
                                Give the server a friendly name. The agent reports its identity after installation.
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            <Input
                                label="Server Name"
                                required
                                placeholder="e.g. Prod-East-01"
                                value={form.name}
                                onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                            />
                            <p className="text-sm text-[var(--color-muted-foreground)]">
                                No agent host or public IP is required. Each installed agent connects outbound to this portal over HTTPS.
                            </p>
                            <Input
                                label="Group (Optional)"
                                placeholder="e.g. Production, Nero IT"
                                value={form.group}
                                onChange={(e) => setForm((p) => ({ ...p, group: e.target.value }))}
                            />
                            {isSuperAdmin && <>
                                <div className="border-t border-[var(--color-border)] pt-4">
                                    <p className="mb-3 text-sm font-semibold text-[var(--color-foreground)]">Internal user connection details (Super Admin only)</p>
                                    <div className="grid gap-4 sm:grid-cols-2">
                                        <Input label="BM (Base Machine)" value={form.bm_machine} onChange={(e) => setForm((p) => ({ ...p, bm_machine: e.target.value }))} />
                                        <Input label="User Connection Host" placeholder="e.g. server.example.com" value={form.user_connection_host} onChange={(e) => setForm((p) => ({ ...p, user_connection_host: e.target.value }))} />
                                        <Input label="User Connection IP" placeholder="e.g. 203.0.113.10" value={form.user_connection_ip} onChange={(e) => setForm((p) => ({ ...p, user_connection_ip: e.target.value }))} />
                                    </div>
                                </div>
                            </>}
                            <Textarea
                                label="Notes (Optional)"
                                placeholder="Location, hardware specs, contacts…"
                                value={form.notes}
                                onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))}
                            />
                            <div className="flex justify-end gap-2 dashboard-sticky-actions">
                                <Link href={ROUTES.SERVERS}>
                                    <Button type="button" variant="outline">Cancel</Button>
                                </Link>
                                <Button type="submit" loading={saving}>
                                    Register & Get Install Token
                                </Button>
                            </div>
                        </CardContent>
                    </Card>
                </form>
            ) : (
                <div className="space-y-4">
                    <Card className="border-yellow-500/40 bg-yellow-500/5">
                        <CardContent className="py-4">
                            <p className="text-sm font-semibold text-yellow-500">
                                ⚠ Save these credentials now — the API key will not be shown again.
                            </p>
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader>
                            <CardTitle className="text-base flex items-center gap-2">
                                <Terminal className="h-4 w-4 text-[var(--color-primary)]" />
                                Install Instructions
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            <Field
                                label="Server ID"
                                value={result.server.id}
                                copied={copied}
                                onCopy={copy}
                            />
                            <Field
                                label="API Key"
                                value={result.api_key}
                                copied={copied}
                                onCopy={copy}
                                mono
                            />
                            <Field
                                label="PowerShell Quick-Install Command"
                                value={`powershell -ExecutionPolicy Bypass -Command "iwr -useb '${backendBaseUrl}/agent/install.ps1?server_id=${result.server.id}' | iex"`}
                                copied={copied}
                                onCopy={copy}
                                mono
                            />

                            <div className="flex flex-wrap items-center gap-3 pt-3 border-t border-[var(--color-border)]">
                                {/* 1. Download Setup Executable */}
                                <a href={`${backendBaseUrl}/agent/setup.exe`} target="_blank" rel="noreferrer">
                                    <Button variant="outline" size="sm" icon={<Download className="h-4 w-4" />}>
                                        Download Agent Installer (.exe)
                                    </Button>
                                </a>

                                {/* 2. Download Pre-configured appsettings.json */}
                                <a href={`${backendBaseUrl}/agent/config/${result.server.id}/`} target="_blank" rel="noreferrer">
                                    <Button variant="outline" size="sm" icon={<Download className="h-4 w-4 text-blue-400" />}>
                                        Download appsettings.json
                                    </Button>
                                </a>
                            </div>
                        </CardContent>
                    </Card>

                    <div className="flex justify-end">
                        <Link href={ROUTES.SERVERS}>
                            <Button>Done — Go to Servers</Button>
                        </Link>
                    </div>
                </div>
            )}
        </div>
    );
}

function Field({
    label, value, copied, onCopy, mono,
}: {
    label: string;
    value: string;
    copied: string | null;
    onCopy: (v: string, l: string) => void;
    mono?: boolean;
}) {
    return (
        <div>
            <p className="mb-1 text-xs font-semibold uppercase tracking-wider text-[var(--color-muted-foreground)]">
                {label}
            </p>
            <div className="flex items-stretch gap-2">
                <code
                    className={`flex-1 truncate rounded-md border border-[var(--color-border)] bg-[var(--color-muted)]/40 px-3 py-2 text-sm ${mono ? "font-mono text-purple-400" : ""}`}
                >
                    {value}
                </code>
                <Button
                    size="sm"
                    variant="outline"
                    icon={
                        copied === label ? (
                            <Check className="h-4 w-4 text-green-500" />
                        ) : (
                            <Copy className="h-4 w-4" />
                        )
                    }
                    onClick={() => onCopy(value, label)}
                />
            </div>
        </div>
    );
}
