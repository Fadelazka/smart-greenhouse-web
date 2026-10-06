import { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { ArrowRight, Radio, Thermometer, Waves, Leaf, Zap, Shield, Github, Twitter, Mail } from 'lucide-react';
import { IntroVeil } from '@/components/intro/IntroVeil';
import { LandingBackground } from '@/components/landing/LandingBackground';
import { VideoBackground } from '@/components/landing/VideoBackground';
import { WelcomeMarquee } from '@/components/landing/WelcomeMarquee';
import {
  REVEAL_VIEWPORT,
  RISE,
  RevealHeading,
  STAGGER,
} from '@/components/landing/ScrollReveal';
import { BpsStatsSection } from '@/components/bps/BpsStatsSection';
import { RootIndicator } from '@/components/landing/RootIndicator';
import { CtaSprout } from '@/components/landing/CtaSprout';
import { useAuthStore } from '@/store/authStore';
import { useReducedMotion } from '@/hooks/useReducedMotion';

const LINKS = [
  { to: '/', label: 'Beranda' },
  { to: '/dashboard', label: 'Dashboard' },
  { to: '/visualisasi', label: 'Visualisasi 3D' },
  { to: '/riwayat', label: 'Riwayat' },
  { to: '/log', label: 'Log Aktivitas' },
  { to: '/pengaturan', label: 'Pengaturan' },
] as const;

gsap.registerPlugin(ScrollTrigger);

const STATS = [
  { icon: Radio, label: '24/7 Monitor' },
  { icon: Thermometer, label: '3 Sensor' },
  { icon: Waves, label: 'Real-time' },
];

const FEATURES = [
  {
    icon: Leaf,
    title: 'Pantau Kondisi Real-time',
    desc: 'Suhu, kelembapan udara, dan kelembapan tanah terupdate tiap 2 detik dengan animasi count-up dan sparkline.',
    color: 'var(--color-canopy)',
  },
  {
    icon: Zap,
    title: 'Kontrol Aktuator Lengkap',
    desc: 'Pompa air, kipas angin, dan lampu grow light. Bisa dikontrol manual, dengan konfirmasi dulu sebelum menyala.',
    color: 'var(--color-sun)',
  },
  {
    icon: Shield,
    title: 'Log & Riwayat Transparan',
    desc: 'Setiap aksi tercatat: siapa, kapan, apa yang diubah. Grafik history 1 jam–7 hari dengan ekspor CSV.',
    // `--color-sky` tidak pernah didefinisikan di index.css, jadi nilai ini
    // selalu fell back ke inherit dan ikon tidak pernah dapat warnanya.
    color: 'var(--color-water)',
  },
];

const HOW_IT_WORKS = [
  {
    step: '01',
    title: 'Pasang & Nyala',
    desc: 'ESP32 terhubung ke sensor DHT22, sensor kelembapan tanah, relay pompa, kipas, dan lampu. Cukup colok ke listrik.',
  },
  {
    step: '02',
    title: 'Koneksi Otomatis',
    desc: 'Perangkat konek ke WiFi, publish telemetry ke broker MQTT lokal. Dashboard terima data via Socket.io real-time.',
  },
  {
    step: '03',
    title: 'Atur & Pantau',
    desc: 'Tentukan batas ideal di halaman Pengaturan. Mode otomatis biarkan ESP32 memutuskan sendiri.',
  },
  {
    step: '04',
    title: 'Analisis & Optimasi',
    desc: 'Lihat tren 24 jam, bandingkan periode, unduh CSV untuk laporan. Log aktivitas siap audit kapan saja.',
  },
];

const FOOTER_LINKS = [
  { label: 'GitHub', href: 'https://github.com', icon: Github },
  { label: 'Twitter', href: 'https://twitter.com', icon: Twitter },
  { label: 'Email', href: 'mailto:hello@greenhouse.local', icon: Mail },
];

/*
  `STAGGER` diambil dari `ScrollReveal`, bukan didefinisikan lagi di sini.
  Nilai 0,1 dipakai dua tempat: urutan entrance hero (heading, subheading, CTA,
  stat strip) dan urutan kartu di section di bawah hero. Dua konstanta dengan
  nilai sama akan menyimpang begitu salah satu diubah.
*/

export function Landing() {
  const heroRef = useRef<HTMLElement | null>(null);
  const reducedMotion = useReducedMotion();
  const token = useAuthStore((s) => s.token);

  useEffect(() => {
    if (reducedMotion) return;

    const hero = heroRef.current;
    if (!hero) return;

    const context = gsap.context(() => {
      const layers = gsap.utils.toArray<HTMLElement>('[data-parallax]');

      layers.forEach((layer, index) => {
        const yPercent = -(8 + index * 6);

        gsap.to(layer, {
          yPercent,
          ease: 'none',
          scrollTrigger: {
            trigger: hero,
            start: 'top top',
            end: 'bottom top',
            scrub: 0.5,
          },
        });
      });
    }, hero);

    return () => context.revert();
  }, [reducedMotion]);

  const enter = (delay: number) =>
    reducedMotion
      ? {}
      : {
          initial: { opacity: 0, y: 16 },
          animate: { opacity: 1, y: 0 },
          transition: { duration: 0.6, delay, ease: [0, 0, 0.2, 1] as const },
        };

  const scrollToFeatures = () => {
    const el = document.getElementById('fitur');
    el?.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <>
      <IntroVeil />
      {/*
        Video background di-mount DI SINI, di luar `<LandingBackground>` dan
        di luar `<main>`, tepat di root komponen. Alasannya dua:

        1. `<main>` tidak diberi background, jadi video fixed di -z-10 kelihatan
           sampai ke hero.
        2. Setiap section di bawah hero punya latar solid sendiri, jadi begitu
           user scroll ke bawah, section itu menutupi video. Hasilnya video
           hanya jadi latar hero, bukan seluruh halaman.

        Kalau video dipasang di dalam `<section>` hero, lebarnya akan ikut
        terpotong `max-w-7xl` dan muncul strip warna di sisi layar.
      */}
      <VideoBackground />
      <LandingBackground>
        <main className="relative min-h-dvh overflow-x-clip">
          {/* ===== HERO SECTION ===== */}
          <section
            ref={heroRef}
            aria-labelledby="hero-title"
            className="relative z-10 mx-auto flex min-h-dvh w-full max-w-7xl flex-col items-center px-5 pt-20 pb-16 text-center sm:px-8 sm:pt-24 lg:pb-20"
          >
            {/* Badge status */}
            <motion.p
              {...enter(0)}
              className="mb-6 inline-flex items-center gap-2 rounded-full border border-[color:var(--color-border-strong)] bg-[color:color-mix(in_oklab,var(--color-surface)_60%,transparent)] px-4 py-1.5 text-[12px] text-[color:var(--color-fg-muted)] backdrop-blur"
            >
              <span className="relative flex size-2">
                <span className="absolute inset-0 animate-ping rounded-full bg-[color:var(--color-canopy)] opacity-70" />
                <span className="relative inline-flex size-2 rounded-full bg-[color:var(--color-canopy)]" />
              </span>
              Greenhouse online · telemetry tiap 2 detik
            </motion.p>

            {/* Main headline */}
            <motion.h1
              {...enter(STAGGER)}
              id="hero-title"
              className="max-w-4xl text-[clamp(36px,8vw,80px)] leading-[1.05] text-balance font-[family-name:var(--font-display)] font-bold"
            >
              Kendalikan rumah hijau Anda
              <br />
              <span className="text-[color:var(--color-canopy)]">dari ujung jari.</span>
            </motion.h1>

            {/* Subheadline */}
            <motion.p
              {...enter(STAGGER * 2)}
              className="mt-6 max-w-2xl text-[clamp(16px,2.2vw,22px)] text-pretty text-[color:var(--color-fg-muted)] leading-relaxed"
            >
              Suhu, kelembapan udara, dan kelembapan tanah dipantau setiap dua detik.
              Pompa, kipas, dan lampu grow light dikendalikan dari satu panel.
            </motion.p>

            {/* CTA Buttons */}
            <motion.div {...enter(STAGGER * 3)} className="mt-10 flex flex-col sm:flex-row items-center justify-center gap-4">
              <Link
                to={token ? '/dashboard' : '/login'}
                className="ripple-host group inline-flex items-center gap-2 rounded-[12px] bg-[color:var(--color-canopy)] px-8 py-4 text-[16px] font-semibold text-[color:var(--color-bg-deep)] transition-all hover:bg-[color:var(--color-canopy-deep)] hover:shadow-[0_12px_40px_-12px_var(--color-canopy)] cursor-pointer"
              >
                {token ? 'Buka dashboard' : 'Masuk ke dashboard'}
                <ArrowRight
                  className="size-5 transition-transform duration-200 group-hover:translate-x-1"
                  aria-hidden="true"
                />
              </Link>

              <button
                type="button"
                onClick={scrollToFeatures}
                className="inline-flex items-center gap-2 rounded-[12px] border-2 border-[color:var(--color-border-strong)] bg-transparent px-8 py-4 text-[16px] font-medium text-[color:var(--color-fg)] transition-all hover:border-[color:var(--color-canopy)] hover:text-[color:var(--color-canopy)] hover:bg-[color:color-mix(in_oklab,var(--color-canopy)_8%,transparent)] cursor-pointer"
              >
                Jelajahi fitur
                <ArrowRight className="size-5" aria-hidden="true" />
              </button>
            </motion.div>

            {/*
                Pita statistik di bawah hero.

                Dua perubahan dari versi lama.

                1. Dari `dl`/`dd` menjadi `ul`/`li`.
                   Versi lama memakai `<dl>` berisi `<dd>` tanpa satu pun `<dt>`.
                   Definition list tanpa pasangan term-definition tidak valid dan
                   dibaca screen reader sebagai struktur yang tidak punya makna.
                   Isinya memang daftar fakta, bukan pasangan istilah-definisi,
                   jadi `ul` yang benar. Sekalian memberi elemen motion alami
                   untuk stagger.

                2. `<ul>` sendiri tidak dianimasikan.
                   Sebelumnya seluruh pita masuk sebagai satu blok lewat
                   `{...enter(STAGGER * 4)}`. Kalau sekarang tiap `<li>` ikut
                   `animate`, kedua lapis opacity akan saling dikalikan, persis
                   bug yang baru saja dibongkar di section Fitur Utama. Jadi
                   wrapper dibiarkan diam dan hanya item-nya yang bergerak.

                Offset `STAGGER * 4` dipertahankan supaya urutannya tidak
                berubah relative terhadap elemen hero lain: strip ini tetap
                muncul paling akhir, lalu item-nya muncul satu per satu.
              */}
              <ul className="mt-14 grid max-w-4xl grid-cols-1 gap-3 sm:grid-cols-3">
                {STATS.map(({ icon: Icon, label }, index) => (
                  <motion.li
                    key={label}
                    initial={reducedMotion ? false : { opacity: 0, y: RISE }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{
                      duration: 0.5,
                      delay: reducedMotion ? 0 : STAGGER * 4 + index * STAGGER,
                      ease: [0, 0, 0.2, 1],
                    }}
                    whileHover={{ scale: 1.05 }}
                    className="glass group flex cursor-default items-center justify-center gap-2 px-5 py-4 text-[14px]
                      transition-[background-color,border-color,box-shadow] duration-300
                      hover:bg-[color:var(--color-surface-raised)]
                      hover:border-[color:var(--color-canopy)]/40
                      hover:shadow-[0_18px_38px_-16px_rgba(20,52,42,0.45)]"
                  >
                    <Icon
                      className="size-5 shrink-0 text-[color:var(--color-canopy)]
                        transition-transform duration-300
                        group-hover:scale-110 group-hover:rotate-6"
                      aria-hidden="true"
                    />
                    <span className="m-0 font-medium text-[color:var(--color-fg)] transition-colors duration-300 group-hover:text-[color:var(--color-canopy-deep)]">
                      {label}
                    </span>
                  </motion.li>
                ))}
              </ul>

            {/*
              Scroll indicator "Gulir ke bawah" + dua ornamen daun besar di
              sudut bawah hero dihapus. Halaman ini panjang dan punya footer
              sendiri, jadi penunjuk arah scroll tidak lagi dibutuhkan, dan
              ornamen sudut ikut terbaca sebagai tanaman yang selalu tampil di
              paling bawah - persis yang sempat dikeluhkan soal posisi animasi
              daun. Tanaman yang tumbuh sekarang hanya ada di card CTA
              "Siap memulai?", lewat `<CtaSprout />` di bawah.
            */}
          </section>

          {/*
            Semua section di bawah hero dibungkus satu `<div>` berlatar solid
            penuh (hijau muda #f0fdf4). Fungsinya menutupi video `fixed` begitu
            user scroll ke bawah, jadi video benar-benar hanya jadi latar hero.

            `relative z-10` dipakai supaya wrapper ini berada di atas video
            (-z-10) dan overlay (-z-[5]).
          */}
          <div className="relative z-10 bg-[color:var(--color-bg)]">
          {/*
            Pita berjalan "SELAMAT DATANG DI PRODUK KAMI". Diletakkan sebagai
            anak pertama wrapper ini, tepat di bawah hero dan di atas section
            "Fitur Utama".

            Wrapper `bg-[color:var(--color-bg)]` berwarna hijau muda terang, jadi
            pita hitam kehijauan di dalamnya terbaca sebagai batas yang jelas
            antara dua area, bukan sekadar dekorasi yang menyatu. Pita memakai
            latar sendiri karena warnanya tidak cocok dengan wrapper terang.
          */}
          <WelcomeMarquee />

          {/* ===== FEATURES SECTION ===== */}
          <section
            id="fitur"
            aria-labelledby="fitur-title"
            className="relative z-10 mx-auto w-full max-w-7xl px-5 py-20 sm:px-8 lg:py-28"
          >
            <RevealHeading
              id="fitur-title"
              title="Fitur Utama"
              subtitle="Semua yang Anda butuhkan untuk mengelola greenhouse modern dalam satu dashboard."
            />

            {/*
              Kartu tidak lagi dibungkus satu `motion.div` besar.
              Sebelumnya heading, subheading, dan seluruh kartu berada di dalam
              satu pembungkus yang ikut `whileInView`, sementara tiap kartu juga
              punya animasi sendiri. Dua lapis opacity itu saling dikalikan:
              opacity kartu terakhir = opacity pembungkus dikali opacity kartu,
              jadi kartu dengan delay terbesar ikut pudar dua kali dan terlihat
              seperti masuk terlambat. Memecah heading dari kartu mengembalikan
              urutan yang diinginkan: judul, subheading, lalu kartu stagger.
            */}
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {FEATURES.map((feature, index) => (
                <motion.article
                  key={feature.title}
                  initial={reducedMotion ? false : { opacity: 0, y: RISE }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={REVEAL_VIEWPORT}
                  transition={{ duration: 0.5, delay: reducedMotion ? 0 : index * STAGGER, ease: [0, 0, 0.2, 1] }}
                  className="glass group p-6"
                >
                  <div
                    className="mb-4 inline-flex size-12 items-center justify-center rounded-xl"
                    style={{ backgroundColor: `color-mix(in oklab, ${feature.color} 18%, transparent)`, color: feature.color }}
                  >
                    <feature.icon className="size-6" aria-hidden="true" />
                  </div>
                  <h3 className="mb-2 text-[17px] font-semibold text-[color:var(--color-fg)]">{feature.title}</h3>
                  <p className="text-[14px] leading-relaxed text-[color:var(--color-fg-muted)]">{feature.desc}</p>
                  <div className="mt-4 h-0.5 w-full bg-[color:var(--color-border)] transition-colors duration-300 group-hover:bg-[color:var(--color-canopy)]" />
                </motion.article>
              ))}
            </div>
          </section>

          {/* ===== HOW IT WORKS SECTION ===== */}
          <section
            id="cara-kerja"
            aria-labelledby="cara-kerja-title"
            className="relative z-10 mx-auto w-full max-w-7xl px-5 py-20 sm:px-8 lg:py-28 bg-[color:var(--color-surface)]"
          >
            <RevealHeading
              id="cara-kerja-title"
              title="Cara Kerja"
              subtitle="Empat langkah sederhana dari pasang hingga analisis data."
            />

            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
              {HOW_IT_WORKS.map((item, index) => (
                <motion.article
                  key={item.step}
                  initial={reducedMotion ? false : { opacity: 0, y: RISE }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={REVEAL_VIEWPORT}
                  transition={{ duration: 0.5, delay: reducedMotion ? 0 : index * STAGGER, ease: [0, 0, 0.2, 1] }}
                  className="glass relative p-6"
                >
                  <span className="absolute -top-3 left-6 inline-flex size-10 items-center justify-center rounded-full bg-[color:var(--color-canopy)] text-[14px] font-bold text-[color:var(--color-bg-deep)] font-[family-name:var(--font-display)]">
                    {item.step}
                  </span>
                  <h3 className="mt-6 text-[17px] font-semibold text-[color:var(--color-fg)]">{item.title}</h3>
                  <p className="mt-2 text-[14px] leading-relaxed text-[color:var(--color-fg-muted)]">{item.desc}</p>
                </motion.article>
              ))}
            </div>
          </section>

          {/* ===== BPS STATS SECTION ===== */}
          <section
            id="data-bps"
            aria-labelledby="bps-title"
            className="relative z-10 mx-auto w-full max-w-7xl px-5 py-20 sm:px-8 lg:py-28"
          >
            <RevealHeading
              id="bps-title"
              title="Data Pertanian Nasional (BPS)"
              subtitle="Ringkasan statistik luas tanaman, produksi, dan produktivitas dari Badan Pusat Statistik."
              className="mx-auto mb-12 max-w-2xl text-center"
            />

            {/*
              `BpsStatsSection` sudah punya animasi sendiri berbasis `useInView`
              dan sudah menghormati reduced motion. Jadi section ini tidak
              membungkusnya dalam pembungkus `whileInView` seperti dulu: dua
              trigger yang tumpang tindih membuat kartu BPS ikut pudar dua kali.
            */}
            <BpsStatsSection />
          </section>

          {/* ===== CTA SECTION ===== */}
          <section
            id="cta"
            className="relative z-10 mx-auto w-full max-w-7xl px-5 py-20 sm:px-8 lg:py-28"
          >
{/*
              Kartu CTA tetap satu blok animasi, bukan dipecah per elemen: di sini
              judul, penjelasan, dan dua tombolnya memang harus muncul
              bersamaan sebagai satu ajakan. Yang disamakan dengan section lain
              hanya trigger (`amount: 0.3`) dan dukungan reduced motion.
            */}
            <motion.div
              initial={reducedMotion ? false : { opacity: 0, y: RISE }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={REVEAL_VIEWPORT}
              transition={{ duration: 0.6, ease: [0, 0, 0.2, 1] }}
              className="relative overflow-hidden rounded-2xl border border-[color:var(--color-border)] bg-[color:var(--color-surface)] p-8 shadow-[0_24px_70px_-40px_rgba(20,52,42,0.45)] sm:p-12 lg:p-16"
            >
              {/* Decorative gradient blobs */}
              <div className="pointer-events-none absolute inset-0" aria-hidden="true">
                <div className="absolute -top-20 -right-20 size-[300px] rounded-full bg-[color:var(--color-canopy)]/20 blur-3xl" />
                <div className="absolute -bottom-20 -left-20 size-[250px] rounded-full bg-[color:var(--color-water)]/20 blur-3xl" />
              </div>

              <div className="relative z-10 text-center max-w-2xl mx-auto">
                {/*
                  Warna teks section ini memakai `--color-fg` (Forest Dark),
                  bukan `--color-bg-deep`. Token `--color-bg-deep` bernilai
                  #dcfce7 (Light Mint), jadi dipakai sebagai warna teks di sini
                  hasilnya teks nyaris putih di atas kartu putih: judul dan
                  tombol sekunder praktis tidak terbaca. Token itu memang
                  untuk latar, bukan untuk teks.
                */}
                <h2 className="text-[clamp(24px,4vw,36px)] font-[family-name:var(--font-display)] font-bold text-[color:var(--color-fg)]">
                  Siap memulai?
                </h2>
                <p className="mt-4 text-[clamp(15px,2vw,18px)] text-[color:var(--color-fg-muted)] leading-relaxed">
                  Buka dashboard, atur batas ideal, dan kendalikan greenhouse Anda hari ini.
                </p>
                <div className="relative z-10 mt-8 flex flex-col sm:flex-row items-center justify-center gap-4">
                  {/*
                    Tombol utama: hijau kanopi solid + teks putih.
                    Sebelumnya `bg-bg-deep` (Light Mint) dengan teks
                    `--color-canopy` di atasnya, jadi hijau tua di atas hijau
                    sangat muda - kontras di bawah ambang baca.
                  */}
                  <Link
                    to={token ? '/dashboard' : '/login'}
                    className="ripple-host group inline-flex items-center gap-2 rounded-[12px] bg-[color:var(--color-canopy)] px-8 py-4 text-[16px] font-semibold text-white transition-all hover:bg-[color:var(--color-canopy-deep)] hover:shadow-[0_12px_40px_-12px_rgba(20,52,42,0.5)] cursor-pointer"
                  >
                    {token ? 'Masuk ke Dashboard' : 'Mulai Sekarang'}
                    <ArrowRight
                      className="size-5 transition-transform duration-200 group-hover:translate-x-1"
                      aria-hidden="true"
                    />
                  </Link>

                  {/*
                    Tombol sekunder: teks gelap + border gelap, tanpa
                    latar. `border-bg-deep/30` di atas kartu putih nyaris tak
                    terlihat dan teksnya terang, jadi tombol ini hilang
                    meskipun ada di DOM.
                  */}
                  <a
                    href="https://github.com"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 rounded-[12px] border-2 border-[color:var(--color-fg-muted)] bg-transparent px-8 py-4 text-[16px] font-medium text-[color:var(--color-fg)] transition-all hover:border-[color:var(--color-fg)] hover:bg-[color:var(--color-fg)]/5 cursor-pointer"
                  >
                    Lihat Source Code
                    <Github className="size-5" aria-hidden="true" />
                  </a>
                </div>

                {/*
                  Tanaman tumbuh tepat di bawah baris tombol CTA, bukan lagi di
                  paling bawah halaman. `CtaSprout` dekoratif (`aria-hidden`,
                  `pointer-events-none`) sehingga tidak menutupi atau memblokir
                  klik tombol, dan tetap sopan terhadap
                  `prefers-reduced-motion`.
                */}
                <CtaSprout />
              </div>
            </motion.div>
          </section>

          {/* ===== FOOTER ===== */}
          <footer className="relative z-10 border-t border-[color:var(--color-border)] bg-[color:var(--color-surface)]">
            <div className="mx-auto max-w-7xl px-5 py-12 sm:px-8 lg:py-16">
              <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
                {/* Brand */}
                <div className="lg:col-span-1">
                  <Link to="/" className="flex items-center gap-2.5 mb-4">
                    <span className="grid size-9 place-items-center rounded-xl bg-[color:var(--color-canopy)] text-[color:var(--color-bg-deep)]">
                      <Leaf className="size-5" aria-hidden="true" />
                    </span>
                    <span>
                      <span className="block font-[family-name:var(--font-display)] text-[15px] leading-tight font-semibold">Smart Greenhouse</span>
                      <span className="block text-[11px] text-[color:var(--color-fg-subtle)]">IoT Monitoring</span>
                    </span>
                  </Link>
                  <p className="text-[13px] text-[color:var(--color-fg-muted)] leading-relaxed max-w-xs">
                    Dashboard monitoring & kontrol greenhouse berbasis ESP32 dengan MQTT, Socket.io, dan React.
                  </p>
                  <div className="mt-6 flex gap-4">
                    {FOOTER_LINKS.map((link) => (
                      <a
                        key={link.label}
                        href={link.href}
                        target={link.href.startsWith('http') ? '_blank' : undefined}
                        rel={link.href.startsWith('http') ? 'noopener noreferrer' : undefined}
                        className="text-[color:var(--color-fg-subtle)] hover:text-[color:var(--color-canopy)] transition-colors"
                        aria-label={link.label}
                      >
                        <link.icon className="size-5" aria-hidden="true" />
                      </a>
                    ))}
                  </div>
                </div>

                {/* Navigation */}
                <nav aria-label="Navigasi footer">
                  <h3 className="text-[13px] font-semibold uppercase tracking-wider text-[color:var(--color-fg-subtle)] mb-4">Navigasi</h3>
                  <ul className="flex flex-col gap-2">
                    {LINKS.filter((l) => l.to !== '/').map((link) => (
                      <li key={link.to}>
                        <Link
                          to={link.to}
                          className="text-[14px] text-[color:var(--color-fg-muted)] hover:text-[color:var(--color-canopy)] transition-colors"
                        >
                          {link.label}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </nav>

                {/* Features */}
                <div>
                  <h3 className="text-[13px] font-semibold uppercase tracking-wider text-[color:var(--color-fg-subtle)] mb-4">Fitur</h3>
                  <ul className="flex flex-col gap-2">
                    <li><Link to="/dashboard" className="text-[14px] text-[color:var(--color-fg-muted)] hover:text-[color:var(--color-canopy)] transition-colors">Dashboard Real-time</Link></li>
                    <li><Link to="/riwayat" className="text-[14px] text-[color:var(--color-fg-muted)] hover:text-[color:var(--color-canopy)] transition-colors">Riwayat & Grafik</Link></li>
                    <li><Link to="/log" className="text-[14px] text-[color:var(--color-fg-muted)] hover:text-[color:var(--color-canopy)] transition-colors">Log Aktivitas</Link></li>
                    <li><Link to="/visualisasi" className="text-[14px] text-[color:var(--color-fg-muted)] hover:text-[color:var(--color-canopy)] transition-colors">Visualisasi 3D</Link></li>
                    <li><Link to="/pengaturan" className="text-[14px] text-[color:var(--color-fg-muted)] hover:text-[color:var(--color-canopy)] transition-colors">Pengaturan</Link></li>
                  </ul>
                </div>

                {/* Legal / Info */}
                <div>
                  <h3 className="text-[13px] font-semibold uppercase tracking-wider text-[color:var(--color-fg-subtle)] mb-4">Informasi</h3>
                  <ul className="flex flex-col gap-2 text-[14px] text-[color:var(--color-fg-muted)]">
                    <li>Versi 1.0.0 (Development)</li>
                    <li>Lisensi MIT</li>
                    <li>Dibangun dengan React 19 + Vite 7</li>
                    <li>Tailwind CSS 4 + shadcn/ui</li>
                  </ul>
                </div>
              </div>

              {/* Bottom bar */}
              <div className="mt-12 pt-8 border-t border-[color:var(--color-border)] flex flex-col sm:flex-row items-center justify-between gap-4">
                <p className="text-[12px] text-[color:var(--color-fg-subtle)] text-center sm:text-left">
                  © 2025 Smart IoT Greenhouse. Dibuat untuk keperluan skripsi & pembelajaran.
                </p>
                <p className="text-[12px] text-[color:var(--color-fg-subtle)] text-center sm:text-right">
                  Greenhouse Malam · Design tokens dari PLANNING.md
                </p>
              </div>
            </div>
          </footer>

          <div className="mt-14">
            <RootIndicator />
          </div>
          </div>
        </main>
      </LandingBackground>
    </>
  );
}