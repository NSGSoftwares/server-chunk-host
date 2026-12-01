"use client";

import { useState, useEffect } from "react";
import { formatDate } from "@/lib/utils";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Loader2 } from "lucide-react";
import type { Subscription } from "@/types/subscription.types";
import { toast } from "sonner";
import { subscriptionService } from "@/lib/api";

export function ExpiringUsers() {
    const [expiringUsers, setExpiringUsers] = useState<Subscription[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [renewingId, setRenewingId] = useState<string | null>(null);

    useEffect(() => {
        let isMounted = true;

        async function fetchExpiringUsers() {
            try {
                setIsLoading(true);
                const data = await subscriptionService.expiring();

                if (isMounted) {
                    setExpiringUsers(data);
                }
            } catch (error) {
                console.error(error);
                toast.error("Failed to load expiring users");
            } finally {
                if (isMounted) setIsLoading(false);
            }
        }

        fetchExpiringUsers();

        return () => {
            isMounted = false;
        };
    }, []);

    const handleRenew = async (subscription: Subscription) => {
        setRenewingId(subscription.id);
        try {
            await subscriptionService.renew(subscription.id, 30);
            toast.success(`Subscription renewed for ${subscription.user_name || subscription.user_email}`);

            // Remove user from the expiring list upon successful renewal
            setExpiringUsers((prev) => prev.filter((item) => item.id !== subscription.id));
        } catch (error) {
            console.error(error);
            toast.error(`Failed to renew subscription for ${subscription.user_name || subscription.user_email}`);
        } finally {
            setRenewingId(null);
        }
    };

    return (
        <Card>
            <CardHeader>
                <div className="flex items-center justify-between">
                    <CardTitle>Expiring Soon</CardTitle>
                    {!isLoading && expiringUsers.length > 0 && (
                        <Badge variant="warning" dot>
                            {expiringUsers.length} users
                        </Badge>
                    )}
                </div>
            </CardHeader>
            <CardContent className="pt-4 space-y-3">
                {isLoading ? (
                    <div className="flex items-center justify-center py-8 text-[var(--color-muted-foreground)]">
                        <Loader2 className="h-5 w-5 animate-spin" />
                    </div>
                ) : expiringUsers.length === 0 ? (
                    <p className="py-6 text-center text-xs text-[var(--color-muted-foreground)]">
                        None expiring soon
                    </p>
                ) : (
                    expiringUsers.map((sub) => {
                        return (
                            <div
                                key={sub.id}
                                className="flex items-center gap-3 rounded-lg border p-3"
                                style={{
                                    backgroundColor: "var(--color-warning-subtle)",
                                    borderColor: "var(--color-warning-border)",
                                }}
                            >
                                <div className="flex-1 min-w-0">
                                    <p className="truncate text-xs font-medium text-[var(--color-foreground)]">
                                        {sub.user_name || sub.user_email}
                                    </p>
                                    <p className="text-[10px] text-[var(--color-muted-foreground)]">
                                        Expires {formatDate(sub.valid_until)} ·{" "}
                                        <span className="font-semibold text-amber-600 dark:text-amber-400">
                                            {sub.days_remaining}d left
                                        </span>
                                    </p>
                                </div>
                                <Button
                                    variant="outline"
                                    size="xs"
                                    disabled={renewingId === sub.id}
                                    onClick={() => handleRenew(sub)}
                                >
                                    {renewingId === sub.id ? "Renewing…" : "Renew 30 days"}
                                </Button>
                            </div>
                        );
                    })
                )}
            </CardContent>
        </Card>
    );
}
