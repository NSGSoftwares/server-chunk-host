import { cn } from "@/lib/utils";
import { forwardRef, type TextareaHTMLAttributes } from "react";

interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
    label?: string;
    error?: string;
    hint?: string;
}

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(
    ({ label, error, hint, className, id, ...props }, ref) => {
        const inputId = id ?? label?.toLowerCase().replace(/\s+/g, "_");

        return (
            <div className="flex flex-col gap-1.5">
                {label && (
                    <label
                        htmlFor={inputId}
                        className="text-xs font-medium text-[var(--color-foreground)]"
                    >
                        {label}
                        {props.required && (
                            <span className="ml-0.5 text-[var(--color-destructive)]">*</span>
                        )}
                    </label>
                )}
                <textarea
                    ref={ref}
                    id={inputId}
                    className={cn(
                        "w-full resize-none rounded-lg border px-3 py-2 text-sm",
                        "bg-[var(--color-card)] text-[var(--color-foreground)]",
                        "border-[var(--color-input)]",
                        "placeholder:text-[var(--color-muted-foreground)]",
                        "transition-colors duration-200",
                        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)] focus-visible:border-[var(--color-ring)]",
                        "disabled:cursor-not-allowed disabled:opacity-50",
                        error &&
                        "border-[var(--color-destructive)] focus-visible:ring-[var(--color-destructive)]",
                        className
                    )}
                    rows={3}
                    {...props}
                />
                {error && (
                    <p className="text-xs text-[var(--color-destructive)]">{error}</p>
                )}
                {hint && !error && (
                    <p className="text-xs text-[var(--color-muted-foreground)]">{hint}</p>
                )}
            </div>
        );
    }
);

Textarea.displayName = "Textarea";