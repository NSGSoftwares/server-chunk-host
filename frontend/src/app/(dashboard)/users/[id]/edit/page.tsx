// src/app/(dashboard)/users/[id]/edit/page.tsx
"use client";

import { use, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
    ArrowLeft, Save, KeyRound, Eye, EyeOff, User as UserIcon, Shield, Cpu, HardDrive, Lock,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Card, CardHeader, CardTitle, CardContent, CardDescription } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Spinner";
import { PhoneInput, buildFullPhone, isValidLocalPhone } from "@/components/ui/PhoneInput";
import { toast } from "sonner";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { userService } from "@/lib/api/userService";
import { commandService } from "@/lib/api/commandService";
import { cn } from "@/lib/utils";

export default function UserEditPage({
    params,
}: {
    params: Promise<{ id: string }>;
}) {
    const { id } = use(params);
    const router = useRouter();
    const qc = useQueryClient();

    const { data: user, isLoading } = useQuery({
        queryKey: ["user", id],
        queryFn: () => userService.get(id),
    });

    const [saving, setSaving] = useState(false);
    const [showPw, setShowPw] = useState(false);
    const [countryCode, setCountryCode] = useState("+91");
    const [localNumber, setLocalNumber] = useState("");

    const [form, setForm] = useState({
        // Personal Info
        first_name: "",
        last_name: "",
        email: "",
        username: "",

        // VM Resources
        cpu_cores: "2",
        ram_limit_gb: "4",
        storage_quota_gb: "50",

        // Account Options (VM Only)
        rdp_access: false,
        user_must_change_password: false,
        user_cannot_change_password: false,
        password_never_expires: true,
        is_disabled: false,
        block_main_drive: false,
        block_control_panel: false,

        // Password Reset (Optional)
        new_password: "",
        confirm_password: "",
    });

    const isVMUser = useMemo(() => user?.subscription_type === "VM", [user]);

    useEffect(() => {
        if (user) {
            setForm((p) => ({
                ...p,
                first_name: (user as any).first_name || (user.full_name || "").split(" ")[0] || "",
                last_name: (user as any).last_name || (user.full_name || "").split(" ").slice(1).join(" ") || "",
                email: user.email || "",
                username: user.username || "",
                cpu_cores: user.cpu_cores ? String(user.cpu_cores) : "2",
                ram_limit_gb: user.ram_limit_gb ? String(user.ram_limit_gb) : "4",
                storage_quota_gb: user.storage_quota_gb ? String(user.storage_quota_gb) : "50",
                rdp_access: user.rdp_access ?? false,
                user_must_change_password: (user as any).user_must_change_password ?? false,
                user_cannot_change_password: (user as any).user_cannot_change_password ?? false,
                password_never_expires: (user as any).password_never_expires ?? true,
                is_disabled: (user as any).is_disabled ?? false,
                block_main_drive: (user as any).block_main_drive ?? false,
                block_control_panel: (user as any).block_control_panel ?? false,
            }));

            const raw = (user as any).phone || "";
            if (raw.startsWith("+")) {
                const dials = ["+971", "+966", "+880", "+977", "+91", "+94", "+92", "+86", "+82", "+81", "+65", "+63", "+62", "+61", "+60", "+55", "+49", "+44", "+39", "+34", "+33", "+27", "+1"];
                const match = dials.find((d) => raw.startsWith(d));
                if (match) {
                    setCountryCode(match);
                    setLocalNumber(raw.slice(match.length).replace(/\D/g, ""));
                } else {
                    setLocalNumber(raw.replace(/\D/g, ""));
                }
            } else {
                setLocalNumber(raw.replace(/\D/g, ""));
            }
        }
    }, [user]);

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const set = (k: keyof typeof form, v: any) => setForm((p) => ({ ...p, [k]: v }));

    const flagConflict = useMemo(() => {
        if (!isVMUser) return null;
        if (form.user_must_change_password && form.user_cannot_change_password)
            return "Cannot enable both 'must change' and 'cannot change' password.";
        if (form.user_must_change_password && form.password_never_expires)
            return "Cannot enable both 'must change password' and 'never expires'.";
        return null;
    }, [isVMUser, form.user_must_change_password, form.user_cannot_change_password, form.password_never_expires]);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();

        if (!form.first_name.trim() || !form.last_name.trim())
            return toast.error("First and Last name are required");
        if (localNumber && !isValidLocalPhone(countryCode, localNumber))
            return toast.error("Enter a valid phone number");

        if (form.new_password) {
            if (form.new_password.length < 8) return toast.error("Password must be at least 8 characters");
            if (form.new_password !== form.confirm_password) return toast.error("Passwords do not match");
        }

        if (flagConflict) return toast.error(flagConflict);

        setSaving(true);
        try {
            // 1. Update User Info in Database
            const payload: Record<string, unknown> = {
                first_name: form.first_name,
                last_name: form.last_name,
                email: form.email,
                phone: localNumber ? buildFullPhone(countryCode, localNumber) : "",
                username: form.username,
                // VM Resources
                cpu_cores: null,
                ram_limit_gb: null,
                storage_quota_gb: Number(form.storage_quota_gb || 0),
                rdp_access: form.rdp_access,
                user_must_change_password: form.user_must_change_password,
                user_cannot_change_password: form.user_cannot_change_password,
                password_never_expires: form.password_never_expires,
                is_disabled: form.is_disabled,
                block_main_drive: form.block_main_drive,
                block_control_panel: form.block_control_panel,
            };
            await userService.update(id, payload);

            // If Password Changed → Sync to Windows via Agent (waits for Agent confirmation)
            if (isVMUser && form.new_password) {
                await userService.resetPassword(id, {
                    new_password: form.new_password,
                    user_must_change_password: form.user_must_change_password,
                });
            }

            toast.success("User updated and synced to Windows Server successfully");
            qc.invalidateQueries({ queryKey: ["user", id] });
            router.push(`/users/${id}`);
        } catch (err: any) {
            toast.error(err?.response?.data?.detail || "Failed to update user");
        } finally {
            setSaving(false);
        }
    };

    if (isLoading) {
        return (
            <div className="max-w-3xl space-y-4 p-4">
                <Skeleton className="h-10 w-1/2" />
                <Skeleton className="h-64 w-full" />
            </div>
        );
    }

    if (!user) return null;

    return (
        <div className="max-w-3xl space-y-5 px-2 sm:px-0 pb-10">
            <div className="flex items-center gap-3">
                <Link href={`/users/${id}`}>
                    <Button variant="ghost" size="sm" className="hidden sm:flex">
                        <ArrowLeft className="h-4 w-4" />
                    </Button>
                </Link>
                <div>
                    <h2 className="text-xl font-bold text-[var(--color-foreground)] break-all">
                        Edit {user.username}
                    </h2>
                    <p className="text-sm text-[var(--color-muted-foreground)]">
                        {isVMUser ? "Update profile, resources, and Windows access" : "Update the rental user profile"}
                    </p>
                </div>
            </div>

            <form onSubmit={handleSubmit} className="space-y-5 dashboard-sticky-form">
                {!isVMUser && (
                    <Card className="border-amber-500/30 bg-amber-500/5">
                        <CardContent className="flex items-start gap-3 p-4 text-sm text-[var(--color-muted-foreground)]">
                            <Shield className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
                            <p>Rental access policy is locked: no RDP, C: drive, Control Panel, or additional Windows group privileges.</p>
                        </CardContent>
                    </Card>
                )}
                {/* ─── Personal Details ─── */}
                <Card>
                    <CardHeader>
                        <CardTitle className="text-base">User Details</CardTitle>
                        <CardDescription>Basic identity & contact info (WhatsApp linked)</CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-4">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <Input label="First Name" required value={form.first_name} onChange={(e) => set("first_name", e.target.value)} />
                            <Input label="Last Name" required value={form.last_name} onChange={(e) => set("last_name", e.target.value)} />
                            <Input label="Email Address" type="email" required value={form.email} onChange={(e) => set("email", e.target.value)} />
                            <PhoneInput
                                label="Mobile No. (WhatsApp Linked)"
                                countryCode={countryCode}
                                number={localNumber}
                                onCountryCodeChange={setCountryCode}
                                onNumberChange={setLocalNumber}
                                hint="Default India (+91)."
                            />
                        </div>
                    </CardContent>
                </Card>

                {/* ─── Login Credentials ─── */}
                <Card>
                    <CardHeader>
                        <CardTitle className="text-base">Login Credentials</CardTitle>
                        <CardDescription>{isVMUser ? "Reset the Windows account password (leave blank to keep current)" : "Update the CloudPanel portal login password (leave blank to keep current)"}</CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-4">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <Input
                                label="Login Username"
                                required
                                value={form.username}
                                onChange={(e) => set("username", e.target.value)}
                                leftIcon={<UserIcon className="h-4 w-4 text-[var(--color-muted-foreground)]" />}
                                hint="CloudPanel portal login only — the Windows/RDP account has its own separate username"
                            />
                            <div className="hidden sm:block" />
                            <div className="relative">
                                <Input
                                    label="New Password"
                                    type={showPw ? "text" : "password"}
                                    value={form.new_password}
                                    onChange={(e) => set("new_password", e.target.value)}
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
                                label="Confirm Password"
                                type={showPw ? "text" : "password"}
                                value={form.confirm_password}
                                onChange={(e) => set("confirm_password", e.target.value)}
                                placeholder="Re-enter if changing"
                                error={form.confirm_password && form.new_password !== form.confirm_password ? "Passwords do not match" : undefined}
                                leftIcon={<KeyRound className="h-4 w-4 text-[var(--color-muted-foreground)]" />}
                            />
                        </div>
                    </CardContent>
                </Card>

                {/* ─── VM Options (only for VM users) ─── */}
                {isVMUser && (
                    <>
                        <Card>
                            <CardHeader>
                                <CardTitle className="text-base flex items-center gap-2">
                                    <HardDrive className="h-4 w-4 text-purple-500" /> Whole Server & Storage Allocation
                                </CardTitle>
                                <CardDescription>Whole machine VM user has direct access without CPU/RAM core limits.</CardDescription>
                            </CardHeader>
                            <CardContent className="space-y-4">
                                <div className="max-w-xs">
                                    <Input
                                        label="Storage Quota (GB)"
                                        type="number"
                                        min="0"
                                        max="10000"
                                        value={form.storage_quota_gb}
                                        onChange={(e) => set("storage_quota_gb", e.target.value)}
                                        hint="0 = full server disk without quota"
                                    />
                                </div>
                            </CardContent>
                        </Card>

                        <Card>
                            <CardHeader>
                                <CardTitle className="text-base flex items-center gap-2">
                                    <Shield className="h-4 w-4 text-amber-500" /> Account Options & Privileges
                                </CardTitle>
                                <CardDescription>Windows account behavior + system access restrictions.</CardDescription>
                            </CardHeader>
                            <CardContent className="space-y-4">
                                <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--color-muted-foreground)]">
                                    Password & Account
                                </p>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                    {[
                                        { key: "user_must_change_password", label: "User must change password at next logon", hint: "Forces password change on first login" },
                                        { key: "user_cannot_change_password", label: "User cannot change password", hint: "Only admin can reset the password" },
                                        { key: "password_never_expires", label: "Password never expires", hint: "Recommended for service accounts" },
                                        { key: "is_disabled", label: "Account is disabled", hint: "Deactivate this Windows account" },
                                    ].map(({ key, label, hint }) => (
                                        <CheckboxRow
                                            key={key}
                                            label={label}
                                            hint={hint}
                                            checked={!!form[key as keyof typeof form]}
                                            onChange={(v) => set(key as any, v)}
                                        />
                                    ))}
                                </div>

                                {flagConflict && (
                                    <div className="rounded-lg border p-2.5 text-xs flex items-start gap-2 mt-2 bg-red-500/10 border-red-500/30">
                                        <KeyRound className="h-4 w-4 shrink-0 text-red-500 mt-0.5" />
                                        <p className="text-red-600 dark:text-red-400 font-medium">{flagConflict}</p>
                                    </div>
                                )}

                                <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--color-muted-foreground)] pt-2">
                                    System Access
                                </p>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                    {[
                                        { key: "block_main_drive", label: "Block main drive (C:) access", hint: "Prevent user from browsing system drive" },
                                        { key: "block_control_panel", label: "Block Control Panel access", hint: "Restrict system settings changes" },
                                        { key: "rdp_access", label: "Grant RDP access", hint: "When revoked, blocks both Remote Desktop and local Windows sign-in." },
                                    ].map(({ key, label, hint }) => (
                                        <CheckboxRow
                                            key={key}
                                            label={label}
                                            hint={hint}
                                            checked={!!form[key as keyof typeof form]}
                                            onChange={(v) => set(key as any, v)}
                                        />
                                    ))}
                                </div>
                            </CardContent>
                        </Card>
                    </>
                )}

                <div className="flex flex-col sm:flex-row justify-end gap-3 pt-4 dashboard-sticky-actions">
                    <Link href={`/users/${id}`} className="w-full sm:w-auto">
                        <Button variant="outline" type="button" disabled={saving} className="w-full">Cancel</Button>
                    </Link>
                    <Button type="submit" loading={saving} icon={<Save className="h-4 w-4" />} className="w-full sm:w-auto" disabled={!!flagConflict}>
                        Save & Sync to Server
                    </Button>
                </div>
            </form>
        </div>
    );
}

/* ─────────── Checkbox Row ─────────── */
function CheckboxRow({
    label,
    hint,
    checked,
    onChange,
}: {
    label: string;
    hint: string;
    checked: boolean;
    onChange: (v: boolean) => void;
}) {
    return (
        <label
            className={cn(
                "flex items-start gap-3 rounded-lg border px-3.5 py-3 cursor-pointer transition-colors",
                checked ? "border-blue-500/40 bg-blue-500/5" : "border-[var(--color-border)] hover:bg-[var(--color-muted)]/40"
            )}
        >
            <input
                type="checkbox"
                checked={checked}
                onChange={(e) => onChange(e.target.checked)}
                className="mt-0.5 h-4 w-4 shrink-0 rounded border-[var(--color-border)] bg-[var(--color-background)] accent-blue-600 focus:ring-2 focus:ring-blue-500/40 cursor-pointer"
            />
            <div className="min-w-0">
                <p className="text-sm font-medium text-[var(--color-foreground)] leading-snug">{label}</p>
                <p className="text-xs text-[var(--color-muted-foreground)] leading-snug mt-0.5">{hint}</p>
            </div>
        </label>
    );
}
