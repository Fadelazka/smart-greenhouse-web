import { useEffect, useRef, useState } from 'react';
import { HARDWARE_PARTS, STATUS_LABEL } from './hardwareData';
import { MAX_ENTRIES, useHardwareLogStore } from '@/store/hardwareLogStore';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { ScrollText } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { HardwareLogEntry, HardwareStatus } from '@/types';

/**
 * Riwayat perubahan status hardware.
 *
 * Tiga keputusan yang perlu diketahui:
 *
 * 1. Log ini lokal di browser, disimpan di Zustand store, bukan diambil dari
 *    backend. Yang dikirim ke backend hanya status `error` lewat
 *    `POST /api/logs/activity` dengan tipe `sensor_error`, supaya halaman Log
 *    di dashboard tidak terisi kejadian ringan. Konsekuensinya, log di sini
 *    hilang saat halaman di-reload, dan `warning` hanya muncul di panel ini.
 *
 * 2. Batasnya 50 entri, dibuang dari yang tertua. Alasannya sama dengan buffer
 *    sparkline: pengguna hanya perlu membaca kejadian terbaru, dan
 *    daftar yang tumbuh tanpa batas akan membuat panel sulit dipindai.
 *
 * 3. Panel punya plafon tinggi (`max-h-[500px]`, turun ke 400px di layar
 *    sempit) dan hanya daftar di dalamnya yang bergulir. Header dan filter
 *    ikut di luar area gulir, jadi keduanya tidak pernah ikut tergeser.
 *
 *    Alasannya langsung: log bisa berisi 50 entri, dan tiap entri punya dua baris
 *    penjelasan panjang dari telemetry. Tanpa plafon, 50 entri itu menambah
 *    tinggi halaman ratusan piksel dan menimpa Dev Mode di bawahnya.
 *
 *    `max-h` hanya berguna kalau pembungkus luarnya flex container dengan
 *    `min-h-0`, kalau tidak `flex-1` di dalam daftar tidak pernah mendapat
 *    tinggi terikat dan daftarnya meluber melewati batas.
 *
 * 4. Auto-scroll ke entri terbaru hanya jalan saat pengguna sedang di posisi
 *    terbaru. Selalu memaksa `scrollTop` ke atas akan merebut kendali scroll
 *    dari orang yang sedang membaca kejadian lama, jadi posisi scroll
 *    dilacak dan entri yang terlewat dihitung untuk indikator "log baru".
 */

/**
 * Plafon tinggi panel.
 *
 * Nilai `max-h` yang dipakai di dua breakpoint: 400px di mobile supaya tidak
 * memakan layar, 500px di layar lebar. Daftar memakai `flex-1` di dalam
 * plafon itu, jadi panel ikut memendek kalau lognya sedikit dan ikut penuh
 * sampai batas atas kalau lognya banyak.
 */
const PANEL_MAX_HEIGHT = 'max-h-[400px] sm:max-h-[500px]';

/**
 * Jarak scroll yang masih dianggap "di posisi terbaru", dalam piksel.
 *
 * Store menaruh entri terbaru di indeks 0, jadi posisi terbaru adalah
 * `scrollTop === 0`. Ambang 24px dipakai supaya `scrollTop` yang sedikit
 * nonzero karena pembulatan perangkat tidak langsung dianggap sedang menggulir.
 */
const NEAR_TOP_SLOP = 24;

/**
 * Batas panjang area daftar yang bisa digulir.
 *
 * `min-h-72` memberi tinggi minimum yang berguna saat log masih sedikit, dan
 * `flex-1` membuatnya ikut mengisi sisa tinggi panel sampai plafon `max-h`.
 * `min-h-0` wajib ada berdampingan dengan `flex-1`: tanpa itu item flex tidak
 * pernah boleh menyusut lebih kecil dari isinya, jadi `overflow-y-auto` tidak
 * pernah aktif dan daftar tetap meluber.
 *
 * `min-h-72` (= 288px) menjaga daftar tetap punya tinggi berguna kalau lognya
 * masih sedikit, sehingga panel tidak ikut menyusut jadi gepeng.
 */
const LIST_HEIGHT = 'scroll-thin min-h-0 flex-1 overflow-y-auto';

/** Varian Badge per status tujuan, dipakai bersama oleh badge dan filter. */
const BADGE_VARIANT: Record<HardwareStatus, 'success' | 'warning' | 'destructive'> = {
  normal: 'success',
  warning: 'warning',
  error: 'destructive',
};

const STATUS_LABEL_ID: Record<HardwareStatus, string> = {
  normal: STATUS_LABEL.normal,
  warning: STATUS_LABEL.warning,
  error: STATUS_LABEL.error,
};

/** Pilihan filter. `all` berarti tidak memfilter apa pun. */
type Filter = 'all' | HardwareStatus;

const FILTERS: Array<{ value: Filter; label: string }> = [
  { value: 'all', label: 'Semua' },
  { value: 'normal', label: STATUS_LABEL.normal },
  { value: 'warning', label: STATUS_LABEL.warning },
  { value: 'error', label: STATUS_LABEL.error },
];

export function HardwareLogPanel() {
  const entries = useHardwareLogStore((s) => s.entries);
  const clear = useHardwareLogStore((s) => s.clear);
  const [filter, setFilter] = useState<Filter>('all');

  const listRef = useRef<HTMLUListElement | null>(null);
  const [atTop, setAtTop] = useState(true);
  const [missedCount, setMissedCount] = useState(0);

  const visible = filter === 'all' ? entries : entries.filter((e) => e.to === filter);
  const hiddenCount = entries.length - visible.length;

  /**
   * Auto-scroll hanya jalan kalau pengguna sedang di posisi terbaru.
   *
   * Store menaruh entri baru di indeks 0, jadi "terbaru" ada di atas. Kalau
   * pengguna sedang menggulir ke bawah untuk membaca kejadian lama, memaksa
   * `scrollTop` ke 0 akan merebut kendali scroll dan membuat mereka kehilangan
   * tempat. Karena itu posisi scroll dicatat di `atTop`, dan hanya saat
   * `atTop` benar-benar true daftar yang digulir ke atas.
   */
  const handleScroll = () => {
    const el = listRef.current;
    if (!el) return;
    const nearTop = el.scrollTop <= NEAR_TOP_SLOP;
    setAtTop(nearTop);
    if (nearTop) setMissedCount(0);
  };

  /*
    Efek ini menutupi sumber "entri baru": `entries.length` naik setiap kali
    store push. Dipakai panjang, bukan isi array, supaya perubahan isi array
    lain tidak memicu. `atTop` sengaja tidak ada di dependensi - kalau
    berubah, daftar akan melompat ke atas tepat saat pengguna sedang menggulir.
  */
  useEffect(() => {
    /*
      `clear()` membuat `entries.length` turun ke 0. Itu bukan "entri baru",
      jadi penghitung harus dinolkan, bukan ditambah.
    */
    if (entries.length === 0) {
      setMissedCount(0);
      return;
    }

    if (!atTop) {
      setMissedCount((n) => n + 1);
      return;
    }
    const el = listRef.current;
    if (el) el.scrollTop = 0;
  }, [entries.length]);

  /* Klik "log baru" mengembalikan daftar ke entri terbaru. */
  const jumpToNewest = () => {
    const el = listRef.current;
    if (el) el.scrollTop = 0;
    setAtTop(true);
    setMissedCount(0);
  };

  return (
    <div
      className={cn(
        'flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-border bg-card/70',
        PANEL_MAX_HEIGHT,
      )}
    >
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-border px-4 py-3">
        <div className="flex items-baseline gap-2">
          <h3 className="text-[13px] font-semibold text-foreground">Log Hardware</h3>
          <span className="font-[family-name:var(--font-mono)] text-[11px] text-fg-subtle">
            {entries.length}/{MAX_ENTRIES}
          </span>
        </div>
        <Button variant="ghost" size="sm" onClick={clear} disabled={entries.length === 0}>
          Bersihkan
        </Button>
      </div>

      {/*
        Filter memakai `aria-pressed`, bukan radio input tersembunyi.
        Tombol radio asli akan bisa difokus tanpa bisa diaktifkan, yang
        membingungkan pembaca layar.
      */}
      <div
        role="group"
        aria-label="Filter log berdasarkan status tujuan"
        className="flex shrink-0 gap-1 border-b border-border/60 px-4 py-2"
      >
        {FILTERS.map((option) => {
          const isOn = filter === option.value;
          return (
            <button
              key={option.value}
              type="button"
              aria-pressed={isOn}
              onClick={() => setFilter(option.value)}
              className={cn(
                'rounded-md border px-2 py-0.5 text-[11px] transition-colors',
                isOn
                  ? 'border-primary bg-primary/15 text-primary'
                  : 'border-transparent text-muted-foreground hover:bg-accent hover:text-foreground',
              )}
            >
              {option.label}
            </button>
          );
        })}
        {hiddenCount > 0 && (
          <span className="ml-auto self-center font-[family-name:var(--font-mono)] text-[10px] text-fg-subtle">
            {hiddenCount} disembunyikan
          </span>
        )}
      </div>

      {/*
        Indikator entri baru. Hanya dirender saat pengguna sedang menggulir
        menjauhi posisi terbaru, jadi tidak pernah menutupi daftar yang sedang
        dibaca. Tombolnya sekaligus satu-satunya cara "tidak menggulir otomatis"
        bisa dipatikan setelah selesai.
      */}
      {missedCount > 0 && (
        <div className="flex shrink-0 justify-center border-b border-border/60 px-4 py-1.5">
          <button
            type="button"
            onClick={jumpToNewest}
            className="rounded-full bg-primary/10 px-3 py-1 font-[family-name:var(--font-mono)] text-[11px] text-primary transition-colors hover:bg-primary/20"
          >
            {missedCount} log baru - ke atas
          </button>
        </div>
      )}

      {/*
        Dua kondisi kosong memakai wrapper yang sama supaya panel tetap setinggi
        plafonnya, tidak ikut menyusut jadi seukuran teks. Ikon `ScrollText`
        ditambahkan supaya pesan kosong terbaca sebagai kondisi, bukan teks
        yatim di panel besar.
      */}
      {entries.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-2 px-6 py-8 text-center">
          <ScrollText className="size-6 text-fg-subtle" aria-hidden="true" />
          <p className="max-w-[28rem] text-[13px] leading-relaxed text-muted-foreground">
            Belum ada perubahan status. Log terisi otomatis saat komponen berpindah dari normal ke
            peringatan atau error.
          </p>
        </div>
      ) : visible.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-2 px-6 py-8 text-center">
          <ScrollText className="size-6 text-fg-subtle" aria-hidden="true" />
          <p className="max-w-[28rem] text-[13px] leading-relaxed text-muted-foreground">
            Tidak ada entri dengan status {STATUS_LABEL_ID[filter as HardwareStatus]}.
          </p>
        </div>
      ) : (
        <ul ref={listRef} onScroll={handleScroll} className={LIST_HEIGHT}>
          {visible.map((entry) => (
            <LogRow key={entry.id} entry={entry} />
          ))}
        </ul>
      )}
    </div>
  );
}

/**
 * Satu entri log.
 *
 * Dibagi dua baris dengan peran yang jelas: baris atas untuk identifikasi
 * (komponen, badge status tujuan, waktu), baris bawah untuk penjelasan.
 * Pemisahan ini yang mencegah teks antar-entri saling tindih.
 */
function LogRow({ entry }: { entry: HardwareLogEntry }) {
  const part = HARDWARE_PARTS[entry.component];

  return (
    <li className="border-b border-border/60 px-4 py-2.5 last:border-b-0">
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <span className="truncate text-[13px] font-medium text-foreground">{part.shortName}</span>
          <Badge variant={BADGE_VARIANT[entry.to]} className="shrink-0 px-1.5 py-0 text-[10px]">
            {STATUS_LABEL_ID[entry.to]}
          </Badge>
          {entry.from !== entry.to && (
            <span className="shrink-0 font-[family-name:var(--font-mono)] text-[10px] text-fg-subtle">
              dari {STATUS_LABEL_ID[entry.from]}
            </span>
          )}
        </div>
        <span className="shrink-0 font-[family-name:var(--font-mono)] text-[11px] text-fg-subtle">
          {formatTime(entry.at)}
        </span>
      </div>

      {/*
        `break-words` wajib: `reason` berisi kalimat dari telemetry yang
        panjangnya tidak terkendali. Tanpa itu, satu kalimat tanpa spasi cukup
        untuk membuat seluruh panel melebar.
      */}
      <p className="mt-1 text-[12px] leading-relaxed break-words text-muted-foreground">
        {entry.reason}
      </p>

      {entry.source === 'simulation' && (
        <span className="mt-1 inline-block font-[family-name:var(--font-mono)] text-[10px] text-warning">
          dari Dev Mode
        </span>
      )}
    </li>
  );
}

/** Jam lokal, format 24 jam tanpa detik agar tidak mendominasi baris. */
function formatTime(at: number): string {
  return new Date(at).toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
}
