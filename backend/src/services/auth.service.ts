/**
 * Logika auth: registrasi, reset password, dan verifikasi kredensial.
 *
 * Dipisah dari `routes/auth.routes.ts` supaya aturan bisnisnya bisa diuji
 * tanpa lewat HTTP, dan supaya rate limit di route tidak ikut tercampur dengan
 * query database.
 */

import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import { db, type UserRow } from '../db/client.js';
import type { PublicUser, UserRole } from '../types/mqtt.js';

/** Cost bcrypt 10 = nilai default, cukup untuk proyek ini dan tetap <100ms. */
const BCRYPT_COST = 10;

/** Token reset berlaku 1 jam. Cukup untuk orang membuka email, tidak untuk dibiarkan berhari-hari. */
export const RESET_TOKEN_TTL_MS = 60 * 60 * 1000;

/**
 * Hash yang dipakai untuk login DAN register sengaja sama persis. Kalau
 * register pakai cost berbeda dari login, user yang registrasi pertama akan
 * butuh waktu verifikasi berbeda forever di setiap login berikutnya.
 */
export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, BCRYPT_COST);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

/**
 * Minimal password. Nilainya hanya perlu ada di dua tempat: `config/schemas.ts`
 * (untuk pesan error) dan dokumentasi di sini.
 *
 * 8 karakter, tanpa aturan komposisi. Alasannya sama seperti di schema: admin
 * hasil seed punya password `admin123` yang tidak punya huruf besar, jadi aturan
 * yang lebih ketat hanya akan membuat akun bootstrap melanggar aturannya sendiri.
 */
export const MIN_PASSWORD_LENGTH = 8;

export class AuthError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = 'AuthError';
  }
}

/**
 * Kolom `role` di database bertipe text, jadi nilainya tidak dijamin oleh
 * tipe. Fungsi ini memaksa nilai yang tidak dikenal menjadi `operator`:
 * gagal keras akan mengembalikan 500 dan membuat user tidak bisa masuk sama
 * sekali, sementara default operator hanya membatasi hak aksesnya.
 */
export function toUserRole(value: string): UserRole {
  return value === 'admin' ? 'admin' : 'operator';
}

export function toPublicUser(row: UserRow): PublicUser {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    role: toUserRole(row.role),
  };
}

export async function authenticate(email: string, password: string): Promise<PublicUser> {
  const row = await db.findUserByEmail(email);

  // Password tetap di-compare terhadap hash dummy kalau email tidak ada, supaya
  // waktu responsnya tidak membocorkan email mana yang terdaftar.
  const hash = row?.passwordHash ?? DUMMY_HASH;
  const ok = await verifyPassword(password, hash);

  if (!row || !ok) {
    throw new AuthError('Email atau kata sandi salah.', 401);
  }

  return toPublicUser(row);
}

/**
 * Ganti password sendiri untuk user yang sudah login.
 *
 * Berbeda dengan `resetPassword` yang mengandalkan token dari email, jalur ini
 * membutuhkan password lama - dipakai dari halaman Pengaturan oleh user biasa
 * yang tidak punya akses ke email reset. Password lama wajib diketahui supaya
 * sesi yang dicuri (mis. token JWT bocor) tidak bisa diam-diam menimpa password.
 */
export async function changePassword(
  user: PublicUser,
  currentPassword: string,
  newPassword: string,
): Promise<void> {
  const row = await db.findUserByEmail(user.email);

  // Seharusnya tidak terjadi: user datang dari token valid. Kalau pun terjadi
  // (akun dihapus di tengah sesi), membalas 401 memaksa login ulang, dan
  // mengaku sukses akan membuat user percaya password-nya sudah berubah.
  if (!row) {
    throw new AuthError('Akun tidak ditemukan. Silakan login kembali.', 401);
  }

  const ok = await verifyPassword(currentPassword, row.passwordHash);
  if (!ok) {
    throw new AuthError('Kata sandi lama salah.', 401);
  }

  if (currentPassword === newPassword) {
    throw new AuthError('Kata sandi baru harus berbeda dari yang lama.', 400);
  }

  await db.updateUserPassword(row.email, await hashPassword(newPassword));

  // Token reset yang masih hidup dibuang: password sudah diganti, jadi alasan
  // user meminta link reset itu sudah kadaluarsa. Dibiarkan berarti ada tautan
  // aktif yang bisa mengganti password lagi setelahnya.
  await db.clearUserResetToken(row.email);
}

export async function registerUser(input: {
  name: string;
  email: string;
  password: string;
}): Promise<PublicUser> {
  const email = input.email.trim().toLowerCase();

  const existing = await db.findUserByEmail(email);
  if (existing) {
    throw new AuthError('Email sudah terdaftar. Silakan login.', 409);
  }

  const hash = await hashPassword(input.password);

  await db.insertUser({
    name: input.name.trim(),
    email,
    passwordHash: hash,
    // Role selalu `operator` dari sini. Tidak ada jalur yang mengizinkan
    // pendaftaran meminta role admin, jadi eskalasi hak akses tidak mungkin
    // terjadi lewat form publik.
    role: 'operator',
  });

  // `insertUser` memakai onConflictDoNothing, jadi kalau ada race dua request
  // registrasi bersamaan untuk email sama, baris kedua tidak masuk. Baca ulang
  // supaya hasilnya tetep konsisten dengan yang disimpan.
  const created = await db.findUserByEmail(email);
  if (!created) {
    throw new AuthError('Pendaftaran gagal. Coba lagi.', 500);
  }

  return toPublicUser(created);
}

/**
 * Token reset = 32 byte acak, disimpan sebagai SHA-256.
 *
 * Yang disimpan di database adalah hash-nya, bukan token mentah. Kalau tabel
 * users bocor, token yang sudah dicetak ke console/log tidak langsung bisa
 * dipakai - minimal harus dibalik dulu.
 */
function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export type ResetTicket = {
  email: string;
  token: string;
  expiresAt: Date;
};

/**
 * Buat token reset untuk email yang ada.
 *
 * Mengembalikan `null` kalau email tidak terdaftar. Endpoint tidak boleh
 * membedakannya di respons (lihat route), tapi pemanggil tetap butuh nilai
 * ini untuk menentukan apakah perlu mengirim email.
 */
export async function createResetTicket(email: string): Promise<ResetTicket | null> {
  const normalized = email.trim().toLowerCase();
  const row = await db.findUserByEmail(normalized);
  if (!row) return null;

  const token = crypto.randomBytes(32).toString('hex');
  const expiresAt = new Date(Date.now() + RESET_TOKEN_TTL_MS);

  await db.setUserResetToken(normalized, hashToken(token), expiresAt);

  return { email: row.email, token, expiresAt };
}

/**
 * Verifikasi token lalu ganti password.
 *
 * Token yang dipakai langsung dihapus (oleh `updateUserPassword`) sehingga satu
 * link hanya bisa dipakai sekali, walau belum kedaluwarsa.
 */
export async function resetPassword(token: string, newPassword: string): Promise<string> {
  if (!token || token.length < 32) {
    throw new AuthError('Token reset tidak valid.', 400);
  }

  const row = await db.findUserByResetTokenHash(hashToken(token));
  if (!row) {
    throw new AuthError('Token reset tidak valid atau sudah dipakai.', 400);
  }

  if (!row.resetTokenExpiry || row.resetTokenExpiry.getTime() < Date.now()) {
    // Tokennya dibersihkan supaya tidak menggantung di tabel selamanya.
    await db.clearUserResetToken(row.email);
    throw new AuthError('Token reset sudah kedaluwarsa. Minta link baru.', 400);
  }

  await db.updateUserPassword(row.email, await hashPassword(newPassword));

  return row.email;
}

/**
 * Hash bcrypt dengan cost 10 dari password yang tidak dikenal.
 *
 * Dipakai hanya sebagai target `bcrypt.compare` saat email tidak ditemukan,
 * supaya beide cabang punya biaya komputasi yang sama. Nilai di-hardcode
 * karena isinya memang tidak pernah dibandingkan dengan input yang benar.
 */
const DUMMY_HASH = '$2a$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy';