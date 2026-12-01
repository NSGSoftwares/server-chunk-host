"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { CreditCard, Trash2, IndianRupee } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { ROUTES } from "@/lib/routes";
import { toast } from "sonner";
import { PageGuard } from "@/components/rbac/PageGuard";
import { Privilege, PartnerPrivilege, ResellerPrivilege } from "@/lib/privileges";

export default function CartPage() {
    return <PageGuard
        roles={["SUPER_ADMIN", "EMPLOYEE", "PARTNER", "RESELLER"]}
        privilege={Privilege.MANAGE_PURCHASES}
        partnerPrivilege={PartnerPrivilege.PARTNER_MANAGE_PURCHASES}
        resellerPrivilege={ResellerPrivilege.RESELLER_MANAGE_PURCHASES}
    ><CartContents /></PageGuard>;
}

function CartContents() {
    const router = useRouter();
    const [item, setItem] = useState<any>(null);

    useEffect(() => {
        const cart = localStorage.getItem("cp-cart");
        if (cart) setItem(JSON.parse(cart));
    }, []);

    const remove = () => {
        localStorage.removeItem("cp-cart");
        setItem(null);
        toast.success("Removed from cart");
    };

    const checkout = () => {
        if (!item) return toast.error("Cart is empty");
        // TODO: POST to /api/v1/orders/ to save cart to database
        router.push(`${ROUTES.PAYMENT}?total=${item.total}&type=${item.type}`);
    };

    return (
        <div className="space-y-5 max-w-2xl">
            <h2 className="text-xl font-bold">Your Cart</h2>

            <Card>
                <CardHeader><CardTitle className="text-base">Order Details</CardTitle></CardHeader>
                <CardContent className="space-y-3">
                    {!item ? (
                        <p className="py-10 text-center text-sm text-[var(--color-muted-foreground)]">Your cart is empty</p>
                    ) : (
                        <>
                            <div className="flex items-center justify-between rounded-lg border border-[var(--color-border)] p-4">
                                <div>
                                    <p className="text-sm font-semibold">{item.userName} · {item.type} Subscription ({item.badge})</p>
                                    <p className="text-xs text-[var(--color-muted-foreground)]">
                                        {item.cpu} vCPU · {item.ram} GB RAM · {item.ssd} GB Storage · {item.duration} billing
                                    </p>
                                </div>
                                <div className="flex items-center gap-3">
                                    <p className="font-bold flex items-center"><IndianRupee className="h-4 w-4" /> {item.total.toFixed(2)}</p>
                                    <Button variant="ghost" size="xs" onClick={remove}><Trash2 className="h-4 w-4 text-red-500" /></Button>
                                </div>
                            </div>

                            <div className="flex justify-end">
                                <Button icon={<CreditCard className="h-4 w-4" />} onClick={checkout}>Proceed to Payment</Button>
                            </div>
                        </>
                    )}
                </CardContent>
            </Card>
        </div>
    );
}
