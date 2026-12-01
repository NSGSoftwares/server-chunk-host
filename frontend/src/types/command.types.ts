export type CommandType =
  | "CREATE_WINDOWS_USER"
  | "UPDATE_WINDOWS_USER"
  | "DELETE_WINDOWS_USER"
  | "ENABLE_USER"
  | "DISABLE_USER"
  | "RESET_PASSWORD"
  | "GRANT_RDP"
  | "REVOKE_RDP"
  | "ADD_GROUP"
  | "REMOVE_GROUP"
  | "SET_DISK_QUOTA"
  | "REMOVE_DISK_QUOTA"
  | "CREATE_HOME_DIR"
  | "DELETE_HOME_DIR"
  | "SET_ACCOUNT_EXPIRY"
  | "SET_UNINSTALL_PASSWORD";

export type CommandStatus =
  | "PENDING"
  | "RUNNING"
  | "SUCCESS"
  | "FAILED"
  | "RETRYING";

export type CommandPriority = "LOW" | "NORMAL" | "HIGH" | "URGENT";

export interface AgentCommand {
  id: string;
  user: string | null;
  user_name: string | null;
  target_server_id?: string | null;
  target_server_name?: string | null;
  command_type: CommandType;
  payload: Record<string, unknown>;
  status: CommandStatus;
  priority: CommandPriority;
  attempts: number;
  max_attempts: number;
  result: Record<string, unknown> | null;
  server_name?: string;
  error_message: string | null;
  dispatched_at: string | null;
  completed_at: string | null;
  created_at: string;
  updated_at?: string;
}

export interface CommandListParams {
  status?: string;
  command_type?: string;
  search?: string;
  server_id?: string;
  page?: number;
  page_size?: number;
}

/** Payload for creating/dispatching a new agent command */
export interface CreateCommandPayload {
  target_server_id?: string | null;
  user_id?: string | null;
  command_type: CommandType | string;
  payload: Record<string, unknown>;
  priority?: CommandPriority;
}