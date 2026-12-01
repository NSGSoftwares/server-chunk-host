"use client";

import { useState, useEffect } from "react";
import { formatRelative, COMMAND_LABELS } from "@/lib/utils";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/Card";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { AgentCommand } from "@/types/command.types";
import { commandService } from "@/lib/api";


const STATUS_DOT: Record<string, string> = {
    SUCCESS: "bg-emerald-500",
    FAILED: "bg-red-500",
    PENDING: "bg-blue-500",
    RUNNING: "bg-amber-500",
    RETRYING: "bg-amber-500",
};

export function RecentActivity() {
    const [commands, setCommands] = useState<AgentCommand[]>([]);
    const [isLoading, setIsLoading] = useState(true);

    useEffect(() => {
        let isMounted = true;

        async function fetchRecentCommands() {
            try {
                setIsLoading(true);
                const response = await commandService.list({ page_size: 5 });
                const data: AgentCommand[] = response.results ?? [];
                if (isMounted) setCommands(data);
            } catch (error) {
                console.error(error);
                toast.error("Failed to load recent commands");
            } finally {
                if (isMounted) setIsLoading(false);
            }
        }

        fetchRecentCommands();
        return () => {
            isMounted = false;
        };
    }, []);

    return (
        <Card>
            <CardHeader>
                <CardTitle>Recent Commands</CardTitle>
            </CardHeader>
            <CardContent className="pt-4 space-y-3">
                {isLoading ? (
                    <div className="flex items-center justify-center py-8 text-[var(--color-muted-foreground)]">
                        <Loader2 className="h-5 w-5 animate-spin" />
                    </div>
                ) : commands.length === 0 ? (
                    <p className="py-6 text-center text-xs text-[var(--color-muted-foreground)]">
                        No recent commands
                    </p>
                ) : (
                    commands.map((cmd) => {
                        const typeKey = cmd.command_type as keyof typeof COMMAND_LABELS;
                        const label = COMMAND_LABELS[typeKey] || cmd.command_type;
                        const dot = STATUS_DOT[cmd.status] ?? "bg-amber-500";

                        return (
                            <div key={cmd.id} className="flex items-start gap-2">
                                <span className={`mt-0.5 h-2 w-2 shrink-0 rounded-full ${dot}`} />
                                <div className="flex-1 min-w-0">
                                    <p className="truncate text-xs font-medium text-[var(--color-foreground)]">
                                        {label} → {cmd.user_name ?? "—"}
                                    </p>
                                    {cmd.error_message && (
                                        <p className="truncate text-[10px] text-red-500">
                                            {cmd.error_message}
                                        </p>
                                    )}
                                </div>
                                <span className="shrink-0 text-[10px] text-[var(--color-muted-foreground)]">
                                    {formatRelative(cmd.created_at)}
                                </span>
                            </div>
                        );
                    })
                )}
            </CardContent>
        </Card>
    );
}
