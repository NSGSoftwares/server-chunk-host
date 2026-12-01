"use client";

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import {
    ArrowLeft, CheckCircle, KeyRound, Eye, EyeOff,
    Shield, Briefcase, Handshake, UserPlus2, Mail, User as UserIcon, Lock,
    ChevronRight, Award,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { Card, CardHeader, CardTitle, CardContent, CardDescription } from "@/components/ui/Card";
import { PhoneInput, buildFullPhone, isValidLocalPhone } from "@/components/ui/PhoneInput";
import { Badge } from "@/components/ui/Badge";
import { toast } from "sonner";
import { useQuery } from "@tanstack/react-query";
import { partnerService } from "@/lib/api";
import { masterAccountService } from "@/lib/api/masterAccountService";
import { privilegeGroupService } from "@/lib/api/privilegeGroupService";
import { privilegeCatalogService } from "@/lib/api/rbacService";
import { PrivilegeEditor } from "@/components/rbac/PrivilegeEditor";
import { ROUTES } from "@/lib/routes";
import { PageGuard } from "@/components/rbac/PageGuard";
import { Privilege, PartnerPrivilege, ResellerPrivilege } from "@/lib/privileges";
import { useAuthStore } from "@/store/authStore";
import { cn } from "@/lib/utils";
import type { AccountRole, Badge as BadgeType, MasterAccount } from "@/types/account.types";

export const dynamic = "force-dynamic";

export default function CreateAccountPage() {
    return (
        <PageGuard
            roles={["SUPER_ADMIN", "EMPLOYEE", "PARTNER", "RESELLER"]}
            privilege={[Privilege.CREATE_PARTNER, Privilege.CREATE_RESELLER, Privilege.CREATE_EMPLOYEE]}
            partnerPrivilege={[PartnerPrivilege.PARTNER_CREATE_RESELLER, PartnerPrivilege.PARTNER_CREATE_EMPLOYEE]}
            resellerPrivilege={[ResellerPrivilege.RESELLER_CREATE_EMPLOYEE]}
        >
            <Wizard />
        </PageGuard>
    );
}

/* ────────────────────────────────────────────────────────── */
function Wizard() {
    const router = useRouter();
    const searchParams = useSearchParams();
    const editingId = searchParams.get("id");

    const [step, setStep] = useState<1 | 2>(editingId ? 2 : 1);
    const [account, setAccount] = useState<MasterAccount | null>(null);

    // Load account if landing on ?id=<pending>
    useEffect(() => {
        if (!editingId) return;
        masterAccountService.get(editingId).then(setAccount).catch(() => {
            toast.error("Account not found");
            router.push(ROUTES.ACCOUNTS.CREATE);
        });
    }, [editingId, router]);

    return (
        <div className="max-w-5xl space-y-5 px-2 pb-28 sm:px-0">
            {/* Header */}
            <div className="flex items-center gap-3">
                <Button variant="ghost" size="sm" onClick={() => router.back()} className="hidden sm:flex">
                    <ArrowLeft className="h-4 w-4" />
                </Button>
                <div>
                    <h2 className="text-xl font-bold text-[var(--color-foreground)] flex items-center gap-2">
                        <UserPlus2 className="h-5 w-5 text-blue-500" />
                        {step === 1 ? "Create Master Account" : "Assign Role"}
                    </h2>
                    <p className="text-sm text-[var(--color-muted-foreground)]">
                        {step === 1
                            ? "Step 1 of 2 — Enter account details, location, and login credentials."
                            : `Step 2 of 2 — Choose role for ${account?.username ?? "…"}`}
                    </p>
                </div>
            </div>

            {/* Stepper */}
            <Stepper step={step} accountReady={!!account} />

            {step === 1 && (
                <Phase1
                    onCreated={(created) => {
                        setAccount(created);
                        toast.success("Account saved. Now assign a role.");
                        setStep(2);
                        router.replace(`${ROUTES.ACCOUNTS.CREATE}?id=${created.id}`);
                    }}
                />
            )}

            {step === 2 && account && (
                <Phase2
                    account={account}
                    onFinished={(assignedRole) => {
                        toast.success("Role assigned successfully");
                        if (assignedRole === "EMPLOYEE") router.push(ROUTES.EMPLOYEES);
                        else if (assignedRole === "PARTNER") router.push(ROUTES.SELLERS.PARTNERS);
                        else router.push(ROUTES.SELLERS.RESELLERS);
                    }}
                    onCancel={() => {
                        router.push(ROUTES.ACCOUNTS.PENDING);
                    }}
                />
            )}
        </div>
    );
}

/* ────────────────────────────────────────────────────────── */
function Stepper({ step, accountReady }: { step: 1 | 2; accountReady: boolean }) {
    return (
        <div className="flex items-center gap-3 text-sm">
            <StepDot n={1} label="Account Details" active={step === 1} done={accountReady} />
            <ChevronRight className="h-4 w-4 text-[var(--color-muted-foreground)]" />
            <StepDot n={2} label="Role Assignment" active={step === 2} done={false} />
        </div>
    );
}

function StepDot({ n, label, active, done }: { n: number; label: string; active: boolean; done: boolean }) {
    return (
        <div className="flex items-center gap-2">
            <span
                className={cn(
                    "h-6 w-6 rounded-full flex items-center justify-center text-xs font-bold",
                    done
                        ? "bg-emerald-500 text-[var(--color-on-success)]"
                        : active
                            ? "bg-blue-500 text-[var(--color-on-blue)]"
                            : "bg-[var(--color-muted)] text-[var(--color-muted-foreground)]"
                )}
            >
                {done ? <CheckCircle className="h-3.5 w-3.5" /> : n}
            </span>
            <span className={cn("font-medium", active ? "text-[var(--color-foreground)]" : "text-[var(--color-muted-foreground)]")}>
                {label}
            </span>
        </div>
    );
}

/* ═════════════════════════════════════════════════════════ */
/*  PHASE 1 — Base account                                    */
/* ═════════════════════════════════════════════════════════ */
function Phase1({ onCreated }: { onCreated: (a: MasterAccount) => void }) {
    const [saving, setSaving] = useState(false);
    const [showPw, setShowPw] = useState(false);
    const [countryCode, setCountryCode] = useState("+91");
    const [localNumber, setLocalNumber] = useState("");
    const fullPhone = buildFullPhone(countryCode, localNumber);

    const [form, setForm] = useState({
        first_name: "", last_name: "",
        email: "", company_name: "",
        country: "India", state: "", district: "", locality: "", gst_no: "",
        username: "", password: "", confirm_password: "",
    });

    const set = (k: keyof typeof form, v: string) =>
        setForm((p) => ({ ...p, [k]: v }));

    const submit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!isValidLocalPhone(countryCode, localNumber))
            return toast.error("Enter a valid 10-digit phone number");
        if (form.password.length < 8)
            return toast.error("Password must be at least 8 characters");
        if (form.password !== form.confirm_password)
            return toast.error("Passwords do not match");

        setSaving(true);
        try {
            const created = await masterAccountService.create({
                ...form,
                phone: fullPhone,
            });
            onCreated(created);
        } catch (err: any) {
            const msg =
                err?.response?.data?.detail ||
                Object.values(err?.response?.data || {})[0] ||
                "Failed to create account";
            toast.error(String(msg));
        } finally {
            setSaving(false);
        }
    };

    return (
        <form onSubmit={submit} className="space-y-5 dashboard-sticky-form">
            {/* Account Details */}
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
                            required
                            countryCode={countryCode}
                            number={localNumber}
                            onCountryCodeChange={setCountryCode}
                            onNumberChange={setLocalNumber}
                            hint="Enter a valid 10-digit mobile number."
                        />
                        <div className="sm:col-span-2">
                            <Input
                                label="Organization / Company (Optional)"
                                value={form.company_name}
                                onChange={(e) => set("company_name", e.target.value)}
                            />
                        </div>
                    </div>
                </CardContent>
            </Card>

            {/* Location & Tax */}
            <Card>
                <CardHeader>
                    <CardTitle className="text-base">Location & Tax Details</CardTitle>
                    <CardDescription>Business address information</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <Input label="Country" required value={form.country} onChange={(e) => set("country", e.target.value)} />
                        <Input label="State" required value={form.state} onChange={(e) => set("state", e.target.value)} />
                        <Input label="District" required value={form.district} onChange={(e) => set("district", e.target.value)} />
                        <Input label="Locality / City" required value={form.locality} onChange={(e) => set("locality", e.target.value)} />
                    </div>
                    <div className="max-w-sm">
                        <Input label="GST No. (Optional)" value={form.gst_no} onChange={(e) => set("gst_no", e.target.value)} placeholder="e.g. 22AAAAA0000A1Z5" />
                    </div>
                </CardContent>
            </Card>

            {/* Login Credentials */}
            <Card>
                <CardHeader>
                    <CardTitle className="text-base">Login Credentials</CardTitle>
                    <CardDescription>Credentials to sign in to the CloudPanel</CardDescription>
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
                                label="Password"
                                type={showPw ? "text" : "password"}
                                required
                                value={form.password}
                                onChange={(e) => set("password", e.target.value)}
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
                            required
                            value={form.confirm_password}
                            onChange={(e) => set("confirm_password", e.target.value)}
                            error={form.confirm_password && form.password !== form.confirm_password ? "Passwords do not match" : undefined}
                            leftIcon={<Lock className="h-4 w-4 text-[var(--color-muted-foreground)]" />}
                        />
                    </div>
                </CardContent>
            </Card>

            {/* Actions */}
            <div className="flex justify-end gap-3 dashboard-sticky-actions">
                <Button variant="outline" type="button" onClick={() => history.back()}>Cancel</Button>
                <Button type="submit" loading={saving} icon={<CheckCircle className="h-4 w-4" />}>
                    Save & Continue to Role
                </Button>
            </div>
        </form>
    );
}

/* ═════════════════════════════════════════════════════════ */
/*  PHASE 2 — Role assignment                                 */
/* ═════════════════════════════════════════════════════════ */
function Phase2({
    account, onFinished, onCancel,
}: {
    account: MasterAccount;
    onFinished: (assignedRole: AccountRole) => void;
    onCancel: () => void;
}) {
    const user = useAuthStore((s) => s.user);
    const can = useAuthStore((s) => s.can);
    const userRole = user?.role;
    const empType = user?.employer_type ?? "SYSTEM";
    const isPartner = userRole === "PARTNER" || (userRole === "EMPLOYEE" && empType === "PARTNER");
    const isReseller = userRole === "RESELLER" || (userRole === "EMPLOYEE" && empType === "RESELLER");

    // Roles the current user can grant based on hierarchy and privileges
    const availableRoles: AccountRole[] = (() => {
        if (userRole === "SUPER_ADMIN") return ["EMPLOYEE", "PARTNER", "RESELLER"];
        if (userRole === "EMPLOYEE" && empType === "SYSTEM") {
            const list: AccountRole[] = [];
            if (can(Privilege.CREATE_EMPLOYEE)) list.push("EMPLOYEE");
            if (can(Privilege.CREATE_PARTNER)) list.push("PARTNER");
            if (can(Privilege.CREATE_RESELLER)) list.push("RESELLER");
            return list;
        }
        if (isPartner) {
            const list: AccountRole[] = [];
            if (can(PartnerPrivilege.PARTNER_CREATE_EMPLOYEE)) list.push("EMPLOYEE");
            if (can(PartnerPrivilege.PARTNER_CREATE_RESELLER)) list.push("RESELLER");
            return list;
        }
        if (isReseller) {
            if (can(ResellerPrivilege.RESELLER_CREATE_EMPLOYEE)) return ["EMPLOYEE"];
            return [];
        }
        return [];
    })();

    const [role, setRole] = useState<AccountRole | null>(
        availableRoles.length === 1 ? availableRoles[0] : null
    );
    const [saving, setSaving] = useState(false);

    return (
        <div className="space-y-5">
            <Card>
                <CardHeader>
                    <CardTitle className="text-base">Choose Role</CardTitle>
                    <CardDescription>Different roles have different follow-up configuration.</CardDescription>
                </CardHeader>
                <CardContent>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        {availableRoles.map((r) => <RoleCard key={r} role={r} active={role === r} onSelect={() => setRole(r)} />)}
                    </div>
                </CardContent>
            </Card>

            {role === "EMPLOYEE" && (
                <RolePrivileges
                    account={account} target="EMPLOYEE"
                    isPartner={isPartner} isReseller={isReseller}
                    saving={saving} setSaving={setSaving}
                    onFinished={() => onFinished("EMPLOYEE")} onCancel={onCancel}
                />
            )}
            {role === "PARTNER" && (
                <RolePrivileges
                    account={account} target="PARTNER"
                    isPartner={false} isReseller={false}
                    saving={saving} setSaving={setSaving}
                    onFinished={() => onFinished("PARTNER")} onCancel={onCancel}
                />
            )}
            {role === "RESELLER" && (
                <RoleReseller
                    account={account} isPartner={isPartner}
                    saving={saving} setSaving={setSaving}
                    onFinished={() => onFinished("RESELLER")} onCancel={onCancel}
                />
            )}
        </div>
    );
}

/* Role picker card */
function RoleCard({ role, active, onSelect }: { role: AccountRole; active: boolean; onSelect: () => void }) {
    const meta = {
        EMPLOYEE: { icon: Shield, label: "Employee", color: "text-purple-500", desc: "Staff account — scoped granular privileges." },
        PARTNER: { icon: Briefcase, label: "Partner", color: "text-blue-500", desc: "Business partner — badge, privileges & employee delegation." },
        RESELLER: { icon: Handshake, label: "Reseller", color: "text-emerald-500", desc: "Under a Partner — sells cloud users & manages employees." },
    }[role];
    const Icon = meta.icon;
    return (
        <button
            type="button"
            onClick={onSelect}
            className={cn(
                "text-left rounded-lg border p-4 transition-all",
                active ? "border-blue-500 bg-blue-500/10 shadow-sm"
                    : "border-[var(--color-border)] hover:border-blue-500/40 hover:bg-[var(--color-muted)]/40"
            )}
        >
            <div className="flex items-start justify-between">
                <Icon className={cn("h-5 w-5", meta.color)} />
                {active && <CheckCircle className="h-4 w-4 text-blue-500" />}
            </div>
            <p className="font-semibold text-[var(--color-foreground)] mt-2">{meta.label}</p>
            <p className="text-xs text-[var(--color-muted-foreground)] mt-1 leading-snug">{meta.desc}</p>
        </button>
    );
}

/* ────── EMPLOYEE / PARTNER — privileges + optional badge + delegatable privileges ────── */
function RolePrivileges({
    account, target, isPartner, isReseller, saving, setSaving, onFinished, onCancel,
}: {
    account: MasterAccount;
    target: "EMPLOYEE" | "PARTNER";
    isPartner: boolean;
    isReseller: boolean;
    saving: boolean;
    setSaving: (b: boolean) => void;
    onFinished: () => void;
    onCancel: () => void;
}) {
    const currentUser = useAuthStore((s) => s.user);
    const { data: catalog, isLoading: catLoading } = useQuery({
        queryKey: ["privilege-catalog"],
        queryFn: () => privilegeCatalogService.fetch(),
    });
    const groupType =
        target === "PARTNER"
            ? "PARTNER"
            : isPartner
                ? "PARTNER"
                : isReseller
                    ? "RESELLER"
                    : "SYSTEM_EMPLOYEE";

    const { data: groups = [] } = useQuery({
        queryKey: ["privilege-groups", groupType],
        queryFn: () => privilegeGroupService.list(groupType),
    });

    const [mode, setMode] = useState<"group" | "individual">("individual");
    const [groupId, setGroupId] = useState("");
    const [selected, setSelected] = useState<Set<string>>(new Set());
    const [delegatableSelected, setDelegatableSelected] = useState<Set<string>>(new Set());
    const [badge, setBadge] = useState<BadgeType>("BASE");

    const rawCatalogGroups =
        target === "PARTNER"
            ? catalog?.partner_groups ?? []
            : isPartner
                ? catalog?.partner_groups ?? []
                : isReseller
                    ? catalog?.reseller_groups ?? []
                    : catalog?.employee_groups ?? [];

    // If a Partner or Reseller (or their employee) is creating an employee, constrain to their delegatable_privileges
    const catalogGroups = (() => {
        if (target === "EMPLOYEE" && (isPartner || isReseller)) {
            const allowed = new Set(currentUser?.delegatable_privileges ?? []);
            return rawCatalogGroups
                .map((g) => ({ ...g, privileges: g.privileges.filter((p) => allowed.has(p.code)) }))
                .filter((g) => g.privileges.length > 0);
        }
        return rawCatalogGroups;
    })();

    const submit = async () => {
        setSaving(true);
        try {
            await masterAccountService.assignRole(account.id, {
                role: target,
                privileges: mode === "individual" ? Array.from(selected) : [],
                privilege_group_id: mode === "group" ? groupId || null : null,
                badge: target === "PARTNER" ? badge : undefined,
                delegatable_privileges: target === "PARTNER" ? Array.from(delegatableSelected) : undefined,
            });
            onFinished();
        } catch (err: any) {
            toast.error(err?.response?.data?.detail || "Role assignment failed");
        } finally {
            setSaving(false);
        }
    };

    return (
        <>
            {target === "PARTNER" && (
                <Card>
                    <CardHeader>
                        <CardTitle className="text-base flex items-center gap-2">
                            <Award className="h-4 w-4 text-amber-500" />
                            Partner Promotion (Badge)
                        </CardTitle>
                        <CardDescription>Determines custom pricing tier.</CardDescription>
                    </CardHeader>
                    <CardContent>
                        <Select
                            label="Select Badge Tier"
                            value={badge}
                            onChange={(e) => setBadge(e.target.value as BadgeType)}
                            options={[
                                { label: "BASE (Default)", value: "BASE" },
                                { label: "BRONZE Tier", value: "BRONZE" },
                                { label: "SILVER Tier", value: "SILVER" },
                                { label: "GOLD Tier", value: "GOLD" },
                                { label: "PLATINUM Tier", value: "PLATINUM" },
                                { label: "DIAMOND Tier", value: "DIAMOND" },
                            ]}
                        />
                    </CardContent>
                </Card>
            )}

            <Card>
                <CardHeader>
                    <div className="flex items-center justify-between gap-3 flex-wrap">
                        <div>
                            <CardTitle className="text-base">Privileges</CardTitle>
                            <CardDescription>
                                Apply a saved group or choose individual privileges.
                            </CardDescription>
                        </div>
                        <div className="flex rounded-md border border-[var(--color-border)] overflow-hidden">
                            <button
                                type="button"
                                onClick={() => setMode("group")}
                                className={cn(
                                    "px-3 py-1.5 text-xs font-medium",
                                    mode === "group" ? "bg-blue-500 text-[var(--color-on-blue)]" : "text-[var(--color-muted-foreground)] hover:bg-[var(--color-muted)]"
                                )}
                            >
                                Privilege Group
                            </button>
                            <button
                                type="button"
                                onClick={() => setMode("individual")}
                                className={cn(
                                    "px-3 py-1.5 text-xs font-medium border-l border-[var(--color-border)]",
                                    mode === "individual" ? "bg-blue-500 text-[var(--color-on-blue)]" : "text-[var(--color-muted-foreground)] hover:bg-[var(--color-muted)]"
                                )}
                            >
                                Individual
                            </button>
                        </div>
                    </div>
                </CardHeader>
                <CardContent>
                    {mode === "group" ? (
                        <Select
                            label="Privilege Group"
                            value={groupId}
                            onChange={(e) => setGroupId(e.target.value)}
                            options={[
                                { label: "-- Select a group --", value: "" },
                                ...groups.map((g) => ({
                                    label: `${g.name} (${g.privileges.length} privileges)`,
                                    value: g.id,
                                })),
                            ]}
                            hint={
                                groups.length === 0
                                    ? "No groups exist for this role. Create one under Access Control → Privilege Groups."
                                    : undefined
                            }
                        />
                    ) : (
                        <PrivilegeEditor
                            groups={catalogGroups}
                            selected={selected}
                            onChange={setSelected}
                            isLoading={catLoading}
                        />
                    )}
                </CardContent>
            </Card>

            {target === "PARTNER" && (
                <Card>
                    <CardHeader>
                        <CardTitle className="text-base flex items-center gap-2">
                            <Shield className="h-4 w-4 text-purple-500" />
                            Delegatable Employee Privileges
                        </CardTitle>
                        <CardDescription>
                            Choose which privileges this Partner is allowed to delegate when creating their own employees.
                        </CardDescription>
                    </CardHeader>
                    <CardContent>
                        <PrivilegeEditor
                            groups={catalog?.partner_groups ?? []}
                            selected={delegatableSelected}
                            onChange={setDelegatableSelected}
                            isLoading={catLoading}
                        />
                    </CardContent>
                </Card>
            )}

            <div className="flex justify-end gap-3 dashboard-sticky-actions">
                <Button variant="outline" type="button" onClick={onCancel} disabled={saving}>Cancel</Button>
                <Button
                    onClick={submit}
                    loading={saving}
                    icon={<CheckCircle className="h-4 w-4" />}
                    disabled={mode === "group" && !groupId}
                >
                    Finish & Activate
                </Button>
            </div>
        </>
    );
}

/* ────── RESELLER — parent partner + privileges + delegatable privileges ────── */
function RoleReseller({
    account, isPartner, saving, setSaving, onFinished, onCancel,
}: {
    account: MasterAccount;
    isPartner: boolean;
    saving: boolean;
    setSaving: (b: boolean) => void;
    onFinished: () => void;
    onCancel: () => void;
}) {
    const { data: partnersData } = useQuery({
        queryKey: ["partners", "active"],
        queryFn: () => partnerService.list({ status: "ACTIVE" } as any),
        enabled: !isPartner,
    });
    const { data: catalog, isLoading: catLoading } = useQuery({
        queryKey: ["privilege-catalog"],
        queryFn: () => privilegeCatalogService.fetch(),
    });
    const partners = partnersData?.results ?? [];
    const [partnerId, setPartnerId] = useState("");
    const [selected, setSelected] = useState<Set<string>>(new Set());
    const [delegatableSelected, setDelegatableSelected] = useState<Set<string>>(new Set());

    const submit = async () => {
        if (!isPartner && !partnerId) return toast.error("Select a Parent Partner");
        setSaving(true);
        try {
            await masterAccountService.assignRole(account.id, {
                role: "RESELLER",
                partner_id: partnerId || undefined,
                privileges: Array.from(selected),
                delegatable_privileges: Array.from(delegatableSelected),
            });
            onFinished();
        } catch (err: any) {
            toast.error(err?.response?.data?.detail || "Role assignment failed");
        } finally {
            setSaving(false);
        }
    };

    return (
        <>
            {!isPartner ? (
                <Card>
                    <CardHeader>
                        <CardTitle className="text-base">Hierarchy Assignment</CardTitle>
                        <CardDescription>Resellers must belong to an active Partner.</CardDescription>
                    </CardHeader>
                    <CardContent>
                        <Select
                            label="Select Parent Partner"
                            required
                            value={partnerId}
                            onChange={(e) => setPartnerId(e.target.value)}
                            options={[
                                { label: "-- Select a Partner --", value: "" },
                                ...partners.map((p: any) => ({
                                    label: `${p.name} (@${p.account_username})`,
                                    value: p.id,
                                })),
                            ]}
                        />
                    </CardContent>
                </Card>
            ) : (
                <Card>
                    <CardContent className="py-5">
                        <p className="text-sm text-[var(--color-muted-foreground)]">
                            This reseller will be linked to your Partner account.
                        </p>
                    </CardContent>
                </Card>
            )}

            <Card>
                <CardHeader>
                    <CardTitle className="text-base">Reseller Privileges</CardTitle>
                    <CardDescription>
                        Assign operational privileges (such as creating/managing their own employees).
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    <PrivilegeEditor
                        groups={catalog?.reseller_groups ?? []}
                        selected={selected}
                        onChange={setSelected}
                        isLoading={catLoading}
                    />
                </CardContent>
            </Card>

            <Card>
                <CardHeader>
                    <CardTitle className="text-base flex items-center gap-2">
                        <Shield className="h-4 w-4 text-purple-500" />
                        Delegatable Employee Privileges
                    </CardTitle>
                    <CardDescription>
                        Choose which privileges this Reseller can delegate when creating their own employees.
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    <PrivilegeEditor
                        groups={catalog?.reseller_groups ?? []}
                        selected={delegatableSelected}
                        onChange={setDelegatableSelected}
                        isLoading={catLoading}
                    />
                </CardContent>
            </Card>

            <div className="flex justify-end gap-3 dashboard-sticky-actions">
                <Button variant="outline" type="button" onClick={onCancel} disabled={saving}>Cancel</Button>
                <Button
                    onClick={submit}
                    loading={saving}
                    icon={<CheckCircle className="h-4 w-4" />}
                    disabled={!isPartner && !partnerId}
                >
                    Finish & Activate
                </Button>
            </div>
        </>
    );
}
