"use client";

import { useEffect, useState } from "react";
import { Save, Mail } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/Card";
import { SettingsNav } from "@/components/settings/SettingsNav";
import { settingsService, type SmtpSettings } from "@/lib/api";
import { toast } from "sonner";
import { PageGuard } from "@/components/rbac/PageGuard";
import { Privilege } from "@/lib/privileges";

export const dynamic = "force-dynamic";

export default function SmtpSettingsPage() {
    const [form, setForm] = useState<SmtpSettings>({
        host: "",
        port: 587,
        username: "",
        password: "",
        password_configured: false,
        clear_password: false,
        use_tls: true,
        from_email: "",
        from_name: "CloudPanel",
    });
    const [testEmail, setTestEmail] = useState("");
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [testing, setTesting] = useState(false);

    useEffect(() => {
        settingsService.getSmtp()
            .then(setForm)
            .catch(() => toast.error("Failed to load SMTP settings"))
            .finally(() => setLoading(false));
    }, []);

    const set = <K extends keyof SmtpSettings>(k: K, v: SmtpSettings[K]) =>
        setForm((p) => ({ ...p, [k]: v }));

    const handleFormSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setSaving(true);
        try {
            const saved = await settingsService.saveSmtp(form);
            setForm({ ...saved, clear_password: false });
            toast.success("SMTP settings saved.");
        } catch {
            toast.error("Failed to save SMTP settings.");
        } finally {
            setSaving(false);
        }
    };

    const handleTest = async () => {
        if (!testEmail) {
            toast.error("Please enter a test recipient email.");
            return;
        }
        setTesting(true);
        try {
            await settingsService.testSmtp(testEmail);
            toast.success(`Test email sent to ${testEmail}`);
        } catch {
            toast.error("SMTP test failed.");
        } finally {
            setTesting(false);
        }
    };

    return (
        <PageGuard privilege={Privilege.MANAGE_SMTP_SETTINGS}>
            <div className="space-y-5 max-w-5xl px-2 sm:px-0 pb-10">
                <div>
                    <h2 className="text-xl font-bold text-[var(--color-foreground)]">Settings</h2>
                    <p className="text-sm text-[var(--color-muted-foreground)] mt-0.5">Mail server connection for outgoing emails</p>
                </div>

                <SettingsNav />

                <form onSubmit={handleFormSubmit} className="space-y-5 dashboard-sticky-form">
                    <Card>
                        <CardHeader>
                            <CardTitle className="text-base">SMTP Server Configuration</CardTitle>
                            <CardDescription>Server details for sending automated transactional emails. Press Enter to save.</CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            {loading ? (
                                <p className="text-sm text-[var(--color-muted-foreground)] py-8 text-center animate-pulse">Loading…</p>
                            ) : (
                                <>
                                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                                        <div className="sm:col-span-2">
                                            <Input
                                                label="SMTP Host"
                                                placeholder="smtp.mailgun.org"
                                                value={form.host}
                                                onChange={(e) => set("host", e.target.value)}
                                            />
                                        </div>
                                        <Input
                                            label="Port"
                                            type="number"
                                            value={String(form.port)}
                                            onChange={(e) => set("port", Number(e.target.value))}
                                        />
                                    </div>

                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                        <Input
                                            label="Username"
                                            value={form.username}
                                            onChange={(e) => set("username", e.target.value)}
                                        />
                                        <Input
                                            label="Password"
                                            type="password"
                                            autoComplete="new-password"
                                            placeholder={form.password_configured ? "Leave blank to keep the saved password" : "SMTP password"}
                                            value={form.password || ""}
                                            onChange={(e) => set("password", e.target.value)}
                                        />
                                    </div>

                                    {form.password_configured && (
                                        <label className="flex items-center gap-2 text-sm text-[var(--color-muted-foreground)]">
                                            <input
                                                type="checkbox"
                                                checked={Boolean(form.clear_password)}
                                                onChange={(e) => set("clear_password", e.target.checked)}
                                                className="h-4 w-4 rounded border-[var(--color-border)] text-[var(--color-primary)]"
                                            />
                                            Clear the saved SMTP password
                                        </label>
                                    )}

                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                        <Input
                                            label="From Email Address"
                                            placeholder="no-reply@cloudpanel.com"
                                            value={form.from_email}
                                            onChange={(e) => set("from_email", e.target.value)}
                                        />
                                        <Input
                                            label="From Display Name"
                                            placeholder="CloudPanel"
                                            value={form.from_name}
                                            onChange={(e) => set("from_name", e.target.value)}
                                        />
                                    </div>

                                    <label className="flex items-center justify-between rounded-lg border border-[var(--color-border)] p-3 hover:bg-[var(--color-muted)]/20 transition-colors cursor-pointer">
                                        <div>
                                            <p className="text-sm font-medium text-[var(--color-foreground)]">Use TLS Encryption</p>
                                            <p className="text-xs text-[var(--color-muted-foreground)]">Recommended for Port 587</p>
                                        </div>
                                        <input
                                            type="checkbox"
                                            checked={form.use_tls}
                                            onChange={(e) => set("use_tls", e.target.checked)}
                                            className="h-4 w-4 rounded border-[var(--color-border)] text-[var(--color-primary)]"
                                        />
                                    </label>
                                </>
                            )}
                        </CardContent>
                    </Card>

                    {!loading && (
                        <div className="flex flex-col sm:flex-row justify-between items-center gap-3 pt-2 dashboard-sticky-actions">
                            <div className="flex gap-2 w-full sm:w-auto">
                                <Input
                                    placeholder="test@example.com"
                                    value={testEmail}
                                    onChange={(e) => setTestEmail(e.target.value)}
                                    className="w-full sm:w-64"
                                />
                                <Button type="button" variant="outline" loading={testing} icon={<Mail className="h-4 w-4" />} onClick={handleTest}>
                                    Test
                                </Button>
                            </div>
                            <Button type="submit" loading={saving} icon={<Save className="h-4 w-4" />} className="w-full sm:w-auto">
                                Save Settings
                            </Button>
                        </div>
                    )}
                </form>
            </div>
        </PageGuard>
    );
}
