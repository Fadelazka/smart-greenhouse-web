import { Suspense, useRef } from 'react';
import { Canvas } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import { DayNightCycle, GreenhouseStructure } from './GreenhouseStructure';
import { ControllerStation } from './ControllerStation';
import { PlantBed } from './PlantBed';
import { DPR_BY_TIER, ResumeOnActivate, type QualityTier } from './sceneQuality';
import type { BedCondition, BedId, BedReading } from './sceneData';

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
}) {
  const frameloop = !active ? 'never' : still ? 'demand' : 'always';

  return (
    <Canvas
      shadows={quality !== 'rendah'}
      dpr={DPR_BY_TIER[quality]}
      frameloop={frameloop}
      camera={{ position: [6.4, 4.6, 8.2], fov: 42, near: 0.1, far: 120 }}
      gl={{ antialias: quality === 'tinggi', powerPreference: 'high-performance' }}
      onCreated={({ gl }) => gl.setClearColor('#0d1117')}
    >
      <ResumeOnActivate active={active} />

      <Suspense fallback={null}>
        <DayNightCycle still={still} />
        <GreenhouseStructure still={still} quality={quality} />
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
          target={[0, 1.05, 0]}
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
