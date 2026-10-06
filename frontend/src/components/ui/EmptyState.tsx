import type { ComponentType, SVGProps } from 'react';
import { RefreshCw } from 'lucide-react';
import { cn } from '@/lib/utils';

/**
 * Empty state yang membantu - dengan ilustrasi, pesan, dan aksi.
 *
 * Pesannya ditulis untuk user awam: bukan "no data" atau kode error, tapi
 * apa yang terjadi dan apa yang harus dilakukan berikutnya. Karena itu `action`
 * hampir selalu menyertai - empty state tanpa jalan keluar membuat user buntu.
 */
export function EmptyState({
  Icon,
  title = 'Belum ada data',
  description = 'Pastikan ESP32 terhubung, lalu coba lagi.',
  action,
  className,
}: {
  Icon?: ComponentType<SVGProps<SVGSVGElement>>;
  title?: string;
  description?: string;
  action?: { label?: string; onClick: () => void };
  className?: string;
}) {
  return (
    <div
      className={cn(
        'glass flex flex-col items-center justify-center gap-3 px-5 py-10 text-center',
        className,
      )}
    >
      {Icon && (
        <div
          aria-hidden="true"
          className="grid size-12 place-items-center rounded-xl"
          style={{
            color: 'var(--color-canopy)',
            backgroundColor: 'color-mix(in oklab, var(--color-canopy) 12%, transparent)',
          }}
        >
          <Icon className="size-6" />
        </div>
      )}

      <div>
        <h3 className="text-[15px] font-medium text-[color:var(--color-fg)]">{title}</h3>
        <p className="mx-auto mt-1 max-w-[34ch] text-[13px] text-[color:var(--color-fg-muted)]">
          {description}
        </p>
      </div>

      {action && (
        <button
          type="button"
          onClick={action.onClick}
          className="mt-1 inline-flex items-center gap-1.5 rounded-[10px] bg-[color:var(--color-canopy)] px-3.5 py-2 text-[13px] font-semibold text-[color:var(--color-bg-deep)] transition-colors hover:bg-[color:var(--color-canopy-deep)]"
        >
          <RefreshCw className="size-3.5" aria-hidden="true" />
          {action.label ?? 'Coba Lagi'}
        </button>
      )}
    </div>
  );
}

/**
 * Error state yang ramah - dua baris: apa yang terjadi, lalu solusinya.
 *
 * `message` harus selalu berisi jalan keluar yang bisa dikerjakan user
 * ("cek WiFi ESP32 lalu refresh"), bukan dumps error dari server. Detail
 * teknis milik developer, bukan yang dicari user awam di layar ini.
 *
 * `retry` (fungsi) dipertahankan untuk ErrorBoundary; pemanggil biasa cukup
 * mengoper `onRetry`.
 */
export function ErrorState({
  title = 'Ada yang bermasalah',
  message,
  hint,
  // Dua nama prop dipertahankan: `onRetry` untuk halaman biasa, `retry`
  // dipakai ErrorBoundary yang sudah mengirim prop bernama itu.
  retry,
  onRetry,
  retryLabel = 'Coba Lagi',
  variant = 'destructive',
  className,
}: {
  title?: string;
  message: string;
  hint?: string;
  retry?: () => void;
  onRetry?: () => void;
  retryLabel?: string;
  variant?: 'destructive' | 'warning' | 'info';
  className?: string;
}) {
  const retryAction = onRetry ?? (typeof retry === 'function' ? retry : undefined);
  const tone = {
    destructive: 'var(--color-destructive)',
    warning: 'var(--color-warning)',
    info: 'var(--color-water)',
  } as const;

  const color = tone[variant];

  return (
    <div
      role="alert"
      className={cn('rounded-[10px] border p-4', className)}
      style={{
        color,
        borderColor: `color-mix(in oklab, ${color} 40%, transparent)`,
        backgroundColor: `color-mix(in oklab, ${color} 12%, transparent)`,
      }}
    >
      <div className="flex flex-wrap items-start gap-3">
        {/*
          Ikon warning di dalam lingkaran penuh, bukan garis bawah seperti
          AlertTriangle: user awam mengenali "lingkaran seru" sebagai tanda
          sesuatu salah jauh lebih cepat daripada bentuk garis.
        */}
        <span
          aria-hidden="true"
          className="mt-px grid size-6 shrink-0 place-items-center rounded-full text-white"
          style={{ backgroundColor: color }}
        >
          <svg
            className="size-3.5"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M12 8v5" />
            <path d="M12 16.5h.01" />
          </svg>
        </span>

        <div className="min-w-0 flex-1">
          <p className="text-[14px] font-semibold text-[color:var(--color-fg)]">{title}</p>
          <p className="mt-1 text-[13px] text-[color:var(--color-fg-muted)]">{message}</p>
          {hint && (
            <p className="mt-1 text-[13px] text-[color:var(--color-fg-subtle)]">{hint}</p>
          )}
        </div>

        {retryAction && (
          <button
            type="button"
            onClick={retryAction}
            className="shrink-0 rounded-[10px] border border-[color:var(--color-border-strong)] bg-[color:var(--color-surface)] px-3 py-1.5 text-[13px] font-medium text-[color:var(--color-fg)] transition-colors hover:bg-[color:var(--color-surface-raised)]"
          >
            {retryLabel}
          </button>
        )}
      </div>
    </div>
  );
}

/**
 * Loading state: skeleton, bukan spinner.
 *
 * Spinner hanya tells user "ada proses", tapi tidak memberitahu apa yang akan
 * muncul. Skeleton menunjukkan bentuk akhir konten lebih dulu, jadi halaman
 * tidak melompat saat data tiba. Spinner tetap dipakai di dalam tombol dan
 * tempat yang sangat kecil, di situ skeleton tidak punya bentuk meaningful.
 */
export function LoadingState({
  rows = 3,
  message,
  className,
}: {
  rows?: number;
  message?: string;
  className?: string;
}) {
  return (
    <div className={cn('glass flex flex-col gap-3 p-5', className)} aria-busy="true">
      {message && (
        <p role="status" className="text-[13px] text-[color:var(--color-fg-muted)]">
          {message}
        </p>
      )}

      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex items-center gap-3">
          <div className="skeleton size-9 shrink-0 rounded-full" />
          <div className="flex flex-1 flex-col gap-1.5">
            <div className="skeleton h-3 w-1/3" />
            <div className="skeleton h-2.5 w-2/3" />
          </div>
        </div>
      ))}

      <span className="sr-only">Memuat data</span>
    </div>
  );
}
