import type { ReactNode } from 'react';
import { motion } from 'framer-motion';
import { useReducedMotion } from '@/hooks/useReducedMotion';

/**
 * Konfigurasi animasi masuk saat scroll, dipakai bersama oleh section Beranda.
 *
 * Kenapa file sendiri, bukan config inline di tiap section
 * -------------------------------------------------------
 * Sebelum file ini ada, tiap section menulis ulang `initial`, `whileInView`,
 * `viewport`, dan `transition` sendiri-sendiri. Isinya semua sama, tapi
 * tersebar di empat tempat, dan `viewport` pun tidak seragam. Ketika satu
 * section diubah, tiga lainnya tidak ikut berubah dan hasilnya jadi tidak
 * konsisten.
 *
 * Yang dipusatkan di sini
 * -----------------------
 * 1. `amount: 0.3` sebagai ganti `margin: '-100px'`.
 *    `margin` menambah area trigger, jadi animasi mulai saat elemen masih di
 *    bawah layar. Untuk section yang lebih tinggi dari viewport, itu membuat
 *    heading muncul bersamaan dengan konten yang belum pernah dilihat.
 *    `amount: 0.3` men-trigger saat 30% elemen benar-benar terlihat, sehingga
 *    urutannya benar-benar terbaca oleh mata.
 *
 * 2. `ease: [0, 0, 0.2, 1]`.
 *    Ini persis kurva `ease-out` di CSS, ditulis sebagai cubic-bezier karena
 *    framer-motion memakai array, bukan nama. String `easeOut` yang biasa
 *    dipakai di CSS tidak valid di sini.
 *
 * 3. Reduced motion lewat `initial={false}`.
 *    Elemen langsung tampil di kondisi akhir tanpa animasi sama sekali.
 *    Penting dilakukan di `initial`, bukan di `animate`, karena
 *    `whileInView` tidak akan menulis ulang state awal yang sudah `false`.
 *
 * Catatan: animasi framer-motion tidak dihormati oleh blok
 * `@media (prefers-reduced-motion)` di `index.css`. Aturan CSS itu hanya
 * menyasar properti CSS, sementara framer-motion menulis nilai secara inline
 * lewat JS. Tanpa `initial={false}` di sini, pengguna yang meminta reduced
 * motion tetap akan melihat elemen bergerak dari bawah.
 */

/** Trigger scroll: sekali saja, saat 30% elemen terlihat. */
export const REVEAL_VIEWPORT = { once: true, amount: 0.3 } as const;

/** Jarak tempuh masuk, dalam piksel. Dipakai heading dan item alike. */
export const RISE = 30;

/** Jarak antar item dalam satu daftar, detik. */
export const STAGGER = 0.1;

/** Delay subheading relatif terhadap heading, detik. */
export const SUBHEADING_DELAY = 0.15;

type Ease = readonly [number, number, number, number];

/** cubic-bezier `ease-out` dari CSS. */
const EASE_OUT: Ease = [0, 0, 0.2, 1];

function reveal(duration: number, delay: number): {
  duration: number;
  delay: number;
  ease: Ease;
} {
  return { duration, delay, ease: EASE_OUT };
}

/**
 * Satu elemen yang muncul dari bawah.
 *
 * `as` dipilih supaya heading bisa dirender sebagai `motion.h2` dan subheading
 * sebagai `motion.p`, tanpa membungkus tag ekstra yang akan merusak urutan
 * heading di accessibility tree.
 */
export function RevealItem({
  as = 'div',
  id,
  delay = 0,
  duration = 0.6,
  className,
  children,
}: {
  as?: 'div' | 'h2' | 'h3' | 'p' | 'li';
  /** Dipasang ke elemen hasil, dipakai `aria-labelledby` milik section. */
  id?: string;
  /** Dalam detik. Untuk stagger, tulis `index * STAGGER`. */
  delay?: number;
  duration?: number;
  className?: string;
  children: ReactNode;
}) {
  const reducedMotion = useReducedMotion();
  const Tag = motion[as];

  return (
    <Tag
      id={id}
      initial={reducedMotion ? false : { opacity: 0, y: RISE }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={REVEAL_VIEWPORT}
      transition={reveal(duration, delay)}
      className={className}
    >
      {children}
    </Tag>
  );
}

/**
 * Blok heading + subheading untuk satu section.
 *
 * Subheading ditunda 0,15 detik supaya urutannya terbaca: judul muncul dulu,
 * baru penjelasnya menyusul. Kalau keduanya mulai bersamaan, mata membaca dua
 * baris sekaligus dan tidak sempat menangkap judulnya.
 */
export function RevealHeading({
  id,
  title,
  subtitle,
  className = 'mx-auto mb-16 max-w-2xl text-center',
}: {
  /** Became `aria-labelledby` milik section, sekaligus `id` heading. */
  id: string;
  title: string;
  subtitle?: string;
  className?: string;
}) {
  return (
    <div className={className}>
      <RevealItem
        as="h2"
        id={id}
        className="text-[clamp(24px,4vw,36px)] font-[family-name:var(--font-display)] font-bold"
      >
        {title}
      </RevealItem>
      {subtitle ? (
        <RevealItem
          as="p"
          delay={SUBHEADING_DELAY}
          className="mt-4 text-[clamp(15px,2vw,18px)] leading-relaxed text-[color:var(--color-fg-muted)]"
        >
          {subtitle}
        </RevealItem>
      ) : null}
    </div>
  );
}