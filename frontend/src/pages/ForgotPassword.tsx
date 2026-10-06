import { useState } from 'react';
import { MailCheck } from 'lucide-react';
import { api } from '@/lib/api';
import {
  AuthField,
  AuthFormError,
  AuthLink,
  AuthShell,
  AuthSubmit,
} from '@/components/auth/AuthShell';

/**
 * Halaman lupa password.
 *
 * Setelah submit, halaman tidak memberitahu apakah email itu terdaftar -
 * backend membalas pesan yang sama untuk email yang ada dan yang tidak, dan
 * halaman ini setia menyampaikannya. Memberi tahu "email tidak terdaftar" di
 * sini akan mengubah endpoint ini jadi alat memeriksa eksistensi akun.
 *
 * Tautan reset dicetak di log backend (belum ada SMTP), jadi kalimat "Cek
 * email Anda" diikuti keterangan teknis yang jujur: link-nya ada di output
 * server, bukan di kotak masuk.
 */
export function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (pending) return;

    setPending(true);
    setError(null);

    try {
      await api.forgotPassword(email);
      setSent(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Permintaan gagal');
    } finally {
      setPending(false);
    }
  }

  if (sent) {
    return (
      <AuthShell
        title="Periksa email Anda"
        subtitle="Monitoring greenhouse real-time"
        footer={
          <span className="text-[color:var(--color-fg-muted)]">
            <AuthLink to="/login">Kembali ke login</AuthLink>
          </span>
        }
      >
        <div className="mt-4 flex items-start gap-3 rounded-[10px] border border-[color:color-mix(in_oklab,var(--color-canopy)_40%,transparent)] bg-[color:color-mix(in_oklab,var(--color-canopy)_12%,transparent)] px-3 py-3">
          <MailCheck className="mt-0.5 size-5 shrink-0 text-[color:var(--color-canopy)]" aria-hidden="true" />
          <div className="text-[13px]">
            <p>
              Cek email Anda untuk link reset password. Link berlaku 1 jam dan
              hanya bisa dipakai sekali.
            </p>
            <p className="mt-1.5 text-[color:var(--color-fg-muted)]">
              Email belum terpasang di instalasi ini, jadi tautan reset dicetak
              ke log backend saat permintaan dibuat.
            </p>
          </div>
        </div>
      </AuthShell>
    );
  }

  return (
    <AuthShell
      title="Reset kata sandi"
      subtitle="Monitoring greenhouse real-time"
      footer={
        <span className="text-[color:var(--color-fg-muted)]">
          <AuthLink to="/login">Kembali ke login</AuthLink>
        </span>
      }
    >
      <form onSubmit={handleSubmit} className="mt-4 flex flex-col gap-4" noValidate>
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
        />

        <AuthFormError message={error} />

        <AuthSubmit
          pending={pending}
          pendingLabel="Mengirim..."
          label="Kirim link reset"
          disabled={!email}
        />
      </form>
    </AuthShell>
  );
}