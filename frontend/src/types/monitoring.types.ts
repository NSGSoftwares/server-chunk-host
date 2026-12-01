export interface ServerMetrics {
  id:                 string;
  timestamp:          string;
  cpu_percent:        number;
  ram_total_gb:       number;
  ram_used_gb:        number;
  ram_percent:        number;
  disk_total_gb:      number;
  disk_used_gb:       number;
  disk_percent:       number;
  net_in_mbps:        number;
  net_out_mbps:       number;
  active_connections: number;
  uptime_seconds:     number;
}

export interface MetricsHistory {
  labels:  string[];
  cpu:     number[];
  ram:     number[];
  disk:    number[];
  net_in:  number[];
  net_out: number[];
}

export type MetricPeriod = "1h" | "24h" | "7d" | "30d";