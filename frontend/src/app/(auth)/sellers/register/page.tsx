"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Textarea } from "@/components/ui/Textarea";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/Card";
import { authService, getErrorMessage } from "@/lib/api";
import { toast } from "sonner";
import { ROUTES } from "@/lib/routes";
import { PhoneInput, buildFullPhone, isValidLocalPhone } from "@/components/ui/PhoneInput";
import { TermsModal } from "@/components/ui/TermsModal";
import { ShieldCheck, RotateCcw, Briefcase, Handshake } from "lucide-react";

export default function SellerRegisterPage() {
    const router = useRouter();
    const [step, setStep] = useState<"DETAILS" | "OTP">("DETAILS");
    const [loading, setLoading] = useState(false);
    const [resendTimer, setResendTimer] = useState(30);

    // T&C Modal States
    const [showTerms, setShowTerms] = useState(false);
    const [termsAccepted, setTermsAccepted] = useState(false);

    // Auto-generate username tracking
    const [usernameEdited, setUsernameEdited] = useState(false);

    const [form, setForm] = useState({
        requested_role: "PARTNER",
        first_name: "",
        last_name: "",
        email: "",
        country_code: "+91",
        phone_number: "",
        company_name: "",
        country: "India",
        state: "",
        district: "",
        locality: "",
        gst_no: "",
        username: "",
        password: "",
        confirm_password: "",
        otp: "",
    });

    const set = (k: keyof typeof form, v: string) => setForm((p) => ({ ...p, [k]: v }));

    // Auto-generate professional username
    useEffect(() => {
        if (!usernameEdited && (form.first_name || form.company_name)) {
            const baseStr = form.company_name || `${form.first_name}${form.last_name}`;
            const cleanStr = baseStr.toLowerCase().replace(/[^a-z0-9]/g, "").substring(0, 8);
            const randomNum = Math.floor(1000 + Math.random() * 9000);
            set("username", `${cleanStr}${randomNum}`);
        }
    }, [form.first_name, form.last_name, form.company_name, usernameEdited]);

    useEffect(() => {
        let interval: NodeJS.Timeout;
        if (step === "OTP" && resendTimer > 0) {
            interval = setInterval(() => {
                setResendTimer((prev) => prev - 1);
            }, 1000);
        }
        return () => clearInterval(interval);
    }, [step, resendTimer]);

    const fullPhone = () => buildFullPhone(form.country_code, form.phone_number);

    const handleRequestOtp = async (e?: React.FormEvent) => {
        if (e) e.preventDefault();

        if (!termsAccepted) {
            toast.error("Please accept the Terms and Conditions to proceed.");
            setShowTerms(true);
            return;
        }
        if (!isValidLocalPhone(form.country_code, form.phone_number)) {
            return toast.error("Enter a valid phone number.");
        }
        if (form.password.length < 8) return toast.error("Password must be at least 8 characters");
        if (form.password !== form.confirm_password) return toast.error("Passwords do not match");

        setLoading(true);
        try {
            await authService.sendWhatsappOtp(fullPhone());
            toast.success("WhatsApp OTP Sent!");
            setStep("OTP");
            setResendTimer(30);
        } catch (err) {
            toast.error(getErrorMessage(err));
        } finally {
            setLoading(false);
        }
    };

    const handleResendOtp = async () => {
        if (resendTimer > 0) return;
        setLoading(true);
        try {
            await authService.sendWhatsappOtp(fullPhone());
            toast.success("OTP Resent successfully!");
            setResendTimer(30);
        } catch (err) {
            toast.error(getErrorMessage(err));
        } finally {
            setLoading(false);
        }
    };

    const handleRegister = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);
        try {
            const phone = fullPhone();
            await authService.verifyOtp(phone, form.otp);

            // ✅ FIXED: Using JS .trim() instead of Python .strip()
            const calculatedFullName = `${form.first_name} ${form.last_name}`.trim();

            await authService.registerSeller({
                requested_role: form.requested_role,
                first_name: form.first_name,
                last_name: form.last_name,
                full_name: calculatedFullName,
                name: calculatedFullName,
                email: form.email,
                phone,
                country: form.country,
                state: form.state,
                district: form.district,
                locality: form.locality,
                gst_no: form.gst_no,
                company_name: form.company_name,
                username: form.username,
                password: form.password,
            });
            toast.success("Registration successful! Pending admin approval.");
            router.push(ROUTES.LOGIN_SELLER);
        } catch (err) {
            toast.error(getErrorMessage(err));
        } finally {
            setLoading(false);
        }
    };

    return (
        <>
            <Card className="border-[var(--color-border)] shadow-2xl w-full max-w-3xl mx-auto my-6">
                <CardHeader className="text-center pb-4 border-b border-[var(--color-border)] mb-4">
                    <CardTitle className="text-2xl font-bold">Seller Registration</CardTitle>
                    <CardDescription>Apply for an authorized seller account on CloudPanel</CardDescription>
                </CardHeader>
                <CardContent>
                    {step === "DETAILS" ? (
                        <form onSubmit={handleRequestOtp} className="space-y-5">

                            {/* Account Role Selector */}
                            <div className="space-y-1.5">
                                <label className="text-xs font-semibold text-[var(--color-foreground)] uppercase tracking-wider">
                                    Account Role *
                                </label>
                                <div className="grid grid-cols-2 gap-3 p-1 bg-[var(--color-muted)]/40 rounded-xl border border-[var(--color-border)]">
                                    <button
                                        type="button"
                                        onClick={() => set("requested_role", "PARTNER")}
                                        className={`flex items-center justify-center gap-2 py-2.5 rounded-lg text-sm font-semibold transition-all ${form.requested_role === "PARTNER"
                                            ? "bg-[var(--color-card)] text-[var(--color-primary)] shadow-sm border border-[var(--color-border)]"
                                            : "text-[var(--color-muted-foreground)] hover:text-[var(--color-foreground)]"
                                            }`}
                                    >
                                        <Briefcase className="h-4 w-4" />
                                        Partner
                                    </button>

                                    <button
                                        type="button"
                                        onClick={() => set("requested_role", "RESELLER")}
                                        className={`flex items-center justify-center gap-2 py-2.5 rounded-lg text-sm font-semibold transition-all ${form.requested_role === "RESELLER"
                                            ? "bg-[var(--color-card)] text-[var(--color-primary)] shadow-sm border border-[var(--color-border)]"
                                            : "text-[var(--color-muted-foreground)] hover:text-[var(--color-foreground)]"
                                            }`}
                                    >
                                        <Handshake className="h-4 w-4" />
                                        Reseller
                                    </button>
                                </div>
                            </div>

                            {/* Section 1: Basic Information */}
                            <div className="space-y-4 pt-2">
                                <h3 className="text-xs font-semibold text-[var(--color-foreground)] uppercase tracking-wider">1. Basic Information</h3>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                    <Input label="First Name" required value={form.first_name} onChange={(e) => set("first_name", e.target.value)} />
                                    <Input label="Last Name" required value={form.last_name} onChange={(e) => set("last_name", e.target.value)} />
                                    <Input label="Email Address" type="email" required value={form.email} onChange={(e) => set("email", e.target.value)} />
                                    <PhoneInput
                                        label="WhatsApp Number" required
                                        countryCode={form.country_code} number={form.phone_number}
                                        onCountryCodeChange={(c) => set("country_code", c)}
                                        onNumberChange={(n) => set("phone_number", n)}
                                        hint="OTP verification code will be sent here"
                                    />
                                    <div className="sm:col-span-2">
                                        <Input label="Organization / Company (Optional)" value={form.company_name} onChange={(e) => set("company_name", e.target.value)} />
                                    </div>
                                </div>
                            </div>

                            {/* Section 2: Location & Tax */}
                            <div className="space-y-4 pt-4 border-t border-[var(--color-border)]">
                                <h3 className="text-xs font-semibold text-[var(--color-foreground)] uppercase tracking-wider">
                                    2. Location & Tax Details
                                </h3>

                                {/* Location Fields - Single clean grid */}
                                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-2 gap-4">
                                    <Input label="Country" required value={form.country} onChange={(e) => set("country", e.target.value)} />
                                    <Input label="State" required value={form.state} onChange={(e) => set("state", e.target.value)} />
                                    <Input label="District" required value={form.district} onChange={(e) => set("district", e.target.value)} />
                                    <Input label="Locality / City" required value={form.locality} onChange={(e) => set("locality", e.target.value)} />
                                </div>

                                {/* GST Field */}
                                <div className="max-w-sm">
                                    <Input label="GST No. (Optional)" value={form.gst_no} onChange={(e) => set("gst_no", e.target.value)} placeholder="e.g. 22AAAAA0000A1Z5" />
                                </div>
                            </div>

                            {/* Section 3: Credentials */}
                            <div className="space-y-4 pt-4 border-t border-[var(--color-border)]">
                                <h3 className="text-xs font-semibold text-[var(--color-foreground)] uppercase tracking-wider">3. Login Credentials</h3>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                    <div className="sm:col-span-2 max-w-sm">
                                        <Input
                                            label="Desired Username"
                                            required
                                            value={form.username}
                                            onChange={(e) => { set("username", e.target.value); setUsernameEdited(true); }}
                                            hint="Auto-generated, but customizable."
                                        />
                                    </div>
                                    <Input label="Password" type="password" required value={form.password} onChange={(e) => set("password", e.target.value)} hint="Min 8 characters" />
                                    <Input label="Confirm Password" type="password" required value={form.confirm_password} onChange={(e) => set("confirm_password", e.target.value)} />
                                </div>
                            </div>

                            {/* Terms Checkbox */}
                            <div className="pt-2">
                                <label className="flex items-start sm:items-center gap-3 cursor-pointer p-3 rounded-lg border border-[var(--color-border)] bg-[var(--color-muted)]/10 hover:bg-[var(--color-muted)]/30 transition-colors">
                                    <div className="relative flex items-center justify-center mt-0.5 sm:mt-0">
                                        <input
                                            type="checkbox"
                                            checked={termsAccepted}
                                            onChange={(e) => e.preventDefault()}
                                            onClick={() => setShowTerms(true)}
                                            className="peer h-5 w-5 appearance-none rounded border border-gray-300 checked:bg-[var(--color-primary)] checked:border-[var(--color-primary)] transition-all"
                                        />
                                        <ShieldCheck className="absolute h-3.5 w-3.5 text-[var(--color-primary-foreground)] opacity-0 peer-checked:opacity-100 pointer-events-none transition-opacity" />
                                    </div>
                                    <span className="text-sm font-medium text-[var(--color-foreground)]" onClick={() => setShowTerms(true)}>
                                        I have read and accept the <span className="text-[var(--color-primary)] hover:underline">Terms and Conditions</span>
                                    </span>
                                </label>
                            </div>

                            <Button type="submit" size="lg" className="w-full text-base" loading={loading} disabled={!termsAccepted}>
                                Verify via WhatsApp OTP
                            </Button>
                        </form>
                    ) : (
                        <form onSubmit={handleRegister} className="space-y-6 max-w-sm mx-auto py-8">
                            <div className="text-center space-y-2">
                                <h3 className="font-bold text-lg">Enter Verification Code</h3>
                                <p className="text-sm text-[var(--color-muted-foreground)]">
                                    We sent a 6-digit code to <br />
                                    <span className="font-bold text-[var(--color-foreground)]">{fullPhone()}</span> via WhatsApp.
                                </p>
                            </div>
                            <Input
                                label="OTP Code" required value={form.otp} onChange={(e) => set("otp", e.target.value)}
                                maxLength={6} className="text-center text-2xl tracking-[0.5em] font-mono h-14"
                            />

                            <div className="flex items-center justify-between text-xs text-[var(--color-muted-foreground)]">
                                <span>Didn't receive code?</span>
                                <button
                                    type="button"
                                    onClick={handleResendOtp}
                                    disabled={resendTimer > 0 || loading}
                                    className="flex items-center gap-1 font-semibold text-[var(--color-primary)] disabled:opacity-50 disabled:cursor-not-allowed hover:underline"
                                >
                                    <RotateCcw className="h-3 w-3" />
                                    {resendTimer > 0 ? `Resend in ${resendTimer}s` : "Resend OTP"}
                                </button>
                            </div>

                            <div className="flex flex-col-reverse sm:flex-row gap-3 pt-4">
                                <Button type="button" variant="outline" className="w-full" onClick={() => setStep("DETAILS")} disabled={loading}>Go Back</Button>
                                <Button type="submit" className="w-full" loading={loading}>Complete Setup</Button>
                            </div>
                        </form>
                    )}

                    <div className="mt-8 pt-6 border-t border-[var(--color-border)] text-center text-sm text-[var(--color-muted-foreground)]">
                        Already a registered seller?{" "}
                        <Link href={ROUTES.LOGIN_SELLER} className="text-[var(--color-primary)] hover:underline font-semibold">
                            Sign in here
                        </Link>
                    </div>
                </CardContent>
            </Card>

            <TermsModal
                isOpen={showTerms}
                onClose={() => setShowTerms(false)}
                onAccept={() => setTermsAccepted(true)}
            />
        </>
    );
}
