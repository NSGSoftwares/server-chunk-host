import { cn } from "@/lib/utils";
import { forwardRef, type InputHTMLAttributes } from "react";

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
    label?: string;
    error?: string;
    hint?: string;
    leftIcon?: React.ReactNode;
    rightIcon?: React.ReactNode;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(
    ({ label, error, hint, leftIcon, rightIcon, className, id, disabled, ...props }, ref) => {
        const inputId = id ?? label?.toLowerCase().replace(/\s+/g, "_");

        return (
            <div className="flex flex-col gap-1.5 cursor-default">   {/* ← force default here */}
                {label && (
                    <label
                        htmlFor={inputId}
                        className="text-xs sm:text-sm font-medium text-[var(--color-foreground)] cursor-default select-none"
                    >
                        {label}
                        {props.required && (
                            <span className="ml-0.5 text-[var(--color-destructive)]">*</span>
                        )}
                    </label>
                )}

                <div className="relative flex items-center cursor-default">  {/* ← also here */}
                    {leftIcon && (
                        <span className="absolute left-3 text-[var(--color-muted-foreground)] pointer-events-none z-10">
                            {leftIcon}
                        </span>
                    )}

                    <input
                        ref={ref}
                        id={inputId}
                        disabled={disabled}
                        readOnly={disabled || props.readOnly}
                        className={cn(
                            "h-10 w-full min-h-[40px] rounded-lg border border-[var(--color-input)]",
                            "bg-[var(--color-control)] px-3 text-sm text-[var(--color-foreground)]",
                            "placeholder:text-[var(--color-muted-foreground)]",
                            "transition-colors duration-200",
                            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)] focus-visible:border-[var(--color-ring)]",
                            // Only the real input gets text cursor
                            "cursor-text",
                            "disabled:cursor-not-allowed disabled:opacity-50 disabled:select-none disabled:bg-[var(--color-muted)]/40",
                            leftIcon && "pl-9",
                            rightIcon && "pr-9",
                            error && "border-[var(--color-destructive)] focus-visible:ring-[var(--color-destructive)]",
                            className
                        )}
                        {...props}
                    />

                    {rightIcon && (
                        <span className="absolute right-3 text-[var(--color-muted-foreground)]">
                            {rightIcon}
                        </span>
                    )}
                </div>

                {error && <p className="text-xs text-[var(--color-destructive)] cursor-default">{error}</p>}
                {hint && !error && (
                    <p className="text-xs text-[var(--color-muted-foreground)] cursor-default">{hint}</p>
                )}
            </div>
        );
    }
);

Input.displayName = "Input";