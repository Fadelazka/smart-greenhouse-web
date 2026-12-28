import mqtt, { type MqttClient } from 'mqtt';
import { env } from '../config/env.js';
import { telemetrySchema, statusSchema } from '../config/schemas.js';
import { db } from '../db/client.js';
import { broadcast } from '../realtime/socket.js';
import { SOCKET_EVENTS, TOPICS, type TelemetryPayload } from '../types/mqtt.js';
import { createLogger } from '../utils/logger.js';
import { checkThresholds } from '../services/alert.service.js';
import { recordStatusMeta, recordTelemetryMeta } from '../services/deviceStatus.service.js';
import { DEVICE_ID } from '../types/mqtt.js';

const log = createLogger('mqtt:handlers');

/** Buffer insert ke DB supaya tidak satu query per pesan MQTT. */
const WRITE_BUFFER: Array<TelemetryPayload> = [];
const FLUSH_INTERVAL_MS = 5000;
const FLUSH_MAX_SIZE = 10;

let flushTimer: NodeJS.Timeout | null = null;

/** Anti-spam alert per sensor. */
const lastAlertAt = new Map<string, number>();

let client: MqttClient | null = null;

export function getMqttClient(): MqttClient | null {
  return client;
}

export function isMqttConnected(): boolean {
  return Boolean(client?.connected);
}

export function publishCmd(topic: string, payload: unknown): boolean {
  if (!client) {
    log.warn('client MQTT belum siap, payload tidak terkirim');
    return false;
  }
  client.publish(topic, JSON.stringify(payload), { qos: 1 });
  return true;
}

export function publishCmdToDevice(payload: Record<string, unknown>): boolean {
  return publishCmd(TOPICS.CMD, payload);
}

export function publishConfigToDevice(thresholds: unknown, calibration: unknown): void {
  publishCmd(TOPICS.CONFIG, { ts: new Date().toISOString(), thresholds, calibration });
}

function scheduleFlush(): void {
  if (flushTimer) return;
  flushTimer = setTimeout(() => {
    flushTimer = null;
    void flushBuffer();
  }, FLUSH_INTERVAL_MS);
  flushTimer.unref?.();
}

export async function flushBuffer(): Promise<void> {
  if (WRITE_BUFFER.length === 0) return;

  const batch = WRITE_BUFFER.splice(0, WRITE_BUFFER.length);

  await Promise.allSettled(
    batch.map((reading) =>
      db.insertReading({
        deviceId: reading.deviceId,
        time: new Date(reading.ts),
        suhu: reading.suhu,
        humUdara: reading.humUdara,
        humTanah: reading.humTanah,
        rssi: reading.rssi,
        mode: reading.mode,
      }),
    ),
  );
}

const lastSensorErrorAt = new Map<string, number>();
const SENSOR_ERROR_COOLDOWN_MS = 60_000;

function handleTelemetry(raw: Buffer): void {
  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(raw.toString('utf8'));
  } catch {
    log.warn('payload telemetry bukan JSON valid');
    return;
  }

  const result = telemetrySchema.safeParse(parsedJson);
  if (!result.success) {
    log.warn('payload telemetry tidak valid', result.error.issues[0]?.message);
    void db.insertActivity({
      time: new Date(),
      type: 'sensor_error',
      actor: 'device',
      message: `Payload telemetry ditolak: ${result.error.issues[0]?.message ?? 'tidak valid'}`,
      meta: { issues: result.error.issues, category: 'sensor' },
    });
    return;
  }

  const payload = result.data;

  if (payload.rssi !== undefined) latestDeviceMeta.rssi = payload.rssi;
  if (payload.freeHeap !== undefined) latestDeviceMeta.freeHeap = payload.freeHeap;
  if (payload.uptimeSec !== undefined) latestDeviceMeta.uptimeSec = payload.uptimeSec;
  if (payload.firmwareVersion !== undefined) latestDeviceMeta.firmwareVersion = payload.firmwareVersion;
  if (payload.otaState !== undefined) latestDeviceMeta.otaState = payload.otaState;
  if (payload.healthCheckPass !== undefined) latestDeviceMeta.healthCheckPass = payload.healthCheckPass;
  if (payload.safeStateActive !== undefined) latestDeviceMeta.safeStateActive = payload.safeStateActive;
  if (payload.sensorError !== undefined) latestDeviceMeta.sensorError = payload.sensorError;
  if (payload.blacklistedVersion !== undefined) latestDeviceMeta.blacklistedVersion = payload.blacklistedVersion;

  recordTelemetryMeta(payload);

  // Simpan hanya nilai valid; nilai null tetap diteruskan ke frontend sebagai error sensor.
  const invalid: string[] = [];
  for (const k of ['suhu','humUdara','humTanah'] as const) {
    const v = payload[k];
    if (v === null || !Number.isFinite(v)) invalid.push(k);
  }
  if (invalid.length > 0) {
    const now = Date.now();
    const key = `${payload.deviceId}:${invalid.sort().join(',')}`;
    const last = lastSensorErrorAt.get(key) ?? 0;
    if (now - last >= SENSOR_ERROR_COOLDOWN_MS) {
      lastSensorErrorAt.set(key, now);
      void db.insertActivity({
        time: new Date(),
        type: 'sensor_error',
        actor: 'device',
        message: `Error sensor: pembacaan tidak valid (${invalid.join(', ')})`,
        meta: { deviceId: payload.deviceId, invalid, category: 'sensor' },
      });
    }
  } else {
    // reset dedupe ketika semua sensor kembali normal
    for (const k of [...lastSensorErrorAt.keys()]) if (k.startsWith(payload.deviceId + ':')) lastSensorErrorAt.delete(k);
  }

  WRITE_BUFFER.push(payload);
  scheduleFlush();

  broadcast(SOCKET_EVENTS.TELEMETRY, payload);

  void checkThresholds(payload, lastAlertAt);
}

/** Status terakhir untuk dedupe transisi online/offline dan durasinya. */
let lastKnownStatus: 'online' | 'offline' | null = null;
let lastStatusChangeAt = Date.now();

/** Metadata perangkat terakhir (telemetry/status), dipakai laporan CSV. */
export type DeviceMeta = {
  rssi?: number;
  freeHeap?: number;
  uptimeSec?: number;
  firmwareVersion?: string;
  otaState?: string;
  healthCheckPass?: boolean | null;
  safeStateActive?: boolean | null;
  blacklistedVersion?: string | null;
  sensorError?: unknown;
};
export const latestDeviceMeta: DeviceMeta = {};

function handleStatus(raw: Buffer): void {
  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(raw.toString('utf8'));
  } catch {
    log.warn('payload status bukan JSON valid');
    return;
  }

  const result = statusSchema.safeParse(parsedJson);
  if (!result.success) return;

  const status = result.data;

  if (status.firmwareVersion !== undefined) latestDeviceMeta.firmwareVersion = status.firmwareVersion;
  else if (status.firmware) latestDeviceMeta.firmwareVersion = status.firmware;
  if (status.freeHeap !== undefined && status.freeHeap !== null) latestDeviceMeta.freeHeap = status.freeHeap;
  if (status.otaState !== undefined) latestDeviceMeta.otaState = status.otaState;
  if (status.healthCheckPass !== undefined) latestDeviceMeta.healthCheckPass = status.healthCheckPass;
  if (status.safeStateActive !== undefined) latestDeviceMeta.safeStateActive = status.safeStateActive;
  if (status.uptime !== undefined) latestDeviceMeta.uptimeSec = status.uptime;
  if (status.rssi !== undefined && status.rssi !== null) latestDeviceMeta.rssi = status.rssi;
  if (status.blacklistedVersion !== undefined) latestDeviceMeta.blacklistedVersion = status.blacklistedVersion;

  recordStatusMeta(status);

  // Catat transisi konektivitas sekali saja. Durasi memakai lastReconnectMs
  // dari perangkat bila dikirim, jika tidak pakai selisih waktu server.
  const now = Date.now();
  if (lastKnownStatus !== status.status) {
    if (lastKnownStatus !== null) {
      const deviceDuration = status.lastReconnectMs;
      const durationMs = status.status === 'online' && typeof deviceDuration === 'number'
        ? deviceDuration
        : now - lastStatusChangeAt;
      const durationSec = Math.max(0, Math.round(durationMs / 1000));
      const message = status.status === 'online'
        ? `ESP32 terhubung kembali ke Wi-Fi setelah ${durationSec} detik`
        : `ESP32 terputus dari Wi-Fi (terakhir terhubung ${durationSec} detik)`;
      void db.insertActivity({
        time: new Date(),
        type: 'wifi',
        actor: 'device',
        message,
        meta: {
          status: status.status,
          durationSec,
          source: status.status === 'online' && typeof deviceDuration === 'number' ? 'device' : 'server',
          wifiReconnectCount: status.wifiReconnectCount ?? null,
        },
      });
      log.info(message);
    }
    lastKnownStatus = status.status;
    lastStatusChangeAt = now;
  }

  broadcast(SOCKET_EVENTS.STATUS, status);

  log.info(`device ${status.status} (firmware ${status.firmware})`);
}

export function connectMqttClient(): void {
  const url = `mqtt://${env.MQTT_HOST}:${env.MQTT_PORT}`;

  const options: mqtt.IClientOptions = {
    clientId: `greenhouse-backend-${Math.random().toString(16).slice(2, 8)}`,
    reconnectPeriod: 2000,
    clean: true,
  };
  if (env.MQTT_USERNAME) options.username = env.MQTT_USERNAME;
  if (env.MQTT_PASSWORD) options.password = env.MQTT_PASSWORD;

  const instance = mqtt.connect(url, options);

  client = instance;

  instance.on('connect', () => {
    log.info(`terhubung ke broker di ${url}`);
    instance.subscribe([TOPICS.TELEMETRY, TOPICS.STATUS], { qos: 1 });
  });

  instance.on('message', (topic, payload) => {
    if (topic === TOPICS.TELEMETRY) handleTelemetry(payload);
    else if (topic === TOPICS.STATUS) handleStatus(payload);
  });

  instance.on('error', (error) => log.error('mqtt client error', error.message));

  instance.on('reconnect', () => log.debug('mqtt reconnecting...'));
}

export function disconnectMqttClient(): void {
  void flushBuffer();
  client?.end(true);
}

export { DEVICE_ID };