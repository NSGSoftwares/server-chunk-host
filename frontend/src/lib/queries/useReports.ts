"use client";

import { useQuery } from "@tanstack/react-query";
import { reportService } from "@/lib/api/reportService";

export function useReports(params: { search?: string; page?: number } = {}) {
    return useQuery({
        queryKey: ["reports", params],
        queryFn: () => reportService.list(params),
        retry: false, // Prevents React Query from spamming the 404 endpoint
    });
}
