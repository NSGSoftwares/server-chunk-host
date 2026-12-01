import { isAxiosError } from "axios";
import { api, type PaginatedResponse } from "./client";

export type ReportType = "BILLING" | "USAGE" | "AUDIT" | "USERS";
export type ReportStatus = "READY" | "GENERATING" | "FAILED";

export interface Report {
    id: string;
    title: string;
    report_type: ReportType;
    date_from: string;
    date_to: string;
    status: ReportStatus;
    created_at: string;
    download_url: string | null;
}

const emptyPage = (): PaginatedResponse<Report> => ({
    count: 0,
    next: null,
    previous: null,
    results: [],
    total_pages: 1,
    current_page: 1,
});

export const reportService = {
    list: async (params: { page?: number; search?: string } = {}): Promise<PaginatedResponse<Report>> => {
        try {
            const { data } = await api.get<PaginatedResponse<Report>>("/reports/", { params });
            return data;
        } catch (error) {
            if (isAxiosError(error) && error.response?.status === 404) {
                return emptyPage();
            }
            throw error;
        }
    },

    generate: async (payload: {
        report_type: ReportType;
        date_from: string;
        date_to: string;
    }): Promise<Report> => {
        const { data } = await api.post<Report>("/reports/generate/", payload);
        return data;
    },

    /** Prefer download_url; fall back to authenticated blob endpoint */
    download: async (report: Report): Promise<void> => {
        // 1) Direct URL if backend provided one
        if (report.download_url) {
            window.open(report.download_url, "_blank", "noopener,noreferrer");
            return;
        }

        // 2) Authenticated download endpoint
        const response = await api.get(`/reports/${report.id}/download/`, {
            responseType: "blob",
            validateStatus: (s) => s < 500,
        });

        if (response.status === 404 || response.status === 204) {
            throw new Error("Report file is not available yet.");
        }

        const contentType = String(response.headers["content-type"] || "");
        // If API returned JSON error as blob, surface it
        if (contentType.includes("application/json")) {
            const text = await (response.data as Blob).text();
            const json = JSON.parse(text);
            throw new Error(json.detail || json.message || "Download failed");
        }

        const disposition = String(response.headers["content-disposition"] || "");
        const match = disposition.match(/filename="?([^"]+)"?/i);
        const filename =
            match?.[1] ||
            `${report.title.replace(/[^\w.-]+/g, "_")}.csv`;

        const url = window.URL.createObjectURL(response.data as Blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        a.remove();
        window.URL.revokeObjectURL(url);
    },

    remove: async (id: string): Promise<void> => {
        await api.delete(`/reports/${id}/`);
    },

    bulkRemove: async (ids: string[]): Promise<void> => {
        await api.post("/reports/bulk-delete/", { ids });
    },
};