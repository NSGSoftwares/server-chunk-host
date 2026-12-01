class CommandType:
    # ─── User lifecycle ──────────────────────────────────────
    CREATE_WINDOWS_USER = "CREATE_WINDOWS_USER"
    UPDATE_WINDOWS_USER = "UPDATE_WINDOWS_USER"
    DELETE_WINDOWS_USER = "DELETE_WINDOWS_USER"
    ENABLE_USER         = "ENABLE_USER"
    DISABLE_USER        = "DISABLE_USER"
    RESET_PASSWORD      = "RESET_PASSWORD"

    # ─── Access ──────────────────────────────────────────────
    GRANT_RDP           = "GRANT_RDP"
    REVOKE_RDP          = "REVOKE_RDP"
    ADD_GROUP           = "ADD_GROUP"
    REMOVE_GROUP        = "REMOVE_GROUP"

    # ─── Storage ─────────────────────────────────────────────
    SET_DISK_QUOTA      = "SET_DISK_QUOTA"
    REMOVE_DISK_QUOTA   = "REMOVE_DISK_QUOTA"

    # ─── Account expiry ──────────────────────────────────────
    SET_ACCOUNT_EXPIRY  = "SET_ACCOUNT_EXPIRY"

    # ─── Group Policy & System Control ───────────────────────
    APPLY_GROUP_POLICY  = "APPLY_GROUP_POLICY"
    SHUTDOWN_SERVER     = "SHUTDOWN_SERVER"

    # ─── Agent Security (NEW) ────────────────────────────────
    SET_UNINSTALL_PASSWORD = "SET_UNINSTALL_PASSWORD"

    CHOICES: list[tuple[str, str]] = [
        (CREATE_WINDOWS_USER, "Create Windows User"),
        (UPDATE_WINDOWS_USER, "Update Windows User"),
        (DELETE_WINDOWS_USER, "Delete Windows User"),
        (ENABLE_USER,         "Enable User"),
        (DISABLE_USER,        "Disable User"),
        (RESET_PASSWORD,      "Reset Password"),
        (GRANT_RDP,           "Grant RDP"),
        (REVOKE_RDP,          "Revoke RDP"),
        (ADD_GROUP,           "Add Group"),
        (REMOVE_GROUP,        "Remove Group"),
        (SET_DISK_QUOTA,      "Set Disk Quota"),
        (REMOVE_DISK_QUOTA,   "Remove Disk Quota"),
        (SET_ACCOUNT_EXPIRY,  "Set Account Expiry"),
        (APPLY_GROUP_POLICY,  "Apply Group Policy"),
        (SHUTDOWN_SERVER,     "Shutdown Server"),
        (SET_UNINSTALL_PASSWORD, "Set Uninstall Password"),
    ]
