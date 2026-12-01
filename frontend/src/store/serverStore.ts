import { create } from 'zustand';

interface ServerStore {
    activeServerId: string;
    setActiveServerId: (id: string) => void;
}

export const useServerStore = create<ServerStore>((set) => ({
    activeServerId: "", // "" means "All Servers"
    setActiveServerId: (id) => set({ activeServerId: id }),
}));