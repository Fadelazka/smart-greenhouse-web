import { useCallback, useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { SkipForward, Sprout } from 'lucide-react';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { useReducedMotion } from '@/hooks/useReducedMotion';

/**
 * Intro 10 detik memakai clip video greenhouse.
 *
 * Clip: `frontend/public/media/intro.mp4` (h264 1280x720, 24 fps, 1,52 MB) dan
 * `intro.webm` (vp9 1280x720, 1,54 MB). Keduanya 10,000 detik.
 * Sumber aslinya `D:\gemini_generated_video_936e3fa8.mp4`, dipotong dari detik
 * 1,25 selama 10 detik, tanpa audio.
 *
 * Durasi di atas diverifikasi dengan ffprobe, bukan dibaca dari sumber aslinya:
 *   ffprobe -print_format json -show_format public/media/intro.mp4
 *   -> format.duration = "10.000000", streams[0].nb_frames = 240 @ 24 fps
 *
 * Kenapa dipotong mulai detik 1,25 dan bukan dari nol: frame 0-1,2 detik pada
 * clip aslinya gelap. Diukur lewat signalstats, frame 0 di file sekarang hanya
 * Y=16 dari 255, jadi intro akan dibuka dengan layar hampir hitam.
 *
 * Catatan soal fade out: potongan 10 detik ini berakhir gelap, bukan di
 * mid-tone seperti potongan 2 detik yang lama. Frame terakhir (t=9,95) Y=20,8
 * dan frame 5,0 sudah Y=67,9. Artinya video meredup sendiri menuju hitam, jadi
 * transisi ke halaman di bawahnya justru rata: overlay gelap meet video yang
 * sudah gelap. Justru tidak ada kedipan terang di detik terakhir.
 *
 * Aturan yang dipegang:
 *  - Tombol lewati ada di pojok kanan bawah, bentuknya ikon `SkipForward` saja
 *    dengan tooltip "Lewati intro". Dulu tidak ada sama sekali karena video
 *    dianggap 2 detik, padahal 10 detik. Tombol ini murni backup, bukan
 *    jalur utama: video tetap diputar utuh.
 *  - Overlay tetap mengikuti akhir clip, bukan hilang begitu tombol ditekan:
 *    menekan tombol memicu fade yang sama dengan timer, jadi tidak ada dua
 *    jalur Keluar yang bisa saling bertabrakan.
 *  - Tidak ada timer pendek. Video berakhir sendiri dan overlay ikut fade.
 *  - Sekali per sesi lewat sessionStorage, supaya reload tidak memunculkan splash
 *    setiap kali. Untuk memutar ulang saat development, jalankan di console:
 *      sessionStorage.removeItem("greenhouse:intro-done"); location.reload()
 *  - `prefers-reduced-motion` membuat overlay tidak muncul sama sekali.
 *  - Ada gradien di belakang video. Kalau autoplay ditolak atau video gagal
 *    dimuat, yang tampil tetap latar yang wajar, bukan layar kosong.
 */

const SESSION_KEY = 'greenhouse:intro-done';

/**
 * Lama video sebelum overlay mulai fade.
 *
 * Harus sama dengan durasi file. Kalau clip diganti, angka ini harus ikut, dan
 * cara memastikan bukan menebak tapi mengukur ulang:
 *   ffprobe -v quiet -print_format json -show_format public/media/intro.mp4
 */
const HOLD_MS = 10_000;
const FADE_MS = 420;

/** Gradien cadangan, dipakai sebelum video siap dan kalau video gagal. */
const BACKDROP =
  'linear-gradient(140deg, #14342a 0%, #1c4a37 42%, #0b1512 100%)';

function alreadySeen(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    return window.sessionStorage.getItem(SESSION_KEY) === '1';
  } catch {
    // Storage diblokir: lebih baik tidak memunculkan intro sama sekali
    // daripada memaksa orang menunggu setiap kali halaman dibuka.
    return true;
  }
}

function rememberSeen() {
  try {
    window.sessionStorage.setItem(SESSION_KEY, '1');
  } catch {
    // Diabaikan: kalau tidak bisa ditulis, intro muncul lagi di reload
    // berikutnya. Bukan error fatal.
  }
}

export function IntroVeil() {
  const reducedMotion = useReducedMotion();
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const [phase, setPhase] = useState<'hidden' | 'show' | 'leave'>(
    () => (reducedMotion || alreadySeen() ? 'hidden' : 'show'),
  );

  const dismiss = useCallback(() => {
    rememberSeen();
    setPhase('leave');
    window.setTimeout(() => setPhase('hidden'), FADE_MS);
  }, []);

  // Fade out mengikuti akhir clip, bukan tombol. Video diputar `loop={false}`,
  // jadi 'ended' berarti clip sudah selesai; timer adalah jaring pengaman kalau
  // browser tidak sampai menembakkan event itu.
  useEffect(() => {
    if (phase !== 'show') return;
    const video = videoRef.current;
    const timer = window.setTimeout(dismiss, HOLD_MS);

    const onEnded = () => dismiss();
    video?.addEventListener('ended', onEnded);

    return () => {
      window.clearTimeout(timer);
      video?.removeEventListener('ended', onEnded);
    };
  }, [phase, dismiss]);

  // Autoplay ditolak? Tahan overlay sampai timer selesai. Lapisan video di
  // belakang sudah punya gradien, jadi tidak ada kedipan hitam.
  useEffect(() => {
    const video = videoRef.current;
    if (phase !== 'show' || !video) return;
    video.play().catch(() => undefined);
  }, [phase]);

  // Pengguna menyalakan reduced-motion setelah halaman ter-mount.
  useEffect(() => {
    if (phase === 'show' && reducedMotion) dismiss();
  }, [phase, reducedMotion, dismiss]);

  if (phase === 'hidden') return null;

  return (
    <motion.div
      // role=status supaya screen reader membacakan tanpa menjadikannya dialog
      // yang harus ditutup pengguna.
      role="status"
      aria-label="Memuat Smart IoT Greenhouse"
      className="fixed inset-0 z-100 overflow-hidden pointer-events-none"
      style={{ background: BACKDROP }}
      initial={{ opacity: 0 }}
      animate={{ opacity: phase === 'leave' ? 0 : 1 }}
      transition={{ duration: FADE_MS / 1000, ease: [0, 0, 0.2, 1] }}
    >
      <video
        ref={videoRef}
        className="absolute inset-0 size-full object-cover"
        autoPlay
        muted
        playsInline
        loop={false}
        preload="auto"
        aria-hidden="true"
        tabIndex={-1}
      >
        <source src="/media/intro.webm" type="video/webm" />
        <source src="/media/intro.mp4" type="video/mp4" />
      </video>

      {/*
        Scrim gelap. Bukan supaya video terlihat gelap, tapi supaya branding
        di tengah tetap terbaca di frame terang apa pun.
      */}
      <div
        aria-hidden="true"
        className="absolute inset-0"
        style={{
          background:
            'linear-gradient(to bottom, rgba(8,18,14,0.55) 0%, rgba(8,18,14,0.28) 45%, rgba(8,18,14,0.72) 100%)',
        }}
      />

      {/*
        Root overlay memakai `pointer-events-none` supaya video dan branding di
        dalamnya tidak pernah menahan klik. Tombol lewati ada di dalam root itu,
        jadi ia harus memasang `pointer-events-auto` sendiri pada membungkusnya.
        Tanpa baris itu tombolnya tidak akan bisa diklik sama sekali.
      */}
      <div className="pointer-events-auto absolute right-5 bottom-5 z-10 sm:right-8 sm:bottom-8">
        <Tooltip>
          <TooltipTrigger asChild>
            <motion.button
              type="button"
              onClick={dismiss}
              aria-label="Lewati intro"
              initial={{ opacity: 0 }}
              animate={{ opacity: phase === 'leave' ? 0 : 1 }}
              transition={{ duration: 0.35, delay: 0.25, ease: 'easeOut' }}
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              className="grid size-11 cursor-pointer place-items-center rounded-full
                border border-white/25 bg-white/20 text-white backdrop-blur-md
                transition-colors duration-200 hover:bg-white/30
                focus-visible:outline-none focus-visible:ring-2
                focus-visible:ring-white/70 focus-visible:ring-offset-2
                focus-visible:ring-offset-transparent"
            >
              <SkipForward className="size-5" aria-hidden="true" />
            </motion.button>
          </TooltipTrigger>
          <TooltipContent side="top">Lewati intro</TooltipContent>
        </Tooltip>
      </div>

      <div className="relative flex min-h-dvh flex-col items-center justify-center px-6 text-center">
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: phase === 'leave' ? 0 : 1, y: 0 }}
          transition={{ duration: 0.45, ease: [0, 0, 0.2, 1] }}
          className="flex flex-col items-center"
        >
          <span className="mb-4 grid size-14 place-items-center rounded-2xl border border-white/25 bg-white/10 backdrop-blur-md">
            <Sprout className="size-7 text-[color:var(--color-canopy)]" aria-hidden="true" />
          </span>

          <p className="text-[clamp(13px,2.4vw,16px)] font-medium tracking-[0.18em] text-white/90 uppercase">
            Smart IoT Greenhouse
          </p>
        </motion.div>
      </div>
    </motion.div>
  );
}
