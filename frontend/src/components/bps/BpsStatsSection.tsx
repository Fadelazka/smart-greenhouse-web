import { useCallback, useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Sprout,
  Wheat,
  TrendingDown,
  TrendingUp,
  Ruler,
  Lightbulb,
  Users,
  RefreshCw,
} from 'lucide-react';
import { BPS_REFRESH_MS, clearBpsCache, fetchBpsStats } from '@/services/bpsApi';
import { useInView } from '@/hooks/useInView';
import type { BpsMetric, BpsMetricId, BpsResult } from '@/types';
import { cn } from '@/lib/utils';

/**
 * Section "Data Pertanian Indonesia" di beranda (Area 6).
 *
 * Dua keputusan yang perlu dijelaskan:
 *
 * 1. Angka selalu tampil, bahkan tanpa `BPS_API_KEY`. Backend mengembalikan
 *    data acuan lokal dengan `source: 'fallback'` supaya beranda tidak pernah
 *    jadi blok kosong, dan badge di header jujur menuliskan "Cadangan". Ini
 *    jauh lebih baik daripada menyembunyikan section-nya: pengunjung baru
 *    tetap bisa menilai konteks Indonesia-nya, dan pengguna yang memang punya
 *    key melihat bedanya lewat badge itu.
 *
 * 2. Pengambilan data memakai interval, bukan `fetch` di `onMount` saja.
 *    `useInView` dipakai untuk menunda request sampai section benar-benar
 *    terlihat, supaya tab yang langsung di-close tidak pernah memanggil
 *    backend sama sekali.
 *
 * Animasi count-up dihormati lewat `prefers-reduced-motion`: angka langsung
 * ditampilkan tanpa interpolasi.
 */

const ICONS: Record<BpsMetricId, typeof Sprout> = {
  padi: Wheat,
  jagung: Wheat,
  hortikultura: Sprout,
  petaniMilenial: Users,
  luasPanen: Ruler,
  teknologiModern: Lightbulb,
};

/**
 * Warna aksen per metrik.
 *
 * Sengaja memakai palet Area 2, bukan warna BPS di situs resminya, supaya
 * section menyatu dengan halaman dan bukan terlihat ditempel dari luar.
 */
const ACCENT: Record<BpsMetricId, string> = {
  padi: 'text-[color:var(--color-canopy)]',
  jagung: 'text-[color:var(--color-sun)]',
  hortikultura: 'text-[color:var(--color-loam)]',
  petaniMilenial: 'text-[color:var(--color-water)]',
  luasPanen: 'text-[color:var(--color-warmth)]',
  teknologiModern: 'text-[color:var(--color-bloom)]',
};

/** Format angka agar mudah dibaca: ribuan pakai titik, desimal pakai koma. */
function formatValue(value: number): string {
  if (!Number.isFinite(value)) return '-';
  if (Number.isInteger(value)) {
    return value.toLocaleString('id-ID', { maximumFractionDigits: 0 });
  }
  return value.toLocaleString('id-ID', { maximumFractionDigits: 2 });
}

/** Trend: naik hijau, turun oranye, nol netral. Persen selalu bertanda. */
function TrendBadge({ trend }: { trend: number }) {
  if (!Number.isFinite(trend) || trend === 0) {
    return (
      <span className="text-[11px] text-[color:var(--color-fg-subtle)]">tetap</span>
    );
  }

  const up = trend > 0;
  const Icon = up ? TrendingUp : TrendingDown;

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 text-[11px] font-medium',
        up ? 'text-[color:var(--color-canopy)]' : 'text-[color:var(--color-warmth)]',
      )}
    >
      <Icon className="size-3" aria-hidden="true" />
      {up ? '+' : ''}
      {trend.toLocaleString('id-ID', { maximumFractionDigits: 2 })}%
    </span>
  );
}

/**
 * Angka besar yang menghitung naik.
 *
 * `useInView` dari framer-motion dipakai agar animasi hanya berjalan saat
 * kartu benar-benar terlihat. Tanpa itu, count-up selesai sebelum section
 * bergulir ke layar dan pengguna tidak pernah melihat efeknya.
 */
function CountUp({ value, active }: { value: number; active: boolean }) {
  const [shown, setShown] = useState(value);
  const reduced = useMemo(
    () =>
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    [],
  );

  useEffect(() => {
    if (reduced || !active || !Number.isFinite(value)) {
      setShown(value);
      return;
    }

    const from = 0;
    const duration = 900;
    const started = performance.now();
    let frame = 0;

    const step = (now: number) => {
      const t = Math.min((now - started) / duration, 1);
      // easeOutCubic: melambat di akhir, tidak berhenti mendadak.
      const eased = 1 - Math.pow(1 - t, 3);
      setShown(from + (value - from) * eased);
      if (t < 1) frame = requestAnimationFrame(step);
    };

    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [value, active, reduced]);

  return <span className="value-tabular">{formatValue(shown)}</span>;
}

function MetricCard({
  metric,
  index,
  reducedMotion,
}: {
  metric: BpsMetric;
  index: number;
  reducedMotion: boolean;
}) {
  const [cardRef, cardInView] = useInView<HTMLElement>();
  const Icon = ICONS[metric.id] ?? Sprout;

  return (
    <motion.article
      ref={cardRef}
      initial={reducedMotion ? false : { opacity: 0, y: 18 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, delay: reducedMotion ? 0 : index * 0.06 }}
      className="glass flex flex-col gap-3 p-5"
    >
      <div className="flex items-start justify-between gap-3">
        <span
          className={cn(
            'grid size-9 shrink-0 place-items-center rounded-lg bg-[color:var(--color-canopy)]/12',
            ACCENT[metric.id],
          )}
        >
          <Icon className="size-4.5" aria-hidden="true" />
        </span>
        <TrendBadge trend={metric.trend} />
      </div>

      <div>
        <p className="font-[family-name:var(--font-display)] text-[26px] leading-none font-semibold">
          <CountUp value={metric.value} active={cardInView} />
        </p>
        <p className="mt-1 text-[12px] text-[color:var(--color-fg-muted)]">
          {metric.unit}
        </p>
      </div>

      <div className="mt-auto">
        <p className="text-[13px] font-medium">{metric.label}</p>
        <p className="mt-0.5 text-[11px] text-[color:var(--color-fg-subtle)]">
          {metric.note}
        </p>
      </div>
    </motion.article>
  );
}

export function BpsStatsSection() {
  const [result, setResult] = useState<BpsResult | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [sectionRef, sectionInView] = useInView<HTMLElement>();
  const reducedMotion = useMemo(
    () =>
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    [],
  );

  // Muat sekali saat section terlihat, lalu ulang tiap jam.
  useEffect(() => {
    if (!sectionInView) return;

    let cancelled = false;
    let timer = 0;

    const load = async (manual = false) => {
      if (manual) setRefreshing(true);
      const data = await fetchBpsStats();
      if (cancelled) return;
      setResult(data);
      if (manual) setRefreshing(false);
    };

    void load();
    timer = window.setInterval(() => void load(), BPS_REFRESH_MS);

    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [sectionInView]);

  /*
    Tombol "Muat ulang" membuang cache lokal dulu, baru meminta ulang. Tanpa
    membuang cache, `fetchBpsStats` akan langsung mengembalikan cache yang
    masih segar dan tidak pernah menyentuh jaringan, jadi tombolnya jadi
    tidak berguna.
  */
  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    clearBpsCache();
    const data = await fetchBpsStats();
    setResult(data);
    setRefreshing(false);
  }, []);

  const metrics = result?.enabled ? result.data.metrics : [];

  /*
    Badge jujur, tiga kondisi dan masing-masing berbeda:
      Live    data diambil dari BPS
      Cadangan data acuan lokal (tidak ada key atau BPS gagal)
      Lama      cache basi dipakai karena upstream sedang gagal
  */
  const badge = !result?.enabled
    ? null
    : result.stale
      ? { label: 'Lama', tone: 'warning' as const }
      : result.data.source === 'live'
        ? { label: 'Live', tone: 'success' as const }
        : { label: 'Cadangan', tone: 'muted' as const };

  return (
    <section
      ref={sectionRef}
      aria-labelledby="bps-title"
      className="relative w-full max-w-6xl px-5 pb-28 sm:px-8"
    >
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 id="bps-title" className="text-[clamp(22px,3.5vw,32px)]">
            🇮🇩 Data Pertanian Indonesia Terkini
          </h2>
          <p className="mt-2 max-w-2xl text-[14px] text-[color:var(--color-fg-muted)]">
            Sumber: Badan Pusat Statistik (BPS) Republik Indonesia.
            {result?.enabled && ` Rilis ${result.data.period}.`}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {badge && (
            <span
              className={cn(
                'inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[12px]',
                badge.tone === 'success' &&
                  'border-[color:color-mix(in_oklab,var(--color-canopy)_45%,transparent)] text-[color:var(--color-canopy)]',
                badge.tone === 'warning' &&
                  'border-[color:color-mix(in_oklab,var(--color-warmth)_45%,transparent)] text-[color:var(--color-warmth)]',
                badge.tone === 'muted' &&
                  'border-[color:var(--color-border-strong)] text-[color:var(--color-fg-subtle)]',
              )}
            >
              {badge.tone === 'success' && (
                <span className="relative flex size-1.5">
                  <span className="absolute inline-flex size-full animate-ping rounded-full bg-[color:var(--color-canopy)] opacity-70" />
                  <span className="relative inline-flex size-1.5 rounded-full bg-[color:var(--color-canopy)]" />
                </span>
              )}
              {badge.label}
            </span>
          )}

          <button
            type="button"
            onClick={() => void handleRefresh()}
            disabled={refreshing}
            className="inline-flex items-center gap-1.5 rounded-[10px] border border-[color:var(--color-border-strong)] px-3 py-1.5 text-[12px] text-[color:var(--color-fg-muted)] transition-colors hover:bg-[color:var(--color-surface-raised)] disabled:opacity-50"
          >
            <RefreshCw
              className={cn('size-3.5', refreshing && 'animate-spin')}
              aria-hidden="true"
            />
            Muat ulang
          </button>
        </div>
      </div>

      {/*
        Pemuatan memakai skeleton, bukan spinner polos, supaya tinggi section
        tidak melompat saat data datang.
      */}
      {!result ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }, (_, i) => (
            <div key={i} className="skeleton h-[190px] w-full" />
          ))}
        </div>
      ) : metrics.length === 0 ? (
        <p className="glass p-6 text-[13px] text-[color:var(--color-fg-muted)]">
          Data BPS belum dapat dimuat. Coba lagi beberapa saat lagi.
        </p>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {metrics.map((metric, index) => (
            <MetricCard
              key={metric.id}
              metric={metric}
              index={index}
              reducedMotion={reducedMotion}
            />
          ))}
        </div>
      )}

      <p className="mt-6 text-[12px] text-[color:var(--color-fg-subtle)]">
        Angka diperbarui otomatis setiap jam.
        {!result?.enabled && ' Kunci BPS_API_KEY belum diisi, jadi angka ini memakai data acuan.'}
      </p>
    </section>
  );
}
