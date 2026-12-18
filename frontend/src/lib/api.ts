import type {
  ActuatorName,
  ActuatorState,
  Calibration,
  ActivityRow,
  DeviceMode,
  HardwareComponentId,
  HardwareStatus,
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
const API_URL =
  (import.meta.env.VITE_API_URL as string | undefined) ??
  (import.meta.env.PROD ? `${window.location.origin}/api` : 'http://localhost:3001/api');
const TOKEN_KEY = 'auth-token';
/** Kunci lama sebelum penamaan diseragamkan. Masih dimigrasikan, tidak dibuang. */
const LEGACY_TOKEN_KEY = 'greenhouse.token';

/**
 * Satu kali pindah kunci token saat modul dimuat.
 *
 * Tanpa ini, token yang tersimpan dari build lama jadi yatim: `getToken()`
 * membaca kunci baru dan menemukan null, lalu user yang sebenarnya masih login
 * diarahkan ke /login tanpa tahu alasannya. Pemindahan dilakukan di sini,
 * bukan di `getToken()`, supaya fungsi baca tetap murni membaca.
 */
function migrateTokenKey(): void {
  try {
    const legacy = localStorage.getItem(LEGACY_TOKEN_KEY);
    if (legacy && !localStorage.getItem(TOKEN_KEY)) {
      localStorage.setItem(TOKEN_KEY, legacy);
    }
    localStorage.removeItem(LEGACY_TOKEN_KEY);
  } catch {
    /* storage tidak tersedia (mis. mode privat) - abaikan */
  }
}

migrateTokenKey();

export function getToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setToken(token: string | null): void {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    /* storage tidak tersedia (mis. mode privat) - abaikan */
  }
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

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = getToken();

  const response = await fetch(`${API_URL}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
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

  exportUrl: (range: HistoryRange) => `${API_URL}/sensors/export.csv?range=${range}`,

  /**
   * Unduh CSV dari route yang dilindungi autentikasi.
   *
   * `<a href>` biasa tidak bisa mengirim header `Authorization`, jadi unduhan
   * melalui fetch dengan token yang sama seperti request API lain. Error
   * dictionary dari backend dibaca supaya pesan aslinya tidak tertutup.
   */
  downloadCsv: async (range: HistoryRange): Promise<Blob> => {
    const token = getToken();
    const response = await fetch(`${API_URL}/sensors/export.csv?range=${range}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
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
};
