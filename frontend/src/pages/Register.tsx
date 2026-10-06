import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import {
  AuthField,
  AuthFormError,
  AuthLink,
  AuthShell,
  AuthSubmit,
} from '@/components/auth/AuthShell';

const PASSWORD_MIN = 8;

/**
 * Halaman pendaftaran.
 *
 * Validasi di sini meniru aturan backend (`registerSchema`): minimal 8
 * karakter, tanpa komposisi. Pengulangan ini sengaja - mencegah round-trip
 * ke server hanya untuk tahu "password-nya terlalu pendek" - tapi aturan yang
 * disimpan resminya ada di `backend/src/config/schemas.ts`. Kalau minimalnya
 * diubah di backend dan lupa ubah di sini, server tetap menolak; sebaliknya
 * halaman hanya membuat pesan error lokal lebih lambat dari kenyataan.
 *
 * `confirmPassword` tidak dikirim ke server: `registerSchema` tidak punya
 * field itu, dan mengirim field asing justru bisa ditolak validasi.
 */
export function Register() {
  const navigate = useNavigate();
  const { register, isAuthenticated } = useAuth();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [fieldErrors, setFieldErrors] = useState<{ name?: string; email?: string; password?: string; confirmPassword?: string }>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    if (isAuthenticated) navigate('/dashboard', { replace: true });
  }, [isAuthenticated, navigate]);

  function validate(): boolean {
    const errors: typeof fieldErrors = {};

    if (name.trim().length < 2) errors.name = 'Nama minimal 2 karakter.';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) errors.email = 'Format email tidak valid.';
    if (password.length < PASSWORD_MIN) errors.password = `Kata sandi minimal ${PASSWORD_MIN} karakter.`;
    if (confirmPassword !== password) errors.confirmPassword = 'Konfirmasi kata sandi tidak sama.';

    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (pending) return;
    if (!validate()) return;

    setPending(true);
    setFormError(null);

    try {
      await register({ name, email, password });
      navigate('/dashboard', { replace: true });
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Pendaftaran gagal');
    } finally {
      setPending(false);
    }
  }

  return (
    <AuthShell
      title="Buat akun baru"
      subtitle="Monitoring greenhouse real-time"
      footer={
        <span className="text-[color:var(--color-fg-muted)]">
          Sudah punya akun? <AuthLink to="/login">Masuk</AuthLink>
        </span>
      }
    >
      <form onSubmit={handleSubmit} className="mt-4 flex flex-col gap-4" noValidate>
        <AuthField
          id="name"
          label="Nama lengkap"
          name="name"
          type="text"
          autoComplete="name"
          required
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Nama Anda"
          hint={fieldErrors.name}
        />

        <AuthField
          id="email"
          label="Email"
          name="email"
          type="email"
          autoComplete="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="nama@contoh.com"
          hint={fieldErrors.email}
        />

        <AuthField
          id="password"
          label="Kata sandi"
          name="password"
          type="password"
          autoComplete="new-password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder={`Minimal ${PASSWORD_MIN} karakter`}
          hint={fieldErrors.password}
        />

        <AuthField
          id="confirmPassword"
          label="Konfirmasi kata sandi"
          name="confirmPassword"
          type="password"
          autoComplete="new-password"
          required
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
          hint={fieldErrors.confirmPassword}
        />

        <AuthFormError message={formError} />

        <AuthSubmit
          pending={pending}
          pendingLabel="Mendaftarkan..."
          label="Daftar"
          disabled={!name || !email || !password || !confirmPassword}
        />
      </form>
    </AuthShell>
  );
}