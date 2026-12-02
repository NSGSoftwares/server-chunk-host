"use client";

import { useState, Suspense, useMemo, useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
    ArrowLeft, CheckCircle, Eye, EyeOff, Lock, User as UserIcon,
    ChevronRight, UserPlus2, Server, Cloud, HardDrive, Cpu, Shield, KeyRound, Wand2,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Card, CardHeader, CardTitle, CardContent, CardDescription } from "@/components/ui/Card";
import { PhoneInput, isValidLocalPhone } from "@/components/ui/PhoneInput";
import { ServerPickerField } from "@/components/servers/ServerPickerField";
import { useServerOptions } from "@/lib/queries/useServers";
import { toast } from "sonner";
import { PageGuard } from "@/components/rbac/PageGuard";
import { Privilege, PartnerPrivilege } from "@/lib/privileges";
import { cn } from "@/lib/utils";
import { userService } from "@/lib/api";
import { useAuthStore } from "@/store/authStore";

export const dynamic = "force-dynamic";

function generateWindowsCompliantPassword(): string {
    const uppers = "ABCDEFGHJKLMNPQRSTUVWXYZ";
    const lowers = "abcdefghijkmnpqrstuvwxyz";
    const digits = "23456789";
    const symbols = "!@#$%^&*";
    const all = uppers + lowers + digits + symbols;
    const result: string[] = [
        uppers[Math.floor(Math.random() * uppers.length)],
        uppers[Math.floor(Math.random() * uppers.length)],
        lowers[Math.floor(Math.random() * lowers.length)],
        lowers[Math.floor(Math.random() * lowers.length)],
        digits[Math.floor(Math.random() * digits.length)],
        digits[Math.floor(Math.random() * digits.length)],
        symbols[Math.floor(Math.random() * symbols.length)],
        symbols[Math.floor(Math.random() * symbols.length)],
    ];
    while (result.length < 14) {
        result.push(all[Math.floor(Math.random() * all.length)]);
    }
    for (let i = result.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [result[i], result[j]] = [result[j], result[i]];
    }
    return result.join("");
}

function checkWindowsPasswordPolicy(password: string, username: string): { valid: boolean; error?: string } {
    if (!password || password.length < 8) {
        return { valid: false, error: "Windows password must be at least 8 characters long." };
    }
    if (password.length > 127) {
        return { valid: false, error: "Windows password cannot exceed 127 characters." };
    }
    const hasUpper = /[A-Z]/.test(password);
    const hasLower = /[a-z]/.test(password);
    const hasDigit = /[0-9]/.test(password);
    const hasSymbol = /[^A-Za-z0-9]/.test(password);
    const categories = [hasUpper, hasLower, hasDigit, hasSymbol].filter(Boolean).length;
    if (categories < 3) {
        return {
            valid: false,
            error: "Password must contain at least 3 categories: uppercase (A-Z), lowercase (a-z), numbers (0-9), and symbols (!@#$%).",
        };
    }
    const u = username.trim().toLowerCase();
    const p = password.toLowerCase();
    if (u.length >= 3) {
        for (let i = 0; i <= u.length - 3; i++) {
            const chunk = u.slice(i, i + 3);
            if (p.includes(chunk)) {
                return {
                    valid: false,
                    error: `Password cannot contain parts of the username ("${chunk}"). Windows policy forbids username in password.`,
                };
            }
        }
    }
    return { valid: true };
}

export default function CreateUserPage() {
    return (
        <PageGuard
            roles={["SUPER_ADMIN", "EMPLOYEE", "PARTNER", "RESELLER"]}
            privilegeAnyGroups={[
                [Privilege.CREATE_CLOUD_USER, Privilege.ASSIGN_VM_SERVER],
                [Privilege.CREATE_CLOUD_USER, Privilege.ASSIGN_RENTAL_SERVER],
            ]}
            partnerPrivilegeAnyGroups={[
                [PartnerPrivilege.PARTNER_CREATE_USER, PartnerPrivilege.PARTNER_ASSIGN_VM],
                [PartnerPrivilege.PARTNER_CREATE_USER, PartnerPrivilege.PARTNER_ASSIGN_RENTAL],
            ]}
            allowReseller
        >
            <Suspense fallback={<div className="p-10 text-center">Loading...</div>}>
                <UnifiedUserWizard />
            </Suspense>
        </PageGuard>
    );
}

function UnifiedUserWizard() {
    const router = useRouter();
    const searchParams = useSearchParams();
    const editingId = searchParams.get("id");
    const role = useAuthStore((s) => s.user?.role);
    const can = useAuthStore((s) => s.can);
    const canCreateDirect = role === "SUPER_ADMIN" || (role === "EMPLOYEE" && can(Privilege.CREATE_CLOUD_USER)) || (role === "PARTNER" && can(PartnerPrivilege.PARTNER_CREATE_USER)) || role === "RESELLER";
    const canAssignVm = role === "SUPER_ADMIN" || role === "RESELLER"
        || (role === "EMPLOYEE" && can(Privilege.ASSIGN_VM_SERVER) && can(Privilege.CREATE_CLOUD_USER))
        || (role === "PARTNER" && can(PartnerPrivilege.PARTNER_ASSIGN_VM) && can(PartnerPrivilege.PARTNER_CREATE_USER));
    const canAssignRental = role === "SUPER_ADMIN" || role === "RESELLER"
        || (role === "EMPLOYEE" && can(Privilege.ASSIGN_RENTAL_SERVER) && can(Privilege.CREATE_CLOUD_USER))
        || (role === "PARTNER" && can(PartnerPrivilege.PARTNER_ASSIGN_RENTAL) && can(PartnerPrivilege.PARTNER_CREATE_USER));

    const [userId, setUserId] = useState<string | null>(editingId);
    const [step, setStep] = useState<1 | 2>(editingId ? 2 : 1);

    const [form, setForm] = useState({
        first_name: "", last_name: "", email: "",
        countryCode: "+91", localNumber: "",
        username: "", password: "", confirm_password: "",
        type: "VM" as "VM" | "RENTAL",
        target_server_id: "",
        start_date: "", end_date: "",
        subscription_amount: "",
        vm_name: "", vm_description: "",
        vm_cpu_cores: "2", vm_ram_limit_gb: "4", vm_storage_quota_gb: "50",
        windows_username: "", windows_password: "",
        user_must_change_password: false,
        user_cannot_change_password: false,
        password_never_expires: true,
        is_disabled: false,
        block_main_drive: false,
        block_control_panel: false,
        rdp_access: true,
        server_name: "", rental_name: "",
        max_connections: "1",
    });

    const set = <K extends keyof typeof form>(k: K, v: typeof form[K]) =>
        setForm((p) => ({ ...p, [k]: v }));

    useEffect(() => {
        if (form.type === "VM" && !canAssignVm && canAssignRental) set("type", "RENTAL");
        else if (form.type === "RENTAL" && !canAssignRental && canAssignVm) set("type", "VM");
    }, [form.type, canAssignVm, canAssignRental]);

    return (
        <div className="max-w-5xl space-y-5 px-2 sm:px-0 pb-10">
            <div className="flex items-center gap-3">
                <Button variant="ghost" size="sm" onClick={() => router.back()} className="hidden sm:flex">
                    <ArrowLeft className="h-4 w-4" />
                </Button>
                <div>
                    <h2 className="text-xl font-bold text-[var(--color-foreground)] flex items-center gap-2">
                        <UserPlus2 className="h-5 w-5 text-blue-500" />
                        {step === 1 ? "Create Server User" : "Configure Subscription"}
                    </h2>
                    <p className="text-sm text-[var(--color-muted-foreground)]">
                        {step === 1
                            ? "Step 1 of 2 — Enter personal details and login credentials."
                            : `Step 2 of 2 — Select user role type and configuration.`}
                    </p>
                </div>
            </div>

            <div className="flex items-center gap-3 text-sm">
                <StepDot n={1} label="User Details" active={step === 1} done={!!userId} />
                <ChevronRight className="h-4 w-4 text-[var(--color-muted-foreground)]" />
                <StepDot n={2} label="Subscription Setup" active={step === 2} done={false} />
            </div>

            {step === 1 && canCreateDirect && (
                <Phase1 form={form} set={set} onSaved={(id) => {
                    setUserId(id);
                    setStep(2);
                    router.replace(`/users/create?id=${id}`);
                }} />
            )}

            {step === 1 && !canCreateDirect && (
                <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-card)] p-5 text-sm text-[var(--color-muted-foreground)]">
                    Direct user creation is not assigned to your account. Open an approved pending customer and configure its VM or Rental subscription there.
                </div>
            )}

            {step === 2 && userId && (
                <Phase2 userId={userId} form={form} set={set} canAssignVm={canAssignVm} canAssignRental={canAssignRental}
                    onBack={() => setStep(1)} onSuccess={() => router.push("/users")}
                />
            )}
        </div>
    );
}

function StepDot({ n, label, active, done }: { n: number; label: string; active: boolean; done: boolean }) {
    return (
        <div className="flex items-center gap-2">
            <span className={cn("h-6 w-6 rounded-full flex items-center justify-center text-xs font-bold",
                done ? "bg-emerald-500 text-[var(--color-on-success)]" : active ? "bg-blue-500 text-[var(--color-on-blue)]" : "bg-[var(--color-muted)] text-[var(--color-muted-foreground)]")}>
                {done ? <CheckCircle className="h-3.5 w-3.5" /> : n}
            </span>
            <span className={cn("font-medium", active ? "text-[var(--color-foreground)]" : "text-[var(--color-muted-foreground)]")}>{label}</span>
        </div>
    );
}

/* ═════════════════════════════════════════════════════════ */
/*  PHASE 1                                                   */
/* ═════════════════════════════════════════════════════════ */
function Phase1({ form, set, onSaved }: { form: any; set: (k: any, v: any) => void; onSaved: (id: string) => void; }) {
    const [showPw, setShowPw] = useState(false);
    const [saving, setSaving] = useState(false);

    const submit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!form.first_name.trim() || !form.last_name.trim()) return toast.error("First and Last name are required");
        if (!form.email.trim()) return toast.error("Email is required");
        if (!isValidLocalPhone(form.countryCode, form.localNumber)) return toast.error("Enter a valid phone number");
        if (!form.username.trim()) return toast.error("Login username is required");
        if (form.password.length < 8) return toast.error("Password must be at least 8 characters");
        if (form.password !== form.confirm_password) return toast.error("Passwords do not match");

        setSaving(true);
        try {
            const response = await userService.create({
                first_name: form.first_name,
                last_name: form.last_name,
                email: form.email,
                phone_country_code: form.countryCode,
                phone_number: form.localNumber,
                username: form.username,
                password: form.password,
                confirm_password: form.confirm_password,
            });
            toast.success("User saved as Pending. Continue to subscription.");
            onSaved(response.id);
        } catch (err: any) {
            toast.error(err?.response?.data?.detail || "Failed to create user record");
        } finally {
            setSaving(false);
        }
    };

    return (
        <form onSubmit={submit} className="space-y-5 dashboard-sticky-form">
            <Card>
                <CardHeader>
                    <CardTitle className="text-base">User Details</CardTitle>
                    <CardDescription>Basic identity and contact information. WhatsApp OTP verification is not required for manual user creation.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <Input label="First Name" required value={form.first_name} onChange={(e) => set("first_name", e.target.value)} />
                        <Input label="Last Name" required value={form.last_name} onChange={(e) => set("last_name", e.target.value)} />
                        <Input label="Email Address" type="email" required value={form.email} onChange={(e) => set("email", e.target.value)} />
                        <PhoneInput
                            label="Mobile Number" required
                            countryCode={form.countryCode} number={form.localNumber}
                            onCountryCodeChange={(v) => set("countryCode", v)}
                            onNumberChange={(v) => set("localNumber", v)}
                            hint="Enter a valid contact number."
                        />
                    </div>
                </CardContent>
            </Card>

            <Card>
                <CardHeader>
                    <CardTitle className="text-base">Login Credentials</CardTitle>
                    <CardDescription>CloudPanel portal login only — VM users set a separate Windows password in Step 2</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <Input label="Login Username" required value={form.username} onChange={(e) => set("username", e.target.value)}
                            leftIcon={<UserIcon className="h-4 w-4 text-[var(--color-muted-foreground)]" />}
                            hint="CloudPanel portal login only"
                        />
                        <div className="hidden sm:block" />
                        <div className="relative">
                            <Input label="Password" type={showPw ? "text" : "password"} required
                                value={form.password} onChange={(e) => set("password", e.target.value)}
                                leftIcon={<Lock className="h-4 w-4 text-[var(--color-muted-foreground)]" />}
                                hint="Min 8 characters. CloudPanel portal login only."
                            />
                            <button type="button" onClick={() => setShowPw(!showPw)}
                                className="absolute right-2 top-8 rounded p-1.5 text-[var(--color-muted-foreground)] hover:bg-[var(--color-muted)]">
                                {showPw ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                            </button>
                        </div>
                        <Input label="Confirm Password" type={showPw ? "text" : "password"} required
                            value={form.confirm_password} onChange={(e) => set("confirm_password", e.target.value)}
                            error={form.confirm_password && form.password !== form.confirm_password ? "Passwords do not match" : undefined}
                            leftIcon={<Lock className="h-4 w-4 text-[var(--color-muted-foreground)]" />}
                        />
                    </div>
                </CardContent>
            </Card>

            <div className="flex justify-end gap-3 dashboard-sticky-actions">
                <Button variant="outline" type="button" onClick={() => history.back()} disabled={saving}>Cancel</Button>
                <Button type="submit" loading={saving} icon={<CheckCircle className="h-4 w-4" />}>Save & Continue</Button>
            </div>
        </form>
    );
}

/* ═════════════════════════════════════════════════════════ */
/*  PHASE 2                                                   */
/* ═════════════════════════════════════════════════════════ */
function Phase2({ userId, form, set, onBack, onSuccess, canAssignVm, canAssignRental }: { userId: string; form: any; set: (k: any, v: any) => void; onBack: () => void; onSuccess: () => void; canAssignVm: boolean; canAssignRental: boolean; }) {
    const [saving, setSaving] = useState(false);
    const [showWinPw, setShowWinPw] = useState(false);
    const { data: serverOpts = [] } = useServerOptions();
    const [pricingConfig, setPricingConfig] = useState<any>(null);
    const [rentalConfig, setRentalConfig] = useState<any>(null);

    const selectedServer = useMemo(() => {
        return serverOpts.find(
            (option) => option.value === form.target_server_id
        );
    }, [serverOpts, form.target_server_id]);

    const selectedServerRaw = selectedServer?.raw;

    useEffect(() => {
        import("@/lib/api").then(({ settingsService }) => {
            settingsService.getPricing().then(setPricingConfig);
            settingsService.getRental().then(setRentalConfig);
        });
    }, []);

    useEffect(() => {
        if (!form.target_server_id) return;
        const opt = serverOpts.find((o) => o.value === form.target_server_id);
        if (opt?.raw) {
            const srvName = opt.raw.name || "";
            if (!form.server_name) set("server_name", srvName);
        }
    }, [form.target_server_id, form.type, serverOpts]);

    // Default the Windows username to the portal username, but let the
    // admin override it — it's a separate account, not a mirror.
    useEffect(() => {
        if (!form.windows_username && form.username) set("windows_username", form.username);
    }, [form.username]);

    const flagConflict = useMemo(() => {
        if (form.type !== "VM") return null;
        if (form.user_must_change_password && form.user_cannot_change_password)
            return "Cannot enable both 'must change' and 'cannot change' password.";
        if (form.user_must_change_password && form.password_never_expires)
            return "Cannot enable both 'must change password' and 'never expires'.";
        return null;
    }, [form.type, form.user_must_change_password, form.user_cannot_change_password, form.password_never_expires]);

    const computedAmount = useMemo(() => {
        if (!form.start_date || !form.end_date) return "0.00";
        const d1 = new Date(form.start_date);
        const d2 = new Date(form.end_date);
        const diffDays = (d2.getTime() - d1.getTime()) / (1000 * 3600 * 24);
        if (diffDays <= 0) return "0.00";
        const months = diffDays / 30;

        if (form.type === "RENTAL") {
            if (!rentalConfig) return "0.00";
            return ((rentalConfig.rental_base_price || 500) * Number(form.max_connections || 1) * months).toFixed(2);
        } else {
            if (!pricingConfig || !pricingConfig.tiers) return "0.00";
            const tier = pricingConfig.tiers.find((t: any) => t.badge === "BASE");
            if (!tier) return "0.00";
            const cores = Math.max(1, selectedServerRaw?.cpu_cores || 2);
            const ramGb = Math.max(1, Math.round((selectedServerRaw?.ram_total_mb || 4096) / 1024));
            const ssdGb = Math.max(1, selectedServerRaw?.disk_total_gb || 1);
            const cpuEx = cores - 1, ramEx = ramGb - 1, ssdEx = ssdGb - 1;
            const quota = pricingConfig.ram_cpu_ratio * cpuEx;
            const annual = pricingConfig.basic_cpu + pricingConfig.basic_ram + pricingConfig.basic_ssd
                + cpuEx * pricingConfig.cpu_price
                + Math.min(ramEx, quota) * pricingConfig.ram_price1
                + Math.max(0, ramEx - quota) * pricingConfig.ram_price2
                + ssdEx * pricingConfig.ssd_price;
            const monthly = annual * (1 + pricingConfig.add_monthly / 100) / 12;
            const discounted = monthly * (1 - tier.discount_percentage / 100);
            const monthlyWithMaintenance = discounted + pricingConfig.maintenance_charge;
            return (monthlyWithMaintenance * months).toFixed(2);
        }
    }, [form.start_date, form.end_date, form.type, form.max_connections,
        selectedServerRaw, pricingConfig, rentalConfig]);

    const submit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!form.target_server_id) return toast.error("Please select a target server");
        if (!selectedServerRaw) return toast.error("Selected target server was not found");

        if (!form.start_date || !form.end_date) return toast.error("Start & End dates required");
        if (new Date(form.end_date) <= new Date(form.start_date)) return toast.error("End date must be after Start date");

        const payload: any = {
            subscription_type: form.type,
            target_server_id: form.target_server_id,
            start_date: form.start_date,
            end_date: form.end_date,
            subscription_amount: Number(computedAmount),
        };

        if (form.type === "VM") {
            if (!form.vm_name.trim())
                return toast.error("Please fill all required VM fields");
            if (!form.windows_username.trim())
                return toast.error("Windows account username is required");
            if (!form.windows_password.trim())
                return toast.error("Windows account password is required");
            if (flagConflict) return toast.error(flagConflict);

            Object.assign(payload, {
                vm_name: form.vm_name,
                description: form.vm_description,
                assigned_drive: "C:",
                storage_quota_gb: 0, // VM User/Machine gets full server without storage quota
                // CRITICAL: separate Windows/RDP identity — never the portal credentials.
                vm_username: form.windows_username,
                windows_password: form.windows_password,
                user_must_change_password: form.user_must_change_password,
                user_cannot_change_password: form.user_cannot_change_password,
                password_never_expires: form.password_never_expires,
                is_disabled: form.is_disabled,
                block_main_drive: form.block_main_drive,
                block_control_panel: form.block_control_panel,
                rdp_access: form.rdp_access,
            });
        } else {
            if (!form.server_name.trim() || !form.rental_name.trim())
                return toast.error("Please fill all required Rental fields");
            if (flagConflict) return toast.error(flagConflict);

            Object.assign(payload, {
                server_name: form.server_name,
                rental_name: form.rental_name,
                max_connections: Number(form.max_connections),
                assigned_drive: "C:",
                // Rental's Windows account password
                password: form.password,
                // Access privileges and account lifecycle options
                user_must_change_password: form.user_must_change_password,
                user_cannot_change_password: form.user_cannot_change_password,
                password_never_expires: form.password_never_expires,
                is_disabled: form.is_disabled,
                block_main_drive: true,
                block_control_panel: true,
                rdp_access: false,
            });
        }

        setSaving(true);
        try {
            const { userService } = await import("@/lib/api");
            await userService.configure(userId, payload);
            toast.success("User configured. Windows account creation was queued for the selected server.");
            onSuccess();
        } catch (err: any) {
            toast.error(err?.response?.data?.detail || "Failed to configure subscription");
        } finally {
            setSaving(false);
        }
    };

    return (
        <form onSubmit={submit} className="space-y-5 dashboard-sticky-form">
            <Card>
                <CardHeader>
                    <CardTitle className="text-base">Choose User Role Type</CardTitle>
                    <CardDescription>Select the server provision format for this client.</CardDescription>
                </CardHeader>
                <CardContent>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {canAssignVm && <TypeCard type="VM" active={form.type === "VM"} onSelect={() => set("type", "VM")} />}
                        {canAssignRental && <TypeCard type="RENTAL" active={form.type === "RENTAL"} onSelect={() => set("type", "RENTAL")} />}
                    </div>
                </CardContent>
            </Card>

            <Card>
                <CardHeader>
                    <CardTitle className="text-base flex items-center gap-2">
                        <Server className="h-4 w-4 text-[var(--color-primary)]" /> Target Server
                    </CardTitle>
                    <CardDescription>Select the destination server for this subscription.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                    <ServerPickerField
                        value={form.target_server_id}
                        onChange={(v) => set("target_server_id", v)}
                        required
                        forSubscriptionType={form.type}
                        allowedIds={form.type === "RENTAL" ? rentalConfig?.rental_server_ids : undefined}
                        hint={form.type === "RENTAL" ? "Only servers explicitly allowed for Rental provisioning are listed." : "Choose the destination. Its agent connects outbound to the portal; no agent host or public IP is needed."}
                    />

                    {form.target_server_id && (
                        <div className="rounded-lg border border-[var(--color-border)] bg-[var(--color-muted)]/20 p-3">
                            <p className="text-sm text-[var(--color-muted-foreground)]">
                                Windows account creation is sent securely through the selected server&apos;s outbound agent connection. The agent must be online to receive it.
                            </p>
                        </div>
                    )}
                </CardContent>
            </Card>

            {form.type === "VM" && (
                <>
                    <Card>
                        <CardHeader>
                            <CardTitle className="text-base flex items-center gap-2">
                                <Cpu className="h-4 w-4 text-blue-500" /> VM User/Machine Configuration
                            </CardTitle>
                            <CardDescription>Whole machine/server allocation — RDP access, unrestricted drive & control panel, no storage quota.</CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            {/* Row 1 */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                                <Input
                                    label="VM/Customer Name"
                                    required
                                    value={form.vm_name}
                                    onChange={(e) => set("vm_name", e.target.value)}
                                />
                            </div>

                            {/* Row 2 - Windows Account (Username + Password together) */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 border-t border-[var(--color-border)] pt-4">
                                <Input
                                    label="Windows Account Username"
                                    required
                                    value={form.windows_username}
                                    onChange={(e) => set("windows_username", e.target.value)}
                                    leftIcon={<UserIcon className="h-4 w-4 text-[var(--color-muted-foreground)]" />}
                                    hint="This is the actual Windows/RDP login username"
                                />

                                <div className="space-y-1.5">
                                    <div className="flex items-center justify-between">
                                        <label className="text-sm font-medium text-[var(--color-foreground)]">
                                            Windows Account Password <span className="text-red-500">*</span>
                                        </label>
                                        <button
                                            type="button"
                                            onClick={() => {
                                                const generated = generateWindowsCompliantPassword();
                                                set("windows_password", generated);
                                                setShowWinPw(true);
                                                toast.success("Generated strong Windows-compliant password!");
                                            }}
                                            className="text-xs font-semibold text-[var(--color-primary)] hover:underline flex items-center gap-1 cursor-pointer"
                                        >
                                            <Wand2 className="h-3.5 w-3.5" /> Auto-Generate Strong
                                        </button>
                                    </div>
                                    <div className="relative">
                                        <Input
                                            type={showWinPw ? "text" : "password"}
                                            required
                                            value={form.windows_password}
                                            onChange={(e) => set("windows_password", e.target.value)}
                                            leftIcon={<KeyRound className="h-4 w-4 text-[var(--color-muted-foreground)]" />}
                                            placeholder="e.g. K9#mQ2$vL8!p"
                                        />
                                        <button
                                            type="button"
                                            onClick={() => setShowWinPw(!showWinPw)}
                                            className="absolute right-2 top-2 rounded p-1.5 text-[var(--color-muted-foreground)] hover:bg-[var(--color-muted)]"
                                        >
                                            {showWinPw ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                                        </button>
                                    </div>
                                    <p className="text-xs text-[var(--color-muted-foreground)]">
                                        Any password accepted. Click Auto-Generate Strong to create a random secure password.
                                    </p>
                                </div>
                            </div>

                            {/* Row 3 - Dates & Cost */}
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 border-t border-[var(--color-border)] pt-4">
                                <Input
                                    label="Start Date"
                                    type="date"
                                    required
                                    value={form.start_date}
                                    onChange={(e) => set("start_date", e.target.value)}
                                />
                                <Input
                                    label="End Date"
                                    type="date"
                                    required
                                    value={form.end_date}
                                    onChange={(e) => set("end_date", e.target.value)}
                                />
                                <Input
                                    label="Estimated Cost (₹)"
                                    value={computedAmount}
                                    disabled
                                    hint="Auto-calculated from resources & duration"
                                />
                            </div>

                            <Input
                                label="User Description (Optional)"
                                value={form.vm_description}
                                onChange={(e) => set("vm_description", e.target.value)}
                                placeholder="Notes about this VM user…"
                            />
                        </CardContent>
                    </Card>

                    {/* Windows Access & System Privileges (VM User) */}
                    <Card>
                        <CardHeader>
                            <CardTitle className="text-base flex items-center gap-2">
                                <Shield className="h-4 w-4 text-blue-500" /> Windows Access & Privileges
                            </CardTitle>
                            <CardDescription>
                                Manually control RDP remote access, C: drive permissions, and Control Panel privileges. (Can also be modified later)
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--color-muted-foreground)]">
                                System Access Privileges
                            </p>
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                                <CheckboxRow
                                    label="Grant RDP Access"
                                    hint="Allow Remote Desktop sign-in for this user"
                                    checked={form.rdp_access}
                                    onChange={(v) => set("rdp_access", v)}
                                />
                                <CheckboxRow
                                    label="Block C: Drive Access"
                                    hint="Check to restrict C: drive; uncheck for full C: drive access"
                                    checked={form.block_main_drive}
                                    onChange={(v) => set("block_main_drive", v)}
                                />
                                <CheckboxRow
                                    label="Block Control Panel"
                                    hint="Check to restrict settings; uncheck for unrestricted Control Panel"
                                    checked={form.block_control_panel}
                                    onChange={(v) => set("block_control_panel", v)}
                                />
                            </div>

                            <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--color-muted-foreground)] pt-3 border-t border-[var(--color-border)]">
                                Password & Account Lifecycle
                            </p>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                {[
                                    { key: "user_must_change_password", label: "User must change password at next logon", hint: "Forces password change on first login" },
                                    { key: "user_cannot_change_password", label: "User cannot change password", hint: "Only admin can reset the password" },
                                    { key: "password_never_expires", label: "Password never expires", hint: "Recommended for service accounts" },
                                    { key: "is_disabled", label: "Account is disabled", hint: "Create but do not activate the Windows account" },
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
                        </CardContent>
                    </Card>
                </>
            )}

            {form.type === "RENTAL" && (
                <>
                    <Card>
                        <CardHeader>
                            <CardTitle className="text-base flex items-center gap-2">
                                <Cloud className="h-4 w-4 text-emerald-500" /> Rental User Configuration
                            </CardTitle>
                            <CardDescription>Shared cloud rental with connection limits. Rental accounts never receive RDP, C: drive, Control Panel, or additional Windows group access.</CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                                <Input label="Server Name" required value={form.server_name} onChange={(e) => set("server_name", e.target.value)} hint="Auto-filled from Target Server if left blank" />
                                <Input label="Rental/Customer Name" required value={form.rental_name} onChange={(e) => set("rental_name", e.target.value)} />
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 border-t border-[var(--color-border)] pt-4">
                                <Input label="Max Connections" type="number" min="1" required value={form.max_connections} onChange={(e) => set("max_connections", e.target.value)} />
                                <Input label="Start Date" type="date" required value={form.start_date} onChange={(e) => set("start_date", e.target.value)} />
                                <Input label="End Date" type="date" required value={form.end_date} onChange={(e) => set("end_date", e.target.value)} />
                                <Input label="Subscription Amount (₹)" value={computedAmount} disabled hint="Auto-calculated (Base × Connections × Duration)" />
                            </div>
                        </CardContent>
                    </Card>
                    <Card>
                        <CardHeader>
                            <CardTitle className="text-base flex items-center gap-2">
                                <HardDrive className="h-4 w-4 text-purple-500" /> Drive Allocation
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <Input label="Assignment Drive" value="C: (System — Default)" disabled hint="Locked to C: drive" />
                        </CardContent>
                    </Card>
                </>
            )}

            <div className="flex justify-end gap-3 dashboard-sticky-actions">
                <Button variant="outline" type="button" onClick={onBack} disabled={saving}>Back to Details</Button>
                <Button type="submit" loading={saving} icon={<CheckCircle className="h-4 w-4" />} disabled={!!flagConflict}>Finish & Activate User</Button>
            </div>
        </form>
    );
}

function CheckboxRow({ label, hint, checked, onChange }: { label: string; hint: string; checked: boolean; onChange: (v: boolean) => void }) {
    return (
        <label className={cn(
            "flex items-start gap-3 rounded-lg border px-3.5 py-3 cursor-pointer transition-colors",
            checked ? "border-blue-500/40 bg-blue-500/5" : "border-[var(--color-border)] hover:bg-[var(--color-muted)]/40"
        )}>
            <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)}
                className="mt-0.5 h-4 w-4 shrink-0 rounded border-[var(--color-border)] bg-[var(--color-background)] accent-blue-600 focus:ring-2 focus:ring-blue-500/40 cursor-pointer"
            />
            <div className="min-w-0">
                <p className="text-sm font-medium text-[var(--color-foreground)] leading-snug">{label}</p>
                <p className="text-xs text-[var(--color-muted-foreground)] leading-snug mt-0.5">{hint}</p>
            </div>
        </label>
    );
}

function TypeCard({ type, active, onSelect }: { type: "VM" | "RENTAL"; active: boolean; onSelect: () => void }) {
    const meta = {
        VM: { icon: Server, label: "VM User/Machine", color: "text-blue-500", desc: "Dedicated VM User/Machine with full server access, RDP, and no storage quota." },
        RENTAL: { icon: Cloud, label: "Rental User", color: "text-emerald-500", desc: "Shared cloud rental with connection limits & pooled resources." },
    }[type];
    const Icon = meta.icon;
    return (
        <button type="button" onClick={onSelect}
            className={cn("text-left rounded-lg border p-4 transition-all",
                active ? "border-blue-500 bg-blue-500/10 shadow-sm" : "border-[var(--color-border)] hover:border-blue-500/40 hover:bg-[var(--color-muted)]/40")}>
            <div className="flex items-start justify-between">
                <Icon className={cn("h-5 w-5", meta.color)} />
                {active && <CheckCircle className="h-4 w-4 text-blue-500" />}
            </div>
            <p className="font-semibold text-[var(--color-foreground)] mt-2">{meta.label}</p>
            <p className="text-xs text-[var(--color-muted-foreground)] mt-1 leading-snug">{meta.desc}</p>
        </button>
    );
}
