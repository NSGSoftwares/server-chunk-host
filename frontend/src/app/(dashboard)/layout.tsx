"use client";

import { useState } from "react";
import { Sidebar } from "@/components/layout/Sidebar";
import { TopBar } from "@/components/layout/TopBar";
import { AuthGuard } from "@/components/rbac/AuthGuard";

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
    const [collapsed, setCollapsed] = useState(false);
    const [mobileOpen, setMobileOpen] = useState(false);

    const handleToggle = () => {
        if (typeof window !== "undefined" && window.innerWidth >= 1024) {
            setCollapsed((p) => !p);
        } else {
            setMobileOpen(true);
        }
    };

    return (
        <AuthGuard>
            <div
                className="flex h-dvh min-h-0 overflow-hidden"
                style={{ backgroundColor: "var(--color-background)" }}
            >
                <Sidebar
                    collapsed={collapsed}
                    mobileOpen={mobileOpen}
                    onMobileClose={() => setMobileOpen(false)}
                />

                <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
                    <TopBar onToggle={handleToggle} />
                    <main className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-3 sm:p-5 lg:p-6">
                        <div className="mx-auto w-full max-w-[1440px] animate-fade-in">
                            {children}
                        </div>
                    </main>
                </div>
            </div>
        </AuthGuard>
    );
}
