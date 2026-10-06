import { Router } from 'express';
import {
  changePasswordSchema,
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
} from '../config/schemas.js';
import { env } from '../config/env.js';
import { db } from '../db/client.js';
import { requireAuth, signToken } from '../middleware/auth.js';
import { rateLimitAuth } from '../middleware/rateLimit.js';
import { validateBody } from '../middleware/validate.js';
import {
  AuthError,
  authenticate,
  changePassword,
  createResetTicket,
  registerUser,
  resetPassword,
  toPublicUser,
} from '../services/auth.service.js';
import type { PublicUser } from '../types/mqtt.js';
import { createLogger } from '../utils/logger.js';

const log = createLogger('auth');

export const authRouter = Router();

/**
 * Pesan generik untuk register: apa pun yang terjadi setelah email diambil
 * dari body, respons tetap sama supaya email terdaftar tidak bisa dipakai
 * untuk memetakan akun yang ada.
 */
const REGISTER_DONE = 'Pendaftaran berhasil. Silakan login.';

/** Pesan tunggal untuk forgot-password, dipakai baik untuk email ada maupun tidak. */
const FORGOT_DONE =
  'Jika email terdaftar, link reset password sudah dibuat. Cek output backend untuk tautannya.';

authRouter.post('/login', validateBody(loginSchema), async (req, res) => {
  const { email, password } = req.body as { email: string; password: string };

  try {
    const user = await authenticate(email, password);

    await db.insertActivity({
      time: new Date(),
      type: 'login',
      actor: user.email,
      message: `${user.name} berhasil login`,
    });

    log.info(`login: ${user.email} (${user.role})`);
    res.json({ token: signToken(user), user });
  } catch (error) {
    if (!(error instanceof AuthError)) throw error;

    await db.insertActivity({
      time: new Date(),
      type: 'login',
      actor: email,
      message: 'Percobaan login gagal: email atau kata sandi salah',
    });

    res.status(error.status).json({ error: error.message });
  }
});

/**
 * Registrasi akun baru.
 *
 * Rate limited karena endpoint ini melakukan bcrypt hash per request - tanpa
 * batas, siapa pun bisa memaksa server melakukan hash terus-menerus. Role
 * selalu `operator`; lihat `registerUser` di service.
 */
authRouter.post(
  '/register',
  rateLimitAuth({ name: 'register' }),
  validateBody(registerSchema),
  async (req, res) => {
    const { name, email, password } = req.body as { name: string; email: string; password: string };

    try {
      const user = await registerUser({ name, email, password });

      await db.insertActivity({
        time: new Date(),
        type: 'register',
        actor: user.email,
        message: `${user.name} mendaftar akun baru`,
      });

      log.info(`register: ${user.email} (${user.role})`);

      // 201 + token: pendaftaran langsung masuk ke sesi, jadi user tidak perlu
      // mengetik password kedua kali.
      res.status(201).json({ token: signToken(user), user, message: REGISTER_DONE });
    } catch (error) {
      if (!(error instanceof AuthError)) throw error;

      if (error.status === 409) {
        await db.insertActivity({
          time: new Date(),
          type: 'register',
          actor: email,
          message: 'Pendaftaran ditolak: email sudah terdaftar',
        });
      }

      res.status(error.status).json({ error: error.message });
    }
  },
);

/**
 * Minta link reset password.
 *
 * Rate limited dengan alasan yang sama seperti register, ditambah untuk
 * melindungi endpoint ini dari dipakai memetakan email terdaftar.
 *
 * Token dicetak ke console backend, bukan dikirim lewat email: belum ada
 * konfigurasi SMTP di project ini. Nomor 6 (tombol reset di halaman Login)
 * akan mengambil tautan dari sini sampai integrasi email tersedia.
 */
authRouter.post(
  '/forgot-password',
  rateLimitAuth({ name: 'forgot-password' }),
  validateBody(forgotPasswordSchema),
  async (req, res) => {
    const { email } = req.body as { email: string };

    const ticket = await createResetTicket(email);

    if (ticket) {
      // Panjang token (64 karakter hex dari 32 byte) sengaja tidak ikut
      // dicetak; hanya hash-nya yang berguna untuk pencocokan.
      log.info('='.repeat(72));
      log.info('RESET PASSWORD (belum ada integrasi email - ambil tautan di bawah)');
      log.info(`  email : ${ticket.email}`);
      log.info(`  token : ${ticket.token}`);
      log.info(`  berlaku sampai: ${ticket.expiresAt.toISOString()}`);
      log.info(`  tautan: ${env.APP_URL}/reset-password?token=${ticket.token}`);
      log.info('='.repeat(72));
    } else {
      log.info(`reset password diminta untuk email tidak terdaftar: ${email}`);
    }

    // Respons sama persis dalam kedua kasus.
    res.json({ message: FORGOT_DONE });
  },
);

/**
 * Tukar token dengan password baru.
 *
 * Rate limited supaya token yang sudah bocor (mis. dari log) tidak bisa
 * dicoba berulang-ulang. Setelah berhasil, token langsung dihapus oleh
 * `resetPassword` sehingga hanya bisa dipakai sekali.
 */
authRouter.post(
  '/reset-password',
  rateLimitAuth({ name: 'reset-password' }),
  validateBody(resetPasswordSchema),
  async (req, res) => {
    const { token, password } = req.body as { token: string; password: string };

    try {
      const email = await resetPassword(token, password);

      await db.insertActivity({
        time: new Date(),
        type: 'password_reset',
        actor: email,
        message: `${email} mengganti password lewat reset link`,
      });

      log.info(`reset password berhasil: ${email}`);
      res.json({ message: 'Password berhasil diganti. Silakan login.' });
    } catch (error) {
      if (!(error instanceof AuthError)) throw error;
      res.status(error.status).json({ error: error.message });
    }
  },
);

/**
 * Ganti password sendiri.
 *
 * Berbeda dengan `/reset-password` yang berjalan lewat token email, endpoint
 * ini butuh sesi valid dan password lama. Dipakai halaman Pengaturan untuk
 * user biasa, yang aksesnya terbatas pada profil dan passwordnya sendiri.
 *
 * Tidak diberi rate limit terpisah: sudah terlindungi `requireAuth`, dan
 * percobaan butuh token valid plus password lama yang benar - membatasi
 * percobaan di sini justru memungkinkan penutupan sesi orang lain lewat
 * serangan rate limit kalau alamatnya diketahui.
 */
authRouter.post(
  '/change-password',
  requireAuth,
  validateBody(changePasswordSchema),
  async (req, res) => {
    const authUser = req.auth!.user;
    const { currentPassword, newPassword } = req.body as {
      currentPassword: string;
      newPassword: string;
    };

    try {
      await changePassword(authUser, currentPassword, newPassword);

      await db.insertActivity({
        time: new Date(),
        type: 'password_reset',
        actor: authUser.email,
        message: `${authUser.email} mengganti password dari halaman pengaturan`,
      });

      log.info(`change password: ${authUser.email}`);
      res.json({ message: 'Password berhasil diganti.' });
    } catch (error) {
      if (!(error instanceof AuthError)) throw error;
      res.status(error.status).json({ error: error.message });
    }
  },
);

/**
 * Profil user dari token yang sedang dipakai.
 *
 * Endpoint ini dipakai frontend untuk memulihkan sesi setelah reload: token
 * disimpan di localStorage, jadi begitu halaman dimuat ulang kita perlu tahu
 * apakah token itu masih valid, nama siapa yang dipakai, dan role-nya apa
 * (role menentukan kontrol mana yang tampil).
 *
 * Token diverifikasi sungguhan, bukan sekadar "ada header Bearer atau tidak" -
 * kalau tidak, token sampah seperti "Bearer ngawur" ikut dianggap sah.
 * Profil selalu disegarkan dari database supaya perubahan nama atau role
 * langsung tercermin tanpa perlu login ulang.
 */
authRouter.get('/me', requireAuth, async (req, res) => {
  const authUser = req.auth!.user;

  const dbUser = await db.findUserByEmail(authUser.email);
  if (!dbUser) {
    // Akun sudah dihapus sementara token-nya masih hidup. Menolak di sini
    // memaksa frontend logout, karena memang tidak ada lagi yang bisa diakses.
    res.status(401).json({ error: 'Akun tidak ditemukan. Silakan login kembali.' });
    return;
  }

  res.json({ user: toPublicUser(dbUser) satisfies PublicUser });
});