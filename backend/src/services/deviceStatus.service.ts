import { db } from '../db/client.js';
import { broadcast } from '../realtime/socket.js';
import {
  DEVICE_ID,
  SOCKET_EVENTS,
  type DeviceBoard,
  type StatusPayload,
  type TelemetryPayload,
} from '../types/mqtt.js';
import { createLogger } from '../utils/logger.js';

const log = createLogger('device:status');

/** Disimpan di tabel `settings` (JSONB) sehingga tidak butuh migrasi skema sama sekali. */
const STATUS_SETTING_KEY = 'device.statusMeta';
const INTERVAL_SETTING_KEY = 'device.reportIntervalSec';

const PERSIST_THROTTLE_MS = 30_000;

export type DeviceStatusState = {
  online: boolean;
  status: 'online' | 'offline';
  deviceId?: string | null;
  board?: DeviceBoard | null;
  wifiSsid?: string | null;
  ip?: string | null;
  rssi?: number | null;
  fwVersion?: string | null;
  firmwareVersion?: string | null;
  firmware?: string;
  uptime?: number;
  otaState?: string | null;
  lastGoodVersion?: string | null;
  blacklistedVersion?: string | null;
  reportIntervalSec?: number | null;
  groupId?: string | null;
  lastSeen: string | null;
  updatedAt: string;
};

const state: DeviceStatusState = {
  online: false,
  status: 'offline',
  lastSeen: null,
  updatedAt: new Date().toISOString(),
};

let liveDataReceived = false;
let lastPersistAt = 0;
let persistTimer: NodeJS.Timeout | null = null;
let hydratePromise: Promise<void> | null = null;

function assignIfString(current: string | null | undefined, next: string | null | undefined): string | null | undefined {
  // Null / string kosong (mis. Wi-Fi sedang terputus) tidak menghapus SSID/IP terakhir
  // yang valid; field opsional tetap tampil sebagai informasi terakhir yang diketahui.
  if (typeof next === 'string' && next.trim().length > 0) return next;
  return current;
}

function applyCommonMeta(source: {
  wifiSsid?: string | null;
  ip?: string | null;
  rssi?: number | null;
  fwVersion?: string;
  firmwareVersion?: string;
  otaState?: string;
  lastGoodVersion?: string | null;
  blacklistedVersion?: string | null;
  reportIntervalSec?: number | null;
  board?: DeviceBoard;
  groupId?: string | null;
  deviceId?: string;
}): void {
  state.wifiSsid = assignIfString(state.wifiSsid, source.wifiSsid);
  state.ip = assignIfString(state.ip, source.ip);
  if (typeof source.rssi === 'number' && Number.isFinite(source.rssi)) state.rssi = source.rssi;

  const fw = source.fwVersion ?? source.firmwareVersion;
  if (typeof fw === 'string' && fw.length > 0) state.fwVersion = fw;
  if (typeof source.firmwareVersion === 'string' && source.firmwareVersion.length > 0) {
    state.firmwareVersion = source.firmwareVersion;
  } else if (typeof fw === 'string' && fw.length > 0) {
    state.firmwareVersion = fw;
  }

  if (source.otaState !== undefined) state.otaState = source.otaState;
  if (typeof source.lastGoodVersion === 'string' && source.lastGoodVersion.length > 0) {
    state.lastGoodVersion = source.lastGoodVersion;
  }
  // Untuk blacklist, `null` eksplisit berarti blacklist dikosongkan perangkat.
  if (source.blacklistedVersion !== undefined) state.blacklistedVersion = source.blacklistedVersion;
  if (typeof source.reportIntervalSec === 'number' && Number.isFinite(source.reportIntervalSec)) {
    state.reportIntervalSec = source.reportIntervalSec;
  }
  if (source.board !== undefined) state.board = source.board;
  if (typeof source.groupId === 'string' && source.groupId.length > 0) state.groupId = source.groupId;
  if (typeof source.deviceId === 'string' && source.deviceId.length > 0) state.deviceId = source.deviceId;
}

function persistNow(): void {
  lastPersistAt = Date.now();
  const snapshot: DeviceStatusState = { ...state };
  void db.setSetting(STATUS_SETTING_KEY, snapshot).catch((err: unknown) => {
    log.warn('gagal menyimpan metadata perangkat ke DB', err instanceof Error ? err.message : err);
  });
}

function schedulePersist(): void {
  const elapsed = Date.now() - lastPersistAt;
  if (elapsed >= PERSIST_THROTTLE_MS) {
    persistNow();
    return;
  }
  if (persistTimer) return;
  persistTimer = setTimeout(() => {
    persistTimer = null;
    persistNow();
  }, PERSIST_THROTTLE_MS - elapsed);
  persistTimer.unref?.();
}

async function ensureHydrated(): Promise<void> {
  if (!hydratePromise) {
    hydratePromise = (async () => {
      try {
        const [saved, savedInterval] = await Promise.all([
          db.getSetting<DeviceStatusState | null>(STATUS_SETTING_KEY, null),
          db.getSetting<number | null>(INTERVAL_SETTING_KEY, null),
        ]);
        if (saved && typeof saved === 'object') {
          // Kalau telemetry/status live sudah masuk lebih dulu, jangan timpa nilai live.
          const target = state as unknown as Record<string, unknown>;
          for (const [key, value] of Object.entries(saved)) {
            if (key === 'online' || key === 'status' || key === 'updatedAt') continue;
            if (!liveDataReceived || target[key] === undefined || target[key] === null) {
              if (value !== undefined) target[key] = value;
            }
          }
          if (!liveDataReceived) {
            state.status = saved.status === 'online' ? 'online' : 'offline';
            state.online = false; // online dihitung ulang dari kesegaran lastSeen
          }
        }
        if (
          (state.reportIntervalSec === undefined || state.reportIntervalSec === null) &&
          typeof savedInterval === 'number' &&
          Number.isFinite(savedInterval) &&
          savedInterval > 0
        ) {
          state.reportIntervalSec = savedInterval;
        }
      } catch (err) {
        log.warn('gagal memuat metadata perangkat tersimpan', err instanceof Error ? err.message : err);
      }
    })();
  }
  return hydratePromise;
}

export function recordTelemetryMeta(payload: TelemetryPayload): void {
  liveDataReceived = true;
  state.status = 'online';
  state.online = true;
  if (typeof payload.uptimeSec === 'number') state.uptime = payload.uptimeSec;
  if (typeof payload.firmwareVersion === 'string') state.firmware = payload.firmwareVersion;
  applyCommonMeta(payload);
  state.lastSeen = new Date().toISOString();
  state.updatedAt = state.lastSeen;
  schedulePersist();
}

export function recordStatusMeta(payload: StatusPayload): void {
  liveDataReceived = true;
  state.status = payload.status;
  state.online = payload.status === 'online';
  if (typeof payload.uptime === 'number') state.uptime = payload.uptime;
  if (typeof payload.firmware === 'string' && payload.firmware.length > 0) {
    state.firmware = payload.firmware;
    if (!state.fwVersion) state.fwVersion = payload.firmware;
  }
  applyCommonMeta(payload);
  const now = new Date().toISOString();
  if (payload.status === 'online' || state.lastSeen === null) state.lastSeen = now;
  state.updatedAt = now;
  persistNow();
}

export async function setReportInterval(intervalSec: 3 | 5 | 10): Promise<DeviceStatusState> {
  await ensureHydrated();
  state.reportIntervalSec = intervalSec;
  state.updatedAt = new Date().toISOString();
  persistNow();
  void db.setSetting(INTERVAL_SETTING_KEY, intervalSec).catch((err: unknown) => {
    log.warn('gagal menyimpan interval perangkat', err instanceof Error ? err.message : err);
  });

  // Siarkan memakai event status yang sudah ada dengan field wajib lengkap supaya
  // seluruh client (termasuk dashboard utama) langsung tersinkron.
  broadcast(SOCKET_EVENTS.STATUS, {
    ts: state.updatedAt,
    status: state.status,
    firmware: state.fwVersion ?? state.firmware ?? '0.0.0',
    uptime: state.uptime ?? 0,
    reportIntervalSec: intervalSec,
    ...(state.board ? { board: state.board } : {}),
    ...(state.groupId ? { groupId: state.groupId } : {}),
    ...(state.deviceId ? { deviceId: state.deviceId } : {}),
  });

  return { ...state };
}

function isOnlineNow(): boolean {
  const windowMs = Math.max(15_000, (state.reportIntervalSec ?? 5) * 3_000);
  const lastSeenMs = state.lastSeen ? Date.parse(state.lastSeen) : NaN;
  const fresh = Number.isFinite(lastSeenMs) && Date.now() - lastSeenMs <= windowMs;
  return state.status !== 'offline' && state.online && fresh;
}

export async function getDeviceStatus(): Promise<{
  online: boolean;
  status: 'online' | 'offline';
  deviceId: string | null;
  board: DeviceBoard | null;
  wifiSsid: string | null;
  ip: string | null;
  rssi: number | null;
  fwVersion: string | null;
  firmwareVersion: string | null;
  firmware: string;
  otaState: string | null;
  lastGoodVersion: string | null;
  blacklistedVersion: string | null;
  reportIntervalSec: number | null;
  intervalSec: number;
  groupId: string | null;
  lastSeen: string | null;
  updatedAt: string;
}> {
  await ensureHydrated();
  const online = isOnlineNow();
  const fw = state.fwVersion ?? state.firmwareVersion ?? state.firmware ?? null;
  const interval = state.reportIntervalSec ?? null;

  return {
    online,
    status: online ? 'online' : 'offline',
    deviceId: state.deviceId ?? DEVICE_ID,
    board: state.board ?? null,
    wifiSsid: state.wifiSsid ?? null,
    ip: state.ip ?? null,
    rssi: state.rssi ?? null,
    fwVersion: fw,
    firmwareVersion: state.firmwareVersion ?? fw,
    firmware: state.firmware ?? fw ?? '0.0.0',
    otaState: state.otaState ?? null,
    lastGoodVersion: state.lastGoodVersion ?? null,
    blacklistedVersion: state.blacklistedVersion ?? null,
    reportIntervalSec: interval,
    intervalSec: interval ?? 5,
    groupId: state.groupId ?? null,
    lastSeen: state.lastSeen,
    updatedAt: state.updatedAt,
  };
}
