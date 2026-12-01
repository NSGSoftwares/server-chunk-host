"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { ROUTES } from "@/lib/routes";

export default function LegacyLoginRedirectPage() {
    const router = useRouter();

    useEffect(() => {
        router.replace(ROUTES.LOGIN_USER);
    }, [router]);

    return null;
}