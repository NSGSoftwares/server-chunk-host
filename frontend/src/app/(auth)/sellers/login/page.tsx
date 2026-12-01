"use client";

import { useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { getErrorMessage } from "@/lib/api";
import { useAuthStore } from "@/store/authStore";
import { ROUTES } from "@/lib/routes";
import { toast } from "sonner";
import { BriefcaseBusiness, Lock, User } from "lucide-react";

export default function SellersLoginPage() {
    const sellerLogin = useAuthStore((s) => s.sellerLogin);
    const [loading, setLoading] = useState(false);
    const [form, setForm] = useState({ username: "", password: "" });

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);
        try {
            await sellerLogin(form.username, form.password);
            toast.success("Welcome to Seller Portal!");
            window.location.href = ROUTES.DASHBOARD;
        } catch (err) {
            toast.error(getErrorMessage(err) || "Seller login failed");
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="w-full space-y-5">
            <div>
                <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-600/10 text-indigo-700 dark:text-indigo-300">
                    <BriefcaseBusiness className="h-5 w-5" />
                </div>
                <h1 className="text-2xl font-semibold tracking-tight text-[var(--color-foreground)] sm:text-[1.75rem]">Partner sign in</h1>
                <p className="mt-2 text-sm leading-6 text-[var(--color-muted-foreground)]">Access your partner and reseller workspace.</p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
                <Input
                    label="Username"
                    required
                    autoComplete="username"
                    leftIcon={<User className="h-4 w-4" />}
                    value={form.username}
                    onChange={(e) => setForm((p) => ({ ...p, username: e.target.value }))}
                />
                <Input
                    label="Password"
                    type="password"
                    required
                    autoComplete="current-password"
                    leftIcon={<Lock className="h-4 w-4" />}
                    value={form.password}
                    onChange={(e) => setForm((p) => ({ ...p, password: e.target.value }))}
                />
                <Button type="submit" loading={loading} className="h-11 w-full">
                    Sign in to partner portal
                </Button>
            </form>

            <p className="text-center text-xs text-[var(--color-muted-foreground)]">
                Don&apos;t have a seller account?{" "}
                <Link href="/sellers/register" className="text-[var(--color-primary)] hover:underline font-medium">
                    Apply here
                </Link>
            </p>
        </div>
    );
}
