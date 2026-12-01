"use client";

interface Props {
    value: number | null | undefined;
    label?: string;
    size?: number;
    thickness?: number;
}

export function MiniGauge({ value, size = 34, thickness = 4 }: Props) {
    if (value === null || value === undefined) {
        return (
            <div
                className="inline-block rounded-full border-2 border-dashed border-[var(--color-border)]"
                style={{ width: size, height: size }}
            />
        );
    }

    const clamped = Math.max(0, Math.min(100, value));
    const radius = (size - thickness) / 2;
    const circumference = 2 * Math.PI * radius;
    const offset = circumference * (1 - clamped / 100);
    const color =
        clamped >= 90 ? "#ef4444" :
            clamped >= 75 ? "#f59e0b" :
                clamped >= 50 ? "#3b82f6" :
                    "#10b981";

    return (
        <div className="relative inline-flex items-center justify-center" style={{ width: size, height: size }}>
            <svg width={size} height={size} className="-rotate-90">
                <circle
                    cx={size / 2}
                    cy={size / 2}
                    r={radius}
                    fill="none"
                    stroke="var(--color-border)"
                    strokeWidth={thickness}
                    opacity={0.4}
                />
                <circle
                    cx={size / 2}
                    cy={size / 2}
                    r={radius}
                    fill="none"
                    stroke={color}
                    strokeWidth={thickness}
                    strokeDasharray={circumference}
                    strokeDashoffset={offset}
                    strokeLinecap="round"
                />
            </svg>
            <span
                className="absolute text-[9px] font-bold tabular-nums"
                style={{ color }}
            >
                {Math.round(clamped)}%
            </span>
        </div>
    );
}