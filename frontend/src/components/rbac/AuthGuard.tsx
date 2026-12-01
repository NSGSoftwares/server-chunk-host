"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useAuthStore } from "@/store/authStore";
import { ROUTES } from "@/lib/routes";
import { PageLoader } from "@/components/ui/Spinner";

const PUBLIC_AUTH_ROUTES: string[] = [
    "/login",
    ROUTES.LOGIN_ADMIN,
    ROUTES.LOGIN_EMPLOYEE,
    ROUTES.LOGIN_SELLER,
    ROUTES.LOGIN_USER,
    ROUTES.REGISTER_SELLER,
    ROUTES.FORGOT_PASSWORD,
];

export function AuthGuard({ children }: { children: React.ReactNode }) {
    const pathname = usePathname();
    const router = useRouter();

    const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
    const hasHydrated = useAuthStore((s) => s._hasHydrated);

    const isAuthRoute = PUBLIC_AUTH_ROUTES.some(
        (route) => pathname === route || pathname.startsWith(`${route}/`)
    );

    useEffect(() => {
        void useAuthStore.persist.rehydrate();
    }, []);

    useEffect(() => {
        if (!hasHydrated) return;

        if (pathname === "/login" || pathname === "/") {
            router.replace(isAuthenticated ? ROUTES.DASHBOARD : ROUTES.LOGIN_USER);
            return;
        }

        if (isAuthenticated && isAuthRoute) {
            router.replace(ROUTES.DASHBOARD);
            return;
        }

        if (!isAuthenticated && !isAuthRoute) {
            router.replace(ROUTES.LOGIN_USER);
            return;
        }

    }, [hasHydrated, isAuthenticated, isAuthRoute, pathname, router]);

    // Refresh persisted sessions once on mount. Later changes arrive over the
    // authenticated dashboard WebSocket.
    useEffect(() => {
        if (!isAuthenticated || isAuthRoute) return;
        void useAuthStore.getState().refreshPrivileges();
    }, [isAuthenticated, isAuthRoute]);

    if (!hasHydrated) {
        return <PageLoader label="Checking session…" />;
    }

    if (!isAuthenticated && !isAuthRoute) {
        return <PageLoader label="Redirecting to sign in…" />;
    }

    return <>{children}</>;
}
