import { api, type PaginatedResponse } from "./client";

export interface AuditLog {
  id:          string;
  actor:       string | null;
  actor_name:  string;
  action:      string;
  target:      string;
  target_type: "USER" | "SUBSCRIPTION" | "PRIVILEGE" | "SYSTEM";
  details:     string;
  ip_address:  string;
  user_agent:  string;
  created_at:  string;
}

export const auditService = {
  list: async (params: {
    search?:      string;
    action?:      string;
    target_type?: string;
  } = {}): Promise<PaginatedResponse<AuditLog>> => {
    const { data } = await api.get<PaginatedResponse<AuditLog>>("/audit/", { params });
    return data;
  },
};