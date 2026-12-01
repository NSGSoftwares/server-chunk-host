"use client";

import { useEffect, useState } from "react";
import { Save } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/Card";
import { SettingsNav } from "@/components/settings/SettingsNav";
import { settingsService, type AlertThresholds } from "@/lib/api";
import { toast } from "sonner";
import { PageGuard } from "@/components/rbac/PageGuard";
import { Privilege } from "@/lib/privileges";

export const dynamic = "force-dynamic";

export default function AlertThresholdsPage() {
    const [form, setForm] = useState<AlertThresholds>({
        cpu_threshold: 85,
        ram_threshold: 90,
        disk_threshold: 90,
        notify_email: true,
        notify_whatsapp: false,
    });
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        settingsService.getAlertThresholds()
            .then(setForm)
            .catch(() => toast.error("Failed to load threshold settings"))
            .finally(() => setLoading(false));
    }, []);

    const set = <K extends keyof AlertThresholds>(k: K, v: AlertThresholds[K]) =>
        setForm((p) => ({ ...p, [k]: v }));

    const handleFormSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setSaving(true);
        try {
            await settingsService.saveAlertThresholds(form);
            toast.success("Alert thresholds saved.");
        } catch {
            toast.error("Failed to save alert thresholds.");
        } finally {
            setSaving(false);
        }
    };

    return (
        <PageGuard privilege={[Privilege.MANAGE_THRESHOLDS, Privilege.CONFIGURE_ALERT_CHANNELS]}>
            <div className="space-y-5 max-w-5xl px-2 sm:px-0 pb-10">
                <div>
                    <h2 className="text-xl font-bold text-[var(--color-foreground)]">Settings</h2>
                    <p className="text-sm text-[var(--color-muted-foreground)] mt-0.5">System resource warning & critical thresholds</p>
                </div>

                <SettingsNav />

                <form onSubmit={handleFormSubmit} className="space-y-5 dashboard-sticky-form">
                    <Card>
                        <CardHeader>
                            <CardTitle className="text-base">Resource Alert Thresholds (%)</CardTitle>
                            <CardDescription>Triggers automated alerts when a server exceeds these limits. Press Enter to save.</CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            {loading ? (
                                <p className="text-sm text-[var(--color-muted-foreground)] py-8 text-center animate-pulse">Loading…</p>
                            ) : (
                                <>
                                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                                        <Input
                                            label="CPU Threshold (%)"
                                            type="number" min="50" max="99"
                                            value={String(form.cpu_threshold)}
                                            onChange={(e) => set("cpu_threshold", Number(e.target.value))}
                                        />
                                        <Input
                                            label="RAM Threshold (%)"
                                            type="number" min="50" max="99"
                                            value={String(form.ram_threshold)}
                                            onChange={(e) => set("ram_threshold", Number(e.target.value))}
                                        />
                                        <Input
                                            label="Disk Threshold (%)"
                                            type="number" min="50" max="99"
                                            value={String(form.disk_threshold)}
                                            onChange={(e) => set("disk_threshold", Number(e.target.value))}
                                        />
                                    </div>

                                    <div className="space-y-2 pt-2">
                                        <label className="flex items-center justify-between rounded-lg border border-[var(--color-border)] p-3 hover:bg-[var(--color-muted)]/20 transition-colors cursor-pointer">
                                            <div>
                                                <p className="text-sm font-medium text-[var(--color-foreground)]">Send Email Notifications</p>
                                                <p className="text-xs text-[var(--color-muted-foreground)]">Email staff when resource usage triggers an alert</p>
                                            </div>
                                            <input
                                                type="checkbox"
                                                checked={form.notify_email}
                                                onChange={(e) => set("notify_email", e.target.checked)}
                                                className="h-4 w-4 rounded border-[var(--color-border)] text-[var(--color-primary)]"
                                            />
                                        </label>

                                        <label className="flex items-center justify-between rounded-lg border border-[var(--color-border)] p-3 hover:bg-[var(--color-muted)]/20 transition-colors cursor-pointer">
                                            <div>
                                                <p className="text-sm font-medium text-[var(--color-foreground)]">Send WhatsApp Notifications</p>
                                                <p className="text-xs text-[var(--color-muted-foreground)]">Requires active WhatsApp Gateway configuration</p>
                                            </div>
                                            <input
                                                type="checkbox"
                                                checked={form.notify_whatsapp}
                                                onChange={(e) => set("notify_whatsapp", e.target.checked)}
                                                className="h-4 w-4 rounded border-[var(--color-border)] text-[var(--color-primary)]"
                                            />
                                        </label>
                                    </div>
                                </>
                            )}
                        </CardContent>
                    </Card>

                    {!loading && (
                        <div className="flex justify-end dashboard-sticky-actions">
                            <Button type="submit" loading={saving} icon={<Save className="h-4 w-4" />}>
                                Save Thresholds
                            </Button>
                        </div>
                    )}
                </form>
            </div>
        </PageGuard>
    );
}
