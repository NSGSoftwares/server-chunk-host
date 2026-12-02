"use client";

import { useState, useEffect, useRef, useMemo } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/store/authStore";
import { Privilege, PartnerPrivilege, ResellerPrivilege } from "@/lib/privileges";
import { ROUTES } from "@/lib/routes";
import {
    LayoutDashboard, Users, CreditCard, Shield,
    Activity, Terminal, Bell, ClipboardList,
    Settings, Server, LogOut, ChevronRight, ChevronDown,
    Briefcase, UserCog, Handshake, BarChart3,
    ShoppingCart, ShoppingBag, UserCheck2, Ticket,
    Megaphone, DollarSign, Wifi, Mail, Lock,
    AlertTriangle, Database, Cloud, X, ShieldCheck,
    Layers, UserPlus2, Clock, HardDrive,
} from "lucide-react";
import { authService } from "@/lib/api";
import Image from "next/image";

type NavRole = "SUPER_ADMIN" | "EMPLOYEE" | "PARTNER" | "RESELLER" | "CLOUD_USER";

interface NavItem {
    href?: string;
    label: string;
    icon: React.ElementType;
    badge?: string;
    roles?: NavRole[];
    privilege?: string | string[];
    partnerPrivilege?: string | string[];
    resellerPrivilege?: string | string[];
    allowReseller?: boolean;
    children?: NavItem[];
}

const NAV: NavItem[] = [
    { href: ROUTES.DASHBOARD, label: "Dashboard", icon: LayoutDashboard, roles: ["SUPER_ADMIN", "EMPLOYEE", "PARTNER", "RESELLER", "CLOUD_USER"] },
    {
        label: "Accounts",
        icon: UserPlus2,
        roles: ["SUPER_ADMIN", "EMPLOYEE", "PARTNER", "RESELLER"],
        children: [
            {
                href: ROUTES.ACCOUNTS.CREATE,
                label: "Create Account",
                icon: UserPlus2,
                privilege: [Privilege.CREATE_PARTNER, Privilege.CREATE_RESELLER, Privilege.CREATE_EMPLOYEE],
                partnerPrivilege: [PartnerPrivilege.PARTNER_CREATE_RESELLER, PartnerPrivilege.PARTNER_CREATE_EMPLOYEE],
                resellerPrivilege: [ResellerPrivilege.RESELLER_CREATE_EMPLOYEE],
            },
            {
                href: ROUTES.ACCOUNTS.PENDING,
                label: "Pending Accounts",
                icon: Clock,
                privilege: [Privilege.CREATE_PARTNER, Privilege.CREATE_RESELLER, Privilege.APPROVE_SELLER_REGISTRATION],
                partnerPrivilege: [PartnerPrivilege.PARTNER_CREATE_RESELLER, PartnerPrivilege.PARTNER_APPROVE_RESELLER],
            },
            {
                href: ROUTES.SELLERS.PARTNERS,
                label: "Partners",
                icon: Briefcase,
                privilege: [Privilege.VIEW_ALL_PARTNERS, Privilege.VIEW_OWN_PARTNERS],
            },
            {
                href: ROUTES.SELLERS.RESELLERS,
                label: "Resellers",
                icon: Handshake,
                privilege: [Privilege.VIEW_ALL_RESELLERS, Privilege.VIEW_OWN_RESELLERS],
                partnerPrivilege: PartnerPrivilege.PARTNER_VIEW_ALL_RESELLERS
            },
            {
                href: ROUTES.EMPLOYEES,
                label: "Employees",
                icon: UserCog,
                privilege: [Privilege.CREATE_EMPLOYEE, Privilege.VIEW_ALL_EMPLOYEES, Privilege.VIEW_OWN_EMPLOYEES],
                partnerPrivilege: [PartnerPrivilege.PARTNER_CREATE_EMPLOYEE, PartnerPrivilege.PARTNER_VIEW_EMPLOYEES],
                resellerPrivilege: [ResellerPrivilege.RESELLER_CREATE_EMPLOYEE, ResellerPrivilege.RESELLER_VIEW_EMPLOYEES],
            },
        ],
    },
    {
        label: "Subscriptions",
        href: ROUTES.SUBSCRIPTIONS.BASE_USERS,
        icon: CreditCard,
        roles: ["SUPER_ADMIN", "EMPLOYEE", "PARTNER", "RESELLER"],
        children: [
            {
                href: ROUTES.SUBSCRIPTIONS.VM_USERS,
                label: "VM User/Machine",
                icon: Server,
                privilege: Privilege.ASSIGN_VM_SERVER,
                partnerPrivilege: PartnerPrivilege.PARTNER_ASSIGN_VM,
                allowReseller: true,
            },
            {
                href: ROUTES.SUBSCRIPTIONS.RENTAL_USERS,
                label: "Rental Users",
                icon: Cloud,
                privilege: Privilege.ASSIGN_RENTAL_SERVER,
                partnerPrivilege: PartnerPrivilege.PARTNER_ASSIGN_RENTAL,
                allowReseller: true,
            },
        ],
    },
    {
        href: ROUTES.USERS,
        label: "Users",
        icon: Users,
        roles: ["SUPER_ADMIN", "EMPLOYEE", "PARTNER", "RESELLER"],
        privilege: [Privilege.VIEW_ALL_CLOUD_USERS, Privilege.VIEW_OWN_CLOUD_USERS],
        partnerPrivilege: PartnerPrivilege.PARTNER_VIEW_ALL_USERS,
        allowReseller: true,
    },
    {
        href: ROUTES.APPROVE_SELLERS,
        label: "Approve Sellers",
        icon: UserCheck2,
        roles: ["SUPER_ADMIN", "EMPLOYEE", "PARTNER"],
        privilege: Privilege.APPROVE_SELLER_REGISTRATION,
        partnerPrivilege: PartnerPrivilege.PARTNER_APPROVE_RESELLER,
    },
    {
        href: ROUTES.PURCHASE,
        label: "Purchase",
        icon: ShoppingBag,
        roles: ["SUPER_ADMIN", "EMPLOYEE", "PARTNER", "RESELLER"],
        privilege: Privilege.MANAGE_PURCHASES,
        partnerPrivilege: PartnerPrivilege.PARTNER_MANAGE_PURCHASES,
        resellerPrivilege: ResellerPrivilege.RESELLER_MANAGE_PURCHASES,
    },
    {
        href: ROUTES.CART,
        label: "Cart",
        icon: ShoppingCart,
        roles: ["SUPER_ADMIN", "EMPLOYEE", "PARTNER", "RESELLER"],
        privilege: Privilege.MANAGE_PURCHASES,
        partnerPrivilege: PartnerPrivilege.PARTNER_MANAGE_PURCHASES,
        resellerPrivilege: ResellerPrivilege.RESELLER_MANAGE_PURCHASES,
    },
    {
        href: ROUTES.HISTORY,
        label: "History",
        icon: ClipboardList,
        roles: ["SUPER_ADMIN", "EMPLOYEE", "PARTNER", "RESELLER"],
        privilege: Privilege.VIEW_PAYMENT_HISTORY,
        partnerPrivilege: PartnerPrivilege.PARTNER_VIEW_BILLING,
        resellerPrivilege: ResellerPrivilege.RESELLER_VIEW_BILLING,
    },
    {
        label: "Access Control",
        icon: Shield,
        roles: ["SUPER_ADMIN", "EMPLOYEE"],
        privilege: Privilege.MANAGE_PRIVILEGES,
        children: [
            {
                href: ROUTES.ACCESS_CONTROL.PRIVILEGES,
                label: "Manage Privileges",
                icon: ShieldCheck,
                privilege: Privilege.MANAGE_PRIVILEGES,
            },
            {
                href: ROUTES.ACCESS_CONTROL.GROUPS,
                label: "Privilege Groups",
                icon: Layers,
                privilege: Privilege.MANAGE_PRIVILEGES,
            },
        ],
    },
    {
        href: ROUTES.MY_REPORTS,
        label: "My Reports",
        icon: BarChart3,
        roles: ["SUPER_ADMIN", "EMPLOYEE", "PARTNER"],
        privilege: Privilege.VIEW_REPORTS,
        partnerPrivilege: PartnerPrivilege.PARTNER_VIEW_MY_REPORTS,
    },
    {
        href: ROUTES.MONITORING,
        label: "Server Monitoring",
        icon: Activity,
        roles: ["SUPER_ADMIN", "EMPLOYEE"],
        privilege: Privilege.VIEW_SERVER_METRICS,
    },
    {
        href: ROUTES.SERVERS,
        label: "Servers",
        icon: HardDrive,
        roles: ["SUPER_ADMIN", "EMPLOYEE", "PARTNER"],
        privilege: Privilege.VIEW_SERVERS,
        partnerPrivilege: PartnerPrivilege.PARTNER_VIEW_SERVERS,
    },
    {
        href: ROUTES.COMMANDS,
        label: "Agent Commands",
        icon: Terminal,
        roles: ["SUPER_ADMIN", "EMPLOYEE"],
        privilege: Privilege.VIEW_AGENT_COMMANDS,
    },
    {
        href: ROUTES.ALERTS,
        label: "System Alerts",
        icon: Bell,
        roles: ["SUPER_ADMIN", "EMPLOYEE"],
        privilege: Privilege.VIEW_ALERTS,
    },
    {
        href: ROUTES.AUDIT,
        label: "Audit Logs",
        icon: ClipboardList,
        roles: ["SUPER_ADMIN", "EMPLOYEE"],
        privilege: Privilege.VIEW_AUDIT_LOG,
    },
    {
        href: ROUTES.TICKETS,
        label: "Tickets",
        icon: Ticket,
        roles: ["SUPER_ADMIN", "EMPLOYEE", "PARTNER", "RESELLER"],
        privilege: Privilege.VIEW_ALL_TICKETS,
        partnerPrivilege: PartnerPrivilege.PARTNER_MANAGE_TICKETS,
    },
    {
        href: ROUTES.NOTICE_BOARD,
        label: "Notice Board",
        icon: Megaphone,
        roles: ["SUPER_ADMIN", "EMPLOYEE", "PARTNER", "RESELLER"],
        privilege: Privilege.VIEW_NOTICE_BOARD,
        partnerPrivilege: PartnerPrivilege.PARTNER_VIEW_NOTICES,
    },
    {
        label: "Settings",
        icon: Settings,
        roles: ["SUPER_ADMIN", "EMPLOYEE"],
        children: [
            { href: ROUTES.SETTINGS.PRICING, label: "Pricing", icon: DollarSign, privilege: Privilege.MANAGE_PRICING },
            { href: ROUTES.SETTINGS.PAYMENTS, label: "Payments", icon: CreditCard, roles: ["SUPER_ADMIN"] },
            { href: ROUTES.SETTINGS.RENTAL, label: "Rental Config", icon: Terminal, privilege: Privilege.MANAGE_PRICING },
            { href: ROUTES.SETTINGS.WHATSAPP, label: "WhatsApp", icon: Wifi, privilege: Privilege.MANAGE_WHATSAPP_SETTINGS },
            { href: ROUTES.SETTINGS.SMTP, label: "SMTP / Mail", icon: Mail, privilege: Privilege.MANAGE_SMTP_SETTINGS },
            { href: ROUTES.SETTINGS.SECURITY, label: "Security", icon: Lock, privilege: Privilege.MANAGE_SECURITY_SETTINGS },
            { href: ROUTES.SETTINGS.ALERTS_THRESHOLD, label: "Alert Thresholds", icon: AlertTriangle, privilege: [Privilege.MANAGE_THRESHOLDS, Privilege.CONFIGURE_ALERT_CHANNELS] },
            { href: ROUTES.SETTINGS.DATABASE, label: "Database", icon: Database, privilege: [Privilege.MANAGE_DATABASE, Privilege.BACKUP_DATABASE] },
        ],
    },
];

const SIDEBAR_MIN = 208;       // px
const SIDEBAR_MAX = 400;       // px
const SIDEBAR_DEFAULT = 256;   // px (was w-64)
const SIDEBAR_COLLAPSED = 64;  // px (was w-16)
const SIDEBAR_STORAGE_KEY = "cp.sidebar.width";

const clampWidth = (w: number) =>
    Math.min(SIDEBAR_MAX, Math.max(SIDEBAR_MIN, Math.round(w)));

interface SidebarProps {
    collapsed: boolean;
    mobileOpen?: boolean;
    onMobileClose?: () => void;
}

export function Sidebar({ collapsed, mobileOpen = false, onMobileClose }: SidebarProps) {
    const pathname = usePathname();
    const router = useRouter();
    const user = useAuthStore((s) => s.user);
    const can = useAuthStore((s) => s.can);
    const hasRole = useAuthStore((s) => s.hasRole);
    const clearAuth = useAuthStore((s) => s.clearAuth);

    const [openMenus, setOpenMenus] = useState<Set<string>>(new Set());

    // ─── Shortcut Tracking State ───
    const mIsPressed = useRef(false);
    const numBuffer = useRef("");
    const timerRef = useRef<NodeJS.Timeout | null>(null);

    // ─── Resizable width ───
    const asideRef = useRef<HTMLElement>(null);
    const widthRef = useRef(SIDEBAR_DEFAULT);
    const [width, setWidth] = useState(SIDEBAR_DEFAULT);

    useEffect(() => {
        document.documentElement.style.setProperty(
            "--dashboard-sidebar-width",
            `${collapsed ? SIDEBAR_COLLAPSED : width}px`,
        );
    }, [collapsed, width]);

    // Restore the saved width after mount (SSR renders the default first).
    useEffect(() => {
        const frame = window.requestAnimationFrame(() => {
            let saved = NaN;
            try { saved = Number(localStorage.getItem(SIDEBAR_STORAGE_KEY)); } catch { /* ignore */ }
            if (!Number.isFinite(saved) || saved <= 0) return;

            const w = clampWidth(saved);
            const el = asideRef.current;
            if (el) el.style.transition = "none"; // apply instantly, no slide on page load
            widthRef.current = w;
            setWidth(w);
            window.setTimeout(() => { if (el) el.style.transition = ""; }, 80);
        });
        return () => window.cancelAnimationFrame(frame);
    }, []);

    // Never leave the drag cursor stuck if the sidebar unmounts mid-drag.
    useEffect(() => () => {
        document.body.style.cursor = "";
        document.body.style.userSelect = "";
    }, []);

    const commitWidth = (next: number) => {
        const w = clampWidth(next);
        widthRef.current = w;
        setWidth(w);
        try { localStorage.setItem(SIDEBAR_STORAGE_KEY, String(w)); } catch { /* ignore */ }
    };

    const startResize = (e: React.PointerEvent<HTMLDivElement>) => {
        if (e.button !== 0) return;
        const aside = asideRef.current;
        if (!aside) return;
        e.preventDefault();

        const handle = e.currentTarget;
        handle.setPointerCapture(e.pointerId);
        const left = aside.getBoundingClientRect().left;

        aside.style.transition = "none";
        document.body.style.cursor = "col-resize";
        document.body.style.userSelect = "none";

        const onMove = (ev: PointerEvent) => {
            const w = clampWidth(ev.clientX - left);
            widthRef.current = w;
            aside.style.width = `${w}px`; // direct DOM write = no re-render per move
            document.documentElement.style.setProperty("--dashboard-sidebar-width", `${w}px`);
        };
        const onEnd = () => {
            handle.removeEventListener("pointermove", onMove);
            handle.removeEventListener("pointerup", onEnd);
            handle.removeEventListener("pointercancel", onEnd);
            aside.style.transition = "";
            document.body.style.cursor = "";
            document.body.style.userSelect = "";
            commitWidth(widthRef.current);
        };
        handle.addEventListener("pointermove", onMove);
        handle.addEventListener("pointerup", onEnd);
        handle.addEventListener("pointercancel", onEnd);
    };

    const onHandleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
        const step = e.shiftKey ? 48 : 16;
        if (e.key === "ArrowLeft") commitWidth(widthRef.current - step);
        else if (e.key === "ArrowRight") commitWidth(widthRef.current + step);
        else return;
        e.preventDefault();
    };

    // Auto-close mobile menu on route change
    useEffect(() => {
        onMobileClose?.();
    }, [pathname]); // eslint-disable-line react-hooks/exhaustive-deps

    // Prevent body scroll when mobile menu is open
    useEffect(() => {
        document.body.style.overflow = mobileOpen ? "hidden" : "";
        return () => {
            document.body.style.overflow = "";
        };
    }, [mobileOpen]);

    const asArray = (v?: string | string[]): string[] =>
        !v ? [] : Array.isArray(v) ? v : [v];

    const visibleNav = useMemo(() => {
        const canSee = (item: NavItem): boolean => {
            if (user?.role === "SUPER_ADMIN") return true;
            if (item.href === ROUTES.TICKETS) return true;
            if (item.roles && !hasRole(...item.roles)) return false;
            if (user?.role === "CLOUD_USER") return item.href === ROUTES.DASHBOARD;
            if (item.children && item.children.length > 0) return item.children.some(canSee);
            if (user?.role === "EMPLOYEE") {
                const empType = user.employer_type ?? "SYSTEM";
                if (empType === "SYSTEM") {
                    const privs = asArray(item.privilege);
                    if (privs.length > 0) return privs.some((p) => can(p));
                    return !item.roles || hasRole("EMPLOYEE");
                }
                if (empType === "PARTNER") {
                    const pPrivs = asArray(item.partnerPrivilege);
                    if (pPrivs.length > 0) return pPrivs.some((p) => can(p));
                    if (asArray(item.privilege).length > 0 && pPrivs.length === 0) return false;
                    return item.href === ROUTES.DASHBOARD;
                }
                if (empType === "RESELLER") {
                    const rPrivs = asArray(item.resellerPrivilege);
                    if (rPrivs.length > 0) return rPrivs.some((p) => can(p));
                    return item.href === ROUTES.DASHBOARD || Boolean(item.allowReseller);
                }
                return false;
            }
            if (user?.role === "PARTNER") {
                const pPrivs = asArray(item.partnerPrivilege);
                if (pPrivs.length > 0) return pPrivs.some((p) => can(p));
                if (asArray(item.privilege).length > 0 && pPrivs.length === 0) return false;
                return true;
            }
            if (user?.role === "RESELLER") {
                const rPrivs = asArray(item.resellerPrivilege);
                if (rPrivs.length > 0) return rPrivs.some((p) => can(p));
                return item.href === ROUTES.DASHBOARD || Boolean(item.allowReseller);
            }
            return false;
        };

        return NAV.filter(canSee)
            .map((item) => ({ ...item, children: item.children?.filter(canSee) }))
            .filter((i) => !i.children || i.children.length > 0 || i.href);
    }, [user, hasRole, can]);

    function toggleMenu(label: string) {
        setOpenMenus((prev) => {
            const next = new Set(prev);
            if (next.has(label)) next.delete(label);
            else next.add(label);
            return next;
        });
    }

    // Auto-open parent menus if current URL matches a child route
    useEffect(() => {
        const frame = window.requestAnimationFrame(() => setOpenMenus((prev) => {
            const next = new Set(prev);
            let hasChanges = false;
            visibleNav.forEach((item) => {
                if (item.children && item.children.length > 0) {
                    const isActive =
                        (item.href && (pathname === item.href || pathname.startsWith(`${item.href}/`))) ||
                        item.children.some((c) => c.href && (pathname === c.href || pathname.startsWith(`${c.href}/`)));

                    if (isActive && !next.has(item.label)) {
                        next.add(item.label);
                        hasChanges = true;
                    }
                }
            });
            return hasChanges ? next : prev;
        }));
        return () => window.cancelAnimationFrame(frame);
    }, [pathname, visibleNav]);


    // ─── Keyboard Shortcut Listener (M + Number) ───
    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            // Safe guard against undefined e or e.key
            if (!e || !e.key) return;

            const targetTag = (e.target as HTMLElement)?.tagName;
            if (['INPUT', 'TEXTAREA', 'SELECT'].includes(targetTag)) return;

            if (e.key.toLowerCase() === 'm') {
                mIsPressed.current = true;
                return;
            }

            if (mIsPressed.current && /^[0-9]$/.test(e.key)) {
                e.preventDefault();
                numBuffer.current += e.key;

                if (timerRef.current) clearTimeout(timerRef.current);

                timerRef.current = setTimeout(() => {
                    const index = parseInt(numBuffer.current, 10) - 1;
                    numBuffer.current = "";

                    if (index >= 0 && index < visibleNav.length) {
                        const target = visibleNav[index];
                        const href = target.href || (target.children && target.children[0]?.href);

                        if (href) {
                            router.push(href);
                            if (mobileOpen) onMobileClose?.();
                        } else {
                            toggleMenu(target.label);
                        }
                    }
                }, 350);
            }
        };

        const handleKeyUp = (e: KeyboardEvent) => {
            // 👇 Safe optional chaining fixes the crash
            if (e?.key?.toLowerCase() === 'm') {
                mIsPressed.current = false;
                numBuffer.current = "";
            }
        };

        const handleBlur = () => {
            mIsPressed.current = false;
            numBuffer.current = "";
        };

        window.addEventListener("keydown", handleKeyDown);
        window.addEventListener("keyup", handleKeyUp);
        window.addEventListener("blur", handleBlur);

        return () => {
            window.removeEventListener("keydown", handleKeyDown);
            window.removeEventListener("keyup", handleKeyUp);
            window.removeEventListener("blur", handleBlur);
            if (timerRef.current) clearTimeout(timerRef.current);
        };
    }, [visibleNav, router, mobileOpen, onMobileClose]);

    const handleLogout = async () => {
        const role = user?.role;
        const empType = user?.employer_type;
        let targetLogin: string = ROUTES.LOGIN_USER;
        if (role === "SUPER_ADMIN") {
            targetLogin = ROUTES.LOGIN_ADMIN;
        } else if (role === "EMPLOYEE" && (!empType || empType === "SYSTEM")) {
            targetLogin = ROUTES.LOGIN_EMPLOYEE;
        } else if (role === "PARTNER" || role === "RESELLER" || role === "EMPLOYEE") {
            targetLogin = ROUTES.LOGIN_SELLER;
        }

        try {
            const refresh = useAuthStore.getState().refreshToken;
            if (refresh) await authService.logout(refresh);
        } catch {
            /* ignore */
        }
        clearAuth();
        window.location.href = targetLogin;
    };

    const sidebarContent = (
        <>
            {/* Logo */}
            <div
                className={cn(
                    "flex h-16 items-center border-b border-sidebar-border px-4 shrink-0",
                    collapsed && !mobileOpen ? "justify-center" : "gap-3"
                )}
            >
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-secondary shadow-sm">
                    <Image
                        src="/logo.png"
                        alt="NSG CloudPanel"
                        width={15}
                        height={15}
                        className="object-contain"
                        priority
                    />
                </div>
                {(!collapsed || mobileOpen) && (
                    <div className="flex-1 min-w-0">
                        <p className="text-sm font-bold leading-none text-sidebar-active-fg">
                            NSG CloudPanel
                        </p>
                        <p className="text-[10px] leading-none mt-0.5 text-sidebar-fg opacity-60">
                            {user?.role?.replace("_", " ")}
                        </p>
                    </div>
                )}
                {mobileOpen && (
                    <button
                        type="button"
                        onClick={onMobileClose}
                        className="ml-auto rounded-lg p-1.5 text-sidebar-fg hover:bg-sidebar-hover lg:hidden"
                    >
                        <X className="h-5 w-5" />
                    </button>
                )}
            </div>

            {/* Navigation */}
            <nav className="sidebar-nav-scroll flex-1 overflow-y-auto py-3 px-2 space-y-0.5">
                {visibleNav.map((item) => {
                    if (item.children && item.children.length > 0) {
                        const isOpen = openMenus.has(item.label);
                        const isActive =
                            (item.href && (pathname === item.href || pathname.startsWith(`${item.href}/`))) ||
                            item.children.some(
                                (c) => c.href && (pathname === c.href || pathname.startsWith(`${c.href}/`))
                            );

                        return (
                            <div key={item.label} className="space-y-0.5">
                                {item.href ? (
                                    <Link
                                        href={item.href}
                                        onClick={() => {
                                            if (!collapsed || mobileOpen) {
                                                setOpenMenus((prev) => new Set(prev).add(item.label));
                                            }
                                            onMobileClose?.();
                                        }}
                                        title={collapsed && !mobileOpen ? item.label : undefined}
                                        className={cn(
                                            "group flex w-full items-center rounded-lg px-2.5 py-2.5 text-sm font-medium transition-colors duration-200",
                                            collapsed && !mobileOpen ? "justify-center" : "gap-3",
                                            isActive
                                                ? "bg-sidebar-active text-sidebar-active-fg shadow-sm"
                                                : "text-sidebar-fg hover:bg-sidebar-hover hover:text-sidebar-active-fg"
                                        )}
                                    >
                                        <item.icon className="h-4 w-4 shrink-0" />
                                        {(!collapsed || mobileOpen) && (
                                            <>
                                                <span className="flex-1 text-left">{item.label}</span>
                                                <span
                                                    role="button"
                                                    tabIndex={0}
                                                    onClick={(e) => {
                                                        e.preventDefault();
                                                        e.stopPropagation();
                                                        toggleMenu(item.label);
                                                    }}
                                                    className="p-1 rounded hover:bg-sidebar-hover text-sidebar-fg transition-colors inline-flex items-center"
                                                >
                                                    {isOpen ? (
                                                        <ChevronDown className="h-3.5 w-3.5 opacity-60" />
                                                    ) : (
                                                        <ChevronRight className="h-3.5 w-3.5 opacity-60" />
                                                    )}
                                                </span>
                                            </>
                                        )}
                                    </Link>
                                ) : (
                                    <button
                                        type="button"
                                        onClick={() => (!collapsed || mobileOpen) && toggleMenu(item.label)}
                                        title={collapsed && !mobileOpen ? item.label : undefined}
                                        className={cn(
                                            "group flex w-full items-center rounded-lg px-2.5 py-2.5 text-sm font-medium transition-colors duration-200",
                                            collapsed && !mobileOpen ? "justify-center" : "gap-3",
                                            isActive
                                                ? "bg-sidebar-active text-sidebar-active-fg shadow-sm"
                                                : "text-sidebar-fg hover:bg-sidebar-hover hover:text-sidebar-active-fg"
                                        )}
                                    >
                                        <item.icon className="h-4 w-4 shrink-0" />
                                        {(!collapsed || mobileOpen) && (
                                            <>
                                                <span className="flex-1 text-left">{item.label}</span>
                                                <span className="p-1 rounded text-sidebar-fg inline-flex items-center">
                                                    {isOpen ? (
                                                        <ChevronDown className="h-3.5 w-3.5 opacity-60" />
                                                    ) : (
                                                        <ChevronRight className="h-3.5 w-3.5 opacity-60" />
                                                    )}
                                                </span>
                                            </>
                                        )}
                                    </button>
                                )}

                                {(!collapsed || mobileOpen) && isOpen && (
                                    <div className="ml-4 border-l border-sidebar-border pl-2 space-y-0.5 mt-0.5">
                                        {item.children.map((child) => {
                                            if (!child.href) return null;
                                            const active =
                                                pathname === child.href || pathname.startsWith(`${child.href}/`);
                                            return (
                                                <Link
                                                    key={child.href}
                                                    href={child.href}
                                                    onClick={onMobileClose}
                                                    className={cn(
                                                        "flex items-center gap-3 rounded-md px-2.5 py-2 text-xs font-medium transition-colors duration-200",
                                                        active
                                                            ? "bg-sidebar-active text-sidebar-active-fg"
                                                            : "text-sidebar-fg hover:bg-sidebar-hover hover:text-sidebar-active-fg"
                                                    )}
                                                >
                                                    <child.icon className="h-3.5 w-3.5" />
                                                    <span>{child.label}</span>
                                                </Link>
                                            );
                                        })}
                                    </div>
                                )}
                            </div>
                        );
                    }

                    if (!item.href) return null;
                    const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
                    return (
                        <Link
                            key={item.href}
                            href={item.href}
                            onClick={onMobileClose}
                            title={collapsed && !mobileOpen ? item.label : undefined}
                            className={cn(
                                "group flex items-center rounded-lg px-2.5 py-2.5 text-sm font-medium transition-colors duration-200",
                                collapsed && !mobileOpen ? "justify-center" : "gap-3",
                                active
                                    ? "bg-sidebar-active text-sidebar-active-fg shadow-sm"
                                    : "text-sidebar-fg hover:bg-sidebar-hover hover:text-sidebar-active-fg"
                            )}
                        >
                            <item.icon className="h-4 w-4 shrink-0" />
                            {(!collapsed || mobileOpen) && (
                                <>
                                    <span className="flex-1">{item.label}</span>
                                    {item.badge && (
                                        <span className="rounded-full bg-red-500 px-1.5 py-px text-[10px] font-bold text-white">
                                            {item.badge}
                                        </span>
                                    )}
                                    {active && <ChevronRight className="h-3.5 w-3.5 opacity-60" />}
                                </>
                            )}
                        </Link>
                    );
                })}
            </nav>

            {/* User + Logout */}
            <div className="border-t border-sidebar-border p-2 shrink-0">
                {(!collapsed || mobileOpen) && user && (
                    <div className="mb-1 flex items-center gap-2 rounded-lg px-2.5 py-2">
                        <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary text-[11px] font-bold text-primary-foreground">
                            {user.username.charAt(0).toUpperCase()}
                        </div>
                        <div className="flex-1 min-w-0">
                            <p className="truncate text-xs font-medium text-sidebar-active-fg">
                                {user.username}
                            </p>
                            <p className="truncate text-[10px] text-sidebar-fg opacity-60">{user.role?.replace("_", " ")}</p>
                        </div>
                    </div>
                )}
                <button
                    type="button"
                    onClick={handleLogout}
                    title={collapsed && !mobileOpen ? "Logout" : undefined}
                    className={cn(
                        "flex w-full items-center rounded-lg px-2.5 py-2 text-sm transition-colors duration-200",
                        "text-sidebar-fg hover:bg-red-500/10 hover:text-red-400",
                        collapsed && !mobileOpen ? "justify-center" : "gap-3"
                    )}
                >
                    <LogOut className="h-4 w-4 shrink-0" />
                    {(!collapsed || mobileOpen) && <span>Logout</span>}
                </button>
            </div>
        </>
    );

    return (
        <>
            {/* Desktop sidebar */}
            <aside
                ref={asideRef}
                style={{ width: collapsed ? SIDEBAR_COLLAPSED : width }}
                className={cn(
                    "relative hidden lg:flex h-dvh flex-col border-r shrink-0 transition-[width] duration-300 select-none",
                    "bg-sidebar-bg border-sidebar-border"
                )}
            >
                {sidebarContent}

                {/* Drag handle (hidden while collapsed) */}
                {!collapsed && (
                    <div
                        role="separator"
                        aria-orientation="vertical"
                        aria-label="Resize sidebar"
                        aria-valuenow={width}
                        aria-valuemin={SIDEBAR_MIN}
                        aria-valuemax={SIDEBAR_MAX}
                        tabIndex={0}
                        title="Drag to resize · double-click to reset"
                        onPointerDown={startResize}
                        onDoubleClick={() => commitWidth(SIDEBAR_DEFAULT)}
                        onKeyDown={onHandleKeyDown}
                        className="absolute inset-y-0 left-full z-30 w-1.5 cursor-col-resize touch-none select-none outline-none transition-colors hover:bg-primary/30 focus-visible:bg-primary/40 active:bg-primary/50"
                    />
                )}
            </aside>

            {/* Mobile overlay */}
            <div
                className={cn(
                    "fixed inset-0 z-50 lg:hidden transition-opacity duration-300",
                    mobileOpen ? "opacity-100 pointer-events-auto" : "opacity-0 pointer-events-none"
                )}
            >
                <div
                    className="absolute inset-0 bg-sidebar-bg-blur/80 backdrop-blur-sm"
                    onClick={onMobileClose}
                />
                <aside
                    className={cn(
                        "absolute left-0 top-0 bottom-0 flex w-72 max-w-[85vw] flex-col border-r select-none",
                        "bg-sidebar-bg border-sidebar-border shadow-2xl",
                        "transition-transform duration-300 ease-out",
                        mobileOpen ? "translate-x-0" : "-translate-x-full"
                    )}
                >
                    {sidebarContent}
                </aside>
            </div>
        </>
    );
}
