import { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronUp,
  ExternalLink,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  RefreshCw,
  Send,
  Wifi,
} from 'lucide-react';
import { api } from '@/lib/api';
import { cn } from '@/lib/utils';
import type { WifiNetwork } from '@/types';

const PORTAL_ORIGIN = 'http://192.168.4.1';
const PORTAL_IP = '192.168.4.1';
const PORTAL_SSID = 'Greenhouse-Setup';
const FETCH_TIMEOUT_MS = 8000;

type Props = {
  online: boolean;
  onClose: () => void;
};

/** Ekstrak daftar SSID dari berbagai bentuk respons firmware yang umum. */
export function parseScanNetworks(data: unknown): WifiNetwork[] {
  let list: unknown[] = [];
  if (Array.isArray(data)) {
    list = data;
  } else if (data && typeof data === 'object') {
    const obj = data as Record<string, unknown>;
    for (const key of ['networks', 'aps', 'results', 'list', 'items']) {
      if (Array.isArray(obj[key])) {
        list = obj[key] as unknown[];
        break;
      }
    }
  }

  const bySsid = new Map<string, WifiNetwork>();
  for (const entry of list) {
    let network: WifiNetwork | null = null;
    if (typeof entry === 'string') {
      const name = entry.trim();
      if (name) network = { ssid: name };
    } else if (entry && typeof entry === 'object') {
      const obj = entry as Record<string, unknown>;
      const rawName = obj.ssid ?? obj.SSID ?? obj.name;
      if (typeof rawName === 'string' && rawName.trim()) {
        network = { ssid: rawName.trim() };
        if (typeof obj.rssi === 'number' && Number.isFinite(obj.rssi)) network.rssi = obj.rssi;
        const sec = obj.secure ?? obj.encrypted ?? obj.encryption;
        if (typeof sec === 'boolean') network.secure = sec;
        else if (typeof sec === 'string') network.secure = sec.toUpperCase() !== 'OPEN' && sec !== '';
      }
    }
    if (!network) continue;
    const existing = bySsid.get(network.ssid);
    if (!existing || (network.rssi ?? -999) > (existing.rssi ?? -999)) {
      bySsid.set(network.ssid, network);
    }
  }

  return [...bySsid.values()].sort((a, b) => (b.rssi ?? -999) - (a.rssi ?? -999));
}

/** Buang field kata sandi dari respons perangkat sebelum ditampilkan di layar. */
function stripSecrets(value: unknown, depth = 0): unknown {
  if (depth > 3 || value === null || typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.map((item) => stripSecrets(item, depth + 1));
  const out: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
    if (/pass|pwd|secret|credential/i.test(key)) continue;
    out[key] = stripSecrets(val, depth + 1);
  }
  return out;
}

class PortalHttpError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = 'PortalHttpError';
  }
}

async function callPortal(path: string, init?: RequestInit): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const response = await fetch(`${PORTAL_ORIGIN}${path}`, {
      ...init,
      cache: 'no-store',
      signal: controller.signal,
    });
    const contentType = response.headers.get('content-type') ?? '';
    const body: unknown = contentType.includes('application/json')
      ? await response.json().catch(() => null)
      : await response.text().catch(() => '');

    if (!response.ok) {
      const obj = body && typeof body === 'object' ? (body as Record<string, unknown>) : null;
      const serverMessage =
        (typeof obj?.message === 'string' && obj.message) ||
        (typeof obj?.error === 'string' && obj.error) ||
        null;
      throw new PortalHttpError(
        serverMessage ?? `Portal merespons dengan kode HTTP ${response.status}.`,
        response.status,
      );
    }
    return body;
  } finally {
    clearTimeout(timer);
  }
}

function PortalLinkButton({ prominent = false }: { prominent?: boolean }) {
  return (
    <a
      href={PORTAL_ORIGIN}
      target="_blank"
      rel="noopener noreferrer"
      className={cn(
        'inline-flex items-center justify-center gap-2 rounded-[10px] font-semibold transition-colors',
        prominent
          ? 'bg-[color:var(--color-canopy)] px-4 py-2.5 text-[14px] text-[color:var(--color-bg-deep)] hover:bg-[color:var(--color-canopy-deep)]'
          : 'border border-[color:var(--color-border-strong)] px-3.5 py-2 text-[13px] hover:border-[color:var(--color-canopy)]',
      )}
    >
      <ExternalLink className="size-4" aria-hidden="true" />
      Buka Portal Setup (192.168.4.1)
    </a>
  );
}

export function WifiSetupCard({ online, onClose }: Props) {
  const [ssid, setSsid] = useState('');
  // Password hanya ada di memori state React selama kartu terbuka. Tidak pernah
  // masuk localStorage/sessionStorage dan tidak pernah dikirim ke backend.
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [networks, setNetworks] = useState<WifiNetwork[]>([]);
  const [pending, setPending] = useState<'scan' | 'send' | 'status' | 'close' | 'setup-mode' | null>(null);

  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [unreachableHint, setUnreachableHint] = useState<string | null>(null);
  const [statusData, setStatusData] = useState<Record<string, unknown> | null>(null);
  const [setupModeFeedback, setSetupModeFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  function reportFailure(actionLabel: string, err: unknown, extraHint?: string) {
    if (err instanceof PortalHttpError) {
      setUnreachableHint(null);
      setFeedback({ ok: false, text: `${actionLabel}: ${err.message}` });
      return;
    }
    const httpsNote =
      typeof window !== 'undefined' && window.location.protocol === 'https:'
        ? 'Situs ini dibuka lewat HTTPS sehingga browser dapat memblokir permintaan langsung ke HTTP lokal (mixed content). '
        : '';
    setUnreachableHint(
      `${actionLabel}: tidak dapat menghubungi ${PORTAL_ORIGIN}. ${httpsNote}Pastikan perangkat sedang membuka SoftAP dan HP/laptop terhubung ke Wi-Fi "${PORTAL_SSID}".${extraHint ? ` ${extraHint}` : ''}`,
    );
  }

  async function scanWifi() {
    setPending('scan');
    setFeedback(null);
    setUnreachableHint(null);
    try {
      const data = await callPortal('/api/scan');
      const found = parseScanNetworks(data);
      setNetworks(found);
      setFeedback({
        ok: found.length > 0,
        text:
          found.length > 0
            ? `${found.length} jaringan Wi-Fi ditemukan. Klik salah satu SSID untuk mengisi formulir.`
            : 'Tidak ada jaringan Wi-Fi yang terdeteksi. Pastikan perangkat sudah berada di lokasi jaringan 2,4 GHz lalu pindai ulang.',
      });
    } catch (err) {
      reportFailure('Pindai Wi-Fi gagal', err);
    } finally {
      setPending(null);
    }
  }

  async function sendCredentials() {
    const cleanSsid = ssid.trim();
    if (!cleanSsid) {
      setFeedback({ ok: false, text: 'Isi Nama Wi-Fi (SSID) terlebih dahulu, atau pilih dari hasil Pindai Wi-Fi.' });
      return;
    }

    setPending('send');
    setFeedback(null);
    setUnreachableHint(null);
    try {
      const data = await callPortal('/api/wifi', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ssid: cleanSsid, password }),
      });

      const obj = data && typeof data === 'object' ? (data as Record<string, unknown>) : null;
      const explicitFailure = obj && (obj.ok === false || obj.success === false);
      const serverMessage = typeof obj?.message === 'string' ? obj.message : null;

      if (explicitFailure) {
        setFeedback({
          ok: false,
          text: serverMessage ?? 'ESP32 menolak kredensial Wi-Fi. Periksa SSID dan password lalu coba lagi.',
        });
      } else {
        setFeedback({
          ok: true,
          text:
            serverMessage ??
            'Kredensial terkirim ke ESP32. Perangkat akan mencoba tersambung ke Wi-Fi tersebut dan SoftAP Greenhouse-Setup mungkin menutup — ini normal.',
        });
        setPassword('');
      }
    } catch (err) {
      reportFailure(
        'Pengiriman ke ESP32 belum terkonfirmasi',
        err,
        'Jika koneksi terputus tepat setelah tombol ditekan, perangkat mungkin sedang berpindah ke Wi-Fi baru. Cek perangkat beberapa saat lagi.',
      );
    } finally {
      setPending(null);
    }
  }

  async function checkPortalStatus() {
    setPending('status');
    setFeedback(null);
    setUnreachableHint(null);
    try {
      const data = await callPortal('/api/status');
      if (data && typeof data === 'object') {
        const clean = stripSecrets(data) as Record<string, unknown>;
        setStatusData(clean);
        setFeedback({ ok: true, text: 'Status portal perangkat berhasil diambil.' });
      } else {
        setStatusData(null);
        setFeedback({ ok: true, text: `Respons portal: ${String(data)}` });
      }
    } catch (err) {
      reportFailure('Cek Status gagal', err);
    } finally {
      setPending(null);
    }
  }

  async function closePortal() {
    setPending('close');
    setFeedback(null);
    setUnreachableHint(null);
    setPassword('');
    try {
      // Tanpa body JSON & header Content-Type agar tetap "simple request" CORS (tanpa preflight).
      await callPortal('/api/close', { method: 'POST' });
      setFeedback({ ok: true, text: 'Perintah Tutup Setup dikirim. Portal SoftAP ESP32 akan ditutup.' });
      setStatusData(null);
    } catch (err) {
      reportFailure('Tutup Setup belum terkonfirmasi', err, 'Portal mungkin sudah tertutup atau sedang restart.');
    } finally {
      setPending(null);
    }
  }

  async function activateSetupMode() {
    setPending('setup-mode');
    setSetupModeFeedback(null);
    try {
      const result = await api.enableWifiSetupMode();
      setSetupModeFeedback({ ok: true, text: result.message });
    } catch (err) {
      setSetupModeFeedback({
        ok: false,
        text: err instanceof Error ? err.message : 'Gagal mengirim perintah mode setup ke server.',
      });
    } finally {
      setPending(null);
    }
  }

  return (
    <section
      id="wifi-setup-card"
      aria-labelledby="wifi-setup-title"
      className="glass flex flex-col gap-5 p-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <Wifi className="mt-0.5 size-4 shrink-0 text-[color:var(--color-canopy)]" aria-hidden="true" />
          <div>
            <h3 id="wifi-setup-title" className="text-[15px] font-medium">
              Atur Wi-Fi Alat
            </h3>
            <p className="mt-1 text-[13px] text-[color:var(--color-fg-muted)]">
              Provisioning langsung ke SoftAP perangkat (SSID portal:{' '}
              <code className="font-[family-name:var(--font-mono)] text-[color:var(--color-fg)]">
                {PORTAL_SSID}
              </code>
              ).
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Sembunyikan kartu Atur Wi-Fi Alat"
          title="Tutup panel ini (password yang belum dikirim ikut dihapus dari memori)"
          className="inline-flex items-center gap-1 rounded-[10px] border border-[color:var(--color-border)] px-2.5 py-1.5 text-[12px] text-[color:var(--color-fg-muted)] transition-colors hover:bg-[color:var(--color-surface-raised)]"
        >
          <ChevronUp className="size-3.5" aria-hidden="true" />
          Sembunyikan
        </button>
      </div>

      {/* Langkah koneksi SoftAP */}
      <ol className="flex list-decimal flex-col gap-1.5 pl-5 text-[13px] text-[color:var(--color-fg-muted)]">
        <li>
          Sambungkan HP/laptop ke Wi-Fi{' '}
          <span className="font-medium text-[color:var(--color-fg)]">&quot;{PORTAL_SSID}&quot;</span>.
        </li>
        <li>
          Jika jaringan tidak muncul, <span className="font-medium text-[color:var(--color-fg)]">tahan tombol BOOT di ESP32 selama 3 detik</span>.
        </li>
        <li>
          Alamat portal perangkat:{' '}
          <code className="rounded bg-[color:var(--color-bg-deep)] px-1.5 py-0.5 font-[family-name:var(--font-mono)] text-[12px] text-[color:var(--color-canopy)]">
            {PORTAL_IP}
          </code>
          . Gunakan tombol di bawah untuk membuka portal bawaan ESP32 langsung di tab baru.
        </li>
      </ol>

      <div className="flex flex-wrap items-center gap-2.5 rounded-[10px] border border-[color:var(--color-border)] bg-[color:var(--color-bg-deep)]/60 p-3">
        <PortalLinkButton prominent />

        <button
          type="button"
          onClick={() => void activateSetupMode()}
          disabled={!online || pending !== null}
          title={
            online
              ? 'Kirim perintah MQTT ke perangkat online agar membuka SoftAP Greenhouse-Setup'
              : 'Perangkat sedang offline. Tahan tombol BOOT 3 detik untuk membuka SoftAP.'
          }
          className="inline-flex items-center gap-2 rounded-[10px] border border-[color:var(--color-border-strong)] px-3.5 py-2 text-[13px] transition-colors hover:border-[color:var(--color-canopy)] disabled:cursor-not-allowed disabled:opacity-45"
        >
          {pending === 'setup-mode' ? (
            <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
          ) : (
            <Wifi className="size-3.5" aria-hidden="true" />
          )}
          {pending === 'setup-mode' ? 'Mengirim...' : 'Aktifkan Mode Setup'}
        </button>
      </div>

      {online ? (
        <p className="text-[12px] text-[color:var(--color-fg-subtle)]">
          Perangkat terdeteksi online — tombol <span className="font-medium">Aktifkan Mode Setup</span> meminta perangkat
          membuka SoftAP <code className="font-[family-name:var(--font-mono)]">{PORTAL_SSID}</code> lewat MQTT.
        </p>
      ) : (
        <p className="text-[12px] text-[color:var(--color-fg-subtle)]">
          Perangkat sedang offline, jadi perintah MQTT tidak bisa dijangkau. Gunakan tombol BOOT (3 detik).
        </p>
      )}

      {setupModeFeedback && (
        <p
          aria-live="polite"
          className={cn(
            'rounded-[10px] px-3 py-2 text-[13px]',
            setupModeFeedback.ok
              ? 'bg-[color:color-mix(in_oklab,var(--color-success)_12%,transparent)] text-[color:var(--color-success)]'
              : 'bg-[color:color-mix(in_oklab,var(--color-destructive)_12%,transparent)] text-[color:var(--color-destructive)]',
          )}
        >
          {setupModeFeedback.text}
        </p>
      )}

      {/* Fallback bila browser memblokir HTTP lokal / offline */}
      {unreachableHint && (
        <div
          role="alert"
          className="flex flex-col gap-3 rounded-[10px] border border-[color:color-mix(in_oklab,var(--color-warning)_45%,transparent)] bg-[color:color-mix(in_oklab,var(--color-warning)_12%,transparent)] p-3.5"
        >
          <div className="flex items-start gap-2 text-[13px] text-[color:var(--color-fg)]">
            <AlertTriangle className="mt-0.5 size-4 shrink-0 text-[color:var(--color-warning)]" aria-hidden="true" />
            <p>{unreachableHint}</p>
          </div>
          <div>
            <PortalLinkButton prominent />
          </div>
        </div>
      )}

      {/* Form Wi-Fi 2,4 GHz */}
      <div className="flex flex-col gap-4 border-t border-[color:var(--color-border)] pt-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-[14px] font-medium">Kredensial Wi-Fi baru</h4>
          <button
            type="button"
            onClick={() => void scanWifi()}
            disabled={pending !== null}
            className="inline-flex items-center gap-2 rounded-[10px] border border-[color:var(--color-border-strong)] px-3 py-1.5 text-[13px] transition-colors hover:border-[color:var(--color-canopy)] disabled:cursor-not-allowed disabled:opacity-45"
          >
            <RefreshCw className={cn('size-3.5', pending === 'scan' && 'animate-spin')} aria-hidden="true" />
            {pending === 'scan' ? 'Memindai...' : 'Pindai Wi-Fi'}
          </button>
        </div>

        {networks.length > 0 && (
          <ul
            aria-label="Daftar jaringan Wi-Fi hasil pindai"
            className="max-h-48 overflow-y-auto rounded-[10px] border border-[color:var(--color-border)] divide-y divide-[color:var(--color-border)]"
          >
            {networks.map((net) => {
              const selected = ssid === net.ssid;
              return (
                <li key={net.ssid}>
                  <button
                    type="button"
                    onClick={() => setSsid(net.ssid)}
                    aria-pressed={selected}
                    className={cn(
                      'flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-[13px] transition-colors',
                      selected
                        ? 'bg-[color:color-mix(in_oklab,var(--color-canopy)_18%,transparent)] text-[color:var(--color-canopy)]'
                        : 'hover:bg-[color:var(--color-surface-raised)]',
                    )}
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      {net.secure && (
                        <Lock className="size-3 shrink-0 text-[color:var(--color-fg-subtle)]" aria-label="Wi-Fi terenkripsi" />
                      )}
                      <span className="truncate font-medium">{net.ssid}</span>
                    </span>
                    {typeof net.rssi === 'number' && (
                      <span className="value-tabular shrink-0 text-[12px] text-[color:var(--color-fg-subtle)]">
                        {net.rssi} dBm
                      </span>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        )}

        <label className="flex flex-col gap-1.5 text-[13px] text-[color:var(--color-fg-muted)]">
          Nama Wi-Fi (SSID) 2,4 GHz
          <input
            type="text"
            value={ssid}
            onChange={(e) => setSsid(e.target.value)}
            maxLength={64}
            autoComplete="off"
            placeholder="Contoh: Greenhouse_2.4G"
            className="rounded-[10px] border border-[color:var(--color-border-strong)] bg-[color:var(--color-bg-deep)] px-3 py-2 text-[14px] text-[color:var(--color-fg)] outline-none focus:border-[color:var(--color-canopy)]"
          />
          <span className="text-[11px] text-[color:var(--color-fg-subtle)]">
            ESP32/ESP8266 hanya mendukung Wi-Fi 2,4 GHz (bukan 5 GHz).
          </span>
        </label>

        <div className="flex flex-col gap-1.5 text-[13px] text-[color:var(--color-fg-muted)]">
          <label htmlFor="wifi-password-input">Password Wi-Fi</label>
          <div className="relative">
            <input
              id="wifi-password-input"
              type={showPassword ? 'text' : 'password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              maxLength={64}
              autoComplete="new-password"
              placeholder="Masukkan password Wi-Fi"
              className="w-full rounded-[10px] border border-[color:var(--color-border-strong)] bg-[color:var(--color-bg-deep)] px-3 py-2 pr-11 text-[14px] text-[color:var(--color-fg)] outline-none focus:border-[color:var(--color-canopy)]"
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              aria-label={showPassword ? 'Sembunyikan password Wi-Fi' : 'Tampilkan password Wi-Fi'}
              className="absolute inset-y-0 right-0 grid w-11 place-items-center text-[color:var(--color-fg-muted)] hover:text-[color:var(--color-fg)]"
            >
              {showPassword ? (
                <EyeOff className="size-4" aria-hidden="true" />
              ) : (
                <Eye className="size-4" aria-hidden="true" />
              )}
            </button>
          </div>
          <span className="text-[11px] text-[color:var(--color-fg-subtle)]">
            Password tidak pernah disimpan di browser (localStorage) maupun dikirim ke server backend —
            hanya dikirim langsung ke {PORTAL_IP}.
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void sendCredentials()}
            disabled={pending !== null}
            className="inline-flex items-center gap-2 rounded-[10px] bg-[color:var(--color-canopy)] px-3.5 py-2 text-[13px] font-semibold text-[color:var(--color-bg-deep)] transition-colors hover:bg-[color:var(--color-canopy-deep)] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {pending === 'send' ? (
              <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Send className="size-3.5" aria-hidden="true" />
            )}
            {pending === 'send' ? 'Mengirim...' : 'Kirim ke ESP32'}
          </button>

          <button
            type="button"
            onClick={() => void checkPortalStatus()}
            disabled={pending !== null}
            className="inline-flex items-center gap-2 rounded-[10px] border border-[color:var(--color-border-strong)] px-3.5 py-2 text-[13px] transition-colors hover:border-[color:var(--color-canopy)] disabled:cursor-not-allowed disabled:opacity-45"
          >
            {pending === 'status' && <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />}
            Cek Status
          </button>

          <button
            type="button"
            onClick={() => void closePortal()}
            disabled={pending !== null}
            className="inline-flex items-center gap-2 rounded-[10px] border border-[color:color-mix(in_oklab,var(--color-destructive)_40%,transparent)] px-3.5 py-2 text-[13px] text-[color:var(--color-destructive)] transition-colors hover:bg-[color:color-mix(in_oklab,var(--color-destructive)_12%,transparent)] disabled:cursor-not-allowed disabled:opacity-45"
          >
            {pending === 'close' && <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />}
            Tutup Setup
          </button>
        </div>

        {feedback && (
          <div
            aria-live="polite"
            className={cn(
              'flex items-start gap-2 rounded-[10px] px-3 py-2 text-[13px]',
              feedback.ok
                ? 'bg-[color:color-mix(in_oklab,var(--color-success)_12%,transparent)] text-[color:var(--color-success)]'
                : 'bg-[color:color-mix(in_oklab,var(--color-destructive)_12%,transparent)] text-[color:var(--color-destructive)]',
            )}
          >
            <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <p>{feedback.text}</p>
          </div>
        )}

        {statusData && Object.keys(statusData).length > 0 && (
          <dl className="grid gap-2 rounded-[10px] border border-[color:var(--color-border)] bg-[color:var(--color-bg-deep)]/50 p-3 text-[12px] sm:grid-cols-2">
            {Object.entries(statusData)
              .slice(0, 12)
              .map(([key, value]) => (
                <div key={key} className="flex items-baseline justify-between gap-2">
                  <dt className="text-[color:var(--color-fg-subtle)]">{key}</dt>
                  <dd className="max-w-[60%] truncate text-right font-[family-name:var(--font-mono)] text-[color:var(--color-fg)]">
                    {typeof value === 'object' && value !== null ? JSON.stringify(value) : String(value)}
                  </dd>
                </div>
              ))}
          </dl>
        )}
      </div>
    </section>
  );
}
