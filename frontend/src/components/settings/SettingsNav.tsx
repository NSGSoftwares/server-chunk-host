"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { DollarSign, MessageSquare, Mail, Shield, Bell, Database, Cloud, CreditCard } from "lucide-react";
import { ROUTES } from "@/lib/routes";
import { Privilege } from "@/lib/privileges";
import { useAuthStore } from "@/store/authStore";

const TABS = [
    { href: ROUTES.SETTINGS.PRICING, label: "Pricing", icon: DollarSign, privilege: Privilege.MANAGE_PRICING },
    { href: ROUTES.SETTINGS.PAYMENTS, label: "Payments", icon: CreditCard, superAdminOnly: true },
    { href: ROUTES.SETTINGS.RENTAL, label: "Rental Config", icon: Cloud, privilege: Privilege.MANAGE_PRICING },
    { href: ROUTES.SETTINGS.WHATSAPP, label: "WhatsApp", icon: MessageSquare, privilege: Privilege.MANAGE_WHATSAPP_SETTINGS },
    { href: ROUTES.SETTINGS.SMTP, label: "SMTP / Mail", icon: Mail, privilege: Privilege.MANAGE_SMTP_SETTINGS },
    { href: ROUTES.SETTINGS.SECURITY, label: "Security", icon: Shield, privilege: Privilege.MANAGE_SECURITY_SETTINGS },
    { href: ROUTES.SETTINGS.ALERTS_THRESHOLD, label: "Alert Thresholds", icon: Bell, privilege: [Privilege.MANAGE_THRESHOLDS, Privilege.CONFIGURE_ALERT_CHANNELS] },
    { href: ROUTES.SETTINGS.DATABASE, label: "Database", icon: Database, privilege: [Privilege.MANAGE_DATABASE, Privilege.BACKUP_DATABASE] },
];

export function SettingsNav() {
    const pathname = usePathname();
    const user = useAuthStore((s) => s.user);
    const can = useAuthStore((s) => s.can);
    const visibleTabs = TABS.filter((tab) => {
        if ("superAdminOnly" in tab && tab.superAdminOnly) return user?.role === "SUPER_ADMIN";
        const privileges = Array.isArray(tab.privilege) ? tab.privilege : tab.privilege ? [tab.privilege] : [];
        return user?.role === "SUPER_ADMIN" ||
            (user?.role === "EMPLOYEE" && (user.employer_type ?? "SYSTEM") === "SYSTEM" && privileges.some(can));
    });

    return (
        <div className="flex border-b border-[var(--color-border)] overflow-x-auto gap-1">
            {visibleTabs.map(({ href, label, icon: Icon }) => {
                const active = pathname === href;
                return (
                    <Link
                        key={href}
                        href={href}
                        className={[
                            "inline-flex items-center gap-2 rounded-t-lg px-4 py-2.5 text-sm font-medium border-b-2 transition-colors whitespace-nowrap",
                            active
                                ? "border-[var(--color-primary)] bg-[var(--color-accent)] text-[var(--color-primary)]"
                                : "border-transparent text-[var(--color-muted-foreground)] hover:bg-[var(--color-muted)] hover:text-[var(--color-primary)]",
                        ].join(" ")}
                    >
                        <Icon className="h-4 w-4" />
                        {label}
                    </Link>
                );
            })}
        </div>
    );
}
