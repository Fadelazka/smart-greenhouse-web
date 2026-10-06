import logoUrl from '@/assets/logo-greenhouse.svg';

/**
 * Logo Smart Greenhouse: mark daun tunggal.
 *
 * SVG-nya ada di file terpisah (`assets/logo-greenhouse.svg`) supaya bisa
 * dipakai ulang dan tetap satu sumber kebenaran. Catatan geometri lengkapnya
 * ada di sini, bukan di file SVG, karena Vite meng-inline SVG itu menjadi data
 * URI: komentar di dalam SVG ikut masuk ke bundle dan terkirim ke browser.
 *
 * Bentuknya satu daun teardrop yang miring 45 derajat ke kanan atas, dengan
 * tulang daun di tengah, tiga pasang tulang cabang, dan batang pendek di
 * pangkal. Sebelumnya mark ini berupa "Y" (batang bercabang dengan dua daun
 * kecil); bentuk "Y" terbaca sebagai huruf, bukan tumbuhan.
 *
 * Geometri, semua diukur dalam viewBox 32x32:
 *   - pangkal daun (6.5, 25.5), ujung daun (27.5, 4.5). Jaraknya 29.7 unit dan
 *     sudutnya -45 derajat dari sumbu x, persis diagonal yang diminta.
 *   - keliling    dua kurva kubik. Sisi kiri-atas lewat titik kendali
 *                (2.3, 13.7) dan (9, 7); sisi kanan-bawah lewat (25, 23) dan
 *                (18.3, 29.7). Titik kendali dijauhkan dari sumbu supaya kurva
 *                benar-benar melengkung. Kalau titik kendali ditaruh di tepi,
 *                daunnya jadi segi tiga dan tidak lagi terbaca sebagai daun.
 *   - tulang daun (7.4, 24.6) ke (26.5, 5.5), sejajar sumbu daun. Kedua
 *                ujungnya sengaja menumpuk ke pangkal dan ke ujung daun supaya
 *                menyatu, bukan garis yang berhenti mendadak di udara.
 *   - batang      (4.5, 27.5) ke (6.7, 25.3), lanjutan diagonal pangkal.
 *
 * Tulang cabang condong ke arah ujung daun, tidak tegak lurus terhadap tulang
 * daun. Venasi daun asli memang mengarah ke ujung; kalau tepat 90 derajat,
 * daunnya lebih terbaca seperti speaker atau chevron. Ada tiga pasang, dari
 * pangkal ke ujung, dan tiap pasangan keluar dari titik yang sama pada tulang
 * daun.
 *
 * Ujung tiap tulang cabang berhenti sekitar 0.3 sampai 1.0 unit sebelum tepi
 * daun dan tidak menyentuhnya. Ujung yang menyentuh tepi dengan stroke yang
 * menumpuk membentuk gumpalan di titik temu, dan gumpalan itu makin mencolok
 * di ukuran 24px tempat logo ini tampil.
 *
 * Bounding box setelah rotasi: x 3.5..28.5 dan y 3.5..28.5, jadi titik
 * beratnya tepat di (16, 16) dan seluruh gambar muat di viewBox tanpa
 * terpotong. Di 24px, gambar ini jadi 18.8px.
 *
 * Warna hijau #4ADE80 ditulis langsung di dalam file SVG. Vite meng-inline
 * SVG kecil menjadi data URI, dan file itu dimuat lewat `<img>`. SVG yang
 * dimuat sebagai gambar tidak mewarisi `color` dari dokumen, jadi warna lewat
 * `currentColor` akan jatuh ke hitam di sini.
 */
export function GreenhouseLogoMark({ className = 'size-5' }: { className?: string }) {
  return <img src={logoUrl} alt="" aria-hidden="true" width={32} height={32} className={className} />;
}

/**
 * Beranda logo: mark + nama + subjudul, atau mark saja saat sidebar kolaps.
 *
 * Kontainer 40x40 memakai dasar hijau sangat gelap (#0F1F1A). Semua elemen
 * sidebar lain berwarna putih di atas hijau sidebar, jadi kontainer gelap ini
 * yang membuat mark hijau #22C55E punya kontras. Kalau kontainer ikut terang,
 * logo hijau menghilang ke dalam background sidebar.
 *
 * Border putih 8% hampir tidak terlihat, tapi ada gunanya: memisahkan kotak dari
 * hijau sidebar saat keduanya sama-sama gelap di sisi bawah gradient. Bayangan
 * `0 2px 8px rgba(0, 0, 0, 0.15)` ditulis lewat arbitrary value karena kelas
 * `shadow-sm` bawaan Tailwind terlalu tipis untuk sebuah kontainer seukuran ini.
 */
export function SidebarLogo({
  collapsed,
  className = '',
}: {
  collapsed: boolean;
  className?: string;
}) {
  return (
    /*
      `justify-center` saat collapsed: tanpa itu logo 40px menempel ke padding
      kiri rail dan terlihat bergeser ke kiri dibanding item menu yang memakai
      `mx-auto`. `gap-2.5` hanya saat expand, karena saat collapsed label
      menyusut ke lebar 0 dan gap hanya menambah ruang kosong tak terlihat.
    */
    <span className={`flex min-w-0 items-center ${collapsed ? 'justify-center' : 'gap-2.5'} ${className}`}>
      <span
        className="grid size-10 shrink-0 place-items-center rounded-xl border border-white/8 bg-[#0F1F1A] shadow-[0_2px_8px_rgba(0,0,0,0.15)]"
      >
        <GreenhouseLogoMark className="size-6" />
      </span>

      {/*
        Label logo menyusut, bukan hilang seketika.

        `hidden` menghapus elemen dari layout seketika, jadi nama teks
        membekas di rail: hilang saat menutup, muncul lagi saat dibuka, dan
        terasa seperti kedipan. Sebaliknya `w-0` + `overflow-hidden` +
        `opacity-0` membiarkan teks menyusut ke arah logo, sehingga transisi
        lebar sidebar dan hilangnya teks terjadi bersamaan.

        `pointer-events-none` mencegah teks yang sedang menyusut menelan klik
        ke logo di rail 76px.
      */}
      <span
        className={`
          min-w-0 transition-all duration-300 ease-out
          ${collapsed ? 'pointer-events-none w-0 overflow-hidden opacity-0' : 'w-auto opacity-100'}
        `}
      >
        <span className="block truncate text-[15px] font-bold leading-tight tracking-[-0.01em] text-white">
          Smart Greenhouse
        </span>
        <span className="block truncate text-[10px] tracking-[0.05em] text-white/65 uppercase">
          ESP32 monitor
        </span>
      </span>
    </span>
  );
}
