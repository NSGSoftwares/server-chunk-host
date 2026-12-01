"use client";

import { cn, metricTextColor, metricStroke } from "@/lib/utils";

interface Props {
    label: string;
    value: number;
    detail?: string;
    size?: "sm" | "md" | "lg";
    className?: string;
}

const DIM = {
    sm: { px: 80, stroke: 7, text: "text-xl" },
    md: { px: 108, stroke: 9, text: "text-2xl" },
    lg: { px: 136, stroke: 11, text: "text-3xl" },
};

export function MetricGauge({ label, value, detail, size = "md", className }: Props) {
    // Clamp and guard value to avoid runtime crashes during loading/undefined states
    const safeValue = Math.min(100, Math.max(0, Number.isFinite(value) ? value : 0));

    const d = DIM[size];
    const r = (d.px - d.stroke * 2) / 2;
    const circ = 2 * Math.PI * r;
    const arc = circ * 0.75;
    const offset = arc - (safeValue / 100) * arc;

    return (
        <div className={cn("flex flex-col items-center gap-2", className)}>
            <div
                className="relative"
                style={{ width: d.px, height: d.px }}
                role="meter"
                aria-label={label}
                aria-valuenow={Math.round(safeValue)}
                aria-valuemin={0}
                aria-valuemax={100}
            >
                <svg width={d.px} height={d.px} className="-rotate-[135deg]">
                    {/* Background Track */}
                    <circle
                        cx={d.px / 2}
                        cy={d.px / 2}
                        r={r}
                        fill="none"
                        strokeWidth={d.stroke}
                        strokeDasharray={`${arc} ${circ}`}
                        strokeLinecap="round"
                        className="stroke-[var(--color-muted)]"
                    />
                    {/* Animated Metric Fill */}
                    <circle
                        cx={d.px / 2}
                        cy={d.px / 2}
                        r={r}
                        fill="none"
                        stroke={metricStroke(safeValue)}
                        strokeWidth={d.stroke}
                        strokeDasharray={`${arc} ${circ}`}
                        strokeDashoffset={offset}
                        strokeLinecap="round"
                        style={{ transition: "stroke-dashoffset 0.5s ease, stroke 0.5s ease" }}
                    />
                </svg>

                {/* Percentage Display */}
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                    <span className={cn("font-bold leading-none", d.text, metricTextColor(safeValue))}>
                        {safeValue.toFixed(0)}
                        <span className="text-xs font-normal text-[var(--color-muted-foreground)]">%</span>
                    </span>
                </div>
            </div>

            <div className="text-center">
                <p className="text-sm font-medium text-[var(--color-foreground)]">{label}</p>
                {detail && <p className="text-xs text-[var(--color-muted-foreground)]">{detail}</p>}
            </div>
        </div>
    );
}