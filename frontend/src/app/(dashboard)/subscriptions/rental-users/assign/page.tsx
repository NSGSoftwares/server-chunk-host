"use client";

import { useEffect, useState, useMemo } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ServerPickerField } from "@/components/servers/ServerPickerField";
import Link from "next/link";
import {
    ArrowLeft, Cloud, Save, UserPlus, UserCheck, KeyRound, Eye, EyeOff, HardDrive
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Card, CardHeader, CardTitle, CardContent, CardDescription } from "@/components/ui/Card";
import { toast } from "sonner";
import { useQuery } from "@tanstack/react-query";
import { userService } from "@/lib/api/userService";
import { subscriptionService } from "@/lib/api/subscriptionService";
import { useServerOptions } from "@/lib/queries/useServers";
import { getErrorMessage } from "@/lib/api";
import { ROUTES } from "@/lib/routes";
import { PageGuard } from "@/components/rbac/PageGuard";
import { OwnershipAssignmentFields, type OwnershipSelection } from "@/components/users/OwnershipAssignmentFields";
import { Privilege, PartnerPrivilege } from "@/lib/privileges";
import { isValidLocalPhone } from "@/components/ui/PhoneInput";

export const dynamic = "force-dynamic";

export default function AssignRentalPage() {
    return (
        <PageGuard
            roles={["SUPER_ADMIN", "EMPLOYEE", "PARTNER", "RESELLER"]}
            privilegeAnyGroups={[
                [Privilege.ASSIGN_RENTAL_SERVER, Privilege.CREATE_CLOUD_USER],
            ]}
            partnerPrivilegeAnyGroups={[
                [PartnerPrivilege.PARTNER_ASSIGN_RENTAL, PartnerPrivilege.PARTNER_CREATE_USER],
            ]}
            allowReseller
        >
            <AssignRentalForm />
        </PageGuard>
    );
}

function AssignRentalForm() {
    const router = useRouter();
    const searchParams = useSearchParams();
    const userId = searchParams.get("userId");

    const [mode, setMode] = useState<"assign" | "create">(userId ? "assign" : "create");
    const [saving, setSaving] = useState(false);
    const [showPw, setShowPw] = useState(false);
    const [ownership, setOwnership] = useState<OwnershipSelection>({ owner_partner_id: "", owner_reseller_id: "", assigned_employee_id: "" });

    // Fetch pricing & rental settings to calculate cost dynamically
    const [rentalConfig, setRentalConfig] = useState<any>(null);

    useEffect(() => {
        import("@/lib/api").then(({ settingsService }) => {
            settingsService.getRental().then(setRentalConfig);
        });
    }, []);

    const { data: user } = useQuery({
        queryKey: ["user", userId],
        queryFn: () => userService.get(userId!),
        enabled: !!userId && mode === "assign",
    });

    const { data: serverOpts = [] } = useServerOptions();

    const [form, setForm] = useState({
        login_username: "",
        password: "",
        confirm_password: "",
        first_name: "",
        last_name: "",
        email: "",
        phone: "",
        target_server_id: "",
        server_name: "",
        username: "",
        rental_name: "",
        start_date: "",
        end_date: "",
        max_connections: "1",
    });

    useEffect(() => {
        if (!userId) setMode("create");
    }, [userId]);

    // Prefill existing user — split full_name into first/last when needed
    useEffect(() => {
        if (!user || mode !== "assign") return;

        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const rawFull = (user as any).full_name || `${(user as any).first_name ?? ""} ${(user as any).last_name ?? ""}`.trim();
        const [first, ...rest] = (rawFull || "").split(" ");

        setForm((p) => ({
            ...p,
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            first_name: (user as any).first_name || first || "",
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            last_name: (user as any).last_name || rest.join(" ") || "",
            email: user.email || "",
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            phone: String((user as any).phone_number || (user as any).phone || "").replace(/\D/g, "").slice(-10),
            username: user.username || "",
        }));
        setOwnership({
            owner_partner_id: user.owner_partner_id || "",
            owner_reseller_id: user.owner_reseller_id || "",
            assigned_employee_id: user.assigned_employee_id || "",
        });
    }, [user, mode]);

    // Get the selected server's details for display
    const selectedServer = serverOpts.find((o) => o.value === form.target_server_id)?.raw;

    // Auto-calculate subscription amount based on settings
    const computedAmount = useMemo(() => {
        if (!rentalConfig || !form.start_date || !form.end_date) return "0.00";
        const d1 = new Date(form.start_date);
        const d2 = new Date(form.end_date);
        const diffDays = (d2.getTime() - d1.getTime()) / (1000 * 3600 * 24);
        if (diffDays <= 0) return "0.00";

        const months = diffDays / 30;
        const base = (rentalConfig.rental_base_price || 500) * Number(form.max_connections || 1) * months;
        return base.toFixed(2);
    }, [form.start_date, form.end_date, form.max_connections, rentalConfig]);

    const set = (k: keyof typeof form, v: string) =>
        setForm((p) => ({ ...p, [k]: v }));

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!isValidLocalPhone("+91", form.phone)) return toast.error("Enter a valid 10-digit mobile number");

        if (mode === "create") {
            if (!form.login_username.trim()) {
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

        if (mode === "assign" && !userId) {
            return toast.error("Missing user ID");
        }

        if (!form.target_server_id) {
            return toast.error("Please select the target server where the agent is installed");
        }

        const combinedFullName = `${form.first_name} ${form.last_name}`.trim();
        // Backend-derived from selected server
        const inferredServerName = selectedServer?.name || "";

        setSaving(true);
        try {
            if (mode === "create") {
                // STEP 1: Create the pending user credentials first
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                const newUser = await userService.create({
                    username: form.login_username,
                    password: form.password,
                    first_name: form.first_name,
                    last_name: form.last_name,
                    email: form.email,
                    phone: form.phone,
                } as any);

                // STEP 2: Assign the rental infrastructure to the newly created user
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                await subscriptionService.assignRental({
                    userId: newUser.id,
                    ...ownership,
                    full_name: combinedFullName,
                    first_name: form.first_name,
                    last_name: form.last_name,
                    email: form.email,
                    phone: form.phone,
                    target_server_id: form.target_server_id,
                    server_name: inferredServerName,
                    username: form.username || form.login_username,
                    rental_name: form.rental_name,
                    start_date: form.start_date,
                    end_date: form.end_date,
                    subscription_amount: Number(computedAmount), // 👈 Use dynamic computed amount
                    max_connections: form.max_connections,
                } as any);

                toast.success("User created and rental assigned");
                router.push(ROUTES.SUBSCRIPTIONS.RENTAL_USERS);
            } else {
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                await subscriptionService.assignRental({
                    userId: userId!,
                    ...ownership,
                    full_name: combinedFullName,
                    first_name: form.first_name,
                    last_name: form.last_name,
                    email: form.email,
                    phone: form.phone,
                    target_server_id: form.target_server_id,
                    server_name: inferredServerName,
                    username: form.username,
                    rental_name: form.rental_name,
                    start_date: form.start_date,
                    end_date: form.end_date,
                    subscription_amount: Number(computedAmount), // 👈 Use dynamic computed amount
                    max_connections: form.max_connections,
                } as any);

                toast.success("Rental allocated. Redirecting to Purchase…");
                router.push(
                    `${ROUTES.PURCHASE}?userId=${userId}&type=RENTAL&badge=BASE` +
                    `&cpu=1&ram=2&ssd=25&max_connections=${form.max_connections}`
                );
            }
        } catch (err) {
            toast.error(getErrorMessage(err) || "Failed to assign rental");
        } finally {
            setSaving(false);
        }
    };

    return (
        <div className="max-w-4xl space-y-5 px-2 sm:px-0 pb-10">
            <div className="flex items-center gap-3">
                <Link href={ROUTES.SUBSCRIPTIONS.RENTAL_USERS}>
                    <Button variant="ghost" size="sm" className="hidden sm:flex">
                        <ArrowLeft className="h-4 w-4" />
                    </Button>
                </Link>
                <div>
                    <h2 className="text-xl font-bold text-[var(--color-foreground)] flex items-center gap-2">
                        <Cloud className="h-5 w-5 text-emerald-500" />
                        {mode === "create"
                            ? "Create & Assign Rental"
                            : "Assign Rental (Cloud Access)"}
                    </h2>
                    <p className="text-sm text-[var(--color-muted-foreground)]">
                        {mode === "create"
                            ? "Create an user and allocate cloud rental"
                            : "Approve registration by allocating cloud rental"}
                    </p>
                </div>
            </div>

            <div className="flex flex-wrap gap-2">
                <Button
                    type="button"
                    variant={mode === "create" ? undefined : "outline"}
                    size="sm"
                    onClick={() => setMode("create")}
                    icon={<UserPlus className="h-4 w-4" />}
                >
                    Create New Cloud User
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
                    Assign Existing User
                </Button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-5 dashboard-sticky-form">
                {mode === "create" && (
                    <Card>
                        <CardHeader>
                            <CardTitle className="text-base">Login Credentials</CardTitle>
                            <CardDescription>
                                Credentials for the new user account
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <Input
                                label="Login Username"
                                required
                                value={form.login_username}
                                onChange={(e) => {
                                    set("login_username", e.target.value);
                                    if (!form.username) {
                                        set(
                                            "username",
                                            e.target.value
                                                .toLowerCase()
                                                .replace(/[^a-z0-9._-]/g, "")
                                                .slice(0, 20)
                                        );
                                    }
                                }}
                            />
                            <Input
                                label="Windows / Rental Username"
                                required
                                value={form.username}
                                onChange={(e) => set("username", e.target.value)}
                            />
                            <div className="relative">
                                <Input
                                    label="Password"
                                    type={showPw ? "text" : "password"}
                                    required
                                    value={form.password}
                                    onChange={(e) => set("password", e.target.value)}
                                    leftIcon={
                                        <KeyRound className="h-4 w-4 text-[var(--color-muted-foreground)]" />
                                    }
                                />
                                <button
                                    type="button"
                                    onClick={() => setShowPw(!showPw)}
                                    className="absolute right-2 top-8 rounded p-1.5 text-[var(--color-muted-foreground)] hover:bg-[var(--color-muted)]"
                                >
                                    {showPw ? (
                                        <EyeOff className="h-3.5 w-3.5" />
                                    ) : (
                                        <Eye className="h-3.5 w-3.5" />
                                    )}
                                </button>
                            </div>
                            <Input
                                label="Confirm Password"
                                type={showPw ? "text" : "password"}
                                required
                                value={form.confirm_password}
                                onChange={(e) => set("confirm_password", e.target.value)}
                                error={
                                    form.confirm_password &&
                                        form.password !== form.confirm_password
                                        ? "Passwords do not match"
                                        : undefined
                                }
                            />
                        </CardContent>
                    </Card>
                )}

                {/* User Details */}
                <Card>
                    <CardHeader>
                        <CardTitle className="text-base">User Details</CardTitle>
                    </CardHeader>
                    <CardContent className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                        <Input
                            label="First Name"
                            required
                            value={form.first_name}
                            onChange={(e) => set("first_name", e.target.value)}
                        />
                        <Input
                            label="Last Name"
                            value={form.last_name}
                            onChange={(e) => set("last_name", e.target.value)}
                        />
                        <Input
                            label="Email"
                            type="email"
                            required
                            value={form.email}
                            onChange={(e) => set("email", e.target.value)}
                        />
                        <Input
                            label="Mobile No."
                            required
                            value={form.phone}
                            type="tel"
                            inputMode="numeric"
                            maxLength={10}
                            hint="Enter 10 digits"
                            onChange={(e) => set("phone", e.target.value.replace(/\D/g, "").slice(0, 10))}
                        />
                        <OwnershipAssignmentFields value={ownership} onChange={setOwnership} />
                    </CardContent>
                </Card>

                {/* Server Selection Card */}
                <Card>
                    <CardHeader>
                        <CardTitle className="text-base flex items-center gap-2">
                            <Cloud className="h-4 w-4 text-[var(--color-primary)]" />
                            Target Server
                        </CardTitle>
                        <CardDescription>
                            Select the shared server where this rental account will be provisioned.
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-4">
                        <ServerPickerField
                            value={form.target_server_id}
                            onChange={(v) => set("target_server_id", v)}
                            label="Target Server / System"
                            required
                            forSubscriptionType="RENTAL"
                            // Only allow servers specifically configured for rentals in settings!
                            allowedIds={rentalConfig?.rental_server_ids}
                            hint="Only servers allowed for Rental provisioning are listed."
                        />

                        {selectedServer && (
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 rounded-lg border border-[var(--color-border)] bg-[var(--color-muted)]/30 p-3">
                                <div>
                                    <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--color-muted-foreground)]">Server Name</p>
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
                            </div>
                        )}
                    </CardContent>
                </Card>

                {/* Rental Details */}
                <Card>
                    <CardHeader>
                        <CardTitle className="text-base flex items-center gap-2">
                            <HardDrive className="h-4 w-4 text-purple-500" />
                            Rental Details
                        </CardTitle>
                        <CardDescription>Set connection limits and billing cycle.</CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-4">
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                            <Input label="Rental/Customer Name" required value={form.rental_name} onChange={(e) => set("rental_name", e.target.value)} />
                            {mode === "assign" && (
                                <Input label="Rental Username" required value={form.username} onChange={(e) => set("username", e.target.value)} />
                            )}
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
                            <Input label="Max Connections" type="number" min="1" required value={form.max_connections} onChange={(e) => set("max_connections", e.target.value)} />
                            <Input label="Start Date" type="date" required value={form.start_date} onChange={(e) => set("start_date", e.target.value)} />
                            <Input label="End Date" type="date" required value={form.end_date} onChange={(e) => set("end_date", e.target.value)} />

                            {/* Read-only auto-calculated amount field */}
                            <Input
                                label="Subscription Amount (₹)"
                                value={computedAmount}
                                disabled
                                hint="Auto-calculated based on max connections and duration"
                            />
                        </div>
                    </CardContent>
                </Card>

                <div className="flex justify-end gap-3 dashboard-sticky-actions">
                    <Link href={ROUTES.SUBSCRIPTIONS.RENTAL_USERS}>
                        <Button variant="outline" type="button" disabled={saving}>
                            Cancel
                        </Button>
                    </Link>
                    <Button type="submit" loading={saving} icon={<Save className="h-4 w-4" />}>
                        {mode === "create"
                            ? "Create User & Assign Rental"
                            : "Approve & Assign Rental"}
                    </Button>
                </div>
            </form>
        </div>
    );
}
