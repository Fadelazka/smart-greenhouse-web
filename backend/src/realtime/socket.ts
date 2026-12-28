import { Server } from 'socket.io';
import { env } from '../config/env.js';
import { verifyToken } from '../middleware/auth.js';
import { createLogger } from '../utils/logger.js';
import type { PublicUser } from '../types/mqtt.js';

const log = createLogger('socket');

let io: Server | null = null;

const LOCAL_SOCKET_USER: PublicUser = {
  id: '00000000-0000-4000-8000-000000000001',
  email: 'admin@greenhouse.com',
  name: 'Admin Greenhouse',
  role: 'admin',
};

export function setupSocket(httpServer: import('node:http').Server): Server {
  io = new Server(httpServer, {
    cors: {
      origin: env.corsOrigins,
      methods: ['GET', 'POST'],
    },
    // Greenhouse sering di WiFi rumah, jadi timeout diperlonggar sedikit.
    pingInterval: 20_000,
    pingTimeout: 25_000,
  });

  // Login is disabled: allow realtime connections without JWT. If a legacy token is present, attach its user.
  io.use((socket, next) => {
    const token = socket.handshake.auth?.token;
    const user = typeof token === 'string' ? verifyToken(token) : null;
    socket.data.user = user ?? LOCAL_SOCKET_USER;
    next();
  });

  io.on('connection', (socket) => {
    log.debug(`client socket terhubung: ${socket.id}`);

    socket.on('disconnect', (reason) => {
      log.debug(`client socket terputus: ${socket.id} (${reason})`);
    });
  });

  return io;
}

/** Broadcast event ke semua client frontend. Aman dipanggil sebelum setupSocket. */
export function broadcast(event: string, payload: unknown): void {
  io?.emit(event, payload);
}

export function getSocketServer(): Server | null {
  return io;
}

export async function closeSocket(): Promise<void> {
  await io?.close();
}