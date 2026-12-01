"use client";

import { useEffect, useState } from "react";
import { Save } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/Card";
import { SettingsNav } from "@/components/settings/SettingsNav";
import { settingsService, type SecuritySettings } from "@/lib/api";
import { toast } from "sonner";
import { PageGuard } from "@/components/rbac/PageGuard";
import { Privilege } from "@/lib/privileges";

export const dynamic = "force-dynamic";

export default function SecuritySettingsPage() {
    const [form, setForm] = useState<SecuritySettings>({
        login_rate_limit_per_minute: 5,
        session_timeout_minutes: 60,
        max_login_attempts: 5,
        lockout_minutes: 15,
        password_min_length: 8,
        force_password_change_days: 90,
    });
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        settingsService.getSecurity()
            .then(setForm)
            .catch(() => toast.error("Failed to load security policies"))
            .finally(() => setLoading(false));
    }, []);

    const set = <K extends keyof SecuritySettings>(k: K, v: SecuritySettings[K]) =>
        setForm((p) => ({ ...p, [k]: v }));

    const handleFormSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setSaving(true);
        try {
            await settingsService.saveSecurity(form);
            toast.success("Security policies saved.");
        } catch {
            toast.error("Failed to save security policies.");
        } finally {
            setSaving(false);
        }
    };

    return (
        <PageGuard privilege={Privilege.MANAGE_SECURITY_SETTINGS}>
            <div className="space-y-5 max-w-5xl px-2 sm:px-0 pb-10">
                <div>
                    <h2 className="text-xl font-bold text-[var(--color-foreground)]">Settings</h2>
                    <p className="text-sm text-[var(--color-muted-foreground)] mt-0.5">Authentication and account security policies</p>
                </div>

                <SettingsNav />

                <form onSubmit={handleFormSubmit} className="space-y-5 dashboard-sticky-form">
                    <Card>
                        <CardHeader>
                            <CardTitle className="text-base">Authentication & Session Policies</CardTitle>
                            <CardDescription>Set per-account/IP login request limits, lockout rules, password policy, and session timeouts.</CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            {loading ? (
                                <p className="text-sm text-[var(--color-muted-foreground)] py-8 text-center animate-pulse">Loading…</p>
                            ) : (
                                <>
                                    <Input
                                        label="Login Rate Limit (Attempts per Minute)"
                                        type="number" min="1" max="120"
                                        value={String(form.login_rate_limit_per_minute)}
                                        onChange={(e) => set("login_rate_limit_per_minute", Number(e.target.value))}
                                        hint="Applies to Super Admin, Sub-Admin, Partner, Reseller, and Cloud User login portals. Default: 5 per minute."
                                    />
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                        <Input
                                            label="Session Timeout (Minutes)"
                                            type="number" min="5" max="1440"
                                            value={String(form.session_timeout_minutes)}
                                            onChange={(e) => set("session_timeout_minutes", Number(e.target.value))}
                                        />
                                        <Input
                                            label="Password Minimum Length"
                                            type="number" min="8" max="128"
                                            value={String(form.password_min_length)}
                                            onChange={(e) => set("password_min_length", Number(e.target.value))}
                                        />
                                    </div>

                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                        <Input
                                            label="Max Login Failed Attempts"
                                            type="number" min="1" max="20"
                                            value={String(form.max_login_attempts)}
                                            onChange={(e) => set("max_login_attempts", Number(e.target.value))}
                                        />
                                        <Input
                                            label="Account Lockout Duration (Minutes)"
                                            type="number" min="5" max="1440"
                                            value={String(form.lockout_minutes)}
                                            onChange={(e) => set("lockout_minutes", Number(e.target.value))}
                                        />
                                    </div>

                                    <Input
                                        label="Force Password Expiry (Days)"
                                        type="number" min="0" max="3650"
                                        value={String(form.force_password_change_days)}
                                        onChange={(e) => set("force_password_change_days", Number(e.target.value))}
                                        hint="Set to 0 to disable automatic password rotation"
                                    />

                                </>
                            )}
                        </CardContent>
                    </Card>

                    {!loading && (
                        <div className="flex justify-end dashboard-sticky-actions">
                            <Button type="submit" loading={saving} icon={<Save className="h-4 w-4" />}>
                                Save Security Policies
                            </Button>
                        </div>
                    )}
                </form>
            </div>
        </PageGuard>
    );
}
