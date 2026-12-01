"use client";

import { useState, useRef, useEffect, useLayoutEffect, useCallback } from "react";
import { createPortal } from "react-dom";
import { ChevronDown, Check } from "lucide-react";
import { cn } from "@/lib/utils";
import type { ReactNode } from "react";

interface Option {
    label: string;
    value: string | number;
    disabled?: boolean;
}

interface SelectProps {
    label?: string;
    error?: string;
    hint?: string;
    placeholder?: string;
    options: Option[];
    value?: string | number;
    onChange?: (e: { target: { value: string } }) => void;
    required?: boolean;
    disabled?: boolean;
    className?: string;
    buttonClassName?: string;
    leadingIcon?: ReactNode;
}

export function Select({
    label,
    error,
    hint,
    placeholder = "Select an option",
    options,
    value,
    onChange,
    required,
    disabled,
    className,
    buttonClassName,
    leadingIcon,
}: SelectProps) {
    const [open, setOpen] = useState(false);
    const [position, setPosition] = useState({ top: 0, left: 0, width: 0 });
    const buttonRef = useRef<HTMLButtonElement>(null);
    const containerRef = useRef<HTMLDivElement>(null);

    const selected = options.find((o) => String(o.value) === String(value));

    const updatePosition = useCallback(() => {
        if (!buttonRef.current) return;
        const rect = buttonRef.current.getBoundingClientRect();
        setPosition({
            top: rect.bottom + 6,
            left: rect.left,
            width: rect.width,
        });
    }, []);

    useLayoutEffect(() => {
        if (!open) return;
        updatePosition();
        window.addEventListener("scroll", updatePosition, true);
        window.addEventListener("resize", updatePosition);
        return () => {
            window.removeEventListener("scroll", updatePosition, true);
            window.removeEventListener("resize", updatePosition);
        };
    }, [open, updatePosition]);

    useEffect(() => {
        const handler = (e: MouseEvent) => {
            if (
                containerRef.current &&
                !containerRef.current.contains(e.target as Node) &&
                buttonRef.current &&
                !buttonRef.current.contains(e.target as Node)
            ) {
                setOpen(false);
            }
        };
        document.addEventListener("mousedown", handler);
        return () => document.removeEventListener("mousedown", handler);
    }, []);

    const handleSelect = (val: string | number) => {
        onChange?.({ target: { value: String(val) } });
        setOpen(false);
    };

    return (
        <div className={cn("flex flex-col gap-1.5", className)}>
            {label && (
                <label className="text-xs font-medium text-[var(--color-foreground)]">
                    {label}
                    {required && <span className="ml-0.5 text-[var(--color-destructive)]">*</span>}
                </label>
            )}

            <div className="relative">
                <button
                    ref={buttonRef}
                    type="button"
                    disabled={disabled}
                    onClick={() => setOpen((prev) => !prev)}
                    className={cn(
                        "flex h-10 w-full items-center justify-between rounded-lg border px-3 text-sm transition-colors",
                        "bg-[var(--color-control)] text-[var(--color-foreground)] border-[var(--color-input)]",
                        "hover:border-[var(--color-ring)]/60",
                        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)]",
                        "disabled:cursor-not-allowed disabled:opacity-50",
                        error && "border-[var(--color-destructive)]",
                        open && "ring-2 ring-[var(--color-ring)] border-[var(--color-ring)]",
                        buttonClassName
                    )}
                >
                    <span className="flex min-w-0 items-center gap-2">
                        {leadingIcon}
                        <span className={cn("truncate", !selected && "text-[var(--color-muted-foreground)]")}>
                            {selected ? selected.label : placeholder}
                        </span>
                    </span>
                    <ChevronDown
                        className={cn(
                            "h-4 w-4 shrink-0 text-[var(--color-muted-foreground)] transition-transform duration-200",
                            open && "rotate-180"
                        )}
                    />
                </button>

                {open &&
                    createPortal(
                        <div
                            ref={containerRef}
                            style={{
                                position: "fixed",
                                top: position.top,
                                left: position.left,
                                width: position.width,
                                backgroundColor: "var(--color-card)", // solid background
                            }}
                            className={cn(
                                "z-[9999] overflow-hidden rounded-lg border border-[var(--color-border)] shadow-2xl"
                            )}
                        >
                            <div className="max-h-60 overflow-y-auto py-1">
                                {options.map((option) => {
                                    const isSelected = String(option.value) === String(value);
                                    return (
                                        <button
                                            key={option.value}
                                            type="button"
                                            disabled={option.disabled}
                                            onClick={() => !option.disabled && handleSelect(option.value)}
                                            className={cn(
                                                "flex w-full items-center justify-between px-3 py-2.5 text-sm transition-colors text-left",
                                                option.disabled
                                                    ? "cursor-not-allowed opacity-50 text-[var(--color-muted-foreground)]"
                                                    : "text-[var(--color-foreground)] hover:bg-[var(--color-muted)]",
                                                isSelected &&
                                                "bg-[var(--color-primary)]/15 text-[var(--color-primary)] font-medium"
                                            )}
                                        >
                                            <span>{option.label}</span>
                                            {isSelected && <Check className="h-4 w-4 shrink-0" />}
                                        </button>
                                    );
                                })}
                            </div>
                        </div>,
                        document.body
                    )}
            </div>

            {error && <p className="text-xs text-[var(--color-destructive)]">{error}</p>}
            {hint && !error && (
                <p className="text-xs text-[var(--color-muted-foreground)]">{hint}</p>
            )}
        </div>
    );
}