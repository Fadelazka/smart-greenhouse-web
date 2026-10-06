import { useEffect, useRef } from 'react';
import { useReducedMotion } from '@/hooks/useReducedMotion';

// Extend CSSProperties untuk custom properties (CSS variables)
declare module 'react' {
  interface CSSProperties {
    '--drift-x'?: string;
    '--rotation'?: string;
  }
}

/**
 * Background animasi halaman Landing (Area 2):
 * - Partikel daun hijau beterbangan (CSS animation, bukan canvas untuk performa)
 * - Gradient bergerak pelan (CSS keyframes)
 * - Efek cahaya matahari menembus kaca (radial gradient pulse)
 *
 * Semua pakai CSS transform + opacity supaya di-GPU dan tidak memblokir main thread.
 * Respeks `prefers-reduced-motion`: partikel diam, gradient berhenti.
 */

interface LeafParticle {
  x: number;
  y: number;
  size: number;
  delay: number;
  duration: number;
  drift: number;
  rotation: number;
  opacity: number;
  hue: number; // variasi hijau
}

const LEAF_COUNT = 18;

export function LandingBackground({ children }: { children: React.ReactNode }) {
  const reducedMotion = useReducedMotion();
  const particlesRef = useRef<LeafParticle[]>([]);
  const containerRef = useRef<HTMLDivElement | null>(null);

  // Generate partikel sekali saat mount
  useEffect(() => {
    if (particlesRef.current.length === 0) {
      for (let i = 0; i < LEAF_COUNT; i++) {
        particlesRef.current.push({
          x: Math.random() * 100,
          y: Math.random() * 100,
          size: 16 + Math.random() * 28,
          delay: Math.random() * 8,
          duration: 12 + Math.random() * 18,
          drift: (Math.random() - 0.5) * 15,
          rotation: Math.random() * 360,
          opacity: 0.06 + Math.random() * 0.1,
          hue: 120 + Math.random() * 40, // 120-160 (hijau)
        });
      }
    }
  }, []);

  // Background dekoratif selalu pointer-events-none
  const BackgroundDecor = () => (
    <div
      ref={containerRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden"
    >
      {/*
        Latar warna halaman TIDAK digambar di sini lagi. Sekarang itu
        ditangani `<VideoBackground />` (video + gradien fallback), jadi
        kalau file video belum ada, hero tetap punya warna.

        `absolute inset-0` dipakai lagi (bukan `fixed`) karena video juga
        `absolute` dan hanya menutup hero. Partikel serta cahaya ikut
        ter-scroll seperti sebelumnya, jadi tidak ada lapisan dekoratif
        yang menumpuk di layar setelah hero dilewati.
      */}
      {/* Gradient bergerak pelan - lapisan 1 */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse at 50% -10%, rgba(34,197,94,0.12) 0%, transparent 60%)',
          animation: 'gradientShift 20s ease-in-out infinite',
        }}
      />

      {/* Gradient bergerak pelan - lapisan 2 (kuning matahari) */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse at 20% 120%, rgba(250,204,21,0.10) 0%, transparent 55%)',
          animation: 'gradientShift 25s ease-in-out infinite reverse',
        }}
      />

      {/* Cahaya matahari pulse di tengah atas */}
      <div
        className="absolute top-1/4 left-1/2 -translate-x-1/2 size-[600px]"
        style={{
          background:
            'radial-gradient(closest-side, rgba(250,204,21,0.14), transparent)',
          borderRadius: '50%',
          filter: 'blur(80px)',
          animation: 'pulseGlow 8s ease-in-out infinite',
        }}
      />

      {/* Partikel daun beterbangan */}
      <div className="absolute inset-0" style={{ pointerEvents: 'none' }}>
        {particlesRef.current.map((p, i) => (
          <div
            key={i}
            className="absolute"
            style={{
              left: `${p.x}%`,
              top: `${p.y}%`,
              width: `${p.size}px`,
              height: `${p.size}px`,
              opacity: p.opacity,
              transform: `rotate(${p.rotation}deg)`,
              animation: `leafFloat ${p.duration}s ease-in-out ${p.delay}s infinite`,
              '--drift-x': `${p.drift}%`,
              '--rotation': `${p.rotation}deg`,
            }}
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke={`hsl(${p.hue} 70% 35%)`}
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              style={{ width: '100%', height: '100%' }}
              aria-hidden="true"
            >
              <path d="M12 2 C8 6, 4 12, 6 18 C8 22, 12 22, 12 22 C12 22, 16 22, 18 18 C20 12, 16 6, 12 2 Z" />
              <path d="M12 2 L12 22" strokeWidth="1" opacity="0.4" />
              <path d="M6 18 L18 18" strokeWidth="1" opacity="0.3" />
            </svg>
          </div>
        ))}
      </div>

      <style>{`
        @keyframes gradientShift {
          0%, 100% { transform: translate(0, 0) scale(1); }
          25% { transform: translate(3%, -2%) scale(1.02); }
          50% { transform: translate(-2%, 3%) scale(0.98); }
          75% { transform: translate(2%, -3%) scale(1.01); }
        }
        @keyframes pulseGlow {
          0%, 100% { opacity: 0.35; transform: scale(1); }
          50% { opacity: 0.55; transform: scale(1.08); }
        }
        @keyframes leafFloat {
          0%, 100% {
            transform: translateY(0) translateX(0) rotate(var(--rotation, 0deg));
          }
          25% {
            transform: translateY(-8%) translateX(calc(var(--drift-x, 0%) * 0.5)) rotate(calc(var(--rotation, 0deg) + 5deg));
          }
          50% {
            transform: translateY(-15%) translateX(var(--drift-x, 0%)) rotate(calc(var(--rotation, 0deg) - 3deg));
          }
          75% {
            transform: translateY(-8%) translateX(calc(var(--drift-x, 0%) * 0.5)) rotate(calc(var(--rotation, 0deg) + 5deg));
          }
        }
      `}</style>
    </div>
  );

  // Reduced motion: static fallback tanpa partikel
  if (reducedMotion) {
    return (
      <>
        <BackgroundDecor />
        <div className="relative z-10">{children}</div>
      </>
    );
  }

  return (
    <>
      <BackgroundDecor />
      <div className="relative z-10">{children}</div>
    </>
  );
}