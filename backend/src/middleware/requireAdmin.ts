/**
 * Re-export `requireAdmin` supaya route bisa mengimpor dari
 * `middleware/requireAdmin.js` sesuai struktur yang diminta, tanpa menyalin
 * implementasi. Sumber kebenaran tetap `middleware/auth.ts`.
 */
export { requireAdmin } from './auth.js';