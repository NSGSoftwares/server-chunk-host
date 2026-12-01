export type AlertSeverity = "INFO" | "WARNING" | "CRITICAL";

export interface Alert {
    id:              string;
    alert_type:      string;
    severity:        AlertSeverity;
    message:         string;
    metric_value:    number;
    threshold_value: number;
    is_resolved:     boolean;
    server_name?:    string;
    resolved_at:     string | null;
    created_at:      string;
}

export interface AlertListParams {
    severity?: string;
    is_resolved?: boolean;
    server_id?: string;
    search?: string;
}