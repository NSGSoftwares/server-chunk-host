// src/app/(dashboard)/accounts/pending/page.tsx  (optional)
"use client";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { masterAccountService } from "@/lib/api/masterAccountService";
import { Button } from "@/components/ui/Button";
import { ROUTES } from "@/lib/routes";

export default function PendingAccountsPage() {
    const { data = [] } = useQuery({
        queryKey: ["accounts", "pending"],
        queryFn: () => masterAccountService.list({ pending: true }),
    });

    return (
        <div className="space-y-4">
            <h2 className="text-xl font-bold">Pending Role Assignment ({data.length})</h2>
            <div className="grid gap-2">
                {data.map((a) => (
                    <div key={a.id} className="flex items-center justify-between rounded-md border border-[var(--color-border)] p-3">
                        <div>
                            <p className="font-medium">{a.first_name} {a.last_name} <span className="text-xs text-[var(--color-muted-foreground)]">@{a.username}</span></p>
                            <p className="text-xs text-[var(--color-muted-foreground)]">{a.email}</p>
                        </div>
                        <Link href={`${ROUTES.ACCOUNTS.CREATE}?id=${a.id}`}>
                            <Button size="sm">Assign Role</Button>
                        </Link>
                    </div>
                ))}
            </div>
        </div>
    );
}