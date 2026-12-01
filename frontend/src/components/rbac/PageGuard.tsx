// src/components/rbac/PageGuard.tsx
"use client";

import { useAuthStore } from "@/store/authStore";
import { ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/Button";
import Link from "next/link";
import { ROUTES } from "@/lib/routes";
import type { Role } from "@/types/rbac.types";

interface PageGuardProps {
    children: React.ReactNode;
    // Allow either a single string or an array of strings
    privilege?: string | string[];
    partnerPrivilege?: string | string[];
    resellerPrivilege?: string | string[];
    privilegeAnyGroups?: string[][];
    partnerPrivilegeAnyGroups?: string[][];
    resellerPrivilegeAnyGroups?: string[][];
    roles?: Role[];
    allowReseller?: boolean;
}

export function PageGuard({
    children,
    privilege,
    partnerPrivilege,
    resellerPrivilege,
    privilegeAnyGroups,
    partnerPrivilegeAnyGroups,
    resellerPrivilegeAnyGroups,
    roles,
    allowReseller = false,
}: PageGuardProps) {
    const user = useAuthStore((s) => s.user);
    const can = useAuthStore((s) => s.can);
    const hasRole = useAuthStore((s) => s.hasRole);

    if (!user) return null;

    if (user.role === "SUPER_ADMIN") {
        return <>{children}</>;
    }

    if (roles && !hasRole(...roles)) {
        return <AccessDeniedMessage message="Your role does not have permission to access this module." />;
    }

    if (user.role === "EMPLOYEE") {
        const empType = user.employer_type ?? "SYSTEM";
        if (empType === "SYSTEM") {
            if (privilegeAnyGroups?.length && !privilegeAnyGroups.some((group) => group.every((p) => can(p)))) {
                return <AccessDeniedMessage message="You do not have the required privilege combination assigned to access this module." />;
            }
            if (privilege) {
                const privs = Array.isArray(privilege) ? privilege : [privilege];
                if (!privs.some((p) => can(p))) {
                    return <AccessDeniedMessage message="You do not have the required privilege assigned to access this module." />;
                }
            }
            return <>{children}</>;
        }
        if (empType === "PARTNER") {
            if (partnerPrivilegeAnyGroups?.length && !partnerPrivilegeAnyGroups.some((group) => group.every((p) => can(p)))) {
                return <AccessDeniedMessage message="Your employee account lacks the required permission combination for this section." />;
            }
            if (partnerPrivilege) {
                const partnerPrivs = Array.isArray(partnerPrivilege) ? partnerPrivilege : [partnerPrivilege];
                if (!partnerPrivs.some((p) => can(p))) {
                    return <AccessDeniedMessage message="Your employee account lacks permission for this section." />;
                }
                return <>{children}</>;
            }
            return <AccessDeniedMessage message="Your employee account lacks permission for this section." />;
        }
        if (empType === "RESELLER") {
            if (resellerPrivilegeAnyGroups?.length && !resellerPrivilegeAnyGroups.some((group) => group.every((p) => can(p)))) {
                return <AccessDeniedMessage message="Your employee account lacks the required permission combination for this section." />;
            }
            if (resellerPrivilege) {
                const resellerPrivs = Array.isArray(resellerPrivilege) ? resellerPrivilege : [resellerPrivilege];
                if (!resellerPrivs.some((p) => can(p))) {
                    return <AccessDeniedMessage message="Your employee account lacks permission for this section." />;
                }
                return <>{children}</>;
            }
            if (allowReseller) {
                return <>{children}</>;
            }
            return <AccessDeniedMessage message="Your employee account lacks permission for this section." />;
        }
    }

    if (user.role === "PARTNER") {
        if (partnerPrivilegeAnyGroups?.length && !partnerPrivilegeAnyGroups.some((group) => group.every((p) => can(p)))) {
            return <AccessDeniedMessage message="Your partner account lacks the required permission combination for this section." />;
        }
        if (partnerPrivilege) {
            const partnerPrivs = Array.isArray(partnerPrivilege) ? partnerPrivilege : [partnerPrivilege];
            if (!partnerPrivs.some((p) => can(p))) {
                return <AccessDeniedMessage message="Your partner account lacks permission for this section." />;
            }
        } else if (privilege) {
            return <AccessDeniedMessage message="Your partner account lacks permission for this section." />;
        }
    }

    if (user.role === "RESELLER") {
        if (resellerPrivilegeAnyGroups?.length && !resellerPrivilegeAnyGroups.some((group) => group.every((p) => can(p)))) {
            return <AccessDeniedMessage message="Your reseller account lacks the required permission combination for this section." />;
        }
        if (resellerPrivilege) {
            const resellerPrivs = Array.isArray(resellerPrivilege) ? resellerPrivilege : [resellerPrivilege];
            if (!resellerPrivs.some((p) => can(p))) {
                return <AccessDeniedMessage message="Your reseller account lacks permission for this section." />;
            }
            return <>{children}</>;
        }
        if (allowReseller && roles && hasRole("RESELLER")) {
            return <>{children}</>;
        }
        return <AccessDeniedMessage message="Your reseller account lacks permission for this section." />;
    }

    return <>{children}</>;
}

function AccessDeniedMessage({ message }: { message: string }) {
    return (
        <div className="flex flex-col items-center justify-center py-28 px-4 text-center space-y-4 max-w-md mx-auto">
            <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-red-500/10 text-red-500 shadow-inner">
                <ShieldAlert className="h-8 w-8" />
            </div>
            <div className="space-y-1.5">
                <h3 className="text-xl font-bold text-[var(--color-foreground)]">Access Denied</h3>
                <p className="text-sm text-[var(--color-muted-foreground)]">
                    {message} Please contact your administrator to request access.
                </p>
            </div>
            <Link href={ROUTES.DASHBOARD}>
                <Button variant="outline" className="mt-2">
                    Return to Dashboard
                </Button>
            </Link>
        </div>
    );
}
