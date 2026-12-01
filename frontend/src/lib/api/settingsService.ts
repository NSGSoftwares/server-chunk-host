import { isAxiosError, type AxiosResponse } from "axios";
import { api } from "./client";

export interface PublicSettings {
    password_min_length: number;
    wa_enabled: boolean;
}

export interface PricingTier {
    id?: string;
    badge: string;
    cpu_price_per_core: number;
    ram_price_per_gb: number;
    ssd_price_per_gb: number;
    discount_percentage: number;
    is_active: boolean;
}

export interface WhatsAppTemplateItem {
    id: string;
    name: string;
    language: string;
    category: "AUTHENTICATION" | "UTILITY" | "MARKETING";
    label: string;
    description?: string;
    is_active?: boolean;
}

export interface VariableSuggestionItem {
    param: string;
    variable: string;
    description: string;
    example: string;
}

export interface PresetLabelItem {
    label: string;
    title: string;
}

export interface PricingConfig {
    basic_cpu: number; basic_ram: number; basic_ssd: number;
    cpu_price: number; ram_price1: number; ram_price2: number; ssd_price: number; ram_cpu_ratio: number;
    add_monthly: number; add_quarterly: number; add_semiannual: number; add_annual: number;
    gst_rate: number;
    maintenance_charge: number;
    rental_base_price: number;
    expiry_relaxation_days: number;
    expiry_notify_days: number;
    expiry_notify_wa_enabled?: boolean;
    expiry_notify_wa_template_label?: string;
    relaxation_wa_enabled?: boolean;
    relaxation_wa_template_label?: string;
    expiry_daily_delivery_time?: string;
    preset_labels?: PresetLabelItem[];
    configured_templates?: WhatsAppTemplateItem[];
    tiers: PricingTier[];
}

export interface PaymentMethodConfig {
    code: "UPI" | "BANK" | "OTHER";
    label: string;
    enabled: boolean;
    upi_id: string;
    payee_name: string;
    bank_name: string;
    account_name: string;
    account_number: string;
    ifsc: string;
    branch: string;
    instructions: string;
}

export interface PaymentConfig {
    methods: PaymentMethodConfig[];
    instructions: string;
}

export interface WhatsappSettings {
    api_url: string;
    api_token: string;
    api_token_configured?: boolean;
    clear_api_token?: boolean;
    vendor_uid: string;
    phone_number_id?: string;
    templates?: WhatsAppTemplateItem[];
    otp_template_name?: string;
    otp_template_language?: string;
    otp_template_category: "AUTHENTICATION";
    notification_template_name?: string;
    notification_template_language?: string;
    is_enabled: boolean;
    variable_suggestions?: Record<string, VariableSuggestionItem[]>;
    preset_labels?: PresetLabelItem[];
}

export type WhatsappTestType = "message" | "otp";

export interface WhatsappTestPayload {
    phone: string;
    type: WhatsappTestType;
    message?: string;
}

export interface WhatsappTestResult {
    message: string;
}

export interface SmtpSettings {
    host: string;
    port: number;
    username: string;
    password: string;
    password_configured: boolean;
    clear_password?: boolean;
    use_tls: boolean;
    from_email: string;
    from_name: string;
}

export interface SecuritySettings {
    login_rate_limit_per_minute: number;
    session_timeout_minutes: number;
    max_login_attempts: number;
    lockout_minutes: number;
    password_min_length: number;
    force_password_change_days: number;
}

export interface AlertThresholds {
    cpu_threshold: number;
    ram_threshold: number;
    disk_threshold: number;
    notify_email: boolean;
    notify_whatsapp: boolean;
}

export type DatabaseBackupFrequency = "DAILY" | "WEEKLY" | "MONTHLY";
export type LocalBackupFormat = "json" | "accdb";
export type UserImportTemplateFormat = "json" | "accdb";

export interface UserImportField {
    key: string;
    label: string;
    required: boolean;
}

export interface UserImportMapping {
    fields: UserImportField[];
    mapping: Record<string, string>;
}

export interface UserImportPreview {
    format: "json" | "access";
    columns?: string[];
    rows?: Record<string, unknown>[];
    row_count?: number;
    table_name?: string;
    tables?: { name: string; columns: string[] }[];
}

export interface UserImportResult {
    created: number;
    skipped: number;
    total: number;
    errors: { row: number; username: string; message: string }[];
}

export interface DatabaseSettings {
    last_backup_at: string | null;
    last_server_backup_at: string | null;
    last_local_backup_at: string | null;
    last_remote_backup_at: string | null;
    auto_backup_enabled: boolean;
    auto_backup_hour: number;
    auto_backup_frequency: DatabaseBackupFrequency;
    auto_backup_weekday: number;
    auto_backup_month_day: number;
    retention_days: number;
    remote_backup_enabled: boolean;
    remote_backup_protocol: "FTP" | "SFTP";
    remote_backup_host: string;
    remote_backup_port: number;
    remote_backup_username: string;
    remote_backup_password?: string;
    clear_remote_backup_password?: boolean;
    remote_backup_password_configured: boolean;
    remote_backup_path: string;
    ftp_use_tls: boolean;
    sftp_host_key_fingerprint: string;
}

export interface DatabaseBackupStatus {
    status: "PENDING" | "STARTED" | "SUCCESS" | "FAILURE" | string;
    message?: string;
    result?: {
        remote_uploaded: boolean;
        remote_protocol: "FTP" | "SFTP" | null;
    };
}

export interface RentalSettings {
    rental_base_price: number;
    rental_server_ids: string[];
}

export const settingsService = {

    getPublic: async (): Promise<PublicSettings> => {
        const { data } = await api.get("/settings/public/");
        return data;
    },

    // Pricing
    getPricing: async () => {
        const { data } = await api.get<PricingConfig>("/settings/pricing/");
        return data;
    },
    savePricing: async (payload: PricingConfig) => {
        const { data } = await api.put<PricingConfig>("/settings/pricing/", payload);
        return data;
    },
    getPaymentConfig: async (): Promise<PaymentConfig> => (await api.get("/settings/payments/")).data,
    savePaymentConfig: async (payload: PaymentConfig): Promise<PaymentConfig> =>
        (await api.put("/settings/payments/", payload)).data,
    getPaymentInfo: async (): Promise<PaymentConfig> => (await api.get("/settings/payment-info/")).data,
    getPricingQuote: async (params: { user_id: string; type: "VM" | "RENTAL"; duration: string }) =>
        (await api.get("/settings/pricing/quote/", { params })).data,

    getRental: async (): Promise<RentalSettings> =>
        (await api.get("/settings/rental/")).data,
    saveRental: async (payload: RentalSettings) =>
        (await api.put("/settings/rental/", payload)).data,

    // WhatsApp
    getWhatsapp: async (): Promise<WhatsappSettings> =>
        (await api.get("/settings/whatsapp/")).data,
    saveWhatsapp: async (payload: WhatsappSettings) =>
        (await api.put("/settings/whatsapp/", payload)).data,
    testWhatsapp: async (payload: WhatsappTestPayload): Promise<WhatsappTestResult> =>
        (await api.post("/settings/whatsapp/test/", payload)).data,

    // SMTP
    getSmtp: async (): Promise<SmtpSettings> =>
        (await api.get("/settings/smtp/")).data,
    saveSmtp: async (payload: SmtpSettings) =>
        (await api.put("/settings/smtp/", payload)).data,
    testSmtp: async (to_email: string) =>
        (await api.post("/settings/smtp/test/", { to_email })).data,

    // Security
    getSecurity: async (): Promise<SecuritySettings> =>
        (await api.get("/settings/security/")).data,
    saveSecurity: async (payload: SecuritySettings) =>
        (await api.put("/settings/security/", payload)).data,

    // Alerts
    getAlertThresholds: async (): Promise<AlertThresholds> =>
        (await api.get("/settings/alerts/")).data,
    saveAlertThresholds: async (payload: AlertThresholds) =>
        (await api.put("/settings/alerts/", payload)).data,

    // Database
    getDatabase: async (): Promise<DatabaseSettings> =>
        (await api.get("/settings/database/")).data,
    saveDatabase: async (payload: Partial<DatabaseSettings>) =>
        (await api.put("/settings/database/", payload)).data,
    runBackup: async () =>
        (await api.post("/settings/database/backup/")).data,
    getBackupStatus: async (taskId: string): Promise<DatabaseBackupStatus> =>
        (await api.get(`/settings/database/backup/${encodeURIComponent(taskId)}/`)).data,
    downloadLocalBackup: async (format: LocalBackupFormat = "json"): Promise<void> => {
        let response: AxiosResponse<Blob>;
        try {
            response = await api.get(`/settings/database/local-backup/?export_format=${format}`, {
                responseType: "blob",
            });
        } catch (error) {
            if (
                !isAxiosError(error)
                || !error.response
                || !(error.response.data instanceof Blob)
            ) {
                throw error;
            }
            const bodyText = await error.response.data.text();
            let message = `Backup request failed (HTTP ${error.response.status}).`;
            try {
                const body = JSON.parse(bodyText);
                message = body.detail || body.message || message;
            } catch {
                if (bodyText.trim()) message = bodyText.slice(0, 300);
            }
            throw new Error(message);
        }

        if (response.status < 200 || response.status >= 300) {
            throw new Error(`Backup request failed (HTTP ${response.status}).`);
        }
        const disposition = String(response.headers["content-disposition"] || "");
        const filename = disposition.match(/filename="?([^"]+)"?/i)?.[1]
            || `cloudpanel-${new Date().toISOString().replace(/[-:]/g, "").slice(0, 15)}.${format}`;
        const url = window.URL.createObjectURL(response.data as Blob);
        const anchor = document.createElement("a");
        anchor.href = url;
        anchor.download = filename;
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
        window.URL.revokeObjectURL(url);
    },
    getUserImportMapping: async (): Promise<UserImportMapping> =>
        (await api.get("/settings/database/user-import/mapping/")).data,
    saveUserImportMapping: async (mapping: Record<string, string>): Promise<UserImportMapping> =>
        (await api.put("/settings/database/user-import/mapping/", { mapping })).data,
    previewUserImport: async (file: File, tableName?: string): Promise<UserImportPreview> => {
        const form = new FormData();
        form.append("file", file);
        if (tableName) form.append("table_name", tableName);
        return (await api.post("/settings/database/user-import/preview/", form, {
            headers: { "Content-Type": "multipart/form-data" },
        })).data;
    },
    importUsers: async (file: File, tableName: string, defaultServerId: string): Promise<UserImportResult> => {
        const form = new FormData();
        form.append("file", file);
        if (tableName) form.append("table_name", tableName);
        if (defaultServerId) form.append("default_server_id", defaultServerId);
        return (await api.post("/settings/database/user-import/", form, {
            headers: { "Content-Type": "multipart/form-data" },
        })).data;
    },
    downloadUserImportTemplate: async (format: UserImportTemplateFormat): Promise<void> => {
        const response = await api.get(`/settings/database/user-import/template/?template_format=${format}`, { responseType: "blob" });
        const url = window.URL.createObjectURL(response.data as Blob);
        const anchor = document.createElement("a");
        anchor.href = url;
        anchor.download = `cloudpanel-user-import-template.${format}`;
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
        window.URL.revokeObjectURL(url);
    },
};
