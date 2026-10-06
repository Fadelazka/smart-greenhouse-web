import type { ReactNode } from 'react';
import { useAuth } from '@/hooks/useAuth';

/**
 * Menyembunyikan elemen kendali dari user non-admin.
 *
 * Ini garda UI: tombol "Bersihkan Log", kontrol aktuator, dan bagian
 * pengaturan admin. Garda sesungguhnya tetap di backend (`requireAdmin` di
 * `middleware/auth.ts`, yang kini melekat ke `/control/*` dan `/settings/*`).
 * Kalau UI lupa menghilangkan sebuah tombol, backend-nya masih menolak - dan
 * komponen ini hanya mencegah operator melihat sesuatu yang pasti gagal.
 *
 * `fallback` opsional untuk kasus yang tidak sekedar menyembunyikan: misalnya
 * mengganti tombol dengan keterangan "khusus admin". Default null = sembunyi.
 */
export function AdminOnly({
  children,
  fallback = null,
}: {
  children: ReactNode;
  fallback?: ReactNode;
}) {
  const { isAdmin } = useAuth();

  if (!isAdmin) return <>{fallback}</>;
  return <>{children}</>;
}