"use client";

import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import type { Role } from "@/types/rbac.types";
import { authService, type LoginResponse } from "@/lib/api/authService";

export type UserRole = Role | "CLOUD_USER";

export interface AuthUser {
  id: string;
  username: string;
  email: string;
  role: UserRole;
  employer_type?: "SYSTEM" | "PARTNER" | "RESELLER";
  first_name?: string;
  last_name?: string;
  is_active?: boolean;
  privileges: string[];
  delegatable_privileges?: string[];
}

interface AuthState {
  user: AuthUser | null;
  accessToken: string | null;
  refreshToken: string | null;
  isAuthenticated: boolean;
  _hasHydrated: boolean;

  setHasHydrated: (v: boolean) => void;
  setAuth: (
    user: AuthUser,
    tokens: { access: string; refresh: string }
  ) => void;
  setUser: (user: AuthUser) => void;
  updateTokens: (tokens: { access: string; refresh?: string }) => void;
  clearAuth: () => void;

  // Portal Logins
  adminLogin: (username: string, password: string) => Promise<void>;
  employeeLogin: (username: string, password: string) => Promise<void>;
  sellerLogin: (username: string, password: string) => Promise<void>;
  userLogin: (username: string, password: string) => Promise<void>;
  login: (username: string, password: string) => Promise<void>; // Legacy alias for adminLogin

  refreshPrivileges: () => Promise<void>;

  can: (privilege: string) => boolean;
  canDelegate: (privilege: string) => boolean;
  hasRole: (...roles: UserRole[]) => boolean;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      user: null,
      accessToken: null,
      refreshToken: null,
      isAuthenticated: false,
      _hasHydrated: false,

      setHasHydrated: (v) => set({ _hasHydrated: v }),

      setAuth: (user, tokens) =>
        set({
          user,
          accessToken: tokens.access,
          refreshToken: tokens.refresh,
          isAuthenticated: true,
        }),

      setUser: (user) => set({ user }),

      updateTokens: (tokens) =>
        set((s) => ({
          accessToken: tokens.access,
          refreshToken: tokens.refresh ?? s.refreshToken,
        })),

      clearAuth: () =>
        set({
          user: null,
          accessToken: null,
          refreshToken: null,
          isAuthenticated: false,
        }),

      // Helper to process login response & sync privileges
      _processAuthResponse: async (data: LoginResponse) => {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const initialPrivileges: string[] = (data.user as any).privileges || [];

        const fullUser: AuthUser = {
          id: data.user.id,
          username: data.user.username,
          email: data.user.email,
          role: data.user.role as UserRole,
          employer_type: data.user.employer_type,
          is_active: data.user.is_active,
          privileges: initialPrivileges,
          delegatable_privileges: [],
        };

        // 1. Set auth state immediately so tokens are available for HTTP requests
        get().setAuth(fullUser, { access: data.access, refresh: data.refresh });

        // 2. Fetch RBAC privileges if applicable (Admins/Sellers/Employees)
        if (data.user.role !== "CLOUD_USER") {
          try {
            const privData = await authService.myPrivileges();
            if (privData?.privileges) {
              set((state) => ({
                user: state.user
                  ? {
                      ...state.user,
                      employer_type: privData.employer_type ?? state.user.employer_type,
                      privileges: privData.privileges,
                      delegatable_privileges: privData.delegatable_privileges ?? [],
                    }
                  : null,
              }));
            }
          } catch {
            /* Keep initial privileges from login response */
          }
        }
      },

      // ─── Portal Logins ───────────────────────────────────
      adminLogin: async (username, password) => {
        const data = await authService.adminLogin({ username, password });
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        await (get() as any)._processAuthResponse(data);
      },

      employeeLogin: async (username, password) => {
        const data = await authService.employeeLogin({ username, password });
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        await (get() as any)._processAuthResponse(data);
      },

      sellerLogin: async (username, password) => {
        const data = await authService.sellerLogin({ username, password });
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        await (get() as any)._processAuthResponse(data);
      },

      userLogin: async (username, password) => {
        const data = await authService.userLogin({ username, password });
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        await (get() as any)._processAuthResponse(data);
      },

      // Legacy fallback (alias to adminLogin)
      login: async (username, password) => {
        await get().adminLogin(username, password);
      },

      refreshPrivileges: async () => {
        const u = get().user;
        if (!u || u.role === "CLOUD_USER") return;

        try {
          const privData = await authService.myPrivileges();
          if (privData?.privileges) {
            set((state) => ({
              user: state.user
                ? {
                    ...state.user,
                    employer_type: privData.employer_type ?? state.user.employer_type,
                    privileges: privData.privileges,
                    delegatable_privileges: privData.delegatable_privileges ?? [],
                  }
                : null,
            }));
          }
        } catch {
          /* ignore */
        }
      },

      can: (privilege) => {
        const u = get().user;
        if (!u) return false;
        if (u.role === "SUPER_ADMIN") return true;
        return u.privileges?.includes(privilege) ?? false;
      },

      canDelegate: (privilege) => {
        const u = get().user;
        if (!u) return false;
        if (u.role === "SUPER_ADMIN") return true;
        if (u.role === "EMPLOYEE" && (u.employer_type ?? "SYSTEM") === "SYSTEM") return true;
        return u.delegatable_privileges?.includes(privilege) ?? false;
      },

      hasRole: (...roles) => {
        const u = get().user;
        return !!u && roles.includes(u.role);
      },
    }),
    {
      name: "cp-auth",
      storage: createJSONStorage(() => localStorage),
      skipHydration: true,
      partialize: (s) => ({
        user: s.user,
        accessToken: s.accessToken,
        refreshToken: s.refreshToken,
        isAuthenticated: s.isAuthenticated,
      }),
      onRehydrateStorage: () => (state) => {
        state?.setHasHydrated(true);
      },
    }
  )
);
