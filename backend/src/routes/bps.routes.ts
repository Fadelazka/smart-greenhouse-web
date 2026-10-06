import { Router } from 'express';
import { bpsStatus, getBpsStats } from '../services/bps.service.js';

export const bpsRouter = Router();

/*
 * Router ini SENGAJA tidak memakai `requireAuth`, berbeda dari weather,
 * sensor, dan settings.
 *
 * Alasannya: section BPS ada di beranda, dan beranda bisa dibuka tamu yang
 * belum login. Kalau endpoint-nya butuh token, section itu akan selalu gagal
 * untuk pengunjung baru, padahal isinya justru data publik yang justru
 *	data publik yang justru menjadi pintu masuk produk.
 *
 * Yang dikembalikan juga bukan data greenhouse. Tidak ada sensor, actuator,
 * atau kredensial di payload ini, jadi tidak ada yang perlu disamarkan.
 *
 * Rate limit sengaja tidak dipasang di sini. Endpoint ini sudah di-cache
 * 1 jam di server, jadi satu request per jam per proses, bukan per pengguna.
 */

/**
 * Data pertanian Indonesia untuk beranda (Area 6).
 *
 * Tidak pernah mengembalikan error 5xx untuk kegagalan upstream: BPS yang
 * sedang down atau kunci yang salah dikembalikan sebagai payload dengan
 * penanda `stale`, supaya beranda tetap tampil dan badge "Cached" bisa
 * jujur menjelaskan kondisinya.
 */
bpsRouter.get('/', async (_req, res) => {
  res.json(await getBpsStats());
});

/** Status konfigurasi, dipakai health check. */
bpsRouter.get('/status', (_req, res) => {
  res.json(bpsStatus());
});
