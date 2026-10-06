/**
 * State dan preset pencahayaan untuk toggle siang/malam di halaman /visualisasi.
 *
 * Letak modul ini netral: `three/GreenhouseStructure.tsx` dan
 * `hardware/HardwareScene.tsx` sama-sama mengimpor dari sini. Kalau presetnya
 * diletakkan di salah satu scene, scene yang lain ikut terikat padanya.
 */

import { Color } from 'three';

export type TimeOfDay = 'day' | 'night';

export type TimeOfDayStorage = {
  read: () => TimeOfDay;
  write: (value: TimeOfDay) => void;
};

export const TIME_OF_DAY_KEY = 'viz-time-of-day';

/** Durasi perpindahan siang ke malam dan sebaliknya, dalam detik. */
export const TRANSITION_SECONDS = 0.8;

export const DAY_BACKGROUND = '#0d1117';
export const NIGHT_BACKGROUND = '#0F172A';

export type LightingPreset = {
  /** Warna clear color canvas. */
  background: string;
  /** Warna fog, dipakai scene yang punya fog. */
  fog: string;
  /** Warna directional utama. */
  keyColor: string;
  keyIntensity: number;
  /** Warna dan intensity directional pengisi dari sisi berlawanan. */
  fillColor: string;
  fillIntensity: number;
  /** Intensity ambient murni. */
  ambientIntensity: number;
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
};

/**
 * Greenhouse.
 *
 * Nilai siang disalin apa adanya dari `DayNightCycle` yang sebelumnya, supaya
 * mode siang tidak berubah sama sekali dari tampilan sekarang. Syarat "klik Sun
 * kembali ke setting sekarang" dipenuhi karena preset siang memakai angka yang
 * sama persis, bukan pendekatan baru.
 */
export const GREENHOUSE_DAY: LightingPreset = {
  background: DAY_BACKGROUND,
  fog: '#12141c',
  keyColor: '#fff5e0',
  keyIntensity: 1.35,
  fillColor: '#fff5e0',
  fillIntensity: 0,
  ambientIntensity: 0,
  hemiSky: '#cfe3f2',
  hemiGround: '#2a2118',
  hemiIntensity: 1.1,
};

export const GREENHOUSE_NIGHT: LightingPreset = {
  background: NIGHT_BACKGROUND,
  fog: '#0b1220',
  keyColor: '#93C5FD',
  keyIntensity: 0.3,
  fillColor: '#93C5FD',
  fillIntensity: 0,
  ambientIntensity: 0,
  hemiSky: '#1e3a5f',
  hemiGround: '#0b1220',
  hemiIntensity: 0.2,
};

/** Hardware: empat lapis cahaya, nilainya diturunkan dari `HardwareScene`. */
export const HARDWARE_DAY: LightingPreset = {
  background: DAY_BACKGROUND,
  fog: '#12141c',
  keyColor: '#ffffff',
  keyIntensity: 1.5,
  fillColor: '#7fa8d8',
  fillIntensity: 0.35,
  ambientIntensity: 0.3,
  hemiSky: '#bcd8ff',
  hemiGround: '#2a1f14',
  hemiIntensity: 0.45,
};

export const HARDWARE_NIGHT: LightingPreset = {
  background: NIGHT_BACKGROUND,
  fog: '#0b1220',
  keyColor: '#93C5FD',
  keyIntensity: 0.3,
  fillColor: '#93C5FD',
  fillIntensity: 0.2,
  ambientIntensity: 0.2,
  hemiSky: '#1e3a5f',
  hemiGround: '#0b1220',
  hemiIntensity: 0.2,
};

/** Warna tanah greenhouse: siang soil gelap, malam slate gelap. */
export const SOIL_DAY = '#2e2418';
export const SOIL_NIGHT = '#1F2937';

/** Emissive intensity lampu grow light greenhouse. Malam naik dua kali lipat. */
export const GROW_LIGHT_DAY = 3.2;
export const GROW_LIGHT_NIGHT = GROW_LIGHT_DAY * 2;

export const NIGHT_STAR_COUNT = 50;
export const NIGHT_STAR_SIZE = 0.5;
export const NIGHT_STAR_COLOR = '#ffffff';

/**
 * Ref blended satu angka: 0 = siang penuh, 1 = malam penuh.
 *
 * Satu ref dipakai bersama oleh seluruh bagian scene yang perlu berubah
 * bersamaan. Kalau tiap bagian punya jamnya sendiri, tanah bisa sudah gelap
 * sementara lampu masih terang.
 */
export type BlendRef = { current: number };

/**
 * Majukan nilai blend satu langkah dan kembalikan nilai barunya.
 *
 * `delta` dipakai langsung supaya durasinya tetap 0.8 detik pada frame rate
 * berapa pun. Kalau langkahnya dihitung dari jumlah frame, frame rate rendah
 * akan membuat transisi ikut melambat.
 */
export function advanceBlend(current: number, target: TimeOfDay, delta: number): number {
  const goal = target === 'night' ? 1 : 0;
  const step = delta / TRANSITION_SECONDS;
  if (current < goal) return Math.min(goal, current + step);
  if (current > goal) return Math.max(goal, current - step);
  return goal;
}

const isTimeOfDay = (value: unknown): value is TimeOfDay =>
  value === 'day' || value === 'night';

/**
 * Baca dan tulis mode di localStorage.
 *
 * Semua akses dibungkus try/catch karena localStorage bisa melempar di mode
 * privat sebagian browser, dan halaman ini tidak boleh gagal total hanya karena
 * preferensi tampilan tidak bisa disimpan.
 */
export const timeOfDayStorage: TimeOfDayStorage = {
  read: () => {
    try {
      const raw = window.localStorage.getItem(TIME_OF_DAY_KEY);
      return isTimeOfDay(raw) ? raw : 'day';
    } catch {
      return 'day';
    }
  },
  write: (value) => {
    try {
      window.localStorage.setItem(TIME_OF_DAY_KEY, value);
    } catch {
      /* preferensi tampilan tidak kritikal, abaikan kegagalan simpan */
    }
  },
};

/** Ease in-out untuk transisi, dipakai kalau interpolasi linier terasa kaku. */
export function easeInOut(t: number): number {
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
}

/** Preset yang semua warnanya sudah jadi objek `THREE.Color`, siap di-lerp. */
export type ColorizedPreset = {
  background: Color;
  fog: Color;
  keyColor: Color;
  fillColor: Color;
  hemiSky: Color;
  hemiGround: Color;
};

/**
 * Ubah preset string menjadi objek `THREE.Color` sekali saja, bukan tiap frame.
 *
 * Dipakai kedua scene, jadi diletakkan di modul yang sama dengan presetnya:
 * kalau masing-masing scene punya salinan sendiri, perbaikan di satu sisi tidak
 * otomatis berlaku di sisi lain.
 *
 * Hasilnya wajib di-`useMemo` di pemanggil. `new Color()` di dalam callback
 * `useFrame` akan membuat lima objek baru per frame per scene, dan dua scene
 * yang dirender bersamaan di halaman yang sama melampaui batas garbage collector
 * dengan garbage sebesar itu.
 */
export function colorize(preset: LightingPreset): ColorizedPreset {
  return {
    background: new Color(preset.background),
    fog: new Color(preset.fog),
    keyColor: new Color(preset.keyColor),
    fillColor: new Color(preset.fillColor),
    hemiSky: new Color(preset.hemiSky),
    hemiGround: new Color(preset.hemiGround),
  };
}