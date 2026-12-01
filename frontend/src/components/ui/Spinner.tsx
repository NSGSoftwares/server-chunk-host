import Image from "next/image";
import { cn } from "@/lib/utils";

type SpinnerSize = "sm" | "md" | "lg" | "xl";

const SIZE_MAP: Record<SpinnerSize, string> = {
    sm: "h-4 w-4 border-2",
    md: "h-5 w-5 border-2",
    lg: "h-8 w-8 border-[3px]",
    xl: "h-12 w-12 border-4",
};

export function Spinner({ size = "md", className }: { size?: SpinnerSize; className?: string }) {
    return (
        <div
            className={cn(
                "rounded-full animate-spin border-[var(--color-border)] border-t-[var(--color-primary)]",
                SIZE_MAP[size],
                className
            )}
        />
    );
}

export function Skeleton({ className }: { className?: string }) {
    return (
        <div
            className={cn(
                "animate-pulse rounded-md bg-[var(--color-muted)]",
                className
            )}
        />
    );
}

export function SkeletonCard() {
    return (
        <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-card)] p-5 space-y-3">
            <Skeleton className="h-3 w-1/3" />
            <Skeleton className="h-7 w-1/2" />
            <Skeleton className="h-3 w-2/3" />
        </div>
    );
}

/**
 * Full-screen branded preloader.
 * Used for app boot, route transitions (app/loading.tsx), and auth hydration.
 * Fully theme-aware via CSS variables — no dark: variants needed.
 */
export function PageLoader({ label = "Loading CloudPanel…" }: { label?: string }) {
    return (
        <div
            className="fixed inset-0 z-9999 flex items-center justify-center px-4"
            style={{ backgroundColor: "var(--color-background)" }}
            role="status"
            aria-live="polite"
            aria-label={label}
        >
            <div className="flex flex-col items-center gap-5 animate-fade-in">
                {/* Logo badge with pulsing ring */}
                <div className="relative flex h-16 w-16 sm:h-20 sm:w-20 items-center justify-center">
                    <span
                        className="absolute inset-0 rounded-2xl animate-ping"
                        style={{ backgroundColor: "var(--color-primary)", opacity: 0.15 }}
                    />
                    <span
                        className="absolute inset-0 rounded-2xl"
                        style={{
                            border: "1px solid var(--color-border)",
                            backgroundColor: "var(--color-card)",
                        }}
                    />
                    <div className="relative flex h-full w-full items-center justify-center rounded-2xl overflow-hidden">
                        <Image
                            src="/logo_192.png"
                            alt="NSG CloudPanel"
                            width={40}
                            height={40}
                            className="object-contain h-8 w-8 sm:h-10 sm:w-10"
                            priority
                        />
                    </div>
                </div>

                <div className="flex flex-col items-center gap-1">
                    <p
                        className="text-sm font-semibold tracking-wide"
                        style={{ color: "var(--color-foreground)" }}
                    >
                        {label}
                    </p>
                    <p
                        className="text-[11px] tracking-wider uppercase"
                        style={{ color: "var(--color-muted-foreground)" }}
                    >
                        NSG Softwares
                    </p>
                </div>
            </div>
        </div>
    );
}