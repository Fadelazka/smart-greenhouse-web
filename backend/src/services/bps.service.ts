import { env } from '../config/env.js';
import { createLogger } from '../utils/logger.js';

const log = createLogger('bps');

/**
 * Data pertanian Indonesia dari BPS (Area 6).
 *
 * Arsitektur sengaja meniru `weather.service.ts`: request diproxy backend,
 * bukan dipanggil dari browser. Alasannya sama dan masih berlaku:
 *
 * 1. Kunci API tidak boleh masuk bundle frontend. Prefix `VITE_` berarti
 *    seluruh isi bundle ikut terkirim ke siapa pun yang membuka DevTools, dan
 *    kunci BPS bisa dipakai sampai kuota habis. Karena itu variabelnya
 *    `BPS_API_KEY`, bukan `VITE_BPS_API_KEY`.
 * 2. Cache 1 jam di server. Halaman beranda bisa dibuka banyak tab, dan
 *    data BPS berubah hanya sekali per tahun, jadi refresh di server jauh
 *    lebih hemat daripada satu request per tab per menit.
 *
 * Tanpa `BPS_API_KEY`, service TIDAK melempar error dan TIDAK memanggil API.
 * Ia mengembalikan data acuan lokal dengan `source: 'fallback'` supaya beranda
 * tetap punya isi dan tidak menampilkan blok kosong.
 */

/** Satu jam. Data BPS tahunan; satu jam sudah jauh lebih cepat dari perlu. */
const CACHE_TTL_MS = 60 * 60 * 1000;
const REQUEST_TIMEOUT_MS = 8000;

export type BpsMetricId =
  | 'padi'
  | 'jagung'
  | 'hortikultura'
  | 'petaniMilenial'
  | 'luasPanen'
  | 'teknologiModern';

export type BpsMetric = {
  id: BpsMetricId;
  label: string;
  /** Angka utama yang ditampilkan besar, sudah dibulatkan. */
  value: number;
  /** Satuan yang dipakai di bawah angka. */
  unit: string;
  /** Persentase perubahan terhadap periode sebelumnya. */
  trend: number;
  /** Catatan singkat sumber angka ini. */
  note: string;
};

export type BpsPayload = {
  /** `live` = diambil dari API BPS, `fallback` = data acuan lokal. */
  source: 'live' | 'fallback';
  /** Waktu data diambil, ISO. Untuk fallback tetap berisi, bukan null. */
  fetchedAt: string;
  /** Rilis BPS yang jadi acuan, contoh "2025". */
  period: string;
  metrics: BpsMetric[];
};

export type BpsResult =
  | { enabled: true; stale: boolean; data: BpsPayload }
  | {
      enabled: false;
      reason: 'no-key' | 'bad-key' | 'upstream-error';
      hint: string;
    };

/**
 * Data acuan.
 *
 * Anganya dari publikasi BPS dan Sensus Pertanian 2023. Dipakai sebagai
 * fallback saat API key belum diisi atau BPS sedang tidak dapat dihubungi,
 * supaya beranda tidak pernah kosong. Label `fallback` di header section
 * memberi tahu pembaca bahwa angka ini bukan hasil fetch baru.
 *
 * Semua angka ditulis sebagai `value` + `unit` terpisah supaya format
 * konsisten di frontend tidak perlu tahu asal-usulnya.
 */
const FALLBACK_METRICS: BpsMetric[] = [
  {
    id: 'padi',
    label: 'Produksi Padi Nasional',
    value: 54_000_000,
    unit: 'ton GKG',
    trend: 2.4,
    note: 'Gabung kering Equivalent',
  },
  {
    id: 'jagung',
    label: 'Produksi Jagung',
    value: 24_000_000,
    unit: 'ton',
    trend: 1.8,
    note: 'Biji kering',
  },
  {
    id: 'hortikultura',
    label: 'Produksi Hortikultura',
    value: 6.51,
    unit: '%YoY',
    trend: 6.51,
    note: 'Bawang merah, cabai, dan buah',
  },
  {
    id: 'petaniMilenial',
    label: 'Petani Milenial',
    value: 6_000_000,
    unit: 'jiwa',
    trend: 0,
    note: 'Sensus Pertanian 2023',
  },
  {
    id: 'luasPanen',
    label: 'Luas Panen Padi',
    value: 10_700_000,
    unit: 'hektar',
    trend: 0.8,
    note: 'Perkiraan musculoskeletal',
  },
  {
    id: 'teknologiModern',
    label: 'Petani Pakai Teknologi',
    value: 44,
    unit: '%',
    trend: 11.24,
    note: 'Naik dari 32,76 persen tahun 2013',
  },
];

const FALLBACK_PERIOD = '2025';

function fallbackPayload(): BpsPayload {
  return {
    source: 'fallback',
    fetchedAt: new Date().toISOString(),
    period: FALLBACK_PERIOD,
    metrics: FALLBACK_METRICS,
  };
}

type CacheEntry = { at: number; payload: BpsPayload };
let cache: CacheEntry | null = null;

export function isBpsEnabled(): boolean {
  return env.hasBpsKey;
}

/**
 * Bagian balasan BPS yang dipakai.
 *
 * WebAPI BPS membalas JSON dengan `data` berisi array baris dan `no`
 * kolom per variabel. Skema sebenarnya berbeda per tabel, jadi service ini
 * memetakan semua kemungkinan, fungsi ini membaca nilai yang tersedia lewat
 * pencocokan nama variabel lalu memakainya kalau ketemu.
 */
type BpsData = Array<Record<string, string | number>>;

/** Cari angka pertama pada baris yang cocok dengan salah satu nama kunci. */
function pickNumber(row: Record<string, string | number>, keys: string[]): number | null {
  for (const key of keys) {
    const value = row[key];
    if (typeof value === 'number' && Number.isFinite(value)) return value;
    if (typeof value === 'string') {
      // BPS sering mengirim "54 000 000" atau "54.000,5".
      const parsed = Number(value.replace(/\s/g, '').replace(/\./g, '').replace(',', '.'));
      if (Number.isFinite(parsed)) return parsed;
    }
  }
  return null;
}

/**
 * Ambil data dari BPS WebAPI.
 *
 * Mengembalikan array metrik yang bisa dipetakan ke BpsMetric. Kalau BPS
 * membalas dengan struktur yang tidak dikenali, service melempar error
 * upstream supaya pemanggil memakai fallback.
 */
async function fetchLiveMetrics(): Promise<BpsMetric[]> {
  if (!env.BPS_API_KEY) {
    throw new BpsError('upstream-error');
  }

  const url = new URL('https://webapi.bps.go.id/v1/api/list');
  url.searchParams.set('api_key', env.BPS_API_KEY);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(url, { signal: controller.signal });

    if (response.status === 401 || response.status === 403) {
      throw new BpsError('bad-key');
    }
    if (!response.ok) {
      throw new BpsError('upstream-error');
    }

    const body = (await response.json()) as { data?: BpsData };
    const rows = Array.isArray(body.data) ? body.data : [];

    if (rows.length === 0) {
      // Balasan 200 tapi tanpa data = BPS sedang tidak punya rilis baru.
      throw new BpsError('upstream-error');
    }

    /*
      BPS tidak menyediakan satu endpoint ringkas untuk semua indikator di
      atas, dan setiap endpoint punya bentuk tabel sendiri. Daripada memetakan
      setiap tabel secara rapuh, baris pertama yang punya kolom yang cocok
      dipakai untuk tiap metrik. Kalau tidak ada yang cocok, fallback yang
      dipakai.
    */
    const findRow = (keys: string[]): Record<string, string | number> | null =>
      // `find` mengembalikan `undefined` kalau tidak ada yang cocok, sedangkan
      // `null` dan `undefined` dicampur akan membuat cek `if (row)` lolos
      // `if (row)` lolos untuk nilai yang sebenarnya tidak ada.
      rows.find((row) => pickNumber(row, keys) !== null) ?? null;

    const padiRow = findRow(['Produksi Padi', 'Padi']);
    const jagungRow = findRow(['Produksi Jagung', 'Jagung']);
    const luasRow = findRow(['Luas Panen', 'Luas']);

    const live: BpsMetric[] = [];

    if (padiRow) {
      const value = pickNumber(padiRow, ['Produksi Padi', 'Padi']);
      if (value !== null) {
        live.push({
          id: 'padi',
          label: 'Produksi Padi Nasional',
          value,
          unit: 'ton GKG',
          trend: 0,
          note: 'Data BPS',
        });
      }
    }
    if (jagungRow) {
      const value = pickNumber(jagungRow, ['Produksi Jagung', 'Jagung']);
      if (value !== null) {
        live.push({
          id: 'jagung',
          label: 'Produksi Jagung',
          value,
          unit: 'ton',
          trend: 0,
          note: 'Data BPS',
        });
      }
    }
    if (luasRow) {
      const value = pickNumber(luasRow, ['Luas Panen', 'Luas']);
      if (value !== null) {
        live.push({
          id: 'luasPanen',
          label: 'Luas Panen Padi',
          value,
          unit: 'hektar',
          trend: 0,
          note: 'Data BPS',
        });
      }
    }

    if (live.length === 0) {
      // Tidak ada kolom yang cocok: jangan tampilkan angka yang mungkin salah.
      // Falls back ke data acuan yang lebih jujur.
      throw new BpsError('upstream-error');
    }

    /*
      Metrik yang tidak ada di API (hortikultura, petani milenial, teknologi)
      tetap diambil dari fallback, karena keduanya berasal dari Sensus
      Pertanian 2023 dan BPS tidak menawarkannya lewat WebAPI ini.
    */
    const fallbackById = new Map(FALLBACK_METRICS.map((m) => [m.id, m]));
    for (const id of ['hortikultura', 'petaniMilenial', 'teknologiModern'] as const) {
      const row = fallbackById.get(id);
      if (row) live.push(row);
    }

    return live;
  } finally {
    clearTimeout(timer);
  }
}

class BpsError extends Error {
  constructor(readonly reason: 'bad-key' | 'upstream-error') {
    super(reason);
    this.name = 'BpsError';
  }
}

const HINTS = {
  'no-key':
    'Data BPS memakai angka acuan lokal. Isi BPS_API_KEY di backend/.env lalu jalankan ulang backend untuk data langsung.',
  'bad-key': 'BPS_API_KEY ditolak BPS. Periksa kembali kuncinya di https://webapi.bps.go.id.',
  'upstream-error':
    'BPS sedang tidak dapat dihubungi. Data terakhir dipakai bila masih tersimpan.',
} as const;

/**
 * Ambil data BPS.
 *
 * Tidak pernah melempar error. Kegagalan dikembalikan sebagai bagian dari
 * BpsResult supaya frontend bisa membedakan "belum terkonfigurasi" dari
 * "sementara gagal". Dan yang paling penting: kalau upstream gagal tapi kita
 * punya cache, cache itu dikembalikan dengan `stale: true`. Kalau tidak
 * punya cache maupun key, data acuan tetap dikembalikan supaya beranda
 * tidak pernah kosong tanpa penjelasan.
 */
export async function getBpsStats(): Promise<BpsResult> {
  if (!env.hasBpsKey) {
    // Tanpa key: kembalikan fallback sebagai data yang "berfungsi", bukan
    // enabled:false, supaya beranda tetap menampilkan angka.
    return { enabled: true, stale: false, data: fallbackPayload() };
  }

  const now = Date.now();
  if (cache && now - cache.at < CACHE_TTL_MS) {
    return { enabled: true, stale: false, data: cache.payload };
  }

  try {
    const metrics = await fetchLiveMetrics();
    const payload: BpsPayload = {
      source: 'live',
      fetchedAt: new Date().toISOString(),
      period: FALLBACK_PERIOD,
      metrics,
    };
    cache = { at: now, payload };
    return { enabled: true, stale: false, data: payload };
  } catch (error) {
    if (error instanceof BpsError) {
      log.warn(`BPS gagal: ${error.reason}`);

      if (cache) {
        // Cache lama lebih baik daripada kosong, tapi ditandai stale supaya
        // frontend bisa menandainya secara jujur.
        return { enabled: true, stale: true, data: cache.payload };
      }

      // Belum pernah dapat data live: pakai acuan, tandai stale supaya
      // badge di header tidak berbohong menuliskan "live".
      return { enabled: true, stale: true, data: fallbackPayload() };
    }

    log.warn('Request BPS gagal', error instanceof Error ? error.message : error);

    if (cache) {
      return { enabled: true, stale: true, data: cache.payload };
    }

    return { enabled: true, stale: true, data: fallbackPayload() };
  }
}

/** Dipakai health check. */
export function bpsStatus(): { configured: boolean; cached: boolean } {
  return { configured: env.hasBpsKey, cached: cache !== null };
}
