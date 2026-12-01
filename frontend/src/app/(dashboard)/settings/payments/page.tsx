"use client";

import { useEffect, useState } from "react";
import { CreditCard, Save } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import { SettingsNav } from "@/components/settings/SettingsNav";
import { PageGuard } from "@/components/rbac/PageGuard";
import { settingsService, type PaymentConfig, type PaymentMethodConfig } from "@/lib/api";
import { toast } from "sonner";

const methodDefaults: PaymentMethodConfig[] = [
    { code: "UPI", label: "UPI", enabled: false, upi_id: "", payee_name: "", bank_name: "", account_name: "", account_number: "", ifsc: "", branch: "", instructions: "" },
    { code: "BANK", label: "Bank Transfer", enabled: false, upi_id: "", payee_name: "", bank_name: "", account_name: "", account_number: "", ifsc: "", branch: "", instructions: "" },
    { code: "OTHER", label: "Other", enabled: false, upi_id: "", payee_name: "", bank_name: "", account_name: "", account_number: "", ifsc: "", branch: "", instructions: "" },
];

export default function PaymentSettingsPage() {
    const [config, setConfig] = useState<PaymentConfig>({ methods: methodDefaults, instructions: "" });
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        settingsService.getPaymentConfig().then((saved) => setConfig({
            instructions: saved.instructions || "",
            methods: methodDefaults.map((base) => ({ ...base, ...(saved.methods?.find((m) => m.code === base.code) || {}) })),
        })).catch(() => toast.error("Could not load payment settings")).finally(() => setLoading(false));
    }, []);

    const updateMethod = (code: PaymentMethodConfig["code"], key: keyof PaymentMethodConfig, value: string | boolean) =>
        setConfig((current) => ({ ...current, methods: current.methods.map((method) => method.code === code ? { ...method, [key]: value } : method) }));

    const save = async (event: React.FormEvent) => {
        event.preventDefault();
        setSaving(true);
        try {
            const saved = await settingsService.savePaymentConfig(config);
            setConfig(saved);
            toast.success("Payment settings saved");
        } catch {
            toast.error("Could not save payment settings");
        } finally {
            setSaving(false);
        }
    };

    return <PageGuard roles={["SUPER_ADMIN"]}>
        <div className="max-w-5xl space-y-5 pb-28">
            <div>
                <h2 className="text-xl font-bold">Payment Settings</h2>
                <p className="text-sm text-[var(--color-muted-foreground)]">Configure the payment instructions shared by all checkout users.</p>
            </div>
            <SettingsNav />
            {loading ? <div className="animate-pulse py-10 text-center">Loading payment settings…</div> : <form onSubmit={save} className="dashboard-sticky-form space-y-5">
                {config.methods.map((method) => <Card key={method.code}>
                    <CardHeader>
                        <CardTitle className="flex items-center gap-2 text-base"><CreditCard className="h-4 w-4" />{method.label}</CardTitle>
                        <CardDescription>Enable this method to show its instructions at checkout.</CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-4">
                        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={method.enabled} onChange={(e) => updateMethod(method.code, "enabled", e.target.checked)} />Enable {method.label}</label>
                        {method.code === "UPI" && <div className="grid gap-4 sm:grid-cols-2"><Input label="UPI ID" value={method.upi_id} onChange={(e) => updateMethod(method.code, "upi_id", e.target.value)} /><Input label="Payee Name" value={method.payee_name} onChange={(e) => updateMethod(method.code, "payee_name", e.target.value)} /></div>}
                        {method.code === "BANK" && <div className="grid gap-4 sm:grid-cols-2"><Input label="Bank Name" value={method.bank_name} onChange={(e) => updateMethod(method.code, "bank_name", e.target.value)} /><Input label="Account Name" value={method.account_name} onChange={(e) => updateMethod(method.code, "account_name", e.target.value)} /><Input label="Account Number" value={method.account_number} onChange={(e) => updateMethod(method.code, "account_number", e.target.value)} /><Input label="IFSC" value={method.ifsc} onChange={(e) => updateMethod(method.code, "ifsc", e.target.value.toUpperCase())} /><Input label="Branch (optional)" value={method.branch} onChange={(e) => updateMethod(method.code, "branch", e.target.value)} /></div>}
                        <label className="block space-y-1 text-sm"><span>Checkout instructions</span><textarea className="min-h-24 w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-control)] p-3" value={method.instructions} onChange={(e) => updateMethod(method.code, "instructions", e.target.value)} placeholder="Optional instructions for this payment method" /></label>
                    </CardContent>
                </Card>)}
                <Card><CardContent className="pt-5"><label className="block space-y-1 text-sm"><span>Shared instructions</span><textarea className="min-h-24 w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-control)] p-3" value={config.instructions} onChange={(e) => setConfig((c) => ({ ...c, instructions: e.target.value }))} placeholder="Processing notes shown for all payment methods" /></label></CardContent></Card>
                <div className="dashboard-sticky-actions"><Button type="submit" loading={saving} icon={<Save className="h-4 w-4" />}>Save Payment Settings</Button></div>
            </form>}
        </div>
    </PageGuard>;
}
