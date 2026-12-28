import { io, type Socket } from 'socket.io-client';

/**
 * Produksi mengikuti origin halaman; localhost hanya fallback development.
 * String kosong/spasi dianggap unset agar build produksi tidak terkunci ke URL lain.
 */
const SOCKET_URL =
  (import.meta.env.VITE_SOCKET_URL as string | undefined) ??
  (import.meta.env.PROD ? window.location.origin : 'http://localhost:3001');

let socket: Socket | null = null;

/** Satu koneksi Socket.io dipakai bersama oleh seluruh store (tanpa auth/token). */
export function getSocket(): Socket {
  if (!socket) {
    socket = io(SOCKET_URL, {
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 8000,
      reconnectionAttempts: Infinity,
    });
  }
  return socket;
}
