// src/lib/quickActions.ts
import {
  UserPlus, Handshake, Building, ShieldCheck, Terminal,
  CreditCard, FileText, ShoppingCart, Ticket, Server, HandCoins,
  type LucideIcon,
} from "lucide-react";
import { PERMS, type PermCode, type Role } from "@/types/rbac.types";

export interface QuickAction {
  id:          string;
  label:       string;
  description: string;
  href:        string;
  icon:        LucideIcon;
  iconColor:   string;
  iconBg:      string;
  perm:        PermCode;
  roles?:      Role[];
}

export const QUICK_ACTIONS: QuickAction[] = [
  {
    id: "create-user", label: "Add a New Customer",
    description: "Create a Windows account with quota",
    href: "/users/create", icon: UserPlus,
    iconColor: "text-blue-600 dark:text-blue-400",
    iconBg: "bg-blue-100 dark:bg-blue-950/50",
    perm: PERMS.USERS_CREATE,
  },
  {
    id: "create-employee", label: "Add an Employee",
    description: "Create a privileged operator",
    href: "/employees/create", icon: ShieldCheck,
    iconColor: "text-rose-600 dark:text-rose-400",
    iconBg: "bg-rose-100 dark:bg-rose-950/50",
    perm: PERMS.EMPLOYEES_CREATE,
    roles: ["SUPER_ADMIN", "PARTNER", "RESELLER"],
  },
  {
    id: "manage-subs", label: "Manage Subscriptions",
    description: "Renew or update customer plans",
    href: "/subscriptions", icon: CreditCard,
    iconColor: "text-emerald-600 dark:text-emerald-400",
    iconBg: "bg-emerald-100 dark:bg-emerald-950/50",
    perm: PERMS.SUBS_VIEW,
  },
  {
    id: "assign-vm", label: "Assign a VM User",
    description: "Provision a VM subscription",
    href: "/subscriptions/vm-users/assign", icon: Server,
    iconColor: "text-cyan-600 dark:text-cyan-400",
    iconBg: "bg-cyan-100 dark:bg-cyan-950/50",
    perm: PERMS.SUBS_ASSIGN_VM,
  },
  {
    id: "assign-rental", label: "Assign a Rental User",
    description: "Provision a rental subscription",
    href: "/subscriptions/rental-users/assign", icon: HandCoins,
    iconColor: "text-teal-600 dark:text-teal-400",
    iconBg: "bg-teal-100 dark:bg-teal-950/50",
    perm: PERMS.SUBS_ASSIGN_RENTAL,
  },
  {
    id: "run-command", label: "Run a Command",
    description: "Execute server operations",
    href: "/commands", icon: Terminal,
    iconColor: "text-amber-600 dark:text-amber-400",
    iconBg: "bg-amber-100 dark:bg-amber-950/50",
    perm: PERMS.COMMANDS_EXECUTE,
  },
  {
    id: "reports", label: "View Reports",
    description: "Analyze platform statistics",
    href: "/reports", icon: FileText,
    iconColor: "text-slate-600 dark:text-slate-400",
    iconBg: "bg-slate-100 dark:bg-slate-950/50",
    perm: PERMS.REPORTS_VIEW,
  },
  {
    id: "ticket", label: "Open a Ticket",
    description: "Contact support",
    href: "/tickets", icon: Ticket,
    iconColor: "text-pink-600 dark:text-pink-400",
    iconBg: "bg-pink-100 dark:bg-pink-950/50",
    perm: PERMS.TICKETS_CREATE,
  },
  {
    id: "shop", label: "Browse Plans",
    description: "Purchase new subscriptions",
    href: "/purchase", icon: ShoppingCart,
    iconColor: "text-green-600 dark:text-green-400",
    iconBg: "bg-green-100 dark:bg-green-950/50",
    perm: PERMS.PURCHASE_ACCESS,
    roles: ["PARTNER", "RESELLER"],
  },
];