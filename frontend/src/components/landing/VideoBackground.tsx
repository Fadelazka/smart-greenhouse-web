import { useCallback, useEffect, useRef, useState } from 'react';
import { useReducedMotion } from '@/hooks/useReducedMotion';

/**
 * Background video untuk halaman Beranda.
 *
 * Semua layer `fixed` full viewport dan komponen ini di-mount di root
 * `<Landing />`, di luar `<main>`, jadi lebarnya tidak pernah terpotong
 * `max-w-7xl` milik section hero.
 *
 * Susunan layer (dari belakang ke depan):
 *   -z-[11] gradien hijau   -> dasar + fallback
 *   -z-10  <video>          -> dekoratif, tidak bisa diinteraksi
 *   -z-[5]  overlay putih   -> jaga kontras teks hero
 *    z-10  isi halaman      -> judul, tombol, section
 *
 * Video hanya kelihatan di area hero karena `<main>` sendiri tidak diberi
 * background, sedangkan section di bawah hero punya latar solid sendiri.
 *
 * Kenapa `object-cover` TIDAK memotong isi videonya:
 * file sumber 16:9 (1280x720) sudah di-pad jadi 4:3 (1280x1080) saat
 * build, dengan video asli di tengah dan sisanya diisi versi blur dari
 * video yang sama. Jadi saat viewport lebih lebar dari 4:3, yang ter-crop
 * oleh `object-cover` hanyalah area blur, bukan frame videonya.
 *
 * Yang dijaga di sini:
 * - `preload="metadata"`, jadi browser tidak langsung menarik seluruh file.
 * - Video baru `play()` saat layer ini terlihat, `pause()` saat keluar
 *   viewport atau tab disembunyikan.
 * - `prefers-reduced-motion: reduce` -> video tidak dirender sama sekali,
 *   diganti poster statis di atas gradien.
 * - File video belum ada / gagal load -> turun ke gradien hijau, tidak crash.
 * - Semua lapisan dekoratif memakai `aria-hidden` + `pointer-events-none`,
 *   jadi tombol "Masuk ke dashboard" tetap bisa diklik.
 */

/** Sumber video: WebM (lebih kecil) dicoba lebih dulu, MP4 sebagai cadangan. */
const SOURCES = [
  { src: '/videos/greenhouse-bg.webm', type: 'video/webm' },
  { src: '/videos/greenhouse-bg.mp4', type: 'video/mp4' },
];

/** Thumbnail: dipakai sebagai `poster` dan sebagai gambar statis saat reduced motion. */
const POSTER = '/videos/greenhouse-bg-poster.jpg';

/**
 * Gradien hijau lembut: dasar halaman, sekaligus fallback saat video gagal.
 *
 * Karena file video sudah 4:3 (video 16:9 di tengah + blur atas/bawah),
 * area ini nyaris tak terlihat di layar normal; ia tetap dipakai sebagai
 * jaring pengaman kalau video gagal dimuat atau viewport sangat lebar.
 */
const BASE_GRADIENT = 'linear-gradient(135deg, #f0fdf4 0%, #dcfce7 30%, #ffffff 100%)';

/**
 * Lapisan full viewport.
 *
 * Komponen ini di-mount langsung di root `<Landing />`, DI LUAR `<main>` dan
 * DI LUAR section hero. Alasannya:`hero` memakai `max-w-7xl`, jadi kalau video
 * dipatok ke `inset-0` di dalam section itu, lebarnya ikut terpotong
 * `max-w-7xl` dan muncul strip warna di sisi layar lebar.
 *
 * `fixed` + `w-screen h-screen` + `left-0 top-0` membuat video selalu
 * setinggi dan selebar viewport, menempel ke tepi browser tanpa margin.
 * `inset-0` tetap disertakan sebagai pengaman kalau `h-screen`/`w-screen`
 * gagal resolve.
 *
 * `overflow-x` TIDAK dipasang di `html`/`body` dengan sengaja: `overflow-x:
 * hidden` di `body` bisa ikut memotong elemen `fixed` dan justru
 * memunculkan strip yang persis seperti yang ingin kita hilangkan.
 *
 * `object-cover` tetap dipakai supaya video selalu memenuhi layar penuh
 * tanpa letterbox hitam. Untuk menutupi fakta viewport dan 4:3 tidak
 * pernah sama persis, file video sudah disiapkan 4:3: frame 16:9 asli
 * duduk di tengah, sisanya adalah versi blur dari video yang sama.
 * Konsekuensinya saat layar lebih lebar dari 4:3, `object-cover` memotong
 * area blur saja dan frame video tetap terlihat utuh.
 */
const FULLSCREEN = 'fixed inset-0 left-0 top-0 h-screen w-screen';

/**
 * Lapisan statis untuk dua kondisi tanpa video: pengguna minta reduced motion,
 * atau file video tidak ada/gagal dimuat.
 *
 * Poster sengaja dipasang lewat `background-image`, bukan `<img>`: kalau file
 * poster belum ada, layer ini kosong tanpa ikon gambar rusak, dan gradien di
 * bawahnya tetap terlihat.
 */
function StaticFallback() {
  return (
    <div aria-hidden="true" className={`${FULLSCREEN} -z-[5]`}>
      <div className="absolute inset-0" style={{ background: BASE_GRADIENT }} />
      <div
        className="absolute inset-0 bg-cover bg-center opacity-35"
        style={{ backgroundImage: `url("${POSTER}")` }}
      />
    </div>
  );
}

export function VideoBackground() {
  const reducedMotion = useReducedMotion();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [videoFailed, setVideoFailed] = useState(false);

  /** Sekali gagal sudah cukup: pindah permanen ke fallback, jangan coba lagi. */
  const handleFailure = useCallback(() => setVideoFailed(true), []);

  useEffect(() => {
    if (reducedMotion || videoFailed) return;
    const video = videoRef.current;
    if (!video) return;

    const safePlay = () => {
      // Autoplay bisa ditolak browser (hemat data, tab belum pernah
      // diinteraksi). Tidak apa-apa: gradien di bawah video sudah tampil.
      void video.play().catch(() => {});
    };

    // Hemat decode: video hanya jalan saat benar-benar terlihat di layar.
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) safePlay();
          else video.pause();
        }
      },
      { threshold: 0.05 },
    );
    observer.observe(video);

    // Tab disembunyikan: hentikan video supaya CPU/GPU tidak terbuang.
    const onVisibilityChange = () => (document.hidden ? video.pause() : safePlay());
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      observer.disconnect();
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [reducedMotion, videoFailed]);

  // Reduced motion: tidak ada video sama sekali, hanya gambar diam.
  if (reducedMotion) return <StaticFallback />;

  // File video belum ada atau rusak: turun ke gradien, jangan layar kosong.
  if (videoFailed) return <StaticFallback />;

  return (
    <>
      {/*
        Dasar gradien. Bertahan di belakang video supaya tidak ada kedipan
        putih sebelum frame pertama selesai di-decode.
      */}
      <div aria-hidden="true" className={`${FULLSCREEN} -z-[11]`} style={{ background: BASE_GRADIENT }} />

      {/*
        `object-cover`, bukan `object-contain`.

        `object-contain` memang tidak pernah memotong, tapi video hanya
        mengisi sebagian tinggi layar dan sisanya menjadi dua pil kosong.
        Itu persis yang sebelumnya dikeluhkan sebagai kurang estetik.

        Karena file-nya sudah 4:3, `object-cover` jadi aman: yang terpotong
        hanya area blur atas dan bawah, sedangkan frame video 16:9 di
        tengahnya tetap terlihat utuh.
      */}
      <video
        ref={videoRef}
        autoPlay
        muted
        loop
        playsInline
        preload="metadata"
        poster={POSTER}
        aria-hidden="true"
        tabIndex={-1}
        onError={handleFailure}
        className={`${FULLSCREEN} -z-10 object-cover`}
        style={{ willChange: 'transform' }}
      >
        {SOURCES.map((source) => (
          <source key={source.src} src={source.src} type={source.type} onError={handleFailure} />
        ))}
      </video>

      {/*
        Overlay terang. Video bisa terlalu ramai, jadi teks hero dikunci
        kontrasnya di sini: putih 70% di atas, 50% di tengah, 80% di bawah
        (rata-rata sekitar 65%, jadi video tetap terlihat +/- 35%).

        Di mobile (< 768px) overlay dinaikkan ke 80/65/85 karena layar kecil
        membuat teks hero sempit dan kontrasnya lebih cepat hilang.
      */}
      <div
        aria-hidden="true"
        className={`pointer-events-none ${FULLSCREEN} -z-[5] bg-gradient-to-b from-white/80 via-white/65 to-white/85 md:from-white/70 md:via-white/50 md:to-white/80`}
      />

      {/* Fokus tambahan di tengah, tepat di area judul + tombol. */}
      <div
        aria-hidden="true"
        className={`pointer-events-none ${FULLSCREEN} -z-[5]`}
        style={{
          background:
            'radial-gradient(ellipse 70% 55% at 50% 38%, rgba(255,255,255,0.55) 0%, rgba(255,255,255,0) 70%)',
        }}
      />
    </>
  );
}
