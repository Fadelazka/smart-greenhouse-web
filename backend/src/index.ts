import http from 'node:http';
import cors from 'cors';
import express, { type NextFunction, type Request, type Response } from 'express';
import { env } from './config/env.js';
import { db } from './db/client.js';
import { seedAdminUser } from './db/seed.js';
import { startMqttBroker, stopMqttBroker } from './mqtt/broker.js';
import { connectMqttClient, disconnectMqttClient, isMqttConnected } from './mqtt/handlers.js';
import { closeSocket, setupSocket } from './realtime/socket.js';
import { authRouter } from './routes/auth.routes.js';
import { controlRouter } from './routes/control.routes.js';
import { logsRouter } from './routes/logs.routes.js';
import { sensorRouter } from './routes/sensor.routes.js';
import { settingsRouter } from './routes/settings.routes.js';
import { deviceRouter } from './routes/device.routes.js';
import { weatherRouter } from './routes/weather.routes.js';
import { bpsRouter } from './routes/bps.routes.js';
import { bpsStatus } from './services/bps.service.js';
import { notificationRouter } from './routes/notification.routes.js';
import { getThresholds } from './services/alert.service.js';
import { weatherStatus } from './services/weather.service.js';
import { telegramStatus } from './services/telegram.service.js';
import { createLogger } from './utils/logger.js';

const log = createLogger('server');

const app = express();

app.use(
  cors({
    origin(origin, callback) {
      // Permitir request tanpa Origin (curl, Postman, health check).
      if (!origin) return callback(null, true);

      // Production memakai CORS_ORIGIN dari environment (bisa comma-separated).
      // Development sudah mendapat default localhost dari env.ts, jadi tidak
      // perlu daftar hardcode yang ikut terbawa ke server online.
      if (env.corsOrigins.includes(origin)) return callback(null, true);

      log.warn(`CORS ditolak untuk origin: ${origin} | allowed: ${env.corsOrigins.join(', ')}`);
      return callback(new Error('Origin tidak diizinkan oleh CORS'));
    },
    credentials: true,
  }),
);

app.use(express.json({ limit: '256kb' }));

app.get('/api/health', async (_req, res) => {
  let readings = 0;
  try {
    readings = await db.countReadings();
  } catch (error) {
    log.error('health check gagal', error);
  }

  res.json({
    status: 'ok',
    uptime: Math.floor(process.uptime()),
    database: db.usingFallback ? 'in-memory' : 'postgresql',
    mqtt: { connected: isMqttConnected() },
    mqttConnected: isMqttConnected(),
    readings,
    thresholds: await getThresholds().catch(() => null),
    // Status fitur opsional ikut dilaporkan agar dashboard bisa menunjukkan apa
    // yang aktif tanpa perlu menebak dari UI yang tidak muncul.
    features: { weather: weatherStatus(), telegram: telegramStatus(), bps: bpsStatus() },
    env: env.NODE_ENV,
  });
});

app.use('/api/auth', authRouter);
app.use('/api/sensors', sensorRouter);
app.use('/api/control', controlRouter);
app.use('/api/logs', logsRouter);
app.use('/api/settings', settingsRouter);
app.use('/api/device', deviceRouter);
app.use('/api/weather', weatherRouter);
app.use('/api/notifications', notificationRouter);
// Beranda bersifat publik, jadi router BPS tidak memakai requireAuth.
app.use('/api/bps', bpsRouter);

app.use((req: Request, res: Response) => {
  res.status(404).json({ error: `Endpoint ${req.method} ${req.path} tidak ditemukan.` });
});

// eslint-disable-next-line @typescript-eslint/no-unused-vars
app.use((error: Error, _req: Request, res: Response, _next: NextFunction) => {
  // JSON rusak adalah kesalahan client, bukan kegagalan server. Tanpa cabang
  // ini, `express.json()` melempar SyntaxError yang berakhir sebagai 500 dan
  // menyamar seperti bug backend.
  if (error instanceof SyntaxError && 'body' in error) {
    log.warn('body JSON tidak valid');
    res.status(400).json({ error: 'Format JSON tidak valid.' });
    return;
  }

  log.error('unhandled error', error.message);
  res.status(500).json({ error: 'Terjadi kesalahan di server.' });
});

const httpServer = http.createServer(app);

setupSocket(httpServer);
void startMqttBroker(httpServer);

httpServer.listen(env.PORT, () => {
  log.info(`HTTP + Socket.io siap di port ${env.PORT}`);
  connectMqttClient();
});

/**
 * Pastikan admin default ada sebelum request pertama dilayani.
 *
 * Alasannya: `SUPABASE_DB_URL` sengaja boleh kosong (mode in-memory), dan
 * sebelumnya login hanya bisa lewat daftar user hardcoded di route. Setelah
 * daftar itu dihapus, mode in-memory butuh akun yang benar-benar tersimpan -
 * dan `npm run db:seed` tidak selalu dijalankan developer sebelum `dev`.
 *
 * Idempoten, jadi aman dipanggil di start berikutnya. Kegagalan tidak
 * mematikan server: tanpa database pun login user yang sudah ada tetap jalan,
 * hanya akun default yang belum dibuat.
 */
void seedAdminUser()
  .then(() => log.info('bootstrap admin default selesai'))
  .catch((error: unknown) => {
    const message = error instanceof Error ? error.message : String(error);
    log.warn(`bootstrap admin default gagal: ${message}. Jalankan npm run db:seed secara manual.`);
  });

async function shutdown(signal: string): Promise<void> {
  log.info(`${signal} diterima, menutup dengan rapi...`);
  await closeSocket();
  disconnectMqttClient();
  await stopMqttBroker();
  await db.close();
  httpServer.close(() => process.exit(0));
  setTimeout(() => process.exit(1), 5000).unref();
}

process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));