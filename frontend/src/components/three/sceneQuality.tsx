import { useEffect, useRef, useState } from 'react';
import { useThree } from '@react-three/fiber';

/**
 * Kendali mutu bersama untuk scene 3D.
 *
 * File ini mengumpulkan semua hal yang dipakai lebih dari satu Canvas: tingkat mutu,
 * tabel dpr, dan pemicu resume. Menaruhnya di satu tempat mencegah hardware scene
 * mengimpor dari greenhouse scene, yang akan membuat kedua modul saling
 * terikat.
 *
 * Tujuan: tahan minimal 50 FPS di kedua scene. Alih-alih menebak perangkat
 * apa yang dipakai pengguna, FPS diukur lalu mutu diturunkan atau dinaikkan
 * mengikuti hasilnya.
 */
export type QualityTier = 'tinggi' | 'sedang' | 'rendah';

const TIERS: readonly QualityTier[] = ['rendah', 'sedang', 'tinggi'];

/**
 * Batas dpr per tingkat mutu.
 *
 * Yang diturunkan adalah rasio piksel, bukan jumlah frame. Untuk scene yang
 * sudah dibatasi dpr-nya, inilah cara paling langsung memangkas fill-rate
 * tanpa mengubah komposisi atau tata letak.
 */
export const DPR_BY_TIER: Record<QualityTier, [number, number]> = {
  tinggi: [1, 1.5],
  sedang: [1, 1.25],
  rendah: [0.75, 1],
};

/** Target sesuai Area 3. */
const TARGET_FPS = 50;
/** Batas bawah yang memicu penurunan mutu. */
const DOWNGRADE_FPS = 45;
/** Batas atas yang memicu kenaikan mutu. */
const UPGRADE_FPS = 57;

/** Sampel berturutan di bawah ambang sebelum turun satu tingkat. */
const DOWNGRADE_RUN = 3;
/** Sampel berturutan di atas ambang sebelum naik satu tingkat. */
const UPGRADE_RUN = 6;

/** Alias bahasa Inggris diterima supaya tidak mudah salah ketik. */
const ALIAS: Record<string, QualityTier> = {
  tinggi: 'tinggi',
  high: 'tinggi',
  sedang: 'sedang',
  medium: 'sedang',
  rendah: 'rendah',
  low: 'rendah',
};

function readOverride(): QualityTier | null {
  if (typeof window === 'undefined') return null;
  const raw = new URLSearchParams(window.location.search).get('kualitas');
  if (!raw) return null;
  return ALIAS[raw.trim().toLowerCase()] ?? null;
}

function step(tier: QualityTier, delta: number): QualityTier {
  const i = TIERS.indexOf(tier);
  return TIERS[Math.min(TIERS.length - 1, Math.max(0, i + delta))];
}

export type AdaptiveQuality = {
  /** Tingkat yang dipakai canvas ini. */
  tier: QualityTier;
  /** FPS hasil pengukuran, 0 sebelum ada sampel. */
  fps: number;
  /** True kalau mutu dikunci dari URL, jadi tidak ada sampling. */
  locked: boolean;
};

/**
 * `active` harus true hanya ketika canvasnya sedang tampil. Saat canvas dijeda,
 * sampling dihentikan supaya angka FPS berasal dari scene yang benar-benar
 * digambar, bukan dari frame kosong.
 *
 * Pengukuran memakai rAF di LUAR Canvas. `useFrame` hanya terpicu ketika R3F
 * benar-benar menggambar, jadi angkanya tidak menggambarkan frame rate browser
 * yang sebenarnya.
 */
export function useAdaptiveQuality(active: boolean): AdaptiveQuality {
  const override = readOverride();
  const [tier, setTier] = useState<QualityTier>(override ?? 'tinggi');
  const [fps, setFps] = useState(0);

  /*
    Jumlah penurunan pada sesi ini. Dipakai untuk memperpanjang syarat naik,
    supaya scene yang nyaris cukup tidak berayun antara tinggi dan sedang
    setiap beberapa detik.
  */
  const downgrades = useRef(0);
  const lowRun = useRef(0);
  const highRun = useRef(0);

  useEffect(() => {
    if (override) {
      setTier(override);
      return;
    }
    setTier('tinggi');
    downgrades.current = 0;
    lowRun.current = 0;
    highRun.current = 0;
  }, [override]);

  useEffect(() => {
    if (override || !active) {
      setFps(0);
      return;
    }

    let raf = 0;
    let frames = 0;
    let last = performance.now();
    let stopped = false;

    const tick = () => {
      if (stopped) return;
      frames += 1;
      const now = performance.now();
      const elapsed = now - last;

      // Satu sampel per detik penuh, supaya angkanya tidak bergetar.
      if (elapsed >= 1000) {
        const measured = (frames * 1000) / elapsed;
        setFps(Math.round(measured));

        if (measured < DOWNGRADE_FPS) {
          lowRun.current += 1;
          highRun.current = 0;
        } else if (measured > UPGRADE_FPS) {
          highRun.current += 1;
          lowRun.current = 0;
        } else {
          // Di antara dua ambang: tidak ada kecenderungan.
          lowRun.current = 0;
          highRun.current = 0;
        }

        const neededHigh = UPGRADE_RUN * (downgrades.current + 1);

        setTier((prev) => {
          if (lowRun.current >= DOWNGRADE_RUN && prev !== 'rendah') {
            downgrades.current += 1;
            lowRun.current = 0;
            return step(prev, -1);
          }
          if (highRun.current >= neededHigh && prev !== 'tinggi') {
            highRun.current = 0;
            return step(prev, 1);
          }
          return prev;
        });

        frames = 0;
        last = now;
      }

      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);

    return () => {
      stopped = true;
      cancelAnimationFrame(raf);
      lowRun.current = 0;
      highRun.current = 0;
    };
  }, [active, override]);

  return { tier, fps, locked: override !== null };
}

/**
 * Paksa render ulang sesaat setelah canvas aktif kembali.
 *
 * R3F berhenti total saat `frameloop="never"`, jadi waktu scene masuk kembali
 * ke layar tidak ada yang meminta frame. Tanpa pemicu ini scene muncul satu
 * frame kosong, atau tetap kosong sampai ada interaksi.
 */
export function ResumeOnActivate({ active }: { active: boolean }) {
  const invalidate = useThree((s) => s.invalidate);

  useEffect(() => {
    if (active) invalidate();
  }, [active, invalidate]);

  return null;
}

export { TARGET_FPS };
