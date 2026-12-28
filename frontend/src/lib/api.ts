import type {
  ActuatorName,
  ActuatorState,
  Calibration,
  ActivityRow,
  DeviceMode,
  DeviceStatusInfo,
  HardwareComponentId,
  HardwareStatus,
  HealthResponse,
  HistoryRange,
  HistoryResponse,
  PublicUser,
  TelegramStatus,
  Thresholds,
  WeatherConfigStatus,
  WeatherResult,
} from '@/types';

/**
 * Alamat API. Saat di-build untuk produksi dan VITE_API_URL tidak diisi,
 * frontend memakai origin yang sama dengan halaman (reverse proxy). Fallback
 * localhost hanya dipakai saat development supaya `npm run dev` tetap jalan.
 */
export const API_BASE_URL_STORAGE_KEY = 'greenhouse.apiBaseUrl';

/** URL default dari env VITE_API_URL, same-origin (produksi), atau localhost dev. */
export function getDefaultApiBaseUrl(): string {
  const configured = (import.meta.env.VITE_API_URL as string | undefined)?.trim();
  return normalizeApiBaseUrl(
    configured || (import.meta.env.PROD ? `${window.location.origin}/api` : 'http://localhost:3001/api'),
  );
}

/**
 * Normalisasi input pengguna: tambahkan http:// bila belum ada skema, hapus slash
 * di akhir, dan tambahkan `/api` bila yang diisi baru origin tanpa path.
 */
export function normalizeApiBaseUrl(raw: string): string {
  let value = raw.trim();
  if (!value) return value;
  if (!/^https?:\/\//i.test(value)) value = `http://${value}`;
  value = value.replace(/\/+$/, '');
  try {
    const parsed = new URL(value);
    if (!parsed.pathname || parsed.pathname === '/') return `${value}/api`;
    return value;
  } catch {
    return `${value}/api`;
  }
}

/** Override URL dari localStorage (string kosong / tidak tersedia -> null). */
export function getApiBaseUrlOverride(): string | null {
  try {
    const stored = localStorage.getItem(API_BASE_URL_STORAGE_KEY);
    return stored && stored.trim() ? stored : null;
  } catch {
    return null;
  }
}

export function getApiBaseUrl(): string {
  const override = getApiBaseUrlOverride();
  return override ? normalizeApiBaseUrl(override) : getDefaultApiBaseUrl();
}

export function setApiBaseUrlOverride(url: string | null): string {
  try {
    if (url && url.trim()) localStorage.setItem(API_BASE_URL_STORAGE_KEY, url.trim());
    else localStorage.removeItem(API_BASE_URL_STORAGE_KEY);
  } catch {
    // localStorage bisa saja diblokir browser; override tetap berlaku selama sesi tidak tersedia.
  }
  return getApiBaseUrl();
}

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

async function request<T>(
  path: string,
  init: RequestInit = {},
  options?: { baseUrl?: string },
): Promise<T> {
  const base = (options?.baseUrl ? normalizeApiBaseUrl(options.baseUrl) : getApiBaseUrl()).replace(/\/+$/, '');
  const hasBody = init.body !== undefined && init.body !== null;
  const response = await fetch(`${base}${path}`, {
    ...init,
    headers: {
      ...(hasBody ? { 'Content-Type': 'application/json' } : {}),
      ...init.headers,
    },
  });

  const isJson = response.headers.get('content-type')?.includes('application/json');
  const payload = isJson ? await response.json().catch(() => null) : await response.text();

  if (!response.ok) {
    const message =
      (isJson && payload && typeof payload === 'object' && 'error' in payload
        ? String((payload as { error: unknown }).error)
        : null) ?? `Permintaan gagal (${response.status})`;
    throw new ApiError(message, response.status);
  }

  return payload as T;
}

export const api = {
  login: (email: string, password: string) =>
    request<{ token: string; user: PublicUser }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),

  /** Validasi token yang tersimpan dan ambil profil terbaru dari server. */
  me: () => request<{ user: PublicUser }>('/auth/me'),

  /**
   * Pendaftaran selalu memberi `operator` - role tidak pernah dikirim dari
   * client supaya tidak ada jalur yang bisa meminta `admin` lewat request
   * biasa. Balasannya sudah berisi token, jadi caller cukup memakainya untuk
   * langsung masuk sesi.
   */
  register: (data: { name: string; email: string; password: string }) =>
    request<{ token: string; user: PublicUser; message: string }>('/auth/register', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  /**
   * Respons identik untuk email yang terdaftar dan yang tidak - pesan sukses
   * palsu untuk email asing adalah fitur, bukan bug: tanpanya endpoint ini
   * jadi pemeriksa apakah sebuah alamat punya akun.
   */
  forgotPassword: (email: string) =>
    request<{ message: string }>('/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email }),
    }),

  resetPassword: (token: string, password: string) =>
    request<{ message: string }>('/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify({ token, password }),
    }),

  /** Ganti password sendiri; butuh password lama, jadi token reset tidak diperlukan. */
  changePassword: (currentPassword: string, newPassword: string) =>
    request<{ message: string }>('/auth/change-password', {
      method: 'POST',
      body: JSON.stringify({ currentPassword, newPassword }),
    }),

  /**
   * `offset` menggeser jendela ke belakang sebanyak N kali panjang range, jadi
   * `history('24h', 1)` mengambil 24 jam sebelum 24 jam terakhir. Dipakai fitur
   * compare untuk periodicalkan dua rentang dengan panjang sama.
   */
  history: (range: HistoryRange, offset = 0) =>
    request<HistoryResponse>(`/sensors/history?range=${range}&offset=${offset}`),

  latest: () => request<Record<string, number | string>>('/sensors/latest'),

  activity: (limit = 100, offset = 0, types?: string[]) => {
    const params = new URLSearchParams({ limit: String(limit), offset: String(offset) });
    if (types?.length) params.set('types', types.join(','));
    return request<{ entries: ActivityRow[] }>(`/logs/activity?${params.toString()}`);
  },

  /**
   * Catat perubahan status komponen hardware ke activity log yang sama dengan
   * halaman Log Aktivitas, memakai tipe `sensor_error` yang sudah ada.
   *
   * Sengaja tidak `await` di call site: log hardware adalah pelengkap, bukan
   * jalur kritis. Kegagalan POST tidak boleh menggagalkan pergantian status di
   * scene, jadi promise-nya dibiarkan tanpa catch dan log lokal tetap jadi
   * sumber tampilan di panel Hardware.
   */
  logHardwareChange: (change: {
    component: HardwareComponentId;
    from: HardwareStatus;
    to: HardwareStatus;
    reason: string;
  }) =>
    request<{ ok: boolean; message: string }>('/logs/activity', {
      method: 'POST',
      body: JSON.stringify(change),
    }),

  alerts: (limit = 50) => request<{ alerts: Array<Record<string, string>> }>(`/logs/alerts?limit=${limit}`),

  setActuator: (actuator: ActuatorName, state: ActuatorState, overrideSeconds = 60) =>
    request<{ ok: boolean; message: string }>('/control/actuator', {
      method: 'POST',
      body: JSON.stringify({ actuator, state, overrideSeconds }),
    }),

  setMode: (mode: DeviceMode) =>
    request<{ ok: boolean; message: string }>('/control/mode', {
      method: 'POST',
      body: JSON.stringify({ mode }),
    }),

  restart: () => request<{ ok: boolean; message: string }>('/control/restart', { method: 'POST' }),

  settings: () => request<{ thresholds: Thresholds; calibration: Calibration }>('/settings'),

  saveThresholds: (thresholds: Thresholds) =>
    request<{ ok: boolean; message: string }>('/settings/thresholds', {
      method: 'PUT',
      body: JSON.stringify({ thresholds }),
    }),

  saveCalibration: (calibration: Calibration) =>
    request<{ ok: boolean; message: string }>('/settings/calibration', {
      method: 'PUT',
      body: JSON.stringify({ calibration }),
    }),

  exportUrl: (range: HistoryRange) => `${getApiBaseUrl()}/sensors/export.csv?range=${range}`,

  /**
   * Unduh CSV. Login dinonaktifkan, jadi unduhan langsung tanpa token.
   */
  downloadCsv: async (range: HistoryRange): Promise<Blob> => {
    const response = await fetch(`${getApiBaseUrl()}/sensors/export.csv?range=${range}`);
    if (!response.ok) {
      const body = (await response.json().catch(() => null)) as { error?: string } | null;
      throw new ApiError(body?.error ?? `Gagal mengunduh CSV (${response.status})`, response.status);
    }
    return response.blob();
  },

  /**
   * Cuaca di-proxy backend, bukan dipanggil langsung ke OpenWeatherMap.
   *
   * Karena itu tidak ada API key di frontend sama sekali. `lat`/`lon`
   * opsional: kalau tidak dikirim, backend memakai GREENHOUSE_LAT/LON.
   */
  weather: (coords?: { lat: number; lon: number }) => {
    const query =
      coords && Number.isFinite(coords.lat) && Number.isFinite(coords.lon)
        ? `?lat=${coords.lat.toFixed(4)}&lon=${coords.lon.toFixed(4)}`
        : '';
    return request<WeatherResult>(`/weather${query}`);
  },

  weatherStatus: () => request<WeatherConfigStatus>('/weather/status'),

  telegramStatus: () => request<TelegramStatus>('/notifications/telegram'),

  /**
   * Pesan uji Telegram.
   *
   * Endpoint selalu membalas 200 dengan `{ ok, message }`, jadi `ok: false`
   * berarti konfigurasi belum siap atau Telegram menolak, bukan request yang
   * gagal. Pesan dari server ditampilkan apa adanya.
   */
  sendTelegramTest: () =>
    request<{ ok: boolean; message: string }>('/notifications/telegram/test', {
      method: 'POST',
    }),

  /** Cek kesehatan server + database + MQTT. Opsional memakai baseUrl kandidat sebelum disimpan. */
  health: (baseUrl?: string) =>
    request<HealthResponse>('/health', { method: 'GET' }, baseUrl ? { baseUrl } : undefined),

  deviceStatus: () => request<DeviceStatusInfo>('/device/status'),

  setDeviceInterval: (intervalSec: 3 | 5 | 10) =>
    request<{ ok: boolean; message: string; intervalSec: number }>('/device/interval', {
      method: 'POST',
      body: JSON.stringify({ intervalSec }),
    }),

  checkDeviceOta: () =>
    request<{ ok: boolean; message: string }>('/device/ota/check', {
      method: 'POST',
      body: JSON.stringify({}),
    }),

  enableWifiSetupMode: () =>
    request<{ ok: boolean; message: string; apSsid?: string; deviceOnline?: boolean }>(
      '/device/wifi/setup-mode',
      {
        method: 'POST',
        body: JSON.stringify({}),
      },
    ),
};
