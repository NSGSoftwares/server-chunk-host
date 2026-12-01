import { clsx, type ClassValue }      from "clsx";
import { twMerge }                    from "tailwind-merge";
import { format, formatDistanceToNow, parseISO } from "date-fns";
import type { UserStatus }            from "@/types/user.types";
import type { SubscriptionStatus }    from "@/types/subscription.types";
import type { CommandStatus, CommandType } from "@/types/command.types";
import type { AlertSeverity }         from "@/types/alert.types";

// Pricing Details
export const PLANS = [
    { label: "Starter", value: "Starter" },
    { label: "Professional", value: "Professional" },
    { label: "Enterprise", value: "Enterprise" },
];

/* ─── cn helper ──────────────────────────────────────────────────────────── */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/* ─── Date ───────────────────────────────────────────────────────────────── */
export const formatDate     = (iso: string) =>
  format(parseISO(iso), "MMM dd, yyyy");

export const formatDateTime = (iso: string) =>
  format(parseISO(iso), "MMM dd, yyyy HH:mm");

export const formatRelative = (iso: string) =>
  formatDistanceToNow(parseISO(iso), { addSuffix: true });

export function formatUptime(seconds: number): string {
  const d = Math.floor(seconds / 86400);
  const h = Math.floor((seconds % 86400) / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  if (d > 0) return `${d}d ${h}h ${m}m`;
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m`;
}

/* ─── Numbers ────────────────────────────────────────────────────────────── */
export const formatBytes = (gb: number) =>
  gb >= 1024 ? `${(gb / 1024).toFixed(1)} TB` : `${gb} GB`;

export const formatMbps = (mbps: number) =>
  mbps >= 1000 ? `${(mbps / 1000).toFixed(2)} Gbps` : `${mbps.toFixed(1)} Mbps`;

export const formatPercent = (v: number) => `${v.toFixed(1)}%`;

export const formatCurrency = (amount: number) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }).format(amount);

/* ─── Status configs ─────────────────────────────────────────────────────── */
export type StatusConfig = {
  label:   string;
  variant: "success" | "warning" | "danger" | "info" | "muted";
  dot:     string;          // tailwind bg color class
};

export const USER_STATUS: Record<UserStatus, StatusConfig> = {
  ACTIVE:    { label: "Active",    variant: "success", dot: "bg-emerald-500" },
  EXPIRED:   { label: "Expired",   variant: "danger",  dot: "bg-red-500"     },
  PENDING:   { label: "Pending",   variant: "info",    dot: "bg-blue-500"    },
  SUSPENDED: { label: "Suspended", variant: "warning", dot: "bg-amber-500"   },
  DELETED:   { label: "Deleted",   variant: "muted",   dot: "bg-slate-400"   },
};

export const SUBSCRIPTION_STATUS: Record<SubscriptionStatus, StatusConfig> = {
  ACTIVE:    { label: "Active",    variant: "success", dot: "bg-emerald-500" },
  EXPIRED:   { label: "Expired",   variant: "danger",  dot: "bg-red-500"     },
  SUSPENDED: { label: "Suspended", variant: "warning", dot: "bg-amber-500"   },
  CANCELLED: { label: "Cancelled", variant: "muted",   dot: "bg-slate-400"   },
};

export const COMMAND_STATUS: Record<CommandStatus, StatusConfig> = {
  PENDING:  { label: "Pending",  variant: "info",    dot: "bg-blue-500"   },
  RUNNING:  { label: "Running",  variant: "info",    dot: "bg-purple-500" },
  SUCCESS:  { label: "Success",  variant: "success", dot: "bg-emerald-500"},
  FAILED:   { label: "Failed",   variant: "danger",  dot: "bg-red-500"    },
  RETRYING: { label: "Retrying", variant: "warning", dot: "bg-amber-500"  },
};

export const ALERT_SEVERITY: Record<AlertSeverity, StatusConfig> = {
  INFO:     { label: "Info",     variant: "info",    dot: "bg-blue-500"   },
  WARNING:  { label: "Warning",  variant: "warning", dot: "bg-amber-500"  },
  CRITICAL: { label: "Critical", variant: "danger",  dot: "bg-red-500"    },
};

export const COMMAND_LABELS: Record<CommandType, string> = {
    CREATE_WINDOWS_USER: "Create User",
    UPDATE_WINDOWS_USER: "Update User",
    DELETE_WINDOWS_USER: "Delete User",
    ENABLE_USER:         "Enable User",
    DISABLE_USER:        "Disable User",
    RESET_PASSWORD:      "Reset Password",
    GRANT_RDP:           "Grant RDP",
    REVOKE_RDP:          "Revoke RDP",
    ADD_GROUP:           "Add to Group",
    REMOVE_GROUP:        "Remove from Group",
    SET_DISK_QUOTA:      "Set Disk Quota",
    REMOVE_DISK_QUOTA:   "Remove Disk Quota",
    CREATE_HOME_DIR:     "Create Home Dir",
    DELETE_HOME_DIR:     "Delete Home Dir",
    SET_ACCOUNT_EXPIRY:  "Set Expiry",
    SET_UNINSTALL_PASSWORD: "Set Uninstall Password",
};

/* ─── Metric threshold helpers ───────────────────────────────────────────── */
export function metricTextColor(pct: number) {
  if (pct >= 90) return "text-red-500";
  if (pct >= 70) return "text-amber-500";
  return "text-emerald-500";
}

export function metricStroke(pct: number) {
  if (pct >= 90) return "#ef4444";
  if (pct >= 70) return "#f59e0b";
  return "#10b981";
}

export function metricBarColor(pct: number) {
  if (pct >= 90) return "bg-red-500";
  if (pct >= 70) return "bg-amber-500";
  return "bg-emerald-500";
}
