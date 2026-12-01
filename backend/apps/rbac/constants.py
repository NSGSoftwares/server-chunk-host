"""
Central registry of all system privileges.
Granular privileges with scope control (all vs own).
"""


class Privilege:
    # ═══════════════════════════════════════════════════════
    # System Employee privileges — Full granular RBAC
    # ═══════════════════════════════════════════════════════

    # ─── Server Registry & Agent Access ─────────────────────
    VIEW_SERVERS                = "view_servers"
    MANAGE_SERVERS              = "manage_servers"
    REGISTER_SERVER             = "register_server"
    DELETE_SERVER               = "delete_server"
    ROTATE_SERVER_KEY           = "rotate_server_key"

    # ─── Approvals & Registration ─────────────────────────────
    APPROVE_SELLER_REGISTRATION = "approve_seller_registration"
    REJECT_SELLER_REGISTRATION  = "reject_seller_registration"

    # ─── Employee Management (Granular + Scope) ─────────────
    CREATE_EMPLOYEE             = "create_employee"
    VIEW_ALL_EMPLOYEES          = "view_all_employees"
    VIEW_OWN_EMPLOYEES          = "view_own_employees"
    UPDATE_ALL_EMPLOYEES        = "update_all_employees"
    UPDATE_OWN_EMPLOYEES        = "update_own_employees"
    DELETE_ALL_EMPLOYEES        = "delete_all_employees"
    DELETE_OWN_EMPLOYEES        = "delete_own_employees"
    SUSPEND_EMPLOYEE            = "suspend_employee"
    MANAGE_EMPLOYEE_PRIVILEGES  = "manage_employee_privileges"

    # ─── Partner Management (Granular + Scope) ──────────────
    CREATE_PARTNER              = "create_partner"
    VIEW_ALL_PARTNERS           = "view_all_partners"
    VIEW_OWN_PARTNERS           = "view_own_partners"
    UPDATE_ALL_PARTNERS         = "update_all_partners"
    UPDATE_OWN_PARTNERS         = "update_own_partners"
    DELETE_ALL_PARTNERS         = "delete_all_partners"
    DELETE_OWN_PARTNERS         = "delete_own_partners"
    SUSPEND_PARTNER             = "suspend_partner"
    ASSIGN_PARTNER_BADGE        = "assign_partner_badge"
    MANAGE_PARTNER_PRIVILEGES   = "manage_partner_privileges"

    # ─── Role Change for Partners (requires CREATE_PARTNER) ──
    CHANGE_ROLE_ALL_PARTNERS    = "change_role_all_partners"
    CHANGE_ROLE_OWN_PARTNERS    = "change_role_own_partners"

    # ─── Reseller Management (Granular + Scope) ─────────────
    CREATE_RESELLER             = "create_reseller"
    VIEW_ALL_RESELLERS          = "view_all_resellers"
    VIEW_OWN_RESELLERS          = "view_own_resellers"
    UPDATE_ALL_RESELLERS        = "update_all_resellers"
    UPDATE_OWN_RESELLERS        = "update_own_resellers"
    DELETE_ALL_RESELLERS        = "delete_all_resellers"
    DELETE_OWN_RESELLERS        = "delete_own_resellers"
    SUSPEND_RESELLER            = "suspend_reseller"
    ASSIGN_RESELLER_TO_PARTNER  = "assign_reseller_to_partner"
    MANAGE_RESELLER_PRIVILEGES  = "manage_reseller_privileges"

    # ─── Role Change for Resellers (requires CREATE_RESELLER) ─
    CHANGE_ROLE_ALL_RESELLERS   = "change_role_all_resellers"
    CHANGE_ROLE_OWN_RESELLERS   = "change_role_own_resellers"

    # ─── Cloud User Management (Granular + Scope) ───────────
    CREATE_CLOUD_USER           = "create_cloud_user"
    VIEW_ALL_CLOUD_USERS        = "view_all_cloud_users"
    VIEW_OWN_CLOUD_USERS        = "view_own_cloud_users"
    UPDATE_ALL_CLOUD_USERS      = "update_all_cloud_users"
    UPDATE_OWN_CLOUD_USERS      = "update_own_cloud_users"
    DELETE_ALL_CLOUD_USERS      = "delete_all_cloud_users"
    DELETE_OWN_CLOUD_USERS      = "delete_own_cloud_users"
    SUSPEND_CLOUD_USER          = "suspend_cloud_user"
    REACTIVATE_CLOUD_USER       = "reactivate_cloud_user"
    RESET_USER_PASSWORD         = "reset_user_password"
    FORCE_LOGOFF_USER           = "force_logoff_user"
    EXPORT_USER_LIST            = "export_user_list"

    # ─── Subscription Assignment ─────────────────────────────
    ASSIGN_VM_SERVER            = "assign_vm_server"
    ASSIGN_RENTAL_SERVER        = "assign_rental_server"
    REASSIGN_SUBSCRIPTION       = "reassign_subscription"
    UPGRADE_SUBSCRIPTION        = "upgrade_subscription"
    DOWNGRADE_SUBSCRIPTION      = "downgrade_subscription"

    # ─── Billing & Lifecycle ─────────────────────────────────
    VIEW_BILLING                = "view_billing"
    RENEW_SUBSCRIPTION          = "renew_subscription"
    CANCEL_SUBSCRIPTION         = "cancel_subscription"
    REFUND_PAYMENT              = "refund_payment"
    APPLY_DISCOUNT              = "apply_discount"
    OVERRIDE_PRICE              = "override_price"
    MANAGE_PURCHASES            = "manage_purchases"
    VIEW_PAYMENT_HISTORY        = "view_payment_history"

    # ─── Server Resources ────────────────────────────────────
    MANAGE_PRIVILEGES           = "manage_privileges"
    GRANT_RDP                   = "grant_rdp"
    REVOKE_RDP                  = "revoke_rdp"
    MANAGE_GROUPS               = "manage_groups"
    MANAGE_QUOTAS               = "manage_quotas"
    ALLOCATE_SERVER_DRIVES      = "allocate_server_drives"
    SET_ACCOUNT_EXPIRY          = "set_account_expiry"

    # ─── Pricing & Plans ─────────────────────────────────────
    MANAGE_PRICING              = "manage_pricing"
    CREATE_PLAN                 = "create_plan"
    UPDATE_PLAN                 = "update_plan"
    DELETE_PLAN                 = "delete_plan"

    # ─── System Settings ─────────────────────────────────────
    MANAGE_AGENT_SETTINGS       = "manage_agent_settings"
    MANAGE_WHATSAPP_SETTINGS    = "manage_whatsapp_settings"
    MANAGE_SMTP_SETTINGS        = "manage_smtp_settings"
    MANAGE_SECURITY_SETTINGS    = "manage_security_settings"
    MANAGE_DATABASE             = "manage_database"
    BACKUP_DATABASE             = "backup_database"
    RESTORE_DATABASE            = "restore_database"

    # ─── Monitoring & Commands ───────────────────────────────
    VIEW_SERVER_METRICS         = "view_server_metrics"
    VIEW_AGENT_COMMANDS         = "view_agent_commands"
    EXECUTE_AGENT_COMMANDS      = "execute_agent_commands"
    RETRY_AGENT_COMMANDS        = "retry_agent_commands"
    CANCEL_AGENT_COMMANDS       = "cancel_agent_commands"

    # ─── Alerts ──────────────────────────────────────────────
    VIEW_ALERTS                 = "view_alerts"
    RESOLVE_ALERTS              = "resolve_alerts"
    DISMISS_ALERTS              = "dismiss_alerts"
    MANAGE_THRESHOLDS           = "manage_thresholds"
    CONFIGURE_ALERT_CHANNELS    = "configure_alert_channels"

    # ─── Tickets ─────────────────────────────────────────────
    VIEW_ALL_TICKETS            = "view_all_tickets"
    MANAGE_TICKETS              = "manage_tickets"
    REPLY_TICKETS               = "reply_tickets"
    CLOSE_TICKETS               = "close_tickets"
    ASSIGN_TICKETS              = "assign_tickets"

    # ─── Notices ─────────────────────────────────────────────
    VIEW_NOTICE_BOARD           = "view_notice_board"
    MANAGE_NOTICE_BOARD         = "manage_notice_board"
    PUBLISH_NOTICE              = "publish_notice"

    # ─── Reports & Audit ─────────────────────────────────────
    VIEW_REPORTS                = "view_reports"
    EXPORT_REPORTS              = "export_reports"
    VIEW_AUDIT_LOG              = "view_audit_log"
    EXPORT_AUDIT_LOG            = "export_audit_log"


# ═══════════════════════════════════════════════════════════════════
# Partner privileges — capabilities partners can have (own scope)
# ═══════════════════════════════════════════════════════════════════
class PartnerPrivilege:
    # ─── Employee Management (own employees) ─────────────────
    PARTNER_CREATE_EMPLOYEE          = "partner.create_employee"
    PARTNER_VIEW_EMPLOYEES           = "partner.view_employees"
    PARTNER_UPDATE_EMPLOYEE          = "partner.update_employee"
    PARTNER_DELETE_EMPLOYEE          = "partner.delete_employee"
    PARTNER_SUSPEND_EMPLOYEE         = "partner.suspend_employee"
    PARTNER_MANAGE_EMPLOYEE_PRIVILEGES = "partner.manage_employee_privileges"

    # ─── Reseller Management (own downstream) ────────────────
    PARTNER_CREATE_RESELLER    = "partner.create_reseller"
    PARTNER_APPROVE_RESELLER   = "partner.approve_reseller"
    PARTNER_UPDATE_RESELLER    = "partner.update_reseller"
    PARTNER_DELETE_RESELLER    = "partner.delete_reseller"
    PARTNER_SUSPEND_RESELLER   = "partner.suspend_reseller"
    PARTNER_VIEW_ALL_RESELLERS = "partner.view_all_resellers"
    PARTNER_MANAGE_RESELLER_PRIVILEGES = "partner.manage_reseller_privileges"

    # ─── Customer Management (own customers) ─────────────────
    PARTNER_CREATE_USER        = "partner.create_user"
    PARTNER_UPDATE_USER        = "partner.update_user"
    PARTNER_DELETE_USER        = "partner.delete_user"
    PARTNER_SUSPEND_USER       = "partner.suspend_user"
    PARTNER_REACTIVATE_USER    = "partner.reactivate_user"
    PARTNER_RESET_PASSWORD     = "partner.reset_password"
    PARTNER_VIEW_ALL_USERS     = "partner.view_all_users"

    # ─── Server Access (assigned/owned scope) ───────────────
    PARTNER_VIEW_SERVERS       = "partner.view_servers"

    # ─── Server Access ───────────────────────────────────────
    PARTNER_GRANT_RDP          = "partner.grant_rdp"
    PARTNER_REVOKE_RDP         = "partner.revoke_rdp"
    PARTNER_MANAGE_QUOTA       = "partner.manage_quota"
    PARTNER_ALLOCATE_DRIVE     = "partner.allocate_drive"

    # ─── Subscriptions ───────────────────────────────────────
    PARTNER_ASSIGN_VM          = "partner.assign_vm"
    PARTNER_ASSIGN_RENTAL      = "partner.assign_rental"
    PARTNER_RENEW_SUBSCRIPTION = "partner.renew_subscription"
    PARTNER_CANCEL_SUBSCRIPTION= "partner.cancel_subscription"
    PARTNER_UPGRADE_SUBSCRIPTION = "partner.upgrade_subscription"

    # ─── Billing ─────────────────────────────────────────────
    PARTNER_VIEW_BILLING       = "partner.view_billing"
    PARTNER_MANAGE_PURCHASES   = "partner.manage_purchases"
    PARTNER_APPLY_DISCOUNT     = "partner.apply_discount"

    # ─── Reports & Support ───────────────────────────────────
    PARTNER_VIEW_MY_REPORTS    = "partner.view_my_reports"
    PARTNER_EXPORT_REPORTS     = "partner.export_reports"
    PARTNER_MANAGE_TICKETS     = "partner.manage_tickets"
    PARTNER_REPLY_TICKETS      = "partner.reply_tickets"
    PARTNER_VIEW_NOTICES       = "partner.view_notices"


# ═══════════════════════════════════════════════════════════════════
# Reseller privileges — capabilities resellers & their employees can have
# ═══════════════════════════════════════════════════════════════════
class ResellerPrivilege:
    # ─── Employee Management (own employees) ─────────────────
    RESELLER_CREATE_EMPLOYEE            = "reseller.create_employee"
    RESELLER_VIEW_EMPLOYEES             = "reseller.view_employees"
    RESELLER_UPDATE_EMPLOYEE            = "reseller.update_employee"
    RESELLER_DELETE_EMPLOYEE            = "reseller.delete_employee"
    RESELLER_SUSPEND_EMPLOYEE           = "reseller.suspend_employee"
    RESELLER_MANAGE_EMPLOYEE_PRIVILEGES = "reseller.manage_employee_privileges"

    # ─── Customer Management (own customers) ─────────────────
    RESELLER_CREATE_USER        = "reseller.create_user"
    RESELLER_UPDATE_USER        = "reseller.update_user"
    RESELLER_DELETE_USER        = "reseller.delete_user"
    RESELLER_SUSPEND_USER       = "reseller.suspend_user"
    RESELLER_REACTIVATE_USER    = "reseller.reactivate_user"
    RESELLER_RESET_PASSWORD     = "reseller.reset_password"
    RESELLER_VIEW_ALL_USERS     = "reseller.view_all_users"

    # ─── Server Access (assigned/owned scope) ────────────────
    RESELLER_VIEW_SERVERS       = "reseller.view_servers"
    RESELLER_GRANT_RDP          = "reseller.grant_rdp"
    RESELLER_REVOKE_RDP         = "reseller.revoke_rdp"
    RESELLER_MANAGE_QUOTA       = "reseller.manage_quota"
    RESELLER_ALLOCATE_DRIVE     = "reseller.allocate_drive"

    # ─── Subscriptions ───────────────────────────────────────
    RESELLER_ASSIGN_VM            = "reseller.assign_vm"
    RESELLER_ASSIGN_RENTAL        = "reseller.assign_rental"
    RESELLER_RENEW_SUBSCRIPTION   = "reseller.renew_subscription"
    RESELLER_CANCEL_SUBSCRIPTION  = "reseller.cancel_subscription"
    RESELLER_UPGRADE_SUBSCRIPTION = "reseller.upgrade_subscription"

    # ─── Billing ─────────────────────────────────────────────
    RESELLER_VIEW_BILLING       = "reseller.view_billing"
    RESELLER_MANAGE_PURCHASES   = "reseller.manage_purchases"
    RESELLER_APPLY_DISCOUNT     = "reseller.apply_discount"

    # ─── Reports & Support ───────────────────────────────────
    RESELLER_VIEW_MY_REPORTS    = "reseller.view_my_reports"
    RESELLER_EXPORT_REPORTS     = "reseller.export_reports"
    RESELLER_MANAGE_TICKETS     = "reseller.manage_tickets"
    RESELLER_REPLY_TICKETS      = "reseller.reply_tickets"
    RESELLER_VIEW_NOTICES       = "reseller.view_notices"


# ═══════════════════════════════════════════════════════════════════
# System Employee privileges grouped for UI (catalog endpoint)
# Each item is {code, label, meta?}. `meta.requires_any` lists codes
# that MUST be selected before this privilege is offered in the UI.
# ═══════════════════════════════════════════════════════════════════
PRIVILEGE_GROUPS: dict[str, list[dict]] = {
    "Servers & Agent Registry": [
        {"code": Privilege.VIEW_SERVERS,      "label": "View Servers"},
        {"code": Privilege.MANAGE_SERVERS,    "label": "Manage Server Settings"},
        {"code": Privilege.REGISTER_SERVER,   "label": "Register Servers and Generate Agent Keys"},
        {"code": Privilege.DELETE_SERVER,     "label": "Delete Servers"},
        {"code": Privilege.ROTATE_SERVER_KEY, "label": "Rotate Server Agent Keys"},
    ],
    "Approvals & Registration": [
        {"code": Privilege.APPROVE_SELLER_REGISTRATION, "label": "Approve Partner/Reseller Registrations"},
        {"code": Privilege.REJECT_SELLER_REGISTRATION,  "label": "Reject Partner/Reseller Registrations"},
    ],
    "Employee Management": [
        {"code": Privilege.CREATE_EMPLOYEE,            "label": "Create System Employees"},
        {"code": Privilege.VIEW_ALL_EMPLOYEES,         "label": "View ALL Employees"},
        {"code": Privilege.VIEW_OWN_EMPLOYEES,         "label": "View Only Own Created Employees"},
        {"code": Privilege.UPDATE_ALL_EMPLOYEES,       "label": "Update ALL Employees"},
        {"code": Privilege.UPDATE_OWN_EMPLOYEES,       "label": "Update Only Own Employees"},
        {"code": Privilege.DELETE_ALL_EMPLOYEES,       "label": "Delete ALL Employees"},
        {"code": Privilege.DELETE_OWN_EMPLOYEES,       "label": "Delete Only Own Employees"},
        {"code": Privilege.SUSPEND_EMPLOYEE,           "label": "Suspend/Activate Employees"},
        {"code": Privilege.MANAGE_EMPLOYEE_PRIVILEGES, "label": "Grant/Revoke Employee Privileges"},
    ],
    "Partner Management": [
        {"code": Privilege.CREATE_PARTNER,             "label": "Create Partners Directly (no registration)"},
        {"code": Privilege.VIEW_ALL_PARTNERS,          "label": "View ALL Partners"},
        {"code": Privilege.VIEW_OWN_PARTNERS,          "label": "View Only Own Partners"},
        {"code": Privilege.UPDATE_ALL_PARTNERS,        "label": "Update ALL Partners"},
        {"code": Privilege.UPDATE_OWN_PARTNERS,        "label": "Update Only Own Partners"},
        {"code": Privilege.DELETE_ALL_PARTNERS,        "label": "Delete ALL Partners"},
        {"code": Privilege.DELETE_OWN_PARTNERS,        "label": "Delete Only Own Partners"},
        {"code": Privilege.SUSPEND_PARTNER,            "label": "Suspend/Activate Partners"},
        {"code": Privilege.ASSIGN_PARTNER_BADGE,       "label": "Assign Partner Badge (BASE→DIAMOND)"},
        {"code": Privilege.MANAGE_PARTNER_PRIVILEGES,  "label": "Grant/Revoke Partner Privileges"},
        # Role-change privileges — dependent on CREATE_PARTNER
        {
            "code": Privilege.CHANGE_ROLE_ALL_PARTNERS,
            "label": "Change Role of ALL Partners",
            "meta": {"requires_any": [Privilege.CREATE_PARTNER]},
        },
        {
            "code": Privilege.CHANGE_ROLE_OWN_PARTNERS,
            "label": "Change Role of OWN Created Partners",
            "meta": {"requires_any": [Privilege.CREATE_PARTNER]},
        },
    ],
    "Reseller Management": [
        {"code": Privilege.CREATE_RESELLER,            "label": "Create Resellers Directly (no registration)"},
        {"code": Privilege.VIEW_ALL_RESELLERS,         "label": "View ALL Resellers"},
        {"code": Privilege.VIEW_OWN_RESELLERS,         "label": "View Only Own Resellers"},
        {"code": Privilege.UPDATE_ALL_RESELLERS,       "label": "Update ALL Resellers"},
        {"code": Privilege.UPDATE_OWN_RESELLERS,       "label": "Update Only Own Resellers"},
        {"code": Privilege.DELETE_ALL_RESELLERS,       "label": "Delete ALL Resellers"},
        {"code": Privilege.DELETE_OWN_RESELLERS,       "label": "Delete Only Own Resellers"},
        {"code": Privilege.SUSPEND_RESELLER,           "label": "Suspend/Activate Resellers"},
        {"code": Privilege.ASSIGN_RESELLER_TO_PARTNER, "label": "Assign Resellers to Partners"},
        {"code": Privilege.MANAGE_RESELLER_PRIVILEGES, "label": "Grant/Revoke Reseller Privileges"},
        # Role-change privileges — dependent on CREATE_RESELLER
        {
            "code": Privilege.CHANGE_ROLE_ALL_RESELLERS,
            "label": "Change Role of ALL Resellers",
            "meta": {"requires_any": [Privilege.CREATE_RESELLER]},
        },
        {
            "code": Privilege.CHANGE_ROLE_OWN_RESELLERS,
            "label": "Change Role of OWN Created Resellers",
            "meta": {"requires_any": [Privilege.CREATE_RESELLER]},
        },
    ],
    "Cloud User (Customer) Management": [
        {"code": Privilege.CREATE_CLOUD_USER,          "label": "Create Cloud Users Directly (no registration)"},
        {"code": Privilege.VIEW_ALL_CLOUD_USERS,       "label": "View ALL Cloud Users"},
        {"code": Privilege.VIEW_OWN_CLOUD_USERS,       "label": "View Only Own Cloud Users"},
        {"code": Privilege.UPDATE_ALL_CLOUD_USERS,     "label": "Update ALL Cloud Users"},
        {"code": Privilege.UPDATE_OWN_CLOUD_USERS,     "label": "Update Only Own Cloud Users"},
        {"code": Privilege.DELETE_ALL_CLOUD_USERS,     "label": "Delete ALL Cloud Users"},
        {"code": Privilege.DELETE_OWN_CLOUD_USERS,     "label": "Delete Only Own Cloud Users"},
        {"code": Privilege.SUSPEND_CLOUD_USER,         "label": "Suspend/Activate Cloud Users"},
        {"code": Privilege.REACTIVATE_CLOUD_USER,      "label": "Reactivate Suspended Cloud Users"},
        {"code": Privilege.RESET_USER_PASSWORD,        "label": "Reset Cloud User Passwords"},
        {"code": Privilege.FORCE_LOGOFF_USER,          "label": "Force Logoff Cloud Users"},
        {"code": Privilege.EXPORT_USER_LIST,           "label": "Export Cloud Users List"},
    ],
    "Subscription Management": [
        {"code": Privilege.ASSIGN_VM_SERVER,           "label": "Assign VM Server Subscriptions"},
        {"code": Privilege.ASSIGN_RENTAL_SERVER,       "label": "Assign Rental Server Subscriptions"},
        {"code": Privilege.REASSIGN_SUBSCRIPTION,      "label": "Reassign Subscriptions to Other Users"},
        {"code": Privilege.UPGRADE_SUBSCRIPTION,       "label": "Upgrade Subscription Plans"},
        {"code": Privilege.DOWNGRADE_SUBSCRIPTION,     "label": "Downgrade Subscription Plans"},
    ],
    "Billing & Payments": [
        {"code": Privilege.VIEW_BILLING,               "label": "View Billing Records"},
        {"code": Privilege.RENEW_SUBSCRIPTION,         "label": "Renew Subscriptions"},
        {"code": Privilege.CANCEL_SUBSCRIPTION,        "label": "Cancel Subscriptions"},
        {"code": Privilege.REFUND_PAYMENT,             "label": "Process Refunds"},
        {"code": Privilege.APPLY_DISCOUNT,             "label": "Apply Discount Codes"},
        {"code": Privilege.OVERRIDE_PRICE,             "label": "Override Subscription Prices"},
        {"code": Privilege.MANAGE_PURCHASES,           "label": "Manage Purchase Orders"},
        {"code": Privilege.VIEW_PAYMENT_HISTORY,       "label": "View Payment History"},
    ],
    "Server Resources & Access": [
        {"code": Privilege.MANAGE_PRIVILEGES,          "label": "Manage User Resource Privileges (RDP/RAM/Disk)"},
        {"code": Privilege.GRANT_RDP,                  "label": "Grant RDP Access to Users"},
        {"code": Privilege.REVOKE_RDP,                 "label": "Revoke RDP Access"},
        {"code": Privilege.MANAGE_GROUPS,              "label": "Manage Windows Group Membership"},
        {"code": Privilege.MANAGE_QUOTAS,              "label": "Adjust Storage Quotas"},
        {"code": Privilege.ALLOCATE_SERVER_DRIVES,     "label": "Allocate Server Drives (C:/D:/E:)"},
        {"code": Privilege.SET_ACCOUNT_EXPIRY,         "label": "Set Windows Account Expiry"},
    ],
    "Pricing & Plans": [
        {"code": Privilege.MANAGE_PRICING,             "label": "Manage Global Pricing"},
        {"code": Privilege.CREATE_PLAN,                "label": "Create New Plans"},
        {"code": Privilege.UPDATE_PLAN,                "label": "Update Existing Plans"},
        {"code": Privilege.DELETE_PLAN,                "label": "Delete Plans"},
    ],
    "System Settings": [
        {"code": Privilege.MANAGE_AGENT_SETTINGS,      "label": "Manage Windows Agent Settings"},
        {"code": Privilege.MANAGE_WHATSAPP_SETTINGS,   "label": "Manage WhatsApp API Gateway"},
        {"code": Privilege.MANAGE_SMTP_SETTINGS,       "label": "Manage SMTP Email Server"},
        {"code": Privilege.MANAGE_SECURITY_SETTINGS,   "label": "Manage Security Policies"},
        {"code": Privilege.MANAGE_DATABASE,            "label": "Manage Database Configuration"},
        {"code": Privilege.BACKUP_DATABASE,            "label": "Trigger Database Backups"},
        {"code": Privilege.RESTORE_DATABASE,           "label": "Restore Database from Backup"},
    ],
    "Monitoring & Agent Commands": [
        {"code": Privilege.VIEW_SERVER_METRICS,        "label": "View Server CPU/RAM/Disk Metrics"},
        {"code": Privilege.VIEW_AGENT_COMMANDS,        "label": "View Agent Command History"},
        {"code": Privilege.EXECUTE_AGENT_COMMANDS,     "label": "Execute Agent Commands"},
        {"code": Privilege.RETRY_AGENT_COMMANDS,       "label": "Retry Failed Commands"},
        {"code": Privilege.CANCEL_AGENT_COMMANDS,      "label": "Cancel Pending Commands"},
    ],
    "Alerts & Notifications": [
        {"code": Privilege.VIEW_ALERTS,                "label": "View System Alerts"},
        {"code": Privilege.RESOLVE_ALERTS,             "label": "Resolve Alerts"},
        {"code": Privilege.DISMISS_ALERTS,             "label": "Dismiss Alerts"},
        {"code": Privilege.MANAGE_THRESHOLDS,          "label": "Manage Alert Thresholds"},
        {"code": Privilege.CONFIGURE_ALERT_CHANNELS,   "label": "Configure Alert Notification Channels"},
    ],
    "Tickets & Support": [
        {"code": Privilege.VIEW_ALL_TICKETS,           "label": "View ALL Support Tickets"},
        {"code": Privilege.MANAGE_TICKETS,             "label": "Manage Support Tickets"},
        {"code": Privilege.REPLY_TICKETS,              "label": "Reply to Support Tickets"},
        {"code": Privilege.CLOSE_TICKETS,              "label": "Close Resolved Tickets"},
        {"code": Privilege.ASSIGN_TICKETS,             "label": "Assign Tickets to Staff"},
    ],
    "Notice Board": [
        {"code": Privilege.VIEW_NOTICE_BOARD,          "label": "View Notice Board"},
        {"code": Privilege.MANAGE_NOTICE_BOARD,        "label": "Manage Notice Board"},
        {"code": Privilege.PUBLISH_NOTICE,             "label": "Publish Notices"},
    ],
    "Reports & Audit": [
        {"code": Privilege.VIEW_REPORTS,               "label": "View Reports"},
        {"code": Privilege.EXPORT_REPORTS,             "label": "Export Reports (CSV/PDF)"},
        {"code": Privilege.VIEW_AUDIT_LOG,             "label": "View Audit Log"},
        {"code": Privilege.EXPORT_AUDIT_LOG,           "label": "Export Audit Log"},
    ],
}


# ═══════════════════════════════════════════════════════════════════
# Partner privileges grouped for UI
# ═══════════════════════════════════════════════════════════════════
PARTNER_PRIVILEGE_GROUPS: dict[str, list[dict]] = {
    "Employee Management": [
        {"code": PartnerPrivilege.PARTNER_CREATE_EMPLOYEE,            "label": "Create Own Employees"},
        {"code": PartnerPrivilege.PARTNER_VIEW_EMPLOYEES,             "label": "View Own Employees"},
        {"code": PartnerPrivilege.PARTNER_UPDATE_EMPLOYEE,            "label": "Edit Own Employees"},
        {"code": PartnerPrivilege.PARTNER_DELETE_EMPLOYEE,            "label": "Remove Own Employees"},
        {"code": PartnerPrivilege.PARTNER_SUSPEND_EMPLOYEE,           "label": "Suspend/Reactivate Own Employees"},
        {"code": PartnerPrivilege.PARTNER_MANAGE_EMPLOYEE_PRIVILEGES, "label": "Grant/Revoke Own Employee Privileges"},
    ],
    "Reseller Management": [
        {"code": PartnerPrivilege.PARTNER_CREATE_RESELLER,            "label": "Create Resellers Directly"},
        {"code": PartnerPrivilege.PARTNER_APPROVE_RESELLER,           "label": "Approve Reseller Registrations"},
        {"code": PartnerPrivilege.PARTNER_UPDATE_RESELLER,            "label": "Edit Reseller Details"},
        {"code": PartnerPrivilege.PARTNER_DELETE_RESELLER,            "label": "Remove Resellers"},
        {"code": PartnerPrivilege.PARTNER_SUSPEND_RESELLER,           "label": "Suspend/Reactivate Resellers"},
        {"code": PartnerPrivilege.PARTNER_VIEW_ALL_RESELLERS,         "label": "View All Own Resellers"},
        {"code": PartnerPrivilege.PARTNER_MANAGE_RESELLER_PRIVILEGES, "label": "Grant/Revoke Reseller Privileges"},
    ],
    "Customer Management": [
        {"code": PartnerPrivilege.PARTNER_CREATE_USER,     "label": "Create Cloud Users Directly"},
        {"code": PartnerPrivilege.PARTNER_UPDATE_USER,     "label": "Edit Customer Details"},
        {"code": PartnerPrivilege.PARTNER_DELETE_USER,     "label": "Remove Customers"},
        {"code": PartnerPrivilege.PARTNER_SUSPEND_USER,    "label": "Suspend Customers"},
        {"code": PartnerPrivilege.PARTNER_REACTIVATE_USER, "label": "Reactivate Suspended Customers"},
        {"code": PartnerPrivilege.PARTNER_RESET_PASSWORD,  "label": "Reset Customer Passwords"},
        {"code": PartnerPrivilege.PARTNER_VIEW_ALL_USERS,  "label": "View All Own Customers"},
    ],
    "Server Access Control": [
        {"code": PartnerPrivilege.PARTNER_VIEW_SERVERS,  "label": "View Servers Available for Customer Assignment"},
        {"code": PartnerPrivilege.PARTNER_GRANT_RDP,       "label": "Grant RDP Access"},
        {"code": PartnerPrivilege.PARTNER_REVOKE_RDP,      "label": "Revoke RDP Access"},
        {"code": PartnerPrivilege.PARTNER_MANAGE_QUOTA,    "label": "Adjust Customer Storage Quotas"},
        {"code": PartnerPrivilege.PARTNER_ALLOCATE_DRIVE,  "label": "Allocate Customer Server Drives"},
    ],
    "Subscriptions": [
        {"code": PartnerPrivilege.PARTNER_ASSIGN_VM,           "label": "Assign VM Subscriptions"},
        {"code": PartnerPrivilege.PARTNER_ASSIGN_RENTAL,       "label": "Assign Rental Subscriptions"},
        {"code": PartnerPrivilege.PARTNER_RENEW_SUBSCRIPTION,  "label": "Renew Customer Subscriptions"},
        {"code": PartnerPrivilege.PARTNER_CANCEL_SUBSCRIPTION, "label": "Cancel Customer Subscriptions"},
        {"code": PartnerPrivilege.PARTNER_UPGRADE_SUBSCRIPTION,"label": "Upgrade Customer Subscriptions"},
    ],
    "Billing": [
        {"code": PartnerPrivilege.PARTNER_VIEW_BILLING,     "label": "View Own Billing Records"},
        {"code": PartnerPrivilege.PARTNER_MANAGE_PURCHASES, "label": "Manage Purchase Orders"},
        {"code": PartnerPrivilege.PARTNER_APPLY_DISCOUNT,   "label": "Apply Discounts"},
    ],
    "Reports & Support": [
        {"code": PartnerPrivilege.PARTNER_VIEW_MY_REPORTS, "label": "View My Business Reports"},
        {"code": PartnerPrivilege.PARTNER_EXPORT_REPORTS,  "label": "Export Reports"},
        {"code": PartnerPrivilege.PARTNER_MANAGE_TICKETS,  "label": "Manage Support Tickets"},
        {"code": PartnerPrivilege.PARTNER_REPLY_TICKETS,   "label": "Reply to Tickets"},
        {"code": PartnerPrivilege.PARTNER_VIEW_NOTICES,    "label": "View Notice Board"},
    ],
}


# ═══════════════════════════════════════════════════════════════════
# Reseller privileges grouped for UI
# ═══════════════════════════════════════════════════════════════════
RESELLER_PRIVILEGE_GROUPS: dict[str, list[dict]] = {
    "Employee Management": [
        {"code": ResellerPrivilege.RESELLER_CREATE_EMPLOYEE,            "label": "Create Own Employees"},
        {"code": ResellerPrivilege.RESELLER_VIEW_EMPLOYEES,             "label": "View Own Employees"},
        {"code": ResellerPrivilege.RESELLER_UPDATE_EMPLOYEE,            "label": "Edit Own Employees"},
        {"code": ResellerPrivilege.RESELLER_DELETE_EMPLOYEE,            "label": "Remove Own Employees"},
        {"code": ResellerPrivilege.RESELLER_SUSPEND_EMPLOYEE,           "label": "Suspend/Reactivate Own Employees"},
        {"code": ResellerPrivilege.RESELLER_MANAGE_EMPLOYEE_PRIVILEGES, "label": "Grant/Revoke Own Employee Privileges"},
    ],
    "Customer Management": [
        {"code": ResellerPrivilege.RESELLER_CREATE_USER,     "label": "Create Cloud Users Directly"},
        {"code": ResellerPrivilege.RESELLER_UPDATE_USER,     "label": "Edit Customer Details"},
        {"code": ResellerPrivilege.RESELLER_DELETE_USER,     "label": "Remove Customers"},
        {"code": ResellerPrivilege.RESELLER_SUSPEND_USER,    "label": "Suspend Customers"},
        {"code": ResellerPrivilege.RESELLER_REACTIVATE_USER, "label": "Reactivate Suspended Customers"},
        {"code": ResellerPrivilege.RESELLER_RESET_PASSWORD,  "label": "Reset Customer Passwords"},
        {"code": ResellerPrivilege.RESELLER_VIEW_ALL_USERS,  "label": "View All Own Customers"},
    ],
    "Server Access Control": [
        {"code": ResellerPrivilege.RESELLER_VIEW_SERVERS,  "label": "View Servers Available for Customer Assignment"},
        {"code": ResellerPrivilege.RESELLER_GRANT_RDP,       "label": "Grant RDP Access"},
        {"code": ResellerPrivilege.RESELLER_REVOKE_RDP,      "label": "Revoke RDP Access"},
        {"code": ResellerPrivilege.RESELLER_MANAGE_QUOTA,    "label": "Adjust Customer Storage Quotas"},
        {"code": ResellerPrivilege.RESELLER_ALLOCATE_DRIVE,  "label": "Allocate Customer Server Drives"},
    ],
    "Subscriptions": [
        {"code": ResellerPrivilege.RESELLER_ASSIGN_VM,            "label": "Assign VM Subscriptions"},
        {"code": ResellerPrivilege.RESELLER_ASSIGN_RENTAL,        "label": "Assign Rental Subscriptions"},
        {"code": ResellerPrivilege.RESELLER_RENEW_SUBSCRIPTION,   "label": "Renew Customer Subscriptions"},
        {"code": ResellerPrivilege.RESELLER_CANCEL_SUBSCRIPTION,  "label": "Cancel Customer Subscriptions"},
        {"code": ResellerPrivilege.RESELLER_UPGRADE_SUBSCRIPTION, "label": "Upgrade Customer Subscriptions"},
    ],
    "Billing": [
        {"code": ResellerPrivilege.RESELLER_VIEW_BILLING,     "label": "View Own Billing Records"},
        {"code": ResellerPrivilege.RESELLER_MANAGE_PURCHASES, "label": "Manage Purchase Orders"},
        {"code": ResellerPrivilege.RESELLER_APPLY_DISCOUNT,   "label": "Apply Discounts"},
    ],
    "Reports & Support": [
        {"code": ResellerPrivilege.RESELLER_VIEW_MY_REPORTS, "label": "View My Business Reports"},
        {"code": ResellerPrivilege.RESELLER_EXPORT_REPORTS,  "label": "Export Reports"},
        {"code": ResellerPrivilege.RESELLER_MANAGE_TICKETS,  "label": "Manage Support Tickets"},
        {"code": ResellerPrivilege.RESELLER_REPLY_TICKETS,   "label": "Reply to Tickets"},
        {"code": ResellerPrivilege.RESELLER_VIEW_NOTICES,    "label": "View Notice Board"},
    ],
}


# ─── Flat lists for validation ─────────────────────────────
ALL_PRIVILEGES: list[str] = [
    p["code"] for group in PRIVILEGE_GROUPS.values() for p in group
]

ALL_PARTNER_PRIVILEGES: list[str] = [
    p["code"] for group in PARTNER_PRIVILEGE_GROUPS.values() for p in group
]

ALL_RESELLER_PRIVILEGES: list[str] = [
    p["code"] for group in RESELLER_PRIVILEGE_GROUPS.values() for p in group
]

# ─── ZERO defaults — Super Admin must explicitly grant ──────
DEFAULT_PARTNER_PRIVILEGES: list[str] = []
