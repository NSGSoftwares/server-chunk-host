"use client";

import { useEffect, useState, useMemo } from "react";
import { Save, IndianRupee, Calculator, X, Clock } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import {
    Card,
    CardHeader,
    CardTitle,
    CardDescription,
    CardContent,
} from "@/components/ui/Card";
import { Modal } from "@/components/ui/Modal";
import { SettingsNav } from "@/components/settings/SettingsNav";
import {
    settingsService,
    type PricingTier,
    type PricingConfig,
} from "@/lib/api";
import { toast } from "sonner";
import { PageGuard } from "@/components/rbac/PageGuard";
import { Privilege } from "@/lib/privileges";

export const dynamic = "force-dynamic";

const TIER_ORDER: Record<string, number> = {
    BASE: 0,
    BRONZE: 1, SILVER: 2, GOLD: 3, PLATINUM: 4, DIAMOND: 5,
};

const labelOptions = [
    { label: "Subscription Expiry Notification (EXPIRY_NOTIFY)", value: "EXPIRY_NOTIFY" },
    { label: "Relaxation / Grace Period Reminder (RELAXATION_REMINDER)", value: "RELAXATION_REMINDER" },
    { label: "OTP / Authentication (OTP_AUTHENTICATION)", value: "OTP_AUTHENTICATION" },
    { label: "User Account Suspended (USER_SUSPENDED)", value: "USER_SUSPENDED" },
    { label: "Server Shutdown Alert (SERVER_SHUTDOWN)", value: "SERVER_SHUTDOWN" },
    { label: "Welcome / New User (WELCOME_USER)", value: "WELCOME_USER" },
    { label: "Custom / General (CUSTOM)", value: "CUSTOM" },
];

export default function PricingSettingsPage() {
    const [config, setConfig] = useState<PricingConfig>({
        gst_rate: 18,
        basic_cpu: 3000, basic_ram: 3000, basic_ssd: 360, cpu_price: 2956,
        ram_price1: 792, ram_price2: 2368, ssd_price: 188, ram_cpu_ratio: 3,
        add_monthly: 10, add_quarterly: 0, add_semiannual: 0, add_annual: 0,
        maintenance_charge: 0,
        rental_base_price: 500,
        expiry_relaxation_days: 3,
        expiry_notify_days: 7,
        expiry_notify_wa_enabled: false,
        expiry_notify_wa_template_label: "EXPIRY_NOTIFY",
        relaxation_wa_enabled: false,
        relaxation_wa_template_label: "RELAXATION_REMINDER",
        expiry_daily_delivery_time: "09:00",
        tiers: [],
    });
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [calcOpen, setCalcOpen] = useState(false);

    useEffect(() => {
        settingsService
            .getPricing()
            .then((data: PricingConfig) => {
                if (data) setConfig(data);
            })
            .catch(() => toast.error("Failed to load pricing"))
            .finally(() => setLoading(false));
    }, []);

    const orderedTiers = useMemo(() => {
        return [...config.tiers].sort(
            (a, b) => (TIER_ORDER[a.badge] ?? 99) - (TIER_ORDER[b.badge] ?? 99)
        );
    }, [config.tiers]);

    const updateTier = (
        badge: string,
        key: keyof PricingTier,
        value: number | boolean
    ) => {
        setConfig((prev) => ({
            ...prev,
            tiers: prev.tiers.map((t) =>
                t.badge === badge ? { ...t, [key]: value } : t
            ),
        }));
    };

    // Triggered by either clicking the Save button OR pressing Enter in any input field
    const handleFormSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setSaving(true);
        try {
            const payload = {
                ...config,
                tiers: [...config.tiers].sort(
                    (a, b) => (TIER_ORDER[a.badge] ?? 99) - (TIER_ORDER[b.badge] ?? 99)
                ),
            };
            await settingsService.savePricing(payload);
            toast.success("Pricing saved successfully");
        } catch {
            toast.error("Failed to save pricing");
        } finally {
            setSaving(false);
        }
    };

    return (
        <PageGuard privilege={Privilege.MANAGE_PRICING}>
            <div className="space-y-5 max-w-5xl px-2 sm:px-0 pb-10">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                        <h2 className="text-xl font-bold text-[var(--color-foreground)]">Pricing Settings</h2>
                        <p className="text-sm text-[var(--color-muted-foreground)] mt-0.5">Manage global taxes, charges, and badge-wise discounts.</p>
                    </div>
                    <Button variant="outline" type="button" icon={<Calculator className="h-4 w-4" />} onClick={() => setCalcOpen(true)}>Pricing Calculator</Button>
                </div>

                <SettingsNav />

                {loading ? (
                    <div className="flex justify-center py-12 text-[var(--color-muted-foreground)] animate-pulse">Loading pricing data…</div>
                ) : (
                    <form onSubmit={handleFormSubmit} className="space-y-5 dashboard-sticky-form">
                        <Card>
                            <CardHeader>
                                <CardTitle className="text-base flex items-center gap-2">
                                    <Clock className="h-4 w-4 text-amber-500" />
                                    Subscription Lifecycle & WhatsApp Notifications
                                </CardTitle>
                                <CardDescription>
                                    Control validity relaxation, expiry warning days, and automated daily WhatsApp template delivery.
                                </CardDescription>
                            </CardHeader>
                            <CardContent className="space-y-5">
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                    <Input
                                        label="Expiry Notify Days (before expiry)"
                                        type="number" min="1" step="1"
                                        value={String(config.expiry_notify_days ?? 7)}
                                        onChange={(e) => setConfig(p => ({ ...p, expiry_notify_days: Number(e.target.value) }))}
                                        hint="Warn users when this many days remain on their subscription."
                                    />
                                    <Input
                                        label="Relaxation Days (after expiry)"
                                        type="number" min="0" step="1"
                                        value={String(config.expiry_relaxation_days ?? 3)}
                                        onChange={(e) => setConfig(p => ({ ...p, expiry_relaxation_days: Number(e.target.value) }))}
                                        hint="Users keep access this many days past expiry before being suspended."
                                    />
                                </div>

                                {/* Automated WhatsApp Template Notifications Section */}
                                <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-muted)]/20 p-4 space-y-4">
                                    <div>
                                        <p className="text-sm font-semibold text-[var(--color-foreground)]">
                                            Automated Daily WhatsApp Notifications
                                        </p>
                                        <p className="text-xs text-[var(--color-muted-foreground)]">
                                            Select WhatsApp template labels to deliver to users daily when they enter the expiry warning or relaxation period.
                                        </p>
                                    </div>

                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                                        {/* Expiry Notify Template */}
                                        <div className="space-y-2 rounded-lg border border-[var(--color-border)] p-3 bg-[var(--color-card)]">
                                            <label className="flex items-center gap-2 cursor-pointer">
                                                <input
                                                    type="checkbox"
                                                    checked={Boolean(config.expiry_notify_wa_enabled)}
                                                    onChange={(e) => setConfig(p => ({ ...p, expiry_notify_wa_enabled: e.target.checked }))}
                                                    className="h-4 w-4 rounded border-[var(--color-border)] text-blue-600 focus:ring-blue-500"
                                                />
                                                <span className="text-xs font-semibold text-[var(--color-foreground)]">
                                                    Send Expiry Warning WhatsApp
                                                </span>
                                            </label>
                                            {config.expiry_notify_wa_enabled && (
                                                <Select
                                                    label="Expiry Template Label"
                                                    value={config.expiry_notify_wa_template_label || "EXPIRY_NOTIFY"}
                                                    onChange={(e) => setConfig(p => ({ ...p, expiry_notify_wa_template_label: e.target.value }))}
                                                    options={labelOptions}
                                                    hint="Template matching this label will be delivered daily."
                                                />
                                            )}
                                        </div>

                                        {/* Relaxation Reminder Template */}
                                        <div className="space-y-2 rounded-lg border border-[var(--color-border)] p-3 bg-[var(--color-card)]">
                                            <label className="flex items-center gap-2 cursor-pointer">
                                                <input
                                                    type="checkbox"
                                                    checked={Boolean(config.relaxation_wa_enabled)}
                                                    onChange={(e) => setConfig(p => ({ ...p, relaxation_wa_enabled: e.target.checked }))}
                                                    className="h-4 w-4 rounded border-[var(--color-border)] text-blue-600 focus:ring-blue-500"
                                                />
                                                <span className="text-xs font-semibold text-[var(--color-foreground)]">
                                                    Send Relaxation Period WhatsApp
                                                </span>
                                            </label>
                                            {config.relaxation_wa_enabled && (
                                                <Select
                                                    label="Relaxation Template Label"
                                                    value={config.relaxation_wa_template_label || "RELAXATION_REMINDER"}
                                                    onChange={(e) => setConfig(p => ({ ...p, relaxation_wa_template_label: e.target.value }))}
                                                    options={labelOptions}
                                                    hint="Template matching this label will be delivered daily."
                                                />
                                            )}
                                        </div>
                                    </div>

                                    {/* Daily Delivery Time Input */}
                                    <div className="border-t border-[var(--color-border)] pt-3">
                                        <div className="max-w-xs">
                                            <Input
                                                label="Daily Delivery Time (24h HH:MM)"
                                                type="time"
                                                value={config.expiry_daily_delivery_time || "09:00"}
                                                onChange={(e) => setConfig(p => ({ ...p, expiry_daily_delivery_time: e.target.value }))}
                                                hint="The template message will deliver to users daily at this time since the given relaxation and expiry notify days."
                                            />
                                        </div>
                                    </div>
                                </div>
                            </CardContent>
                        </Card>

                        <Card>
                            <CardHeader>
                                <CardTitle className="text-base">Global Charges & Taxes</CardTitle>
                                <CardDescription>These apply universally to all checkouts and renewals.</CardDescription>
                            </CardHeader>
                            <CardContent className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                                <Input
                                    label="GST Rate (%)" type="number" min="0" step="0.1"
                                    value={String(config.gst_rate)}
                                    onChange={(e) => setConfig(p => ({ ...p, gst_rate: Number(e.target.value) }))}
                                />
                                <div className="relative">
                                    <Input
                                        label="Base Maintenance Charge" type="number" min="0" step="1"
                                        value={String(config.maintenance_charge)}
                                        onChange={(e) => setConfig(p => ({ ...p, maintenance_charge: Number(e.target.value) }))}
                                        className="pl-8"
                                    />
                                    <IndianRupee className="absolute left-3 top-[34px] h-4 w-4 text-[var(--color-muted-foreground)]" />
                                </div>
                                <div className="relative">
                                    <Input
                                        label="Rental User (Monthly)" type="number" min="0" step="1"
                                        value={String(config.rental_base_price)}
                                        onChange={(e) => setConfig(p => ({ ...p, rental_base_price: Number(e.target.value) }))}
                                        className="pl-8"
                                    />
                                    <IndianRupee className="absolute left-3 top-[34px] h-4 w-4 text-[var(--color-muted-foreground)]" />
                                </div>
                            </CardContent>
                        </Card>

                        <Card>
                            <CardHeader>
                                <CardTitle className="text-base">Server Pricing Pipeline (Annual ₹)</CardTitle>
                                <CardDescription>Enter every resource rate as an annual amount in ₹. The selected billing period divides the annual subtotal; extra RAM uses the configured CPU to RAM quota.</CardDescription>
                            </CardHeader>
                            <CardContent className="space-y-5">
                                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                                    {([['basic_cpu','Base CPU / year'],['basic_ram','Base RAM / year'],['basic_ssd','Base SSD / year'],['cpu_price','Extra CPU / year'],['ram_price1','RAM Tier 1 / year'],['ram_price2','RAM Tier 2 / year'],['ssd_price','Extra SSD / year'],['ram_cpu_ratio','RAM per extra CPU'],['add_monthly','Monthly plan %'],['add_quarterly','Quarterly plan %'],['add_semiannual','Semiannual plan %'],['add_annual','Annual plan %']] as const).map(([key,label]) => <Input key={key} label={label} type="number" min={key.startsWith('add_') ? undefined : '0'} step="0.01" value={String(config[key])} onChange={(e) => setConfig(p => ({...p, [key]: Number(e.target.value)}))} />)}
                                </div>
                                <div className="space-y-4">
                                    {orderedTiers.map((t) => (
                                        <div key={t.badge} className="rounded-xl border border-[var(--color-border)] bg-[var(--color-muted)]/30 overflow-hidden">
                                            <div className="flex items-center justify-between border-b border-[var(--color-border)] bg-[var(--color-card)] px-4 py-3">
                                                <div className="flex items-center gap-2">
                                                    <span className="font-bold text-sm text-[var(--color-foreground)]">{t.badge} TIER</span>
                                                    {t.badge === "BASE" && <span className="bg-[var(--color-primary)]/10 text-[var(--color-primary)] text-[10px] px-2 py-0.5 rounded-full font-semibold">DEFAULT</span>}
                                                </div>
                                                <label className={`flex items-center gap-2 text-sm font-medium ${t.badge === "BASE" ? "opacity-50 cursor-not-allowed" : "cursor-pointer"}`}>
                                                    <input type="checkbox" checked={t.is_active} onChange={(e) => updateTier(t.badge, "is_active", e.target.checked)} disabled={t.badge === "BASE"} className="h-4 w-4 rounded border-[var(--color-border)] text-[var(--color-primary)]" />
                                                    <span className="text-[var(--color-foreground)]">Active</span>
                                                </label>
                                            </div>
                                            <div className={`p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 ${!t.is_active ? "opacity-50 pointer-events-none grayscale-[50%]" : ""}`}>
                                                <p className="text-sm text-[var(--color-muted-foreground)] sm:col-span-1 lg:col-span-3">Global resource rates above apply to all partner tiers.</p>
                                                <Input label="Discount (%)" type="number" min="0" max="100" step="0.1" value={String(t.discount_percentage)} onChange={(e) => updateTier(t.badge, "discount_percentage", Number(e.target.value))} />
                                            </div>
                                        </div>
                                    ))}
                                </div>
                                <div className="flex justify-end pt-4 border-t border-[var(--color-border)] dashboard-sticky-actions">
                                    <Button type="submit" loading={saving} icon={<Save className="h-4 w-4" />} className="w-full sm:w-auto">Save Pricing Changes</Button>
                                </div>
                            </CardContent>
                        </Card>
                    </form>
                )}
            </div>

            {/* Modal is outside the form so it doesn't intercept the Enter key */}
            <PricingCalculator
                open={calcOpen}
                onClose={() => setCalcOpen(false)}
                config={config}
            />
        </PageGuard>
    );
}

/* ───────────────────────── Calculator Modal ───────────────────────── */
function PricingCalculator({
    open,
    onClose,
    config,
}: {
    open: boolean;
    onClose: () => void;
    config: PricingConfig;
}) {
    const [cpu, setCpu] = useState(2);
    const [ram, setRam] = useState(4);
    const [ssd, setSsd] = useState(50);
    const [badge, setBadge] = useState("BASE");
    const [duration, setDuration] = useState("MONTHLY");

    const activeTiers = useMemo(
        () =>
            [...config.tiers]
                .filter((t) => t.is_active)
                .sort(
                    (a, b) => (TIER_ORDER[a.badge] ?? 99) - (TIER_ORDER[b.badge] ?? 99)
                ),
        [config.tiers]
    );

    useEffect(() => {
        if (activeTiers.length === 0) return;
        if (!activeTiers.some((t) => t.badge === badge)) {
            setBadge(activeTiers[0].badge);
        }
    }, [activeTiers, badge]);

    const tier = activeTiers.find((t) => t.badge === badge) || activeTiers[0] || null;

    const breakdown = useMemo(() => {
        if (!tier) return null;

        const yearly = config.basic_cpu + config.basic_ram + config.basic_ssd
            + Math.max(0, cpu - 1) * config.cpu_price
            + Math.min(Math.max(0, ram - 1), config.ram_cpu_ratio * Math.max(0, cpu - 1)) * config.ram_price1
            + Math.max(0, ram - 1 - config.ram_cpu_ratio * Math.max(0, cpu - 1)) * config.ram_price2
            + Math.max(0, ssd - 1) * config.ssd_price;
        const divider = ({MONTHLY:12, QUARTERLY:4, SEMIANNUAL:2, YEARLY:1} as Record<string, number>)[duration] || 12;
        const plan = ({MONTHLY:config.add_monthly, QUARTERLY:config.add_quarterly, SEMIANNUAL:config.add_semiannual, YEARLY:config.add_annual} as Record<string, number>)[duration] || 0;
        const basePrice = yearly * (1 + plan / 100) / divider;
        const discountAmount = basePrice * (tier.discount_percentage / 100);
        const afterDiscount = basePrice - discountAmount;
        const maintenance = config.maintenance_charge * (12 / divider);
        const subtotal = afterDiscount + maintenance;
        const gst = subtotal * (config.gst_rate / 100);
        const total = subtotal + gst;

        return {
            basePrice, discountAmount, maintenance, subtotal, gst, total,
        };
    }, [cpu, ram, ssd, duration, tier, config]);

    const formatINR = (n: number) =>
        `₹${n.toLocaleString("en-IN", {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
        })}`;

    return (
        <Modal
            open={open}
            onClose={onClose}
            title="Pricing Calculator"
            description="Estimate cost for any resource configuration and billing cycle."
            size="md"
        >
            <div className="space-y-5">
                {/* Tier + Billing Cycle */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <Select
                        label="Tier"
                        value={badge}
                        onChange={(e) => setBadge(e.target.value)}
                        options={activeTiers.map((t) => ({ label: t.badge, value: t.badge }))}
                    />
                    <Select
                        label="Billing Cycle"
                        value={duration}
                        onChange={(e) => setDuration(e.target.value)}
                        options={[
                            { label: "Monthly", value: "MONTHLY" },
                            { label: "Quarterly", value: "QUARTERLY" },
                            { label: "Semiannual", value: "SEMIANNUAL" },
                            { label: "Annual", value: "YEARLY" },
                        ]}
                    />
                </div>

                {/* Resource inputs */}
                <div className="grid grid-cols-3 gap-3">
                    <Input label="CPU" type="number" min={1} value={String(cpu)} onChange={(e) => setCpu(Number(e.target.value) || 0)} />
                    <Input label="RAM (GB)" type="number" min={1} value={String(ram)} onChange={(e) => setRam(Number(e.target.value) || 0)} />
                    <Input label="SSD (GB)" type="number" min={1} value={String(ssd)} onChange={(e) => setSsd(Number(e.target.value) || 0)} />
                </div>

                {/* Invoice Preview */}
                <div
                    className="rounded-xl border overflow-hidden"
                    style={{ backgroundColor: "var(--color-card)", borderColor: "var(--color-border)" }}
                >
                    <div
                        className="px-4 py-2.5 border-b"
                        style={{ backgroundColor: "var(--color-muted)", borderColor: "var(--color-border)" }}
                    >
                        <span className="text-sm font-semibold text-[var(--color-foreground)]">Invoice Preview</span>
                    </div>

                    <div className="p-4 space-y-2.5 text-sm">
                        <div className="flex justify-between">
                            <span className="text-[var(--color-muted-foreground)]">Base Amount</span>
                            <span className="font-mono tabular-nums font-medium text-[var(--color-foreground)]">
                                {breakdown ? formatINR(breakdown.basePrice) : "—"}
                            </span>
                        </div>

                        {breakdown && breakdown.discountAmount > 0 && (
                            <div className="flex justify-between text-[var(--color-success)]">
                                <span>Discount ({tier?.discount_percentage}%)</span>
                                <span className="font-mono tabular-nums">−{formatINR(breakdown.discountAmount)}</span>
                            </div>
                        )}

                        <div className="flex justify-between">
                            <span className="text-[var(--color-muted-foreground)]">Maintenance</span>
                            <span className="font-mono tabular-nums font-medium text-[var(--color-foreground)]">
                                +{breakdown ? formatINR(breakdown.maintenance) : "—"}
                            </span>
                        </div>

                        <div className="flex justify-between font-medium pt-2.5 border-t border-[var(--color-border)] text-[var(--color-foreground)]">
                            <span>Subtotal</span>
                            <span className="font-mono tabular-nums">
                                {breakdown ? formatINR(breakdown.subtotal) : "—"}
                            </span>
                        </div>

                        <div className="flex justify-between">
                            <span className="text-[var(--color-muted-foreground)]">GST ({config.gst_rate}%)</span>
                            <span className="font-mono tabular-nums font-medium text-[var(--color-foreground)]">
                                +{breakdown ? formatINR(breakdown.gst) : "—"}
                            </span>
                        </div>
                    </div>

                    {/* Total */}
                    <div
                        className="px-4 py-3.5 border-t flex items-center justify-between"
                        style={{
                            backgroundColor: "color-mix(in srgb, var(--color-primary) 10%, transparent)",
                            borderColor: "var(--color-border)",
                        }}
                    >
                        <span className="font-bold text-[var(--color-primary)]">Total</span>
                        <span className="font-bold text-lg font-mono tabular-nums text-[var(--color-primary)]">
                            {breakdown ? formatINR(breakdown.total) : "—"}
                        </span>
                    </div>
                </div>
            </div>
        </Modal>
    );
}
