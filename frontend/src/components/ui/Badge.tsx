import { cn } from "@/lib/utils";

type Variant = "success" | "warning" | "danger" | "info" | "muted" | "default";
type Size = "sm" | "md";

interface BadgeProps {
    children: React.ReactNode;
    variant?: Variant;
    size?: Size;
    dot?: boolean;
    className?: string;
}

const STYLES: Record<Variant, string> = {
    success:
        "bg-[var(--color-success-subtle)] text-emerald-700 dark:text-emerald-400 border border-[var(--color-success-border)]",
    warning:
        "bg-[var(--color-warning-subtle)] text-amber-700 dark:text-amber-400 border border-[var(--color-warning-border)]",
    danger:
        "bg-[var(--color-danger-subtle)] text-red-700 dark:text-red-400 border border-[var(--color-danger-border)]",
    info:
        "bg-[var(--color-info-subtle)] text-blue-700 dark:text-blue-400 border border-[var(--color-info-border)]",
    muted:
        "bg-[var(--color-muted)] text-[var(--color-muted-foreground)] border border-[var(--color-border)]",
    default:
        "bg-[var(--color-accent)] text-[var(--color-accent-foreground)] border border-[var(--color-border)]",
};

const DOT_COLORS: Record<Variant, string> = {
    success: "bg-emerald-500",
    warning: "bg-amber-500",
    danger: "bg-red-500",
    info: "bg-blue-500",
    muted: "bg-slate-400 dark:bg-slate-500",
    default: "bg-[var(--color-primary)]",
};

const SIZE_STYLES: Record<Size, string> = {
    sm: "px-2 py-0.5 text-[10px]",
    md: "px-2.5 py-0.5 text-xs",
};

export function Badge({
    children,
    variant = "default",
    size = "md",
    dot = false,
    className,
}: BadgeProps) {
    return (
        <span
            className={cn(
                "inline-flex items-center gap-1.5 rounded-full font-medium transition-colors whitespace-nowrap",
                STYLES[variant],
                SIZE_STYLES[size],
                className
            )}
        >
            {dot && (
                <span
                    className={cn("h-1.5 w-1.5 rounded-full shrink-0", DOT_COLORS[variant])}
                />
            )}
            {children}
        </span>
    );
}