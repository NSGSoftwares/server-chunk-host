import { api } from "./client";
import type {
    PrivilegeGroup,
    CreatePrivilegeGroupPayload,
    PrivilegeGroupType,
} from "@/types/privilege.types";

interface Paginated<T> {
    count?: number;
    results: T[];
}

export const privilegeGroupService = {
    list: async (type?: PrivilegeGroupType): Promise<PrivilegeGroup[]> => {
        const { data } = await api.get<Paginated<PrivilegeGroup> | PrivilegeGroup[]>(
            "/rbac/privilege-groups/",
            { params: type ? { type } : {} }
        );
        if (Array.isArray(data)) return data;
        return data.results ?? [];
    },

    get: async (id: string): Promise<PrivilegeGroup> => {
        const { data } = await api.get<PrivilegeGroup>(`/rbac/privilege-groups/${id}/`);
        return data;
    },

    create: async (payload: CreatePrivilegeGroupPayload): Promise<PrivilegeGroup> => {
        const { data } = await api.post<PrivilegeGroup>("/rbac/privilege-groups/", payload);
        return data;
    },

    update: async (
        id: string,
        payload: Partial<CreatePrivilegeGroupPayload>
    ): Promise<PrivilegeGroup> => {
        const { data } = await api.patch<PrivilegeGroup>(
            `/rbac/privilege-groups/${id}/`,
            payload
        );
        return data;
    },

    remove: async (id: string): Promise<void> => {
        await api.delete(`/rbac/privilege-groups/${id}/`);
    },
};