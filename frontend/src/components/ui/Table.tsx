import { cn } from "@/lib/utils";
import type {
    HTMLAttributes,
    TdHTMLAttributes,
    ThHTMLAttributes,
} from "react";

export function Table({
    children,
    className,
    ...p
}: HTMLAttributes<HTMLTableElement>) {
    return (
        <div className="w-full overflow-x-auto rounded-xl border border-[var(--color-border)] -webkit-overflow-scrolling-touch">
            <table className={cn("w-full min-w-[560px] text-sm", className)} {...p}>
                {children}
            </table>
        </div>
    );
}

export function TableHeader({
    children,
    className,
    ...p
}: HTMLAttributes<HTMLTableSectionElement>) {
    return (
        <thead
            className={cn(
                "bg-[var(--color-muted)] border-b border-[var(--color-border)]",
                className
            )}
            {...p}
        >
            {children}
        </thead>
    );
}

export function TableBody({
    children,
    className,
    ...p
}: HTMLAttributes<HTMLTableSectionElement>) {
    return (
        <tbody
            className={cn(
                "divide-y divide-[var(--color-border)] bg-[var(--color-card)]",
                className
            )}
            {...p}
        >
            {children}
        </tbody>
    );
}

export function TableRow({
    children,
    className,
    ...p
}: HTMLAttributes<HTMLTableRowElement>) {
    return (
        <tr
            className={cn(
                "transition-colors duration-150 hover:bg-[var(--color-muted)]",
                className
            )}
            {...p}
        >
            {children}
        </tr>
    );
}

export function TableHead({
    children,
    className,
    ...p
}: ThHTMLAttributes<HTMLTableCellElement>) {
    return (
        <th
            className={cn(
                "h-10 px-3 sm:px-4 text-left text-[10px] font-semibold uppercase tracking-wider",
                "text-[var(--color-muted-foreground)] whitespace-nowrap",
                className
            )}
            {...p}
        >
            {children}
        </th>
    );
}

export function TableCell({
    children,
    className,
    ...p
}: TdHTMLAttributes<HTMLTableCellElement>) {
    return (
        <td className={cn("px-3 sm:px-4 py-3 text-[var(--color-foreground)]", className)} {...p}>
            {children}
        </td>
    );
}

export function TableEmpty({ message = "No data found" }: { message?: string }) {
    return (
        <tr>
            <td
                colSpan={100}
                className="py-14 text-center text-sm text-[var(--color-muted-foreground)]"
            >
                {message}
            </td>
        </tr>
    );
}
