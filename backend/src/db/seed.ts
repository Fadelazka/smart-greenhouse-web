/**
 * Seed user awal + threshold default.
 *
 * Jalankan: npm run db:seed
 *
 * Only satu akun hasil seed: admin default. Akun demo lama
 * (`admin@greenhouse.local` dan `operator@greenhouse.local`) dihapus supaya
 * tidak ada jalur masuk yang tidak terkendali dari luar aplikasi. Akun lain
 * yang sudah dibuat lewat halaman Register tidak disentuh.
 *
 * Password admin ini memakai bcrypt cost 10. Nilai standarnya lemah dan
 * sengaja, karena tugas memperbolehkannya - ini akun bootstrap untuk
 * development, bukan kredensial produksi. Ganti sebelum deploy.
 */

import bcrypt from 'bcryptjs';
import { db } from './client.js';
import { DEFAULT_THRESHOLDS, type Calibration, type Thresholds } from '../types/mqtt.js';
import { createLogger } from '../utils/logger.js';

const log = createLogger('db:seed');

/** Cost 10 = bcrypt default. 12 lebih lambat tanpa menambah manfaat nyata di sini.
 *  Sengaja tidak dinaikkan: hashing saat login harus tetap terasa cepat di
 *  perangkat murah, dan OWASP menganggap cost 10 sebagai minimum yang wajar. */
const BCRYPT_COST = 10;

const ADMIN_USER = {
  name: 'Admin Greenhouse',
  email: 'admin@greenhouse.com',
  password: 'admin123',
  role: 'admin',
};

/** Akun demo dari versi sebelumnya, dibersihkan supaya tidak bisa dipakai login. */
const LEGACY_DEMO_EMAILS = ['admin@greenhouse.local', 'operator@greenhouse.local'];

/**
 * Dipakai juga oleh bootstrap saat backend start, supaya admin default selalu
 * ada tanpa perlu menjalankan `db:seed` lebih dulu. Idempoten: kalau email-nya
 * sudah terdaftar, tidak ada yang diubah.
 */
export async function seedAdminUser(): Promise<void> {
  const existing = await db.findUserByEmail(ADMIN_USER.email);
  if (existing) {
    log.debug('admin default sudah ada, dilewati');
    return;
  }

  const hash = await bcrypt.hash(ADMIN_USER.password, BCRYPT_COST);
  await db.insertUser({
    name: ADMIN_USER.name,
    email: ADMIN_USER.email,
    passwordHash: hash,
    role: ADMIN_USER.role,
  });
  log.info(`admin default dibuat: ${ADMIN_USER.email} / ${ADMIN_USER.password} (${ADMIN_USER.role})`);
}

/**
 * Hapus akun demo lama. Dipisah dari `seedAdminUser` supaya bootstrap saat
 * start tidak ikut menghapus akun setiap kali backend dinyalakan.
 */
export async function removeLegacyDemoUsers(): Promise<void> {
  const removed = await db.deleteUsersByEmail(LEGACY_DEMO_EMAILS);
  if (removed > 0) {
    log.warn(`akun demo lama dihapus (${removed}): ${LEGACY_DEMO_EMAILS.join(', ')}`);
  }
}

async function main(): Promise<void> {
  log.info('seed user + threshold default...');

  await removeLegacyDemoUsers();
  await seedAdminUser();

  await db.setSetting('thresholds', DEFAULT_THRESHOLDS as unknown as Thresholds);
  log.info('threshold default disimpan');

  await db.setSetting('calibration', {
    suhu: 0,
    humUdara: 0,
    humTanah: 0,
  } satisfies Calibration);
  log.info('kalibrasi default disimpan');

  log.info('seed selesai');
  await db.close();
}

/**
 * Hanya jalankan `main()` kalau file ini yang jadi entry point.
 *
 * `index.ts` meng-import `seedAdminUser` dari file ini, jadi tanpa penjaga ini
 * `npm run dev` ikut menjalankan seed lengkap - termasuk menulis threshold dan
 * kalibrasi default ke database setiap kali server start.
 */
const isDirectRun =
  process.argv[1] !== undefined &&
  (process.argv[1].endsWith('seed.js') || process.argv[1].endsWith('seed.ts'));

if (isDirectRun) void main();