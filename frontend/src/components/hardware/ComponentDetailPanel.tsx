import { AnimatePresence, motion } from 'framer-motion';
import { HARDWARE_PARTS } from './hardwareData';
import { ComponentDetailEmpty } from './ComponentDetailEmpty';
import { ComponentDetailFull } from './ComponentDetailFull';
import type { HardwareVerdict } from './useHardwareStatus';
import type { HardwareComponentId } from '@/types';
import type { QualityTier } from '../three/sceneQuality';

/**
 * Panel detail komponen: dispatcher antara default state dan detail lengkap.
 *
 * Panel ini tetap menjadi satu-satunya pintu masuk props untuk scene hardware,
 * sehingga HardwareScene tidak perlu tahu bentuk isi panelnya.
 *
 * Soal transisi: `AnimatePresence` dengan `mode="wait"` dipakai supaya panel
 * lama selesai menghilang dulu sebelum yang baru masuk. Tanpa `wait`, kedua
 * panel akan saling menimpa selama 200 milidetik dan teksnya bertumpuk
 * seperti bug log yang sudah diperbaiki.
 */

/** Durasi transisi, dibuat pendek supaya tidak terasa lambat. */
const FADE = 0.18;

export function ComponentDetailPanel({
  selected,
  verdict,
  still,
  onSelect,
  onClear,
  quality = 'tinggi',
}: {
  selected: HardwareComponentId | null;
  verdict: HardwareVerdict;
  still: boolean;
  /** Tingkat kualitas scene, diteruskan ke pratinjau mini. */
  quality?: QualityTier;
  onSelect: (id: HardwareComponentId) => void;
  onClear: () => void;
}) {
  return (
    <div className="flex h-full flex-col rounded-xl border border-border bg-card/70 p-6">
      {/*
        Tinggi panel ikut tinggi baris grid, bukan tinggi tetap.

        Versi lama mengunci area isi di `max-h-[34rem]`. Karena isi default
        state hanya totaled di bawah tinggi itu, panel terlihat setengah jadi
        dengan celah besar di bawah - persis keluhan "cuma setengah tinggi".
        Sekarang panel adalah `flex-col` setinggi barisnya (`h-full`) dan area
        isi memakai `flex-1`, jadi isinya ikut mengisi sampai bawah dan ikut
        menggulir sendiri kalau kontennya lebih panjang.

        `min-h-0` tetap wajib, bukan kosmetik: flex child-scroll di dalam
        `flex-col` menolak ikut menyusut tanpa itu, sehingga panel ini pernah
        memaksa halaman jadi lebih tinggi dari scene 3D.
      */}
      <div className="flex-1 min-h-0 overflow-y-auto">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={selected ?? 'empty'}
            initial={still ? false : { opacity: 0, x: 24 }}
            animate={{ opacity: 1, x: 0 }}
            exit={still ? undefined : { opacity: 0, x: -24 }}
            transition={{ duration: FADE, ease: 'easeOut' }}
          >
            {selected === null ? (
              <ComponentDetailEmpty still={still} onSelect={onSelect} quality={quality} />
            ) : (
              <ComponentDetailFull
                component={selected}
                verdict={verdict}
                still={still}
                quality={quality}
                onClear={onClear}
              />
            )}
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}

export { HARDWARE_PARTS };