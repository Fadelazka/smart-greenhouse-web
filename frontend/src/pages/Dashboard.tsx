import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowRight, LineChart as LineChartIcon, WifiOff } from 'lucide-react';
import { useSensorStore } from '@/store/sensorStore';
import { useAuth } from '@/hooks/useAuth';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { EmptyState } from '@/components/ui/EmptyState';
import { SensorCard } from '@/components/sensor/SensorCard';
import { ConnectionCard } from '@/components/sensor/ConnectionCard';
import { ActuatorControl } from '@/components/control/ActuatorControl';
import { ModeToggle } from '@/components/control/ModeToggle';
import { LiveTrendChart } from '@/components/history/LiveTrendChart';
import { api } from '@/lib/api';
import { cn, formatTime } from '@/lib/utils';
import type { ActuatorName, Telemetry, Thresholds } from '@/types';
import { PageBackground } from '@/components/layout/PageBackground';

const DEFAULT_THRESHOLDS: Thresholds = {
  suhu: { min: 18, max: 30 },
  humUdara: { min: 60, max: 85 },
  humTanah: { min: 40, max: 70 },
};

const SENSORS = ['suhu', 'humUdara', 'humTanah'] as const;

const ACTUATORS: ActuatorName[] = ['pump', 'fan', 'light'];

export function Dashboard() {
  const telemetry = useSensorStore((s) => s.telemetry);
  const buffer = useSensorStore((s) => s.buffer);
  const thresholds = useSensorStore((s) => s.thresholds);
  const actuators = useSensorStore((s) => s.actuators);
  const setActuator = useSensorStore((s) => s.actions.setActuator);
  const online = useSensorStore((s) => s.online);
  const mode = useSensorStore((s) => s.mode);
  const deviceMeta = useSensorStore((s) => s.deviceMeta);

  const reducedMotion = useReducedMotion();
  const isAdmin = useAuth().isAdmin;
  const [fallbackThresholds, setFallbackThresholds] = useState<Thresholds | null>(null);

  const effectiveThresholds = thresholds ?? fallbackThresholds;
  const bufferSpan = formatBufferSpan(buffer);

  useEffect(() => {
    if (thresholds || fallbackThresholds) return;
    let cancelled = false;

    void api
      .settings()
      .then((settings) => {
        if (!cancelled) setFallbackThresholds(settings.thresholds);
      })
      .catch(() => {
        if (!cancelled) setFallbackThresholds(DEFAULT_THRESHOLDS);
      });

    return () => {
      cancelled = true;
    };
  }, [thresholds, fallbackThresholds]);

  return (
    <>
      <PageBackground variant="dashboard" />
      <div className="relative min-h-dvh">
        <div className="relative z-10 mx-auto max-w-7xl pt-4 pb-8">
      <header className="mb-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="font-[family-name:var(--font-display)] text-[clamp(20px,3vw,28px)]">
              Dashboard
            </h1>
            <p className="mt-1 text-[14px] text-[color:var(--color-fg-muted)]">
              {telemetry
                ? `Data terakhir ${formatTime(telemetry.ts)} · Kekuatan sinyal ${telemetry.rssi} dBm`
                : 'Menunggu data pertama dari ESP32...'}
            </p>
          </div>

          <span
            className={cn(
              'rounded-full border px-3 py-1 text-[12px]',
              mode === 'auto'
                ? 'border-[color:color-mix(in_oklab,var(--color-canopy)_45%,transparent)] text-[color:var(--color-canopy)]'
                : 'border-[color:color-mix(in_oklab,var(--color-sun)_45%,transparent)] text-[color:var(--color-sun)]',
            )}
          >
            Mode {mode === 'auto' ? 'otomatis' : 'manual'}
          </span>
        </div>
      </header>

      {/* Metrik stabilitas opsional. Tanpa data dari perangkat, tampilkan tanda
          dan penjelasan jujur - bukan nol palsu. */}
      <section
        aria-label="Metrik stabilitas perangkat"
        className="glass mb-4 grid gap-x-6 gap-y-2 p-4 sm:grid-cols-2 xl:grid-cols-4"
      >
        <StabilityMetric
          label="Free Heap"
          value={formatBytes(deviceMeta.freeHeap ?? telemetry?.freeHeap)}
          note={formatBytes(deviceMeta.minFreeHeap ?? telemetry?.minFreeHeap, 'Min')}
        />
        <StabilityMetric
          label="Uptime perangkat"
          value={formatDuration(deviceMeta.uptimeSec ?? telemetry?.uptimeSec ?? undefined)}
          note="Sejak boot terakhir"
        />
        <StabilityMetric
          label="Boot perangkat"
          value={formatCount(deviceMeta.bootCount ?? telemetry?.bootCount)}
          note="Total restart tercatat"
        />
        <StabilityMetric
          label="Reconnect Wi-Fi"
          value={formatCount(deviceMeta.wifiReconnectCount ?? telemetry?.wifiReconnectCount)}
          note={formatDurationMs(deviceMeta.lastReconnectMs ?? telemetry?.lastReconnectMs)}
        />
      </section>

      {/*
        Empty state hanya untuk kondisi yang benar-benar belum ada apa-apa:
        perangkat offline DAN belum pernah mengirim pembacaan pun. Kalau
        socket nyambung tapi belum ada telemetry, itu kondisi "menunggu" dan
        kartu sensor lebih informatif daripada pesan "belum ada data".
      */}
      {!telemetry && !online && (
        <EmptyState
          Icon={WifiOff}
          title="Belum ada data"
          description="Pastikan ESP32 terhubung ke WiFi. Setelah perangkat online, angka sensor akan muncul di sini otomatis."
          action={{ label: 'Coba Lagi', onClick: () => window.location.reload() }}
          className="mb-4"
        />
      )}

      {/* Empat kartu: tiga sensor lingkungan + satu koneksi. xl dipakai karena
          di layar sempit kartu keempat turun ke baris sendiri, bukan squeeze. */}
      <section
        data-tour="dashboard-sensors"
        aria-label="Pembacaan sensor dan koneksi"
        className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
      >
        {SENSORS.map((sensor, index) => (
          <motion.div
            key={sensor}
            initial={reducedMotion ? false : { opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, delay: reducedMotion ? 0 : index * 0.06 }}
          >
            <SensorCard
              sensor={sensor}
              value={telemetry ? telemetry[sensor] : null}
              buffer={buffer}
              threshold={effectiveThresholds?.[sensor] ?? null}
            />
          </motion.div>
        ))}

        <motion.div
          initial={reducedMotion ? false : { opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: reducedMotion ? 0 : SENSORS.length * 0.06 }}
        >
          <ConnectionCard />
        </motion.div>
      </section>

      <section aria-label="Tren langsung" className="glass mt-4 p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 font-[family-name:var(--font-display)] text-[16px]">
              <LineChartIcon className="size-4 text-[color:var(--color-canopy)]" aria-hidden="true" />
              Tren langsung
            </h2>
            <p className="mt-1 text-[13px] text-[color:var(--color-fg-muted)]">
              Grafik buffered di peramban, langsung terisi setiap laporan sensor tanpa
              perlu memuat ulang halaman.
            </p>
          </div>

          <Link
            to="/riwayat"
            className="inline-flex items-center gap-1.5 self-start rounded-[10px] border border-[color:var(--color-border-strong)] px-3 py-1.5 text-[12px] text-[color:var(--color-fg-muted)] transition-colors hover:bg-[color:var(--color-surface-raised)]"
          >
            Lihat riwayat lengkap
            <ArrowRight className="size-3.5" aria-hidden="true" />
          </Link>
        </div>

        <LiveTrendChart buffer={buffer} thresholds={effectiveThresholds} />

        <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-[color:var(--color-fg-subtle)]">
          <span>{buffer.length} sampel terakhir</span>
          {/* Buffer dibatasi 300 titik, jadi rentang 1 jam-7 hari tidak akan
              menambah data di sini. Tampilkan rentang waktu nyata supaya label
              tidak menjanjikan data yang tidak ada. */}
          {bufferSpan && <span>{bufferSpan}</span>}
          <Link
            to="/riwayat"
            className="inline-flex items-center gap-1 text-[color:var(--color-canopy)] hover:underline"
          >
            Riwayat lengkap
            <ArrowRight className="size-3.5" aria-hidden="true" />
          </Link>
        </div>
      </section>

      {/* Mode menentukan siapa yang memutuskan aktuator di bawah, jadi
          diletakkan tepat di atasnya, bukan di header yang jauh dari konteks. */}
      <div data-tour="dashboard-mode">
        <ModeToggle />
      </div>

      <section
        data-tour="dashboard-actuators"
        aria-label="Kontrol aktuator"
        className="mt-4 grid gap-4 lg:grid-cols-3"
      >
        {ACTUATORS.map((actuator) => (
          <ActuatorControl
            key={actuator}
            actuator={actuator}
            state={actuators[actuator]}
            disabled={!online}
            restricted={!isAdmin}
            onLocalState={setActuator}
          />
        ))}
      </section>
        </div>
      </div>
    </>
  );
}

/** Tampilan metrik opsional: tidak pernah mengubah data yang hilang menjadi 0. */
function StabilityMetric({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <div className="min-w-0 border-b border-[color:var(--color-border)]/60 py-1 last:border-b-0">
      <p className="text-[11px] uppercase tracking-wide text-[color:var(--color-fg-subtle)]">{label}</p>
      <p className="value-tabular mt-0.5 text-[15px] text-[color:var(--color-fg)]">{value}</p>
      <p className="truncate text-[11px] text-[color:var(--color-fg-subtle)]">{note}</p>
    </div>
  );
}

function formatBytes(bytes: number | null | undefined, prefix = ''): string {
  if (typeof bytes !== 'number' || !Number.isFinite(bytes)) {
    return prefix ? `${prefix}: —` : '—';
  }
  const text = `${(bytes / 1024).toFixed(1)} KB`;
  return prefix ? `${prefix}: ${text}` : text;
}

function formatCount(value: number | null | undefined): string {
  return typeof value === 'number' && Number.isFinite(value) ? String(value) : '—';
}

function formatDuration(seconds: number | null | undefined): string {
  if (typeof seconds !== 'number' || !Number.isFinite(seconds) || seconds < 0) return '—';
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  if (h > 0) return `${h}j ${m}m`;
  const s = Math.floor(seconds % 60);
  return m > 0 ? `${m}m ${s}d` : `${s} detik`;
}

function formatDurationMs(ms: number | null | undefined): string {
  if (typeof ms !== 'number' || !Number.isFinite(ms) || ms < 0) {
    return 'Durasi reconnect belum dilaporkan';
  }
  return `Reconnect terakhir ${formatDuration(ms / 1000)}`;
}

/**
 * Rentang waktu yang benar-benar tercakup buffer, bukan rentang yang dipilih.
 *
 * Buffer berisi 300 laporan terakhir, jadi sekitar 10 menit pada interval
 * simulator 2 detik. Label "jendela 7 hari" di sini akan berbohong, karena
 * grafik tidak pernah menarik lebih dari 300 titik.
 */
function formatBufferSpan(buffer: Telemetry[]): string | null {
  if (buffer.length < 2) return null;

  const first = new Date(buffer[0].ts).getTime();
  const last = new Date(buffer[buffer.length - 1].ts).getTime();
  const minutes = Math.round((last - first) / 60_000);

  if (minutes < 1) return 'kurang dari 1 menit terakhir';
  if (minutes < 60) return `${minutes} menit terakhir`;
  return `${(minutes / 60).toFixed(1).replace('.', ',')} jam terakhir`;
}