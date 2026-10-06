import { useEffect, useState } from 'react';
import { cn } from '@/lib/utils';
import type { QualityTier } from './sceneQuality';

const TIER_LABEL: Record<QualityTier, string> = {
  tinggi: 'Tinggi',
  sedang: 'Sedang',
  rendah: 'Rendah',
};

/**
 * Pengukur FPS untuk scene 3D, dipakai bersama oleh scene greenhouse dan
 * scene perangkat keras.
 *
 * Hanya aktif lewat `?fps=1` di URL, jadi tidak ada biaya pada pemakaian biasa.
 *
 * Angka FPS tidak dihitung di sini, tapi diterima dari `useAdaptiveQuality`.
 * Alasannya pengukuran harus dilakukan pada canvas yang sedang aktif saja:
 * kalau scene sedang dijeda, rAF browser tetap berjalan dan angka yang
 * terkumpul berasal dari frame kosong, bukan scene yang sedang digambar.
 *
 * `paused` ditampilkan eksplisit sebagai "jeda" supaya angka FPS yang tinggi
 * tidak disalahartikan sebagai scene yang ringan.
 */
export function FpsMeter({
  enabled,
  fps,
  tier,
  paused = false,
}: {
  enabled: boolean;
  fps: number;
  tier: QualityTier;
  paused?: boolean;
}) {
  if (!enabled) return null;

  return (
    <div
      className={cn(
        'pointer-events-none absolute left-4 top-4 z-30 rounded-md border border-white/15',
        'bg-black/70 px-2 py-1 font-[family-name:var(--font-mono)] text-[11px] text-white/90',
        'backdrop-blur-md',
      )}
    >
      {paused ? (
        <span className="text-white/60">Jeda (di luar layar)</span>
      ) : (
        <>
          <span>{fps > 0 ? `${fps} FPS` : 'Mengukur...'}</span>
          <span className="mx-1 text-white/40">|</span>
          <span className="text-white/70">{TIER_LABEL[tier]}</span>
        </>
      )}
    </div>
  );
}

/**
 * Baca flag `?fps=1` dari URL.
 *
 * Memakai `location.search` langsung, bukan `useSearchParams` dari
 * react-router: pemanggilnya adalah komponen scene, bukan route.
 */
export function useFpsFlag(): boolean {
  const [on, setOn] = useState(false);

  useEffect(() => {
    setOn(new URLSearchParams(window.location.search).get('fps') === '1');
  }, []);

  return on;
}