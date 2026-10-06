import { Suspense, useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { DPR_BY_TIER, ResumeOnActivate, type QualityTier } from '../three/sceneQuality';
import type { Group } from 'three';
import { Esp32Model } from './Esp32Model';
import { Dht22Model } from './Dht22Model';
import { PotentiometerModel } from './PotentiometerModel';
import { RelayModel } from './RelayModel';
import { LcdModel } from './LcdModel';
import { OledModel } from './OledModel';
import { LdrModel } from './LdrModel';
import { UltrasonicModel } from './UltrasonicModel';
import { FanModel } from './FanModel';
import { PumpModel } from './PumpModel';
import { GrowLightModel } from './GrowLightModel';
import { selectReading, useSensorStore } from '@/store/sensorStore';
import { cn } from '@/lib/utils';
import type { HardwareComponentId } from '@/types';

/**
 * Pratinjau 3D untuk panel Detail Komponen.
 *
 * Dua mode:
 *  - `component: null` merakit kelima komponen pada posisi aslinya (default state).
 *  - `component: <id>` merender satu komponen (setelah diklik).
 *
 * Canvas-nya disengaja terpisah dari scene utama, bukan `view` dari canvas yang
 * sama: panel ini butuh kamera dan pencahayaan sendiri, dan `view` bersama
 * akan membuat perubahan kamera di sini ikut menggeser scene besar.
 *
 * SOAL UKURAN
 * -----------
 * Wrapper memakai `aspect-square w-full`, bukan ukuran piksel tetap. Versi
 * lama memakai `size={200}` di dalam kolom yang jauh lebih lebar, sehingga
 * Kotak 200px itu menggantung di tengah ruang kosong — persis keluhan "ngambang
 * di tengah". Sekarang boxed-nya mengikuti lebar kolom dan/optasional dibatasi
 * `max-w-*` dari pemanggil, jadi tidak pernah ada celah besar di sampingnya.
 *
 * SOAL FRAMELOOP
 * --------------
 * Permintaan "`frameloop='demand'`" tidak bisa diterapkan apa adanya kalau modelnya
 * ikut berputar: pada mode `demand` React Three Fiber hanya menggambar ulang saat
 * ada invalidate, jadi putaran akan macet di frame pertama. Auto-rotate dan
 * `demand` saling meniadakan. Karena itu `demand` dipakai hanya saat pengguna
 * mengaktifkan reduced motion, sama seperti scene utama.
 */

/**
 * Skala per komponen supaya tiap model mengisi bingkai dengan proporsi mirip.
 *
 * Model|Author pada satuan dunia scene utama: ESP32 lebar 2.4 unit,
 * sementara DHT22 hanya 0.62. Tanpa skala per komponen, DHT22 akan muncul
 * sebagai titik kecil di dalam bingkai yang sama.
 */
const MINI_SCALE: Record<HardwareComponentId, number> = {
  esp32: 0.7,
  dht22: 2.3,
  potentiometer: 2.3,
  relay: 1.6,
  lcd: 1.2,
  oled: 2.0,
  ldr: 3.0,
  ultrasonic: 2.0,
  fan: 1.0,
  pump: 2.5,
  growLight: 1.5,
};

/**
 * Bingkai rakitan, diturunkan dari posisi di `hardwareData`.
 *
 * Footprint rakitan sekarang (lihat `LAYOUT`): x -4.49 sampai 5.19, z -3.9 sampai
 * 4.17. Jadi titik beratnya (0.35, 0.135), bukan titik asal. Offset di bawah
 * dihitung dari titik berat itu supaya rakitan berputar tepat di pusat bingkai.
 *
 * Skala 0.3 dipilih dari ukuran, bukan dari perkiraan. Canvas pratinjau memakai
 * kamera di z 4 dengan fov 40, jadi tinggi yang terlihat di pusat bingkai adalah
 * 2 x 4 x tan(20 derajat) = 2.91 unit. Rakitan setinggi 2.73 (growLight di
 * y 2.4) harus muat dengan sedikit ruang, jadi skalahya 0.3: 2.73 x 0.3 = 0.82.
 * Lebarnya 9.68 x 0.3 = 2.9, pas di bingkai yang juga 2.91 - jadi rakitan
 * mengisi bingkai tanpa keluar tepi saat diputar.
 */
const ASSEMBLY_SCALE = 0.3;
const ASSEMBLY_CENTER: [number, number] = [0.35, 0.135];
/**
 * Titik berat vertikal rakitan: setengah dari growLight yang melayang (y 2.4).
 * Dipisah dari `ASSEMBLY_CENTER` karena itu nilai z, bukan tinggi.
 */
const ASSEMBLY_CENTER_Y = 1.35;
const ASSEMBLY_OFFSET: [number, number, number] = [
  -ASSEMBLY_SCALE * ASSEMBLY_CENTER[0],
  -ASSEMBLY_SCALE * ASSEMBLY_CENTER_Y,
  -ASSEMBLY_SCALE * ASSEMBLY_CENTER[1],
];

/**
 * Kelas ukuran untuk prop `size`.
 *
 * Sengaja ditulis sebagai tabel, bukan template literal
 * `` `w-[${size}px] h-[${size}px]` ``.
 *
 * Tailwind memindai sumber untuk *string* kelas yang lengkap, bukan untuk
 * hasil interpolasi. Versi yang memakai template literal lolos dari
 * typecheck dan `vite build` tanpa complaint, tetapi kelasnya tidak pernah
 * masuk ke CSS — pratinjaunya jadi tanpa lebar dan tinggi sama sekali.
 *lumpuh total di browser. Tabel di bawah membuat nama kelasnya muncul
 * literal di file, jadi pasti ter-generate.
 */
const SIZE_CLASS: Record<number, string> = {
  160: 'w-[160px] h-[160px]',
  280: 'w-[280px] h-[280px]',
};

export function ComponentMiniPreview({
  component,
  still,
  size,
  className,
  quality = 'tinggi',
  active = true,
}: {
  /** `null` untuk merakit seluruh komponen. */
  component: HardwareComponentId | null;
  still: boolean;
  /** Ukuran piksel tetap. Kosongkan supaya ikut lebar kolom (rasio 1:1). */
  size?: number;
  className?: string;
  /** Tingkat kualitas dari scene utama, supaya canvas ini konsisten. */
  quality?: QualityTier;
  /** False saat panel ini sedang di luar layar. */
  active?: boolean;
}) {
  return (
    <div
      className={cn(
        'relative shrink-0 overflow-hidden rounded-xl',
        'bg-[radial-gradient(circle_at_50%_42%,rgba(34,197,94,0.22),rgba(15,31,26,0.55)_62%,transparent_78%)]',
        // `size` dan `aspect-square` saling meniadakan, jadi kelas responsif
        // tetap dipakai ketika `size` diberikan.
        size ? SIZE_CLASS[size] : 'aspect-square w-full',
        className,
      )}
    >
      <Canvas
        // `alpha` supaya gradien CSS di belakang terlihat lewat canvas.
        gl={{ antialias: quality === 'tinggi', alpha: true }}
        // Jarak 4.0 tetap dipakai: pada skala rakitan yang baru (0.3), rakitan
        // setinggi 0.82 dan selebar 2.9, jadi masih muat di tinggi 2.91 yang
        // terlihat di pusat bingkai. Jarak ini juga yang dipakai pratinjau
        // komponen tunggal lewat `MINI_SCALE`, jadi tidak diubah.
        camera={{ position: [0, 1.6, 4], fov: 40 }}
        // Batas dpr 1.5: panel ini cuma 160-280 piksel, dpr 3 tidak menambah
        // detail yang bisa dilihat tapi tetap menambah biaya fill-rate.
        dpr={DPR_BY_TIER[quality]}
        // Canvas ketiga di halaman Visualisasi. Tanpa `never` di luar layar,
        // tiga WebGL context merender bersamaan padahal hanya satu terlihat.
        frameloop={!active ? 'never' : still ? 'demand' : 'always'}
      >
        <ResumeOnActivate active={active} />
        <Suspense fallback={null}>
          {/* Tanpa bayangan: panel sekecil ini tidak menampilkan bayangan
              yang berarti, tapi `castShadow` menambah satu render pass. */}
          <ambientLight intensity={0.55} />
          <hemisphereLight args={['#bcd8ff', '#2a1f14', 0.4]} />
          <directionalLight position={[3, 5, 4]} intensity={1.7} />
          <directionalLight position={[-4, 2, -3]} intensity={0.4} color="#7fa8d8" />

          {component === null ? (
            <AssemblyView still={still} />
          ) : (
            <SingleView component={component} still={still} />
          )}
        </Suspense>
      </Canvas>
    </div>
  );
}

/** Rakitan kelima komponen, diputar pelan sebagai satu grup. */
function AssemblyView({ still }: { still: boolean }) {
  return (
    <Spinner still={still}>
      <group scale={ASSEMBLY_SCALE} position={ASSEMBLY_OFFSET}>
        <Models />
      </group>
    </Spinner>
  );
}

/** Satu komponen, diputar pelan di titik asal. */
function SingleView({ component, still }: { component: HardwareComponentId; still: boolean }) {
  return (
    <Spinner still={still}>
      <group scale={MINI_SCALE[component]}>
        <Models only={component} />
      </group>
    </Spinner>
  );
}

/**
 * Putaran idle untuk pratinjau.
 *
 * `useFrame` cukup menerima delta waktu; yang dibutuhkan hanyalah putaran
 * sumbu Y.
 */
function Spinner({ still, children }: { still: boolean; children: React.ReactNode }) {
  const group = useRef<Group>(null);

  useFrame((_, delta) => {
    if (still || !group.current) return;
    group.current.rotation.y += delta * 0.35;
  });

  return <group ref={group}>{children}</group>;
}

/**
 * Kelima model, atau satu kalau `only` diisi.
 *
 * `LcdModel` butuh isi layarnya, jadi telemetry diambil di sini. Nilai null
 * membuat canvas LCD menampilkan placeholder, bukan angka yang beku.
 */
function Models({ only }: { only?: HardwareComponentId }) {
  const telemetry = useSensorStore((s) => s.telemetry);
  const pump = useSensorStore((s) => s.actuators.pump);

  const show = (id: HardwareComponentId) => only === undefined || only === id;

  return (
    <>
      {show('esp32') && <Esp32Model />}
      {show('dht22') && <Dht22Model />}
      {show('potentiometer') && <PotentiometerModel />}
      {show('relay') && <RelayModel />}
      {show('lcd') && (
        <LcdModel
          moisture={selectReading(telemetry, 'humTanah')}
          temperature={selectReading(telemetry, 'suhu')}
          pumpActive={pump === 'on'}
        />
      )}
      {show('oled') && <OledModel />}
      {show('ldr') && <LdrModel />}
      {show('ultrasonic') && <UltrasonicModel />}
      {show('fan') && <FanModel still={false} />}
      {show('pump') && <PumpModel />}
      {show('growLight') && <GrowLightModel />}
    </>
  );
}
