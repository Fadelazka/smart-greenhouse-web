import { useMemo } from 'react';
import {
  CartesianGrid,
  Line,
  LineChart,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useSensorStore } from '@/store/sensorStore';
import { formatTime } from '@/lib/utils';

/**
 * Seri diagnostics (Free Heap & RSSI) dari telemetry langsung.
 *
 * Backend riwayat tidak menyimpan kolom heap/RSSI per bucket, jadi grafik ini
 * sengaja memakai buffer browser dan diberi label jelas. Perangkat yang tidak
 * mengirim field tersebut menghasilkan celah, bukan angka 0.
 */
export function DiagnosticsChart() {
  const buffer = useSensorStore((s) => s.buffer);

  const data = useMemo(
    () =>
      buffer.map((point) => ({
        time: point.ts,
        freeHeapKb:
          typeof point.freeHeap === 'number' && Number.isFinite(point.freeHeap)
            ? point.freeHeap / 1024
            : null,
        rssiDbm:
          typeof point.rssi === 'number' && Number.isFinite(point.rssi) ? point.rssi : null,
      })),
    [buffer],
  );

  const hasDiagnostics = data.some((row) => row.freeHeapKb !== null || row.rssiDbm !== null);

  return (
    <div className="mt-5 border-t border-[color:var(--color-border)] pt-4">
      <h3 className="text-[14px] font-medium">Free Heap (KB) &amp; Sinyal WiFi (dBm)</h3>
      <p className="mt-1 text-[12px] text-[color:var(--color-fg-muted)]">
        Dari buffer telemetry langsung di peramban. Garis kosong berarti perangkat belum melaporkan metrik tersebut.
      </p>

      {!hasDiagnostics ? (
        <p className="mt-3 rounded-[10px] border border-dashed border-[color:var(--color-border-strong)] p-4 text-[13px] text-[color:var(--color-fg-subtle)]">
          Perangkat belum melaporkan Free Heap atau kekuatan sinyal.
        </p>
      ) : (
        <div className="mt-2 h-[220px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={data} margin={{ top: 10, right: 8, bottom: 4, left: -12 }}>
              <CartesianGrid stroke="rgba(240,253,244,0.07)" vertical={false} />
              <XAxis
                dataKey="time"
                tick={{ fontSize: 11, fill: 'var(--color-fg-subtle)' }}
                tickLine={false}
                tickFormatter={formatTime}
                minTickGap={28}
              />
              <YAxis
                yAxisId="heap"
                hide
                domain={[0, 'auto']}
              />
              <YAxis
                yAxisId="rssi"
                orientation="right"
                domain={[-100, 0]}
                unit=" dBm"
                width={52}
                tick={{ fontSize: 11, fill: 'var(--color-fg-subtle)' }}
                tickLine={false}
                axisLine={false}
              />
              <Tooltip
                contentStyle={{ fontSize: 12 }}
                labelFormatter={(value) => formatTime(String(value))}
                formatter={(value, name) => [
                  typeof value === 'number' ? value.toFixed(1) : '—',
                  name === 'freeHeapKb' ? 'Free Heap (KB)' : 'Sinyal WiFi (dBm)',
                ]}
              />
              <Legend
                verticalAlign="top"
                align="right"
                iconType="circle"
                iconSize={8}
                formatter={(value) => (
                  <span className="text-[12px] text-[color:var(--color-fg-muted)]">
                    {value === 'freeHeapKb' ? 'Free Heap (KB)' : 'Sinyal WiFi (dBm)'}
                  </span>
                )}
              />
              <Line
                yAxisId="heap"
                type="monotone"
                dataKey="freeHeapKb"
                name="freeHeapKb"
                stroke="var(--color-canopy)"
                strokeWidth={2}
                dot={false}
                connectNulls={false}
                isAnimationActive={false}
              />
              <Line
                yAxisId="rssi"
                type="monotone"
                dataKey="rssiDbm"
                name="rssiDbm"
                stroke="var(--color-water)"
                strokeWidth={2}
                dot={false}
                connectNulls={false}
                isAnimationActive={false}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}
