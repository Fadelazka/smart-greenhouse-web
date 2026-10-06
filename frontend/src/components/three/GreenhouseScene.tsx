import { Suspense, useRef } from 'react';
import { Canvas } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import { DayNightCycle, GreenhouseStructure } from './GreenhouseStructure';
import { ControllerStation } from './ControllerStation';
import { PlantBed } from './PlantBed';
import { DPR_BY_TIER, ResumeOnActivate, type QualityTier } from './sceneQuality';
import type { BedCondition, BedId, BedReading } from './sceneData';
import type { TimeOfDay } from '../visualization/timeOfDay';

const BED_POSITIONS: Array<[number, number, number]> = [
  [-2.35, 0, -1.15],
  [0, 0, -1.15],
  [2.35, 0, -1.15],
];

/** Tipe ref kontrol orbit, diturunkan langsung dari komponen drei. */
export type OrbitHandle = React.ComponentRef<typeof OrbitControls>;

/**
 * Canvas 3D greenhouse.
 *
 * `frameloop` punya tiga keadaan, bukan dua:
 *
 *   "never"  canvas sedang di luar layar, jangan gambar sama sekali
 *   "demand" pengguna meminta reduced motion
 *   "always" animated dan sedang terlihat
 *
 * Keadaan pertama adalah yang paling penting untuk FPS. Halaman Visualisasi
 * menumpuk tiga canvas sekaligus dan semuanya akan merender terus tanpa itu.
 *
 * `dpr` mengikuti tingkat kualitas, bukan angka tetap. Kaca greenhouse memakai
 * `transmission`, dan biayanya sebanding dengan jumlah piksel: menurunkan dpr
 * adalah cara paling langsung memangkas fill-rate tanpa mengubah tampilan.
 */
export function GreenhouseCanvas({
  readings,
  conditions,
  still,
  onHoverBed,
  onSelectBed,
  selected,
  controlsRef,
  quality = 'tinggi',
  active = true,
  timeOfDay = 'day',
}: {
  readings: Record<BedId, BedReading>;
  conditions: Record<BedId, BedCondition>;
  still: boolean;
  onHoverBed: (id: BedId | null, point: { x: number; y: number } | null) => void;
  onSelectBed: (id: BedId) => void;
  selected: BedId | null;
  controlsRef: React.RefObject<OrbitHandle | null>;
  quality?: QualityTier;
  active?: boolean;
  timeOfDay?: TimeOfDay;
}) {
  const frameloop = !active ? 'never' : still ? 'demand' : 'always';

  /*
    Angka transisi siang-malam, 0 = siang dan 1 = malam.

    Ref ini dibuat di sini, bukan di dalam `DayNightCycle`, karena tanah,
    lampu grow light, dan bintang ikut membacanya. Semuanya adalah saudara di
    dalam satu Canvas, jadi tempat paling layak untuk menyimpannya adalah di atas.

    Nilainya hanya dibaca saat mount. Kalau di-reset tiap render, blend akan
    terpental ke target di tengah animasi dan transisi tidak akan pernah selesai.
  */
  const blendRef = useRef(timeOfDay === 'night' ? 1 : 0);

  return (
    <Canvas
      shadows={quality !== 'rendah'}
      dpr={DPR_BY_TIER[quality]}
      frameloop={frameloop}
      /*
        Posisi lama [6.4, 4.6, 8.2] dengan fov 42 membuat kamera nyaris masuk ke
        dalam greenhouse: tanaman di bed depan terpotong dan atap keluar dari
        frame. [8, 6, 8] menambah jarak sekitar 30% dan fov 45 membuat sudut
        pandang lebih lega tanpa harus menarik kamera jauh ke belakang.

        Jarak baru ke target [0, 1, 0] sekitar 12.8, masih di dalam rentang 4.5
        sampai 19 yang dibatasi OrbitControls di bawah.
      */
      camera={{ position: [8, 6, 8], fov: 45, near: 0.1, far: 120 }}
      gl={{ antialias: quality === 'tinggi', powerPreference: 'high-performance' }}
      onCreated={({ gl }) => gl.setClearColor('#0d1117')}
    >
      <ResumeOnActivate active={active} />

      <Suspense fallback={null}>
        <DayNightCycle still={still} timeOfDay={timeOfDay} blendRef={blendRef} />
        <GreenhouseStructure
          still={still}
          quality={quality}
          blendRef={blendRef}
        />
        <ControllerStation />

        {BED_POSITIONS.map((pos, i) => {
          const id = (i + 1) as BedId;
          return (
            <PlantBed
              key={id}
              id={id}
              position={pos}
              reading={readings[id]}
              condition={conditions[id]}
              selected={selected === id}
              onHover={onHoverBed}
              onSelect={onSelectBed}
              still={still}
            />
          );
        })}

        <OrbitControls
          ref={controlsRef}
          makeDefault
          enableDamping={!still}
          dampingFactor={0.08}
          minDistance={4.5}
          maxDistance={19}
          // Sudut dibatasi supaya kamera tidak bisa menembus tanah atau
          // berputar sampai melihat atap dari dalam dengan sudut tajam.
          minPolarAngle={0.22}
          maxPolarAngle={Math.PI / 2.05}
          // Turunkan dari 1.05 ke 1 supaya titik tumpu orbit ada di tengah
          // GreenhouseStructure yang sekarang diamati dari jarak lebih jauh.
          target={[0, 1, 0]}
        />
      </Suspense>
    </Canvas>
  );
}

/** Tombol reset memakai ref kontrol yang sama dengan yang di dalam Canvas. */
export function useOrbitControls() {
  return useRef<OrbitHandle>(null);
}

export { BED_POSITIONS };
export type { BedCondition, BedId, BedReading };
