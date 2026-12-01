"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Banknote, CheckCircle2, CreditCard, IndianRupee, Smartphone } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { billingService, settingsService, type PaymentConfig, type PaymentMethodConfig } from "@/lib/api";
import { PageGuard } from "@/components/rbac/PageGuard";
import { Privilege, PartnerPrivilege, ResellerPrivilege } from "@/lib/privileges";
import { ROUTES } from "@/lib/routes";
import { toast } from "sonner";

interface CartOrder {
    userId: string; userName: string; type: "VM" | "RENTAL";
    duration: "MONTHLY" | "QUARTERLY" | "SEMIANNUAL" | "YEARLY";
    cpu: number; ram: number; ssd: number; total: number; badge: string;
}

export default function PaymentPage() {
    return <PageGuard
        roles={["SUPER_ADMIN", "EMPLOYEE", "PARTNER", "RESELLER"]}
        privilege={Privilege.MANAGE_PURCHASES}
        partnerPrivilege={PartnerPrivilege.PARTNER_MANAGE_PURCHASES}
        resellerPrivilege={ResellerPrivilege.RESELLER_MANAGE_PURCHASES}
    ><PaymentCheckout /></PageGuard>;
}

function PaymentCheckout() {
    const router = useRouter();
    const [order, setOrder] = useState<CartOrder | null>(null);
    const [config, setConfig] = useState<PaymentConfig>({ methods: [], instructions: "" });
    const [methodCode, setMethodCode] = useState("");
    const [reference, setReference] = useState("");
    const [loading, setLoading] = useState(true);
    const [quoteLoading, setQuoteLoading] = useState(false);
    const [quoteError, setQuoteError] = useState("");
    const [submitting, setSubmitting] = useState(false);

    useEffect(() => {
        try {
            const saved = localStorage.getItem("cp-cart");
            if (saved) setOrder(JSON.parse(saved) as CartOrder);
        } catch {
            localStorage.removeItem("cp-cart");
        }
        settingsService.getPaymentInfo().then((data) => {
            setConfig(data);
            setMethodCode(data.methods[0]?.code || "");
        }).catch(() => toast.error("Could not load payment instructions")).finally(() => setLoading(false));
    }, []);

    useEffect(() => {
        if (!order) return;
        let active = true;
        setQuoteLoading(true);
        setQuoteError("");
        settingsService.getPricingQuote({ user_id: order.userId, type: order.type, duration: order.duration })
            .then((quote) => {
                if (!active) return;
                setOrder((current) => current ? { ...current, total: Number(quote.total), badge: quote.badge, cpu: quote.cpu, ram: quote.ram, ssd: quote.ssd } : current);
            })
            .catch((error) => {
                if (!active) return;
                setQuoteError(error?.response?.data?.detail || "Could not verify the current quote. Return to purchase and try again.");
            })
            .finally(() => { if (active) setQuoteLoading(false); });
        return () => { active = false; };
    }, [order?.userId, order?.type, order?.duration]);

    const method = config.methods.find((item) => item.code === methodCode);
    const cycleLabel: Record<CartOrder["duration"], string> = { MONTHLY: "Monthly", QUARTERLY: "Quarterly", SEMIANNUAL: "Semiannual", YEARLY: "Annual" };

    const submitPayment = async () => {
        if (!order) return toast.error("Your cart is empty. Select a user and quote first.");
        if (!method || !reference.trim() || quoteLoading || quoteError) return toast.error("Verify the quote, choose a payment method, and enter its reference number.");
        setSubmitting(true);
        try {
            await billingService.submitPayment({
                user_id: order.userId,
                type: order.type,
                billing_cycle: order.duration,
                payment_method: method.code,
                payment_reference: reference.trim(),
            });
            localStorage.removeItem("cp-cart");
            toast.success("Payment reference submitted. The order is pending verification.");
            router.push(ROUTES.HISTORY);
        } catch (error: any) {
            toast.error(error?.response?.data?.detail || "Payment could not be submitted");
        } finally {
            setSubmitting(false);
        }
    };

    if (loading) return <div className="animate-pulse p-10 text-[var(--color-muted-foreground)]">Loading payment methods…</div>;
    if (!order) return <Card className="mx-auto max-w-xl"><CardContent className="space-y-4 py-8 text-center"><p>Your cart is empty.</p><Button onClick={() => router.push(ROUTES.PURCHASE)}>Choose a user</Button></CardContent></Card>;

    return <div className="mx-auto max-w-3xl space-y-5 pb-10">
        <header><h2 className="text-xl font-bold">Complete Payment</h2><p className="text-sm text-[var(--color-muted-foreground)]">Pay using an enabled method below, then submit the transaction reference for verification.</p></header>
        <Card>
            <CardHeader><CardTitle className="text-base">Order Summary</CardTitle></CardHeader>
            <CardContent className="grid gap-3 sm:grid-cols-2">
                <Summary label="User" value={`${order.userName} (${order.type})`} />
                <Summary label="Billing cycle" value={`${cycleLabel[order.duration]} · ${order.badge}`} />
                <Summary label="Resources" value={`${order.cpu} CPU · ${order.ram} GB RAM · ${order.ssd} GB storage`} />
                <Summary label="Amount due" value={`₹${Number(order.total).toFixed(2)}`} strong />
            </CardContent>
        </Card>
        {config.methods.length === 0 ? <Card><CardContent className="py-8 text-center text-sm text-[var(--color-muted-foreground)]">No payment methods are enabled yet. Ask the Super Admin to configure payment settings.</CardContent></Card> : <>
            {quoteLoading && <p className="animate-pulse text-sm text-[var(--color-muted-foreground)]">Verifying current price…</p>}
            {quoteError && <p className="text-sm text-red-500">{quoteError}</p>}
            <Card>
                <CardHeader><CardTitle className="text-base">Payment Method</CardTitle><CardDescription>Methods and account details are provided by the Super Admin.</CardDescription></CardHeader>
                <CardContent className="space-y-5">
                    <Select label="Pay using" value={methodCode} onChange={(event) => setMethodCode(event.target.value)} options={config.methods.map((item) => ({ value: item.code, label: item.label }))} />
                    {method?.code === "UPI" && <div className="rounded-lg border border-[var(--color-border)] p-4"><p className="flex items-center gap-2 font-semibold"><Smartphone className="h-4 w-4" />UPI payment</p><p className="mt-2 text-sm">UPI ID: <strong>{method.upi_id}</strong></p>{method.payee_name && <p className="text-sm">Payee: {method.payee_name}</p>}<a className="mt-3 inline-flex text-sm text-[var(--color-primary)] underline" href={`upi://pay?pa=${encodeURIComponent(method.upi_id)}&pn=${encodeURIComponent(method.payee_name || "CloudPanel")}&am=${encodeURIComponent(Number(order.total).toFixed(2))}&cu=INR`}>Open UPI app</a>{method.instructions && <p className="mt-3 whitespace-pre-wrap text-sm text-[var(--color-muted-foreground)]">{method.instructions}</p>}</div>}
                    {method?.code === "BANK" && <div className="rounded-lg border border-[var(--color-border)] p-4"><p className="flex items-center gap-2 font-semibold"><Banknote className="h-4 w-4" />Bank transfer</p><dl className="mt-3 grid gap-2 text-sm sm:grid-cols-2"><Summary label="Bank" value={method.bank_name} /><Summary label="Account name" value={method.account_name} /><Summary label="Account number" value={method.account_number} /><Summary label="IFSC" value={method.ifsc} /><Summary label="Branch" value={method.branch || "—"} /></dl>{method.instructions && <p className="mt-3 whitespace-pre-wrap text-sm text-[var(--color-muted-foreground)]">{method.instructions}</p>}</div>}
                    {method?.code === "OTHER" && <div className="rounded-lg border border-[var(--color-border)] p-4"><p className="flex items-center gap-2 font-semibold"><CreditCard className="h-4 w-4" />{method.label}</p><p className="mt-2 whitespace-pre-wrap text-sm">{method.instructions || "Follow the payment instructions provided by the administrator."}</p></div>}
                    {config.instructions && <p className="whitespace-pre-wrap rounded-lg bg-[var(--color-muted)]/40 p-3 text-sm text-[var(--color-muted-foreground)]">{config.instructions}</p>}
                    <Input label="Transaction reference / UTR" required value={reference} onChange={(event) => setReference(event.target.value)} placeholder="Enter the bank/UPI transaction reference" hint="Submitting this creates an order marked pending verification. It does not mark the payment as successful." />
                </CardContent>
            </Card>
            <div className="flex justify-end"><Button loading={submitting} disabled={!reference.trim() || quoteLoading || !!quoteError} onClick={submitPayment} icon={<CheckCircle2 className="h-4 w-4" />}>Submit Payment for Verification</Button></div>
        </>}
    </div>;
}

function Summary({ label, value, strong = false }: { label: string; value?: string | number; strong?: boolean }) {
    return <div><p className="text-xs text-[var(--color-muted-foreground)]">{label}</p><p className={strong ? "flex items-center font-semibold text-[var(--color-primary)]" : "text-sm font-medium"}>{strong && <IndianRupee className="h-4 w-4" />}{value || "—"}</p></div>;
}
