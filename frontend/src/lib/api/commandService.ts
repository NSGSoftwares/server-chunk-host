import { api, type PaginatedResponse } from "./client";
import type {
  AgentCommand,
  CommandListParams,
  CreateCommandPayload,
} from "@/types/command.types";

export const commandService = {
  list: async (
    params: CommandListParams = {}
  ): Promise<PaginatedResponse<AgentCommand>> => {
    const { data } = await api.get<PaginatedResponse<AgentCommand>>(
      "/commands/",
      { params }
    );
    return data;
  },

  get: async (id: string): Promise<AgentCommand> => {
    const { data } = await api.get<AgentCommand>(`/commands/${id}/`);
    return data;
  },

  /**
   * Create / dispatch a new command to the Windows Agent.
   * Used by User Edit page for RESET_PASSWORD, GRANT_RDP, REVOKE_RDP, etc.
   */
  create: async (payload: CreateCommandPayload): Promise<AgentCommand> => {
    const body = {
      target_server_id: payload.target_server_id ?? undefined,
      user: payload.user_id ?? undefined,
      command_type: payload.command_type,
      payload: payload.payload ?? {},
      priority: payload.priority ?? "HIGH",
    };
    const { data } = await api.post<AgentCommand>("/commands/", body);
    return data;
  },

  retry: async (id: string): Promise<AgentCommand> => {
    const { data } = await api.post<AgentCommand>(`/commands/${id}/retry/`);
    return data;
  },

  pending: async (): Promise<AgentCommand[]> =>
    (await api.get<AgentCommand[]>("/commands/pending/")).data,
};