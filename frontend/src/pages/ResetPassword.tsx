import { useState } from 'react';
import { useNavigate, useParams, Link } from 'react-router-dom';
import { api } from '@/lib/api';
import { useToast } from '@/components/ui/toast';
import {
  AuthField,
  AuthFormError,
  AuthLink,
  AuthShell,
  AuthSubmit,
} from '@/components/auth/AuthShell';

const PASSWORD_MIN = 8;

/**
 * Halaman mengganti password lewat token dari email reset.
 *
 * Token datang dari `:token` di URL. Backend memakai SHA-256 internal, jadi
 * token di URL boleh dibaca siapa saja - yang penting token itu belum pernah
 * dipakai dan belum lewat 1 jam. Cek "token invalid/kedaluwarsa" baru muncul
 * setelah submit, bukan saat halaman dibuka: melihat validitas token butuh
 * database, dan server membaca ulang baris user untuk itu.
 */
export function ResetPassword() {
  const navigate = useNavigate();
  const { token } = useParams<{ token: string }>();
  const { addToast } = useToast();

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [fieldError, setFieldError] = useState<{ password?: string; confirmPassword?: string }>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (pending) return;

    const errors: typeof fieldError = {};
    if (password.length < PASSWORD_MIN) {
      errors.password = `Kata sandi minimal ${PASSWORD_MIN} karakter.`;
    }
    if (confirmPassword !== password) {
      errors.confirmPassword = 'Konfirmasi kata sandi tidak sama.';
    }
    setFieldError(errors);
    if (Object.keys(errors).length > 0) return;

    setPending(true);
    setFormError(null);

    try {
      await api.resetPassword(token ?? '', password);
      addToast({
        type: 'success',
        title: 'Password berhasil diganti',
        description: 'Silakan masuk dengan password baru Anda.',
      });
      navigate('/login', { replace: true });
    } catch (err) {
      // 400 dari server = token tidak berlaku atau sudah dipakai. Form tetap
      // tampil supaya user bisa memastikan kembali, tapi tautan di bawahnya
      // sudah menawarkan permintaan link baru.
      setFormError(err instanceof Error ? err.message : 'Gagal mengganti password');
    } finally {
      setPending(false);
    }
  }

  return (
    <AuthShell
      title="Buat kata sandi baru"
      subtitle="Monitoring greenhouse real-time"
      footer={
        <span className="text-[color:var(--color-fg-muted)]">
          Link tidak berlaku?{' '}
          <AuthLink to="/forgot-password">Minta link baru</AuthLink>
        </span>
      }
    >
      <form onSubmit={handleSubmit} className="mt-4 flex flex-col gap-4" noValidate>
        <AuthField
          id="password"
          label="Kata sandi baru"
          name="password"
          type="password"
          autoComplete="new-password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder={`Minimal ${PASSWORD_MIN} karakter`}
          hint={fieldError.password}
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
          hint={fieldError.confirmPassword}
        />

        <AuthFormError message={formError} />

        <AuthSubmit
          pending={pending}
          pendingLabel="Mengganti..."
          label="Reset password"
          disabled={!password || !confirmPassword}
        />
      </form>

      {formError && (
        <p className="mt-3 text-center text-[13px] text-[color:var(--color-fg-muted)]">
          Token mungkin sudah kedaluwarsa atau pernah dipakai.{' '}
          <Link to="/forgot-password" className="text-[color:var(--color-canopy)] hover:underline">
            Minta link baru
          </Link>
        </p>
      )}
    </AuthShell>
  );
}