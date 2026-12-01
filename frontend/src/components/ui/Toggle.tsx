"use client";

interface ToggleProps {
    checked: boolean;
    onChange: (v: boolean) => void;
    label?: string;
    disabled?: boolean;
}

export function Toggle({ checked, onChange, label, disabled }: ToggleProps) {
    return (
        <label className="inline-flex cursor-pointer items-center gap-3">
            <button
                type="button"
                role="switch"
                aria-checked={checked}
                disabled={disabled}
                onClick={() => onChange(!checked)}
                className={[
                    "relative h-6 w-11 rounded-full transition-colors duration-200",
                    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)]",
                    "disabled:cursor-not-allowed disabled:opacity-50",
                    checked ? "bg-[var(--color-primary)]" : "bg-[var(--color-muted)]",
                ].join(" ")}
            >
                <span
                    className={[
                        "absolute top-0.5 h-5 w-5 rounded-full bg-white shadow-sm",
                        "transition-transform duration-200",
                        checked ? "translate-x-5" : "translate-x-0.5",
                    ].join(" ")}
                />
            </button>
            {label && (
                <span className="text-sm text-[var(--color-foreground)]">{label}</span>
            )}
        </label>
    );
}