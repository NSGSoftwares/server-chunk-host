import { api } from "./client";

export interface CloudDashboardData {
    user: {
        id: string;
        username: string;
        first_name: string;
        last_name: string;
        full_name: string;
        email: string;
        status: string;
        subscription_type: "VM" | "RENTAL" | null;
        start_date: string | null;
        end_date: string | null;
    };
    server: {
        id: string;
        name: string;
        hostname: string | null;
        connection_host: string | null;
        os_family: string;
        os_version: string | null;
        status: string;
        last_seen_at: string | null;
        online: boolean;
    } | null;
    access: {
        windows_username: string;
        rdp_access: boolean;
        assigned_drive: string;
        block_main_drive: boolean;
        block_control_panel: boolean;
    };
    resources: {
        cpu_cores: number | null;
        ram_limit_gb: number | null;
        storage_quota_gb: number | null;
        max_connections: number | null;
    };
    subscription: {
        plan_name: string;
        type: string;
        status: string;
        valid_from: string;
        valid_until: string;
        price: number | string;
        currency: "INR";
        auto_renew: boolean;
        days_remaining: number;
    } | null;
}

export const cloudDashboardService = {
    get: async (): Promise<CloudDashboardData> => {
        const { data } = await api.get<CloudDashboardData>("/users/me/dashboard/");
        return data;
    },
};
