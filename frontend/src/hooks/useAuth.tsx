import { useCallback, useEffect, type ReactNode } from 'react';
import { useAuthStore } from '@/store/authStore';
import { api } from '@/lib/api';
import type { PublicUser, UserRole } from '@/types';

/**
 * API autentikasi untuk seluruh komponen.
 *
 * State-nya tetap di `store/authStore.ts` (Zustand), bukan di Context baru.
 * Dua tempat menyimpan `user` yang sama akan saling menyusul: logout dari
 * satu sisi meninggalkan salinan login di sisi lain, dan halaman seperti
 * Pengaturan yang membaca dua sumber bisa menampilkan profil admin setelah
 * user biasa keluar. File ini hanya pembungkus supaya pemanggil tidak perlu
 * tahu bentuk `status` atau struktur `actions`.
 *
 * `AuthProvider` memulihkan sesi dari token tersimpan. Dipasang di App.tsx
 * supaya hydrate terjadi tepat sekali, bukan per komponen yang penasaran.
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  useEffect(() => {
    void useAuthStore.getState().actions.hydrate();
  }, []);

  return <>{children}</>;
}

export type AuthSession = {
  id: string | null;
  email: string | null;
  name: string | null;
  role: UserRole | null;
  /** Masih memverifikasi token tersimpan ke server. Bukan "belum ada user". */
  isLoading: boolean;
  isAuthenticated: boolean;
  isAdmin: boolean;
  login: (email: string, password: string) => Promise<PublicUser>;
  register: (data: { name: string; email: string; password: string }) => Promise<PublicUser>;
  logout: () => void;
};

export function useAuth(): AuthSession {
  const user = useAuthStore((s) => s.user);
  const status = useAuthStore((s) => s.status);

  // `useCallback` dengan dependensi kosong: ketiganya hanya membaca store
  // lewat `getState()`, jadi tidak ada state milik komponen yang perlu ikut
  // menjadi dependensi. Fungsi yang stabil membuat komponen dengan
  // `useCallback` bergantung pada `login` tidak terus membuat ulang turunannya.
  const login = useCallback(async (email: string, password: string): Promise<PublicUser> => {
    const result = await api.login(email.trim(), password);
    useAuthStore.getState().actions.login(result.user, result.token);
    return result.user;
  }, []);

  const register = useCallback(
    async (data: { name: string; email: string; password: string }): Promise<PublicUser> => {
      const result = await api.register({
        name: data.name.trim(),
        email: data.email.trim(),
        password: data.password,
      });
      // Balasan register sudah membawa token, jadi tidak ada login kedua kali:
      // user dibuat akun lalu langsung masuk sesi dengan token yang sama.
      useAuthStore.getState().actions.login(result.user, result.token);
      return result.user;
    },
    [],
  );

  const logout = useCallback(() => useAuthStore.getState().actions.logout(), []);

  return {
    id: user?.id ?? null,
    email: user?.email ?? null,
    name: user?.name ?? null,
    role: user?.role ?? null,
    isLoading: status === 'checking',
    isAuthenticated: status === 'authenticated',
    isAdmin: user?.role === 'admin',
    login,
    register,
    logout,
  };
}
