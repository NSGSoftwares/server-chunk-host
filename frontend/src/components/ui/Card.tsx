import { cn } from "@/lib/utils";
import type { HTMLAttributes } from "react";

export function Card({ children, className, ...p }: HTMLAttributes<HTMLDivElement>) {
    return (
        <div
            className={cn(
                "rounded-2xl border border-[var(--color-border)]",
                "bg-[var(--color-card)] text-[var(--color-card-foreground)]",
                "shadow-sm transition-shadow duration-200",
                className
            )}
            {...p}
        >
            {children}
        </div>
    );
}

export function CardHeader({ children, className, ...p }: HTMLAttributes<HTMLDivElement>) {
    return (
        <div className={cn("flex flex-col gap-1 px-4 sm:px-5 pt-4 sm:pt-5 pb-0", className)} {...p}>
            {children}
        </div>
    );
}

export function CardTitle({ children, className, ...p }: HTMLAttributes<HTMLHeadingElement>) {
    return (
        <h3 className={cn("text-sm font-semibold text-[var(--color-foreground)] leading-tight", className)} {...p}>
            {children}
        </h3>
    );
}

export function CardDescription({ children, className, ...p }: HTMLAttributes<HTMLParagraphElement>) {
    return (
        <p className={cn("text-xs text-[var(--color-muted-foreground)]", className)} {...p}>
            {children}
        </p>
    );
}

export function CardContent({ children, className, ...p }: HTMLAttributes<HTMLDivElement>) {
    return (
        <div className={cn("px-4 sm:px-5 py-4 sm:py-5", className)} {...p}>
            {children}
        </div>
    );
}

export function CardFooter({ children, className, ...p }: HTMLAttributes<HTMLDivElement>) {
    return (
        <div className={cn("flex flex-wrap items-center gap-2 px-4 sm:px-5 pb-4 sm:pb-5", className)} {...p}>
            {children}
        </div>
    );
}
