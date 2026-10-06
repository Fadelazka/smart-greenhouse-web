import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { requireAdmin } from '../middleware/requireAdmin.js';
import { sendTelegramTest, telegramStatus } from '../services/telegram.service.js';

export const notificationRouter = Router();

/**
 * Status dan uji coba notifikasi Telegram (F3.4).
 *
 * Hanya admin yang boleh mengirim pesan uji, karena setiap percobaan memakai
 * kuota pesan bot. Membaca status boleh semua user yang sudah login.
 *
 * `requireAuth` WAJIB dirangkai sebelum `requireAdmin` di route uji. Router ini
 * tidak memakai `requireAuth` di level router, jadi `req.auth` tidak pernah
 * terisi dan `requireAdmin` akan membalas 401 - termasuk untuk admin. Dua
 * pemeriksaan memang terpisah: yang satu memastikan token ada dan valid, yang
 * lain memastikan role-nya cukup.
 */
notificationRouter.get('/telegram', requireAuth, (_req, res) => {
  res.json(telegramStatus());
});

notificationRouter.post('/telegram/test', requireAuth, requireAdmin(), async (_req, res) => {
  // Selalu 200: ini hasil uji koneksi, bukan kegagalan request. "Belum
  // terkonfigurasi" adalah jawaban yang valid, dan memakainya sebagai kode
  // HTTP hanya menambah pekerjaan frontend tanpa informasi baru.
  res.json(await sendTelegramTest());
});
