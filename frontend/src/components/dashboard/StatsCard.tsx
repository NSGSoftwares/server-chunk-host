import { Card, CardContent } from "@/components/ui/Card";
import type { LucideIcon } from "lucide-react";

interface StatsCardProps {
    title: string;
    value: string | number;
    sub: string;
    icon: LucideIcon;
    color: string;
    bg: string;
}

export function StatsCard({
    title,
    value,
    sub,
    icon: Icon,
    color,
    bg,
}: StatsCardProps) {
    return (
        <Card>
            <CardContent className="pt-5">
                <div className="flex items-start justify-between">
                    <div>
                        <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--color-muted-foreground)]">
                            {title}
                        </p>
                        <p className="mt-1 text-2xl font-bold text-[var(--color-foreground)]">
                            {value}
                        </p>
                        <p className="mt-0.5 text-xs text-[var(--color-muted-foreground)]">
                            {sub}
                        </p>
                    </div>
                    <div
                        className={`flex h-10 w-10 items-center justify-center rounded-xl ${bg}`}
                    >
                        <Icon className={`h-5 w-5 ${color}`} />
                    </div>
                </div>
            </CardContent>
        </Card>
    );
}