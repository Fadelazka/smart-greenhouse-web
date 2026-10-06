import { useEffect, useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import {
  AuthField,
  AuthFormError,
  AuthLink,
  AuthShell,
  AuthSubmit,
  OAuthButtons,
} from '@/components/auth/AuthShell';

/**
 * Halaman masuk.
 *
 * Tidak ada kredensial contoh di halaman ini - apapun bentuknya, kartu
 * "klik untuk mengisi otomatis" mengajarkan user bahwa password boleh dibagikan
 * lewat UI, dan alamat yang tercetak di sana tetap ada di riwayat versi.
 * Akun demo juga sudah dihapus dari backend, jadi tombol itu akan gagal juga.
 *
 * `from` diambil dari `location.state` supaya user yang terpental ke /login
 * dari halaman terlindungi kembali ke halaman itu, bukan selalu ke /dashboard.
 */
export function Login() {
  const navigate = useNavigate();
  const location = useLocation();
  const { login, isLoading, isAuthenticated } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const redirectTo =
    (location.state as { from?: { pathname?: string } } | null)?.from?.pathname ?? '/dashboard';

  useEffect(() => {
    if (isAuthenticated) navigate(redirectTo, { replace: true });
  }, [isAuthenticated, navigate, redirectTo]);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (pending) return;

    setPending(true);
    setError(null);

    try {
      await login(email, password);
      navigate(redirectTo, { replace: true });
    } catch (err) {
      // Pesan dari server sudah dalam Bahasa Indonesia
      setError(err instanceof Error ? err.message : 'Login gagal');
    } finally {
      setPending(false);
    }
  }

  return (
    <AuthShell
      title="Masuk ke akun Anda"
      subtitle="Monitoring greenhouse real-time"
      footer={
        <span className="text-[color:var(--color-fg-muted)]">
          Belum punya akun?{' '}
          <AuthLink to="/register">Daftar sekarang</AuthLink>
        </span>
      }
    >
      <form onSubmit={handleSubmit} className="mt-4 flex flex-col gap-4" noValidate>
        <AuthField
          id="email"
          label="Email"
          name="email"
          type="email"
          autoComplete="username"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="nama@contoh.com"
        />

        <AuthField
          id="password"
          label="Kata sandi"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          labelAside={<AuthLink to="/forgot-password">Lupa password?</AuthLink>}
        />

        <AuthFormError message={error} />

        <AuthSubmit
          pending={pending || isLoading}
          pendingLabel="Memproses..."
          label="Masuk"
          disabled={!email || !password}
        />
      </form>

      <OAuthButtons />
    </AuthShell>
  );
}
