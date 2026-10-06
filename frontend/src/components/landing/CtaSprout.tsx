import { useMemo } from 'react';
import { motion } from 'framer-motion';
import { useReducedMotion } from '@/hooks/useReducedMotion';

/**
 * Tanaman kecil yang tumbuh di card CTA "Siap memulai?".
 *
 * Digiambar sebagai satu SVG di dalam wrapper `pointer-events-none`, jadi
 * tidak pernahgrab klik tombol di atasnya. Semuanya Closed Path supaya tidak
 * ada elemen yang keluar dari viewBox dan tidak menimpa card.
 *
 * Posisi, delay, durasi, dan ukuran daun diacak sekali lewat `useMemo`
 * supaya bentuknya tidak berubah-ubah setiap re-render. Daun lalu bergoyang
 * pelan memakai keyframe `leaf-sway` yang sudah ada di index.css, bukan
 * animasi framer-motion: keyframe CSS itu sudah dinetralkan otomatis oleh
 * blok `prefers-reduced-motion` global, jadi respek preferensi pengguna tidak
 * bergantung pada logika komponen ini.
 */

type LeafSpec = {
  y: number;
  x: number;
  height: number;
  width: number;
  flip: boolean;
  hue: 'canopy' | 'deep';
  duration: number;
  delay: number;
};

type SproutProps = LeafSpec & { reducedMotion: boolean };

const LEAF_COUNT = 5;
const STEM_TOP = 24;
const SOIL_Y = 104;

function Leaf({ y, x, height, width, flip, hue, duration, delay, reducedMotion }: SproutProps) {
  const fill = hue === 'canopy' ? 'var(--color-canopy)' : 'var(--color-canopy-deep)';
  const vein = hue === 'canopy' ? 'rgba(34,197,94,0.55)' : 'rgba(22,163,74,0.6)';

  // Daun digambar dari pangkal di (x, y) ke arah kiri-atas atau kanan-atas.
  // flip dicatat lewat scaleX(-1) pada grup, transform-origin di pangkal daun
  // supaya yang bergerak adalah ujung daun, bukan pusat SVG.
  const side = flip ? -1 : 1;
  const tipX = x + side * width;
  const tipY = y - height;
  const midX = x + side * width * 0.35;

  return (
    <g
      style={{
        transformOrigin: `${x}px ${y}px`,
        animation: reducedMotion ? 'none' : `leaf-sway ${duration}s ease-in-out ${delay}s infinite`,
      }}
    >
      <path
        d={`M${x} ${y} C${midX} ${y - height * 0.35}, ${midX} ${tipY + height * 0.2}, ${tipX} ${tipY} C${
          midX + side * width * 0.35
        } ${tipY + height * 0.45}, ${midX + side * width * 0.1} ${y - height * 0.2}, ${x} ${y} Z`}
        fill={fill}
        fillOpacity={hue === 'canopy' ? 0.28 : 0.24}
      />
      <path
        d={`M${x} ${y} C${midX} ${y - height * 0.4}, ${midX} ${tipY + height * 0.25}, ${tipX} ${tipY}`}
        fill="none"
        stroke={vein}
        strokeWidth="1.4"
        strokeLinecap="round"
      />
    </g>
  );
}

export function CtaSprout() {
  const reducedMotion = useReducedMotion();

  const leaves = useMemo<LeafSpec[]>(() => {
    let seed = 4271;
    const random = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };

    return Array.from({ length: LEAF_COUNT }, (_, index) => {
      // Daun ditumpuk dari bawah ke atas sepanjang batang, dengan jitter kecil
      // supaya tidak terbaca sebagai pola simetris sempurna.
      const t = (index + 1) / (LEAF_COUNT + 1);
      const y = SOIL_Y - 8 - t * (SOIL_Y - 8 - STEM_TOP);

      return {
        y,
        x: 60 + (random() - 0.5) * 4,
        height: 20 + random() * 10,
        width: 15 + random() * 7,
        flip: index % 2 === 0,
        hue: random() < 0.5 ? 'canopy' : 'deep',
        duration: 4 + random() * 2.5,
        delay: random() * 3,
      };
    });
  }, []);

  return (
    <div className="pointer-events-none mt-8 flex justify-center" aria-hidden="true">
      <svg viewBox="0 0 120 112" className="h-[88px] w-[96px] overflow-visible" fill="none">
        {/* Tanah: satu garis tipis di dasar, memberi sense akar tumbuh dari bawah */}
        <path
          d={`M14 ${SOIL_Y} C40 ${SOIL_Y - 3}, 80 ${SOIL_Y + 3}, 106 ${SOIL_Y}`}
          stroke="var(--color-canopy-deep)"
          strokeWidth="1.6"
          strokeLinecap="round"
          opacity="0.35"
        />

        {/*
          Batang: dipisah dari daun supaya batang bisa tumbuh tanpa ikut
          bergoyang. `pathLength` framer-motion menggambar garis dari pangkal
          ke ujung sesuai panjang path aslinya.
        */}
        <motion.path
          d={`M60 ${SOIL_Y} C58 ${SOIL_Y - 26}, 62 ${STEM_TOP + 16}, 60 ${STEM_TOP}`}
          stroke="var(--color-canopy-deep)"
          strokeWidth="2.4"
          strokeLinecap="round"
          initial={reducedMotion ? false : { pathLength: 0, opacity: 0 }}
          animate={{ pathLength: 1, opacity: 1 }}
          transition={{ duration: 0.9, ease: 'easeOut', delay: 0.1 }}
        />

        {/*
          Pucuk: lingkaran kecil di ujung batang. Muncul setelah batang selesai,
          jadi tanaman terlihat tumbuh dari bawah, bukan muncul utuh dari awal.
        */}
        <motion.circle
          cx="60"
          cy={STEM_TOP}
          r="3"
          fill="var(--color-canopy)"
          initial={reducedMotion ? false : { scale: 0, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ duration: 0.4, ease: 'backOut', delay: 0.9 }}
          style={{ transformOrigin: '60px 24px' }}
        />

        {leaves.map((leaf, index) => (
          <motion.g
            key={index}
            initial={reducedMotion ? false : { scale: 0, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{
              duration: 0.5,
              ease: 'backOut',
              delay: 0.45 + index * 0.13,
            }}
            // scale di sini menimpa transformOrigin yang dipakai Leaf untuk
            // sway, jadi daun dikunci lewat wrapper ini: wrapper yang membesar,
            // Leaf yang bergoyang. Dua transform tidak perlu digabung.
            style={{ transformOrigin: `${leaf.x}px ${leaf.y}px` }}
          >
            <Leaf {...leaf} reducedMotion={reducedMotion} />
          </motion.g>
        ))}
      </svg>
    </div>
  );
}