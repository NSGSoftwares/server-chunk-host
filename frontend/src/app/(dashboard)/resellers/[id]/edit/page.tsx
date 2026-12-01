"use client";

import { use, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Save, KeyRound, Eye, EyeOff } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { Textarea } from "@/components/ui/Textarea";
import {
    Card, CardHeader, CardTitle, CardDescription, CardContent,
} from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Spinner";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import { useReseller } from "@/lib/queries/useRbac";
import { resellerService, getErrorMessage } from "@/lib/api";
import { Can } from "@/components/rbac/Can";
import { Privilege, PartnerPrivilege } from "@/lib/privileges";
import { useAuthStore } from "@/store/authStore";
import {
    PhoneInput,
    buildFullPhone,
    isValidLocalPhone,
} from "@/components/ui/PhoneInput";

const STATUS_OPTIONS = [
    { label: "Active", value: "ACTIVE" },
    { label: "Suspended", value: "SUSPENDED" },
];

export default function ResellerEditPage({
    params,
}: {
    params: Promise<{ id: string }>;
}) {
    const { id } = use(params);
    const router = useRouter();
    const qc = useQueryClient();
    const role = useAuthStore((s) => s.user?.role);
    const can = useAuthStore((s) => s.can);
    const canSuspend = role === "SUPER_ADMIN"
        || (role === "EMPLOYEE" && can(Privilege.SUSPEND_RESELLER))
        || (role === "PARTNER" && can(PartnerPrivilege.PARTNER_SUSPEND_RESELLER));

    const { data: reseller, isLoading } = useReseller(id);

    const [saving, setSaving] = useState(false);
    const [showPw, setShowPw] = useState(false);
    const [countryCode, setCountryCode] = useState("+91");
    const [localNumber, setLocalNumber] = useState("");

    const [form, setForm] = useState({
        first_name: "",
        last_name: "",
        email: "",
        company_name: "",
        country: "India",
        state: "",
        district: "",
        locality: "",
        gst_no: "",
        status: "ACTIVE",
        notes: "",
        account_password: "",
        confirm_password: "",
    });

    useEffect(() => {
        if (!reseller) return;

        const parts = (reseller.name || "").split(" ", 2);
        setForm((p) => ({
            ...p,
            first_name: parts[0] || "",
            last_name: parts[1] || "",
            company_name: reseller.company_name || "",
            email: reseller.email || "",
            country: reseller.country || "India",
            state: reseller.state || "",
            district: reseller.district || "",
            locality: reseller.locality || "",
            gst_no: reseller.gst_no || "",
            status: reseller.status === "SUSPENDED" ? "SUSPENDED" : "ACTIVE",
            notes: reseller.notes || "",
        }));

        const raw = reseller.phone || "";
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
    }, [reseller]);

    const set = (k: keyof typeof form, v: string) =>
        setForm((p) => ({ ...p, [k]: v }));

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();

        if (!isValidLocalPhone(countryCode, localNumber)) {
            toast.error(
                countryCode === "+91"
                    ? "Enter a valid 10-digit Indian mobile number"
                    : "Enter a valid phone number"
            );
            return;
        }

        if (form.account_password) {
            if (form.account_password.length < 8) {
                toast.error("Password must be at least 8 characters");
                return;
            }
            if (form.account_password !== form.confirm_password) {
                toast.error("Passwords do not match");
                return;
            }
        }

        setSaving(true);
        try {
            const fullPhone = buildFullPhone(countryCode, localNumber);
            const combinedName = `${form.first_name} ${form.last_name}`.trim();

            const payload: Record<string, unknown> = {
                name: combinedName,
                company_name: form.company_name,
                email: form.email,
                phone: fullPhone,
                country: form.country,
                state: form.state,
                district: form.district,
                locality: form.locality,
                gst_no: form.gst_no,
                status: form.status,
                notes: form.notes,
            };

            if (form.account_password) {
                payload.account_password = form.account_password;
            }

            await resellerService.update(id, payload as any);
            toast.success("Reseller profile updated successfully");
            qc.invalidateQueries({ queryKey: ["resellers"] });
            qc.invalidateQueries({ queryKey: ["reseller", id] });
            router.push(`/resellers/${id}`);
        } catch (error) {
            toast.error(getErrorMessage(error));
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

    if (!reseller) {
        return (
            <div className="flex flex-col items-center justify-center py-32 text-center">
                <p className="text-lg font-semibold">Reseller not found</p>
                <Link href="/resellers" className="mt-3">
                    <Button variant="outline">Back to Resellers</Button>
                </Link>
            </div>
        );
    }

    return (
        <div className="max-w-3xl space-y-5 px-2 sm:px-0 pb-10">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                    <Link href={`/resellers/${id}`}>
                        <Button variant="ghost" size="sm" className="hidden sm:flex">
                            <ArrowLeft className="h-4 w-4" />
                        </Button>
                    </Link>
                    <div>
                        <h2 className="text-xl font-bold text-[var(--color-foreground)] break-all">
                            Edit {reseller.name}
                        </h2>
                        <p className="text-sm text-[var(--color-muted-foreground)]">
                            Update reseller profile & status
                        </p>
                    </div>
                </div>
            </div>

            <Can
                privilege={[Privilege.UPDATE_ALL_RESELLERS, Privilege.UPDATE_OWN_RESELLERS]}
                partnerPrivilege={PartnerPrivilege.PARTNER_UPDATE_RESELLER}
                fallback={
                    <Card>
                        <CardContent className="py-10 text-center text-sm text-[var(--color-muted-foreground)]">
                            You do not have permission to edit this reseller.
                        </CardContent>
                    </Card>
                }
            >
                <form onSubmit={handleSubmit} className="space-y-4 dashboard-sticky-form">
                    <Card>
                        <CardHeader>
                            <CardTitle className="text-base">Basic Information</CardTitle>
                            <CardDescription>Personal details and contact information</CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <Input label="First Name" required value={form.first_name} onChange={(e) => set("first_name", e.target.value)} />
                                <Input label="Last Name" required value={form.last_name} onChange={(e) => set("last_name", e.target.value)} />
                                <Input label="Email Address" type="email" required value={form.email} onChange={(e) => set("email", e.target.value)} />
                                <Input label="Company Name" value={form.company_name} onChange={(e) => set("company_name", e.target.value)} />
                            </div>

                            <PhoneInput
                                label="WhatsApp / Mobile Number"
                                required
                                countryCode={countryCode}
                                number={localNumber}
                                onCountryCodeChange={setCountryCode}
                                onNumberChange={setLocalNumber}
                                hint="Default India (+91). Used for OTP and WhatsApp notifications."
                            />
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader>
                            <CardTitle className="text-base">Location & Tax Details</CardTitle>
                            <CardDescription>Address information for the reseller's business</CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <Input label="Country" required value={form.country} onChange={(e) => set("country", e.target.value)} />
                                <Input label="State" required value={form.state} onChange={(e) => set("state", e.target.value)} />
                                <Input label="District" required value={form.district} onChange={(e) => set("district", e.target.value)} />
                                <Input label="Locality / City" required value={form.locality} onChange={(e) => set("locality", e.target.value)} />
                            </div>
                            <div className="max-w-sm">
                                <Input
                                    label="GST No. (Optional)"
                                    value={form.gst_no}
                                    onChange={(e) => set("gst_no", e.target.value)}
                                    placeholder="e.g. 22AAAAA0000A1Z5"
                                />
                            </div>
                        </CardContent>
                    </Card>

                    {canSuspend && <Card>
                        <CardHeader>
                            <CardTitle className="text-base">Status & Hierarchy</CardTitle>
                        </CardHeader>
                        <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
                            <Select
                                label="Status"
                                value={form.status}
                                onChange={(e) => set("status", e.target.value)}
                                options={STATUS_OPTIONS}
                            />
                            <div className="text-xs text-[var(--color-muted-foreground)] bg-[var(--color-muted)] p-3 rounded border border-[var(--color-border)]">
                                <div className="mb-1">
                                    Login username:{" "}
                                    <span className="font-mono text-[var(--color-foreground)]">
                                        {reseller.account_username || "—"}
                                    </span>
                                </div>
                                <div>
                                    Parent Partner:{" "}
                                    <span className="font-medium text-[var(--color-foreground)]">
                                        {reseller.partner_name}
                                    </span>
                                </div>
                            </div>
                        </CardContent>
                    </Card>}

                    <Card>
                        <CardHeader>
                            <CardTitle className="text-base">Admin Notes</CardTitle>
                            <CardDescription>Internal notes (not visible to reseller)</CardDescription>
                        </CardHeader>
                        <CardContent>
                            <Textarea
                                value={form.notes}
                                onChange={(e) => set("notes", e.target.value)}
                                placeholder="Internal notes for the staff…"
                                rows={3}
                            />
                        </CardContent>
                    </Card>

                    {role === "SUPER_ADMIN" && <Card>
                        <CardHeader>
                            <CardTitle className="text-base">Reset Login Password</CardTitle>
                            <CardDescription>Leave fields blank to keep current password</CardDescription>
                        </CardHeader>
                        <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div className="relative">
                                <Input
                                    label="New Password"
                                    type={showPw ? "text" : "password"}
                                    value={form.account_password}
                                    onChange={(e) => set("account_password", e.target.value)}
                                    placeholder="Min 8 characters"
                                    leftIcon={<KeyRound className="h-4 w-4 text-[var(--color-muted-foreground)]" />}
                                />
                                <button
                                    type="button"
                                    onClick={() => setShowPw(!showPw)}
                                    className="absolute right-2 top-8 rounded p-1.5 hover:bg-[var(--color-muted)]"
                                >
                                    {showPw ? (
                                        <EyeOff className="h-3.5 w-3.5 text-[var(--color-muted-foreground)]" />
                                    ) : (
                                        <Eye className="h-3.5 w-3.5 text-[var(--color-muted-foreground)]" />
                                    )}
                                </button>
                            </div>
                            <Input
                                label="Confirm Password"
                                type={showPw ? "text" : "password"}
                                value={form.confirm_password}
                                onChange={(e) => set("confirm_password", e.target.value)}
                                placeholder="Re-enter if changing"
                                error={
                                    form.confirm_password &&
                                        form.account_password !== form.confirm_password
                                        ? "Passwords do not match"
                                        : undefined
                                }
                            />
                        </CardContent>
                    </Card>}

                    <div className="flex flex-col sm:flex-row justify-end gap-3 pt-4 dashboard-sticky-actions">
                        <Link href={`/resellers/${id}`} className="w-full sm:w-auto">
                            <Button variant="outline" type="button" disabled={saving} className="w-full">
                                Cancel
                            </Button>
                        </Link>
                        <Button
                            type="submit"
                            loading={saving}
                            icon={<Save className="h-4 w-4" />}
                            className="w-full sm:w-auto"
                        >
                            Save Changes
                        </Button>
                    </div>
                </form>
            </Can>
        </div>
    );
}
