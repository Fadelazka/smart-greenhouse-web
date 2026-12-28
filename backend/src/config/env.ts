import 'dotenv/config';
import { z } from 'zod';

/**
 * Validasi env dengan Zod - fail fast di startup, bukan crash belakangan.
 * Kalau SUPABASE_DB_URL kosong, backend otomatis pakai fallback in-memory
 * supaya demo tetap bisa jalan tanpa akun Supabase.
 */

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().int().positive().default(3001),

  SUPABASE_URL: z.string().default(''),
  SUPABASE_ANON_KEY: z.string().default(''),
  SUPABASE_SERVICE_KEY: z.string().default(''),
  SUPABASE_DB_URL: z.string().default(''),

  /**
   * Origin frontend, dipakai untuk mencetak tautan reset password ke console.
   * Tidak pernah dipakai untuk redirect - reset password menjawab dengan JSON,
   * bukan 302, supaya tidak ada yang bisa dijadikan amplifier open redirect.
   */
  APP_URL: z.string().default('http://localhost:5173'),

  // Optional: login is disabled for direct dashboard access. Kept for backward compatibility with legacy tokens.
  JWT_SECRET: z.string().min(16, 'JWT_SECRET minimal 16 karakter').default('dev-only-secret-change-me-please'),

  /**
   * Masa berlaku token sesi. `7d` karena greenhouse dipakai sebagai dashboard
   * sepanjang hari: memaksa login ulang tiap 12 jam hanya menambah friksi,
   * dan token bisa dicabut dari sisi server kapan saja lewat daftar revoke.
   */
  JWT_EXPIRES_IN: z.string().default('7d'),

  MQTT_BROKER_ENABLED: z
    .string()
    .default('true')
    .transform((v) => v !== 'false'),
  /** Host broker yang dipakai koneksi MQTT backend. Default lokal untuk dev. */
  MQTT_HOST: z.string().default('localhost'),
  MQTT_PORT: z.coerce.number().int().positive().default(1883),
  MQTT_WS_PORT: z.coerce.number().int().positive().default(9001),
  MQTT_USERNAME: z.string().default(''),
  MQTT_PASSWORD: z.string().default(''),

  CORS_ORIGIN: z.string().default('http://localhost:5173'),

  /**
   * URL manifest firmware untuk fitur opsional "Cek Update Firmware".
   * Kosong = perangkat/backend tidak mengklaim dukungan OTA.
   */
  MANIFEST_URL: z.string().default(''),

  ALERT_COOLDOWN_SEC: z.coerce.number().int().min(0).default(300),

  /**
   * Fitur opsional. Semua default kosong / nonaktif supaya backend tetap bisa
   * start tanpa kredensial tambahan, dan fiturnya sendiri melaporkan status
   * "belum dikonfigurasi" alih-alih diam-diam gagal.
   *
   * Kunci cuaca sengaja TIDAK memakai prefix VITE_ dan tidak pernah dikirim ke
   * browser: request cuaca diproxy backend supaya kuota API tidak bisa dipakai
   * siapa pun yang membuka DevTools.
   */
  OPENWEATHER_API_KEY: z.string().default(''),
  GREENHOUSE_LAT: z.string().default(''),
  GREENHOUSE_LON: z.string().default(''),
  GREENHOUSE_PLACE: z.string().default(''),

  /**
   * Kunci BPS WebAPI untuk data pertanian di beranda (Area 6).
   *
   * Sama seperti kunci cuaca: TIDAK memakai prefix `VITE_`, dan request-nya
   * diproxy backend. Kalau kuncinya masuk bundle frontend, siapa pun yang
   * membuka DevTools bisa mengambil dan menghabiskan kuota BPS.
   *
   * Kosongkan kalau tidak punya akun. Backend tetap jalan dan beranda memakai
   * angka acuan lokal yang ditandai jelas sebagai data cadangan.
   */
  BPS_API_KEY: z.string().default(''),

  TELEGRAM_BOT_TOKEN: z.string().default(''),
  TELEGRAM_CHAT_ID: z.string().default(''),
  TELEGRAM_ENABLED: z
    .string()
    .default('true')
    .transform((v) => v !== 'false'),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('Konfigurasi environment tidak valid:');
  for (const issue of parsed.error.issues) {
    console.error(`  - ${issue.path.join('.') || '(root)'}: ${issue.message}`);
  }
  console.error('\nSalin backend/.env.example ke backend/.env lalu isi nilainya.');
  process.exit(1);
}

const raw = parsed.data;

const isProduction = raw.NODE_ENV === 'production';

// JWT_SECRET is optional now (login disabled). Do not block production startup when unset/default.

const hasDatabase = raw.SUPABASE_DB_URL.length > 0;

/** Koordinat greenhouse yang dikonfigurasi, atau `null` kalau belum diisi. */
const configuredCoords = (() => {
  const lat = Number(raw.GREENHOUSE_LAT);
  const lon = Number(raw.GREENHOUSE_LON);
  const valid =
    raw.GREENHOUSE_LAT.trim().length > 0 &&
    raw.GREENHOUSE_LON.trim().length > 0 &&
    Number.isFinite(lat) &&
    Number.isFinite(lon) &&
    lat >= -90 &&
    lat <= 90 &&
    lon >= -180 &&
    lon <= 180;
  return valid ? { lat, lon } : null;
})();

export const env = {
  ...raw,
  isProduction,
  hasDatabase,
  hasWeatherKey: raw.OPENWEATHER_API_KEY.trim().length > 0,
  hasBpsKey: raw.BPS_API_KEY.trim().length > 0,
  hasTelegram: raw.TELEGRAM_BOT_TOKEN.trim().length > 0 && raw.TELEGRAM_CHAT_ID.trim().length > 0,
  configuredCoords,
  corsOrigins: raw.CORS_ORIGIN.split(',')
    .map((s) => s.trim())
    .filter(Boolean),
} as const;

export type Env = typeof env;