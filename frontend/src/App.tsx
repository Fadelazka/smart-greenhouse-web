import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { Suspense, lazy } from 'react';
import { AlertBanner } from '@/components/alert/AlertBanner';
import { ToastProvider } from '@/components/ui/toast';
import { ErrorBoundary } from '@/components/ui/ErrorBoundary';
import { TooltipProvider } from '@/components/ui/tooltip';
import { OnboardingProvider } from '@/components/onboarding/OnboardingTour';
import { AuthProvider } from '@/hooks/useAuth';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { Landing } from '@/pages/Landing';
import { Login } from '@/pages/Login';
import { Register } from '@/pages/Register';
import { ForgotPassword } from '@/pages/ForgotPassword';
import { ResetPassword } from '@/pages/ResetPassword';
import { Dashboard } from '@/pages/Dashboard';
import { Riwayat } from '@/pages/Riwayat';
import { Log } from '@/pages/Log';
import { Pengaturan } from '@/pages/Pengaturan';
import { useAuthStore } from '@/store/authStore';
import { useSocket } from '@/hooks/useSocket';

/**
 * Halaman 3D di-lazy-load.
 *
 * three.js + drei menambah ratusan kilobyte. Dimuat di main bundle, orang yang
 * cuma mau lihat dashboard akan ikut menanggungnya; dengan lazy, chunk 3D baru
 * diambil ketika rute `/visualisasi` benar-benar dibuka (PLANNING.md 9.2).
 */
const Visualisasi = lazy(() => import('@/pages/Visualisasi'));

/**
 * Placeholder selagi chunk 3D diunduh.
 *
 * Rerangka, bukan teks saja: chunk three.js berukuran besar, jadi beberapa
 * detik kosong tanpa bentuk apa pun terbaca seperti halaman rusak. Hal yang
 * sama berlaku untuk skeleton autentikasi di `ProtectedRoute`.
 */
function RouteFallback() {
  return (
    <div className="space-y-4" role="status" aria-live="polite">
      <p className="text-[14px] text-[color:var(--color-fg-muted)]">Menyiapkan scene 3D...</p>

      <div className="skeleton h-[60vh] w-full rounded-2xl" />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="skeleton h-64 w-full rounded-2xl" />
        <div className="space-y-4">
          <div className="skeleton h-40 w-full rounded-2xl" />
          <div className="skeleton h-20 w-full rounded-2xl" />
        </div>
      </div>
    </div>
  );
}

function NotFound() {
  return (
    <div className="grid place-items-center gap-2 py-24 text-center">
      <p className="font-[family-name:var(--font-display)] text-[28px]">404</p>
      <p className="text-[14px] text-[color:var(--color-fg-muted)]">Halaman tidak ditemukan.</p>
    </div>
  );
}

export function App() {
  useSocket();
  const status = useAuthStore((s) => s.status);

  return (
    <BrowserRouter>
      {/*
        Provider ini di paling atas, bukan di dalam AppShell. AlertBanner
        dirender di luar shell, jadi Tooltip yang dipakai di dalamnya akan
        melempar error "must be used within TooltipProvider" - dan karena
        tidak ada boundary di atasnya, seluruh aplikasi jadi blank.
      */}
      <TooltipProvider>
      <ToastProvider>
        {/*
          AuthProvider memulihkan sesi dari token tersimpan (satu-satunya
          tempat hydrate dipanggil), dan OnboardingProvider hanya diaktifkan
          setelah status `authenticated` - sebelum itu user belum punya
          dashboard untuk dijelaskan.
        */}
        <AuthProvider>
        <OnboardingProvider enabled={status === 'authenticated'}>
        <AlertBanner />
        <Routes>
          {/*
            Rute publik: yang boleh dibuka tanpa sesi. `/reset-password/:token`
            menerima token mentah di URL; validitasnya baru dicek saat form
            dikirim (lihat halaman ResetPassword).
          */}
          <Route path="/" element={<Landing />} />
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/reset-password/:token" element={<ResetPassword />} />

          {/* Rute terlindungi: wajib login, dibungkus ProtectedRoute yang
              memutuskan berdasarkan status sesi, bukan keberadaan token. */}
          <Route
            path="/dashboard"
            element={
              <ProtectedRoute>
                <Dashboard />
              </ProtectedRoute>
            }
          />
          <Route
            path="/riwayat"
            element={
              <ProtectedRoute>
                <Riwayat />
              </ProtectedRoute>
            }
          />
          <Route
            path="/log"
            element={
              <ProtectedRoute>
                <Log />
              </ProtectedRoute>
            }
          />
          <Route
            path="/visualisasi"
            element={
              <ProtectedRoute>
                {/*
                  Error boundary di dalam shell, bukan di luar. Scene 3D yang
                  gagal dirender harus mengurung diri sendiri; kalau boundary-nya
                  di luar AppShell, sidebar dan header ikut hilang dan user
                  kehilangan navigasi.
                */}
                <ErrorBoundary label="Visualisasi 3D">
                  <Suspense fallback={<RouteFallback />}>
                    <Visualisasi />
                  </Suspense>
                </ErrorBoundary>
              </ProtectedRoute>
            }
          />
          <Route
            path="/pengaturan"
            element={
              <ProtectedRoute>
                <Pengaturan />
              </ProtectedRoute>
            }
          />
          <Route
            path="*"
            element={
              <ProtectedRoute>
                <NotFound />
              </ProtectedRoute>
            }
          />
        </Routes>
        </OnboardingProvider>
        </AuthProvider>
      </ToastProvider>
      </TooltipProvider>
    </BrowserRouter>
  );
}