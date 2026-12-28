import { create } from 'zustand';
import type { PublicUser } from '@/types';

/**
 * Local system session (login disabled).
 *
 * The dashboard is open without credentials, so the frontend uses a fixed local
 * identity aligned with the backend's default system user. No tokens are stored
 * or validated here.
 */
export const LOCAL_USER: PublicUser = {
  id: '00000000-0000-4000-8000-000000000001',
  email: 'admin@greenhouse.com',
  name: 'Admin Greenhouse',
  role: 'admin',
};

export type AuthStatus = 'checking' | 'authenticated' | 'anonymous';

type AuthState = {
  user: PublicUser;
  status: AuthStatus;
  actions: {
    hydrate: () => Promise<void>;
    login: (user: PublicUser) => void;
    logout: () => void;
  };
};

export const useAuthStore = create<AuthState>(() => ({
  user: LOCAL_USER,
  status: 'authenticated',
  actions: {
    hydrate: async () => undefined,
    login: () => undefined,
    logout: () => undefined,
  },
}));

export function isAdmin(user: PublicUser | null): boolean {
  return user?.role === 'admin';
}
