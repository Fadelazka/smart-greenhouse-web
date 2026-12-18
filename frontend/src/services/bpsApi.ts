import type { BpsMetricId, BpsPayload, BpsResult } from '@/types';

/**
 * Client data pertanian BPS untuk beranda (Area 6).
 *
 * Berbeda dari `lib/api.ts`, modul ini TIDAK memakai helper `request()` dan
 * TIDAK mengirim token. Alasannya dua:
 *
 * 1. Route `/api/bps` sengaja publik (tidak butuh login), jadi tidak ada
 *    kredensial yang perlu dikirim. Ngirim token ke endpoint publik tidak
 *    menambah keamanan, hanya menambah kebocoran.
 * 2. Modul ini punya cache lokal sendiri. Tujuannya: beranda tetap punya isi
 *    saat backend mati ataukuota internet terbatas, tanpa menunggu timeout.
 *
 * Alur cache:
 *
 *   1. Kalau ada cache yang masih muda (di bawah 1 jam), langsung dipakai.
 *      Tidak ada request jaringan sama sekali.
 *   2. Kalau cache sudah basi atau belum ada, coba fetch ke backend.
 *   3. Kalau fetch gagal, pakai cache basi yang ada.
 *   4. Kalau tidak ada cache sama sekali, kembalikan null dan biarkan
 *      komponen menampilkan fallback-nya sendiri. Ini satu-satunya jalan yang
 *      menghasilkan state kosong, dan itu pun hanya saat backend mati untuk
 *      kunjungan pertama.
 *
 * Cache memakai `localStorage`, bukan state React, supaya bertahan saat user
 * pindah halaman. Backend juga punya cache 1 jam sendiri, jadi refresh dari
 * browser tidak menyebabkan request ke BPS.
 */

const API_URL =
  (import.meta.env.VITE_API_URL as string | undefined) ??
  (import.meta.env.PROD ? `${window.location.origin}/api` : 'http://localhost:3001/api');
const CACHE_KEY = 'greenhouse.bps.v1';

/** Satu jam, sama dengan TTL cache di backend. */
const CACHE_TTL_MS = 60 * 60 * 1000;

type CacheShape = {
  savedAt: number;
  payload: BpsPayload;
};

/** Hitung ulang satu jam setelah cache terakhir disimpan. */
export const BPS_REFRESH_MS = CACHE_TTL_MS;

function readCache(): CacheShape | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return null;

    const parsed = JSON.parse(raw) as Partial<CacheShape>;
    if (
      typeof parsed.savedAt === 'number' &&
      Number.isFinite(parsed.savedAt) &&
      parsed.payload &&
      Array.isArray(parsed.payload.metrics)
    ) {
      return { savedAt: parsed.savedAt, payload: parsed.payload as BpsPayload };
    }
  } catch {
    // Cache rusak atau storage diblokir. Diasumsikan tidak ada cache.
  }
  return null;
}

function writeCache(payload: BpsPayload): void {
  try {
    const shape: CacheShape = { savedAt: Date.now(), payload };
    localStorage.setItem(CACHE_KEY, JSON.stringify(shape));
  } catch {
    // Kuota storage penuh atau mode privat. Data tetap tampil untuk sesi ini,
    // hanya tidak bertahan saat reload.
  }
}

function isFresh(entry: CacheShape): boolean {
  return Date.now() - entry.savedAt < CACHE_TTL_MS;
}

/**
 * Ambil data BPS.
 *
 * Tidak pernah melempar error. Kegagalan jaringan dikembalikan sebagai
 * `null` supaya pemanggil bisa memakai angkaAcuan sendiri tanpa try/catch.
 */
export async function fetchBpsStats(): Promise<BpsResult | null> {
  const cached = readCache();

  // Cache masih segar: pakai tanpa menyentuh jaringan.
  if (cached && isFresh(cached)) {
    return { enabled: true, stale: false, data: cached.payload };
  }

  try {
    const response = await fetch(`${API_URL}/bps`, {
      headers: { Accept: 'application/json' },
      // Timeout 8 detik, sama seperti batas service backend. Tanpa ini, satu
      // request yang menggantung bisa menahan skeleton selamanya.
      signal: AbortSignal.timeout(8000),
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    const result = (await response.json()) as BpsResult;

    if (result.enabled) {
      writeCache(result.data);
    }

    return result;
  } catch {
    // Cache basi masih jauh lebih baik daripada tidak menampilkan apa pun,
    // tapi tandai stale supaya badge di header jujur menyebut data lama.
    if (cached) {
      return { enabled: true, stale: true, data: cached.payload };
    }
    return null;
  }
}

/** Buang cache. Dipakai saat user menekan tombol muat ulang. */
export function clearBpsCache(): void {
  try {
    localStorage.removeItem(CACHE_KEY);
  } catch {
    // abaikan
  }
}

/** Daftar metrik yang punya ikon sendiri, dipakai komponen. */
export type { BpsMetricId, BpsPayload, BpsResult };