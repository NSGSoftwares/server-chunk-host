"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowRight, Cloud, Cpu, HardDrive, IndianRupee, MemoryStick, Server } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import { Select } from "@/components/ui/Select";
import { PageGuard } from "@/components/rbac/PageGuard";
import { Privilege, PartnerPrivilege, ResellerPrivilege } from "@/lib/privileges";
import { userService } from "@/lib/api/userService";
import { settingsService } from "@/lib/api";
import type { CloudUser } from "@/types/user.types";
import { ROUTES } from "@/lib/routes";
import { toast } from "sonner";

type SubscriptionType = "VM" | "RENTAL";
type Cycle = "YEARLY" | "SEMIANNUAL" | "QUARTERLY" | "MONTHLY";
interface Quote {
    cpu: number; ram: number; ssd: number; badge: string; yearly_subtotal: number;
    base_price: number; discount_amount: number; maintenance_charge: number;
    subtotal: number; gst_rate: number; gst_amount: number; total: number;
}

const cycleOptions = [
    { label: "Annual (Recommended)", value: "YEARLY" },
    { label: "Semiannual", value: "SEMIANNUAL" },
    { label: "Quarterly", value: "QUARTERLY" },
    { label: "Monthly", value: "MONTHLY" },
];

export default function PurchasePage() {
    return <PageGuard
        roles={["SUPER_ADMIN", "EMPLOYEE", "PARTNER", "RESELLER"]}
        privilege={Privilege.MANAGE_PURCHASES}
        partnerPrivilege={PartnerPrivilege.PARTNER_MANAGE_PURCHASES}
        resellerPrivilege={ResellerPrivilege.RESELLER_MANAGE_PURCHASES}
    ><PurchaseCheckout /></PageGuard>;
}

function PurchaseCheckout() {
    const router = useRouter();
    const params = useSearchParams();
    const initialType: SubscriptionType = params.get("type")?.toUpperCase() === "RENTAL" ? "RENTAL" : "VM";
    const [type, setType] = useState<SubscriptionType>(initialType);
    const [cycle, setCycle] = useState<Cycle>("YEARLY");
    const [users, setUsers] = useState<CloudUser[]>([]);
    const [selectedId, setSelectedId] = useState(params.get("userId") || "");
    const [quote, setQuote] = useState<Quote | null>(null);
    const [loadingUsers, setLoadingUsers] = useState(true);
    const [loadingQuote, setLoadingQuote] = useState(false);

    useEffect(() => {
        let active = true;
        setLoadingUsers(true);
        setUsers([]);
        setQuote(null);
        userService.listDirectory({ page_size: 500, subscription_type: type })
            .then((result) => {
                if (!active) return;
                setUsers(result.results.filter((user) => user.subscription_type === type));
                const requested = params.get("userId");
                setSelectedId(requested && result.results.some((u) => u.id === requested) ? requested : "");
            })
            .catch(() => { if (active) toast.error("Could not load accessible users"); })
            .finally(() => { if (active) setLoadingUsers(false); });
        return () => { active = false; };
    }, [type, params]);

    const selectedUser = useMemo(() => users.find((user) => user.id === selectedId) || null, [users, selectedId]);

    useEffect(() => {
        if (!selectedUser) { setQuote(null); return; }
        let active = true;
        setLoadingQuote(true);
        setQuote(null);
        settingsService.getPricingQuote({ user_id: selectedUser.id, type, duration: cycle })
            .then((data) => { if (active) setQuote(data as Quote); })
            .catch((error) => {
                if (active) toast.error(error?.response?.data?.detail || "Could not calculate this user's price");
            })
            .finally(() => { if (active) setLoadingQuote(false); });
        return () => { active = false; };
    }, [selectedUser, type, cycle]);

    const proceedToPayment = () => {
        if (!selectedUser || !quote) return;
        const item = {
            userId: selectedUser.id,
            userName: selectedUser.full_name || `${selectedUser.first_name} ${selectedUser.last_name}`.trim(),
            type, badge: quote.badge, duration: cycle,
            cpu: quote.cpu, ram: quote.ram, ssd: quote.ssd,
            total: quote.total, quote,
        };
        localStorage.setItem("cp-cart", JSON.stringify(item));
        toast.success("Order added to cart");
        router.push(ROUTES.CART);
    };

    const changeType = (next: SubscriptionType) => {
        setSelectedId("");
        setType(next);
        const query = new URLSearchParams(params.toString());
        query.set("type", next);
        query.delete("userId");
        router.replace(`${ROUTES.PURCHASE}?${query.toString()}`);
    };

    return <div className="max-w-5xl space-y-5 pb-10">
        <header>
            <h2 className="text-xl font-bold">Purchase / Renew Subscription</h2>
            <p className="text-sm text-[var(--color-muted-foreground)]">Choose an existing configured user. The price is calculated from its saved resources and current pricing settings.</p>
        </header>

        <div className="grid gap-4 sm:grid-cols-2">
            <button type="button" onClick={() => changeType("VM")} className={`rounded-xl border p-4 text-left transition-colors ${type === "VM" ? "border-[var(--color-primary)] bg-[var(--color-primary)]/10" : "border-[var(--color-border)] bg-[var(--color-card)]"}`}>
                <span className="flex items-center gap-2 font-semibold"><Server className="h-4 w-4" /> VM User / Machine</span>
                <span className="mt-1 block text-xs text-[var(--color-muted-foreground)]">Dedicated VM resources and subscription</span>
            </button>
            <button type="button" onClick={() => changeType("RENTAL")} className={`rounded-xl border p-4 text-left transition-colors ${type === "RENTAL" ? "border-[var(--color-primary)] bg-[var(--color-primary)]/10" : "border-[var(--color-border)] bg-[var(--color-card)]"}`}>
                <span className="flex items-center gap-2 font-semibold"><Cloud className="h-4 w-4" /> Rental / Cloud User</span>
                <span className="mt-1 block text-xs text-[var(--color-muted-foreground)]">Shared rental resources and subscription</span>
            </button>
        </div>

        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
            <div className="space-y-5">
                <Card>
                    <CardHeader><CardTitle className="text-base">Select {type === "VM" ? "VM" : "Rental"} User</CardTitle><CardDescription>Only users visible to your account with this subscription type are listed.</CardDescription></CardHeader>
                    <CardContent>
                        <Select label="User" value={selectedId} onChange={(event) => setSelectedId(event.target.value)} placeholder={loadingUsers ? "Loading users…" : "Select a user"} disabled={loadingUsers} options={users.map((user) => ({ value: user.id, label: `${user.full_name || `${user.first_name} ${user.last_name}`.trim()} · ${user.username}` }))} />
                        {!loadingUsers && users.length === 0 && <p className="mt-3 text-sm text-[var(--color-muted-foreground)]">No {type === "VM" ? "VM" : "rental"} users are available. Create and configure one first.</p>}
                    </CardContent>
                </Card>

                {selectedUser && <Card>
                    <CardHeader><CardTitle className="text-base">User and Resource Details</CardTitle></CardHeader>
                    <CardContent className="space-y-4">
                        <div className="grid gap-3 sm:grid-cols-2">
                            <Detail label="Name" value={selectedUser.full_name || `${selectedUser.first_name} ${selectedUser.last_name}`.trim()} />
                            <Detail label="Username" value={selectedUser.username} />
                            <Detail label="Email" value={selectedUser.email} />
                            <Detail label="Phone" value={selectedUser.phone || "—"} />
                            <Detail label="Status" value={selectedUser.status} />
                            <Detail label="Server" value={selectedUser.target_server_name || selectedUser.server_name || "—"} />
                            <Detail label="Partner" value={selectedUser.owner_partner_name || "Direct"} />
                            <Detail label="Reseller" value={selectedUser.owner_reseller_name || "—"} />
                        </div>
                        <div className="grid gap-3 sm:grid-cols-3">
                            <Resource icon={Cpu} label="CPU" value={selectedUser.cpu_cores} unit="cores" />
                            <Resource icon={MemoryStick} label="RAM" value={selectedUser.ram_limit_gb} unit="GB" />
                            <Resource icon={HardDrive} label="Storage" value={selectedUser.storage_quota_gb} unit="GB" />
                        </div>
                        {(!selectedUser.cpu_cores || !selectedUser.ram_limit_gb || !selectedUser.storage_quota_gb) && <p className="text-sm text-amber-600">This user has incomplete saved resource details, so a price cannot be quoted.</p>}
                    </CardContent>
                </Card>}

                <Card>
                    <CardHeader><CardTitle className="text-base">Billing Cycle</CardTitle><CardDescription>Annual billing is selected by default and recommended.</CardDescription></CardHeader>
                    <CardContent><Select value={cycle} onChange={(event) => setCycle(event.target.value as Cycle)} options={cycleOptions} /></CardContent>
                </Card>
            </div>

            <Card className="h-fit lg:sticky lg:top-20">
                <CardHeader><CardTitle className="text-base">Price Summary</CardTitle></CardHeader>
                <CardContent className="space-y-4">
                    {!selectedUser && <p className="text-sm text-[var(--color-muted-foreground)]">Select a user to see the configured price.</p>}
                    {loadingQuote && <p className="animate-pulse text-sm text-[var(--color-muted-foreground)]">Calculating price…</p>}
                    {quote && <>
                        <p className="text-xs text-[var(--color-muted-foreground)]">{quote.badge} tier · {cycleOptions.find((option) => option.value === cycle)?.label}</p>
                        <SummaryRow label="Cycle amount" value={quote.base_price} />
                        {quote.discount_amount > 0 && <SummaryRow label="Partner discount" value={-quote.discount_amount} />}
                        <SummaryRow label="Maintenance" value={quote.maintenance_charge} />
                        <SummaryRow label="Subtotal" value={quote.subtotal} />
                        <SummaryRow label={`GST (${quote.gst_rate}%)`} value={quote.gst_amount} />
                        <div className="border-t border-[var(--color-border)] pt-3"><p className="text-xs text-[var(--color-muted-foreground)]">Total payable</p><p className="flex items-center text-2xl font-bold text-[var(--color-primary)]"><IndianRupee className="h-5 w-5" />{quote.total.toFixed(2)}</p></div>
                    </>}
                    <Button className="w-full" size="lg" onClick={proceedToPayment} disabled={!selectedUser || !quote || loadingQuote} icon={<ArrowRight className="h-4 w-4" />}>Proceed to Pay</Button>
                </CardContent>
            </Card>
        </div>
    </div>;
}

function Detail({ label, value }: { label: string; value?: string | number | null }) {
    return <div className="min-w-0"><p className="text-xs text-[var(--color-muted-foreground)]">{label}</p><p className="break-words text-sm font-medium">{value || "—"}</p></div>;
}

function Resource({ icon: Icon, label, value, unit }: { icon: React.ElementType; label: string; value?: number | null; unit: string }) {
    return <div className="rounded-lg border border-[var(--color-border)] p-3"><p className="flex items-center gap-2 text-xs text-[var(--color-muted-foreground)]"><Icon className="h-4 w-4" />{label}</p><p className="mt-1 font-semibold">{value ? `${value} ${unit}` : "Not configured"}</p></div>;
}

function SummaryRow({ label, value }: { label: string; value: number }) {
    return <div className="flex justify-between gap-3 text-sm"><span className="text-[var(--color-muted-foreground)]">{label}</span><span className="font-mono">₹{Math.abs(value).toFixed(2)}{value < 0 ? " credit" : ""}</span></div>;
}
