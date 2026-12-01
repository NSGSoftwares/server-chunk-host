"use client";

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import {
    ArrowLeft, Server, Save, UserPlus, UserCheck,
    KeyRound, Eye, EyeOff, Monitor,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Textarea } from "@/components/ui/Textarea";
import { Card, CardHeader, CardTitle, CardContent, CardDescription } from "@/components/ui/Card";
import { ServerPickerField } from "@/components/servers/ServerPickerField";
import { toast } from "sonner";
import { useQuery } from "@tanstack/react-query";
import { userService } from "@/lib/api/userService";
import { subscriptionService } from "@/lib/api/subscriptionService";
import { useServerOptions } from "@/lib/queries/useServers";
import { getErrorMessage } from "@/lib/api";
import { ROUTES } from "@/lib/routes";
import { PageGuard } from "@/components/rbac/PageGuard";
import { Privilege, PartnerPrivilege } from "@/lib/privileges";
import { isValidLocalPhone } from "@/components/ui/PhoneInput";
import { OwnershipAssignmentFields, type OwnershipSelection } from "@/components/users/OwnershipAssignmentFields";

export const dynamic = "force-dynamic";

export default function AssignVmPage() {
    return (
        <PageGuard
            roles={["SUPER_ADMIN", "EMPLOYEE", "PARTNER", "RESELLER"]}
            privilegeAnyGroups={[
                [Privilege.ASSIGN_VM_SERVER, Privilege.CREATE_CLOUD_USER],
            ]}
            partnerPrivilegeAnyGroups={[
                [PartnerPrivilege.PARTNER_ASSIGN_VM, PartnerPrivilege.PARTNER_CREATE_USER],
            ]}
            allowReseller
        >
            <AssignVmForm />
        </PageGuard>
    );
}

function AssignVmForm() {
    const router = useRouter();
    const searchParams = useSearchParams();
    const userId = searchParams.get("userId");

    const [mode, setMode] = useState<"assign" | "create">(userId ? "assign" : "create");
    const [saving, setSaving] = useState(false);
    const [showPw, setShowPw] = useState(false);
    const [ownership, setOwnership] = useState<OwnershipSelection>({ owner_partner_id: "", owner_reseller_id: "", assigned_employee_id: "" });

    const { data: user } = useQuery({
        queryKey: ["user", userId],
        queryFn: () => userService.get(userId!),
        enabled: !!userId && mode === "assign",
    });

    // Use the shared reusable server options
    const { data: serverOpts = [] } = useServerOptions();

    const [form, setForm] = useState({
        username: "", password: "", confirm_password: "",
        first_name: "", last_name: "",
        email: "", phone: "",
        vm_name: "", vm_username: "",
        start_date: "", end_date: "", amount: "", description: "",
        target_server_id: "",
        cpu_cores: "2", ram_limit_gb: "4",
        opt_must_change_pass: false, opt_cannot_change_pass: false,
        opt_pass_never_expires: true, opt_disabled: false,
    });

    useEffect(() => {
        if (!userId) setMode("create");
    }, [userId]);

    // Prefill from existing user (split full_name → first/last)
    useEffect(() => {
        if (user && mode === "assign") {
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            const raw = (user as any).full_name || `${(user as any).first_name ?? ""} ${(user as any).last_name ?? ""}`.trim();
            const [first, ...rest] = raw.split(" ");
            setForm((p) => ({
                ...p,
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                first_name: (user as any).first_name || first || "",
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                last_name: (user as any).last_name || rest.join(" ") || "",
                email: user.email || "",
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                phone: String((user as any).phone_number || (user as any).phone || "").replace(/\D/g, "").slice(-10),
                vm_username: user.username || "",
            }));
            setOwnership({
                owner_partner_id: user.owner_partner_id || "",
                owner_reseller_id: user.owner_reseller_id || "",
                assigned_employee_id: user.assigned_employee_id || "",
            });
        }
    }, [user, mode]);

    // Get the selected server's details for display
    const selectedServer = serverOpts.find((o) => o.value === form.target_server_id)?.raw;

    useEffect(() => {
        if (!selectedServer) return;
        const serverCores = selectedServer.cpu_cores ? String(selectedServer.cpu_cores) : "2";
        const serverRamGb = selectedServer.ram_total_mb
            ? String(Math.max(1, Math.round(selectedServer.ram_total_mb / 1024)))
            : "4";
        setForm((p) => ({
            ...p,
            cpu_cores: serverCores,
            ram_limit_gb: serverRamGb,
        }));
    }, [selectedServer]);

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const set = (k: keyof typeof form, v: any) => setForm((p) => ({ ...p, [k]: v }));

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!isValidLocalPhone("+91", form.phone)) return toast.error("Enter a valid 10-digit mobile number");

        if (mode === "create") {
            if (!form.username.trim()) {
                return toast.error("Login username is required");
            }
            if (!form.password || form.password.length < 8) {
                return toast.error("Password must be at least 8 characters");
            }
            if (form.password !== form.confirm_password) {
                return toast.error("Passwords do not match");
            }
        }
        if (!form.first_name.trim()) {
            return toast.error("First name is required");
        }
        if (!form.target_server_id) {
            return toast.error("Please select the target server where the agent is installed");
        }

        const combinedFullName = `${form.first_name} ${form.last_name}`.trim();
        // Backend-derived host from selected server

        setSaving(true);
        try {
            const badge = "BASE";

            if (mode === "create") {
                // STEP 1: Create the pending user credentials first
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                const newUser = await userService.create({
                    username: form.username,
                    password: form.password,
                    first_name: form.first_name,
                    last_name: form.last_name,
                    email: form.email,
                    phone: form.phone,
                } as any);

                // STEP 2: Assign the VM infrastructure to the newly created user
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                await subscriptionService.assignVm({
                    userId: newUser.id,
                    ...ownership,
                    full_name: combinedFullName,
                    first_name: form.first_name,
                    last_name: form.last_name,
                    email: form.email,
                    phone: form.phone,
                    vm_name: form.vm_name,
                    vm_username: form.vm_username || form.username,
                    start_date: form.start_date,
                    end_date: form.end_date,
                    amount: form.amount,
                    description: form.description,
                    target_server_id: form.target_server_id,
                    cpu_cores: form.cpu_cores,
                    ram_limit_gb: form.ram_limit_gb,
                    opt_must_change_pass: form.opt_must_change_pass,
                    opt_cannot_change_pass: form.opt_cannot_change_pass,
                    opt_pass_never_expires: form.opt_pass_never_expires,
                    opt_disabled: form.opt_disabled,
                    // VM User/Machine: RDP always ON, no storage quota, full drive access
                    grant_rdp: true,
                    block_main_drive: false,
                    block_control_panel: false,
                    storage_quota_gb: 0,
                } as any);

                toast.success("User created and VM allocated!");
                router.push(ROUTES.SUBSCRIPTIONS.VM_USERS);
            } else {
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                await subscriptionService.assignVm({
                    userId: userId!,
                    ...ownership,
                    full_name: combinedFullName,
                    first_name: form.first_name,
                    last_name: form.last_name,
                    email: form.email,
                    phone: form.phone,
                    vm_name: form.vm_name,
                    vm_username: form.vm_username,
                    start_date: form.start_date,
                    end_date: form.end_date,
                    amount: form.amount,
                    description: form.description,
                    target_server_id: form.target_server_id,
                    cpu_cores: form.cpu_cores,
                    ram_limit_gb: form.ram_limit_gb,
                    opt_must_change_pass: form.opt_must_change_pass,
                    opt_cannot_change_pass: form.opt_cannot_change_pass,
                    opt_pass_never_expires: form.opt_pass_never_expires,
                    opt_disabled: form.opt_disabled,
                    // VM User/Machine: RDP always ON, no storage quota, full drive access
                    grant_rdp: true,
                    block_main_drive: false,
                    block_control_panel: false,
                    storage_quota_gb: 0,
                } as any);

                toast.success("VM allocated. Redirecting to Purchase…");
                router.push(
                    `${ROUTES.PURCHASE}?userId=${userId}&type=VM&badge=BASE` +
                    `&cpu=${form.cpu_cores}&ram=${form.ram_limit_gb}&ssd=0`
                );
            }
        } catch (err) {
            toast.error(getErrorMessage(err) || "Failed to assign VM");
        } finally {
            setSaving(false);
        }
    };

    return (
        <div className="max-w-4xl space-y-5 px-2 sm:px-0 pb-10">
            <div className="flex items-center gap-3">
                <Link href={ROUTES.SUBSCRIPTIONS.VM_USERS}>
                    <Button variant="ghost" size="sm" className="hidden sm:flex">
                        <ArrowLeft className="h-4 w-4" />
                    </Button>
                </Link>
                <div>
                    <h2 className="text-xl font-bold text-[var(--color-foreground)] flex items-center gap-2">
                        <Server className="h-5 w-5 text-blue-500" />
                        {mode === "create" ? "Create & Assign VM User/Machine" : "Assign VM User/Machine"}
                    </h2>
                    <p className="text-sm text-[var(--color-muted-foreground)]">
                        {mode === "create"
                            ? "Create user directly and allocate a full VM machine or server"
                            : "Approve registration — full server access, RDP always enabled"}
                    </p>
                </div>
            </div>

            <div className="flex gap-2">
                <Button
                    type="button"
                    variant={mode === "create" ? undefined : "outline"}
                    size="sm"
                    onClick={() => setMode("create")}
                    icon={<UserPlus className="h-4 w-4" />}
                >
                    Create New User
                </Button>
                <Button
                    type="button"
                    variant={mode === "assign" ? undefined : "outline"}
                    size="sm"
                    onClick={() => {
                        if (!userId) {
                            toast.info("Select an existing user from Users first");
                            router.push(ROUTES.USERS);
                            return;
                        }
                        setMode("assign");
                    }}
                    icon={<UserCheck className="h-4 w-4" />}
                >
                    Approve / Assign Existing
                </Button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-5 dashboard-sticky-form">
                {mode === "create" && (
                    <Card>
                        <CardHeader><CardTitle className="text-base">Login Credentials</CardTitle></CardHeader>
                        <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <Input label="Login Username" required value={form.username} onChange={e => set("username", e.target.value)} />
                            <div className="relative">
                                <Input label="Password" type={showPw ? "text" : "password"} required value={form.password} onChange={e => set("password", e.target.value)} leftIcon={<KeyRound className="h-4 w-4 text-[var(--color-muted-foreground)]" />} />
                                <button type="button" onClick={() => setShowPw(!showPw)} className="absolute right-2 top-8 rounded p-1.5 hover:bg-[var(--color-muted)]">
                                    {showPw ? <EyeOff className="h-3.5 w-3.5 text-[var(--color-muted-foreground)]" /> : <Eye className="h-3.5 w-3.5 text-[var(--color-muted-foreground)]" />}
                                </button>
                            </div>
                            <Input label="Confirm Password" type={showPw ? "text" : "password"} required value={form.confirm_password} onChange={e => set("confirm_password", e.target.value)} />
                        </CardContent>
                    </Card>
                )}

                {/* User Details */}
                <Card>
                    <CardHeader><CardTitle className="text-base">User Details</CardTitle></CardHeader>
                    <CardContent className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                        <Input label="First Name" required value={form.first_name} onChange={e => set("first_name", e.target.value)} />
                        <Input label="Last Name" value={form.last_name} onChange={e => set("last_name", e.target.value)} />
                        <Input label="Email" type="email" required value={form.email} onChange={e => set("email", e.target.value)} />
                        <Input label="Mobile No." type="tel" inputMode="numeric" maxLength={10} required value={form.phone} onChange={e => set("phone", e.target.value.replace(/\D/g, "").slice(0, 10))} hint="Enter 10 digits" />
                        <OwnershipAssignmentFields value={ownership} onChange={setOwnership} />
                    </CardContent>
                </Card>

                {/* Server Selection Card */}
                <Card>
                    <CardHeader>
                        <CardTitle className="text-base">Target Server</CardTitle>
                        <CardDescription>
                            Select the server where the CloudPanel agent is installed. Host name is auto-derived.
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-4">
                        <ServerPickerField
                            value={form.target_server_id}
                            onChange={(v) => set("target_server_id", v)}
                            label="Target Server / System"
                            required
                            forSubscriptionType="VM"
                            hint="Only machines with the CloudPanel agent installed are listed."
                        />

                        {selectedServer && (
                            <div className="grid grid-cols-2 sm:grid-cols-6 gap-3 rounded-lg border border-[var(--color-border)] bg-[var(--color-muted)]/30 p-3">
                                <div>
                                    <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--color-muted-foreground)]">Hostname</p>
                                    <p className="text-sm font-medium text-[var(--color-foreground)]">
                                        {selectedServer.name || "—"}
                                    </p>
                                </div>
                                <div>
                                    <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--color-muted-foreground)]">IP Address</p>
                                    <p className="text-sm font-medium text-[var(--color-foreground)]">
                                        {selectedServer.status || "—"}
                                    </p>
                                </div>
                                <div>
                                    <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--color-muted-foreground)]">Status</p>
                                    <p className="text-sm font-medium text-[var(--color-foreground)]">
                                        {selectedServer.status || "—"}
                                    </p>
                                </div>
                                <div>
                                    <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--color-muted-foreground)]">CPU Cores</p>
                                    <p className="text-sm font-medium text-[var(--color-foreground)]">
                                        {selectedServer.cpu_cores ? `${selectedServer.cpu_cores} Cores` : "—"}
                                    </p>
                                </div>
                                <div>
                                    <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--color-muted-foreground)]">RAM</p>
                                    <p className="text-sm font-medium text-[var(--color-foreground)]">
                                        {selectedServer.ram_total_mb ? `${Math.max(1, Math.round(selectedServer.ram_total_mb / 1024))} GB` : "—"}
                                    </p>
                                </div>
                                <div>
                                    <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--color-muted-foreground)]">Storage</p>
                                    <p className="text-sm font-medium text-[var(--color-foreground)]">
                                        {selectedServer.disk_total_gb ? `${Math.round(selectedServer.disk_total_gb)} GB` : "—"}
                                    </p>
                                </div>
                            </div>
                        )}
                    </CardContent>
                </Card>

                {/* VM & Subscription Details */}
                <Card>
                    <CardHeader><CardTitle className="text-base">VM & Subscription Details</CardTitle></CardHeader>
                    <CardContent className="space-y-4">
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                            <Input label="VM/Customer Name" required value={form.vm_name} onChange={e => set("vm_name", e.target.value)} />
                            <Input label="Windows Username" required value={form.vm_username} onChange={e => set("vm_username", e.target.value)} />
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                            <Input label="Start Date" type="date" required value={form.start_date} onChange={e => set("start_date", e.target.value)} />
                            <Input label="End Date" type="date" required value={form.end_date} onChange={e => set("end_date", e.target.value)} />
                            <Input label="Subscription Amount (₹)" type="number" required placeholder="0.00" value={form.amount} onChange={e => set("amount", e.target.value)} />
                        </div>
                        <Textarea label="User Description (Optional)" value={form.description} onChange={e => set("description", e.target.value)} />
                    </CardContent>
                </Card>

                {/* Resource Allocation */}
                <Card>
                    <CardHeader>
                        <CardTitle className="text-base">Resource Allocation</CardTitle>
                        <CardDescription>
                            VM User/Machine receives the <b>full server</b> — no storage quota is applied.
                            CPU and RAM limits are for accounting and pricing only.
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-4">
                        {/* Full-access info banner */}
                        <div className="flex items-start gap-3 rounded-lg border border-blue-500/30 bg-blue-500/8 px-4 py-3 text-sm">
                            <Monitor className="h-4 w-4 text-blue-500 mt-0.5 shrink-0" />
                            <div className="text-[var(--color-foreground)]">
                                <p className="font-medium">Full Server Access Granted</p>
                                <p className="text-xs text-[var(--color-muted-foreground)] mt-0.5">
                                    RDP always enabled · C: drive fully accessible · Control Panel unrestricted · No storage quota
                                </p>
                            </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <Input label="CPU Cores" type="number" min="1" max="128" required value={form.cpu_cores} onChange={e => set("cpu_cores", e.target.value)} />
                            <Input label="RAM Limit (GB)" type="number" min="1" max="512" required value={form.ram_limit_gb} onChange={e => set("ram_limit_gb", e.target.value)} />
                        </div>
                    </CardContent>
                </Card>

                <Card>
                    <CardHeader>
                        <CardTitle className="text-base">Account Options</CardTitle>
                        <CardDescription>Configure native Windows account behaviour</CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-4">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3">
                            {([
                                { key: "opt_must_change_pass" as const, label: "User must change password at next logon" },
                                { key: "opt_cannot_change_pass" as const, label: "User cannot change password" },
                                { key: "opt_pass_never_expires" as const, label: "Password never expires" },
                                { key: "opt_disabled" as const, label: "Account is disabled" },
                            ] as const).map((item) => (
                                <label
                                    key={item.key}
                                    className="flex items-start gap-3 cursor-pointer select-none rounded-md px-1 py-1.5 hover:bg-[var(--color-muted)]/40 transition-colors"
                                >
                                    <input
                                        type="checkbox"
                                        checked={form[item.key]}
                                        onChange={(e) => set(item.key, e.target.checked)}
                                        className="mt-0.5 h-4 w-4 shrink-0 rounded border-[var(--color-border)] bg-[var(--color-background)] text-blue-600 accent-blue-600 focus:ring-2 focus:ring-blue-500/40 focus:ring-offset-0 cursor-pointer"
                                    />
                                    <span className="text-sm text-[var(--color-foreground)] leading-snug">
                                        {item.label}
                                    </span>
                                </label>
                            ))}
                        </div>
                    </CardContent>
                </Card>

                <div className="flex justify-end gap-3 dashboard-sticky-actions">
                    <Link href={ROUTES.SUBSCRIPTIONS.VM_USERS}>
                        <Button variant="outline" type="button" disabled={saving}>Cancel</Button>
                    </Link>
                    <Button type="submit" loading={saving} icon={<Save className="h-4 w-4" />}>
                        {mode === "create" ? "Create User & Assign VM" : "Approve & Assign VM"}
                    </Button>
                </div>
            </form>
        </div>
    );
}
