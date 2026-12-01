import axios, { isAxiosError } from "axios";
import { useAuthStore } from "@/store/authStore";

// ─── Axios Instance ─────────────────────────────────────────
export const api = axios.create({
    baseURL: process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000/api/v1",
    headers: { "Content-Type": "application/json" },
});

// ─── Request Interceptor: Attach JWT Token ──────────────────
api.interceptors.request.use(
    (config) => {
        const token = useAuthStore.getState().accessToken;
        if (token && config.headers) {
            config.headers.Authorization = `Bearer ${token}`;
        }
        return config;
    },
    (error) => Promise.reject(error)
);

// ─── Response Interceptor: Wait for Pending Agent Commands & Auto Refresh Token ───
async function waitForPendingAgentCommand(response: any) {
    const commandId = response?.data?.command_id;
    if (!commandId) return response;

    // Poll until all retries complete (SUCCESS or FAILED), up to 10 minutes
    const maxPolls = 400;
    let consecutiveErrors = 0;
    for (let i = 0; i < maxPolls; i++) {
        await new Promise((resolve) => setTimeout(resolve, 1500));
        let cmd: {
            id: string;
            command_type: string;
            status: string;
            attempts: number;
            max_attempts: number;
            error_message?: string;
            user_id?: string | null;
        };
        try {
            const res = await api.get(`/commands/${commandId}/status/`);
            cmd = res.data;
            consecutiveErrors = 0;
        } catch (pollErr: any) {
            const pollStatus = pollErr?.response?.status;
            // Fail fast on auth/not-found errors; tolerate brief network/5xx hiccups while command is retrying
            if (pollStatus === 401 || pollStatus === 403 || pollStatus === 404) {
                return Promise.reject(pollErr);
            }
            consecutiveErrors += 1;
            if (consecutiveErrors >= 5) {
                return Promise.reject(pollErr);
            }
            continue;
        }

        if (cmd.status === "SUCCESS") {
            const url = String(response.config?.url || "");
            const method = String(response.config?.method || "").toLowerCase();
            if (cmd.user_id && method !== "delete" && url.startsWith("/users/") && !url.includes("/reset-password")) {
                const { data: updatedUser } = await api.get(`/users/${cmd.user_id}/`);
                return { ...response, status: 200, data: updatedUser };
            }
            return { ...response, status: 200, data: { ...response.data, pending: false, status: "SUCCESS" } };
        }

        if (cmd.status === "FAILED") {
            const errMsg = cmd.error_message || `Agent command ${cmd.command_type} failed after ${cmd.attempts}/${cmd.max_attempts} attempts.`;
            const err: any = new Error(errMsg);
            err.isAxiosError = true;
            err.response = {
                status: 422,
                data: {
                    detail: errMsg,
                    command_id: cmd.id,
                    command_status: cmd.status,
                },
            };
            return Promise.reject(err);
        }
    }

    const timeoutMsg = "Agent command is still pending after 10 minutes. Check Agent Commands for status.";
    const timeoutErr: any = new Error(timeoutMsg);
    timeoutErr.isAxiosError = true;
    timeoutErr.response = { status: 504, data: { detail: timeoutMsg } };
    return Promise.reject(timeoutErr);
}

api.interceptors.response.use(
    async (response) => {
        if (response.status === 202 && response.data?.pending && response.data?.command_id) {
            return waitForPendingAgentCommand(response);
        }
        return response;
    },
    async (error) => {
        const originalRequest = error.config;

        // Check if error is 401 (Unauthorized) and request hasn't been retried yet
        if (error.response?.status === 401 && originalRequest && !originalRequest._retry) {
            originalRequest._retry = true;
            const refreshToken = useAuthStore.getState().refreshToken;

            if (refreshToken) {
                try {
                    const refreshUrl = `${
                        process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000/api/v1"
                    }/auth/token/refresh/`;

                    const { data } = await axios.post(refreshUrl, { refresh: refreshToken });

                    // Update token in Zustand store
                    useAuthStore.getState().updateTokens({ access: data.access });

                    // Retry original request with new token
                    originalRequest.headers.Authorization = `Bearer ${data.access}`;
                    return api(originalRequest);
                } catch (refreshError) {
                    // Token refresh failed -> Clear session and redirect to login
                    useAuthStore.getState().clearAuth();
                    if (typeof window !== "undefined") {
                        window.location.href = "/admin/login";
                    }
                    return Promise.reject(refreshError);
                }
            } else {
                // No refresh token available -> Clear auth
                useAuthStore.getState().clearAuth();
            }
        }

        return Promise.reject(error);
    }
);

// ─── Types ──────────────────────────────────────────────────
export interface PaginatedResponse<T> {
    count: number;
    next: string | null;
    previous: string | null;
    results: T[];
    total_pages: number;
    current_page: number;
}

export interface ApiError {
    message: string;
    detail?: string;
    errors?: Record<string, string[]>;
}

// Helper to extract clean text from HTML error pages
function extractTextFromHtml(html: string): string {
    try {
        const titleMatch = html.match(/<title>(.*?)<\/title>/i);
        if (titleMatch && titleMatch[1]) {
            return titleMatch[1].replace(/&[^;]+;/g, " ").trim();
        }
        const h1Match = html.match(/<h1>(.*?)<\/h1>/i);
        if (h1Match && h1Match[1]) {
            return h1Match[1].replace(/<[^>]+>/g, "").trim();
        }
    } catch {
        /* fallback */
    }
    return "Server error occurred (HTML response)";
}

// ─── Error Parser ───────────────────────────────────────────
export function getErrorMessage(error: unknown): string {
    if (!error) return "An unknown error occurred.";
    if (typeof error === "string") {
        if (error.includes("<html") || error.includes("<!DOCTYPE")) {
            return extractTextFromHtml(error);
        }
        return error;
    }

    if (isAxiosError(error)) {
        const status = error.response?.status;
        const data = error.response?.data;

        if (!error.response) {
            return error.message || "Network error. Unable to reach the server.";
        }

        if (typeof data === "string") {
            if (data.includes("<html") || data.includes("<!DOCTYPE")) {
                const title = extractTextFromHtml(data);
                if (status === 404) return `Record not found (404): ${title}`;
                if (status === 500) return `Server error (500): ${title}`;
                return title;
            }
            return data;
        }

        if (typeof data === "object" && data !== null) {
            const record = data as Record<string, unknown>;

            if (record.detail && typeof record.detail === "string") return record.detail;
            if (record.message && typeof record.message === "string" && record.code !== "error_400") {
                return record.message;
            }

            if (record.details && typeof record.details === "object") {
                const details = record.details as Record<string, unknown>;
                const messages: string[] = [];

                for (const [field, errors] of Object.entries(details)) {
                    if (Array.isArray(errors)) {
                        messages.push(`${field}: ${errors.join(", ")}`);
                    } else if (typeof errors === "string") {
                        messages.push(`${field}: ${errors}`);
                    }
                }
                if (messages.length > 0) return messages.join(" | ");
            }

            const messages: string[] = [];
            for (const [key, value] of Object.entries(record)) {
                if (key === "message" || key === "code" || key === "detail") continue;
                if (Array.isArray(value)) {
                    messages.push(`${key}: ${value.join(", ")}`);
                } else if (typeof value === "string") {
                    messages.push(`${key}: ${value}`);
                }
            }
            if (messages.length > 0) return messages.join(" | ");

            if (record.message) return String(record.message);
            if (record.detail) return String(record.detail);
        }

        if (status === 401) return "Session expired. Please log in again.";
        if (status === 404) return "Requested record was not found.";
        if (status === 500) return "Internal server error. Check backend logs.";
    }

    if (error instanceof Error) return error.message;

    return "An unexpected error occurred.";
}