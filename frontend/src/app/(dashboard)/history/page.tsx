"use client";

import { useEffect, useState } from "react";
import { ClipboardList, IndianRupee } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell, TableEmpty } from "@/components/ui/Table";
import { billingService } from "@/lib/api";
import { toast } from "sonner";
import { PageGuard } from "@/components/rbac/PageGuard";
import { Privilege, PartnerPrivilege, ResellerPrivilege } from "@/lib/privileges";

type Order = Awaited<ReturnType<typeof billingService.listOrders>>[number];

export default function HistoryPage() {
    return <PageGuard
        roles={["SUPER_ADMIN", "EMPLOYEE", "PARTNER", "RESELLER"]}
        privilegeAnyGroups={[[Privilege.VIEW_PAYMENT_HISTORY], [Privilege.MANAGE_PURCHASES]]}
        partnerPrivilegeAnyGroups={[[PartnerPrivilege.PARTNER_VIEW_BILLING], [PartnerPrivilege.PARTNER_MANAGE_PURCHASES]]}
        resellerPrivilegeAnyGroups={[[ResellerPrivilege.RESELLER_VIEW_BILLING], [ResellerPrivilege.RESELLER_MANAGE_PURCHASES]]}
        allowReseller
    ><HistoryContents /></PageGuard>;
}

function HistoryContents() {
    const [orders, setOrders] = useState<Order[]>([]);
    const [loading, setLoading] = useState(true);
    useEffect(() => {
        billingService.listOrders().then(setOrders).catch(() => toast.error("Could not load payment history")).finally(() => setLoading(false));
    }, []);

    return <div className="space-y-5">
        <div>
            <h2 className="flex items-center gap-2 text-xl font-bold"><ClipboardList className="h-5 w-5" /> Payment History</h2>
            <p className="text-sm text-[var(--color-muted-foreground)]">Track submitted orders and payment verification status.</p>
        </div>
        <Card>
            <CardHeader><CardTitle className="text-base">Transaction History</CardTitle></CardHeader>
            <CardContent><div className="overflow-x-auto"><Table>
                <TableHeader><TableRow className="bg-[var(--color-muted)]/50"><TableHead>Order</TableHead><TableHead>User</TableHead><TableHead>Cycle</TableHead><TableHead>Payment</TableHead><TableHead>Amount (₹)</TableHead><TableHead>Status</TableHead><TableHead>Date</TableHead></TableRow></TableHeader>
                <TableBody>
                    {loading ? <TableEmpty message="Loading orders…" /> : orders.length === 0 ? <TableEmpty message="No purchase history yet" /> : orders.map((order) => <TableRow key={order.id}>
                        <TableCell><div className="font-mono text-xs">{order.id.slice(0, 8)}</div><Badge variant="info">{order.type}</Badge></TableCell>
                        <TableCell><div>{order.user_name}</div><div className="text-xs text-[var(--color-muted-foreground)]">{order.username}</div></TableCell>
                        <TableCell>{order.billing_cycle}</TableCell>
                        <TableCell><div>{order.payment_method}</div><div className="text-xs text-[var(--color-muted-foreground)]">{order.payment_reference}</div></TableCell>
                        <TableCell className="font-bold"><span className="inline-flex items-center"><IndianRupee className="h-3.5 w-3.5" />{Number(order.amount).toFixed(2)}</span></TableCell>
                        <TableCell><Badge variant={order.status === "SUCCESS" ? "success" : order.status === "FAILED" ? "danger" : "warning"}>{order.status === "PENDING" ? "Pending verification" : order.status}</Badge></TableCell>
                        <TableCell>{new Date(order.date).toLocaleString()}</TableCell>
                    </TableRow>)}
                </TableBody>
            </Table></div></CardContent>
        </Card>
    </div>;
}
