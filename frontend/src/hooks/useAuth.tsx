import type { ReactNode } from 'react';
import { useAuthStore } from '@/store/authStore';
import type { PublicUser, UserRole } from '@/types';

/**
 * Local session API for components.
 *
 * Login is disabled: state lives in `store/authStore.ts` with a fixed local
 * system user so role-gated UI controls stay usable without credentials.
 * `AuthProvider` is kept as a passthrough to preserve the App.tsx structure.
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  return <>{children}</>;
}

export type AuthSession = {
  id: string | null;
  email: string | null;
  name: string | null;
  role: UserRole | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  isAdmin: boolean;
  login: (email: string, password: string) => Promise<PublicUser>;
  register: (data: { name: string; email: string; password: string }) => Promise<PublicUser>;
  logout: () => void;
};

export function useAuth(): AuthSession {
  const user = useAuthStore((s) => s.user);

  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    isLoading: false,
    isAuthenticated: true,
    isAdmin: user.role === 'admin',
    login: async () => user,
    register: async () => user,
    logout: () => undefined,
  };
}
