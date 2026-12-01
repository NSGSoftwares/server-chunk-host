"use client";

import { useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { getErrorMessage } from "@/lib/api";
import { useAuthStore } from "@/store/authStore";
import { ROUTES } from "@/lib/routes";
import { toast } from "sonner";
import { Cloud, Lock, User } from "lucide-react";

export default function UserLoginPage() {
    const userLogin = useAuthStore((s) => s.userLogin);
    const [loading, setLoading] = useState(false);
    const [form, setForm] = useState({ username: "", password: "" });

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);
        try {
            await userLogin(form.username, form.password);
            toast.success("Welcome back!");
            window.location.href = ROUTES.DASHBOARD;
        } catch (err) {
            toast.error(getErrorMessage(err) || "User login failed");
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="w-full space-y-5">
            <div>
                <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-cyan-600/10 text-cyan-700 dark:text-cyan-300">
                    <Cloud className="h-5 w-5" />
                </div>
                <h1 className="text-2xl font-semibold tracking-tight text-[var(--color-foreground)] sm:text-[1.75rem]">Cloud user sign in</h1>
                <p className="mt-2 text-sm leading-6 text-[var(--color-muted-foreground)]">Access your cloud desktop and subscription details.</p>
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
                    Sign in to cloud user portal
                </Button>
            </form>

            <p className="text-center text-xs">
                <Link href={ROUTES.FORGOT_PASSWORD} className="font-medium text-[var(--color-primary)] hover:underline">Forgot your password?</Link>
            </p>
        </div>
    );
}
