import { Component, type ErrorInfo, type ReactNode } from 'react';
import { RefreshCw, TriangleAlert } from 'lucide-react';

/**
 * Batas error untuk satu bagian halaman.
 *
 * Tanpa boundary, satu error render di mana pun membuat React melepas seluruh
 * pohon: halaman jadi kosong dan satu-satunya jejaknya error merah di console
 * yang tidak dilihat pengguna. Itu persis yang terjadi di scene 3D, jadi
 * boundary dipakai di rute yang paling berat.
 *
 * Prinsipnya: bagian yang bermasalah dikurung, bagian lain (sidebar, header,
 * navigasi) tetap hidup dan bisa dipakai untuk pindah halaman.
 */
type Props = {
  children: ReactNode;
  /** Nama bagian, supaya pesan error menyebut bagian mana yang gagal. */
  label: string;
  /** Mengubah `key` akan memasang ulang boundary dan mencoba render lagi. */
  resetKey?: string | number;
};

type State = { error: Error | null };

export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    // Tetap dicatat ke console supaya penyebabnya tidak hilang saat
    // boundary berhasil menahan-la.
    console.error(
      `[error-boundary] ${this.props.label} gagal dirender:`,
      error,
      info.componentStack,
    );
  }

  componentDidUpdate(prev: Props): void {
    if (prev.resetKey !== this.props.resetKey && this.state.error) {
      this.setState({ error: null });
    }
  }

  render(): ReactNode {
    const { error } = this.state;
    if (!error) return this.props.children;

    return (
      <div className="rounded-xl border border-[color:var(--color-destructive)] bg-[color:var(--color-surface)] p-6">
        <div className="flex items-start gap-3">
          <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-[color:var(--color-destructive)]/12 text-[color:var(--color-destructive)]">
            <TriangleAlert className="size-5" aria-hidden="true" />
          </span>

          <div className="min-w-0">
            <h2 className="text-[15px] font-semibold">
              Bagian {this.props.label} gagal dimuat
            </h2>
            <p className="mt-1 text-[13px] leading-relaxed text-[color:var(--color-fg-muted)]">
              Halaman lain tetap bisa dipakai. Coba muat ulang bagian ini; kalau
              tetap gagal, periksa console browser untuk detail errornya.
            </p>
            <p className="value-tabular mt-2 break-words text-[12px] text-[color:var(--color-fg-subtle)]">
              {error.message}
            </p>

            <button
              type="button"
              onClick={() => this.setState({ error: null })}
              className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-[10px] bg-[color:var(--color-canopy)] px-4 py-2.5 text-[14px] font-semibold text-white transition-colors hover:bg-[color:var(--color-canopy-deep)]"
            >
              <RefreshCw className="size-4" aria-hidden="true" />
              Coba lagi
            </button>
          </div>
        </div>
      </div>
    );
  }
}
