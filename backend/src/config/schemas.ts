import { z } from 'zod';
import { SENSOR_RANGE } from '../types/mqtt.js';

const numberInRange = (key: keyof typeof SENSOR_RANGE, label: string) =>
  z.coerce
    .number()
    .finite(`${label} harus berupa angka`)
    .min(SENSOR_RANGE[key].min, `${label} terlalu rendah`)
    .max(SENSOR_RANGE[key].max, `${label} terlalu tinggi`);

const thresholdSchema = z
  .object({
    min: z.coerce.number().finite(),
    max: z.coerce.number().finite(),
  })
  .refine((t) => t.min < t.max, { message: 'nilai min harus lebih kecil dari max' });

const calibrationSchema = z.object({
  suhu: z.coerce.number().finite().min(-10).max(10),
  humUdara: z.coerce.number().finite().min(-20).max(20),
  humTanah: z.coerce.number().finite().min(-20).max(20),
});

const nullableNumberInRange = (key: keyof typeof SENSOR_RANGE, label: string) =>
  z.union([numberInRange(key, label), z.null()]);

const otaStateSchema = z.enum([
  'VALID',
  'TRIAL',
  'TRIAL_BOOT',
  'ROLLBACK',
  'CHECKING',
  'DOWNLOADING',
  'UPDATING',
  'unknown',
]);

const boardSchema = z.enum(['esp32', 'esp8266']);

export const telemetrySchema = z.object({
  ts: z.string().min(1, 'ts wajib diisi'),
  deviceId: z.string().min(1).max(64),
  suhu: nullableNumberInRange('suhu', 'suhu'),
  humUdara: nullableNumberInRange('humUdara', 'humUdara'),
  humTanah: nullableNumberInRange('humTanah', 'humTanah'),
  rssi: numberInRange('rssi', 'rssi'),
  mode: z.enum(['auto', 'manual']).catch('auto'),
  uptimeSec: z.coerce.number().finite().min(0).optional(),
  freeHeap: z.coerce.number().finite().min(0).optional(),
  minFreeHeap: z.coerce.number().finite().min(0).optional(),
  bootCount: z.coerce.number().int().min(0).optional(),
  wifiReconnectCount: z.coerce.number().int().min(0).optional(),
  lastReconnectMs: z.coerce.number().finite().min(0).optional(),
  firmwareVersion: z.string().max(64).optional(),
  groupId: z.string().max(64).optional(),
  otaState: otaStateSchema.optional(),
  wifiSsid: z.string().max(64).nullable().optional(),
  ip: z.string().max(64).nullable().optional(),
  fwVersion: z.string().max(64).optional(),
  lastGoodVersion: z.string().max(64).nullable().optional(),
  reportIntervalSec: z.coerce.number().int().min(1).max(3600).optional(),
  board: boardSchema.optional(),
  trialBootCount: z.coerce.number().int().min(0).optional(),
  blacklistedVersion: z.string().max(64).nullable().optional(),
  healthCheckPass: z.boolean().nullable().optional(),
  healthCheckReason: z.string().max(200).nullable().optional(),
  safeStateActive: z.boolean().nullable().optional(),
  sensorError: z.object({
    suhu: z.boolean().optional(),
    humUdara: z.boolean().optional(),
    humTanah: z.boolean().optional(),
  }).nullable().optional(),
});

export const statusSchema = z.object({
  ts: z.string().min(1),
  status: z.enum(['online', 'offline']).catch('offline'),
  firmware: z.string().max(32).catch('0.0.0'),
  uptime: z.coerce.number().finite().min(0).catch(0),
  uptimeSec: z.coerce.number().finite().min(0).optional(),
  deviceId: z.string().max(64).optional(),
  groupId: z.string().max(64).optional(),
  firmwareVersion: z.string().max(64).optional(),
  fwVersion: z.string().max(64).optional(),
  otaState: otaStateSchema.optional(),
  wifiSsid: z.string().max(64).nullable().optional(),
  ip: z.string().max(64).nullable().optional(),
  rssi: z.coerce.number().finite().min(-120).max(0).nullable().optional(),
  lastGoodVersion: z.string().max(64).nullable().optional(),
  reportIntervalSec: z.coerce.number().int().min(1).max(3600).nullable().optional(),
  board: boardSchema.optional(),
  trialBootCount: z.coerce.number().int().min(0).optional(),
  blacklistedVersion: z.string().max(64).nullable().optional(),
  healthCheckPass: z.boolean().nullable().optional(),
  healthCheckReason: z.string().max(200).nullable().optional(),
  safeStateActive: z.boolean().nullable().optional(),
  freeHeap: z.coerce.number().finite().min(0).nullable().optional(),
  minFreeHeap: z.coerce.number().finite().min(0).nullable().optional(),
  bootCount: z.coerce.number().int().min(0).nullable().optional(),
  wifiReconnectCount: z.coerce.number().int().min(0).nullable().optional(),
  lastReconnectMs: z.coerce.number().finite().min(0).nullable().optional(),
});

export const cmdSchema = z.object({
  ts: z.string().min(1),
  pump: z.enum(['on', 'off', 'auto']).optional(),
  fan: z.enum(['on', 'off', 'auto']).optional(),
  light: z.enum(['on', 'off', 'auto']).optional(),
  mode: z.enum(['auto', 'manual']).optional(),
  overrideUntil: z.coerce.number().int().positive().nullable().optional(),
  restart: z.boolean().optional(),
  intervalSec: z.union([z.literal(3), z.literal(5), z.literal(10)]).optional(),
  reportIntervalSec: z.union([z.literal(3), z.literal(5), z.literal(10)]).optional(),
  otaCheck: z.boolean().optional(),
  otaAction: z.literal('check').optional(),
  wifiSetup: z.boolean().optional(),
  setupMode: z.boolean().optional(),
  apSsid: z.string().max(64).optional(),
  issuedBy: z.string().max(64).optional(),
});

/**
 * Body `POST /api/device/interval`. Menerima `intervalSec` (utama) maupun alias
 * `reportIntervalSec` / `interval`, lalu membatasi hasilnya tepat ke 3, 5, atau 10.
 * Field lain (mis. password) otomatis dibuang oleh Zod dan tidak pernah diteruskan.
 */
export const intervalUpdateSchema = z.preprocess(
  (raw) => {
    if (raw && typeof raw === 'object') {
      const obj = raw as Record<string, unknown>;
      return { intervalSec: obj.intervalSec ?? obj.reportIntervalSec ?? obj.interval };
    }
    return { intervalSec: undefined };
  },
  z.object({
    intervalSec: z.coerce
      .number()
      .refine((v) => v === 3 || v === 5 || v === 10, {
        message: 'intervalSec harus salah satu dari 3, 5, atau 10 detik',
      })
      .transform((v) => v as 3 | 5 | 10),
  }),
);

export const configSchema = z.object({
  thresholds: z.object({
    suhu: thresholdSchema,
    humUdara: thresholdSchema,
    humTanah: thresholdSchema,
  }),
  calibration: calibrationSchema,
});

export const loginSchema = z.object({
  email: z.string().email('format email tidak valid'),
  password: z.string().min(1, 'password wajib diisi').max(128),
});

/**
 * Aturan password untuk akun baru.
 *
 * Hanya panjang minimum 8 karakter, tanpa aturan komposisi. Ini keputusan yang
 * disengaja: satu-satunya akun yang dijamin ada di sistem adalah admin hasil
 * seed, dan password-nya (`admin123`) tidak punya huruf besar. Kalau register
 * mewajibkan huruf besar, admin bootstrap akan melanggar aturan yang dibuatnya
 * sendiri - dan sistem tidak akan pernah bisa start.
 *
 * Aturan panjang saja juga memang satu-satunya anjuran NIST: komposisi karakter
 * (huruf besar + angka + simbol) terbukti lebih mudah ditebak daripada menambah
 * panjang, karena pengguna cenderung memakai pola yang sama. Yang paling
 * membantu dalam praktik adalah panjang yang cukup, plus rate limit yang sudah
 * dipasang di endpoint register.
 *
 * Aturan ini berlaku sama untuk register dan reset password, jadi admin dan
 * user biasa tunduk pada syarat yang sama.
 */
const PASSWORD_MIN = 8;

const passwordField = () =>
  z.string().min(PASSWORD_MIN, `password minimal ${PASSWORD_MIN} karakter`).max(128);

export const registerSchema = z.object({
  name: z.string().trim().min(2, 'nama minimal 2 karakter').max(80, 'nama maksimal 80 karakter'),
  email: z.string().trim().email('format email tidak valid'),
  password: passwordField(),
});

export const forgotPasswordSchema = z.object({
  email: z.string().trim().email('format email tidak valid'),
});

/**
 * Ganti password sendiri dari halaman Pengaturan.
 *
 * Terpisah dari `resetPasswordSchema` karena membutuhkan password lama dan
 * tidak butuh token: pemakainya sudah punya sesi valid, jadi bukti kepemilikan
 * sudah ada di token-nya - asal password lamanya ikut dikirim supaya sesi yang
 * dicuri tidak bisa menimpa password sendirian.
 */
export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'kata sandi lama wajib diisi').max(128),
  newPassword: passwordField(),
});

export const resetPasswordSchema = z.object({
  token: z.string().min(1, 'token wajib diisi'),
  password: passwordField(),
});

/**
 * Konfirmasi password untuk form reset.
 *
 * `confirmPassword` hanya dipakai di sisi form, jadi schema ini terpisah dari
 * `resetPasswordSchema`: kalau ikut di schema utama, service akan menerima
 * field yang tidak pernah dibutuhkannya.
 */
export const resetPasswordConfirmSchema = z
  .object({
    token: z.string().min(1, 'token wajib diisi'),
    password: passwordField(),
    confirmPassword: z.string().min(1, 'konfirmasi password wajib diisi'),
  })
  .refine((v) => v.password === v.confirmPassword, {
    message: 'konfirmasi password tidak sama',
    path: ['confirmPassword'],
  });

export const historyQuerySchema = z.object({
  range: z.enum(['1h', '6h', '24h', '7d']).default('24h'),
  bucket: z.coerce.number().int().min(1).max(1000).default(60),
  /**
   * Geser jendela waktu ke belakang sebanyak N kali panjang range.
   *
   * `offset=0` (default) berarti "sekarang sampai batas range lalu". `offset=1`
   * berarti "satu range sebelumnya", jadi dua rentang dengan panjang sama bisa
   * dibandingkan tanpa query kedua. Dibatasi 30 supaya tidak bisa meminta
   * jendela yang secara efektif tidak ada datanya.
   */
  offset: z.coerce.number().int().min(0).max(30).default(0),
});

export const actuatorControlSchema = z.object({
  actuator: z.enum(['pump', 'fan', 'light']),
  state: z.enum(['on', 'off', 'auto']),
  overrideSeconds: z.coerce.number().int().min(5).max(3600).default(60),
});

export const modeSchema = z.object({
  mode: z.enum(['auto', 'manual']),
});

export const calibrationUpdateSchema = z.object({
  calibration: calibrationSchema,
});

export const thresholdsUpdateSchema = z.object({
  thresholds: configSchema.shape.thresholds,
});

/**
 * Status kesehatan satu komponen hardware pada scene Visualisasi 3D.
 *
 * `normal` tidak berkedip, `warning` kuning dengan pulse lambat, `error`
 * merah dengan pulse cepat. Nama nilainya sengaja memakai bahasa Inggris
 * supaya sama dengan nilai yang dikirim ke backend, bukan label UI.
 */
const hardwareStatusSchema = z.enum(['normal', 'warning', 'error']);

/**
 * Perubahan status komponen hardware, dikirim dari halaman Visualisasi.
 *
 * `component` dibatasi ke 5 id yang benar-benar ada di scene. Kalau nanti ada
 * komponen baru, daftar ini yang harus ditambah - bukan diperlonggar jadi
 * string bebas, supaya activity log tidak bisa dipakai untuk spam.
 */
export const hardwareStatusChangeSchema = z.object({
  component: z.enum(['esp32', 'dht22', 'potentiometer', 'relay', 'lcd']),
  from: hardwareStatusSchema,
  to: hardwareStatusSchema,
  reason: z.string().min(1, 'reason wajib diisi').max(200),
});

export type TelemetryInput = z.infer<typeof telemetrySchema>;
export type CmdInput = z.infer<typeof cmdSchema>;
export type ConfigInput = z.infer<typeof configSchema>;
export type HistoryQuery = z.infer<typeof historyQuerySchema>;