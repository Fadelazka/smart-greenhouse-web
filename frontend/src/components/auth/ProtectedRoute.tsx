import type { ReactNode } from 'react';
import { AppShell } from '@/components/layout/AppShell';

/**
 * Layout wrapper for dashboard routes.
 *
 * Login is disabled: all feature routes load immediately inside AppShell with
 * no token check or redirect.
 */
export function ProtectedRoute({ children }: { children: ReactNode }) {
  return <AppShell>{children}</AppShell>;
}
