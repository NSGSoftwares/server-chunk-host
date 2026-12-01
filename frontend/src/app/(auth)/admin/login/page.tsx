"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { getErrorMessage } from "@/lib/api";
import { useAuthStore } from "@/store/authStore";
import { ROUTES } from "@/lib/routes";
import { toast } from "sonner";
import { Lock, ShieldCheck, User } from "lucide-react";

export default function AdminLoginPage() {
    const adminLogin = useAuthStore((s) => s.adminLogin);
    const [loading, setLoading] = useState(false);
    const [form, setForm] = useState({ username: "", password: "" });

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);
        try {
            // Store action handles API call, tokens, and privileges automatically
            await adminLogin(form.username, form.password);
            toast.success("Welcome back, Admin!");
            window.location.href = ROUTES.DASHBOARD;
        } catch (err) {
            toast.error(getErrorMessage(err) || "Admin login failed");
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="w-full space-y-5">
            <div>
                <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-blue-600/10 text-blue-700 dark:text-blue-300">
                    <ShieldCheck className="h-5 w-5" />
                </div>
                <h1 className="text-2xl font-semibold tracking-tight text-[var(--color-foreground)] sm:text-[1.75rem]">Administrator sign in</h1>
                <p className="mt-2 text-sm leading-6 text-[var(--color-muted-foreground)]">Sign in to manage your CloudPanel workspace.</p>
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
                    Sign in to administrator portal
                </Button>
            </form>
        </div>
    );
}
