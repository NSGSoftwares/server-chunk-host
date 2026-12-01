"use client";

import { useState, useRef, useEffect } from "react";
import { createPortal } from "react-dom";
import { ChevronDown, Check } from "lucide-react";
import { cn } from "@/lib/utils";

export const COUNTRY_CODES = [
    { code: "+91", iso: "IN", label: "India" },
    { code: "+1", iso: "US", label: "United States" },
    { code: "+44", iso: "GB", label: "United Kingdom" },
    { code: "+971", iso: "AE", label: "UAE" },
    { code: "+966", iso: "SA", label: "Saudi Arabia" },
    { code: "+65", iso: "SG", label: "Singapore" },
    { code: "+60", iso: "MY", label: "Malaysia" },
    { code: "+62", iso: "ID", label: "Indonesia" },
    { code: "+63", iso: "PH", label: "Philippines" },
    { code: "+880", iso: "BD", label: "Bangladesh" },
    { code: "+94", iso: "LK", label: "Sri Lanka" },
    { code: "+977", iso: "NP", label: "Nepal" },
    { code: "+92", iso: "PK", label: "Pakistan" },
    { code: "+61", iso: "AU", label: "Australia" },
    { code: "+81", iso: "JP", label: "Japan" },
    { code: "+49", iso: "DE", label: "Germany" },
    { code: "+33", iso: "FR", label: "France" },
    { code: "+39", iso: "IT", label: "Italy" },
    { code: "+34", iso: "ES", label: "Spain" },
    { code: "+55", iso: "BR", label: "Brazil" },
    { code: "+27", iso: "ZA", label: "South Africa" },
    { code: "+234", iso: "NG", label: "Nigeria" },
    { code: "+254", iso: "KE", label: "Kenya" },
    { code: "+86", iso: "CN", label: "China" },
    { code: "+82", iso: "KR", label: "South Korea" },
] as const;

export type CountryCode = (typeof COUNTRY_CODES)[number]["code"];

interface PhoneInputProps {
    label?: string;
    countryCode: string;
    number: string;
    onCountryCodeChange: (code: string) => void;
    onNumberChange: (value: string) => void;
    required?: boolean;
    disabled?: boolean;
    className?: string;
    hint?: string;
    error?: string;
    id?: string;
}

function sanitizeLocalNumber(raw: string) {
    return raw.replace(/\D/g, "");
}

export function PhoneInput({
    label = "WhatsApp Phone Number",
    countryCode,
    number,
    onCountryCodeChange,
    onNumberChange,
    required,
    disabled,
    className,
    hint,
    error,
    id = "phone",
}: PhoneInputProps) {
    const [open, setOpen] = useState(false);
    const [position, setPosition] = useState({ top: 0, left: 0, width: 0 });
    const buttonRef = useRef<HTMLButtonElement>(null);
    const dropdownRef = useRef<HTMLDivElement>(null);

    const selected = COUNTRY_CODES.find((c) => c.code === countryCode);

    useEffect(() => {
        if (open && buttonRef.current) {
            const rect = buttonRef.current.getBoundingClientRect();
            setPosition({
                top: rect.bottom + window.scrollY + 6,
                left: rect.left + window.scrollX,
                width: Math.max(rect.width, 240),
            });
        }
    }, [open]);

    useEffect(() => {
        const handler = (e: MouseEvent) => {
            if (
                dropdownRef.current &&
                !dropdownRef.current.contains(e.target as Node) &&
                buttonRef.current &&
                !buttonRef.current.contains(e.target as Node)
            ) {
                setOpen(false);
            }
        };
        document.addEventListener("mousedown", handler);
        return () => document.removeEventListener("mousedown", handler);
    }, []);

    return (
        <div className={cn("space-y-1.5", className)}>
            {label && (
                <label htmlFor={id} className="block text-xs font-medium text-[var(--color-foreground)]">
                    {label}
                    {required && <span className="text-[var(--color-destructive)]"> *</span>}
                </label>
            )}

            <div
                className={cn(
                    "flex rounded-lg border bg-[var(--color-card)] transition-colors",
                    "focus-within:ring-2 focus-within:ring-[var(--color-ring)] focus-within:border-[var(--color-ring)]",
                    error ? "border-[var(--color-destructive)]" : "border-[var(--color-border)]"
                )}
            >
                <button
                    ref={buttonRef}
                    type="button"
                    disabled={disabled}
                    onClick={() => setOpen((prev) => !prev)}
                    className={cn(
                        "flex h-10 items-center gap-1.5 border-r border-[var(--color-border)]",
                        "bg-[var(--color-muted)]/50 px-2.5 text-sm text-[var(--color-foreground)]",
                        "hover:bg-[var(--color-muted)] transition-colors",
                        "disabled:opacity-50 disabled:cursor-not-allowed",
                        open && "bg-[var(--color-muted)]"
                    )}
                >
                    <span className="font-medium whitespace-nowrap">
                        {selected ? `${selected.iso} ${selected.code}` : countryCode}
                    </span>
                    <ChevronDown
                        className={cn(
                            "h-3.5 w-3.5 text-[var(--color-muted-foreground)] transition-transform duration-200",
                            open && "rotate-180"
                        )}
                    />
                </button>

                <input
                    id={id}
                    type="tel"
                    inputMode="numeric"
                    autoComplete="tel-national"
                    disabled={disabled}
                    required={required}
                    maxLength={10}
                    placeholder={countryCode === "+91" ? "9876543210" : "Phone number"}
                    value={number}
                    onChange={(e) => onNumberChange(sanitizeLocalNumber(e.target.value))}
                    className={cn(
                        "min-w-0 flex-1 border-0 bg-transparent px-3 h-10 text-sm",
                        "text-[var(--color-foreground)] outline-none",
                        "placeholder:text-[var(--color-muted-foreground)]",
                        "disabled:opacity-50"
                    )}
                />
            </div>

            {open &&
                createPortal(
                    <div
                        ref={dropdownRef}
                        style={{
                            position: "absolute",
                            top: position.top,
                            left: position.left,
                            width: position.width,
                            backgroundColor: "var(--color-card)",
                        }}
                        className="z-[9999] overflow-hidden rounded-lg border border-[var(--color-border)] shadow-2xl"
                    >
                        <div className="max-h-64 overflow-y-auto py-1">
                            {COUNTRY_CODES.map((c) => {
                                const isSelected = c.code === countryCode;
                                return (
                                    <button
                                        key={`${c.iso}-${c.code}`}
                                        type="button"
                                        onClick={() => {
                                            onCountryCodeChange(c.code);
                                            setOpen(false);
                                        }}
                                        className={cn(
                                            "flex w-full items-center justify-between px-3 py-2 text-sm transition-colors text-left",
                                            "text-[var(--color-foreground)] hover:bg-[var(--color-muted)]",
                                            isSelected &&
                                            "bg-[var(--color-primary)]/15 text-[var(--color-primary)] font-medium"
                                        )}
                                    >
                                        <div className="flex items-center gap-2 min-w-0">
                                            <span className="font-medium w-8">{c.iso}</span>
                                            <span className="text-[var(--color-muted-foreground)]">{c.code}</span>
                                            <span className="text-xs text-[var(--color-muted-foreground)] truncate">
                                                {c.label}
                                            </span>
                                        </div>
                                        {isSelected && <Check className="h-3.5 w-3.5 shrink-0" />}
                                    </button>
                                );
                            })}
                        </div>
                    </div>,
                    document.body
                )}

            {(hint || error) && (
                <p
                    className={cn(
                        "text-[10px]",
                        error ? "text-[var(--color-destructive)]" : "text-[var(--color-muted-foreground)]"
                    )}
                >
                    {error || hint}
                </p>
            )}
        </div>
    );
}

export function buildFullPhone(countryCode: string, localNumber: string): string {
    const local = sanitizeLocalNumber(localNumber);
    const code = countryCode.startsWith("+") ? countryCode : `+${countryCode}`;
    return `${code}${local}`;
}

export function isValidLocalPhone(_countryCode: string, localNumber: string): boolean {
    const local = sanitizeLocalNumber(localNumber);
    return local.length === 10;
}
