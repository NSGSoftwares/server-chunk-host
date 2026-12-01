"use client";

import Link from "next/link";
import { Cloud } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/Card";
import { ROUTES } from "@/lib/routes";

export default function RentalUsersPage() {
    return (
        <div className="space-y-5">
            <div className="flex items-center justify-between gap-4">
                <div>
                    <h2 className="text-xl font-bold text-[var(--color-foreground)] flex items-center gap-2">
                        <Cloud className="h-5 w-5 text-purple-500" /> Rental Users
                    </h2>
                    <p className="text-sm text-[var(--color-muted-foreground)]">
                        Cloud access / rental subscriptions
                    </p>
                </div>
                <Link href={ROUTES.SUBSCRIPTIONS.RENTAL_ASSIGN}>
                    <Button>Assign Rental User</Button>
                </Link>
            </div>
            <Card>
                <CardHeader>
                    <CardTitle className="text-base">Assigned rental users</CardTitle>
                    <CardDescription>
                        Wire to <code className="text-xs">GET /subscriptions/?type=RENTAL</code>.
                        Assignment form: <code className="text-xs">/subscriptions/rental-users/assign</code>
                    </CardDescription>
                </CardHeader>
                <CardContent className="py-10 text-center text-sm text-[var(--color-muted-foreground)]">
                    No rental assignments loaded yet
                </CardContent>
            </Card>
        </div>
    );
}