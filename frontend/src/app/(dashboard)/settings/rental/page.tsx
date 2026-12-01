"use client";

import { useEffect, useState } from "react";
import { Save, Cloud, Server as ServerIcon } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/Card";
import { SettingsNav } from "@/components/settings/SettingsNav";
import { settingsService, type RentalSettings } from "@/lib/api";
import { useServerOptions } from "@/lib/queries/useServers";
import { toast } from "sonner";
import { PageGuard } from "@/components/rbac/PageGuard";
import { Privilege } from "@/lib/privileges";

export default function RentalSettingsPage() {
    const [form, setForm] = useState<RentalSettings>({ rental_base_price: 500, rental_server_ids: [] });
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const { data: serverOpts = [] } = useServerOptions();

    useEffect(() => {
        settingsService.getRental()
            .then(setForm)
            .catch(() => toast.error("Failed to load rental settings"))
            .finally(() => setLoading(false));
    }, []);

    const toggleServer = (id: string) => {
        setForm(prev => {
            const exists = prev.rental_server_ids.includes(id);
            return {
                ...prev,
                rental_server_ids: exists
                    ? prev.rental_server_ids.filter(x => x !== id)
                    : [...prev.rental_server_ids, id]
            };
        });
    };

    const handleSave = async (e: React.FormEvent) => {
        e.preventDefault();
        setSaving(true);
        try {
            await settingsService.saveRental(form);
            toast.success("Rental settings saved.");
        } catch {
            toast.error("Failed to save rental settings.");
        } finally {
            setSaving(false);
        }
    };

    return (
        <PageGuard privilege={Privilege.MANAGE_PRICING}>
            <div className="space-y-5 max-w-5xl px-2 sm:px-0 pb-10">
                <div>
                    <h2 className="text-xl font-bold text-[var(--color-foreground)]">Pricing Settings</h2>
                    <p className="text-sm text-[var(--color-muted-foreground)] mt-0.5">Manage Rental user parameters.</p>
                </div>
                <SettingsNav />

                <form onSubmit={handleSave} className="space-y-5 dashboard-sticky-form">
                    <Card>
                        <CardHeader>
                            <CardTitle className="text-base flex items-center gap-2"><Cloud className="h-4 w-4" /> Rental Base Price</CardTitle>
                            <CardDescription>Default monthly price for shared cloud users.</CardDescription>
                        </CardHeader>
                        <CardContent>
                            {loading ? <p className="animate-pulse">Loading...</p> : (
                                <div className="max-w-sm">
                                    <Input
                                        label="Monthly Base Price (₹)"
                                        type="number" min="0" step="1"
                                        value={String(form.rental_base_price)}
                                        onChange={(e) => setForm(p => ({ ...p, rental_base_price: Number(e.target.value) }))}
                                    />
                                </div>
                            )}
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader>
                            <CardTitle className="text-base flex items-center gap-2"><ServerIcon className="h-4 w-4" /> Allowed Servers</CardTitle>
                            <CardDescription>Select which specific physical servers can be assigned to Rental users.</CardDescription>
                        </CardHeader>
                        <CardContent>
                            {loading ? <p className="animate-pulse">Loading...</p> : (
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                    {serverOpts.map((s) => (
                                        <label key={s.value} className={`flex items-start gap-3 rounded-lg border px-3.5 py-3 cursor-pointer transition-colors ${form.rental_server_ids.includes(s.value) ? "border-emerald-500/50 bg-emerald-500/5" : "border-[var(--color-border)] hover:bg-[var(--color-muted)]/40"}`}>
                                            <input
                                                type="checkbox"
                                                checked={form.rental_server_ids.includes(s.value)}
                                                onChange={() => toggleServer(s.value)}
                                                className="mt-0.5 h-4 w-4 rounded border-[var(--color-border)] accent-emerald-600"
                                            />
                                            <div>
                                                <p className="text-sm font-medium text-[var(--color-foreground)]">{s.raw.name}</p>
                                                <p className="text-xs text-[var(--color-muted-foreground)]">{s.raw.hostname}</p>
                                            </div>
                                        </label>
                                    ))}
                                </div>
                            )}
                        </CardContent>
                    </Card>

                    <div className="flex justify-end dashboard-sticky-actions">
                        <Button type="submit" loading={saving} icon={<Save className="h-4 w-4" />}>Save Settings</Button>
                    </div>
                </form>
            </div>
        </PageGuard>
    );
}
