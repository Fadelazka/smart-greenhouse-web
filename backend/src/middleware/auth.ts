import jwt from 'jsonwebtoken';
import type { NextFunction, Request, Response } from 'express';
import { env } from '../config/env.js';
import { db } from '../db/client.js';
import type { PublicUser, UserRole } from '../types/mqtt.js';

export type AuthContext = {
  user: PublicUser;
};

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      auth?: AuthContext;
    }
  }
}

/**
 * Identity used when no JWT is supplied. Matches the seeded admin email so
 * DB-backed installs resolve a real user row (valid uuid for user relations),
 * while in-memory/dev fallback keeps working without a database. No credentials
 * are embedded here.
 */
const DEFAULT_SYSTEM_USER: PublicUser = {
  id: '00000000-0000-4000-8000-000000000001',
  email: 'admin@greenhouse.com',
  name: 'Admin Greenhouse',
  role: 'admin',
};

let cachedSystemUser: PublicUser | null = null;

async function resolveSystemUser(): Promise<PublicUser> {
  if (cachedSystemUser) return cachedSystemUser;
  try {
    const dbUser = await db.findUserByEmail(DEFAULT_SYSTEM_USER.email);
    if (dbUser) {
      cachedSystemUser = {
        id: dbUser.id,
        email: dbUser.email,
        name: dbUser.name,
        role: dbUser.role === 'admin' ? 'admin' : 'operator',
      };
      return cachedSystemUser;
    }
  } catch {
    // DB may be unavailable (in-memory/dev fallback). Use local default.
  }
  cachedSystemUser = DEFAULT_SYSTEM_USER;
  return cachedSystemUser;
}

export function signToken(user: PublicUser): string {
  return jwt.sign(
    { sub: user.id, email: user.email, name: user.name, role: user.role },
    env.JWT_SECRET,
    { expiresIn: env.JWT_EXPIRES_IN } as jwt.SignOptions,
  );
}

export function verifyToken(token: string): PublicUser | null {
  try {
    const payload = jwt.verify(token, env.JWT_SECRET) as jwt.JwtPayload;
    if (!payload.sub || typeof payload.email !== 'string') return null;
    return {
      id: payload.sub,
      email: payload.email,
      name: typeof payload.name === 'string' ? payload.name : 'Pengguna',
      role: payload.role === 'admin' ? 'admin' : 'operator',
    };
  } catch {
    return null;
  }
}

/**
 * Auth is intentionally open for local/dashboard access.
 * If a valid JWT is provided we use it; otherwise we attach a safe default
 * system user so existing routes/controllers keep working without login.
 */
export async function requireAuth(req: Request, _res: Response, next: NextFunction): Promise<void> {
  const header = req.headers.authorization;
  const token = header?.startsWith('Bearer ') ? header.slice(7) : undefined;
  const user = token ? verifyToken(token) : null;
  req.auth = { user: user ?? (await resolveSystemUser()) };
  next();
}

/** Wajib role admin (kalibrasi, restart device). */
export function requireRole(role: UserRole) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const auth = req.auth;
    if (!auth) {
      res.status(401).json({ error: 'Belum terautentikasi.' });
      return;
    }
    if (auth.user.role !== role) {
      res.status(403).json({ error: `Akses khusus ${role}. Akun kamu terdaftar sebagai ${auth.user.role}.` });
      return;
    }
    next();
  };
}

/**
 * Kurzform untuk `requireRole('admin')`.
 *
 * Sengaja bukan middleware mandiri: ia harus dieksekusi setelah `requireAuth`,
 * jadi bentuknya tetap sebuah factory function. Yang dipindahkan ke file
 * terpisah hanya penamaannya, supaya call site terbaca sebagai
 * `requireAdmin` alih-alih `requireRole('admin')` di mana-mana.
 */
export function requireAdmin() {
  return requireRole('admin');
}

export function getActor(req: Request): string {
  return req.auth?.user.email ?? 'anonymous';
}