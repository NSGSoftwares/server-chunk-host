import { api, type PaginatedResponse } from "./client";
import type { Privilege } from "@/types/privilege.types";

export const privilegeService = {
  list: async (): Promise<PaginatedResponse<Privilege>> => {
    const { data } = await api.get<PaginatedResponse<Privilege>>("/privileges/");
    return data;
  },

  update: async (id: string, payload: Partial<Privilege>): Promise<Privilege> => {
    const { data } = await api.patch<Privilege>(`/privileges/${id}/`, payload);
    return data;
  },

  grantRdp:  async (id: string) => (await api.post(`/privileges/${id}/grant-rdp/`)).data,
  revokeRdp: async (id: string) => (await api.post(`/privileges/${id}/revoke-rdp/`)).data,

  addGroup:    async (id: string, group_name: string) =>
    (await api.post(`/privileges/${id}/add-group/`,    { group_name })).data,
  removeGroup: async (id: string, group_name: string) =>
    (await api.post(`/privileges/${id}/remove-group/`, { group_name })).data,
};