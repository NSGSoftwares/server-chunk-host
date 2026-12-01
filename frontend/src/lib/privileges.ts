// src/lib/privileges.ts
// ═══════════════════════════════════════════════════════════
// SYSTEM EMPLOYEE PRIVILEGES — Must match apps/rbac/constants.py
// ═══════════════════════════════════════════════════════════
export const Privilege = {
    // ─── Approvals ────────────────────────────────────────
    APPROVE_SELLER_REGISTRATION:    "approve_seller_registration",
    REJECT_SELLER_REGISTRATION:     "reject_seller_registration",

    // ─── Employee Management (Granular + Scope) ──────────
    CREATE_EMPLOYEE:                "create_employee",
    VIEW_ALL_EMPLOYEES:             "view_all_employees",
    VIEW_OWN_EMPLOYEES:             "view_own_employees",
    UPDATE_ALL_EMPLOYEES:           "update_all_employees",
    UPDATE_OWN_EMPLOYEES:           "update_own_employees",
    DELETE_ALL_EMPLOYEES:           "delete_all_employees",
    DELETE_OWN_EMPLOYEES:           "delete_own_employees",
    SUSPEND_EMPLOYEE:               "suspend_employee",
    MANAGE_EMPLOYEE_PRIVILEGES:     "manage_employee_privileges",

    // ─── Servers (Infrastructure Registry) ───────────────
    VIEW_SERVERS:                   "view_servers",
    MANAGE_SERVERS:                 "manage_servers",
    REGISTER_SERVER:                "register_server",
    DELETE_SERVER:                  "delete_server",
    ROTATE_SERVER_KEY:              "rotate_server_key",

    // ─── Partner Management (Granular + Scope) ───────────
    CREATE_PARTNER:                 "create_partner",
    VIEW_ALL_PARTNERS:              "view_all_partners",
    VIEW_OWN_PARTNERS:              "view_own_partners",
    UPDATE_ALL_PARTNERS:            "update_all_partners",
    UPDATE_OWN_PARTNERS:            "update_own_partners",
    DELETE_ALL_PARTNERS:            "delete_all_partners",
    DELETE_OWN_PARTNERS:            "delete_own_partners",
    SUSPEND_PARTNER:                "suspend_partner",
    ASSIGN_PARTNER_BADGE:           "assign_partner_badge",
    MANAGE_PARTNER_PRIVILEGES:      "manage_partner_privileges",

    // ─── Role Change (Partners) ───────────────────────────
    CHANGE_ROLE_ALL_PARTNERS:       "change_role_all_partners",
    CHANGE_ROLE_OWN_PARTNERS:       "change_role_own_partners",

    // ─── Reseller Management (Granular + Scope) ──────────
    CREATE_RESELLER:                "create_reseller",
    VIEW_ALL_RESELLERS:             "view_all_resellers",
    VIEW_OWN_RESELLERS:             "view_own_resellers",
    UPDATE_ALL_RESELLERS:           "update_all_resellers",
    UPDATE_OWN_RESELLERS:           "update_own_resellers",
    DELETE_ALL_RESELLERS:           "delete_all_resellers",
    DELETE_OWN_RESELLERS:           "delete_own_resellers",
    SUSPEND_RESELLER:               "suspend_reseller",
    ASSIGN_RESELLER_TO_PARTNER:     "assign_reseller_to_partner",
    MANAGE_RESELLER_PRIVILEGES:     "manage_reseller_privileges",

    // ─── Role Change (Resellers) ──────────────────────────
    CHANGE_ROLE_ALL_RESELLERS:      "change_role_all_resellers",
    CHANGE_ROLE_OWN_RESELLERS:      "change_role_own_resellers",

    // ─── Cloud User Management (Granular + Scope) ────────
    CREATE_CLOUD_USER:              "create_cloud_user",
    VIEW_ALL_CLOUD_USERS:           "view_all_cloud_users",
    VIEW_OWN_CLOUD_USERS:           "view_own_cloud_users",
    UPDATE_ALL_CLOUD_USERS:         "update_all_cloud_users",
    UPDATE_OWN_CLOUD_USERS:         "update_own_cloud_users",
    DELETE_ALL_CLOUD_USERS:         "delete_all_cloud_users",
    DELETE_OWN_CLOUD_USERS:         "delete_own_cloud_users",
    SUSPEND_CLOUD_USER:             "suspend_cloud_user",
    REACTIVATE_CLOUD_USER:          "reactivate_cloud_user",
    RESET_USER_PASSWORD:            "reset_user_password",
    FORCE_LOGOFF_USER:              "force_logoff_user",
    EXPORT_USER_LIST:               "export_user_list",

    // ─── Subscription Assignment ─────────────────────────
    ASSIGN_VM_SERVER:               "assign_vm_server",
    ASSIGN_RENTAL_SERVER:           "assign_rental_server",
    REASSIGN_SUBSCRIPTION:          "reassign_subscription",
    UPGRADE_SUBSCRIPTION:           "upgrade_subscription",
    DOWNGRADE_SUBSCRIPTION:         "downgrade_subscription",

    // ─── Billing & Lifecycle ─────────────────────────────
    VIEW_BILLING:                   "view_billing",
    RENEW_SUBSCRIPTION:             "renew_subscription",
    CANCEL_SUBSCRIPTION:            "cancel_subscription",
    REFUND_PAYMENT:                 "refund_payment",
    APPLY_DISCOUNT:                 "apply_discount",
    OVERRIDE_PRICE:                 "override_price",
    MANAGE_PURCHASES:               "manage_purchases",
    VIEW_PAYMENT_HISTORY:           "view_payment_history",

    // ─── Server Resources ────────────────────────────────
    MANAGE_PRIVILEGES:              "manage_privileges",
    GRANT_RDP:                      "grant_rdp",
    REVOKE_RDP:                     "revoke_rdp",
    MANAGE_GROUPS:                  "manage_groups",
    MANAGE_QUOTAS:                  "manage_quotas",
    ALLOCATE_SERVER_DRIVES:         "allocate_server_drives",
    MANAGE_HOME_DIRECTORY:          "manage_home_directory",
    SET_ACCOUNT_EXPIRY:             "set_account_expiry",

    // ─── Pricing ─────────────────────────────────────────
    MANAGE_PRICING:                 "manage_pricing",
    CREATE_PLAN:                    "create_plan",
    UPDATE_PLAN:                    "update_plan",
    DELETE_PLAN:                    "delete_plan",

    // ─── System Settings ─────────────────────────────────
    MANAGE_WHATSAPP_SETTINGS:       "manage_whatsapp_settings",
    MANAGE_SMTP_SETTINGS:           "manage_smtp_settings",
    MANAGE_SECURITY_SETTINGS:       "manage_security_settings",
    MANAGE_DATABASE:                "manage_database",
    BACKUP_DATABASE:                "backup_database",
    RESTORE_DATABASE:               "restore_database",

    // ─── Monitoring & Commands ───────────────────────────
    VIEW_SERVER_METRICS:            "view_server_metrics",
    VIEW_AGENT_COMMANDS:            "view_agent_commands",
    EXECUTE_AGENT_COMMANDS:         "execute_agent_commands",
    RETRY_AGENT_COMMANDS:           "retry_agent_commands",
    CANCEL_AGENT_COMMANDS:          "cancel_agent_commands",

    // ─── Alerts ──────────────────────────────────────────
    VIEW_ALERTS:                    "view_alerts",
    RESOLVE_ALERTS:                 "resolve_alerts",
    DISMISS_ALERTS:                 "dismiss_alerts",
    MANAGE_THRESHOLDS:              "manage_thresholds",
    CONFIGURE_ALERT_CHANNELS:       "configure_alert_channels",

    // ─── Tickets ─────────────────────────────────────────
    VIEW_ALL_TICKETS:               "view_all_tickets",
    MANAGE_TICKETS:                 "manage_tickets",
    REPLY_TICKETS:                  "reply_tickets",
    CLOSE_TICKETS:                  "close_tickets",
    ASSIGN_TICKETS:                 "assign_tickets",

    // ─── Notices ─────────────────────────────────────────
    VIEW_NOTICE_BOARD:              "view_notice_board",
    MANAGE_NOTICE_BOARD:            "manage_notice_board",
    PUBLISH_NOTICE:                 "publish_notice",

    // ─── Reports & Audit ─────────────────────────────────
    VIEW_REPORTS:                   "view_reports",
    EXPORT_REPORTS:                 "export_reports",
    VIEW_AUDIT_LOG:                 "view_audit_log",
    EXPORT_AUDIT_LOG:               "export_audit_log",
} as const;

// ═══════════════════════════════════════════════════════════
// PARTNER PRIVILEGES
// ═══════════════════════════════════════════════════════════
export const PartnerPrivilege = {
    PARTNER_CREATE_EMPLOYEE:            "partner.create_employee",
    PARTNER_VIEW_EMPLOYEES:             "partner.view_employees",
    PARTNER_UPDATE_EMPLOYEE:            "partner.update_employee",
    PARTNER_DELETE_EMPLOYEE:            "partner.delete_employee",
    PARTNER_SUSPEND_EMPLOYEE:           "partner.suspend_employee",
    PARTNER_MANAGE_EMPLOYEE_PRIVILEGES: "partner.manage_employee_privileges",

    PARTNER_CREATE_RESELLER:            "partner.create_reseller",
    PARTNER_APPROVE_RESELLER:           "partner.approve_reseller",
    PARTNER_UPDATE_RESELLER:            "partner.update_reseller",
    PARTNER_DELETE_RESELLER:            "partner.delete_reseller",
    PARTNER_SUSPEND_RESELLER:           "partner.suspend_reseller",
    PARTNER_VIEW_ALL_RESELLERS:         "partner.view_all_resellers",
    PARTNER_MANAGE_RESELLER_PRIVILEGES: "partner.manage_reseller_privileges",

    PARTNER_CREATE_USER:            "partner.create_user",
    PARTNER_APPROVE_USER:           "partner.approve_user",
    PARTNER_UPDATE_USER:            "partner.update_user",
    PARTNER_DELETE_USER:            "partner.delete_user",
    PARTNER_SUSPEND_USER:           "partner.suspend_user",
    PARTNER_REACTIVATE_USER:        "partner.reactivate_user",
    PARTNER_RESET_PASSWORD:         "partner.reset_password",
    PARTNER_VIEW_ALL_USERS:         "partner.view_all_users",
    PARTNER_VIEW_SERVERS:           "partner.view_servers",

    PARTNER_GRANT_RDP:              "partner.grant_rdp",
    PARTNER_REVOKE_RDP:             "partner.revoke_rdp",
    PARTNER_MANAGE_QUOTA:           "partner.manage_quota",
    PARTNER_ALLOCATE_DRIVE:         "partner.allocate_drive",

    PARTNER_ASSIGN_VM:              "partner.assign_vm",
    PARTNER_ASSIGN_RENTAL:          "partner.assign_rental",
    PARTNER_RENEW_SUBSCRIPTION:     "partner.renew_subscription",
    PARTNER_CANCEL_SUBSCRIPTION:    "partner.cancel_subscription",
    PARTNER_UPGRADE_SUBSCRIPTION:   "partner.upgrade_subscription",

    PARTNER_VIEW_BILLING:           "partner.view_billing",
    PARTNER_MANAGE_PURCHASES:       "partner.manage_purchases",
    PARTNER_APPLY_DISCOUNT:         "partner.apply_discount",

    PARTNER_VIEW_MY_REPORTS:        "partner.view_my_reports",
    PARTNER_EXPORT_REPORTS:         "partner.export_reports",
    PARTNER_MANAGE_TICKETS:         "partner.manage_tickets",
    PARTNER_REPLY_TICKETS:          "partner.reply_tickets",
    PARTNER_VIEW_NOTICES:           "partner.view_notices",
} as const;

// ═══════════════════════════════════════════════════════════
// RESELLER PRIVILEGES
// ═══════════════════════════════════════════════════════════
export const ResellerPrivilege = {
    RESELLER_CREATE_EMPLOYEE:            "reseller.create_employee",
    RESELLER_VIEW_EMPLOYEES:             "reseller.view_employees",
    RESELLER_UPDATE_EMPLOYEE:            "reseller.update_employee",
    RESELLER_DELETE_EMPLOYEE:            "reseller.delete_employee",
    RESELLER_SUSPEND_EMPLOYEE:           "reseller.suspend_employee",
    RESELLER_MANAGE_EMPLOYEE_PRIVILEGES: "reseller.manage_employee_privileges",

    RESELLER_CREATE_USER:                "reseller.create_user",
    RESELLER_UPDATE_USER:                "reseller.update_user",
    RESELLER_DELETE_USER:                "reseller.delete_user",
    RESELLER_SUSPEND_USER:               "reseller.suspend_user",
    RESELLER_REACTIVATE_USER:            "reseller.reactivate_user",
    RESELLER_RESET_PASSWORD:             "reseller.reset_password",
    RESELLER_VIEW_ALL_USERS:             "reseller.view_all_users",
    RESELLER_VIEW_SERVERS:               "reseller.view_servers",

    RESELLER_GRANT_RDP:                  "reseller.grant_rdp",
    RESELLER_REVOKE_RDP:                 "reseller.revoke_rdp",
    RESELLER_MANAGE_QUOTA:               "reseller.manage_quota",
    RESELLER_ALLOCATE_DRIVE:             "reseller.allocate_drive",

    RESELLER_ASSIGN_VM:                  "reseller.assign_vm",
    RESELLER_ASSIGN_RENTAL:              "reseller.assign_rental",
    RESELLER_RENEW_SUBSCRIPTION:         "reseller.renew_subscription",
    RESELLER_CANCEL_SUBSCRIPTION:        "reseller.cancel_subscription",
    RESELLER_UPGRADE_SUBSCRIPTION:       "reseller.upgrade_subscription",

    RESELLER_VIEW_BILLING:               "reseller.view_billing",
    RESELLER_MANAGE_PURCHASES:           "reseller.manage_purchases",
    RESELLER_APPLY_DISCOUNT:             "reseller.apply_discount",

    RESELLER_VIEW_MY_REPORTS:            "reseller.view_my_reports",
    RESELLER_EXPORT_REPORTS:             "reseller.export_reports",
    RESELLER_MANAGE_TICKETS:             "reseller.manage_tickets",
    RESELLER_REPLY_TICKETS:              "reseller.reply_tickets",
    RESELLER_VIEW_NOTICES:               "reseller.view_notices",
} as const;

export const EmployeePrivilege = Privilege;

export type PrivilegeCode = typeof Privilege[keyof typeof Privilege];
export type PartnerPrivilegeCode = typeof PartnerPrivilege[keyof typeof PartnerPrivilege];
export type ResellerPrivilegeCode = typeof ResellerPrivilege[keyof typeof ResellerPrivilege];
