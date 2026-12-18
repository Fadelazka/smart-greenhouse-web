import { useEffect, useState } from 'react';
import { Cpu, History, ShieldCheck } from 'lucide-react';
import { api } from '@/lib/api';
import { useSensorStore } from '@/store/sensorStore';
import { formatDateTime } from '@/lib/utils';
import type { ActivityRow } from '@/types';

const NOT_REPORTED = 'Belum dilaporkan perangkat';

/**
 * Panel identitas firmware + Safe OTA.
 *
 * Semua field bersifat opsional: firmware lama yang tidak mengirim diagnostic
 * tetap tampil tanpa angka palsu. Riwayat diambil dari activity log kategori
 * `Sistem & OTA`, bukan dari data buatan.
 */
export function FirmwareOtaPanel() {
  const deviceMeta = useSensorStore((s) => s.deviceMeta);
  const firmware = useSensorStore((s) => s.firmware);
  const telemetry = useSensorStore((s) => s.telemetry);
  const [history, setHistory] = useState<ActivityRow[]>([]);

  useEffect(() => {
    let cancelled = false;
    void api
      .activity(100, 0, ['ota', 'restart'])
      .then((result) => {
        if (!cancelled) setHistory(result.entries.slice(0, 8));
      })
      .catch(() => {
        if (!cancelled) setHistory([]);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const activeVersion = deviceMeta.firmwareVersion ?? telemetry?.firmwareVersion ?? firmware;
  const groupId = deviceMeta.groupId ?? telemetry?.groupId;
  const deviceId = deviceMeta.deviceId ?? telemetry?.deviceId;
  const otaState = deviceMeta.otaState ?? telemetry?.otaState;
  const trialBootCount = deviceMeta.trialBootCount ?? telemetry?.trialBootCount;
  const blacklist = deviceMeta.blacklistedVersion ?? telemetry?.blacklistedVersion;
  const health =
    deviceMeta.healthCheckPass ?? telemetry?.healthCheckPass ?? null;
  const healthReason = deviceMeta.healthCheckReason ?? NOT_REPORTED;
  const safeState =
    deviceMeta.safeStateActive ?? telemetry?.safeStateActive ?? null;

  return (
    <section className="glass flex flex-col gap-4 p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-[15px] font-medium">
            <Cpu className="size-4 text-[color:var(--color-canopy)]" aria-hidden="true" />
            Firmware &amp; Safe OTA
          </h2>
          <p className="mt-1 text-[13px] text-[color:var(--color-fg-muted)]">
            Identitas perangkat dan status pembaruan. Field kosong berarti perangkat belum melaporkannya.
          </p>
        </div>
        <button
          type="button"
          disabled
          title="Cek update memerlukan MANIFEST_URL pada perangkat. Firmware saat ini belum mendukung perintah ini."
          className="inline-flex cursor-not-allowed items-center gap-1.5 rounded-[10px] border border-[color:var(--color-border-strong)] px-3 py-1.5 text-[12px] text-[color:var(--color-fg-subtle)] disabled:opacity-60"
        >
          <ShieldCheck className="size-3.5" aria-hidden="true" />
          Cek Update Firmware
        </button>
      </div>

      <dl className="grid gap-x-6 gap-y-2 text-[13px] sm:grid-cols-2">
        <Row label="Identitas" value={groupId ?? deviceId ?? NOT_REPORTED} />
        <Row label="Versi aktif" value={activeVersion || NOT_REPORTED} />
        <Row label="State OTA" value={otaState ?? NOT_REPORTED} />
        <Row
          label="Trial boot"
          value={typeof trialBootCount === 'number' ? String(trialBootCount) : NOT_REPORTED}
        />
        <Row label="Versi blacklist" value={blacklist || 'Tidak ada'} />
        <Row
          label="Project health check"
          value={
            health === null
              ? NOT_REPORTED
              : health
                ? `Lulus · ${healthReason}`
                : `Gagal · ${healthReason}`
          }
        />
        <Row
          label="Safe state"
          value={safeState === null ? NOT_REPORTED : safeState ? 'Aktif' : 'Tidak aktif'}
        />
        <Row
          label="Boot / reconnect"
          value={
            typeof deviceMeta.bootCount === 'number' || typeof deviceMeta.wifiReconnectCount === 'number'
              ? `${deviceMeta.bootCount ?? '—'} / ${deviceMeta.wifiReconnectCount ?? '—'}`
              : NOT_REPORTED
          }
        />
      </dl>

      <div className="border-t border-[color:var(--color-border)] pt-3">
        <h3 className="flex items-center gap-1.5 text-[13px] font-medium">
          <History className="size-3.5" aria-hidden="true" />
          Riwayat OTA
        </h3>
        {history.length === 0 ? (
          <p className="mt-1.5 text-[12px] text-[color:var(--color-fg-subtle)]">
            Belum ada aktivitas OTA/restart yang tercatat.
          </p>
        ) : (
          <ul className="mt-2 flex flex-col gap-1.5">
            {history.map((entry) => (
              <li key={entry.id} className="flex gap-2 text-[12px] text-[color:var(--color-fg-muted)]">
                <span className="shrink-0 text-[color:var(--color-fg-subtle)]">
                  {formatDateTime(entry.time)}
                </span>
                <span>{entry.message}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex min-w-0 justify-between gap-3 border-b border-[color:var(--color-border)]/60 py-1">
      <dt className="shrink-0 text-[color:var(--color-fg-subtle)]">{label}</dt>
      <dd className="min-w-0 truncate text-right text-[color:var(--color-fg)]">{value}</dd>
    </div>
  );
}
