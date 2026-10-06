/**
 * Rate limiter in-memory untuk endpoint yang rawan diserang berulang: registrasi
 * dan forgot-password.
 *
 * Sengaja tanpa dependency baru. Project ini tidak punya `express-rate-limit`,
 * dan menambahkannya hanya untuk satu file kecil berarti menambah surface
 * dependency untuk proyek yang diminta tidak boleh memasang apa pun.
 *
 * **Keterbatasan yang perlu diketahui:** penyimpanan di memori per-proses, jadi:
 * - batas hilang saat backend restart;
 * - dengan lebih dari satu instance di belakang load balancer, tiap instance
 *   punya hitungan sendiri sehingga batas efektif jadi N x batas.
 * Untuk deployment multi-instance, ganti dengan store bersama (Redis).
 */

import type { NextFunction, Request, Response } from 'express';

type Bucket = {
  count: number;
  resetAt: number;
};

const WINDOW_MS = 60 * 60 * 1000; // 1 jam
const MAX_REQUESTS = 5;

/**
 * Key dipisah per endpoint (`nama:ip`), bukan hanya per IP.
 *
 * Kalau key-nya hanya IP, lima kali gagal register akan ikut memblokir
 * forgot-password selama sisa jamnya - user yang gagal mendaftar karena kelewat
 * akan semakin tidak bisa mengganti password-nya.
 */
const buckets = new Map<string, Bucket>();

/**
 * Sweep berkala supaya Map tidak tumbuh tanpa batas selama server hidup.
 * Satu email per request sudah cukup untuk menambah ribuan entry kalau tidak
 * pernah dibersihkan.
 */
const sweep = setInterval(() => {
  const now = Date.now();
  for (const [key, bucket] of buckets) {
    if (bucket.resetAt <= now) buckets.delete(key);
  }
}, WINDOW_MS);

sweep.unref?.();

/**
 * Ambil IP klien.
 *
 * `req.ip` dipakai lebih dulu karena Express sudah memperhitungkannya dengan
 * mempercayai `trust proxy` yang dikonfigurasi di app. `x-forwarded-for` hanya
 * dibaca sebagai cadangan; header ini bisa dipalsukan client kalau backend
 * diekspos langsung tanpa proxy, jadi tidak boleh jadi sumber utama.
 */
function clientIp(req: Request): string {
  if (req.ip) return req.ip;

  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string') {
    const first = forwarded.split(',')[0];
    if (first !== undefined) {
      const trimmed = first.trim();
      if (trimmed.length > 0) return trimmed;
    }
  }

  return req.socket.remoteAddress ?? 'unknown';
}

/**
 * Batas 5 percobaan per IP per jam. Balasan 429 memuat `Retry-After` dalam
 * detik supaya client tahu kapan boleh mencoba lagi, bukan hanya diberi tahu
 * bahwa mereka ditolak.
 */
export function rateLimitAuth(options: { name: string; windowMs?: number; max?: number }) {
  const windowMs = options.windowMs ?? WINDOW_MS;
  const max = options.max ?? MAX_REQUESTS;

  return (req: Request, res: Response, next: NextFunction): void => {
    const key = `${options.name}:${clientIp(req)}`;
    const now = Date.now();

    let bucket = buckets.get(key);
    if (!bucket || bucket.resetAt <= now) {
      bucket = { count: 0, resetAt: now + windowMs };
      buckets.set(key, bucket);
    }

    bucket.count += 1;

    const remaining = Math.max(0, max - bucket.count);
    res.setHeader('X-RateLimit-Limit', String(max));
    res.setHeader('X-RateLimit-Remaining', String(remaining));

    if (bucket.count > max) {
      const retryAfter = Math.ceil((bucket.resetAt - now) / 1000);
      res.setHeader('Retry-After', String(retryAfter));
      res.status(429).json({
        error: `Terlalu banyak percobaan. Coba lagi dalam ${Math.ceil(retryAfter / 60)} menit.`,
      });
      return;
    }

    next();
  };
}

/** Hanya untuk test - jangan dipanggil di kode produksi. */
export function resetRateLimits(): void {
  buckets.clear();
}