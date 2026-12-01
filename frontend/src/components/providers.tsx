"use client";

import { useState, useEffect } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ReactQueryDevtools } from "@tanstack/react-query-devtools";
import { ThemeProvider } from "next-themes";
import { Toaster } from "sonner";
import { useAuthStore } from "@/store/authStore";
import { LiveUpdates } from "@/components/live/LiveUpdates";

// Suppress the React 19 / Next.js 16 false-positive warning for next-themes script tag in development
if (typeof window !== "undefined" && process.env.NODE_ENV === "development") {
    const originalConsoleError = console.error;
    console.error = (...args: unknown[]) => {
        if (typeof args[0] === "string" && args[0].includes("Encountered a script tag")) {
            return;
        }
        originalConsoleError.apply(console, args);
    };
}

export function Providers({ children }: { children: React.ReactNode }) {
    const [qc] = useState(
        () => new QueryClient({
            defaultOptions: {
                queries: {
                    staleTime: 60_000,
                    refetchOnWindowFocus: true,
                    refetchOnReconnect: true,
                    retry: 1,
                },
            },
        })
    );

    const [mounted, setMounted] = useState(false);

    useEffect(() => {
        const frame = window.requestAnimationFrame(() => setMounted(true));
        useAuthStore.persist.rehydrate();

        // A dev-server restart or a deployment can leave an already-open tab
        // requesting a chunk that no longer exists. Reload once to fetch the
        // current route manifest and assets, with a short guard against loops.
        const recoverFromStaleChunk = (error: unknown) => {
            const message = error instanceof Error
                ? error.message
                : typeof error === "string"
                    ? error
                    : "";
            if (!/(ChunkLoadError|Loading chunk|dynamically imported module)/i.test(message)) return;

            const guardKey = "cloudpanel:chunk-reload-at";
            const lastReload = Number(window.sessionStorage.getItem(guardKey) || 0);
            if (Date.now() - lastReload < 10_000) return;

            window.sessionStorage.setItem(guardKey, String(Date.now()));
            window.location.reload();
        };
        const handleUnhandledRejection = (event: PromiseRejectionEvent) =>
            recoverFromStaleChunk(event.reason);
        const handleWindowError = (event: ErrorEvent) =>
            recoverFromStaleChunk(event.error || event.message);

        window.addEventListener("unhandledrejection", handleUnhandledRejection);
        window.addEventListener("error", handleWindowError);
        return () => {
            window.cancelAnimationFrame(frame);
            window.removeEventListener("unhandledrejection", handleUnhandledRejection);
            window.removeEventListener("error", handleWindowError);
        };
    }, []);

    return (
        <QueryClientProvider client={qc}>
            <LiveUpdates />
            <ThemeProvider attribute="class" defaultTheme="system" enableSystem={true}>
                {children}
                <Toaster
                    position="top-right"
                    richColors
                    expand
                    toastOptions={{ duration: 3500 }}
                />
            </ThemeProvider>
            {mounted && <ReactQueryDevtools initialIsOpen={false} />}
        </QueryClientProvider>
    );
}
