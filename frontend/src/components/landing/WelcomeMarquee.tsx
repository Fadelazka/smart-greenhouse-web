import { Leaf, Sparkles } from 'lucide-react';
import { useReducedMotion } from '@/hooks/useReducedMotion';

/**
 * Pita berjalan "SELAMAT DATANG DI PRODUK KAMI" di antara hero dan Fitur Utama.
 *
 * Font: JetBrains Mono, weight 500. Weight 700 TIDAK dipakai, dan ini pilihan
 * sadar, bukan kelalaian: `main.tsx` hanya memuat `@fontsource/jetbrains-mono/500.css`
 * sebagai web font. Font 700 memang ada di paket, tapi kalau dimuat lewat CSS
 * ia menarik seluruh subset (latin, latin-ext, cyrillic, greek, vietnamese)
 * sebagai file woff2 + woff baru, padahal teks di sini cuma Latin basic.
 * Dengan 500, teks neon sudah terbaca dan bundle tidak bertambah.
 *
 * Efek futuristik achieved dari kombinasi yang sudah ada: `letter-spacing` lebar,
 * uppercase, dan glow hijau berlapis. Tidak perlu font display tambahan.
 *
 * Loop seamless
 * -------------
 * Isi track sengaja ditulis dua kali (`TRACK` di-render dua kali) lalu
 * `translateX(0)` -> `translateX(-50%)`. Ini hanya mulus kalau satu salinan
 * tepat sama lebarnya dengan yang lain, jadi kedua salinan harus berasal dari
 * array yang sama dan tidak boleh disisipi elemen lain.
 *
 * Kenapa jarak pakai padding, bukan `gap`: `gap` menambah lebar di ujung baris,
 * dan saat `translateX(-50%)` menggeser, ujung salinan pertama akan menyisakan
 * celah sesaat sebelum digantikan salinan kedua. Semua jarak dibuat lewat padding
 * di dalam tiap item supaya lebar kedua salinan selalu identik.
 *
 * Performa
 * --------
 * Hanya `transform` yang dianimasikan, jadi tidak ada layout maupun paint per
 * frame. `will-change: transform` membuat browser hoist track ini ke layer
 * sendiri supaya teks yang tercetak di luar viewport tetap dirender di GPU.
 *
 * Glow `text-shadow` berukuran 20px + 40px memang mahal kalau di-paint ulang
 * tiap frame, tapi karena track tidak berubah bentuk, cat itu cukup di-cache
 * sekali lalu hanya digeser. Karena itu duration 25 detik dipilih lambat: semakin
 * lambat pergeseran, semakin sedikit frame yang perlu di-composite.
 *
 * Aksesibilitas: track dianimated diberi `aria-hidden` supaya pembacanya
 * tidak membaca frasa yang sama delapan kali, dan teks `sr-only` di luar
 * track menyediakan sekali baca yang tetap ada walau CSS dimatikan.
 */

const PHRASE = 'SELAMAT DATANG DI PRODUK KAMI';

/** Berapa kali frasa diulang per salinan. Minimal 3 supaya layar 4K tidak pernah terlihat kosong. */
const REPEATS = 4;

const TRACK = Array.from({ length: REPEATS }, (_, i) => i);

/**
 * Nama keyframe dan durasi disatukan di sini, bukan ditulis terpisah di
 * component, supaya `index.css` dan file ini punya satu sumber kebenaran.
 *
 * `ANIM_NAME` adalah NAMA keyframe, bukan `@keyframes ...`. At-rule itu hanya
 * boleh muncul di CSS, sementara properti `animation` di inline style menerima
 * nama keyframe polos. Kalau `@keyframes marquee-scroll` ikut ditulis di sini,
 * seluruh shorthand jadi tidak valid dan animasinya diamtotal.
 */
const ANIM_NAME = 'marquee-scroll';
const DURATION_S = 25;

function Track() {
  return (
    <div className="flex shrink-0 items-center">
      {TRACK.map((i) => (
        <span
          key={i}
          className="flex shrink-0 items-center px-8 text-[13px] font-medium uppercase text-[color:var(--color-canopy)] sm:text-sm"
          style={{
            fontFamily: 'var(--font-mono)',
            letterSpacing: '0.3em',
            textShadow:
              '0 0 20px rgba(34, 197, 94, 0.8), 0 0 40px rgba(34, 197, 94, 0.4)',
          }}
        >
          <Leaf className="mr-8 size-4 shrink-0 opacity-80" aria-hidden="true" />
          {PHRASE}
          <Sparkles className="ml-8 size-4 shrink-0 opacity-80" aria-hidden="true" />
        </span>
      ))}
    </div>
  );
}

export function WelcomeMarquee() {
  const reducedMotion = useReducedMotion();

  // Pita ini sepenuhnya dekoratif: isinya berulang, dan teksnya sudah dicetak
  // sebagai heading di hero. Jadi track yang dianimated diberi `aria-hidden`, dan
  // satu kalimat penuh disimpan sebagai teks `sr-only`. Dengan begitu screen
  // reader membaca frasa persis sekali, bukan delapan kali, dan teks itu tetap
  // tersedia kalau CSS dimatikan.
  //
  // Catatan: penjelasan ini pakai `//`, bukan `{/* */}`. Memasang `{/* */}`
  // tepat sebelum elemen akan menjadikannya anak JSX kedua, dan TypeScript
  // menolak dengan "JSX expressions must have one parent element".
  return (
    <div
      className="relative flex h-14 w-full items-center overflow-hidden border-y border-green-500/30 bg-[#0F1F1A] sm:h-16"
      style={{
        boxShadow:
          'inset 0 1px 0 0 rgba(34,197,94,0.5), inset 0 -1px 0 0 rgba(34,197,94,0.5), 0 0 10px rgba(34,197,94,0.5)',
      }}
    >
      <span className="sr-only">{PHRASE}</span>

      {/* Garis hijau tipis di tepi atas dan bawah. */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-green-500 to-transparent"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-transparent via-green-500 to-transparent"
      />

      {/*
        Absolute supaya track tidak ikut menentukan lebar flexbox, dan
        `min-w-max` menjaga isi tidak dipotong sebelum animasi sempat berjalan.

        Dua salinan `Track` berdiri berdampingan. `translateX(-50%)` pada
        wrapper berarti menggeser tepat satu lebar salinan, jadi saat salinan
        pertama keluar layar, salinan kedua sudah berada di posisi yang sama
        persis. Itu yang bikin loop-nya tidak kelihatan.
      */}
      <div
        aria-hidden="true"
        className="flex min-w-max will-change-transform motion-reduce:translate-x-0"
        style={
          reducedMotion
            ? undefined
            : { animation: `${ANIM_NAME} ${DURATION_S}s linear infinite` }
        }
      >
        <Track />
        <Track />
      </div>
    </div>
  );
}