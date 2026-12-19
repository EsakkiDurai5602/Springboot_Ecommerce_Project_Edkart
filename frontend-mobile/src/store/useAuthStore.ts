import { create } from 'zustand';
import { setUnauthorizedHandler } from '../api/client';
import { authService } from '../services/authService';
import { syncService } from '../services/syncService';
import { User } from '../types';

interface AuthState {
  user: User | null;
  token: string | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  bootstrap: () => Promise<void>;
  login: (email: string, password: string) => Promise<void>;
  register: (payload: { fullName: string; email: string; password: string; otp?: string }) => Promise<void>;
  logout: () => Promise<void>;
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  token: null,
  isLoading: true,
  isAuthenticated: false,

  bootstrap: async () => {
    setUnauthorizedHandler(() => {
      syncService.disconnect();
      authService.clearToken().catch(() => {});
      set({ user: null, token: null, isAuthenticated: false, isLoading: false });
    });
    try {
      const token = await authService.getStoredToken();
      if (!token) {
        set({ isLoading: false, isAuthenticated: false });
        return;
      }
      const user = await authService.getCurrentUser();
      syncService.connect(token);
      set({ user, token, isAuthenticated: true, isLoading: false });
    } catch {
      await authService.clearToken();
      set({ user: null, token: null, isAuthenticated: false, isLoading: false });
    }
  },

  login: async (email, password) => {
    const { token, user } = await authService.login(email, password);
    syncService.connect(token);
    set({ token, user, isAuthenticated: true });
  },

  register: async (payload) => {
    const { token, user } = await authService.register(payload);
    syncService.connect(token);
    set({ token, user, isAuthenticated: true });
  },

  logout: async () => {
    syncService.disconnect();
    await authService.clearToken();
    set({ user: null, token: null, isAuthenticated: false });
  },
}));
