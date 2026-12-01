"use client";

import { useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import {
    Card, CardContent, CardHeader, CardTitle, CardDescription,
} from "@/components/ui/Card";
import {
    PhoneInput,
    buildFullPhone,
    isValidLocalPhone,
} from "@/components/ui/PhoneInput";
import { authService, getErrorMessage } from "@/lib/api";
import { toast } from "sonner";
import { ROUTES } from "@/lib/routes";
import { KeyRound } from "lucide-react";

type Method = "OTP" | "OLD_PASSWORD";
type Step = "VERIFY" | "NEW_PASSWORD";

export default function ForgotPasswordPage() {
    const [method, setMethod] = useState<Method>("OTP");
    const [step, setStep] = useState<Step>("VERIFY");
    const [loading, setLoading] = useState(false);

    const [form, setForm] = useState({
        username: "",
        country_code: "+91",
        phone_number: "",
        otp: "",
        old_password: "",
        new_password: "",
        confirm_password: "",
    });

    const set = (k: keyof typeof form, v: string) =>
        setForm((p) => ({ ...p, [k]: v }));

    const fullPhone = () => buildFullPhone(form.country_code, form.phone_number);

    const handleSendOtp = async (e: React.FormEvent) => {
        e.preventDefault();

        if (!form.username.trim()) {
            toast.error("Username is required");
            return;
        }
        if (!isValidLocalPhone(form.country_code, form.phone_number)) {
            toast.error(
                form.country_code === "+91"
                    ? "Enter a valid 10-digit Indian mobile number"
                    : "Enter a valid WhatsApp number"
            );
            return;
        }

        setLoading(true);
        try {
            await authService.sendWhatsappOtp(fullPhone());
            toast.success("OTP sent to WhatsApp");
            setStep("NEW_PASSWORD");
        } catch (err) {
            toast.error(getErrorMessage(err));
        } finally {
            setLoading(false);
        }
    };

    const handleVerifyOldPassword = (e: React.FormEvent) => {
        e.preventDefault();
        if (!form.username.trim() || !form.old_password) {
            toast.error("Username and old password are required");
            return;
        }
        setStep("NEW_PASSWORD");
    };

    const handleResetPassword = async (e: React.FormEvent) => {
        e.preventDefault();

        if (form.new_password.length < 8) {
            toast.error("Password must be at least 8 characters");
            return;
        }
        if (form.new_password !== form.confirm_password) {
            toast.error("Passwords do not match");
            return;
        }
        if (method === "OTP" && !form.otp.trim()) {
            toast.error("Enter the WhatsApp OTP");
            return;
        }

        setLoading(true);
        try {
            await authService.resetPasswordWithOtp({
                method,
                username: form.username.trim(),
                phone: method === "OTP" ? fullPhone() : undefined,
                otp: form.otp.trim(),
                old_password: form.old_password,
                new_password: form.new_password,
            });
            toast.success("Password updated successfully");
            window.location.href = ROUTES.LOGIN_USER;
        } catch (err) {
            toast.error(getErrorMessage(err));
        } finally {
            setLoading(false);
        }
    };

    const switchMethod = (m: Method) => {
        setMethod(m);
        setStep("VERIFY");
        setForm((p) => ({
            ...p,
            otp: "",
            old_password: "",
            new_password: "",
            confirm_password: "",
        }));
    };

    return (
        <Card className="border-[var(--color-border)] shadow-xl w-full max-w-md mx-auto">
            <CardHeader className="text-center pb-2">
                <div className="flex justify-center mb-1">
                    <KeyRound className="h-6 w-6 text-[var(--color-primary)]" />
                </div>
                <CardTitle className="text-xl">Reset Password</CardTitle>
                <CardDescription>
                    Verify identity with WhatsApp OTP or your old password
                </CardDescription>
            </CardHeader>

            <CardContent>
                <div className="flex rounded-lg border border-[var(--color-border)] p-1 mb-4 bg-[var(--color-muted)]">
                    <button
                        type="button"
                        onClick={() => switchMethod("OTP")}
                        className={`flex-1 text-xs py-1.5 font-medium rounded-md transition-colors ${method === "OTP"
                            ? "bg-[var(--color-card)] text-[var(--color-foreground)] shadow-sm"
                            : "text-[var(--color-muted-foreground)]"
                            }`}
                    >
                        WhatsApp OTP
                    </button>
                    <button
                        type="button"
                        onClick={() => switchMethod("OLD_PASSWORD")}
                        className={`flex-1 text-xs py-1.5 font-medium rounded-md transition-colors ${method === "OLD_PASSWORD"
                            ? "bg-[var(--color-card)] text-[var(--color-foreground)] shadow-sm"
                            : "text-[var(--color-muted-foreground)]"
                            }`}
                    >
                        Old Password
                    </button>
                </div>

                {step === "VERIFY" ? (
                    method === "OTP" ? (
                        <form onSubmit={handleSendOtp} className="space-y-4">
                            <Input
                                label="Username"
                                required
                                value={form.username}
                                onChange={(e) => set("username", e.target.value)}
                            />
                            <PhoneInput
                                label="WhatsApp Phone Number"
                                required
                                countryCode={form.country_code}
                                number={form.phone_number}
                                onCountryCodeChange={(code) => set("country_code", code)}
                                onNumberChange={(n) => set("phone_number", n)}
                                hint="Default country: India (+91)"
                            />
                            <Button type="submit" className="w-full" loading={loading}>
                                Send WhatsApp OTP
                            </Button>
                        </form>
                    ) : (
                        <form onSubmit={handleVerifyOldPassword} className="space-y-4">
                            <Input
                                label="Username"
                                required
                                value={form.username}
                                onChange={(e) => set("username", e.target.value)}
                            />
                            <Input
                                label="Current (Old) Password"
                                type="password"
                                required
                                value={form.old_password}
                                onChange={(e) => set("old_password", e.target.value)}
                            />
                            <Button type="submit" className="w-full">
                                Continue
                            </Button>
                        </form>
                    )
                ) : (
                    <form onSubmit={handleResetPassword} className="space-y-4">
                        {method === "OTP" && (
                            <>
                                <p className="text-center text-xs text-[var(--color-muted-foreground)]">
                                    OTP sent to{" "}
                                    <span className="font-semibold text-[var(--color-foreground)]">
                                        {fullPhone()}
                                    </span>
                                </p>
                                <Input
                                    label="Enter WhatsApp OTP"
                                    required
                                    value={form.otp}
                                    onChange={(e) => set("otp", e.target.value)}
                                    maxLength={6}
                                    className="text-center text-lg font-mono tracking-widest"
                                />
                            </>
                        )}

                        <Input
                            label="New Password"
                            type="password"
                            required
                            value={form.new_password}
                            onChange={(e) => set("new_password", e.target.value)}
                            hint="Minimum 8 characters"
                        />
                        <Input
                            label="Confirm New Password"
                            type="password"
                            required
                            value={form.confirm_password}
                            onChange={(e) => set("confirm_password", e.target.value)}
                        />

                        <div className="flex gap-2">
                            <Button
                                type="button"
                                variant="outline"
                                className="w-full"
                                disabled={loading}
                                onClick={() => setStep("VERIFY")}
                            >
                                Back
                            </Button>
                            <Button type="submit" className="w-full" loading={loading}>
                                Save Password
                            </Button>
                        </div>
                    </form>
                )}

                <div className="mt-6 text-center text-sm text-[var(--color-muted-foreground)]">
                    Remembered your password?{" "}
                    <Link
                        href={ROUTES.LOGIN_USER}
                        className="text-[var(--color-primary)] hover:underline font-medium"
                    >
                        Back to Login
                    </Link>
                </div>
            </CardContent>
        </Card>
    );
}