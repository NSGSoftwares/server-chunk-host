"use client";

import { use, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
    ArrowLeft, Save, Eye, EyeOff, KeyRound, User as UserIcon, Lock, Mail,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Card, CardHeader, CardTitle, CardContent, CardDescription } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Spinner";
import { PhoneInput, buildFullPhone, isValidLocalPhone } from "@/components/ui/PhoneInput";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import { useEmployee } from "@/lib/queries/useRbac";
import { employeeService, getErrorMessage } from "@/lib/api";
import { ROUTES } from "@/lib/routes";

export default function EmployeeEditPage({
    params,
}: {
    params: Promise<{ id: string }>;
}) {
    const { id } = use(params);
    const router = useRouter();
    const qc = useQueryClient();

    const { data: user, isLoading } = useEmployee(id);

    const [saving, setSaving] = useState(false);
    const [showPw, setShowPw] = useState(false);

    const [countryCode, setCountryCode] = useState("+91");
    const [localNumber, setLocalNumber] = useState("");

    const [form, setForm] = useState({
        first_name: "",
        last_name: "",
        username: "",
        email: "",
        password: "",
        confirm_password: "",
    });

    useEffect(() => {
        if (user) {
            setForm((prev) => ({
                ...prev,
                first_name: user.first_name || "",
                last_name: user.last_name || "",
                username: user.username || "",
                email: user.email || "",
            }));

            const rawPhone = user.phone || "";
            if (rawPhone.startsWith("+")) {
                const dials = ["+971", "+966", "+880", "+977", "+91", "+94", "+92", "+86", "+82", "+81", "+65", "+63", "+62", "+61", "+60", "+55", "+49", "+44", "+39", "+34", "+33", "+27", "+1"];
                const match = dials.find((d) => rawPhone.startsWith(d));
                if (match) {
                    setCountryCode(match);
                    setLocalNumber(rawPhone.slice(match.length).replace(/\D/g, ""));
                } else {
                    setLocalNumber(rawPhone.replace(/\D/g, ""));
                }
            } else {
                setLocalNumber(rawPhone.replace(/\D/g, ""));
            }
        }
    }, [user]);

    const set = (k: keyof typeof form, v: string) => setForm((p) => ({ ...p, [k]: v }));

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();

        if (!form.first_name.trim() || !form.last_name.trim())
            return toast.error("First and Last name are required");
        if (localNumber && !isValidLocalPhone(countryCode, localNumber))
            return toast.error("Enter a valid phone number");

        if (form.password) {
            if (form.password.length < 8) return toast.error("Password must be at least 8 characters");
            if (form.password !== form.confirm_password) return toast.error("Passwords do not match");
        }

        setSaving(true);
        try {
            const payload: Record<string, unknown> = {
                first_name: form.first_name,
                last_name: form.last_name,
                username: form.username,
                email: form.email,
                phone: localNumber ? buildFullPhone(countryCode, localNumber) : "",
            };

            if (form.password) {
                payload.password = form.password;
            }

            await employeeService.update(id, payload);
            toast.success("Employee updated successfully");
            qc.invalidateQueries({ queryKey: ["employees"] });
            qc.invalidateQueries({ queryKey: ["employee", id] });
            router.push(ROUTES.EMPLOYEES_DETAIL(id));
        } catch (error) {
            toast.error(getErrorMessage(error));
        } finally {
            setSaving(false);
        }
    };

    if (isLoading) {
        return (
            <div className="max-w-3xl space-y-5 p-4">
                <Skeleton className="h-10 w-1/2" />
                <Skeleton className="h-64 w-full" />
            </div>
        );
    }

    if (!user) return null;

    return (
        <div className="max-w-3xl space-y-5 px-2 sm:px-0 pb-10">
            <div className="flex items-center gap-3">
                <Link href={ROUTES.EMPLOYEES_DETAIL(id)}>
                    <Button variant="ghost" size="sm" className="hidden sm:flex">
                        <ArrowLeft className="h-4 w-4" />
                    </Button>
                </Link>
                <div>
                    <h2 className="text-xl font-bold text-[var(--color-foreground)] break-all">
                        Edit {user.username}
                    </h2>
                    <p className="text-sm text-[var(--color-muted-foreground)]">
                        Update employee details and login credentials
                    </p>
                </div>
            </div>

            <form onSubmit={handleSubmit} className="space-y-5 dashboard-sticky-form">
                <Card>
                    <CardHeader>
                        <CardTitle className="text-base">Account Details</CardTitle>
                        <CardDescription>Basic identity & contact info</CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-4">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <Input label="First Name" required value={form.first_name} onChange={(e) => set("first_name", e.target.value)} />
                            <Input label="Last Name" required value={form.last_name} onChange={(e) => set("last_name", e.target.value)} />
                            <Input label="Email Address" type="email" required value={form.email} onChange={(e) => set("email", e.target.value)} />
                            <PhoneInput
                                label="WhatsApp / Mobile Number"
                                countryCode={countryCode}
                                number={localNumber}
                                onCountryCodeChange={setCountryCode}
                                onNumberChange={setLocalNumber}
                                hint="Default India (+91)."
                            />
                        </div>
                    </CardContent>
                </Card>

                <Card>
                    <CardHeader>
                        <CardTitle className="text-base">Login Credentials</CardTitle>
                        <CardDescription>Reset password by entering a new one (leave blank to keep current)</CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-4">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <Input
                                label="Account Username"
                                required
                                value={form.username}
                                onChange={(e) => set("username", e.target.value)}
                                leftIcon={<UserIcon className="h-4 w-4 text-[var(--color-muted-foreground)]" />}
                            />
                            <Input
                                label="Email (login)"
                                type="email"
                                required
                                value={form.email}
                                disabled
                                leftIcon={<Mail className="h-4 w-4 text-[var(--color-muted-foreground)]" />}
                                hint="Same as email above"
                            />
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div className="relative">
                                <Input
                                    label="New Password"
                                    type={showPw ? "text" : "password"}
                                    value={form.password}
                                    onChange={(e) => set("password", e.target.value)}
                                    placeholder="Leave blank to keep current"
                                    leftIcon={<Lock className="h-4 w-4 text-[var(--color-muted-foreground)]" />}
                                    hint="Min 8 characters"
                                />
                                <button
                                    type="button"
                                    onClick={() => setShowPw(!showPw)}
                                    className="absolute right-2 top-8 rounded p-1.5 text-[var(--color-muted-foreground)] hover:bg-[var(--color-muted)]"
                                >
                                    {showPw ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                                </button>
                            </div>
                            <Input
                                label="Confirm New Password"
                                type={showPw ? "text" : "password"}
                                value={form.confirm_password}
                                onChange={(e) => set("confirm_password", e.target.value)}
                                error={form.confirm_password && form.password !== form.confirm_password ? "Passwords do not match" : undefined}
                                placeholder="Re-enter if changing"
                                leftIcon={<KeyRound className="h-4 w-4 text-[var(--color-muted-foreground)]" />}
                            />
                        </div>
                    </CardContent>
                </Card>

                <div className="flex flex-col sm:flex-row justify-end gap-3 pt-4 dashboard-sticky-actions">
                    <Link href={ROUTES.EMPLOYEES_DETAIL(id)} className="w-full sm:w-auto">
                        <Button variant="outline" type="button" disabled={saving} className="w-full">
                            Cancel
                        </Button>
                    </Link>
                    <Button type="submit" loading={saving} icon={<Save className="h-4 w-4" />} className="w-full sm:w-auto">
                        Save Changes
                    </Button>
                </div>
            </form>
        </div>
    );
}
