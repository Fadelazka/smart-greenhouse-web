import { useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ChevronDown,
  Gauge,
  LayoutDashboard,
  RotateCcw,
  Settings,
  SlidersHorizontal,
} from 'lucide-react';
import { cn } from '@/lib/utils';

/**
 * Panduan "Cara Menggunakan" - penjelasan singkat tiap fitur.
 *
 * Dipakai akordeon, bukan daftar panjang: user awam tidak butuh membaca
 * semuanya sebelum mulai, tapi tetap bisa menemukan bagian yang sedang
 * dibutuhkannya. Setiap isi ditulis sebagai "apa ini" lalu "kapan dipakai",
 * bukan daftar istilah.
 */

type GuideItem = {
  icon: typeof Gauge;
  title: string;
  summary: string;
  points: string[];
};

const GUIDE: GuideItem[] = [
  {
    icon: LayoutDashboard,
    title: 'Dashboard - melihat kondisi rumah hijau',
    summary: 'Halaman pertama setelah login, tempat semua angka kondisi rumah hijau terlihat.',
    points: [
      'Empat kartu di atas adalah suhu, kelembapan udara, kelembapan tanah, dan kekuatan sinyal WiFi.',
      'Jika angka tidak bergerak, cek di kartu keempat apakah ESP32 masih online.',
      'Grafik "Tren langsung" menunjukkan perubahan beberapa menit terakhir tanpa perlu me-refresh.',
    ],
  },
  {
    icon: SlidersHorizontal,
    title: 'Mode Otomatis dan Manual',
    summary: 'Menentukan siapa yang memutuskan kapan pompa, kipas, dan lampu menyala.',
    points: [
      'Mode Otomatis: ESP32 memutuskan sendiri berdasarkan batas otomatis yang kamu tentukan.',
      'Mode Manual: kamu yang menyalakan dan mematikan perangkat lewat tombol.',
      'Pindah mode cukup satu klik. Efeknya langsung terlihat di kartu mode.',
    ],
  },
  {
    icon: Gauge,
    title: 'Kendali perangkat',
    summary: 'Tiga tombol untuk pompa air, kipas angin, dan lampu grow light.',
    points: [
'Tombol hanya bisa ditekan saat perangkat online - ini normal, bukan error.',
      'Di mode Manual akan muncul konfirmasi sebelum perangkat menyala, supaya tidak ada salah klik.',
      'Pompa air menyala terus selama tombolnya aktif, jadi matikan setelah kebutuhan air terpenuhi.',
    ],
  },
  {
    icon: Activity,
    title: 'Riwayat - data lengkap',
    summary: 'Grafik dan tabel data sensor untuk periode yang lebih panjang.',
    points: [
      'Gunakan untuk melihat pola harian, misalnya kapan suhu mulai naik.',
      'Bisa membandingkan dua periode untuk melihat perbedaan.',
      'Data disimpan di server, jadi tetap ada setelah halaman ditutup.',
    ],
  },
  {
    icon: AlertTriangle,
    title: 'Error dan kondisi perlu perhatian',
    summary: 'Cara membaca peringatan supaya tahu harus melakukan apa.',
    points: [
      'Kuning: nilai mendekati batas, belum berbahaya tapi perlu diawasi.',
      'Merah: nilai keluar dari batas ideal, atau perangkat sedang bermasalah.',
      '"Belum ada data" artinya ESP32 belum pernah mengirim pembacaan - cek kabel dan WiFi.',
      'Notifikasi di pojok layar bisa ditutup, tetapi pesan errornya tetap tersimpan di Log Aktivitas.',
    ],
  },
  {
    icon: Settings,
    title: 'Batas otomatis dan kalibrasi',
    summary: 'Menentukan kapan sistem harus bereaksi.',
    points: [
      'Batas Minimum dan Maksimum dipakai untuk mendeteksi kondisi tidak ideal.',
      'Kalibrasi mengoreksi pembacaan sensor bila angka terasa meleset dari kenyataan.',
      'Perubahan disimpan ke ESP32 dan berlaku sampai diubah lagi.',
    ],
  },
  {
    icon: RotateCcw,
    title: 'Restart perangkat',
    summary: 'Menyalakan ulang ESP32 ketika tidak merespons. Perangkat reset (RAM bersih) dan telemetry terputus sementara, tetapi konfigurasi di EEPROM/Flash tetap tersimpan.',
    points: [
      'Gunakan hanya setelah mencoba cara lain dan tetap tidak berhasil.',
      'Telemetry terputus 10-20 detik selama perangkat boot ulang. Data konfigurasi di EEPROM/Flash tidak dihapus.',
      'Hanya admin yang bisa me-restart perangkat.',
    ],
  },
];

export function PenggunaanGuide() {
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  return (
    <section className="glass flex flex-col gap-3 p-5">
      <div>
        <h2 className="text-[15px] font-medium">Cara Menggunakan</h2>
        <p className="mt-1 text-[13px] text-[color:var(--color-fg-muted)]">
          Penjelasan singkat setiap bagian aplikasi. Buka bagian yang sedang kamu butuhkan.
        </p>
      </div>

      <div className="flex flex-col gap-2">
        {GUIDE.map((item, index) => {
          const open = openIndex === index;
          const Icon = item.icon;

          return (
            <div
              key={item.title}
              className="rounded-[10px] border border-[color:var(--color-border)] transition-colors"
            >
              <h3>
                <button
                  type="button"
                  onClick={() => setOpenIndex(open ? null : index)}
                  aria-expanded={open}
                  aria-controls={`panduan-${index}`}
                  className="flex w-full items-center gap-3 p-3 text-left"
                >
                  <span
                    aria-hidden="true"
                    className="grid size-8 shrink-0 place-items-center rounded-lg"
                    style={{
                      color: 'var(--color-canopy)',
                      backgroundColor: 'color-mix(in oklab, var(--color-canopy) 12%, transparent)',
                    }}
                  >
                    <Icon className="size-4" />
                  </span>

                  <span className="min-w-0 flex-1">
                    <span className="block text-[14px] font-medium text-[color:var(--color-fg)]">
                      {item.title}
                    </span>
                    <span className="mt-0.5 block text-[12px] text-[color:var(--color-fg-subtle)]">
                      {item.summary}
                    </span>
                  </span>

                  <ChevronDown
                    aria-hidden="true"
                    className={cn(
                      'size-4 shrink-0 text-[color:var(--color-fg-subtle)] transition-transform duration-200',
                      open && 'rotate-180',
                    )}
                  />
                </button>
              </h3>

              {open && (
                <div id={`panduan-${index}`} className="border-t border-[color:var(--color-border)] px-3 py-3">
                  <ul className="flex flex-col gap-2">
                    {item.points.map((point) => (
                      <li
                        key={point}
                        className="flex gap-2 text-[13px] leading-relaxed text-[color:var(--color-fg-muted)]"
                      >
                        <span
                          aria-hidden="true"
                          className="mt-[7px] size-1 shrink-0 rounded-full bg-[color:var(--color-canopy)]"
                        />
                        {point}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
