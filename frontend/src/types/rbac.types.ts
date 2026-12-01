// src/types/rbac.types.ts

// ═══════════════════════════════════════════════════════════
// Roles — matches backend apps/rbac/constants.py
// ═══════════════════════════════════════════════════════════
export type Role =
  | "SUPER_ADMIN"
  | "EMPLOYEE"
  | "PARTNER"
  | "RESELLER";

export type EmployerType = "SYSTEM" | "PARTNER" | "RESELLER";

// ═══════════════════════════════════════════════════════════
// RBAC Permission — matches backend Privilege model
// ═══════════════════════════════════════════════════════════
export interface Privilege {
  code:  string;
  label: string;
}

export interface PrivilegeGroup {
  name:       string;
  privileges: Privilege[];
}

export interface PrivilegeCatalog {
  employee_groups: PrivilegeGroup[];
  partner_groups:  PrivilegeGroup[];
  reseller_groups: PrivilegeGroup[];
}

// ═══════════════════════════════════════════════════════════
// Permission Code Constants
// Must match backend apps/rbac/permissions.py or
// apps/privileges/ seed data.
// ═══════════════════════════════════════════════════════════
export const PERMS = {
  // Users
  USERS_VIEW:          "users.view",
  USERS_CREATE:        "users.create",
  USERS_EDIT:          "users.edit",
  USERS_DELETE:        "users.delete",
  USERS_SUSPEND:       "users.suspend",
  USERS_ACTIVATE:      "users.activate",
  USERS_APPROVE:       "users.approve",

  // Subscriptions
  SUBS_VIEW:           "subscriptions.view",
  SUBS_CREATE:         "subscriptions.create",
  SUBS_EDIT:           "subscriptions.edit",
  SUBS_DELETE:         "subscriptions.delete",
  SUBS_RENEW:          "subscriptions.renew",
  SUBS_ASSIGN_VM:      "subscriptions.assign_vm",
  SUBS_ASSIGN_RENTAL:  "subscriptions.assign_rental",

  // Resellers
  RESELLERS_VIEW:      "resellers.view",
  RESELLERS_CREATE:    "resellers.create",
  RESELLERS_EDIT:      "resellers.edit",
  RESELLERS_DELETE:    "resellers.delete",
  RESELLERS_ASSIGN:    "resellers.assign",
  RESELLERS_APPROVE:   "resellers.approve",

  // Partners
  PARTNERS_VIEW:       "partners.view",
  PARTNERS_CREATE:     "partners.create",
  PARTNERS_EDIT:       "partners.edit",
  PARTNERS_DELETE:     "partners.delete",
  PARTNERS_ASSIGN:     "partners.assign",
  PARTNERS_PRIVILEGES: "partners.manage_privileges",

  // Employees
  EMPLOYEES_VIEW:       "employees.view",
  EMPLOYEES_CREATE:     "employees.create",
  EMPLOYEES_EDIT:       "employees.edit",
  EMPLOYEES_DELETE:     "employees.delete",
  EMPLOYEES_PRIVILEGES: "employees.manage_privileges",

  // Commands
  COMMANDS_VIEW:       "commands.view",
  COMMANDS_EXECUTE:    "commands.execute",
  COMMANDS_RETRY:      "commands.retry",

  // Alerts
  ALERTS_VIEW:         "alerts.view",
  ALERTS_MANAGE:       "alerts.manage",
  ALERTS_RESOLVE:      "alerts.resolve",

  // Monitoring
  MONITORING_VIEW:     "monitoring.view",
  MONITORING_HEALTH:   "monitoring.server_health",

  // Reports
  REPORTS_VIEW:        "reports.view",
  REPORTS_EXPORT:      "reports.export",

  // Audit
  AUDIT_VIEW:          "audit.view",

  // Tickets
  TICKETS_VIEW:        "tickets.view",
  TICKETS_CREATE:      "tickets.create",
  TICKETS_REPLY:       "tickets.reply",
  TICKETS_CLOSE:       "tickets.close",

  // Notices
  NOTICES_VIEW:        "notices.view",
  NOTICES_MANAGE:      "notices.manage",

  // Billing / Commerce
  BILLING_VIEW:        "billing.view",
  BILLING_MANAGE:      "billing.manage",
  CART_ACCESS:         "cart.access",
  PAYMENT_ACCESS:      "payment.access",
  PURCHASE_ACCESS:     "purchase.access",
  HISTORY_VIEW:        "history.view",

  // Settings
  SETTINGS_VIEW:       "settings.view",
  SETTINGS_EDIT:       "settings.edit",
  SETTINGS_AGENT:      "settings.agent",
  SETTINGS_ALERTS:     "settings.alerts",
  SETTINGS_DATABASE:   "settings.database",
  SETTINGS_PRICING:    "settings.pricing",
  SETTINGS_SECURITY:   "settings.security",
  SETTINGS_SMTP:       "settings.smtp",
  SETTINGS_WHATSAPP:   "settings.whatsapp",
} as const;

export type PermCode = (typeof PERMS)[keyof typeof PERMS];

// ═══════════════════════════════════════════════════════════
// Default permissions per role (fallback when backend
// doesn't send a custom list).
// ═══════════════════════════════════════════════════════════
export const DEFAULT_ROLE_PERMS: Record<Role, PermCode[]> = {
  SUPER_ADMIN: Object.values(PERMS),

  EMPLOYEE: [
    PERMS.USERS_VIEW, PERMS.USERS_CREATE, PERMS.USERS_EDIT,
    PERMS.USERS_SUSPEND, PERMS.USERS_ACTIVATE,
    PERMS.SUBS_VIEW, PERMS.SUBS_CREATE, PERMS.SUBS_EDIT, PERMS.SUBS_RENEW,
    PERMS.SUBS_ASSIGN_VM, PERMS.SUBS_ASSIGN_RENTAL,
    PERMS.RESELLERS_VIEW, PERMS.RESELLERS_CREATE, PERMS.RESELLERS_EDIT,
    PERMS.RESELLERS_ASSIGN, PERMS.RESELLERS_APPROVE,
    PERMS.PARTNERS_VIEW, PERMS.PARTNERS_CREATE, PERMS.PARTNERS_EDIT,
    PERMS.PARTNERS_ASSIGN,
    PERMS.EMPLOYEES_VIEW, PERMS.EMPLOYEES_CREATE, PERMS.EMPLOYEES_EDIT,
    PERMS.COMMANDS_VIEW, PERMS.COMMANDS_EXECUTE, PERMS.COMMANDS_RETRY,
    PERMS.ALERTS_VIEW, PERMS.ALERTS_RESOLVE,
    PERMS.MONITORING_VIEW, PERMS.MONITORING_HEALTH,
    PERMS.REPORTS_VIEW, PERMS.REPORTS_EXPORT,
    PERMS.AUDIT_VIEW,
    PERMS.TICKETS_VIEW, PERMS.TICKETS_REPLY, PERMS.TICKETS_CLOSE,
    PERMS.NOTICES_VIEW, PERMS.NOTICES_MANAGE,
    PERMS.HISTORY_VIEW,
  ],

  PARTNER: [
    PERMS.USERS_VIEW, PERMS.USERS_CREATE, PERMS.USERS_EDIT,
    PERMS.USERS_SUSPEND, PERMS.USERS_ACTIVATE,
    PERMS.SUBS_VIEW, PERMS.SUBS_CREATE, PERMS.SUBS_RENEW,
    PERMS.RESELLERS_VIEW, PERMS.RESELLERS_CREATE, PERMS.RESELLERS_EDIT,
    PERMS.COMMANDS_VIEW,
    PERMS.REPORTS_VIEW,
    PERMS.TICKETS_VIEW, PERMS.TICKETS_CREATE, PERMS.TICKETS_REPLY,
    PERMS.NOTICES_VIEW,
    PERMS.CART_ACCESS, PERMS.PAYMENT_ACCESS, PERMS.PURCHASE_ACCESS,
    PERMS.HISTORY_VIEW,
  ],

  RESELLER: [
    PERMS.USERS_VIEW, PERMS.USERS_CREATE, PERMS.USERS_EDIT,
    PERMS.SUBS_VIEW, PERMS.SUBS_RENEW,
    PERMS.COMMANDS_VIEW,
    PERMS.TICKETS_VIEW, PERMS.TICKETS_CREATE,
    PERMS.NOTICES_VIEW,
    PERMS.CART_ACCESS, PERMS.PAYMENT_ACCESS, PERMS.PURCHASE_ACCESS,
    PERMS.HISTORY_VIEW,
  ],
};

// ═══════════════════════════════════════════════════════════
// Permission metadata (for the PrivilegeEditor UI)
// ═══════════════════════════════════════════════════════════
export const PERM_META: Record<PermCode, { label: string; description: string; group: string }> = {
  [PERMS.USERS_VIEW]:          { label: "View Users",             description: "See users list and details",          group: "Users" },
  [PERMS.USERS_CREATE]:        { label: "Create Users",           description: "Create new customer accounts",        group: "Users" },
  [PERMS.USERS_EDIT]:          { label: "Edit Users",             description: "Modify user accounts",                group: "Users" },
  [PERMS.USERS_DELETE]:        { label: "Delete Users",           description: "Permanently delete users",            group: "Users" },
  [PERMS.USERS_SUSPEND]:       { label: "Suspend Users",          description: "Suspend user accounts",               group: "Users" },
  [PERMS.USERS_ACTIVATE]:      { label: "Activate Users",         description: "Reactivate suspended accounts",       group: "Users" },
  [PERMS.USERS_APPROVE]:       { label: "Approve Users",          description: "Approve pending registrations",       group: "Users" },

  [PERMS.SUBS_VIEW]:           { label: "View Subscriptions",     description: "See subscription details",            group: "Subscriptions" },
  [PERMS.SUBS_CREATE]:         { label: "Create Subscriptions",   description: "Create new subscriptions",            group: "Subscriptions" },
  [PERMS.SUBS_EDIT]:           { label: "Edit Subscriptions",     description: "Modify subscriptions",                group: "Subscriptions" },
  [PERMS.SUBS_DELETE]:         { label: "Delete Subscriptions",   description: "Delete subscriptions",                group: "Subscriptions" },
  [PERMS.SUBS_RENEW]:          { label: "Renew Subscriptions",    description: "Renew customer plans",                group: "Subscriptions" },
  [PERMS.SUBS_ASSIGN_VM]:      { label: "Assign VM Users",        description: "Assign VM subscriptions",             group: "Subscriptions" },
  [PERMS.SUBS_ASSIGN_RENTAL]:  { label: "Assign Rental Users",    description: "Assign rental subscriptions",         group: "Subscriptions" },

  [PERMS.RESELLERS_VIEW]:      { label: "View Resellers",         description: "See reseller list",                   group: "Resellers" },
  [PERMS.RESELLERS_CREATE]:    { label: "Create Resellers",       description: "Add new resellers",                   group: "Resellers" },
  [PERMS.RESELLERS_EDIT]:      { label: "Edit Resellers",         description: "Modify reseller details",             group: "Resellers" },
  [PERMS.RESELLERS_DELETE]:    { label: "Delete Resellers",       description: "Delete resellers",                    group: "Resellers" },
  [PERMS.RESELLERS_ASSIGN]:    { label: "Assign Resellers",       description: "Assign resellers to partners",        group: "Resellers" },
  [PERMS.RESELLERS_APPROVE]:   { label: "Approve Resellers",      description: "Approve pending reseller signups",    group: "Resellers" },

  [PERMS.PARTNERS_VIEW]:       { label: "View Partners",          description: "See partner list",                    group: "Partners" },
  [PERMS.PARTNERS_CREATE]:     { label: "Create Partners",        description: "Add new partners",                    group: "Partners" },
  [PERMS.PARTNERS_EDIT]:       { label: "Edit Partners",          description: "Modify partners",                     group: "Partners" },
  [PERMS.PARTNERS_DELETE]:     { label: "Delete Partners",        description: "Delete partners",                     group: "Partners" },
  [PERMS.PARTNERS_ASSIGN]:     { label: "Assign Partners",        description: "Assign partners to subadmins",        group: "Partners" },
  [PERMS.PARTNERS_PRIVILEGES]: { label: "Manage Partner Perms",   description: "Grant/revoke partner permissions",    group: "Partners" },

  [PERMS.EMPLOYEES_VIEW]:       { label: "View Employees",         description: "See employee list",                   group: "Employees" },
  [PERMS.EMPLOYEES_CREATE]:     { label: "Create Employees",       description: "Add new employees",                   group: "Employees" },
  [PERMS.EMPLOYEES_EDIT]:       { label: "Edit Employees",         description: "Modify employees",                    group: "Employees" },
  [PERMS.EMPLOYEES_DELETE]:     { label: "Delete Employees",       description: "Delete employees",                    group: "Employees" },
  [PERMS.EMPLOYEES_PRIVILEGES]: { label: "Manage Employee Perms",  description: "Grant/revoke employee permissions",   group: "Employees" },

  [PERMS.COMMANDS_VIEW]:       { label: "View Commands",          description: "See command history",                 group: "Commands" },
  [PERMS.COMMANDS_EXECUTE]:    { label: "Execute Commands",       description: "Run server commands",                 group: "Commands" },
  [PERMS.COMMANDS_RETRY]:      { label: "Retry Commands",         description: "Retry failed commands",               group: "Commands" },

  [PERMS.ALERTS_VIEW]:         { label: "View Alerts",            description: "See system alerts",                   group: "Alerts" },
  [PERMS.ALERTS_MANAGE]:       { label: "Manage Alerts",          description: "Configure alert rules",               group: "Alerts" },
  [PERMS.ALERTS_RESOLVE]:      { label: "Resolve Alerts",         description: "Mark alerts as resolved",             group: "Alerts" },

  [PERMS.MONITORING_VIEW]:     { label: "View Monitoring",        description: "See monitoring dashboard",            group: "Monitoring" },
  [PERMS.MONITORING_HEALTH]:   { label: "Server Health",          description: "See CPU/RAM/disk metrics",            group: "Monitoring" },

  [PERMS.REPORTS_VIEW]:        { label: "View Reports",           description: "See reports",                         group: "Reports" },
  [PERMS.REPORTS_EXPORT]:      { label: "Export Reports",         description: "Export report data",                  group: "Reports" },

  [PERMS.AUDIT_VIEW]:          { label: "View Audit Logs",        description: "See audit trail",                     group: "Audit" },

  [PERMS.TICKETS_VIEW]:        { label: "View Tickets",           description: "See support tickets",                 group: "Tickets" },
  [PERMS.TICKETS_CREATE]:      { label: "Create Tickets",         description: "Open new tickets",                    group: "Tickets" },
  [PERMS.TICKETS_REPLY]:       { label: "Reply to Tickets",       description: "Post ticket replies",                 group: "Tickets" },
  [PERMS.TICKETS_CLOSE]:       { label: "Close Tickets",          description: "Close resolved tickets",              group: "Tickets" },

  [PERMS.NOTICES_VIEW]:        { label: "View Notices",           description: "Read notice board",                   group: "Notices" },
  [PERMS.NOTICES_MANAGE]:      { label: "Manage Notices",         description: "Post/edit notices",                   group: "Notices" },

  [PERMS.BILLING_VIEW]:        { label: "View Billing",           description: "See billing info",                    group: "Billing" },
  [PERMS.BILLING_MANAGE]:      { label: "Manage Billing",         description: "Configure billing",                   group: "Billing" },
  [PERMS.CART_ACCESS]:         { label: "Access Cart",            description: "Use shopping cart",                   group: "Billing" },
  [PERMS.PAYMENT_ACCESS]:      { label: "Make Payments",          description: "Process payments",                    group: "Billing" },
  [PERMS.PURCHASE_ACCESS]:     { label: "Purchase Plans",         description: "Buy subscriptions",                   group: "Billing" },
  [PERMS.HISTORY_VIEW]:        { label: "View History",           description: "See transaction history",             group: "Billing" },

  [PERMS.SETTINGS_VIEW]:       { label: "View Settings",          description: "See settings pages",                  group: "Settings" },
  [PERMS.SETTINGS_EDIT]:       { label: "Edit Settings",          description: "Modify settings",                     group: "Settings" },
  [PERMS.SETTINGS_AGENT]:      { label: "Agent Settings",         description: "Manage agent config",                 group: "Settings" },
  [PERMS.SETTINGS_ALERTS]:     { label: "Alert Settings",         description: "Configure alert thresholds",          group: "Settings" },
  [PERMS.SETTINGS_DATABASE]:   { label: "Database Settings",      description: "Manage database",                     group: "Settings" },
  [PERMS.SETTINGS_PRICING]:    { label: "Pricing Settings",       description: "Manage pricing tiers",                group: "Settings" },
  [PERMS.SETTINGS_SECURITY]:   { label: "Security Settings",      description: "Manage security",                     group: "Settings" },
  [PERMS.SETTINGS_SMTP]:       { label: "SMTP Settings",          description: "Configure email SMTP",                group: "Settings" },
  [PERMS.SETTINGS_WHATSAPP]:   { label: "WhatsApp Settings",      description: "Configure WhatsApp",                  group: "Settings" },
};

/** Group permission codes by their group name (for PrivilegeEditor UI) */
export function getPermGroups(): Record<string, PermCode[]> {
  const groups: Record<string, PermCode[]> = {};
  for (const [code, meta] of Object.entries(PERM_META)) {
    (groups[meta.group] ??= []).push(code as PermCode);
  }
  return groups;
}

// ═══════════════════════════════════════════════════════════
// Existing entity types (unchanged)
// ═══════════════════════════════════════════════════════════
export type Badges =
  | "BASE"
  | "SILVER"
  | "GOLD"
  | "PLATINUM"
  | "DIAMOND";

export type Status =
  | "ACTIVE"
  | "SUSPENDED"
  | "DELETED";

export interface Employee {
  id:                   string;
  username:             string;
  first_name?:          string;
  last_name?:           string;
  email:                string;
  phone?:               string;
  role:                 "EMPLOYEE";
  employer_type:        EmployerType;
  parent_partner:       string | null;
  parent_partner_name?: string;
  parent_reseller:      string | null;
  parent_reseller_name?: string;
  is_active:            boolean;
  privileges:           string[];
  date_joined:          string;
  last_login:           string | null;
}

export interface Partner {
  id:                    string;
  name:                  string;
  company_name:          string;
  email:                 string;
  phone:                 string;
  country:               string;
  state:                 string;
  district:              string;
  locality:              string;
  gst_no:                string;
  account:               string;
  account_username:      string;
  status:                Status | string;
  badge?:                Badges | string;
  notes:                 string;
  resellers_count:       number;
  users_count:           number;
  privileges:            string[];
  delegatable_privileges?: string[];
  created_at:            string;
  updated_at:            string;
}

export interface Reseller {
  id:                    string;
  name:                  string;
  company_name:          string;
  email:                 string;
  phone:                 string;
  country:               string;
  state:                 string;
  district:              string;
  locality:              string;
  gst_no:                string;
  partner:               string;
  partner_name:          string;
  account:               string;
  account_username:      string;
  status:                Status | string;
  notes:                 string;
  users_count:           number;
  privileges?:           string[];
  delegatable_privileges?: string[];
  created_at:            string;
  updated_at:            string;
}