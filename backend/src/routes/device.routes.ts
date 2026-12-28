import { Router } from 'express';
import { intervalUpdateSchema } from '../config/schemas.js';
import { validateBody } from '../middleware/validate.js';
import { db } from '../db/client.js';
import {
  isMqttConnected,
  publishCmdToDevice,
} from '../mqtt/handlers.js';
import { getDeviceStatus, setReportInterval } from '../services/deviceStatus.service.js';
import { createLogger } from '../utils/logger.js';

const log = createLogger('device');

/**
 * Endpoint status & perintah ringan perangkat.
 *
 * Sengaja tanpa gate `requireAuth` karena login aplikasi memang dinonaktifkan.
 * Password Wi-Fi TIDAK PERNAH diterima, disimpan, dicatat log, atau dikirim lewat
 * endpoint ini: provisioning Wi-Fi dilakukan langsung dari browser ke SoftAP ESP32.
 */
export const deviceRouter = Router();

function actorOf(req: { auth?: { user?: { email?: string } } }): string {
  return req.auth?.user?.email ?? 'web-ui';
}

function recordActivity(type: string, actor: string, message: string, meta: Record<string, unknown>): void {
  void db
    .insertActivity({ time: new Date(), type, actor, message, meta })
    .catch((err: unknown) => log.warn('gagal mencatat aktivitas perangkat', err instanceof Error ? err.message : err));
}

deviceRouter.get('/status', async (_req, res) => {
  const status = await getDeviceStatus();
  res.json({
    ok: true,
    ...status,
    mqttConnected: isMqttConnected(),
  });
});

deviceRouter.post('/interval', validateBody(intervalUpdateSchema), async (req, res) => {
  const { intervalSec } = req.body as { intervalSec: 3 | 5 | 10 };
  const actor = actorOf(req);

  const payload = {
    ts: new Date().toISOString(),
    intervalSec,
    reportIntervalSec: intervalSec,
    issuedBy: actor,
  };

  const published = publishCmdToDevice(payload);
  if (!published) {
    res.status(503).json({
      ok: false,
      error: 'Broker MQTT belum terhubung. Perintah interval belum dapat dikirim ke perangkat.',
    });
    return;
  }

  await setReportInterval(intervalSec);
  const message = `Perintah interval ${intervalSec} detik dikirim ke perangkat.`;

  recordActivity('mode_change', actor, `Interval laporan diubah ke ${intervalSec} detik`, {
    intervalSec,
    reportIntervalSec: intervalSec,
  });
  log.info(`${actor}: interval laporan diubah ke ${intervalSec} detik`);

  res.json({
    ok: true,
    published: true,
    intervalSec,
    reportIntervalSec: intervalSec,
    message,
  });
});

deviceRouter.post('/ota/check', async (req, res) => {
  const actor = actorOf(req);

  const payload = {
    ts: new Date().toISOString(),
    otaCheck: true,
    otaAction: 'check',
    issuedBy: actor,
  };

  const published = publishCmdToDevice(payload);
  if (!published) {
    res.status(503).json({
      ok: false,
      error: 'Broker MQTT belum terhubung. Perintah cek OTA belum dapat dikirim ke perangkat.',
    });
    return;
  }

  const message = 'Perintah cek update OTA dikirim ke perangkat. Perangkat akan memeriksa manifest Pull OTA.';

  recordActivity('ota', actor, 'Perintah cek update OTA (Pull OTA manifest) dikirim ke perangkat', {
    otaCheck: true,
  });
  log.info(`${actor}: perintah cek update OTA dikirim`);

  res.json({ ok: true, published: true, otaCheck: true, message });
});

deviceRouter.post('/wifi/setup-mode', async (req, res) => {
  const actor = actorOf(req);

  const payload = {
    ts: new Date().toISOString(),
    wifiSetup: true,
    setupMode: true,
    apSsid: 'Greenhouse-Setup',
    issuedBy: actor,
  };

  const published = publishCmdToDevice(payload);
  if (!published) {
    res.status(503).json({
      ok: false,
      error: 'Broker MQTT belum terhubung. Perintah mode setup Wi-Fi belum dapat dikirim ke perangkat.',
    });
    return;
  }

  const status = await getDeviceStatus();
  const message = status.online
    ? 'Perintah mode setup Wi-Fi dikirim. Sambungkan HP/laptop ke Wi-Fi "Greenhouse-Setup" lalu buka http://192.168.4.1.'
    : 'Perintah dikirim, tetapi perangkat sedang offline. Jika perangkat tidak merespons, tahan tombol BOOT selama 3 detik untuk membuka "Greenhouse-Setup".';

  recordActivity('wifi', actor, 'Perintah membuka portal SoftAP Wi-Fi (Greenhouse-Setup) dikirim ke perangkat', {
    apSsid: 'Greenhouse-Setup',
    deviceOnline: status.online,
  });
  log.info(`${actor}: perintah mode setup Wi-Fi dikirim (online=${status.online})`);

  res.json({
    ok: true,
    published: true,
    apSsid: 'Greenhouse-Setup',
    deviceOnline: status.online,
    message,
  });
});
