// src/components/ui/Modal.tsx
"use client";

import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "./Button";

interface ModalProps {
    open: boolean;
    onClose: () => void;
    title: string;
    description?: string;
    children: React.ReactNode;
    footer?: React.ReactNode;
    size?: "sm" | "md" | "lg" | "xl" | "2xl";
    disableOverlayClose?: boolean;
}

const SIZES: Record<NonNullable<ModalProps["size"]>, string> = {
    sm: "max-w-sm",
    md: "max-w-md",
    lg: "max-w-lg",
    xl: "max-w-3xl",
    "2xl": "max-w-5xl",
};

export function Modal({
    open,
    onClose,
    title,
    description,
    children,
    footer,
    size = "md",
    disableOverlayClose = false,
}: ModalProps) {
    const overlayRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const handler = (e: KeyboardEvent) => {
            if (e.key === "Escape") onClose();
        };
        if (open) document.addEventListener("keydown", handler);
        return () => document.removeEventListener("keydown", handler);
    }, [open, onClose]);

    useEffect(() => {
        document.body.style.overflow = open ? "hidden" : "";
        return () => {
            document.body.style.overflow = "";
        };
    }, [open]);

    if (!open) return null;

    return createPortal(
        <div
            ref={overlayRef}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6"
            onClick={(e) => {
                if (disableOverlayClose) return;
                if (e.target === overlayRef.current) onClose();
            }}
            role="dialog"
            aria-modal="true"
            aria-labelledby="modal-title"
        >
            {/* Overlay */}
            <div className="absolute inset-0 bg-black/50 dark:bg-black/60 backdrop-blur-[2px]" />

            {/* Modal shell – explicit var() so it always resolves */}
            <div
                className={cn(
                    "relative w-full flex flex-col max-h-[92vh] overflow-hidden",
                    "rounded-2xl border shadow-2xl",
                    "animate-in fade-in-0 zoom-in-95",
                    SIZES[size]
                )}
                style={{
                    backgroundColor: "var(--color-card)",
                    borderColor: "var(--color-border)",
                    color: "var(--color-foreground)",
                }}
                onClick={(e) => e.stopPropagation()}
            >
                {/* Header */}
                <div
                    className="flex items-start justify-between gap-3 border-b px-5 py-4 sm:px-6 sm:py-5 shrink-0"
                    style={{
                        backgroundColor: "var(--color-card)",
                        borderColor: "var(--color-border)",
                    }}
                >
                    <div className="min-w-0">
                        <h2
                            id="modal-title"
                            className="text-base sm:text-lg font-semibold truncate"
                            style={{ color: "var(--color-foreground)" }}
                        >
                            {title}
                        </h2>
                        {description && (
                            <p
                                className="mt-1 text-xs sm:text-sm line-clamp-2"
                                style={{ color: "var(--color-muted-foreground)" }}
                            >
                                {description}
                            </p>
                        )}
                    </div>
                    <Button
                        variant="ghost"
                        size="xs"
                        onClick={onClose}
                        className="ml-2 shrink-0"
                        aria-label="Close"
                    >
                        <X className="h-4 w-4" />
                    </Button>
                </div>

                {/* Body */}
                <div className="flex-1 overflow-y-auto px-5 py-4 sm:px-6 sm:py-5">
                    {children}
                </div>

                {/* Footer */}
                {footer && (
                    <div
                        className="flex flex-col-reverse sm:flex-row justify-end gap-2 border-t px-5 py-3 sm:px-6 sm:py-4 shrink-0"
                        style={{
                            backgroundColor: "var(--color-card)",
                            borderColor: "var(--color-border)",
                        }}
                    >
                        {footer}
                    </div>
                )}
            </div>
        </div>,
        document.body
    );
}