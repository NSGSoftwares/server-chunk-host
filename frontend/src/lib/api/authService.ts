import { api } from "./client";
import type { Role } from "@/types/rbac.types";

export interface LoginPayload {
    username: string;
    password: string;
}

export interface LoginResponse {
    access: string;
    refresh: string;
    user: {
        id: string;
        username: string;
        email: string;
        role: Role | "CLOUD_USER";
        employer_type?: "SYSTEM" | "PARTNER" | "RESELLER";
        is_active: boolean;
    };
}

export interface MyPrivileges {
    role: Role;
    employer_type?: "SYSTEM" | "PARTNER" | "RESELLER";
    privileges: string[];
    delegatable_privileges?: string[];
}

export const authService = {
    // ─── Logins (Role Isolated) ────────────────────────
    adminLogin: async (payload: LoginPayload): Promise<LoginResponse> => {
        const { data } = await api.post<LoginResponse>("/auth/admin/login/", payload);
        return data;
    },

    employeeLogin: async (payload: LoginPayload): Promise<LoginResponse> => {
        const { data } = await api.post<LoginResponse>("/auth/employee/login/", payload);
        return data;
    },

    sellerLogin: async (payload: LoginPayload): Promise<LoginResponse> => {
        const { data } = await api.post<LoginResponse>("/auth/sellers/login/", payload);
        return data;
    },

    userLogin: async (payload: LoginPayload): Promise<LoginResponse> => {
        const { data } = await api.post<LoginResponse>("/auth/user/login/", payload);
        return data;
    },

    // ─── Core Auth ─────────────────────────────────────
    logout: async (refresh: string): Promise<void> => {
        await api.post("/auth/logout/", { refresh });
    },

    me: async () => {
        const { data } = await api.get("/auth/me/");
        return data;
    },

    myPrivileges: async (): Promise<MyPrivileges> => {
        const { data } = await api.get<MyPrivileges>("/rbac/me/privileges/");
        return data;
    },

    // ─── OTP (WhatsApp) & Recovery ─────────────────────
    sendWhatsappOtp: async (phone: string) => {
        const { data } = await api.post("/auth/otp/send/", { phone });
        return data;
    },

    verifyOtp: async (phone: string, otp: string) => {
        const { data } = await api.post("/auth/otp/verify/", { phone, otp });
        return data;
    },

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    resetPasswordWithOtp: async (payload: any) => {
        const { data } = await api.post("/auth/password/reset/otp/", payload);
        return data;
    },

    // ─── Seller (Partner/Reseller) Self-Registration ────
    // Cloud User self-registration is DISABLED (backend returns 410).
    // Partner/Reseller can still apply; account lands in PENDING status awaiting admin approval.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    registerSeller: async (payload: any) => {
        const { data } = await api.post("/auth/register/seller/", payload);
        return data;
    },
};
