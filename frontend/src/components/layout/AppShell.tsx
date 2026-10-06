import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import type { LucideIcon } from 'lucide-react';
import {
  Boxes,
  Cpu,
  History,
  LayoutDashboard,
  LogOut,
  ScrollText,
  Settings2,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { useSensorStore } from '@/store/sensorStore';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { useSidebarCollapsed } from '@/hooks/useSidebarCollapsed';
import { SidebarLogo } from '@/components/layout/SidebarLogo';
import { SidebarToggle } from '@/components/layout/SidebarToggle';
import { SoundToggle } from '@/components/alert/SoundToggle';
import { WeatherOverlay } from '@/components/weather/WeatherOverlay';
import { Badge } from '@/components/ui/badge';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { formatUptime } from '@/lib/utils';

/**
 * Menu navigasi, lengkap dengan ikonnya.
 *
 * Ikon diambil dari `lucide-react` yang sudah dipakai di file ini, bukan paket
 * baru, supaya ukuran dan ketebalan garisnya konsisten dengan ikon status di
 * bar atas.
 *
 * Beranda tidak ada di menu ini: logo sudah jadi tautan balik ke `/`, dan
 * landing page adalah cerita satu arah (intro → ajakan masuk). Menu ini hanya
 * untuk halaman yang butuh sesi, jadi tidak logis menaruh halaman publik di
 * tengahnya.
 *
 * `spin` menandai ikon yang boleh berputar saat hover. Tidak semua ikon
 * pantas berputar: `Boxes` dan `Settings2` punya bentuk yang tetap terbaca
 * saat berputar 90 derajat, sedangkan `History` akan terlihat seperti pecahan
 * acak saat bergerak.
 */
type IconSpin = 'slow' | 'quarter' | 'none';

type NavLink = { to: string; label: string; Icon: LucideIcon; spin: IconSpin };

const LINKS: NavLink[] = [
  { to: '/dashboard', label: 'Dashboard', Icon: LayoutDashboard, spin: 'none' },
  { to: '/visualisasi', label: 'Visualisasi 3D', Icon: Boxes, spin: 'slow' },
  { to: '/riwayat', label: 'Riwayat', Icon: History, spin: 'none' },
  { to: '/log', label: 'Log Aktivitas', Icon: ScrollText, spin: 'none' },
  { to: '/pengaturan', label: 'Pengaturan', Icon: Settings2, spin: 'quarter' },
];

/**
 * Gaya tooltip untuk rail 76px, dipakai bersama oleh menu dan footer.
 *
 * `TooltipContent` bawaan sudah memberi padding dan ukuran teks yang tepat,
 * jadi yang ditimpa di sini hanya warna dan bentuk. `rounded-md` menimpa
 * radius bawaan yang terlalu bulat untuk tooltip.label pendek.
 *
 * Dipisah jadi konstanta karena ada dua pemakai. Kalau gaya tooltip ditulis
 * dua kali, perubahan warna di satu tempat akan meninggalkan tooltip yang
 * lain dengan warna lama.
 *
 * Delay 200ms bukan di sini, tapi di `TooltipProvider` global (`App.tsx`):
 * nilai itu milik provider, bukan per tooltip.
 */
const COLLAPSED_TOOLTIP = 'rounded-md border-white/10 bg-[#14532D] text-white';

/**
 * Garis pemisah horizontal di dalam sidebar.
 *
 * Hanya dipakai di rail 76px. Di sidebar 260px setiap item sudah punya label
 * dan spacing yang jelas, jadi garis hanya menambah garis visual tanpa
 * informasi baru.
 *
 * `mx-4` membuat garis terinset 16px dari kedua sisi, jadi tidak menempel
 * tepi rail. Garis selebar penuh sidebar terlihat seperti pemotong layout,
 * bukan pemisah grup.
 *
 * `className` dipakai untuk mengatur jarak ke atas dan ke bawah per pemakaian.
 * Garis sebelum menu butuh jarak dari header, sedangkan garis sebelum footer
 * tidak butuh jarak atas karena jarak itu sudah dibawa margin bawah `<nav>`.
 * Kalau keduanya memakai `my-3`, ruang kosong di rail terakumulasi dua kali
 * dari yang terlihat pada kode.
 */
function SidebarDivider({ className = '' }: { className?: string }) {
  return <div aria-hidden="true" className={`mx-4 h-px shrink-0 bg-white/15 ${className}`} />;
}

/**
 * Titik status perangkat di footer sidebar.
 *
 * Warna dan glow ditulis lewat style, bukan kelas, karena nilai glow-nya
 * tidak ada di skala Tailwind bawaan. `animate-pulse` bawaan sudah cukup
 * untuk satu titik kecil, jadi tidak perlu keyframe kustom.
 */
function StatusDot({ online, className = '' }: { online: boolean; className?: string }) {
  return (
    <span
      className={`size-1.5 shrink-0 rounded-full ${online ? 'animate-pulse' : ''} ${className}`}
      style={
        online
          ? { background: '#4ADE80', boxShadow: '0 0 6px rgba(74, 222, 128, 0.8)' }
          : { background: 'rgba(255, 255, 255, 0.35)' }
      }
      aria-hidden="true"
    />
  );
}

/**
 * Background prosedural: atap greenhouse + berkas cahaya + baris tanaman (versi cerah).
 * Entirely SVG/CSS, no image asset. Tema cerah untuk Area 2.
 */
function GreenhouseBackdrop() {
  const reducedMotion = useReducedMotion();

  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
      {/* Base gradient cerah */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'linear-gradient(135deg, #f0fdf4 0%, #dcfce7 30%, #ffffff 100%)',
        }}
      />

      {/* Gradient aksen cerah */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse at 50% -10%, rgba(34,197,94,0.12) 0%, transparent 55%), radial-gradient(ellipse at 15% 110%, rgba(250,204,21,0.10) 0%, transparent 50%)',
        }}
      />

      {/* Siluet greenhouse SVG - warna cerah */}
      <svg
        viewBox="0 0 1200 700"
        preserveAspectRatio="xMidYMax slice"
        className="absolute inset-x-0 bottom-0 h-[70%] w-full"
        style={{ opacity: 0.15 }}
      >
        <defs>
          <linearGradient id="gh-frame-bright" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#22c55e" stopOpacity="0.4" />
            <stop offset="100%" stopColor="#22c55e" stopOpacity="0.1" />
          </linearGradient>
          <linearGradient id="gh-floor-bright" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#84cc16" stopOpacity="0.25" />
            <stop offset="100%" stopColor="#f0fdf4" stopOpacity="0" />
          </linearGradient>
        </defs>

        <g stroke="url(#gh-frame-bright)" strokeWidth="2" fill="none">
          <path d="M180 700 L180 300 L600 120 L1020 300 L1020 700" />
          <path d="M600 120 L600 700" />
          <path d="M180 300 L600 480 L1020 300" />
          <path d="M180 420 L600 600 L1020 420" />
          <path d="M300 300 L300 700" />
          <path d="M900 300 L900 700" />
        </g>

        <path d="M0 700 L1200 700 L1200 620 L0 620 Z" fill="url(#gh-floor-bright)" />

        {[
          { x: 330, s: 1 },
          { x: 520, s: 1.25 },
          { x: 700, s: 0.9 },
          { x: 870, s: 1.1 },
        ].map((plant, index) => (
          <g
            key={plant.x}
            transform={`translate(${plant.x} 620)`}
            stroke="#22c55e"
            strokeOpacity="0.4"
            strokeWidth="2"
            strokeLinecap="round"
            fill="none"
          >
            <path d={`M0 0 L0 ${-46 * plant.s}`} />
            <path d={`M0 ${-46 * plant.s} C -18 ${-52 * plant.s}, -22 ${-70 * plant.s}, 0 ${-74 * plant.s} C 22 ${-70 * plant.s}, 18 ${-52 * plant.s}, 0 ${-46 * plant.s} Z`} />
            <path
              d={`M0 ${-30 * plant.s} C -16 ${-36 * plant.s}, -18 ${-52 * plant.s}, 0 ${-54 * plant.s} C 18 ${-52 * plant.s}, 16 ${-36 * plant.s}, 0 ${-30 * plant.s} Z`}
              strokeOpacity="0.2"
            />
            {!reducedMotion && (
              <animateTransform
                attributeName="transform"
                type="rotate"
                values={`-2 ${plant.x} 620; 2 ${plant.x} 620; -2 ${plant.x} 620`}
                dur={`${4 + index}s`}
                repeatCount="indefinite"
                additive="sum"
              />
            )}
          </g>
        ))}
      </svg>

      {/* Cahaya matahari halus */}
      <div
        className="absolute top-0 left-1/2 -translate-x-1/2 size-[600px] -translate-y-1/4"
        style={{
          background:
            'radial-gradient(ellipse at center, rgba(250,204,21,0.14), transparent)',
          filter: 'blur(120px)',
          borderRadius: '50%',
        }}
      />

      {/* Pulse glow halus */}
      {!reducedMotion && (
        <motion.div
          aria-hidden="true"
          className="absolute inset-0"
          style={{ background: 'radial-gradient(closest-side, rgba(250,204,21,0.08), transparent)' }}
          animate={{ opacity: [0.25, 0.4, 0.25] }}
          transition={{ duration: 10, repeat: Infinity, ease: 'easeInOut' }}
        />
      )}
    </div>
  );
}

/**
 * Rute yang memakai seluruh layar tanpa sidebar dan header.
 *
 * Kosong untuk sekarang. Rute `/visualisasi` dulu ada di sini, tapi scene 3D
 * tanpa navigasi terasa seperti halaman rusak: user kehilangan sidebar dan
 * tidak tahu harus kemana. Halaman 3D sekarang memakai shell normal, dan
 * scene-nya tetap menyediakan tombol reset sendiri.
 */
const IMMERSIVE_ROUTES = new Set<string>();

/**
 * Rute yang kontennya menempel ke tepi area konten, tanpa padding halaman dan
 * tanpa batas lebar `max-w-7xl`.
 *
 * Dipakai halaman `/visualisasi`: scene 3D dan panelnya di bawahnya harus
 * mengisi lebar penuh sampai batas garis sidebar. Membatasi lebarnya di shell
 * membuat canvas 3D terlihat "ngambang di tengah" dan crippel di layar lebar.
 *
 * `pt` tetap dipertahankan supaya konten tidak tertutup bar status melayang.
 */
const FULL_BLEED_ROUTES = new Set<string>(['/visualisasi']);

export function AppShell({ children }: { children: React.ReactNode }) {
  const navigate = useNavigate();
  const location = useLocation();
  const { name: userName, email: userEmail, role: userRole, isAdmin, logout } = useAuth();

  const online = useSensorStore((s) => s.online);
  const connected = useSensorStore((s) => s.connected);
  const uptime = useSensorStore((s) => s.uptime);
  const firmware = useSensorStore((s) => s.firmware);

  /**
   * State lipat sidebar.
   *
   * `width` dipakai bersama oleh aside dan margin konten. Keduanya harus
   * memakai angka yang sama, kalau tidak sidebar dan konten akan saling
   * tumpang tindih atau meninggalkan celah kosong.
   */
  const { collapsed, toggle, width, desktop } = useSidebarCollapsed();
  const reducedMotion = useReducedMotion();

  /**
   * Label menu ditampilkan atau tidak.
   *
   * Di desktop label muncul hanya saat sidebar expand. Di mobile drawer
   * selalu memakai lebar penuh, jadi label harus ikut muncul walaupun state
   * collapse tersimpan `1` dari pemakaian desktop sebelumnya.
   *
   * `desktop` ikut diperiksa supaya kondisi ini hilang di breakpoint mobile.
   */
  const showLabels = desktop ? !collapsed : true;

  /*
    Dua menu dipisah: drawer navigasi (mobile) dan dropdown user.

    Sebelumnya keduanya memakai satu state `menuOpen` dan satu `menuRef`, jadi
    menekan avatar di mobile sekaligus membuka drawer dan dropdown, dan
    `menuRef` terakhir yang menempel (dropdown) membuat klik di luar sidebar
    tidak menutup drawer.
  */
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const drawerRef = useRef<HTMLElement | null>(null);
  const userMenuRef = useRef<HTMLDivElement | null>(null);

  /**
   * Rute yang memakai seluruh layar tanpa navigasi apa pun.
   *
   * Dipisah dari cek `location.pathname` yang lain supaya tidak ada aturan
   * fullscreen yang tumbuh diam-diam di beberapa tempat berbeda.
   */
  const immersive = IMMERSIVE_ROUTES.has(location.pathname);
  const fullBleed = FULL_BLEED_ROUTES.has(location.pathname);

  useEffect(() => {
    if (!drawerOpen && !userMenuOpen) return;
    const onDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (userMenuOpen && userMenuRef.current && !userMenuRef.current.contains(target)) {
        setUserMenuOpen(false);
      }
      if (drawerOpen && drawerRef.current && !drawerRef.current.contains(target)) {
        setDrawerOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setUserMenuOpen(false);
      setDrawerOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [drawerOpen, userMenuOpen]);

  /* Drawer mobile harus menutup sendiri begitu layar jadi lebar. */
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1024px)');
    const close = () => setDrawerOpen(false);
    mq.addEventListener('change', close);
    return () => mq.removeEventListener('change', close);
  }, []);

  return (
    // TooltipProvider sengaja tidak ada di sini: sekarang provider-nya di
    // App.tsx, di luar shell, supaya AlertBanner dan komponen lain yang
    // dirender di luar AppShell juga bisa memakai Tooltip.
    <div className="grain relative min-h-dvh bg-[color:var(--color-bg)]">
        {/*
          Background prosedural - fixed di belakang semua konten
        */}
        <GreenhouseBackdrop />

        {/*
          Layout utama: Sidebar fixed kiri + Main content area.
          Lebar sidebar berasal dari hook `useSidebarCollapsed` dan dipakai
          dua kali: sebagai `width` aside dan sebagai `margin-left` konten.
          Keduanya memakai angka yang sama supaya tidak ada celah atau tumpang
          tindih saat lebar berubah.
        */}
        <div
          className="relative flex min-h-dvh"
          style={{ '--sidebar-w': `${width}px` } as React.CSSProperties}
        >
          {/* ===== SIDEBAR ===== */}
          {immersive ? null : (
            <>
              {/* Overlay untuk mobile drawer */}
              {drawerOpen && (
                <div
                  className="fixed inset-0 z-40 bg-black/30 backdrop-blur-sm lg:hidden"
                  onClick={() => setDrawerOpen(false)}
                  aria-hidden="true"
                />
              )}

              {/*
                Sidebar - fixed di desktop, drawer di mobile.

                Warnanya hijau cerah #22C55E, sama persis dengan tombol Auto di
                kontrol aktuator dan mode Otomatis. Alasannya sidebar adalah
                bagian dari produk yang paling sering disentuh, jadi warna
                kenali "ini area kendali" harus sama dengan warna aksi utama
                di dalamnya, bukan warna identitas yang berbeda.

                Gradient vertikal halus dipakai supaya sisi atas dan bawah tidak
                terlihat seperti satu bidang hijau rata. Bayangan ke kanan
                diperlukan karena konten terang 바로 menempel di sebelah
                kanan: tanpa bayangan, batas kedua area hilang.

                Semua warna teks di dalam sidebar memakai nilai tetap, bukan
                token `--color-*`. Token itu disetel untuk konten terang, dan
                memakainya di atas hijau membuat teks gelap di atas gelap.

                `w-[260px]` ditulis langsung, bukan template literal, karena
                Tailwind membaca kelas ini saat build dari teks sumber. Nilainya
                wajib sama dengan `SIDEBAR_WIDTH_EXPANDED`. Mobile memakai lebar
                penuh, desktop memakai CSS variable supaya ikut berubah saat
                collapse.
              */}
              <aside
                ref={drawerRef}
                className={`
                  scroll-thin-dark fixed top-0 left-0 z-50 flex h-full flex-col overflow-y-auto
                  w-[260px] lg:w-[var(--sidebar-w)]
                  transition-[width,transform] duration-300 ease-[cubic-bezier(0.4,0,0.2,1)] lg:translate-x-0
                  ${drawerOpen ? 'translate-x-0' : '-translate-x-full'}
                `}
                style={{
                  background: 'linear-gradient(180deg, #22C55E 0%, #16A34A 100%)',
                  borderRight: '1px solid rgba(255, 255, 255, 0.15)',
                  boxShadow: '4px 0 24px rgba(34, 197, 94, 0.2)',
                }}
                aria-label="Navigasi utama"
              >
                <div className="flex min-h-full flex-col p-3">
                  {/*
                    Header sidebar: logo + tombol lipat.

                    Expand: satu baris, logo kiri tombol kanan - ruang 236px
                    cukup untuk logo, teks, dan tombol sekaligus.

                    Kolaps: dua baris, logo di atas tombol di bawahnya. Baris
                    tunggal tidak mungkin dipakai di rail 76px: lebar dalam
                    sidebar hanya 52px (76px dikurangi padding 12px per sisi),
                    sementara logo 40px dan tombol 32px sudah menghabiskan 72px.
                    Keduanya lalu saling dorong dan terlihat nempel jadi satu
                    blok. Menumpuk vertikal membuat masing-masing dapat
                    `mx-auto` dan benar-benar center.
                  */}
                  <div
                    className={`
                      flex items-center
                      ${showLabels ? 'mb-5 justify-between gap-2' : 'flex-col gap-2'}
                    `}
                  >
                    <Link
                      to="/"
                      className={`
                        rounded-xl focus-visible:ring-2 focus-visible:ring-white/70 focus-visible:outline-none
                        ${showLabels ? 'min-w-0 flex-1' : 'mx-auto'}
                      `}
                      aria-label="Smart Greenhouse - kembali ke beranda"
                    >
                      <SidebarLogo collapsed={!showLabels} />
                    </Link>

                    {/* Di mobile sidebar jadi drawer yang selalu penuh, jadi
                        tombol lipat disembunyikan: tidak ada yang bisa dilipat,
                        dan tombol yang efeknya tidak terlihat hanya membingungkan. */}
                    <span className="hidden lg:block">
                      <SidebarToggle collapsed={collapsed} onToggle={toggle} />
                    </span>
                  </div>

                  {/*
                    Profil user di bawah header.

                    Sebelumnya profil hanya ada di dropdown bar atas. Menaruh
                    nama + badge role di sini membuat identitas siapa yang masuk
                    selalu terlihat, bukan hanya saat dropdown dibuka - penting
                    untuk halaman seperti Pengaturan yang aksesnya bergantung
                    role.

                    Badge role: admin hijau tua (#052E16) dengan teks hijau
                    cerah, operator putih 15%. Keduanya dipilih agar terbaca di
                    atas sidebar hijau #22C55E; badge hijau tomat di atas hijau
                    sidebar akan lenyap.
                  */}
                  {showLabels ? (
                    <div className="mb-1 flex items-center gap-2.5 rounded-[14px] border border-white/15 bg-white/12 p-2.5">
                      <span className="grid size-9 shrink-0 place-items-center rounded-full bg-[#052E16] text-[13px] font-semibold uppercase text-[#4ADE80]">
                        {userName?.[0] ?? '?'}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[13px] leading-tight font-medium text-white">
                          {userName ?? 'Pengguna'}
                        </span>
                        <span
                          className={`
                            mt-1 inline-block rounded-full px-1.5 py-px text-[10px] font-semibold tracking-wide uppercase
                            ${isAdmin ? 'bg-[#052E16] text-[#4ADE80]' : 'bg-white/15 text-white/85'}
                          `}
                        >
                          {isAdmin ? 'Admin' : 'User'}
                        </span>
                      </span>
                    </div>
                  ) : (
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <div
                          className="mx-auto mt-3 grid size-11 place-items-center rounded-xl bg-white/12 text-[13px] font-semibold uppercase text-white"
                          tabIndex={0}
                          aria-label={`${userName ?? 'Pengguna'} · ${isAdmin ? 'Admin' : 'User'}`}
                        >
                          {userName?.[0] ?? '?'}
                        </div>
                      </TooltipTrigger>
                      <TooltipContent side="right" sideOffset={8} className={COLLAPSED_TOOLTIP}>
                        {userName ?? 'Pengguna'} · {isAdmin ? 'Admin' : 'User'}
                      </TooltipContent>
                    </Tooltip>
                  )}

                  {/*
                    Garis pemisah sebelum menu, hanya di rail 76px.
                    `mt-3` untuk jarak dari header; jarak ke bawah menu
                    dibawa margin `<nav>` di bawah.
                  */}
                  {showLabels ? null : <SidebarDivider className="mt-3" />}

                  {/*
                    Navigasi.

                    Jarak atas dan bawah sama-sama 24px (`mt-6 mb-6`) supaya
                    sidebar terbaca simetris: ruang kosong di atas dan bawah
                    daftar menu sama besar. `mt-4 mb-4` yang lama membuat
                    blok menu terasa menggantung di antara header dan footer.

                    Jarak ini tidak diubah di mode collapsed. Menyamakan jarak
                    hanya di mode expanded akan membuat perpindahan ke rail
                    terasa melompat, dan jarak vertikal di rail ikut berubah
                    padahal isinya sama-sama ikon.

                    Kolaps: `<ul>` memakai `items-center` supaya tiap item
                    44x44 berada di tengah rail, dan `gap-2` yang sama dengan
                    mode expanded. Item lama memakai `w-full` + `p-2.5`, yang
                    membuat background putih item aktif melebar sampai ke
                    pinggir sidebar dan terlihat overflow. Lebar tetap 44px
                    lebih baik: area klik tetap cukup untuk jari, tapi kotak
                    aktif jadi satu blok bulat yang rata dengan item lain.
                  */}
                  <nav
                    data-tour="nav-menu"
                    className="mt-6 mb-6 flex-1"
                    aria-label="Menu navigasi"
                  >
                    <ul className={`flex flex-col gap-2 ${showLabels ? '' : 'items-center'}`}>
                      {LINKS.map(({ to, label, Icon, spin }) => {
                        const active = location.pathname === to;

                        const item = (
                          <Link
                            to={to}
                            aria-current={active ? 'page' : undefined}
                            data-tour={`nav-${to.replace(/^\//, '')}`}
                            className={`
                              group flex items-center text-[15px] transition-all duration-300 ease-out
                              ${
                                showLabels
                                  ? 'gap-3.5 rounded-xl py-3.5 pr-3.5 pl-4'
                                  : 'mx-auto size-11 justify-center rounded-xl'
                              }
                              ${
                                active
                                  ? 'bg-white font-semibold text-[#16A34A] shadow-[0_2px_8px_rgba(0,0,0,0.08)]'
                                  : showLabels
                                    ? 'text-white/95 hover:bg-white/12 hover:text-white'
                                    : 'text-white/95 hover:bg-white/15 hover:text-white'
                              }
                            `}
                          >
                            {/*
                              `motion.span` membungkus ikon supaya scale dan
                              rotate tidak ikut menggerakkan seluruh link. Kalau
                              animasi dipasang di `<Link>`, teks label ikut
                              bergerak dan terlihat bergetar.
                            */}
                            <motion.span
                              className="grid shrink-0 place-items-center"
                              initial={false}
                              animate={
                                active && !reducedMotion
                                  ? { scale: [1, 1.05, 1] }
                                  : { scale: 1, rotate: 0 }
                              }
                              transition={{ duration: 0.2, ease: 'easeOut' }}
                            >
                              <motion.span
                                className="grid place-items-center"
                                whileHover={reducedMotion ? undefined : { scale: 1.08 }}
                                whileTap={reducedMotion ? undefined : { scale: 0.96 }}
                                transition={{ duration: 0.15, ease: 'easeOut' }}
                              >
                                {/*
                                  Ukuran ikon 20px (`size-5`) dipakai di kedua
                                  mode. Versi lama memakai 18px saat label
                                  tampil dan 20px saat collapsed, jadi ikon
                                  ikut berubah ukuran hanya karena sidebar
                                  dilipat. Selain terlihat tidak sengaja,
                                  perubahan ukuran itu membuat kotak 44px di
                                  rail terasa sempit isinya.

                                  Hover ikon diputar lewat group-hover CSS, bukan
                                  state Framer Motion, supaya tidak perlu menyalakan
                                  hook per item. `Boxes` berputar penuh 360 derajat
                                  dalam 0.6s, `Settings2` seperempat putaran dalam
                                  0.3s: bentuknya tetap terbaca di kedua sudut.
                                */}
                                <Icon
                                  className={`
                                    size-5 transition-transform
                                    ${
                                      spin === 'slow'
                                        ? 'duration-[600ms] group-hover:rotate-[360deg]'
                                        : ''
                                    }
                                    ${
                                      spin === 'quarter'
                                        ? 'duration-300 group-hover:rotate-90'
                                        : ''
                                    }
                                  `}
                                  strokeWidth={2}
                                  aria-hidden="true"
                                />
                              </motion.span>
                            </motion.span>

                            {/*
                              Kolaps: label menyusut jadi `w-0` + `opacity-0`
                              + `overflow-hidden`, bukan `sr-only` atau `hidden`.

                              `sr-only` memotong elemen jadi 1px dan hasilnya
                              tidak bisa dianimasikan: perpindahan dari lebar
                              0 ke lebar penuh akan melompat, sementara elemen
                              aslinya tetap tertinggal di layout. `w-0` +
                              `overflow-hidden` membiarkan label menyusut
                              sambil opacity-nya menghilang, jadi sidebar terasa
                              menutup dengan benar. `pointer-events-none`
                              mencegah teks yang sedang menyusut menahan klik
                              di dalam rail.

                              Catatan aksesibilitas: `opacity-0` tidak
                              menyembunyikan teks dari screen reader, jadi nama
                              menu masih terbaca. Tooltip di collapsed memakai
                              `role="tooltip"` terpisah lewat portal Radix,
                              sehingga screen reader membacanya sebagai
                              keterangan tambahan, bukan pengulangan nama.
                            */}
                            <span
                              className={`
                                min-w-0 truncate transition-all duration-300 ease-out
                                ${showLabels ? '' : 'pointer-events-none w-0 overflow-hidden opacity-0'}
                              `}
                            >
                              {label}
                            </span>
                          </Link>
                        );

                        return (
                          <li key={to}>
                            {showLabels ? (
                              item
                            ) : (
                              /* Kolapsed: rail ikon tanpa label, jadi nama menu
                                 pindah ke tooltip yang muncul saat hover. Side
                                 `right` dipakai supaya tooltip keluar dari
                                 rail, bukan menimpa ikon di dalamnya. */
                              <Tooltip>
                                <TooltipTrigger asChild>{item}</TooltipTrigger>
                                <TooltipContent side="right" sideOffset={8} className={COLLAPSED_TOOLTIP}>
                                  {label}
                                </TooltipContent>
                              </Tooltip>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  </nav>

                  {/*
                    Garis pemisah sebelum footer. Tanpa margin atas: jarak ke
                    menu sudah dibawa `mb-6` milik `<nav>`, jadi menambah
                    margin lagi di sini akan menumpuk dua spasi yang sama.
                  */}
                  {showLabels ? null : <SidebarDivider />}

                  {/*
                    Info Perangkat - menempel ke bawah dengan `mt-auto`.

                    Kolapsed: kartu lama memakai `place-items-center` +
                    `py-3` tanpa lebar tetap, jadi isinya ikut melebar
                    memenuhi rail dan karena itu terlihat ngambang di tengah
                    bawah. Sekarang lebarnya dipatok 44px sama dengan item
                    menu, `mx-auto` supaya center, dan isinya ditumpuk
                    vertikal: ikon Cpu dengan dot status tepat di bawahnya.
                    Lebar yang sama dengan menu penting supaya kolom ikon di
                    rail terlihat lurus dari header sampai footer.
                  */}
                  {/*
                    Keluar di footer, bukan di dropdown bar atas. Bar atas
                    disibukkan kendali sesaat (cuaca, suara, status) dan
                    bisa diisi banyak hal tanpa terlihat, sedangkan akhir
                    sesi adalah aksi yang harus bisa ditemukan tanpa membuka
                    menu. Arahkan ke `/` (landing), bukan ke halaman lain:
                    setelah keluar tidak ada alasan tinggal di dashboard.
                  */}
                  {showLabels ? (
                    <div className="mt-auto flex flex-col gap-2">
                      <div className="rounded-[14px] border border-white/15 bg-white/12 p-3 text-[12px]">
                      <p className="flex items-center gap-1.5 text-[11px] tracking-[0.05em] text-white/65 uppercase">
                        <Cpu className="size-[14px] shrink-0" strokeWidth={2} aria-hidden="true" />
                        Perangkat
                      </p>
                      <p className="value-tabular mt-1.5 flex items-center gap-1.5 text-[12px] text-white">
                        <StatusDot online={online} />
                        {online ? firmware : 'ESP32 offline'}
                      </p>
                      <p className="value-tabular text-[12px] text-white/95">
                        Up {formatUptime(uptime)}
                      </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          logout();
                          navigate('/');
                        }}
                        className="flex w-full items-center justify-center gap-2 rounded-[10px] border border-white/15 bg-white/12 px-3 py-2 text-[13px] font-medium text-white transition-colors hover:bg-white/20"
                      >
                        <LogOut className="size-4" aria-hidden="true" />
                        Keluar
                      </button>
                    </div>
                  ) : (
                    <div className="mt-auto flex flex-col items-center gap-2">
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <div
                            className="flex size-11 flex-col items-center justify-center rounded-xl bg-white/10"
                            aria-label={`Perangkat ${online ? 'tersambung' : 'terputus'}`}
                          >
                          <Cpu className="size-4 text-white/90" strokeWidth={2} aria-hidden="true" />
                          <StatusDot online={online} className="mt-1" />
                        </div>
                      </TooltipTrigger>
                      <TooltipContent side="right" sideOffset={8} className={COLLAPSED_TOOLTIP}>
                        <span className="value-tabular">
                          {online ? firmware : 'ESP32 offline'} · Up {formatUptime(uptime)}
                        </span>
                      </TooltipContent>
                    </Tooltip>

                    <button
                      type="button"
                      onClick={() => {
                        logout();
                        navigate('/');
                      }}
                      aria-label="Keluar dari akun"
                      className="grid size-11 place-items-center rounded-xl bg-white/10 text-white/90 transition-colors hover:bg-white/20"
                    >
                      <LogOut className="size-4" aria-hidden="true" />
                    </button>
                    </div>
                  )}
                </div>
              </aside>
            </>
          )}

          {/*
            ===== MAIN CONTENT AREA =====

             Lebar sidebar dikirim lewat CSS variable, bukan `marginLeft`
            langsung, supaya aturan `lg:` Tailwind masih bisa dipakai: di
            mobile margin harus 0 karena sidebar jadi drawer, sedangkan di
            desktop margin mengikuti lebar sidebar.

            Rute immersive tidak direnderkan sidebar-nya, jadi margin harus 0
            juga di desktop. Tanpa itu layar penuh itu tertimpa ruang kosong
            sebesar sidebar yang tidak pernah muncul.

            Transisi margin memakai timing yang sama persis dengan transisi
            width sidebar, jadi konten bergerak bersama sidebar dan tidak
            terlihat menyusul atau mendahului.
          */}
          <div
            className={`
              relative flex min-w-0 flex-1 flex-col
              lg:transition-[margin] lg:duration-300 lg:ease-[cubic-bezier(0.4,0,0.2,1)]
              ${immersive ? 'lg:ml-0' : 'lg:ml-[var(--sidebar-w)]'}
            `}
          >
            {/* ===== BAR STATUS MELAYANG (pengganti navbar atas) ===== */}
            {immersive ? null : (
              /*
                Navbar horizontal dihapus: sidebar kiri sudah memuat navigasi
                yang sama, jadi dua tempat untuk menu yang sama hanya menambah
                tinggi dan ruang yang terbuang. Yang tersisa hanyalah kendali
                yang tidak punya tempat lain - tombol drawer untuk mobile,
                cuaca, suara, status perangkat, dan menu pengguna - floated di
                pojok kanan atas area konten supaya tidak menambah baris tinggi.
              */
              <div className="pointer-events-none absolute inset-x-0 top-0 z-40 flex h-16 items-center justify-between gap-3 px-4 lg:px-8">
                {/* Tombol drawer - hanya perlu di mobile, sidebar jadi drawer */}
                <button
                  type="button"
                  onClick={() => setDrawerOpen(true)}
                  aria-label="Buka menu"
                  aria-expanded={drawerOpen}
                  className="pointer-events-auto rounded-xl border border-[color:var(--color-border)] bg-[color:var(--color-surface-soft)]/85 p-2 text-[color:var(--color-fg-muted)] shadow-sm backdrop-blur-xl transition-colors hover:text-[color:var(--color-fg)] lg:hidden"
                >
                  <svg className="size-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <line x1="3" y1="6" x2="21" y2="6" />
                    <line x1="3" y1="12" x2="21" y2="12" />
                    <line x1="3" y1="18" x2="21" y2="18" />
                  </svg>
                </button>

                <span className="hidden lg:block" aria-hidden="true" />

                {/* Kendali: cuaca, suara, status perangkat, menu pengguna */}
                <div className="pointer-events-auto ml-auto flex items-center gap-3 rounded-2xl border border-[color:var(--color-border)] bg-[color:var(--color-surface-soft)]/85 px-3 py-1.5 shadow-sm backdrop-blur-xl">
                  <div className="hidden sm:block">
                    <WeatherOverlay />
                  </div>
                  <SoundToggle />
                  <Badge
                    variant={online ? 'success' : 'destructive'}
                    className="gap-1.5 border-[color:color-mix(in_oklab,currentColor_45%,transparent)]"
                  >
                    {online ? (
                      <Wifi className="size-3.5" aria-hidden="true" />
                    ) : (
                      <WifiOff className="size-3.5" aria-hidden="true" />
                    )}
                    {online ? 'ESP32 online' : 'ESP32 offline'}
                    <span className="sr-only">
                      {connected ? 'Socket server tersambung' : 'Socket server terputus'}
                    </span>
                  </Badge>

                  {/* User menu */}
                  <div ref={userMenuRef} className="relative">
                    <button
                      type="button"
                      onClick={() => setUserMenuOpen((v) => !v)}
                      aria-expanded={userMenuOpen}
                      aria-haspopup="menu"
                      className="flex items-center gap-2 rounded-[10px] px-2 py-1.5 text-left transition-colors hover:bg-[color:var(--color-surface-raised)]"
                    >
                      <span className="grid size-7 place-items-center rounded-full bg-[color:var(--color-surface-raised)] text-[12px] font-semibold uppercase">
                        {userName?.[0] ?? '?'}
                      </span>
                      <span className="hidden text-[13px] sm:block">{userName ?? 'Pengguna'}</span>
                    </button>

                    {userMenuOpen && (
                      <div
                        role="menu"
                        className="glass-strong absolute right-0 mt-2 w-52 overflow-hidden p-1.5"
                      >
                        <div className="px-2.5 py-2">
                          <p className="text-[13px] font-medium">{userName}</p>
                          <p className="truncate text-[12px] text-[color:var(--color-fg-subtle)]">
                            {userEmail}
                          </p>
                          <p
                            className={`
                              mt-1 inline-block rounded-full px-2 py-0.5 text-[11px] font-semibold uppercase
                              ${isAdmin ? 'text-[color:var(--color-canopy-deep)]' : 'text-[color:var(--color-fg-subtle)]'}
                            `}
                          >
                            {isAdmin ? 'Admin' : userRole ?? 'User'}
                          </p>
                        </div>
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            logout();
                            setUserMenuOpen(false);
                            navigate('/');
                          }}
                          className="w-full rounded-lg px-2.5 py-2 text-left text-[13px] text-[color:var(--color-destructive)] transition-colors hover:bg-[color:var(--color-surface)]"
                        >
                          Keluar
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* ===== MAIN CONTENT ===== */}
            <main
              className={
                immersive
                  ? 'relative min-h-dvh min-w-0 overflow-y-auto'
                  : fullBleed
                    // Tanpa padding horizontal dan tanpa batas lebar: canvas 3D
                    // dan panelnya mengisi lebar penuh sampai garis sidebar.
                    // `pt-20` tetap ada supaya bar status melayang tidak menutupi
                    // isi, dan `pb` cukup untuk jarak antar section.
                    ? 'min-w-0 flex-1 pb-10 pt-20'
                    : 'min-w-0 flex-1 px-6 pb-8 pt-20 lg:px-8'
              }
            >
              {fullBleed ? (
                children
              ) : (
                <div className="mx-auto max-w-7xl">{children}</div>
              )}
            </main>
          </div>
        </div>
      </div>
  );
}

export function LoginBackdrop({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative min-h-dvh overflow-hidden bg-[color:var(--color-bg-deep)]">
      <GreenhouseBackdrop />
      <div className="relative z-10 mx-auto flex min-h-dvh w-full max-w-md items-center px-4 py-10">
        {children}
      </div>
    </div>
  );
}
