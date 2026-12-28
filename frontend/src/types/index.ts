/**
 * Kontrak tipe frontend. Cerminan dari `backend/src/types/mqtt.ts` - kalau
 * bentuk payload berubah di backend, ubah di sini juga, jangan sampai
 * tidak menebak-nebak bentuk data.
 */

export type SensorName = 'suhu' | 'humUdara' | 'humTanah';

export type ActuatorName = 'pump' | 'fan' | 'light';

export type ActuatorState = 'auto' | 'on' | 'off';

export type DeviceMode = 'auto' | 'manual';

export type AlertSeverity = 'info' | 'warning' | 'critical';

export type ThresholdValue = { min: number; max: number };

export type Thresholds = Record<SensorName, ThresholdValue>;

export type Calibration = Record<SensorName, number>;

export type OtaState =
  | 'VALID'
  | 'TRIAL'
  | 'TRIAL_BOOT'
  | 'ROLLBACK'
  | 'CHECKING'
  | 'DOWNLOADING'
  | 'UPDATING'
  | 'unknown';

export type DeviceBoard = 'esp32' | 'esp8266';

export type UserRole = 'admin' | 'operator';

export type PublicUser = {
  id: string;
  name: string;
  email: string;
  role: UserRole;
};

/** Satu laporan sensor dari ESP32,_siarkan lewat Socket.io. */
export type Telemetry = {
  ts: string;
  deviceId: string;
  suhu: number | null;
  humUdara: number | null;
  humTanah: number | null;
  rssi: number;
  mode: DeviceMode;
  uptimeSec?: number;
  freeHeap?: number;
  minFreeHeap?: number;
  bootCount?: number;
  wifiReconnectCount?: number;
  lastReconnectMs?: number;
  firmwareVersion?: string;
  groupId?: string;
  otaState?: OtaState;
  wifiSsid?: string | null;
  ip?: string | null;
  fwVersion?: string;
  lastGoodVersion?: string | null;
  reportIntervalSec?: number;
  board?: DeviceBoard;
  trialBootCount?: number;
  blacklistedVersion?: string | null;
  healthCheckPass?: boolean | null;
  healthCheckReason?: string | null;
  safeStateActive?: boolean | null;
  sensorError?: { suhu?: boolean; humUdara?: boolean; humTanah?: boolean } | null;
};

/** Pesan status - retained, dikirim sekali saat perangkat boot. */
export type DeviceStatus = {
  ts: string;
  status: 'online' | 'offline';
  firmware: string;
  uptime: number;
  uptimeSec?: number;
  deviceId?: string;
  groupId?: string;
  firmwareVersion?: string;
  fwVersion?: string;
  otaState?: OtaState;
  wifiSsid?: string | null;
  ip?: string | null;
  rssi?: number | null;
  lastGoodVersion?: string | null;
  reportIntervalSec?: number | null;
  board?: DeviceBoard;
  trialBootCount?: number;
  blacklistedVersion?: string | null;
  healthCheckPass?: boolean | null;
  healthCheckReason?: string | null;
  safeStateActive?: boolean | null;
  freeHeap?: number | null;
  minFreeHeap?: number | null;
  bootCount?: number | null;
  wifiReconnectCount?: number | null;
  lastReconnectMs?: number | null;
};

/** Informasi diagnostik perangkat yang dikumpulkan dari status + telemetry. */
export type DeviceMeta = Omit<DeviceStatus, 'ts' | 'status' | 'firmware' | 'uptime'>;

/** Balasan `GET /api/device/status` dari backend. */
export type DeviceStatusInfo = {
  ok: boolean;
  online: boolean;
  status: 'online' | 'offline';
  deviceId?: string | null;
  board?: DeviceBoard | string | null;
  wifiSsid?: string | null;
  ip?: string | null;
  rssi?: number | null;
  fwVersion?: string | null;
  firmwareVersion?: string | null;
  firmware?: string;
  otaState?: string | null;
  lastGoodVersion?: string | null;
  blacklistedVersion?: string | null;
  reportIntervalSec?: number | null;
  intervalSec?: number;
  groupId?: string | null;
  lastSeen?: string | null;
  updatedAt?: string;
  mqttConnected?: boolean;
};

/** Balasan `GET /api/health`. */
export type HealthResponse = {
  status: string;
  uptime?: number;
  database?: string;
  readings?: number;
  mqtt?: { connected?: boolean };
  mqttConnected?: boolean;
  env?: string;
};

/** Jaringan Wi-Fi hasil pindai SoftAP ESP32. */
export type WifiNetwork = {
  ssid: string;
  rssi?: number;
  secure?: boolean;
};

export type Alert = {
  ts: string;
  sensor: SensorName;
  value: number;
  threshold: ThresholdValue;
  severity: AlertSeverity;
};

export type ActivityType =
  | 'actuator_on'
  | 'actuator_off'
  | 'mode_change'
  | 'threshold_change'
  | 'calibration_change'
  | 'restart'
  | 'alert'
  | 'sensor_error'
  | 'wifi'
  | 'ota'
  | 'login';

/** Entri activity log. `time` ISO string, bukan `Date`. */
export type ActivityRow = {
  id: string;
  time: string;
  type: ActivityType | string;
  actor: string;
  message: string;
};

/** Payload `activity:new`. Bentuknya sama dengan `ActivityRow`. */
export type ActivityEvent = ActivityRow;

// --- Hardware 3D (halaman Visualisasi) ---

/**
 * Id komponen hardware. Sama persis dengan nilai `component` di
 * `hardwareStatusChangeSchema` backend - kalau salah satu berubah, yang lain
 * harus ikut berubah supaya POST-nya ditolak diam-diam, bukan error 500.
 */
export type HardwareComponentId =
  | 'esp32'
  | 'dht22'
  | 'potentiometer'
  | 'relay'
  | 'lcd'
  | 'oled'
  | 'ldr'
  | 'ultrasonic'
  | 'fan'
  | 'pump'
  | 'growLight';

/**
 * Status kesehatan komponen. `normal` tidak berkedip, `warning` kuning dengan
 * pulse 2 detik, `error` merah dengan pulse 1 detik.
 */
export type HardwareStatus = 'normal' | 'warning' | 'error';

/** Satu entri log perubahan status, dipakai panel log di scene hardware. */
export type HardwareLogEntry = {
  id: string;
  /** Epoch ms, bukan string, supaya pengurutan tidak bergantung locale. */
  at: number;
  component: HardwareComponentId;
  from: HardwareStatus;
  to: HardwareStatus;
  reason: string;
  /**
   * Asal perubahan. `simulation` berarti status dipaksa dari DevSimulationPanel,
   * bukan hasil deteksi telemetry. Opsional supaya entri lama yang disimpan di
   * store tetap valid setelah penambahan field ini.
   */
  source?: 'auto' | 'simulation';
};

export type HistoryRange = '1h' | '6h' | '24h' | '7d';
/**
 * Satu bucket hasil agregasi. `samples` dipakai untuk tooltip "rata-rata N
 * sampel" supaya pengguna tahu seberapa banyak data yang diringkas.
 */
export type HistoryPoint = {
  time: string;
  suhu: number | null;
  humUdara: number | null;
  humTanah: number | null;
  samples: number;
};

export type HistoryResponse = {
  range: HistoryRange;
  /** Berapa kali panjang range jendela digeser ke belakang. 0 = periode terkini. */
  offset: number;
  bucketSeconds: number;
  from: string;
  to: string;
  thresholds: Thresholds;
  points: HistoryPoint[];
};

/**
 * Satu periode yang siap dibandingkan di halaman Riwayat.
 *
 * Compare menyelaraskan dua periode dengan panjang berbeda pada sumbu waktu
 * relatif, jadi setiap periode harus membawa jendela waktunya sendiri supaya
 * tooltip bisa menampilkan waktu absolut dari masing-masing sisi.
 */
export type HistoryPeriod = {
  range: HistoryRange;
  offset: number;
  bucketSeconds: number;
  from: string;
  to: string;
  points: HistoryPoint[];
};

export const SENSOR_META: Record<
  SensorName,
  { label: string; short: string; unit: string; accent: string; decimals: number }
> = {
  suhu: {
    label: 'Suhu udara',
    short: 'Suhu',
    unit: '°C',
    accent: 'var(--color-sun)',
    decimals: 1,
  },
  humUdara: {
    label: 'Kelembaban udara',
    short: 'Lembap udara',
    unit: '%',
    accent: 'var(--color-water)',
    decimals: 1,
  },
  humTanah: {
    label: 'Kelembaban tanah',
    short: 'Lembap tanah',
    unit: '%',
    accent: 'var(--color-bloom)',
    decimals: 1,
  },
};

export const ACTUATOR_META: Record<
  ActuatorName,
  { label: string; description: string; accent: string; icon: string }
> = {
  pump: {
    label: 'Pompa air',
    description: 'Menyiram saat tanah kering',
    accent: 'var(--color-water)',
    icon: 'droplet',
  },
  fan: {
    label: 'Kipas',
    description: 'Mendinginkan saat suhu naik',
    accent: 'var(--color-fg-muted)',
    icon: 'fan',
  },
  light: {
    label: 'Lampu grow',
    description: 'Menyala saat cahaya kurang',
    accent: 'var(--color-sun)',
    icon: 'lightbulb',
  },
};

export const ACTIVITY_META: Record<ActivityType, { label: string; color: string }> = {
  actuator_on: { label: 'Aktiator dinyalakan', color: 'var(--color-canopy)' },
  actuator_off: { label: 'Aktiator dimatikan', color: 'var(--color-fg-muted)' },
  mode_change: { label: 'Mode diubah', color: 'var(--color-water)' },
  threshold_change: { label: 'Threshold diubah', color: 'var(--color-sun)' },
  calibration_change: { label: 'Kalibrasi diubah', color: 'var(--color-bloom)' },
  restart: { label: 'Perangkat direstart', color: 'var(--color-destructive)' },
  alert: { label: 'Alert', color: 'var(--color-destructive)' },
  sensor_error: { label: 'Error sensor', color: 'var(--color-warning)' },
  wifi: { label: 'Wi-Fi', color: 'var(--color-water)' },
  ota: { label: 'Sistem & OTA', color: 'var(--color-bloom)' },
  login: { label: 'Login', color: 'var(--color-fg-subtle)' },
};

// ===== Cuaca real-time (F3.2) =====

export type WeatherSnapshot = {
  temp: number;
  feelsLike: number;
  humidity: number;
  description: string;
  icon: string;
  windSpeed: number;
  clouds: number;
  observedAt: string;
  place: string;
};

/**
 * Balasan endpoint cuaca.
 *
 * `enabled: false` selalu disertai `hint` yang bisa langsung ditampilkan ke
 * pengguna, jadi frontend tidak perlu membuat tebakan sendiri tentang penyebab
 * kegagalan. `stale` berarti data dipakai dari cache karena OpenWeatherMap tidak
 * bisa dihubungi.
 */
export type WeatherResult =
  | { enabled: true; stale: boolean; data: WeatherSnapshot }
  | {
      enabled: false;
      reason: 'no-key' | 'no-coords' | 'bad-key' | 'upstream-error';
      hint: string;
    };

export type WeatherConfigStatus = {
  enabled: boolean;
  configuredLocation: { lat: number; lon: number; place: string } | null;
};

// ===== Data BPS di beranda (Area 6) =====

/**
 * Id metrik. Dipakai sebagai kunci pemetaan ikon dan warna, jadi nilainya
 * tidak boleh diubah tanpa menyesuaikan komponennya.
 */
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
  /** Angka utama, sudah dibulatkan oleh backend. */
  value: number;
  /** Satuan yang tampil di bawah angka, terpisah supaya formatnya seragam. */
  unit: string;
  /** Persentase perubahan terhadap periode sebelumnya. */
  trend: number;
  /** Catatan singkat sumber angka ini. */
  note: string;
};

export type BpsPayload = {
  /** `live` = dari BPS, `fallback` = angka acuan lokal. */
  source: 'live' | 'fallback';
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

// ===== Notifikasi Telegram (F3.4) =====

export type TelegramStatus = {
  enabled: boolean;
  reason: 'no-token' | 'no-chat-id' | 'disabled' | null;
  maskedChatId: string | null;
  cooldowns: Array<{ kind: string; remainingSec: number }>;
};
