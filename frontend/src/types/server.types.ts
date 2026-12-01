export type ServerStatus =
    | "ONLINE"
    | "OFFLINE"
    | "DEGRADED"
    | "UNREGISTERED";

export type OSFamily =
    | "windows"
    | "ubuntu"
    | "debian"
    | "centos"
    | "cloudlinux"
    | "rhel"
    | "fedora"
    | "alpine"
    | "arch"
    | "linux"
    | "unknown";

export interface Server {
    id: string;
    name: string;
    hostname?: string | null;
    agent_host?: string;
    ip_address?: string | null;
    bm_machine?: string;
    user_connection_host?: string;
    user_connection_ip?: string | null;
    group: string | null;

    // Agent connection configuration.
    port: number;
    use_https: boolean;

    os_family: OSFamily;
    os_version: string;
    kernel: string | null;
    arch: string | null;

    agent_version: string | null;
    status: ServerStatus;
    last_seen_at: string | null;
    registered_at: string;
    notes: string | null;

    // Hardware
    cpu_model: string | null;
    cpu_cores: number | null;
    cpu_mhz: number | null;
    ram_total_mb: number | null;
    swap_total_mb: number | null;
    disk_total_gb: number | null;

    // Latest snapshot
    cpu_percent: number | null;
    ram_used_mb: number | null;
    ram_percent: number | null;
    swap_used_mb: number | null;
    disk_used_gb: number | null;
    disk_percent: number | null;
    load_1: number | null;
    load_5: number | null;
    load_15: number | null;
    net_in_bps: number | null;
    net_out_bps: number | null;
    ping_latency_ms: number | null;
    uptime_seconds: number | null;
    ssh_sessions: number | null;
    active_connections: number | null;

    // Counts
    active_users: number;
    active_vms: number;
    active_rentals: number;

    tags: string[];
    is_default: boolean;

    // Server-side timestamp
    server_time: string | null;

    // Scheduled Shutdown / Validity
    shutdown_scheduled_at?: string | null;
    shutdown_validity_days?: number | null;
    shutdown_auto_enabled?: boolean;
    shutdown_reason?: string;

    // VM Reservation
    is_vm_reserved?: boolean;
    reserved_by_vm_user?: {
        id: string;
        username: string;
        full_name: string;
        status?: string;
    } | null;
    can_assign_vm?: boolean;
    can_assign_rental?: boolean;
}

export interface ServerMetricPoint {
    timestamp: string;
    cpu_percent: number;
    ram_used_mb: number;
    ram_percent: number;
    buffers_mb?: number;
    caches_mb?: number;
    swap_used_mb?: number;
    disk_percent?: number;
    load_1: number;
    load_5: number;
    load_15: number;
    net_in_bps: number;
    net_out_bps: number;
    active_connections?: number;
}

export interface DiskUsage {
    mount: string;
    used_gb: number;
    total_gb: number;
    percent: number;
    filesystem?: string;
}

export interface ServerProcess {
    pid: number;
    user: string;
    command: string;
    cpu_percent: number;
    ram_percent: number;
    ram_mb: number;
    started_at?: string;
}

export interface ServerIncident {
    id: string;
    severity: "INFO" | "WARNING" | "CRITICAL";
    message: string;
    started_at: string;
    resolved_at: string | null;
    metric: string;
}

export interface RegisterServerPayload {
    name: string;
    group?: string;
    hostname?: string;
    agent_host?: string;
    ip_address?: string;
    port?: number;
    use_https?: boolean;
    notes?: string;
    bm_machine?: string;
    user_connection_host?: string;
    user_connection_ip?: string | null;
    tags?: string[];
}

export interface RegisterServerResponse {
    server: Server;
    api_key: string;
    install_url: string;
    install_command: string;
}
