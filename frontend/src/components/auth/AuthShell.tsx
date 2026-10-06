import type { InputHTMLAttributes, ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Sprout } from 'lucide-react';
import { motion } from 'framer-motion';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { LoginBackdrop } from '@/components/layout/AppShell';
import { useToast } from '@/components/ui/toast';

/**
 * Kerangka halaman auth: backdrop + kartu + judul.
 *
 * Empat halaman (Login, Register, Forgot, Reset) memakai komposisi ini karena
 * layout, backdrop, dan animasinya identik. Yang berbeda hanya judul,
 * subjudul, dan isinya. Menyalin layout ke tiap halaman berarti memperbaiki
 * empat tempat setiap kali ada perubahan padding atau warna.
 */
export function AuthShell({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string;
  subtitle: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  const reducedMotion = useReducedMotion();

  return (
    <LoginBackdrop>
      <motion.div
        initial={reducedMotion ? false : { opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45, ease: [0, 0, 0.2, 1] }}
        className="glass-strong w-full p-6 shadow-2xl sm:p-8"
      >
        <div className="flex items-center gap-3">
          <span className="grid size-11 place-items-center rounded-xl bg-[color:var(--color-canopy)] text-[color:var(--color-bg-deep)]">
            <Sprout className="size-6" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="font-[family-name:var(--font-display)] text-[20px] leading-tight">
              Smart IoT Greenhouse
            </p>
            <p className="truncate text-[13px] text-[color:var(--color-fg-muted)]">{subtitle}</p>
          </div>
        </div>

        {/* Satu `h1` per halaman, dan ini judul halamannya - bukan nama produk
            di atasnya. Judul produk adalah identitas yang sama di empat halaman,
            sehingga tidak cocok dipakai sebagai judul halaman oleh screen reader
            yang membaca daftar heading untuk navigasi. */}
        <h1 className="mt-6 text-[15px] font-medium">{title}</h1>

        {children}

        {footer && <div className="mt-5 text-center text-[13px]">{footer}</div>}
      </motion.div>
    </LoginBackdrop>
  );
}

/** Gaya input yang sama di semua halaman auth, ditulis sekali. */
const INPUT_CLASS =
  'rounded-[10px] border border-[color:var(--color-border-strong)] bg-[color:var(--color-bg-deep)] px-3 py-2.5 text-[14px] outline-none transition-colors focus:border-[color:var(--color-canopy)]';

type FieldProps = InputHTMLAttributes<HTMLInputElement> & {
  id: string;
  label: string;
  hint?: string;
  /** Elemen di ujung kanan label - dipakai untuk "Lupa password?". */
  labelAside?: ReactNode;
};

/**
 * Satu baris label + input.
 *
 * `hint` dipakai untuk menampilkan pesan validasi per field, bukan hanya error
 * global: kalau hanya "Password minimal 8 karakter" muncul sebagai satu blok
 * di atas form, user tidak tahu field mana yang perlu diperbaiki.
 */
export function AuthField({ id, label, hint, labelAside, ...input }: FieldProps) {
  const hintId = hint ? `${id}-hint` : undefined;

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={id} className="text-[13px] font-medium">
          {label}
        </label>
        {labelAside}
      </div>
      <input
        {...input}
        id={id}
        aria-describedby={hintId}
        className={INPUT_CLASS}
      />
      {hint && (
        <p
          id={hintId}
          role="alert"
          className="text-[12px] text-[color:var(--color-destructive)]"
        >
          {hint}
        </p>
      )}
    </div>
  );
}

/** Pesan error yang menyangkut seluruh form (bukan per field). */
export function AuthFormError({ message }: { message: string | null }) {
  if (!message) return null;

  return (
    <p
      role="alert"
      className="rounded-[10px] border border-[color:color-mix(in_oklab,var(--color-destructive)_40%,transparent)] bg-[color:color-mix(in_oklab,var(--color-destructive)_12%,transparent)] px-3 py-2 text-[13px] text-[color:var(--color-destructive)]"
    >
      {message}
    </p>
  );
}

/** Tombol utama, dengan state memproses yang konsisten di keempat halaman. */
export function AuthSubmit({
  pending,
  pendingLabel,
  label,
  disabled,
}: {
  pending: boolean;
  pendingLabel: string;
  label: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="submit"
      disabled={pending || disabled}
      className="ripple-host relative mt-1 inline-flex items-center justify-center gap-2 rounded-[10px] bg-[color:var(--color-canopy)] px-4 py-2.5 text-[14px] font-semibold text-[color:var(--color-bg-deep)] transition-colors hover:bg-[color:var(--color-canopy-deep)] disabled:cursor-not-allowed disabled:opacity-50"
    >
      {pending ? (
        <>
          <span className="size-4 animate-spin rounded-full border-2 border-current border-t-transparent" aria-hidden="true" />
          {pendingLabel}
        </>
      ) : (
        label
      )}
    </button>
  );
}

/** Gaya link inline untuk "Lupa password?", "Kembali ke login", dll. */
export function AuthLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link
      to={to}
      className="text-[color:var(--color-canopy)] transition-colors hover:underline"
    >
      {children}
    </Link>
  );
}

/**
 * Ikon OAuth inline, bukan dari `lucide-react`.
 *
 * Lucide hanya menggambar ikon dalam satu warna (`currentColor`), sedangkan
 * ketiga layanan ini dikenali dari paletnya masing-masing. Google butuh empat
 * warna dalam satu path, GitHub dan Facebook butuh warna brand-nya - semuanya
 * tidak mungkin dicapai dengan ikon bergaris satu warna.
 */
const OAUTH_ICONS = {
  google: (
    <svg viewBox="0 0 48 48" className="size-4" aria-hidden="true">
      <path
        fill="#EA4335"
        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
      />
      <path
        fill="#4285F4"
        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
      />
      <path
        fill="#FBBC05"
        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
      />
      <path
        fill="#34A853"
        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
      />
    </svg>
  ),
  github: (
    <svg viewBox="0 0 24 24" className="size-4 fill-white" aria-hidden="true">
      <path d="M12 .5C5.73.5.98 5.24.98 11.52c0 4.86 3.15 8.98 7.52 10.44.55.1.75-.24.75-.53l-.01-1.86c-3.06.66-3.71-1.48-3.71-1.48-.5-1.28-1.23-1.62-1.23-1.62-1-.69.08-.67.08-.67 1.11.08 1.7 1.14 1.7 1.14.99 1.7 2.6 1.21 3.23.93.1-.72.39-1.21.7-1.49-2.44-.28-5.01-1.22-5.01-5.44 0-1.2.43-2.18 1.13-2.95-.11-.28-.49-1.4.11-2.92 0 0 .93-.29 3.05 1.13a10.5 10.5 0 0 1 5.56 0c2.11-1.42 3.04-1.13 3.04-1.13.6 1.52.22 2.64.11 2.92.7.77 1.13 1.75 1.13 2.95 0 4.23-2.58 5.16-5.03 5.43.4.34.75 1.01.75 2.04l-.01 3.03c0 .29.2.64.76.53 4.36-1.46 7.51-5.58 7.51-10.44C23.02 5.24 18.27.5 12 .5z" />
    </svg>
  ),
  facebook: (
    <svg viewBox="0 0 24 24" className="size-4 fill-white" aria-hidden="true">
      <path d="M24 12.07C24 5.4 18.63 0 12 0S0 5.4 0 12.07C0 18.1 4.39 23.1 10.13 24v-8.44H7.08v-3.49h3.05V9.41c0-3.02 1.79-4.69 4.53-4.69 1.31 0 2.68.24 2.68.24v2.97h-1.51c-1.49 0-1.96.93-1.96 1.89v2.25h3.33l-.53 3.49h-2.8V24C19.61 23.1 24 18.1 24 12.07z" />
    </svg>
  ),
} as const;

type OAuthProvider = keyof typeof OAUTH_ICONS;

const OAUTH_BUTTONS: Array<{ provider: OAuthProvider; label: string; bg: string; border: string }> = [
  { provider: 'google', label: 'Google', bg: '#FFFFFF', border: 'rgba(0,0,0,0.15)' },
  { provider: 'github', label: 'GitHub', bg: '#24292F', border: 'rgba(255,255,255,0.15)' },
  { provider: 'facebook', label: 'Facebook', bg: '#1877F2', border: 'rgba(0,0,0,0.15)' },
];

/**
 * Divider "atau login dengan" + tiga tombol OAuth.
 *
 * Opsi A: tombol tampil dengan warna brand masing-masing, klik memberi tahu
 * bahwa fitur ini belum tersedia. Tidak ada popup, tidak ada redirect, tidak
 * ada dependency OAuth - itu keputusan yang sudah disepakati untuk tahap ini.
 */
export function OAuthButtons() {
  const { addToast } = useToast();

  return (
    <>
      <div className="mt-5 flex items-center gap-3" aria-hidden="true">
        <span className="h-px flex-1 bg-[color:var(--color-border)]" />
        <span className="text-[12px] text-[color:var(--color-fg-subtle)]">atau login dengan</span>
        <span className="h-px flex-1 bg-[color:var(--color-border)]" />
      </div>

      <div className="mt-3 grid grid-cols-3 gap-2">
        {OAUTH_BUTTONS.map((button) => (
          <button
            key={button.provider}
            type="button"
            onClick={() =>
              addToast({
                type: 'info',
                title: 'Fitur OAuth sedang dikembangkan',
                description: `${button.label} belum terhubung. Silakan masuk dengan email dan kata sandi.`,
              })
            }
            className="inline-flex items-center justify-center gap-2 rounded-[10px] border px-3 py-2.5 text-[13px] font-medium transition-opacity hover:opacity-90"
            style={{
              background: button.bg,
              borderColor: button.border,
              color: button.provider === 'google' ? '#1f2328' : '#FFFFFF',
            }}
            aria-label={`Masuk dengan ${button.label} (belum tersedia)`}
          >
            {OAUTH_ICONS[button.provider]}
            <span className="hidden sm:inline">{button.label}</span>
          </button>
        ))}
      </div>
    </>
  );
}
