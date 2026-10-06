import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { AppShell } from '@/components/layout/AppShell';
import { useAuth } from '@/hooks/useAuth';

/**
 * Pembatas rute yang butuh sesi login.
 *
 * Selama token masih diverifikasi ke server (`isLoading`), halaman belum boleh
 * diputuskan: kalau langsung diarahkan saat tokennya ternyata sah, user yang
 * baru memuat ulang halaman akan sempat dilempar ke /login lalu kembali lagi -
 * kedipan yang mengganggu di tiap reload.
 *
 * Saat loading, skeleton ditampilkan, bukan teks. `skeleton` sudah ada dari
 * index.css dan dipakai di seluruh app, jadi layar loading rute ini konsisten
 * dengan yang lain.
 *
 * `state.from` menyimpan halaman asal supaya setelah login, user kembali ke
 * tempatnya semula alih-alih selalu ke /dashboard.
 */
export function ProtectedRoute({ children }: { children: ReactNode }) {
  const { isAuthenticated, isLoading } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return (
      <div className="mx-auto flex min-h-dvh w-full max-w-6xl flex-col justify-center gap-4 px-6">
        <div role="status" aria-live="polite" className="sr-only">
          Memeriksa sesi...
        </div>
        <div className="skeleton h-40 w-full rounded-2xl" />
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div className="skeleton h-64 w-full rounded-2xl" />
          <div className="skeleton h-64 w-full rounded-2xl" />
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  return <AppShell>{children}</AppShell>;
}