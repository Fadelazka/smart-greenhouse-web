import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

/**
 * Onboarding tour untuk pengguna baru.
   *
   * Tujuan: jelaskan setiap fitur (data, kendali perangkat, deteksi error,
 * tampilan 3D) dengan bahasa biasa, bisa dijeda, dan bisa dilewati.
 *
 * IMPORTANT - why this is hand-rolled instead of react-joyride:
 * - Tidak perlu dependency baru (batasan keras dari PLANNING.md).
 * - Harus memakai komponen `Button` dan design token yang sudah ada; library
 *   bawaan membawa style sendiri yang harus dilawan, bukan dipakai ulang.
 * - Tour ini hanya butuh "sorot satu elemen + tampilkan teks", dan itu cukup
 *   sekitar 120 baris di sini. Kemampuan tambahan react-joyride (multi-route,
 *   beacon, tooltip untuk selector sembarang) tidak dipakai app ini.
 *
 * Penandaan memakai atribut `data-tour` pada elemen asli, bukan selector CSS
 * atau ref, supaya markup tetap jadi satu-satunya sumber kebenaran dan tour
 * gagal loudly di mode dev kalau nama anchor berubah.
 */

/**
 * Dinaikkan kalau teks langkah atau nama anchor berubah, supaya user lama
 * tetap melihat tour versi terbaru.
 */
const TOUR_VERSION = 1;
const STORAGE_KEY = `greenhouse.tour.v${TOUR_VERSION}`;

export type TourStep = {
  /** Element with this `data-tour` value becomes the highlight target. */
  target: string;
  title: string;
  body: string;
  /** Side the bubble should sit relative to the target. Defaults to 'bottom'. */
  placement?: 'top' | 'bottom' | 'left' | 'right';
};

/*
 * Urutan step mengikuti cara orang pertama kali memakai aplikasi: baca data,
 * pahami mode, coba kendali, lalu lihat fitur pelengkap. Menu navigasi tidak
 * di-highlight di step pertama karena daftar itemnya panjang, dan menyorot
 * seluruh daftar hanya menutupi isinya sendiri tanpa menjelaskan apa pun.
 */
const STEPS: TourStep[] = [
  {
    target: 'dashboard-sensors',
    title: 'Baca kondisi rumah hijau',
    body: 'Kartu di atas menampilkan suhu, kelembapan udara, kelembapan tanah, dan kekuatan sinyal WiFi ESP32. Semua angka diperbarui otomatis tanpa perlu me-refresh halaman.',
    placement: 'bottom',
  },
  {
    target: 'dashboard-mode',
    title: 'Mode Otomatis atau Manual',
    body: 'Di mode Otomatis, ESP32 memutuskan sendiri kapan pompa, kipas, dan lampu menyala. Di mode Manual, kamu yang memegang kendali penuh.',
    placement: 'top',
  },
  {
    target: 'dashboard-actuators',
    title: 'Kendali perangkat dari sini',
    body: 'Pompa air, kipas angin, dan lampu punya tombol nyala/mati. Mode Manual selalu meminta konfirmasi dulu supaya tidak ada salah klik.',
    placement: 'top',
  },
  {
    target: 'nav-menu',
    title: 'Semua menu ada di sini',
    body: 'Pindah halaman kapan saja lewat menu samping ini: Riwayat untuk data lengkap, Log Aktivitas untuk catatan perubahan, dan Pengaturan untuk batas ideal serta panduan lengkap.',
    placement: 'right',
  },
  {
    target: 'nav-visualisasi',
    title: 'Lihat rumah hijau dalam 3D',
    body: 'Visualisasi 3D menampilkan posisi sensor, relay, dan LCD sesuai data asli. Cocok untuk memeriksa susunan perangkat.',
    placement: 'right',
  },
  {
    target: 'nav-pengaturan',
    title: 'Atur batas dan baca panduan',
    body: 'Di Pengaturan kamu bisa menentukan batas ideal tiap sensor, mengkalibrasi, dan membaca panduan cara memakai aplikasi ini.',
    placement: 'right',
  },
];

/**
 * OnboardingProvider - membungkus app dan mengatur kapan tour muncul.
 *
 * Tour hanya muncul di kunjungan pertama per browser (flag localStorage), dan
 * hanya untuk user yang sudah login - tour di halaman depan sebelum login
 * tidak ada gunanya karena menjelaskan fitur dashboard yang belum terlihat.
 */
export function OnboardingProvider({
  children,
  enabled,
}: {
  children: ReactNode;
  /** Biasanya `status === 'authenticated'` dari auth store. */
  enabled: boolean;
}) {
const [open, setOpen] = useState(false);
  const [index, setIndex] = useState(0);
  const [rect, setRect] = useState<DOMRect | null>(null);

  const location = useLocation();
  const step = STEPS[index];
  const finished = index >= STEPS.length;

  /*
   * Tour hanya boleh muncul di Dashboard. Anchor-nya (kartu sensor, mode,
   * aktuator) hanya ada di halaman itu, dan di halaman lain seperti
   * Visualisasi 3D overlay-nya akan menutupi canvas tanpa menjelaskan
   * apa pun - hasilnya user melihat layar gelap dan mengira aplikasinya rusak.
   */
  const onDashboard = location.pathname === '/dashboard';

  useEffect(() => {
    if (!enabled || !onDashboard) return;

    let seen: string | null = null;
    try {
      seen = window.localStorage.getItem(STORAGE_KEY);
    } catch {
      // Mode privat / storage dimatikan. Tour muncul di tiap kunjungan
      // adalah hal yang bisa diterima, aplikasi crash bukan.
    }
    if (!seen) setOpen(true);
  }, [enabled, onDashboard]);

  const close = useCallback(() => {
    setOpen(false);
    setIndex(STEPS.length);
    try {
      window.localStorage.setItem(STORAGE_KEY, 'done');
    } catch {
      // ignore storage failures
    }
  }, []);

  const advance = useCallback(() => {
    if (index >= STEPS.length - 1) {
      close();
      return;
    }
    setIndex((i) => i + 1);
  }, [close, index]);

  // Kotak elemen target diukur ulang setiap langkah atau perubahan state.
  // Kotak elemen target diukur ulang setiap langkah atau perubahan state,
  // supaya bubble tidak sempat tampil di posisi lama.
  useEffect(() => {
    if (!open || !step || finished) {
      setRect(null);
      return;
    }

    const measure = () => {
      const el = document.querySelector<HTMLElement>(`[data-tour="${step.target}"]`);
      setRect(el ? el.getBoundingClientRect() : null);
    };

    measure();
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, true);
    // Jeda 300ms memberi waktu animasi masuk selesai sebelum kotak dibaca.
    const timer = window.setTimeout(measure, 300);

    return () => {
      window.removeEventListener('resize', measure);
      window.removeEventListener('scroll', measure, true);
      window.clearTimeout(timer);
    };
  }, [open, step, finished]);

  // Dukungan keyboard: panah untuk navigasi, Escape untuk menutup.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
      if (e.key === 'ArrowRight' || e.key === 'Enter') advance();
      if (e.key === 'ArrowLeft') setIndex((i) => Math.max(0, i - 1));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, close, advance]);

  // Di bawah ini overlay dan bubble digambar. Menutup lewat tombol "Lewati" atau
  // Escape menandai tour selesai supaya tidak muncul lagi - inilah makna
  // "dapat dilewati": user tidak pernah dipaksa melihatnya dua kali.
  if (!open || finished || !step) return <>{children}</>;

  const bubbleStyle = computeBubbleStyle(rect, step.placement);

  return (
    <>
      {children}

      <AnimatePresence>
        {open && !finished && step && (
          <>
            {/*
              Latar gelap. Sengaja pointer-events-none: kalau overlay ini
              menangkap klik, satu bug kecil di tour membuat seluruh aplikasi
              tidak bisa diklik dan user mengira web-nya hang. Tour tidak
              boleh pernah bisa mengunci halaman - menutupnya selalu lewat
              tombol Lewati, tombol X, atau tombol Escape.
            */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              aria-hidden="true"
              className="pointer-events-none fixed inset-0 z-[70] bg-black/50 backdrop-blur-[2px]"
            />

            {/* Highlight ring around the target element. */}
            {rect && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="pointer-events-none fixed z-[71] rounded-xl ring-2 ring-[color:var(--color-canopy)]"
                style={{
                  top: rect.top - 4,
                  left: rect.left - 4,
                  width: rect.width + 8,
                  height: rect.height + 8,
                }}
              />
            )}

            {/* The bubble. Fixed positioning computed from the target rect. */}
            <motion.div
              key={step.target}
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              transition={{ duration: 0.2 }}
              className="fixed z-[72] w-[min(340px,calc(100vw-2rem))] rounded-xl border border-[color:var(--color-border-strong)] bg-[color:var(--color-surface)] p-4 shadow-2xl"
              style={bubbleStyle}
              role="dialog"
              aria-modal="true"
              aria-label={step.title}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[12px] text-[color:var(--color-canopy)]">
                    Langkah {index + 1} dari {STEPS.length}
                  </p>
                  <h2 className="mt-0.5 text-[15px] font-semibold">{step.title}</h2>
                </div>
                <button
                  type="button"
                  onClick={close}
                  aria-label="Tutup panduan"
                  className="-mt-1 -mr-1 shrink-0 rounded-md p-1 text-[color:var(--color-fg-subtle)] transition-colors hover:text-[color:var(--color-fg)]"
                >
                  <X className="size-4" aria-hidden="true" />
                </button>
              </div>

              <p className="mt-2 text-[13px] leading-relaxed text-[color:var(--color-fg-muted)]">
                {step.body}
              </p>

              <div className="mt-4 flex items-center justify-between gap-3">
                {/* Titik penanda langkah: titik terisi = posisi sekarang. */}
                <div
                  className="flex items-center gap-1.5"
                  role="progressbar"
                  aria-valuemin={1}
                  aria-valuemax={STEPS.length}
                  aria-valuenow={index + 1}
                  aria-label={`Langkah ${index + 1} dari ${STEPS.length}`}
                >
                  {STEPS.map((_, i) => (
                    <span
                      key={i}
                      className={cn(
                        'size-1.5 rounded-full transition-colors',
                        i === index ? 'bg-[color:var(--color-canopy)]' : 'bg-[color:var(--color-fg-subtle)]/40',
                      )}
                    />
                  ))}
                </div>

                <div className="flex items-center gap-2">
                  {/* Tombol Lewati: menutup tour dan menandainya selesai, sesuai
                    syarat "dapat dilewati". */}
                  <Button variant="ghost" size="sm" onClick={close}>
                    Lewati
                  </Button>
                  <Button size="sm" onClick={advance}>
                    {index === STEPS.length - 1 ? 'Selesai' : 'Lanjut'}
                  </Button>
                </div>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </>
  );
}

/**
 * Memposisikan bubble di samping kotak target.
 *
 * Kalau posisi pilihan sudah akan membuat bubble keluar layar (misalnya item
 * nav di dekat tepi kanan), posisinya dibalik ke sisi sebaliknya. Ini penting
 * di viewport 375px, tempat sidebar sama sekali tidak terlihat.
 */
function computeBubbleStyle(
  rect: DOMRect | null,
  placement: TourStep['placement'],
): React.CSSProperties {
  const gap = 12;
  const maxW = 340;
  const margin = 12;

  if (!rect) {
    // Target tidak ditemukan (misalnya sedang di halaman lain):
    // bubble dipusatkan seperti modal biasa supaya teksnya tetap terbaca.
    return {
      top: '50%',
      left: '50%',
      x: '-50%',
      y: '-50%',
    };
  }

  const vw = window.innerWidth;
  const vh = window.innerHeight;
  let side = placement ?? 'bottom';

  // Target sama sekali di luar viewport (misalnya sidebar yang masih
  // off-canvas di HP): bubble dipusatkan saja. Menyorot elemen yang tidak
  // terlihat sama persis seperti tidak menyorot apa pun.
  const offscreen =
    rect.bottom < 0 || rect.top > vh || rect.right < 0 || rect.left > vw || rect.width === 0;

  if (offscreen) {
    // Pakai x/y, bukan `transform`, karena animasi framer-motion di bubble
    // memakai scale yang akan menimpa transform CSS ini.
    return {
      top: '50%',
      left: '50%',
      x: '-50%',
      y: '-50%',
    };
  }

  const wouldOverflow = (s: TourStep['placement']) => {
    if (s === 'bottom') return rect.bottom + gap + 180 > vh;
    if (s === 'top') return rect.top - gap - 180 < 0;
    if (s === 'right') return rect.right + gap + maxW > vw;
    return rect.left - gap - maxW < 0;
  };

  if (wouldOverflow(side)) {
    if (side === 'bottom') side = 'top';
    else if (side === 'top') side = 'bottom';
    else if (side === 'right') side = 'left';
    else side = 'right';
  }

  const style: React.CSSProperties = {};
  switch (side) {
    case 'bottom':
      style.top = rect.bottom + gap;
      style.left = Math.min(Math.max(rect.left, margin), vw - maxW - margin);
      break;
    case 'top':
      style.top = rect.top - gap - 180;
      style.left = Math.min(Math.max(rect.left, margin), vw - maxW - margin);
      break;
    case 'right':
      style.left = rect.right + gap;
      style.top = Math.min(Math.max(rect.top, margin), vh - 220);
      break;
    case 'left':
      style.left = Math.max(margin, rect.left - gap - maxW);
      style.top = Math.min(Math.max(rect.top, margin), vh - 220);
      break;
  }
  return style;
}
