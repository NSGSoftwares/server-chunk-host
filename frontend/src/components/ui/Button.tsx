import { cn } from "@/lib/utils";
import { Loader2 } from "lucide-react";
import type { ButtonHTMLAttributes } from "react";

type Variant = "primary" | "secondary" | "ghost" | "danger" | "outline";
type Size = "xs" | "sm" | "md" | "lg";
type FullWidth = boolean;

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
    variant?: Variant;
    size?: Size;
    loading?: boolean;
    icon?: React.ReactNode;
    iconPosition?: "left" | "right";
    fullWidth?: FullWidth;
}

const VARIANTS: Record<Variant, string> = {
    primary:
        "bg-[var(--color-button-primary)] text-[var(--color-button-primary-foreground)] hover:opacity-90 shadow-sm",
    secondary:
        "bg-[var(--color-button-secondary)] text-[var(--color-button-secondary-foreground)] hover:bg-[var(--color-button-secondary-hover)]",
    ghost:
        "hover:bg-[var(--color-muted)] text-[var(--color-foreground)]",
    danger:
        "bg-[var(--color-destructive)] text-[var(--color-destructive-foreground)] hover:opacity-90 shadow-sm",
    outline:
        "border border-[var(--color-border)] bg-[var(--color-button-outline)] hover:bg-[var(--color-button-outline-hover)] text-[var(--color-button-outline-foreground)]",
};

const SIZES: Record<Size, string> = {
    xs: "h-7 min-h-[28px] px-2.5 text-xs gap-1",
    sm: "h-8 min-h-[32px] px-3 text-sm gap-1.5",
    md: "h-9 min-h-[36px] px-4 text-sm gap-2",
    lg: "h-11 min-h-[44px] px-6 text-base gap-2",
};

export function Button({
    children,
    variant = "primary",
    size = "md",
    loading = false,
    icon,
    iconPosition = "left",
    disabled,
    className,
    fullWidth,
    ...props
}: ButtonProps) {
    return (
        <button
            disabled={disabled || loading}
            className={cn(
                "inline-flex items-center justify-center rounded-lg font-medium",
                "transition-all duration-200",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--color-background)]",
                "disabled:pointer-events-none disabled:opacity-50",
                "whitespace-nowrap shrink-0",
                fullWidth && "w-full",
                VARIANTS[variant],
                SIZES[size],
                className
            )}
            {...props}
        >
            {loading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
                icon && iconPosition === "left" && (
                    <span className="shrink-0">{icon}</span>
                )
            )}
            {children}
            {!loading && icon && iconPosition === "right" && (
                <span className="shrink-0">{icon}</span>
            )}
        </button>
    );
}