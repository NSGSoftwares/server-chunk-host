// src/lib/routes.ts

export const ROUTES = {
    // ─── Core ─────────────────────────────────────────────
    DASHBOARD: "/dashboard",

    SERVERS: "/servers",
    SERVERS_DETAIL: (id: string) => `/servers/${id}`,
    SERVERS_EDIT: (id: string) => `/servers/${id}/edit`,
    SERVERS_REGISTER: "/servers/register",

    // ─── Admin & Employee accounts ────────────────────────
    EMPLOYEES: "/employees",
    EMPLOYEES_DETAIL: (id: string) => `/employees/${id}`,
    EMPLOYEES_EDIT: (id: string) => `/employees/${id}/edit`,
    EMPLOYEES_CREATE: "/employees/create",
    EMPLOYEES_PRIVILEGES: (id: string) => `/employees/${id}/privileges`,

    /** Unified master account creation (Employee / Partner / Reseller) */
    ACCOUNTS: {
        CREATE: "/accounts/create",
        PENDING: "/accounts/pending",
    },

    // ─── Sellers (list / detail only; create via ACCOUNTS.CREATE) ──
    SELLERS: {
        PARTNERS: "/partners",
        RESELLERS: "/resellers",
    },

    // ─── Cloud users & subscriptions ──────────────────────
    USERS: "/users",
    SUBSCRIPTIONS: {
        BASE_USERS:"/subscriptions",
        VM_USERS: "/subscriptions/vm-users",
        VM_ASSIGN: "/subscriptions/vm-users/assign",
        RENTAL_USERS: "/subscriptions/rental-users",
        RENTAL_ASSIGN: "/subscriptions/rental-users/assign",
    },

    // ─── Approvals ────────────────────────────────────────
    APPROVE_SELLERS: "/approve-sellers",

    // ─── Commerce ─────────────────────────────────────────
    PURCHASE: "/purchase",
    CART: "/cart",
    HISTORY: "/history",
    PAYMENT: "/payment",

    // ─── Access control ───────────────────────────────────
    ACCESS_CONTROL: {
        /** Root redirects → PRIVILEGES */
        ROOT: "/access-control",
        PRIVILEGES: "/access-control/privileges",
        GROUPS: "/access-control/groups",
    },

    // ─── Ops ──────────────────────────────────────────────
    MONITORING: "/monitoring",
    COMMANDS: "/commands",
    ALERTS: "/alerts",
    AUDIT: "/audit",
    TICKETS: "/tickets",
    NOTICE_BOARD: "/notice-board",
    MY_REPORTS: "/reports",

    // ─── Settings ─────────────────────────────────────────
    SETTINGS: {
        BASE: "/settings",
        PRICING: "/settings/pricing",
        PAYMENTS: "/settings/payments",
        WHATSAPP: "/settings/whatsapp",
        SMTP: "/settings/smtp",
        SECURITY: "/settings/security",
        ALERTS_THRESHOLD: "/settings/alerts",
        DATABASE: "/settings/database",
        RENTAL: "/settings/rental",
    },

    // ─── Auth (public) ────────────────────────────────────
    LOGIN_ADMIN: "/admin/login",
    LOGIN_EMPLOYEE: "/employee/login",
    LOGIN_SELLER: "/sellers/login",
    LOGIN_USER: "/user/login",
    // REGISTER_USER intentionally omitted — Cloud User self-registration is disabled (HTTP 410)
    REGISTER_SELLER: "/sellers/register",
    FORGOT_PASSWORD: "/forgot-password",
} as const;

export type AppRoutes = typeof ROUTES;
