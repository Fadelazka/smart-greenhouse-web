import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Cpu,
  Download,
  Loader2,
  RotateCcw,
  Save,
  Server,
  ShieldCheck,
  Wifi,
  X,
} from 'lucide-react';
import {
  api,
  getApiBaseUrl,
  getApiBaseUrlOverride,
  getDefaultApiBaseUrl,
  normalizeApiBaseUrl,
  setApiBaseUrlOverride,
} from '@/lib/api';
import { cn, formatDateTime, timeAgo } from '@/lib/utils';
import { useSensorStore } from '@/store/sensorStore';
import type { DeviceStatusInfo, HealthResponse } from '@/types';
import { WifiSetupCard } from './WifiSetupCard';

const DATA_SOURCE_STORAGE_KEY = 'greenhouse.dataSource';
type DataSourceChoice = 'wifi' | 'simulasi';

const INTERVAL_OPTIONS: Array<{ value: 3 | 5 | 10; label: string }> = [
  { value: 3, label: '3 dtk' },
  { value: 5, label: '5 dtk' },
  { value: 10, label: '10 dtk' },
];

const OTA_STATE_STYLE: Record<string, { bg: string; fg: string; label: string }> = {
  VALID: {
    bg: 'color-mix(in oklab, var(--color-success) 16%, transparent)',
    fg: 'var(--color-success)',
    label: 'VALID',
  },
  TRIAL: {
    bg: 'color-mix(in oklab, var(--color-warning) 18%, transparent)',
    fg: 'var(--color-warning)',
    label: 'TRIAL',
  },
  TRIAL_BOOT: {
    bg: 'color-mix(in oklab, var(--color-warning) 18%, transparent)',
    fg: 'var(--color-warning)',
    label: 'TRIAL BOOT',
  },
  ROLLBACK: {
    bg: 'color-mix(in oklab, var(--color-destructive) 16%, transparent)',
    fg: 'var(--color-destructive)',
    label: 'ROLLBACK',
  },
  CHECKING: {
    bg: 'color-mix(in oklab, var(--color-canopy) 18%, transparent)',
    fg: 'var(--color-canopy)',
    label: 'CHECKING',
  },
  DOWNLOADING: {
    bg: 'color-mix(in oklab, var(--color-canopy) 18%, transparent)',
    fg: 'var(--color-canopy)',
    label: 'DOWNLOADING',
  },
  UPDATING: {
    bg: 'color-mix(in oklab, var(--color-canopy) 18%, transparent)',
    fg: 'var(--color-canopy)',
    label: 'UPDATING',
  },
};

function readStoredDataSource(): DataSourceChoice {
  try {
    const raw = localStorage.getItem(DATA_SOURCE_STORAGE_KEY);
    if (raw === 'simulasi' || raw === 'wifi') return raw;
  } catch {
    // Abaikan bila localStorage diblokir browser.
  }
  return 'wifi';
}

function OtaBadge({ state }: { state?: string | null }) {
  if (!state) return null;
  const style = OTA_STATE_STYLE[state] ?? {
    bg: 'color-mix(in oklab, var(--color-fg-subtle) 16%, transparent)',
    fg: 'var(--color-fg-muted)',
    label: state,
  };
  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold tracking-wide"
      style={{ backgroundColor: style.bg, color: style.fg }}
    >
      <span className="size-1.5 rounded-full" style={{ backgroundColor: style.fg }} aria-hidden="true" />
      {style.label}
    </span>
  );
}

export function DeviceNetworkSettings() {
  const storeOnline = useSensorStore((s) => s.online);
  const storeLastSeen = useSensorStore((s) => s.lastSeen);
  const firmware = useSensorStore((s) => s.firmware);
  const deviceMeta = useSensorStore((s) => s.deviceMeta);
  const telemetry = useSensorStore((s) => s.telemetry);

  // ---------------- SERVER ----------------
  const defaultBaseUrl = getDefaultApiBaseUrl();
  const [serverInput, setServerInput] = useState(() => getApiBaseUrlOverride() ?? getApiBaseUrl());
  const [serverHasOverride, setServerHasOverride] = useState(() => getApiBaseUrlOverride() !== null);
  const [serverMessage, setServerMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [serverSaving, setServerSaving] = useState(false);

  const [testing, setTesting] = useState(false);
  const [healthResult, setHealthResult] = useState<
    | { ok: true; latencyMs: number; url: string; health: HealthResponse }
    | { ok: false; latencyMs: number; url: string; error: string }
    | null
  >(null);

  // ---------------- Sumber Data (opsional, lokal saja) ----------------
  const [dataSource, setDataSource] = useState<DataSourceChoice>(readStoredDataSource);

  function chooseDataSource(choice: DataSourceChoice) {
    setDataSource(choice);
    try {
      localStorage.setItem(DATA_SOURCE_STORAGE_KEY, choice);
    } catch {
      // Preferensi tetap tersimpan di memori state sesi ini.
    }
  }

  // ---------------- Status perangkat & panel ----------------
  const [statusInfo, setStatusInfo] = useState<DeviceStatusInfo | null>(null);
  const [wifiOpen, setWifiOpen] = useState(false);
  const [otaOpen, setOtaOpen] = useState(false);
  const [otaChecking, setOtaChecking] = useState(false);
  const [otaFeedback, setOtaFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const [intervalPending, setIntervalPending] = useState<3 | 5 | 10 | null>(null);
  const [intervalOptimistic, setIntervalOptimistic] = useState<number | null>(null);
  const [intervalFeedback, setIntervalFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const fetchStatus = useCallback(async () => {
    try {
      const info = await api.deviceStatus();
      setStatusInfo(info);
    } catch {
      // Status REST adalah pelengkap socket/telemetry: kegagalan polling diamkan
      // agar tidak menimpa indikator online/offline real-time dari Socket.io.
    }
  }, []);

  useEffect(() => {
    void fetchStatus();
    const timer = setInterval(() => void fetchStatus(), 15_000);
    return () => clearInterval(timer);
  }, [fetchStatus]);

  // Tutup modal OTA dengan Escape.
  useEffect(() => {
    if (!otaOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOtaOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [otaOpen]);

  // Online mengikuti store Socket.io secara langsung; fallback REST hanya dihitung
  // bila timestamp lastSeen-nya masih segar supaya tidak pernah "nyangkut" online.
  const restLastSeenMs = statusInfo?.lastSeen ? Date.parse(statusInfo.lastSeen) : NaN;
  const restFresh = Number.isFinite(restLastSeenMs) && Date.now() - restLastSeenMs < 15_000;
  const isOnline = storeOnline || (statusInfo?.online === true && restFresh);
  const lastSeenMs = storeLastSeen ?? (Number.isFinite(restLastSeenMs) ? restLastSeenMs : null);

  const rawBoard = deviceMeta.board ?? telemetry?.board ?? statusInfo?.board ?? null;
  const boardLabel =
    typeof rawBoard === 'string' && rawBoard.trim() ? rawBoard.trim().toUpperCase() : 'ESP32';

  const wifiSsid =
    telemetry?.wifiSsid ?? deviceMeta.wifiSsid ?? statusInfo?.wifiSsid ?? null;
  const ip = telemetry?.ip ?? deviceMeta.ip ?? statusInfo?.ip ?? null;
  const rssi = telemetry?.rssi ?? deviceMeta.rssi ?? statusInfo?.rssi ?? null;
  const fwVersion =
    telemetry?.fwVersion ??
    deviceMeta.fwVersion ??
    deviceMeta.firmwareVersion ??
    telemetry?.firmwareVersion ??
    statusInfo?.fwVersion ??
    statusInfo?.firmwareVersion ??
    (firmware && firmware !== '0.0.0' ? firmware : null);
  const otaState = telemetry?.otaState ?? deviceMeta.otaState ?? statusInfo?.otaState ?? null;
  const lastGoodVersion =
    deviceMeta.lastGoodVersion ?? telemetry?.lastGoodVersion ?? statusInfo?.lastGoodVersion ?? null;
  const blacklistedVersion =
    deviceMeta.blacklistedVersion ?? telemetry?.blacklistedVersion ?? statusInfo?.blacklistedVersion ?? null;

  const activeIntervalRaw =
    intervalOptimistic ??
    deviceMeta.reportIntervalSec ??
    telemetry?.reportIntervalSec ??
    statusInfo?.reportIntervalSec ??
    5;
  const activeInterval = [3, 5, 10].includes(activeIntervalRaw) ? activeIntervalRaw : 5;

  // ---------------- Handler SERVER ----------------
  function saveServerUrl() {
    const trimmed = serverInput.trim();
    setServerSaving(true);
    setHealthResult(null);
    try {
      if (!trimmed) {
        setApiBaseUrlOverride(null);
        setServerHasOverride(false);
        setServerInput(getApiBaseUrl());
        setServerMessage({
          ok: true,
          text: `Override kosong — kembali memakai URL default (${getDefaultApiBaseUrl()}).`,
        });
        return;
      }

      const normalized = normalizeApiBaseUrl(trimmed);
      // Validasi sintaks URL sebelum disimpan.
      new URL(normalized);
      const effective = setApiBaseUrlOverride(normalized);
      setServerHasOverride(true);
      setServerInput(normalized);
      setServerMessage({ ok: true, text: `URL backend disimpan di localStorage (${effective}).` });
    } catch {
      setServerMessage({
        ok: false,
        text: 'URL tidak valid. Contoh yang benar: http://localhost:3001/api atau https://api.domain.com/api.',
      });
    } finally {
      setServerSaving(false);
    }
  }

  function resetServerUrl() {
    setApiBaseUrlOverride(null);
    setServerHasOverride(false);
    setServerInput(getDefaultApiBaseUrl());
    setHealthResult(null);
    setServerMessage({ ok: true, text: `Direset ke URL default (${getDefaultApiBaseUrl()}).` });
  }

  async function testConnection() {
    setTesting(true);
    setHealthResult(null);
    const targetUrl = serverInput.trim() ? normalizeApiBaseUrl(serverInput.trim()) : getApiBaseUrl();
    const startedAt = performance.now();
    try {
      const health = await api.health(targetUrl);
      const latencyMs = Math.round(performance.now() - startedAt);
      setHealthResult({ ok: true, latencyMs, url: targetUrl, health });
    } catch (err) {
      const latencyMs = Math.round(performance.now() - startedAt);
      setHealthResult({
        ok: false,
        latencyMs,
        url: targetUrl,
        error: err instanceof Error ? err.message : 'Tidak dapat terhubung ke server backend.',
      });
    } finally {
      setTesting(false);
    }
  }

  // ---------------- Handler Interval & OTA ----------------
  async function changeInterval(value: 3 | 5 | 10) {
    if (intervalPending !== null) return;
    setIntervalPending(value);
    setIntervalFeedback(null);
    try {
      const result = await api.setDeviceInterval(value);
      setIntervalOptimistic(value);
      setIntervalFeedback({ ok: true, text: result.message || `Perintah interval ${value} detik dikirim.` });
    } catch (err) {
      setIntervalOptimistic(null);
      setIntervalFeedback({
        ok: false,
        text: err instanceof Error ? err.message : `Gagal mengubah interval ke ${value} detik.`,
      });
    } finally {
      setIntervalPending(null);
    }
  }

  async function checkOtaUpdate() {
    setOtaChecking(true);
    setOtaFeedback(null);
    try {
      const result = await api.checkDeviceOta();
      setOtaFeedback({ ok: true, text: result.message || 'Perintah cek update OTA dikirim ke perangkat.' });
    } catch (err) {
      setOtaFeedback({
        ok: false,
        text: err instanceof Error ? err.message : 'Gagal mengirim perintah cek update OTA.',
      });
    } finally {
      setOtaChecking(false);
    }
  }

  const mqttHealthConnected =
    healthResult?.ok ? (healthResult.health.mqtt?.connected ?? healthResult.health.mqttConnected) : undefined;

  return (
    <>
      {/* 1. SERVER */}
      <section aria-labelledby="server-card-title" className="glass flex flex-col gap-4 p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 id="server-card-title" className="flex items-center gap-2 text-[15px] font-medium">
              <Server className="size-4 text-[color:var(--color-canopy)]" aria-hidden="true" />
              SERVER
            </h2>
            <p className="mt-1 text-[13px] text-[color:var(--color-fg-muted)]">
              Alamat backend API tempat dashboard mengambil data dan mengirim perintah.
            </p>
          </div>
          <span
            className={cn(
              'rounded-full px-2.5 py-0.5 text-[11px] font-semibold',
              serverHasOverride
                ? 'bg-[color:color-mix(in_oklab,var(--color-canopy)_18%,transparent)] text-[color:var(--color-canopy)]'
                : 'bg-[color:var(--color-surface-raised)] text-[color:var(--color-fg-muted)]',
            )}
          >
            {serverHasOverride ? 'Override lokal' : 'Default (env / same-origin)'}
          </span>
        </div>

        <label className="flex flex-col gap-1.5 text-[13px] text-[color:var(--color-fg-muted)]">
          URL Backend API
          <input
            type="url"
            inputMode="url"
            value={serverInput}
            onChange={(e) => setServerInput(e.target.value)}
            placeholder={defaultBaseUrl}
            autoComplete="off"
            spellCheck={false}
            className="rounded-[10px] border border-[color:var(--color-border-strong)] bg-[color:var(--color-bg-deep)] px-3 py-2 font-[family-name:var(--font-mono)] text-[13px] text-[color:var(--color-fg)] outline-none focus:border-[color:var(--color-canopy)]"
          />
          <span className="text-[12px] text-[color:var(--color-fg-subtle)]">
            Default: <code className="font-[family-name:var(--font-mono)]">{defaultBaseUrl}</code> (bisa tanpa{' '}
            <code className="font-[family-name:var(--font-mono)]">/api</code> di belakang — otomatis dilengkapi).
          </span>
        </label>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={saveServerUrl}
            disabled={serverSaving || testing}
            className="inline-flex items-center gap-2 rounded-[10px] bg-[color:var(--color-canopy)] px-3.5 py-2 text-[13px] font-semibold text-[color:var(--color-bg-deep)] transition-colors hover:bg-[color:var(--color-canopy-deep)] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Save className="size-3.5" aria-hidden="true" />
            Simpan
          </button>
          <button
            type="button"
            onClick={resetServerUrl}
            disabled={testing}
            className="inline-flex items-center gap-2 rounded-[10px] border border-[color:var(--color-border)] px-3 py-2 text-[13px] text-[color:var(--color-fg-muted)] transition-colors hover:border-[color:var(--color-border-strong)] hover:text-[color:var(--color-fg)] disabled:opacity-50"
          >
            <RotateCcw className="size-3.5" aria-hidden="true" />
            Reset ke default
          </button>
          <button
            type="button"
            onClick={() => void testConnection()}
            disabled={testing}
            className="inline-flex items-center gap-2 rounded-[10px] border border-[color:var(--color-border-strong)] px-3.5 py-2 text-[13px] font-medium transition-colors hover:border-[color:var(--color-canopy)] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {testing ? (
              <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Server className="size-3.5" aria-hidden="true" />
            )}
            {testing ? 'Menguji...' : 'Tes Koneksi'}
          </button>
        </div>

        {serverMessage && (
          <p
            aria-live="polite"
            className={cn(
              'rounded-[10px] px-3 py-2 text-[13px]',
              serverMessage.ok
                ? 'bg-[color:color-mix(in_oklab,var(--color-success)_12%,transparent)] text-[color:var(--color-success)]'
                : 'bg-[color:color-mix(in_oklab,var(--color-destructive)_12%,transparent)] text-[color:var(--color-destructive)]',
            )}
          >
            {serverMessage.text}
          </p>
        )}

        {healthResult && (
          <div
            role="status"
            className={cn(
              'flex flex-col gap-2 rounded-[10px] border p-3 text-[13px]',
              healthResult.ok
                ? 'border-[color:color-mix(in_oklab,var(--color-success)_40%,transparent)] bg-[color:color-mix(in_oklab,var(--color-success)_10%,transparent)]'
                : 'border-[color:color-mix(in_oklab,var(--color-destructive)_40%,transparent)] bg-[color:color-mix(in_oklab,var(--color-destructive)_10%,transparent)]',
            )}
          >
            <div className="flex items-start gap-2">
              {healthResult.ok ? (
                <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-[color:var(--color-success)]" aria-hidden="true" />
              ) : (
                <AlertCircle className="mt-0.5 size-4 shrink-0 text-[color:var(--color-destructive)]" aria-hidden="true" />
              )}
              <div className="min-w-0">
                {healthResult.ok ? (
                  <>
                    <p className="font-medium text-[color:var(--color-success)]">
                      Server terhubung (HTTP OK) · {healthResult.latencyMs} ms
                    </p>
                    <p className="mt-1 break-all text-[12px] text-[color:var(--color-fg-muted)]">{healthResult.url}</p>
                    <ul className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-[color:var(--color-fg-muted)]">
                      <li>
                        Server: <span className="font-medium text-[color:var(--color-success)]">OK</span>
                      </li>
                      <li>
                        Database:{' '}
                        <span className="font-medium text-[color:var(--color-fg)]">
                          {healthResult.health.database ?? 'terhubung'}
                        </span>
                      </li>
                      <li>
                        MQTT:{' '}
                        {mqttHealthConnected === undefined ? (
                          <span className="text-[color:var(--color-fg-subtle)]">tidak dilaporkan</span>
                        ) : mqttHealthConnected ? (
                          <span className="font-medium text-[color:var(--color-success)]">Terhubung</span>
                        ) : (
                          <span className="font-medium text-[color:var(--color-warning)]">Belum terhubung</span>
                        )}
                      </li>
                    </ul>
                  </>
                ) : (
                  <>
                    <p className="font-medium text-[color:var(--color-destructive)]">
                      Gagal terhubung ke server · {healthResult.latencyMs} ms
                    </p>
                    <p className="mt-1 text-[12px] text-[color:var(--color-fg-muted)]">{healthResult.error}</p>
                    <p className="mt-0.5 break-all font-[family-name:var(--font-mono)] text-[11px] text-[color:var(--color-fg-subtle)]">
                      {healthResult.url}/health
                    </p>
                  </>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Opsional: Sumber Data lokal (tidak pernah menyalakan simulator di server) */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[color:var(--color-border)] pt-4">
          <div>
            <p className="text-[13px] font-medium">Sumber Data</p>
            <p className="text-[12px] text-[color:var(--color-fg-subtle)]">
              Preferensi lokal browser saja — tidak menjalankan simulator di server.
            </p>
          </div>
          <div
            role="group"
            aria-label="Sumber Data (lokal)"
            className="inline-flex rounded-[10px] border border-[color:var(--color-border-strong)] bg-[color:var(--color-bg-deep)] p-1"
          >
            {(
              [
                { value: 'simulasi', label: 'Simulasi' },
                { value: 'wifi', label: 'Perangkat (Wi-Fi)' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.value}
                type="button"
                aria-pressed={dataSource === opt.value}
                onClick={() => chooseDataSource(opt.value)}
                className={cn(
                  'rounded-[8px] px-3 py-1.5 text-[12px] font-medium transition-colors',
                  dataSource === opt.value
                    ? 'bg-[color:color-mix(in_oklab,var(--color-canopy)_22%,transparent)] text-[color:var(--color-canopy)]'
                    : 'text-[color:var(--color-fg-muted)] hover:text-[color:var(--color-fg)]',
                )}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* 2. PERANGKAT */}
      <section aria-labelledby="perangkat-card-title" className="glass flex flex-col gap-4 p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 id="perangkat-card-title" className="flex items-center gap-2 text-[15px] font-medium">
              <Cpu className="size-4 text-[color:var(--color-canopy)]" aria-hidden="true" />
              PERANGKAT
            </h2>
            <p className="mt-1 text-[13px] text-[color:var(--color-fg-muted)]">
              Status koneksi Wi-Fi, sinyal, dan versi firmware perangkat secara langsung.
            </p>
          </div>

          <span
            className={cn(
              'inline-flex items-center gap-2 rounded-full border px-3 py-1 text-[12px] font-semibold',
              isOnline
                ? 'border-[color:color-mix(in_oklab,var(--color-success)_35%,transparent)] text-[color:var(--color-success)]'
                : 'border-[color:var(--color-border)] text-[color:var(--color-fg-subtle)]',
            )}
          >
            <span
              aria-hidden="true"
              className={cn('size-2 rounded-full', isOnline && 'animate-pulse')}
              style={{ backgroundColor: isOnline ? 'var(--color-success)' : 'var(--color-fg-subtle)' }}
            />
            {boardLabel} {isOnline ? 'Online' : 'Offline'}
          </span>
        </div>

        <p className="rounded-[10px] border border-[color:var(--color-border)] bg-[color:var(--color-bg-deep)]/60 px-3 py-2.5 text-[13px] text-[color:var(--color-fg)]">
          Wi-Fi: <span className="font-medium">{wifiSsid || '—'}</span>
          {' · '}IP:{' '}
          <span className="font-[family-name:var(--font-mono)] text-[12.5px]">{ip || '—'}</span>
        </p>

        <div className="flex flex-wrap items-center gap-2">
          {typeof rssi === 'number' && Number.isFinite(rssi) && (
            <span className="value-tabular rounded-full bg-[color:var(--color-surface-raised)] px-2.5 py-1 text-[12px] text-[color:var(--color-fg-muted)]">
              RSSI {rssi} dBm
            </span>
          )}
          {fwVersion && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[color:var(--color-surface-raised)] px-2.5 py-1 font-[family-name:var(--font-mono)] text-[12px] text-[color:var(--color-fg-muted)]">
              FW {fwVersion}
            </span>
          )}
          {otaState && <OtaBadge state={otaState} />}
          {lastSeenMs !== null && (
            <span
              className="ml-auto text-[12px] text-[color:var(--color-fg-subtle)]"
              title={formatDateTime(new Date(lastSeenMs).toISOString())}
            >
              Terakhir terlihat {timeAgo(new Date(lastSeenMs).toISOString())}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5 pt-1">
          <button
            type="button"
            onClick={() => setWifiOpen((open) => !open)}
            aria-expanded={wifiOpen}
            aria-controls="wifi-setup-card"
            className={cn(
              'inline-flex items-center gap-2 rounded-[10px] border px-4 py-2.5 text-[13px] font-medium transition-colors',
              wifiOpen
                ? 'border-[color:var(--color-canopy)] bg-[color:color-mix(in_oklab,var(--color-canopy)_16%,transparent)] text-[color:var(--color-canopy)]'
                : 'border-[color:var(--color-border-strong)] hover:border-[color:var(--color-canopy)]',
            )}
          >
            <Wifi className="size-4" aria-hidden="true" />
            Atur Wi-Fi
          </button>
          <button
            type="button"
            onClick={() => {
              setOtaFeedback(null);
              setOtaOpen(true);
            }}
            className="inline-flex items-center gap-2 rounded-[10px] bg-[color:var(--color-canopy)] px-4 py-2.5 text-[13px] font-semibold text-[color:var(--color-bg-deep)] transition-colors hover:bg-[color:var(--color-canopy-deep)]"
          >
            <Download className="size-4" aria-hidden="true" />
            Update OTA
          </button>
        </div>
      </section>

      {/* 4. Collapsible Atur Wi-Fi Alat */}
      {wifiOpen && <WifiSetupCard online={isOnline} onClose={() => setWifiOpen(false)} />}

      {/* 3. INTERVAL */}
      <section aria-labelledby="interval-card-title" className="glass flex flex-col gap-4 p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 id="interval-card-title" className="text-[15px] font-medium">
              INTERVAL
            </h2>
            <p className="mt-1 text-[13px] text-[color:var(--color-fg-muted)]">
              Interval pengiriman data laporan (telemetry) perangkat.
            </p>
          </div>
          <span className="text-[12px] text-[color:var(--color-fg-subtle)]">
            Aktif: <span className="font-medium text-[color:var(--color-fg)]">{activeInterval} dtk</span>
            {deviceMeta.reportIntervalSec || statusInfo?.reportIntervalSec ? ' (laporan perangkat)' : ' (default)'}
          </span>
        </div>

        <div
          role="group"
          aria-label="Pilih interval pelaporan perangkat"
          className="inline-flex self-start rounded-[12px] border border-[color:var(--color-border-strong)] bg-[color:var(--color-bg-deep)] p-1"
        >
          {INTERVAL_OPTIONS.map((option) => {
            const selected = activeInterval === option.value;
            const busy = intervalPending === option.value;
            return (
              <button
                key={option.value}
                type="button"
                aria-pressed={selected}
                disabled={intervalPending !== null}
                onClick={() => void changeInterval(option.value)}
                className={cn(
                  'inline-flex min-w-[84px] items-center justify-center gap-1.5 rounded-[9px] px-4 py-2 text-[13px] font-semibold transition-colors disabled:cursor-not-allowed',
                  selected
                    ? 'bg-[color:var(--color-canopy)] text-[color:var(--color-bg-deep)]'
                    : 'text-[color:var(--color-fg-muted)] hover:text-[color:var(--color-fg)]',
                )}
              >
                {busy && <Loader2 className="size-3 animate-spin" aria-hidden="true" />}
                {option.label}
              </button>
            );
          })}
        </div>

        {intervalFeedback && (
          <p
            aria-live="polite"
            className={cn(
              'rounded-[10px] px-3 py-2 text-[13px]',
              intervalFeedback.ok
                ? 'bg-[color:color-mix(in_oklab,var(--color-success)_12%,transparent)] text-[color:var(--color-success)]'
                : 'bg-[color:color-mix(in_oklab,var(--color-destructive)_12%,transparent)] text-[color:var(--color-destructive)]',
            )}
          >
            {intervalFeedback.text}
          </p>
        )}
      </section>

      {/* Modal ringkas OTA */}
      {otaOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-[2px]"
          onClick={(e) => {
            if (e.target === e.currentTarget) setOtaOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="ota-modal-title"
            className="glass flex w-full max-w-md flex-col gap-4 p-5 shadow-xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 id="ota-modal-title" className="flex items-center gap-2 text-[15px] font-semibold">
                  <ShieldCheck className="size-4 text-[color:var(--color-canopy)]" aria-hidden="true" />
                  Update OTA
                </h3>
                <p className="mt-1 text-[12px] text-[color:var(--color-fg-muted)]">
                  Informasi versi perangkat &amp; perintah cek manifest Pull OTA.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOtaOpen(false)}
                aria-label="Tutup panel OTA"
                className="rounded-[8px] p-1 text-[color:var(--color-fg-muted)] hover:bg-[color:var(--color-surface-raised)] hover:text-[color:var(--color-fg)]"
              >
                <X className="size-4" aria-hidden="true" />
              </button>
            </div>

            <dl className="flex flex-col divide-y divide-[color:var(--color-border)] text-[13px]">
              <div className="flex items-center justify-between gap-3 py-2.5">
                <dt className="text-[color:var(--color-fg-subtle)]">fwVersion</dt>
                <dd className="font-[family-name:var(--font-mono)] font-medium text-[color:var(--color-fg)]">
                  {fwVersion || '—'}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3 py-2.5">
                <dt className="text-[color:var(--color-fg-subtle)]">lastGoodVersion</dt>
                <dd className="font-[family-name:var(--font-mono)] text-[color:var(--color-fg)]">
                  {lastGoodVersion || '—'}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3 py-2.5">
                <dt className="text-[color:var(--color-fg-subtle)]">blacklistedVersion</dt>
                <dd
                  className={cn(
                    'font-[family-name:var(--font-mono)]',
                    blacklistedVersion ? 'font-semibold text-[color:var(--color-destructive)]' : 'text-[color:var(--color-fg-muted)]',
                  )}
                >
                  {blacklistedVersion || 'Tidak ada'}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3 py-2.5">
                <dt className="text-[color:var(--color-fg-subtle)]">otaState</dt>
                <dd className="flex items-center gap-2">
                  {otaState ? (
                    <OtaBadge state={otaState} />
                  ) : (
                    <span className="text-[12px] text-[color:var(--color-fg-subtle)]">Belum dilaporkan</span>
                  )}
                </dd>
              </div>
            </dl>

            {otaFeedback && (
              <p
                aria-live="polite"
                className={cn(
                  'rounded-[10px] px-3 py-2 text-[13px]',
                  otaFeedback.ok
                    ? 'bg-[color:color-mix(in_oklab,var(--color-success)_12%,transparent)] text-[color:var(--color-success)]'
                    : 'bg-[color:color-mix(in_oklab,var(--color-destructive)_12%,transparent)] text-[color:var(--color-destructive)]',
                )}
              >
                {otaFeedback.text}
              </p>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <p className="max-w-[220px] text-[11px] text-[color:var(--color-fg-subtle)]">
                Perintah dikirim via MQTT ke perangkat ({isOnline ? 'online' : 'sedang offline'}).
              </p>
              <button
                type="button"
                onClick={() => void checkOtaUpdate()}
                disabled={otaChecking}
                className="inline-flex items-center gap-2 rounded-[10px] bg-[color:var(--color-canopy)] px-3.5 py-2 text-[13px] font-semibold text-[color:var(--color-bg-deep)] transition-colors hover:bg-[color:var(--color-canopy-deep)] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {otaChecking ? (
                  <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Download className="size-3.5" aria-hidden="true" />
                )}
                {otaChecking ? 'Mengirim...' : 'Cek Update OTA'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
