// src/components/rbac/Can.tsx
"use client";

import { useAuthStore } from "@/store/authStore";
import type { Role } from "@/types/rbac.types";

interface CanProps {
    privilege?: string | string[];
    partnerPrivilege?: string | string[];
    roles?: Role[];
    allowReseller?: boolean;
    fallback?: React.ReactNode;
    children: React.ReactNode;
}

export function Can({
    privilege,
    partnerPrivilege,
    roles,
    allowReseller = false,
    fallback = null,
    children,
}: CanProps) {
    const user = useAuthStore((s) => s.user);
    const can = useAuthStore((s) => s.can);
    const hasRole = useAuthStore((s) => s.hasRole);

    if (!user) return <>{fallback}</>;
    if (user.role === "SUPER_ADMIN") return <>{children}</>;

    if (roles && !hasRole(...roles)) return <>{fallback}</>;

    if (user.role === "EMPLOYEE") {
        const empType = user.employer_type ?? "SYSTEM";
        if (empType === "SYSTEM") {
            if (privilege) {
                const privs = Array.isArray(privilege) ? privilege : [privilege];
                if (!privs.some(p => can(p))) return <>{fallback}</>;
            }
            return <>{children}</>;
        }
        if (empType === "PARTNER") {
            if (partnerPrivilege) {
                const partnerPrivs = Array.isArray(partnerPrivilege) ? partnerPrivilege : [partnerPrivilege];
                if (!partnerPrivs.some(p => can(p))) return <>{fallback}</>;
                return <>{children}</>;
            }
            return <>{fallback}</>;
        }
        if (empType === "RESELLER") {
            if (allowReseller) return <>{children}</>;
            return <>{fallback}</>;
        }
    }

    if (user.role === "PARTNER") {
        if (partnerPrivilege) {
            const partnerPrivs = Array.isArray(partnerPrivilege) ? partnerPrivilege : [partnerPrivilege];
            if (!partnerPrivs.some(p => can(p))) return <>{fallback}</>;
        } else if (privilege) {
            return <>{fallback}</>;
        }
        return <>{children}</>;
    }

    if (user.role === "RESELLER") {
        if (allowReseller && roles && hasRole("RESELLER")) return <>{children}</>;
        return <>{fallback}</>;
    }

    return <>{fallback}</>;
}
