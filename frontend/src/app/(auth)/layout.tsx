"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { useTheme } from "next-themes";
import { Activity, ArrowUpRight, Moon, ShieldCheck, Sun } from "lucide-react";

const portals = [
    { label: "Cloud user", href: "/user/login" },
    { label: "Partner", href: "/sellers/login" },
    { label: "Employee", href: "/employee/login" },
    { label: "Admin", href: "/admin/login" },
];

export default function AuthLayout({ children }: { children: React.ReactNode }) {
    const pathname = usePathname();
    const { resolvedTheme, setTheme } = useTheme();
    const [mounted, setMounted] = useState(false);
    const isSellerRegistration = pathname === "/sellers/register";

    useEffect(() => {
        const frame = window.requestAnimationFrame(() => setMounted(true));
        return () => window.cancelAnimationFrame(frame);
    }, []);

    return (
        <main className="relative flex min-h-[100svh] items-center justify-center overflow-x-hidden bg-[var(--color-background)] px-3 py-3 sm:px-6 sm:py-4 lg:px-8">
            <div aria-hidden="true" className="pointer-events-none absolute -left-24 top-1/4 h-72 w-72 rounded-full bg-blue-500/10 blur-3xl" />
            <div aria-hidden="true" className="pointer-events-none absolute -right-20 bottom-0 h-80 w-80 rounded-full bg-indigo-500/10 blur-3xl" />

            <div className="relative grid w-full max-w-6xl overflow-hidden rounded-2xl border border-[var(--color-border)] bg-[var(--color-card)] shadow-2xl shadow-slate-900/10 sm:rounded-3xl lg:min-h-[calc(100svh-2rem)] lg:grid-cols-[0.95fr_1.05fr]">
                <aside className="relative hidden flex-col justify-start overflow-hidden bg-[var(--color-auth-panel)] p-8 text-[var(--color-auth-panel-foreground)] lg:flex xl:p-10">
                    <div aria-hidden="true" className="absolute -right-28 -top-20 h-96 w-96 rounded-full border border-[var(--color-auth-panel-foreground)]/15" />
                    <div aria-hidden="true" className="absolute -right-8 top-8 h-64 w-64 rounded-full border border-[var(--color-auth-panel-foreground)]/15" />
                    <div aria-hidden="true" className="absolute bottom-0 left-0 h-1/2 w-full bg-gradient-to-t from-blue-600/20 to-transparent" />

                    <div className="relative z-10 flex items-center gap-3">
                        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--color-auth-panel-foreground)]/10 ring-1 ring-[var(--color-auth-panel-foreground)]/15">
                            <Image src="/logo.png" alt="NSG CloudPanel" width={27} height={27} className="object-contain" priority />
                        </div>
                        <div>
                            <p className="text-sm font-semibold tracking-wide">NSG CloudPanel</p>
                            <p className="mt-0.5 text-xs text-[var(--color-auth-panel-muted)]">Server operations workspace</p>
                        </div>
                    </div>

                    <div className="relative z-10 mt-12 max-w-lg">
                        <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-[var(--color-auth-panel-foreground)]/20 bg-[var(--color-auth-panel-foreground)]/5 px-3 py-1.5 text-xs font-medium">
                            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                            One workspace for your infrastructure
                        </div>
                        <h2 className="text-4xl font-semibold leading-[1.12] tracking-tight xl:text-[2.75rem]">
                            Clear oversight for every server and account.
                        </h2>
                        <p className="mt-4 max-w-md text-sm leading-6 text-[var(--color-auth-panel-muted)]">
                            Manage access, subscriptions, and server health through a secure, role-aware control panel.
                        </p>

                        <div className="mt-6 space-y-3">
                            <div className="flex items-start gap-3 rounded-xl border border-[var(--color-auth-panel-foreground)]/15 bg-[var(--color-auth-panel-foreground)]/5 p-3.5">
                                <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-blue-300" />
                                <div>
                                    <p className="text-sm font-medium">Role-aware access</p>
                                    <p className="mt-1 text-xs leading-5 text-[var(--color-auth-panel-muted)]">Each account sees the tools and records assigned to its role.</p>
                                </div>
                            </div>
                            <div className="flex items-start gap-3 rounded-xl border border-[var(--color-auth-panel-foreground)]/15 bg-[var(--color-auth-panel-foreground)]/5 p-3.5">
                                <Activity className="mt-0.5 h-5 w-5 shrink-0 text-cyan-300" />
                                <div>
                                    <p className="text-sm font-medium">Live operational view</p>
                                    <p className="mt-1 text-xs leading-5 text-[var(--color-auth-panel-muted)]">Track server status, account changes, and command activity.</p>
                                </div>
                            </div>
                        </div>
                    </div>

                    <p className="relative z-10 mt-auto pt-10 text-xs text-[var(--color-auth-panel-muted)]">© NSG Softwares</p>
                </aside>

                <section className="flex min-w-0 flex-col px-5 py-4 sm:px-9 sm:py-6 lg:px-10 lg:py-6">
                    <div className="flex items-center justify-between gap-4">
                        <div className="flex items-center gap-2.5 lg:hidden">
                            <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--color-border)] bg-[var(--color-muted)]">
                                <Image src="/logo.png" alt="NSG CloudPanel" width={23} height={23} className="object-contain" priority />
                            </div>
                            <span className="text-sm font-semibold text-[var(--color-foreground)]">NSG CloudPanel</span>
                        </div>
                        <span className="hidden items-center gap-1.5 text-xs font-medium text-[var(--color-muted-foreground)] sm:inline-flex">
                            <ShieldCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                            Secure account access
                        </span>
                        <button
                            type="button"
                            onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
                            aria-label={mounted && resolvedTheme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
                            title={mounted && resolvedTheme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
                            className="ml-auto inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--color-border)] bg-[var(--color-card)] text-[var(--color-muted-foreground)] transition-colors hover:bg-[var(--color-muted)] hover:text-[var(--color-foreground)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)]"
                        >
                            {mounted && resolvedTheme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
                        </button>
                    </div>

                    <div className="flex flex-1 items-center justify-center py-5 sm:py-6 lg:py-7">
                        <div className={`w-full ${isSellerRegistration ? "max-w-3xl" : "max-w-md"}`}>{children}</div>
                    </div>

                    <footer className="border-t border-[var(--color-border)] pt-3 sm:pt-4">
                        <div className="flex flex-col items-center justify-between gap-2 text-xs text-[var(--color-muted-foreground)] sm:flex-row">
                            <span>Other sign-in options</span>
                            <nav aria-label="Portal sign in" className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2">
                                {portals.map((portal) => (
                                    <Link key={portal.href} href={portal.href} className="inline-flex items-center gap-1 font-medium text-[var(--color-foreground)] transition-colors hover:text-[var(--color-primary)]">
                                        {portal.label}<ArrowUpRight className="h-3 w-3 opacity-60" />
                                    </Link>
                                ))}
                            </nav>
                        </div>
                    </footer>
                </section>
            </div>
        </main>
    );
}
