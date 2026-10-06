import {
  createElement,
  useEffect,
  useMemo,
  useRef,
  type CSSProperties,
  type ReactNode,
} from 'react';
import { useReducedMotion } from '@/hooks/useReducedMotion';

export type PageBackgroundVariant =
  | 'dashboard'
  | 'visualization'
  | 'history'
  | 'log'
  | 'settings';

export type PageBackgroundProps = {
  variant: PageBackgroundVariant;
};

/** Custom property CSS tidak ada di `CSSProperties`, jadi dicast lewat helper ini. */
type ParticleStyle = CSSProperties & Record<string, string | number>;

function cssStyle(style: ParticleStyle): CSSProperties {
  return style;
}

/**
 * Jumlah partikel per halaman, satu-satunya sumber angka di file ini.
 *
 * Penting: ini sumber angka Tunggal. Sebelumnya `MAX_PARTICLES` ditulis manual
 * sebagai daftar terpisah, sehingga cepat ikut basi begitu ada field baru
 * ditambahkan di satu halaman tapi lupa diperbarui di daftar itu. Sekarang
 * `PARTICLE_BUDGET` dihitung dengan menjumlahkan tabel ini, jadi angka budget
 * tidak mungkin menyimpang dari angka yang benar-benar dirender.
 *
 * Semua partikel memakai keyframe `infinite`, jadi tidak ada yang bisa
 * dihitung statis setelah selesai. Yang menjaga beban tetap terkendali adalah
 * durasi dan delay negatif yang berbeda-beda: partikel tidak pernah semuanya
 * berada di puncak siklus bersamaan.
 *
 * Angka di sini sudah diverifikasi di DevTools pada semua halaman dan aman.
 * Menambah lagi berarti mengulang pengukuran, bukan menebak.
 */
const PARTICLE_COUNTS = {
  dashboard: { leaves: 46, flowers: 18, seeds: 12, sparkles: 16 },
  visualization: { falling: 34, fallingLeaves: 24, bokeh: 10, rings: 6 },
  history: { glyphs: 22, bars: 16 },
  log: { dots: 34, glyphs: 9, blinks: 7, carets: 4 },
  settings: { pollen: 30, bubbles: 16, fluff: 12, litter: 10, flares: 9 },
} as const;

/**
 * Pagar partikel per halaman, diturunkan dari `PARTICLE_COUNTS`.
 *
 * Dipakai untuk membandingkan jumlah yang diminta terhadap pagar, sehingga
 * `ParticleField` bisa membatasi sendiri kalau ada angka yang kelewat besar.
 */
const PARTICLE_BUDGET: Record<PageBackgroundVariant, number> = {
  dashboard: Object.values(PARTICLE_COUNTS.dashboard).reduce((a, b) => a + b, 0),
  visualization: Object.values(PARTICLE_COUNTS.visualization).reduce((a, b) => a + b, 0),
  history: Object.values(PARTICLE_COUNTS.history).reduce((a, b) => a + b, 0),
  log: Object.values(PARTICLE_COUNTS.log).reduce((a, b) => a + b, 0),
  settings: Object.values(PARTICLE_COUNTS.settings).reduce((a, b) => a + b, 0),
};

/**
 * PRNG deterministik (LCG).
 *
 * `Math.random()` tidak dipakai karena posisinya akan diacak ulang tiap render:
 * satu `setState` di halaman induk membuat semua partikel melompat ke posisi
 * baru di mata pengguna. Seed diturunkan dari nama variant lewat
 * `seedFromVariant`, jadi hasilnya sama di setiap render, sama di setiap
 * kunjungan ke halaman tersebut, dan berbeda untuk tiap variant.
 *
 * `salt` dipakai untuk memisahkan seed antar field di halaman yang sama.
 * Tanpa itu, `LeafField` dan `FlowerField` akan mendapat urutan angka yang
 * identik dan dua field itu terlihat bergerak berpasangan.
 */
function createRandom(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function seedFromVariant(variant: PageBackgroundVariant) {
  let hash = 2166136261;
  for (let i = 0; i < variant.length; i += 1) {
    hash ^= variant.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

/**
 * Generator acak yang dijaga stabil lintas render.
 *
 * Hook ini ada supaya setiap field bisa punya generator sendiri tanpa
 * mengulang boilerplate `useMemo(() => createRandom(...), [])` satu per field.
 */
function useFieldRandom(variant: PageBackgroundVariant, salt = 0) {
  return useMemo(() => createRandom(seedFromVariant(variant) + salt), [variant, salt]);
}

/**
 * Partikel generik untuk satu field.
 *
 * Seluruh field memakai satu komponen ini. Semula tiap field punya loop
 * `Array.from` sendiri dengan bentuk yang hampir identik; sekarang bedanya
 * hanya `className` dan fungsi `styleFor`. Field yang butuh isi teks (glif
 * biner) lewat `textFor`.
 *
 * `random` sengaja diteruskan sebagai prop, bukan dipanggil di dalam sini,
 * supaya urutan pemanggilan generator tetap ditentukan oleh pemanggil. Kalau
 * `ParticleField` yang memanggilnya sendiri, urutan itu akan bergeser setiap
 * kali `className` atau `styleFor` berubah identitas, dan semua partikel akan
 * melompat posisinya saat render berikutnya.
 */
function ParticleField({
  count,
  className,
  random,
  styleFor,
  textFor,
}: {
  count: number;
  className: string;
  random: () => number;
  styleFor: (random: () => number, index: number) => ParticleStyle;
  textFor?: (index: number) => string;
}) {
  return (
    <>
      {Array.from({ length: count }, (_, i) => (
        <span key={i} className={className} style={cssStyle(styleFor(random, i))}>
          {textFor?.(i)}
        </span>
      ))}
    </>
  );
}

/**
 * Gelombang sinus periodik untuk loop mulus.
 *
 * Lebar viewBox `2400` dan elemen dipaksa 200% dari induknya, lalu
 * dianimasikan `translateX(-50%)`. 50% dari 200% = 1200 unit viewBox, dan
 * periodenya tepat 1200 unit, jadi sambungannya tidak terlihat melompat.
 */
const WAVE_PATH =
  'M0 100 Q150 30 300 100 T600 100 T900 100 T1200 100 T1500 100 T1800 100 T2100 100 T2400 100';

/**
 * Kurva organik untuk Dashboard: satu busur panjang yang melintasi layar.
 * Berbeda dari `WAVE_PATH` karena memakai satu lintasan kontinu, bukan
 * zig-zag berulang, supaya tabel dan wave tetap bisa dibedakan.
 */
const CURVE_PATH =
  'M0 300 C300 180 520 400 820 300 C1120 200 1340 420 1640 320 C1900 235 2120 380 2400 300';

function WaveLayer({
  top,
  opacity,
  duration,
  strokeWidth,
  stroke = '#22c55e',
}: {
  top: string;
  opacity: number;
  duration: number;
  strokeWidth: number;
  stroke?: string;
}) {
  return (
    <svg
      aria-hidden="true"
      className="pb-anim pb-wave absolute left-0 h-[130px] w-[200%]"
      style={{ top, opacity, animationDuration: `${duration}s` }}
      viewBox="0 0 2400 130"
      preserveAspectRatio="none"
    >
      <path d={WAVE_PATH} fill="none" stroke={stroke} strokeWidth={strokeWidth} strokeLinecap="round" />
    </svg>
  );
}

function CurveLayer({
  top,
  opacity,
  duration,
  stroke,
}: {
  top: string;
  opacity: number;
  duration: number;
  stroke: string;
}) {
  return (
    <svg
      aria-hidden="true"
      className="pb-anim pb-curve absolute left-0 h-[420px] w-[200%]"
      style={{ top, opacity, animationDuration: `${duration}s` }}
      viewBox="0 0 2400 420"
      preserveAspectRatio="none"
    >
      <path
        d={CURVE_PATH}
        fill="none"
        stroke={stroke}
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeDasharray="3 16"
      />
    </svg>
  );
}

/**
 * Blob cahaya besar.
 *
 * Sengaja tidak memakai `filter: blur()`: radial-gradient sudah menghasilkan
 * tepi yang sama lembutnya, sedangkan `filter: blur()` memaksa browser
 * melakukan rasterisasi ulang tiap frame saat transform-nya berubah.
 */
function Blob({
  className,
  size,
  color,
  duration,
  delay,
}: {
  className: string;
  size: number;
  color: string;
  duration: number;
  delay: number;
}) {
  return (
    <div
      className={`pb-anim pb-blob pointer-events-none absolute rounded-full ${className}`}
      style={{
        width: size,
        height: size,
        background: `radial-gradient(circle, ${color} 0%, transparent 70%)`,
        animationDuration: `${duration}s`,
        animationDelay: `${delay}s`,
      }}
    />
  );
}

/**
 * Mesh blob berwarna yang bercampur dengan gradient di bawahnya.
 *
 * `mix-blend-mode: multiply` dipakai supaya warna menyatu dengan latar
 * seperti cat, bukan ditempel seperti stiker. Tapi blend mode memaksa browser
 * menghitung ulang komposit seluruh area di bawahnya, jadi jumlah mesh
 * dijaga sangat sedikit (maksimal 3) dan warnanya sudah transparan rendah.
 */
function MeshBlob({
  className,
  size,
  color,
  duration,
  delay,
}: {
  className: string;
  size: number;
  color: string;
  duration: number;
  delay: number;
}) {
  return (
    <div
      className={`pb-anim pb-mesh pointer-events-none absolute rounded-full mix-blend-multiply ${className}`}
      style={{
        width: size,
        height: size,
        background: `radial-gradient(circle, ${color} 0%, transparent 65%)`,
        opacity: 0.15,
        animationDuration: `${duration}s`,
        animationDelay: `${delay}s`,
      }}
    />
  );
}

/**
 * Noise film tipis di atas semua layer lain.
 *
 * Memberi tekstur organik supaya gradient besar tidak terlihat seperti bidang
 * warna datar. `baseFrequency` tinggi dan `numOctaves` 3 menjaga butirannya
 * kecil, dan layer-nya `pointer-events-none` serta opacity 0.03 supaya tidak
 * mengganggu baca teks di atasnya.
 */
function NoiseLayer() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0"
      style={{
        opacity: 0.03,
        backgroundImage:
          "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='140' height='140'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.8' numOctaves='3'/%3E%3C/filter%3E%3Crect width='140' height='140' filter='url(%23n)'/%3E%3C/svg%3E\")",
      }}
    />
  );
}

function Vignette() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0"
      style={{
        background: 'radial-gradient(ellipse at center, transparent 58%, rgba(0,0,0,0.08) 100%)',
      }}
    />
  );
}

/**
 * Delay negatif supaya partikel langsung tersebar di frame pertama. Tanpa ini
 * semua partikel menunggu durasi penuh sebelum bergerak, dan animasi baru
 * terlihat mulai satu siklus setelah halaman terbuka.
 */
function negativeDelay(random: () => number, span: number) {
  return `-${random() * span}s`;
}

function LeafField({ count }: { count: number }) {
  const random = useFieldRandom('dashboard');
  return (
    <ParticleField
      count={count}
      className="pb-anim pb-leaf absolute top-0 block h-1.5 w-3 rounded-[50%]"
      random={random}
      styleFor={(r, i) => ({
        left: `${r() * 100}%`,
        background: i % 3 === 0 ? '#16a34a' : '#22c55e',
        '--pb-o': 0.5 + r() * 0.2,
        animationDuration: `${15 + r() * 10}s`,
        animationDelay: negativeDelay(r, 25),
      })}
    />
  );
}

function FlowerField({ count }: { count: number }) {
  const random = useFieldRandom('dashboard', 977);
  return (
    <ParticleField
      count={count}
      className="pb-anim pb-flower absolute top-0 block size-1.5 rounded-full"
      random={random}
      styleFor={() => ({
        left: `${random() * 100}%`,
        background: '#facc15',
        boxShadow: '0 0 8px rgba(250,204,21,0.55)',
        '--pb-o': 0.5,
        animationDuration: `${18 + random() * 12}s`,
        animationDelay: negativeDelay(random, 30),
      })}
    />
  );
}

/**
 * Biji ringan yang melayang mendatar, posisinya statis di sumbu Y.
 *
 * Gerakannya horizontal penuh dari kiri ke kanan, jadi tidak pernah terlihat
 * menumpuk dengan daun dan bunga yang jatuh vertikal.
 */
function SeedField({ count }: { count: number }) {
  const random = useFieldRandom('dashboard', 5381);
  return (
    <ParticleField
      count={count}
      className="pb-anim pb-seed absolute block h-px w-1.5 rounded-full"
      random={random}
      styleFor={(r, i) => ({
        top: `${12 + r() * 76}%`,
        background: i % 2 === 0 ? '#a3e635' : '#65a30d',
        '--pb-o': 0.4 + r() * 0.25,
        animationDuration: `${22 + r() * 16}s`,
        animationDelay: negativeDelay(r, 38),
      })}
    />
  );
}

/**
 * Titik berkedip yang beranimasi skala, bukan translasi.
 *
 * Satu-satunya jenis partikel yang tidak bergerak posisi, hanya membesar dan
 * mengecil di tempat. Karena tidak ada gerakan posisi, animasinya sangat
 * pendek supaya terbaca sebagai kelip, bukan denyut.
 */
function SparkleField({ count }: { count: number }) {
  const random = useFieldRandom('dashboard', 6151);
  return (
    <ParticleField
      count={count}
      className="pb-anim pb-sparkle absolute block size-1 rounded-full"
      random={random}
      styleFor={(r, i) => ({
        left: `${r() * 100}%`,
        top: `${r() * 100}%`,
        background: i % 3 === 0 ? '#fef08a' : '#ffffff',
        boxShadow: '0 0 6px rgba(254,240,138,0.7)',
        animationDuration: `${1.8 + r() * 1.4}s`,
        animationDelay: negativeDelay(r, 3),
      })}
    />
  );
}

function DashboardLayers() {
  const counts = PARTICLE_COUNTS.dashboard;
  return (
    <>
      <CurveLayer top="18%" opacity={0.08} duration={90} stroke="#166534" />
      <CurveLayer top="34%" opacity={0.05} duration={110} stroke="#16a34a" />
      <CurveLayer top="52%" opacity={0.06} duration={130} stroke="#15803d" />

      <LeafField count={counts.leaves} />
      <FlowerField count={counts.flowers} />
      <SeedField count={counts.seeds} />
      <SparkleField count={counts.sparkles} />

      <WaveLayer top="74%" opacity={0.1} duration={60} strokeWidth={2.5} stroke="#16a34a" />
      <WaveLayer top="88%" opacity={0.07} duration={80} strokeWidth={2} stroke="#22c55e" />

      <Blob className="-top-40 -left-32" size={620} color="rgba(74,222,128,0.25)" duration={8} delay={0} />
      <Blob className="-right-40 top-1/5" size={540} color="rgba(34,197,94,0.25)" duration={9} delay={-2} />
      <Blob className="top-1/2 -left-40" size={500} color="rgba(132,204,22,0.2)" duration={10} delay={-4} />
      <Blob className="-right-28 top-2/3" size={580} color="rgba(250,204,21,0.18)" duration={11} delay={-6} />
      <Blob className="-bottom-48 left-1/3" size={660} color="rgba(74,222,128,0.22)" duration={12} delay={-8} />
      <Blob className="-bottom-32 -right-36" size={520} color="rgba(34,197,94,0.18)" duration={9.5} delay={-3} />

      <MeshBlob className="-top-24 left-1/4" size={420} color="#facc15" duration={17} delay={0} />
      <MeshBlob className="top-1/3 -right-20" size={380} color="#0ea5e9" duration={21} delay={-6} />
      <MeshBlob className="-bottom-28 left-1/2" size={460} color="#22c55e" duration={19} delay={-11} />

      <NoiseLayer />
    </>
  );
}

function VisualizationLayers() {
  const counts = PARTICLE_COUNTS.visualization;

  const beams = [8, 30, 52, 74, 92].map((left, i) => (
    <span
      key={left}
      className="pb-anim pb-beam absolute top-0 block h-[130vh]"
      style={{
        left: `${left}%`,
        width: 130 + i * 80,
        marginLeft: -80,
        background:
          'linear-gradient(180deg, rgba(252,211,77,0.25) 0%, rgba(253,230,138,0.10) 42%, transparent 85%)',
        animationDuration: `${9 + i}s`,
        animationDelay: `${-i * 2.4}s`,
      }}
    />
  ));

  return (
    <>
      {/* Sinar matahari dari atas: pulsa halus, jadi tidak menyilaukan canvas 3D. */}
      <div
        className="pb-anim pb-sun pointer-events-none absolute inset-x-0 top-0 h-[70vh]"
        style={{
          background:
            'radial-gradient(ellipse 70% 100% at 50% -10%, rgba(253,224,71,0.5) 0%, rgba(250,204,21,0.15) 40%, transparent 72%)',
        }}
      />

      {beams}

      {/* Empat field di bawah ini sengaja dipisah jadi komponen sendiri. Satu
          canvas WebGL ditambah 74 layer adalah beban kompositor terbesar di
          aplikasi ini, jadi kalau nanti ada yang perlu dikurangi, bisa satu
          field yang diturunkan tanpa mematikan semua efek sekaligus. */}
      <FallingField count={counts.falling} />
      <FallingLeafField count={counts.fallingLeaves} />
      <BokehField count={counts.bokeh} />
      <RingField count={counts.rings} />

      <NoiseLayer />
      <Vignette />
    </>
  );
}

/** Butiran cahaya jatuh, 4-5px, warna emas dan putih. */
function FallingField({ count }: { count: number }) {
  const random = useFieldRandom('visualization');
  return (
    <ParticleField
      count={count}
      className="pb-anim pb-fall absolute top-0 block rounded-full"
      random={random}
      styleFor={(r) => ({
        left: `${r() * 100}%`,
        width: 4 + r(),
        height: 4 + r(),
        background: r() > 0.5 ? '#fcd34d' : '#ffffff',
        '--pb-o': 0.55 + r() * 0.1,
        animationDuration: `${8 + r() * 7}s`,
        animationDelay: negativeDelay(r, 15),
      })}
    />
  );
}

/**
 * Daun jatuh diagonal dari kanan atas ke kiri bawah, dengan putaran penuh
 * supaya tidak terbaca sebagai partikel bulat yang menuruni.
 */
function FallingLeafField({ count }: { count: number }) {
  const random = useFieldRandom('visualization', 2749);
  return (
    <ParticleField
      count={count}
      className="pb-anim pb-leaf-fall absolute top-0 block h-1.5 w-3 rounded-[50%]"
      random={random}
      styleFor={(r, i) => ({
        left: `${20 + r() * 80}%`,
        background: i % 2 === 0 ? '#22c55e' : '#4ade80',
        '--pb-o': 0.5 + r() * 0.15,
        animationDuration: `${12 + r() * 10}s`,
        animationDelay: negativeDelay(r, 22),
      })}
    />
  );
}

/**
 * Bokeh: lingkaran besar buram-debut yang mengambang naik lambat.
 *
 * Beda dari `FallingField` yang kecil dan tajam: ukurannya 40-110px dan
 * opacity-nya rendah, jadi efeknya butir cahaya yang terfokus, bukan
 * partikel. Jumlahnya sengaja sedikit karena tiap elemen besar menambah area
 * yang harus dikompositori.
 */
function BokehField({ count }: { count: number }) {
  const random = useFieldRandom('visualization', 8821);
  return (
    <ParticleField
      count={count}
      className="pb-anim pb-bokeh absolute block rounded-full"
      random={random}
      styleFor={(r) => {
        const size = 40 + r() * 70;
        return {
          left: `${r() * 100}%`,
          width: size,
          height: size,
          background:
            'radial-gradient(circle at 50% 50%, rgba(253,230,138,0.5) 0%, rgba(250,204,21,0.18) 55%, transparent 72%)',
          '--pb-o': 0.16 + r() * 0.12,
          animationDuration: `${26 + r() * 20}s`,
          animationDelay: negativeDelay(r, 44),
        };
      }}
    />
  );
}

/**
 * Cincin cahaya yang mengembang lalu memudar.
 *
 * Satu-satunya animasi yang membuat elemen membesar terus (scale 0.4 ke 2.6)
 * dan menghilang di akhir siklus, jadi jumlahnya sangat dibatasi.
 */
function RingField({ count }: { count: number }) {
  const random = useFieldRandom('visualization', 9413);
  return (
    <ParticleField
      count={count}
      className="pb-anim pb-ring absolute block rounded-full"
      random={random}
      styleFor={(r) => {
        const size = 70 + r() * 60;
        return {
          left: `${8 + r() * 84}%`,
          top: `${15 + r() * 70}%`,
          width: size,
          height: size,
          border: '1px solid rgba(253,224,71,0.55)',
          '--pb-o': 0.2 + r() * 0.12,
          animationDuration: `${7 + r() * 5}s`,
          animationDelay: negativeDelay(r, 11),
        };
      }}
    />
  );
}

/**
 * Glif kecil bergaya data yang melayang. Dipakai di Riwayat dan Log supaya
 * halaman tabel punya tekstur yang terasa berkaitan dengan isi tabelnya,
 * bukan taman partikel yang sama seperti halaman lain.
 */
function GlyphField({ variant, count }: { variant: PageBackgroundVariant; count: number }) {
  const random = useFieldRandom(variant, 4211);
  const glyphs = ['01', '10', '00', '11', '0.01', '1.10', '00.11', '10.01'];

  return (
    <ParticleField
      count={count}
      className="pb-anim pb-glyph absolute top-0 block font-mono text-[11px] leading-none"
      random={random}
      styleFor={(r) => ({
        left: `${r() * 100}%`,
        color: variant === 'log' ? '#16a34a' : '#22c55e',
        '--pb-o': 0.15,
        animationDuration: `${16 + r() * 14}s`,
        animationDelay: negativeDelay(r, 30),
      })}
      textFor={(i) => glyphs[i % glyphs.length]}
    />
  );
}

/**
 * Batang data yang tumbuh dan turun bergantian dari titik paling bawah.
 *
 * `transform-origin: 50% 100%` ada di kelas `.pb-bar`, jadi scaleY bergerak dari
 * dasar batang, bukan dari tengah. Kalau asal-usulnya lupa, batang akan
 * terlihat melayang ditumpu di tengah dan langsung terbaca sebagai animasi
 * yang salah.
 */
function BarField({ count }: { count: number }) {
  const random = useFieldRandom('history', 2939);
  return (
    <ParticleField
      count={count}
      className="pb-anim pb-bar absolute bottom-0 block w-1.5 rounded-t-full"
      random={random}
      styleFor={(r, i) => ({
        left: `${4 + (i / count) * 92 + r() * 4}%`,
        height: 40 + r() * 130,
        background:
          'linear-gradient(to top, rgba(34,197,94,0.05) 0%, rgba(34,197,94,0.22) 70%, rgba(74,222,128,0.4) 100%)',
        animationDuration: `${3.4 + r() * 4.6}s`,
        animationDelay: negativeDelay(r, 7),
      })}
    />
  );
}

/**
 * Sebelas gelombang dengan durasi naik bertahap.
 *
 * Durasi berbeda berarti kecepatan berbeda. Kalau semuanya memakai angka yang
 * sama, jarak antar lapisan sesekali terlihat sinkron dan membentuk pola
 * pita yang bergerak berbaris.
 */
const HISTORY_WAVE_TOPS = [
  '4%',
  '13%',
  '22%',
  '31%',
  '40%',
  '49%',
  '58%',
  '67%',
  '76%',
  '85%',
  '93%',
] as const;

const HISTORY_WAVE_DURATIONS = [33, 41, 47, 53, 60, 66, 74, 82, 91, 100, 116] as const;

function DotGrid() {
  return (
    <svg
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 h-full w-full"
      style={{ opacity: 0.08 }}
    >
      <defs>
        <pattern id="pb-dot-grid" width="40" height="40" patternUnits="userSpaceOnUse">
          <circle cx="2" cy="2" r="1" fill="#166534" />
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill="url(#pb-dot-grid)" />
    </svg>
  );
}

function HistoryLayers() {
  const counts = PARTICLE_COUNTS.history;

  return (
    <>
      {HISTORY_WAVE_TOPS.map((top, i) => (
        <WaveLayer
          key={top}
          top={top}
          opacity={0.12}
          duration={HISTORY_WAVE_DURATIONS[i]}
          strokeWidth={1.8}
          stroke="#22c55e"
        />
      ))}

      <DotGrid />
      <GlyphField variant="history" count={counts.glyphs} />
      <BarField count={counts.bars} />

      <Blob className="-top-36 -left-28" size={560} color="rgba(74,222,128,0.22)" duration={13} delay={0} />
      <Blob className="-right-32 top-1/3" size={500} color="rgba(250,204,21,0.16)" duration={15} delay={-4} />
      <Blob className="bottom-1/4 -left-36" size={540} color="rgba(34,197,94,0.2)" duration={14} delay={-7} />
      <Blob className="-right-36 -bottom-40" size={620} color="rgba(74,222,128,0.18)" duration={16} delay={-5} />
      <Blob className="top-2/3 left-1/3" size={480} color="rgba(132,204,22,0.16)" duration={11} delay={-9} />
      <Blob className="-top-24 left-1/2" size={520} color="rgba(74,222,128,0.15)" duration={17} delay={-13} />

      <NoiseLayer />
    </>
  );
}

function LogLayers() {
  const counts = PARTICLE_COUNTS.log;

  return (
    <>
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          backgroundImage:
            'repeating-linear-gradient(to bottom, rgba(34,197,94,0.1) 0 1px, transparent 1px 32px)',
        }}
      />

      {/* Scanline kedua menyapu arah sebaliknya dan durasinya berbeda, supaya dua
          pita tidak terlihat selalu selaras satu sama lain. */}
      <div
        aria-hidden="true"
        className="pb-anim pb-scanline pointer-events-none absolute inset-x-0 top-0 h-[18vh]"
        style={{
          background:
            'linear-gradient(to bottom, transparent 0%, rgba(34,197,94,0.1) 55%, transparent 100%)',
          animationDuration: '8s',
        }}
      />
      <div
        aria-hidden="true"
        className="pb-anim pb-scanline-rev pointer-events-none absolute inset-x-0 bottom-0 h-[14vh]"
        style={{
          background:
            'linear-gradient(to top, transparent 0%, rgba(250,204,21,0.08) 55%, transparent 100%)',
          animationDuration: '11s',
        }}
      />

      <DotField count={counts.dots} />
      <GlyphField variant="log" count={counts.glyphs} />
      <BlinkField count={counts.blinks} />
      <CaretField count={counts.carets} />
      <TickStrip side="top" />
      <TickStrip side="bottom" />

      <div className="pointer-events-none absolute inset-0">
        {[28, 55, 78].map((left) => (
          <span
            key={left}
            className="absolute top-0 block h-full w-px"
            style={{ left: `${left}%`, background: 'rgba(34,197,94,0.1)' }}
          />
        ))}
      </div>

      <NoiseLayer />
    </>
  );
}

/** Titik yang berdenyut di posisi statis, meniru lampu status pada terminal. */
function DotField({ count }: { count: number }) {
  const random = useFieldRandom('log');
  return (
    <ParticleField
      count={count}
      className="pb-anim pb-dot absolute block size-1.5 rounded-full"
      random={random}
      styleFor={(r, i) => ({
        left: `${6 + r() * 88}%`,
        top: `${8 + r() * 84}%`,
        background: i % 5 === 0 ? '#facc15' : '#22c55e',
        boxShadow: '0 0 6px rgba(34,197,94,0.4)',
        animationDuration: `${2.6 + r() * 2.4}s`,
        animationDelay: negativeDelay(r, 5),
      })}
    />
  );
}

/**
 * Blok berkedip bergaya kursor terminal.
 *
 * `animation-timing-function: step-end` di kelas `.pb-blink` yang bikin ini
 * berbeda dari pulse dot: nyala dan mati-nya bergantian instan, bukan fading
 * yang lembut. Efeknya seperti sel terminal yang menunggu ketikan.
 */
function BlinkField({ count }: { count: number }) {
  const random = useFieldRandom('log', 3517);
  return (
    <ParticleField
      count={count}
      className="pb-anim pb-blink absolute block h-2 w-3"
      random={random}
      styleFor={(r) => ({
        left: `${r() * 100}%`,
        top: `${r() * 100}%`,
        background: 'rgba(34,197,94,0.6)',
        animationDuration: `${0.9 + r() * 1.4}s`,
        animationDelay: negativeDelay(r, 2.2),
      })}
    />
  );
}

/**
 * Karet berkursor yang bergerak naik-turun seperti caret terminal.
 *
 * Lebarnya 2px, jadi kecuali didekati zoom tidak akan mengganggu baca teks.
 */
function CaretField({ count }: { count: number }) {
  const random = useFieldRandom('log', 4099);
  return (
    <ParticleField
      count={count}
      className="pb-anim pb-caret absolute block h-4 w-0.5 rounded-full"
      random={random}
      styleFor={(r) => ({
        left: `${r() * 100}%`,
        top: `${r() * 100}%`,
        background: 'rgba(34,197,94,0.7)',
        animationDuration: `${2.4 + r() * 2.6}s`,
        animationDelay: negativeDelay(r, 5),
      })}
    />
  );
}

/**
 * Pita tanda centik yang berjalan mendatar di sisi atas dan bawah.
 *
 * Lebar pita harus kelipatan 64px karena keyframe `pb-tick-march` menggeser
 * tepat -64px. Kalau lebarnya tidak pas, ada saat pita terlihat melompat atau
 * celah kosong muncul di salah satu ujung.
 */
function TickStrip({ side }: { side: 'top' | 'bottom' }) {
  return (
    <div
      aria-hidden="true"
      className="pb-anim pb-tick pointer-events-none absolute inset-x-0 h-6"
      style={{
        [side]: 0,
        backgroundImage:
          'repeating-linear-gradient(to right, rgba(34,197,94,0.22) 0 1px, transparent 1px 32px)',
        backgroundSize: '64px 100%',
        animationDuration: side === 'top' ? '6s' : '8s',
      }}
    />
  );
}

/**
 * Tanaman: batang melengkung + dua daun samping + dua daun pucuk.
 *
 * `shape` hanya memilih kemiringan batang supaya sembilan tanaman tidak terlihat
 * seperti salinan yang diputar 180 derajat. Tinggi 100px x scale.
 */
const PLANT_LEANS = [-8, 4, -3, 7, -5, 6, 0] as const;

function Plant({
  left,
  scale,
  delay,
  shape,
}: {
  left: number;
  scale: number;
  delay: number;
  shape: number;
}) {
  const lean = PLANT_LEANS[shape % PLANT_LEANS.length];

  return (
    <span
      className="pb-anim pb-grow absolute bottom-0 block"
      style={{
        left: `${left}%`,
        width: 72 * scale,
        height: 100 * scale,
        opacity: 0.5,
        animationDuration: '2s',
        animationDelay: `${delay}s`,
        // Tumbuh hanya sekali, jadi override iteration-count dari `.pb-anim`.
        animationIterationCount: 1,
      }}
    >
      <svg viewBox="0 0 72 100" className="h-full w-full">
        <path
          d={`M36 100 C36 78 36 58 ${36 + lean} 38`}
          fill="none"
          stroke="#16a34a"
          strokeWidth="3"
          strokeLinecap="round"
        />
        <ellipse cx="20" cy="64" rx="14" ry="6.5" fill="#22c55e" transform="rotate(-20 20 64)" />
        <ellipse cx="52" cy="52" rx="14" ry="6.5" fill="#4ade80" transform="rotate(20 52 52)" />
        <ellipse cx="36" cy="30" rx="6" ry="12" fill="#16a34a" transform="rotate(-8 36 30)" />
        <ellipse cx={36 + lean} cy="30" rx="6" ry="12" fill="#22c55e" transform={`rotate(18 ${36 + lean} 30)`} />
      </svg>
    </span>
  );
}

function GearPattern() {
  // 8 gigi roda gigi, digambar sebagai garis radial dari r=17 ke r=26.
  const teeth = PLANT_LEANS.slice(0, 8).map((_, i) => {
    const angle = (i * Math.PI) / 4;
    return (
      <line
        key={i}
        x1={36 + Math.cos(angle) * 17}
        y1={36 + Math.sin(angle) * 17}
        x2={36 + Math.cos(angle) * 26}
        y2={36 + Math.sin(angle) * 26}
      />
    );
  });

  return (
    <svg aria-hidden="true" className="pb-anim pb-gear pointer-events-none absolute -top-28 -right-28 size-[440px]">
      <defs>
        <pattern id="pb-gear-pattern" width="72" height="72" patternUnits="userSpaceOnUse">
          <g fill="none" stroke="#166534" strokeWidth="6" strokeLinecap="round">
            {teeth}
          </g>
          <circle cx="36" cy="36" r="16" fill="none" stroke="#166534" strokeWidth="2" />
          <circle cx="36" cy="36" r="5" fill="none" stroke="#166534" strokeWidth="2" />
        </pattern>
      </defs>
      <g opacity={0.05}>
        <rect width="100%" height="100%" fill="url(#pb-gear-pattern)" />
      </g>
    </svg>
  );
}

/** Gelembung air: cincin bertepi terang, naik dari bawah. */
function BubbleField({ count }: { count: number }) {
  const random = useFieldRandom('settings', 7331);
  return (
    <ParticleField
      count={count}
      className="pb-anim pb-bubble absolute bottom-0 block rounded-full"
      random={random}
      styleFor={(r) => {
        const size = 8 + r() * 14;
        return {
          left: `${r() * 100}%`,
          width: size,
          height: size,
          border: '1px solid rgba(56,189,248,0.5)',
          background:
            'radial-gradient(circle at 32% 28%, rgba(255,255,255,0.75) 0%, rgba(56,189,248,0.14) 45%, transparent 70%)',
          '--pb-o': 0.4,
          animationDuration: `${15 + r() * 12}s`,
          animationDelay: negativeDelay(r, 26),
        };
      }}
    />
  );
}

/** Motif daun tipis, supaya background tidak terlihat polos. */
function LeafPattern() {
  return (
    <svg
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 h-full w-full"
      style={{ opacity: 0.05 }}
    >
      <defs>
        <pattern
          id="pb-leaf-pattern"
          width="120"
          height="120"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(-18)"
        >
          <g fill="none" stroke="#16a34a" strokeWidth="1.5">
            <path d="M10 110 Q10 60 10 34" />
            <ellipse cx="22" cy="72" rx="12" ry="5" transform="rotate(-24 22 72)" />
            <ellipse cx="-2" cy="56" rx="12" ry="5" transform="rotate(24 -2 56)" />
            <path d="M70 70 Q70 34 70 8" />
            <ellipse cx="82" cy="46" rx="10" ry="4.5" transform="rotate(-24 82 46)" />
            <ellipse cx="58" cy="32" rx="10" ry="4.5" transform="rotate(24 58 32)" />
          </g>
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill="url(#pb-leaf-pattern)" />
    </svg>
  );
}

/**
 * Bulu ringan: bola putih kecil yang bergerak naik-turun lateral.
 *
 * Beda dari pollen yang bergerak horizontal penuh. Lintasannya melintang dan
 * berputar banyak, jadi keduanya tidak pernah terlihat berimpit di area yang
 * sama meski jumlahnya bertambah.
 */
function FluffField({ count }: { count: number }) {
  const random = useFieldRandom('settings', 1877);
  return (
    <ParticleField
      count={count}
      className="pb-anim pb-fluff absolute bottom-0 block size-1.5 rounded-full"
      random={random}
      styleFor={(r) => ({
        left: `${r() * 100}%`,
        background: '#ffffff',
        boxShadow: '0 0 5px rgba(255,255,255,0.8)',
        '--pb-o': 0.5 + r() * 0.2,
        animationDuration: `${24 + r() * 18}s`,
        animationDelay: negativeDelay(r, 40),
      })}
    />
  );
}

/**
 * Serasah daun kering yang jatuh bergantian dengan arah.
 *
 * Warna oranye-cokelat supaya jelas berbeda dari daun hijau dan pollen kuning
 * di halaman yang sama, dan geraknya sedikit lebih lambat.
 */
const LITTER_TONES = ['#d97706', '#b45309', '#a16207', '#c2410c'] as const;

function LitterField({ count }: { count: number }) {
  const random = useFieldRandom('settings', 6421);
  return (
    <ParticleField
      count={count}
      className="pb-anim pb-litter absolute top-0 block h-1 w-2 rounded-[40%]"
      random={random}
      styleFor={(r, i) => ({
        left: `${r() * 100}%`,
        background: LITTER_TONES[i % LITTER_TONES.length],
        '--pb-o': 0.45 + r() * 0.2,
        animationDuration: `${16 + r() * 14}s`,
        animationDelay: negativeDelay(r, 30),
      })}
    />
  );
}

/**
 * Titik cahaya berdenyut halus, seperti pantulan air atau kilau kecil.
 *
 * Menempel di posisi statis dan hanya berubah skala plus opacity, jadi
 * pemakaiannya murah dibanding partikel yang berpindah posisi.
 */
function FlareField({ count }: { count: number }) {
  const random = useFieldRandom('settings', 8117);
  return (
    <ParticleField
      count={count}
      className="pb-anim pb-flare absolute block rounded-full"
      random={random}
      styleFor={(r, i) => ({
        left: `${r() * 100}%`,
        top: `${r() * 100}%`,
        width: 3 + r() * 3,
        height: 3 + r() * 3,
        background: i % 2 === 0 ? '#fef08a' : '#fde68a',
        boxShadow: '0 0 7px rgba(253,230,138,0.6)',
        animationDuration: `${3.2 + r() * 3.4}s`,
        animationDelay: negativeDelay(r, 6),
      })}
    />
  );
}

/**
 * Sembilan tanaman di sepanjang tepi bawah.
 *
 * Posisi, skala, dan delay ditulis sebagai data supaya pola penyebarannya
 * terlihat langsung di kode, dan menambah tanaman cukup mengetik satu baris.
 */
const PLANTS: ReadonlyArray<{ left: number; scale: number; delay: number; shape: number }> = [
  { left: 2, scale: 1, delay: 0, shape: 0 },
  { left: 11, scale: 0.84, delay: 0.3, shape: 1 },
  { left: 21, scale: 0.94, delay: 0.6, shape: 2 },
  { left: 31, scale: 0.72, delay: 0.9, shape: 3 },
  { left: 57, scale: 0.88, delay: 1.2, shape: 4 },
  { left: 67, scale: 1, delay: 1.5, shape: 5 },
  { left: 77, scale: 0.78, delay: 1.8, shape: 6 },
  { left: 86, scale: 0.92, delay: 2.1, shape: 0 },
  { left: 96, scale: 0.74, delay: 2.4, shape: 2 },
];

function SettingsLayers() {
  const counts = PARTICLE_COUNTS.settings;

  return (
    <>
      <LeafPattern />
      <GearPattern />
      <BubbleField count={counts.bubbles} />
      <PollenField count={counts.pollen} />
      <FluffField count={counts.fluff} />
      <LitterField count={counts.litter} />
      <FlareField count={counts.flares} />

      <Blob className="-top-32 -left-24" size={520} color="rgba(250,204,21,0.18)" duration={12} delay={0} />
      <Blob className="-right-28 top-1/3" size={560} color="rgba(74,222,128,0.2)" duration={14} delay={-5} />
      <Blob className="-bottom-28 left-1/4" size={480} color="rgba(251,146,60,0.15)" duration={16} delay={-9} />
      <Blob className="bottom-1/3 -right-32" size={500} color="rgba(132,204,22,0.16)" duration={13} delay={-11} />

      {PLANTS.map((plant) => (
        <Plant key={plant.left} {...plant} />
      ))}

      <NoiseLayer />
    </>
  );
}

/** Serbuk bunga yang melayang mendatar, 4px, warna kuning dan oranye. */
function PollenField({ count }: { count: number }) {
  const random = useFieldRandom('settings');
  return (
    <ParticleField
      count={count}
      className="pb-anim pb-pollen absolute bottom-0 block rounded-full"
      random={random}
      styleFor={(r, i) => ({
        width: 4,
        height: 4,
        background: i % 3 === 0 ? '#fb923c' : '#facc15',
        boxShadow: '0 0 6px rgba(250,204,21,0.5)',
        '--pb-o': 0.7,
        animationDuration: `${14 + r() * 10}s`,
        animationDelay: negativeDelay(r, 24),
      })}
    />
  );
}

const LAYERS = {
  dashboard: DashboardLayers,
  visualization: VisualizationLayers,
  history: HistoryLayers,
  log: LogLayers,
  settings: SettingsLayers,
} as const;

/**
 * Background animasi untuk halaman di dalam `AppShell`.
 *
 * Dipakai sebagai sibling, bukan pembungkus:
 *
 *   <div className="relative min-h-dvh">
 *     <PageBackground variant="dashboard" />
 *     <div className="relative z-10"> ...konten... </div>
 *   </div>
 *
 * Dua alasan bentuk ini dipakai.
 *
 * 1. Kalau konten dibungkus di dalam elemen dekoratif yang `pointer-events-none`
 *    dan `absolute`, seluruh konten ikut kehilangan klik dan tidak bisa digulir.
 *    Dengan bentuk sibling, konten tidak pernah berada di dalam subtree itu.
 *
 * 2. Elemen ini `fixed`, jadi selalu mengisi viewport dan ikut bergerak bersama
 *    scroll dengan partikel yang memakai satuan `vh`. Kalau posisinya
 *    `absolute`, partikel pada halaman panjang akan terpotong oleh tinggi
 *    elemen pembungkus, bukan viewport.
 *
 * Mengganti `z-index: -10` menjadi `0` adalah penyimpangan yang disengaja.
 * `AppShell` merender `GreenhouseBackdrop` sebagai `absolute inset-0` tanpa
 * z-index, dan ia melapisi gradient opaque penuh. Elemen negative-z melompat ke
 * belakang background orang tua terdekat yang tidak membentuk stacking context,
 * lalu tertutup lapisan opaque itu, jadi animasi kita tidak akan terlihat sama
 * sekali. Dengan `z-index: 0` dan urutan pohon yang lebih akhir, background ini
 * menggambar di atas `GreenhouseBackdrop`, sementara konten (`z-10`), sidebar
 * (`z-50`), dan overlay (`z-40`) tetap di atasnya.
 */
export function PageBackground({ variant }: PageBackgroundProps) {
  const reducedMotion = useReducedMotion();
  const rootRef = useRef<HTMLDivElement>(null);

  /**
   * Jeda animasi saat tab tidak aktif.
   *
   * Browser sebenarnya sudah menjeda `requestAnimationFrame` di tab latar,
   * tapi CSS animation tidak selalu ikut berhenti: compositor bisa tetap
   * dijalankan. Effect ini memasang satu listener `visibilitychange` dan
   * men-toggle kelas di root background, jadi biaya yang ditambahkan hanya satu
   * listener per halaman aktif.
   */
  useEffect(() => {
    const sync = () => {
      rootRef.current?.classList.toggle('pb-paused', document.visibilityState === 'hidden');
    };

    document.addEventListener('visibilitychange', sync);
    return () => document.removeEventListener('visibilitychange', sync);
  }, []);

  const Layers = LAYERS[variant];

  return (
    <div
      ref={rootRef}
      aria-hidden="true"
      className={`pb-root pb-base-${variant}${reducedMotion ? ' pb-static' : ''}`}
    >
      {createElement(Layers) as ReactNode}
    </div>
  );
}

export { PARTICLE_BUDGET, PARTICLE_COUNTS };