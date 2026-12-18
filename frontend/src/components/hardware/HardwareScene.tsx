import { Suspense, useCallback, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import type { AmbientLight, DirectionalLight, Group, HemisphereLight } from 'three';
import { ContactShadows, Grid, OrbitControls, SoftShadows, Sparkles } from '@react-three/drei';
import { ACESFilmicToneMapping, Color, SRGBColorSpace } from 'three';
import {
  HARDWARE_ORBIT_TARGET,
  HARDWARE_PARTS,
  HARDWARE_WIRES,
  PIN_ANCHOR,
  STATUS_COLOR,
  STATUS_LABEL,
} from './hardwareData';
import { PartFrame } from './PartFrame';
import { Wire } from './Wire';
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
import { useHardwareStatus, type HardwareVerdict } from './useHardwareStatus';
import { StudioEnvironment } from './StudioEnvironment';
import { PostEffects } from './PostEffects';
import { FpsMeter, useFpsFlag } from '../three/FpsMeter';
import {
  HARDWARE_DAY,
  HARDWARE_NIGHT,
  advanceBlend,
  colorize,
  easeInOut,
  type BlendRef,
  type TimeOfDay,
} from '../visualization/timeOfDay';
import { useInViewCallback } from '@/hooks/useInView';
import { DPR_BY_TIER, ResumeOnActivate, useAdaptiveQuality, type QualityTier } from '../three/sceneQuality';
import { ComponentDetailPanel } from './ComponentDetailPanel';
import { HardwareLogPanel } from './HardwareLogPanel';
import { DevSimulationPanel } from './DevSimulationPanel';
import { useSensorStore } from '@/store/sensorStore';
import type { HardwareComponentId } from '@/types';

/** Tipe ref kontrol orbit, diturunkan langsung dari komponen drei. */
export type HardwareOrbitHandle = React.ComponentRef<typeof OrbitControls>;

/**
 * Ubah anchor pin relatif menjadi koordinat dunia.
 *
 * `PIN_ANCHOR` menyimpan posisi relatif terhadap pusat komponennya, bukan
 * koordinat absolut, supaya memindahkan komponen cukup mengubah satu angka di
 * `HARDWARE_PARTS` tanpa menyunting 13 kabel satu per satu.
 *
 * Anchor yang hilang TIDAK boleh dilempar jadi error. Fungsi ini dipanggil
 * ketika `HardwareCanvas` render, yaitu di dalam `<Canvas>`, dan lemparan di
 * sana membuat React mencabut seluruh pohon tanpa error boundary: aplikasi
 * ikut kosong, bukan hanya scene 3D. Jadi pin yang tidak dikenal digambar di
 * atas komponen, kabelnya tetap terlihat, dan masalahnya muncul sebagai
 * peringatan di console - bukan sebagai halaman putih.
 */
function resolveAnchor(key: string): [number, number, number] {
  const component = key.split(':')[0];
  const part = HARDWARE_PARTS[component as HardwareComponentId];
  const origin: [number, number, number] = part
    ? part.position
    : [0, 0, 0];

  const offset = PIN_ANCHOR[key];
  if (!offset) {
    console.warn(
      `[hardware] PIN_ANCHOR tidak punya "${key}". ` +
        'Kabel digambar dari titik tengah komponen. Tambahkan anchor-nya di hardwareData.ts.',
    );
    return [origin[0], origin[1] + 0.2, origin[2]];
  }

  return [origin[0] + offset[0], origin[1] + offset[1], origin[2] + offset[2]];
}

/**
 * Kembalikan tampilan kamera ke posisi awal.
 *
 * Dipisah dari komponen supaya bisa dipakai tombol reset di panel luar tanpa
 * harus mem-mount Canvas kedua. `controls.update()` wajib dipanggil setelah
 * posisi dan target diubah, kalau tidak OrbitControls akan menimpa kembali
 * dengan nilai internalnya pada frame berikutnya.
 */
export function resetHardwareView(controls: HardwareOrbitHandle | null): void {
  if (!controls) return;
  controls.object.position.set(HARDWARE_CAMERA.position[0], HARDWARE_CAMERA.position[1], HARDWARE_CAMERA.position[2]);
  controls.target.set(HARDWARE_ORBIT_TARGET[0], HARDWARE_ORBIT_TARGET[1], HARDWARE_ORBIT_TARGET[2]);
  controls.update();
}

/**
 * Posisi kamera awal, dipakai `resetHardwareView`.
 *
 * Dihitung untuk footprint rakitan di `LAYOUT`, bukan dikarang: rakitan membentang
 * dari x -4.49 (tepi kiri DHT22) sampai x 5.19 (tepi kanan relay), dan z -3.9 sampai
 * 4.17 (tepi depan LCD). Jadi lebarnya sekitar 9.7 dan kedalamannya 8.1 - jauh
 * lebih luas dari scene yang dulu ditumpuk dalam satu baris.
 *
 * Sudut pandang dipertahankan (kamera tetap di kanan depan, sedikit di atas), tapi
 * jarak sheer diperbesar supaya seluruh kolom aktuator masuk bingkai tanpa harus
 * zoom out manual. fov 42 dipertahankan karena mengubah fov juga mengubah
 * perspektif, bukan cuma pembesaran.
 */
const HARDWARE_CAMERA = { position: [8.4, 6.2, 11.3] as [number, number, number], fov: 42 };

export type HardwareCanvasProps = {
  /**
   * Status tiap komponen, dikirim dari pemanggil.
   *
   * Hook `useHardwareStatus` tidak boleh dipanggil sendiri di sini. Hook itu
   * menjalankan interval satu detik dan menulis setiap transisi ke log store,
   * jadi dua pemanggilannya akan menghasilkan dua interval yang mencatat log
   * ganda.
   */
  verdict: HardwareVerdict;
  still: boolean;
  hovered: HardwareComponentId | null;
  selected: HardwareComponentId | null;
  onHover: (id: HardwareComponentId | null, point: { x: number; y: number } | null) => void;
  onSelect: (id: HardwareComponentId) => void;
  controlsRef: React.RefObject<HardwareOrbitHandle | null>;
};

/**
 * Canvas 3D perangkat keras ESP32.
 *
 * Scene kedua yang berdiri sendiri. Greenhouse di atas tidak diubah dan tidak
 * berbagi Canvas, supaya penambahan ini tidak menyentuh performa dan perilaku
 * scene yang sudah berjalan.
 *
 * Semua geometry di sini prosedural: tidak ada file GLB atau tekstur, semua
 * dari `boxGeometry`, `cylinderGeometry`, dan `tubeGeometry`. Alasannya file
 * model tidak tersedia di repositori, dan memuat asset 3D akan menambah
 * permintaan jaringan pada halaman yang tadinya hanya ringan.
 */
export function HardwareCanvas({
  verdict,
  still,
  hovered,
  selected,
  onHover,
  onSelect,
  controlsRef,
  quality = 'tinggi',
  active = true,
  timeOfDay = 'day',
}: HardwareCanvasProps & {
  /** Tingkat kualitas dari pengukuran FPS. */
  quality?: QualityTier;
  /** False saat section ini sedang di luar layar. */
  active?: boolean;
  /** Mode pencahayaan, dibaca dari toggle di halaman Visualisasi. */
  timeOfDay?: TimeOfDay;
}) {
  /*
    Angka transisi siang-malam, 0 = siang dan 1 = malam. Dibaca satu kali saat
    mount; di-reset tiap render akan membuat transisi tidak pernah selesai.
  */
  const blendRef = useRef(timeOfDay === 'night' ? 1 : 0);
  // Nilai untuk layar LCD. Dibaca langsung dari store supaya teks di LCD
  // berubah mengikuti telemetry tanpa perlu state lift ke parent.
  const telemetry = useSensorStore((s) => s.telemetry);
  const pump = useSensorStore((s) => s.actuators.pump);

  // Resolusi anchor dihitung ulang hanya kalau data kabel berubah, bukan tiap
  // render. Scene ini merender ulang setiap kali status komponen berubah.
  const wires = useMemo(
    () =>
      HARDWARE_WIRES.map((wire) => ({
        ...wire,
        // Key harus unik per pasangan pin, karena GND dan VCC muncul di lebih
        // dari satu komponen dan tidak boleh berbagi key.
        key: `${wire.from}:${wire.fromPin}-${wire.to}:${wire.toPin}`,
        fromPoint: resolveAnchor(`${wire.from}:${wire.fromPin}`),
        toPoint: resolveAnchor(`${wire.to}:${wire.toPin}`),
      })),
    [],
  );

  return (
    <Canvas
      shadows={quality !== 'rendah'}
      // dpr mengikuti kualitas: di atas 1.5 pixel tambahan tidak lagi terlihat
      // pada canvas setinggi 70vh, tapi biaya fill-rate naik proporsional.
      dpr={DPR_BY_TIER[quality]}
      // `never` saat di luar layar. Scene ini berbagi halaman dengan
      // greenhouse di atasnya, dan keduanya akan merender terus tanpa ini.
      frameloop={!active ? 'never' : still ? 'demand' : 'always'}
      camera={{ position: HARDWARE_CAMERA.position, fov: HARDWARE_CAMERA.fov, near: 0.1, far: 60 }}
      gl={{
        // Antialiasing MSAA expensive, dan SMAA di PostEffects sudah menutup
        // tepi. Pada kualitas di bawah tinggi, cukup andalkan SMAA.
        antialias: quality === 'tinggi',
        powerPreference: 'high-performance',
        // ACESFilmic compressing range terang supaya tidak ada bagian metal
        // yang terbakar putih. R3F sudah memakai ini sebagai default, tapi
        // ditulis eksplisit karena seluruh look scene bergantung padanya.
        toneMapping: ACESFilmicToneMapping,
        toneMappingExposure: 1.1,
      }}
      onCreated={({ gl }) => {
        gl.outputColorSpace = SRGBColorSpace;
        gl.setClearColor('#0d1117');
      }}
    >
      <ResumeOnActivate active={active} />

      <Suspense fallback={null}>
        {/*
          Environment lebih dulu karena material metal dan kaca membaca
          environment map. Tanpa ini, emas dan perak akan terlihat seperti
          plastik abu-abu.
        */}
        <StudioEnvironment />

        <HardwareLighting still={still} timeOfDay={timeOfDay} blendRef={blendRef} />

        {/*
          Lantai. Menerima bayangan supaya komponen terasa menempel, bukan
          melayang.
        */}
        <mesh receiveShadow position={[0, -0.005, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[30, 30]} />
          <meshStandardMaterial color="#0f141b" roughness={0.95} metalness={0.02} />
        </mesh>

        {/*
          Grid lantai tipis.

          Fungsi: memberi rujukan jarak. Tanpa grid, semua komponen duduk di
          lantai rata yang terlihat kosong, sehingga ukurannya tidak bisa
          dibandingkan - LDR selebar 0.375 dan LCD selebar 2.325 bisa saja
          disalahartikan sama besarnya. Garis grid membuat skala terasa.

          Kenapa `Grid` dari drei dan bukan `<gridHelper>`: `gridHelper` menggambar
          garis sungguhan sebagai LineSegments. Pada layar high-DPI garis setebal
          1px itu berkedip (aliasing), dan jumlah segmen harus dinaikkan manual
          untuk menutup lantai 30 unit. `Grid` di sini satu plane dengan shader,
          jadi tidak ada jumlah segmen yang perlu diatur dan tidak ada garis tipis
          yang bergeser.

          Penempatan: `y 0.001`, tepat di atas lantai -0.005 dan di bawah
          ContactShadows 0.002. Kalau grid ditaruh lebih tinggi, garisnya
          menggambar di atas bayangan kontak dan komponen terlihat melayang;
          kalau lebih rendah, lantai menutupinya.

          Warna sengaja redup: cell `#1f2b33` di atas `#0f141b` hanya berbeda
          sekitar 0.06 brightness, jadi grid terbaca tanpa mengambil perhatian
          dari komponen.
        */}
        <Grid
          position={[0, 0.001, 0]}
          args={[30, 30]}
          cellSize={0.5}
          cellThickness={0.5}
          cellColor="#1f2b33"
          sectionSize={2.5}
          sectionThickness={1}
          sectionColor="#263741"
          fadeDistance={28}
          fadeStrength={1.5}
          followCamera={false}
          infiniteGrid={false}
        />

        {/*
          Tiga sumber bayangan yang dipakai bersamaan:

          - `SoftShadows`    : menambal shader bayangan three.js supaya
                               ujungnya lembut (PCSS). Dipanggil tanpa props
                               memakai default, karena samples yang tinggi
                               sangat mahal.
          - `ContactShadows` : bayangan kontak di bawah objek. Ini yang
                               membuat komponen terlihat menempel di lantai,
                               bukan melayang. Tingginya 0.002 supaya tidak
                               z-fighting dengan lantai di -0.005.
          - shadow directional : tetap dipakai untuk bayangan berarah yang
                               punya arah jatuh, yang tidak bisa diberikan
                               oleh ContactShadows.

          ContactShadows di-render ulang tiap frame karena modelnya bergerak.
          `resolution` 512 dipilih agar blur 2.5 tidak terlihat kotak.
        */}
        <SoftShadows />
        <ContactShadows
          position={[0, 0.002, 0]}
          opacity={0.4}
          // `scale` 14 hanya menutup footprint rakitan lama yang melebar
          // sekitar 7 unit. Rakitan baru melebar 9.7, jadi dikecilkan berarti
          // bayangan kontak terpotong tepat di tepi relay dan kolom aktuator
          // kehilangan bayangan - komponen terlihat melayang, yang persis
          // efek yang ingin dihindari di sini.
          scale={24}
          blur={2.5}
          far={4}
          resolution={256}
          color="#000000"
        />

        {/* Debu halus, hanya saat animasi aktif. */}
        {!still && <Sparkles count={40} scale={[16, 6, 16]} size={1.6} speed={0.25} opacity={0.3} color="#9fd8ff" />}

        {/*
          Kabel dan seluruh komponen dibungkus satu grup yang berputar pelan.

          Cahaya statis membuat scene terasa seperti foto produk: kamera diam,
          objek diam. Putaran lambat 0.0008 rad per frame memberi tanda hidup
          tanpa menarik perhatian dari komponen. Nilainya kecil karena efeknya
          sudah menumpuk: satu putaran penuh butuh sekitar 130 menit, jadi yang
          terlihat dalam pemakaian normal hanyalah pergeseran highlight
          sekecil itu, bukan gerakan yang menycolok.

          `ContactShadows`, `Grid`, dan lantai sengaja DI LUAR grup ini. Kalau
          ikut berputar, bayangan dan garis lantai ikut bergerak dan seluruh
          scene terlihat meluncur, bukan rakitan yang berputar.
        */}
        <IdleSpin still={still}>
          {/* Kabel digambar sebelum model supaya tidak menutupi pin. */}
          {wires.map((wire) => (
            <Wire
              key={wire.key}
              from={wire.fromPoint}
              to={wire.toPoint}
              color={wire.color}
              dimmed={hovered !== null || selected !== null}
            />
          ))}

          <HardwarePart id="esp32" verdict={verdict} hovered={hovered} selected={selected} onHover={onHover} onSelect={onSelect} still={still} labelHeight={0.42}>
            <Esp32Model />
          </HardwarePart>

          <HardwarePart id="dht22" verdict={verdict} hovered={hovered} selected={selected} onHover={onHover} onSelect={onSelect} still={still} labelHeight={0.46}>
            <Dht22Model />
          </HardwarePart>

          <HardwarePart id="potentiometer" verdict={verdict} hovered={hovered} selected={selected} onHover={onHover} onSelect={onSelect} still={still} labelHeight={0.5}>
            <PotentiometerModel />
          </HardwarePart>

          <HardwarePart id="relay" verdict={verdict} hovered={hovered} selected={selected} onHover={onHover} onSelect={onSelect} still={still} labelHeight={0.44}>
            <RelayModel />
          </HardwarePart>

          <HardwarePart id="lcd" verdict={verdict} hovered={hovered} selected={selected} onHover={onHover} onSelect={onSelect} still={still} labelHeight={0.4}>
            <LcdModel
              moisture={telemetry?.humTanah ?? null}
              temperature={telemetry?.suhu ?? null}
              pumpActive={pump === 'on'}
            />
          </HardwarePart>

          <HardwarePart id="oled" verdict={verdict} hovered={hovered} selected={selected} onHover={onHover} onSelect={onSelect} still={still} labelHeight={0.3}>
            <OledModel />
          </HardwarePart>

          <HardwarePart id="ldr" verdict={verdict} hovered={hovered} selected={selected} onHover={onHover} onSelect={onSelect} still={still} labelHeight={0.2}>
            <LdrModel />
          </HardwarePart>

          <HardwarePart id="ultrasonic" verdict={verdict} hovered={hovered} selected={selected} onHover={onHover} onSelect={onSelect} still={still} labelHeight={0.25}>
            <UltrasonicModel />
          </HardwarePart>

          <HardwarePart id="fan" verdict={verdict} hovered={hovered} selected={selected} onHover={onHover} onSelect={onSelect} still={still} labelHeight={0.3}>
            <FanModel still={still} />
          </HardwarePart>

          <HardwarePart id="pump" verdict={verdict} hovered={hovered} selected={selected} onHover={onHover} onSelect={onSelect} still={still} labelHeight={0.25}>
            <PumpModel />
          </HardwarePart>

          <HardwarePart id="growLight" verdict={verdict} hovered={hovered} selected={selected} onHover={onHover} onSelect={onSelect} still={still} labelHeight={0.15}>
            <GrowLightModel />
          </HardwarePart>
        </IdleSpin>

        <OrbitControls
          ref={controlsRef}
          makeDefault
          enableDamping={!still}
          dampingFactor={0.08}
          minDistance={3}
          // 26, bukan 14. Jarak kamera sekarang ke target adalah 14.6, jadi
          // batas lama akan langsung mengekang zoom out di frame pertama dan
          // kamera diam-diam menempel di batas atas setiap kali reset dipanggil.
          maxDistance={26}
          minPolarAngle={0.22}
          maxPolarAngle={Math.PI / 2.05}
          target={HARDWARE_ORBIT_TARGET}
        />

        {/*
          Composer harus anak terakhir di dalam <Suspense>: dia mengambil alih
          proses render, jadi apa pun yang masih buffered setelahnya bisa terlewat.
          `PostEffects` juga memuat ToneMapping sendiri karena composer mematikan
          `gl.toneMapping` — lihat catatan di file tersebut.
        */}
        <PostEffects quality={quality} />
      </Suspense>
    </Canvas>
  );
}

/**
 * Pencahayaan empat lapis yang mengikuti mode siang/malam.
 *
 * Nilai siang disalin apa adanya dari cahaya yang sebelumnya ada di markup,
 * jadi mode siang tidak berubah dari tampilan sekarang.
 *
 * - ambient    : intensitas paling rendah, hanya menjaga tidak ada sisi yang
 *                benar-benar hitam.
 * - hemisphere : langit dan tanah, jadi sisi bawah komponen menerima pantulan
 *                hangat dari lantai, bukan gelap total.
 * - directional utama : sumber bayangan, shadow map 1024.
 * - directional fill  : sisi berlawanan supaya sisi gelap tidak kehilangan
 *                bentuk.
 *
 * Semua nilai diinterpolasi di `useFrame` lewat satu `blendRef` yang sama,
 * bukan lewat state React, supaya tidak memicu render ulang komponen scene.
 *
 * `StudioEnvironment` sengaja tidak disentuh. Environment map itu reflection,
 * bukan cahaya langsung: intensitasnya turun-temurun, material metal tetap membaca
 * pantulan dari studio dan tidak berubah jadi matte gelap.
 */
function HardwareLighting({
  still,
  timeOfDay,
  blendRef,
}: {
  still: boolean;
  timeOfDay: TimeOfDay;
  blendRef: BlendRef;
}) {
  const ambient = useRef<AmbientLight>(null);
  const hemi = useRef<HemisphereLight>(null);
  const key = useRef<DirectionalLight>(null);
  const fill = useRef<DirectionalLight>(null);
  const { gl } = useThree();

  const day = useMemo(() => colorize(HARDWARE_DAY), []);
  const night = useMemo(() => colorize(HARDWARE_NIGHT), []);
  const scratch = useMemo(() => new Color(), []);
  const settled = useRef(false);

  const lerp = (from: number, to: number, t: number) => from + (to - from) * t;

  useFrame((_, delta) => {
    const goal = timeOfDay === 'night' ? 1 : 0;
    const next = still ? goal : advanceBlend(blendRef.current, timeOfDay, delta);

    if (next === blendRef.current && settled.current) return;

    blendRef.current = next;
    settled.current = true;
    const t = easeInOut(next);

    if (ambient.current) {
      ambient.current.intensity = lerp(
        HARDWARE_DAY.ambientIntensity,
        HARDWARE_NIGHT.ambientIntensity,
        t,
      );
    }

    if (hemi.current) {
      hemi.current.color.lerpColors(day.hemiSky, night.hemiSky, t);
      hemi.current.groundColor.lerpColors(day.hemiGround, night.hemiGround, t);
      hemi.current.intensity = lerp(
        HARDWARE_DAY.hemiIntensity,
        HARDWARE_NIGHT.hemiIntensity,
        t,
      );
    }

    if (key.current) {
      key.current.color.lerpColors(day.keyColor, night.keyColor, t);
      key.current.intensity = lerp(
        HARDWARE_DAY.keyIntensity,
        HARDWARE_NIGHT.keyIntensity,
        t,
      );
    }

    if (fill.current) {
      fill.current.color.lerpColors(day.fillColor, night.fillColor, t);
      fill.current.intensity = lerp(
        HARDWARE_DAY.fillIntensity,
        HARDWARE_NIGHT.fillIntensity,
        t,
      );
    }

    scratch.lerpColors(day.background, night.background, t);
    gl.setClearColor(scratch);
  });

  return (
    <>
      <ambientLight ref={ambient} intensity={HARDWARE_DAY.ambientIntensity} />
      <hemisphereLight
        ref={hemi}
        args={[HARDWARE_DAY.hemiSky, HARDWARE_DAY.hemiGround, HARDWARE_DAY.hemiIntensity]}
      />
      <directionalLight
        ref={key}
        position={[5, 8, 4]}
        intensity={HARDWARE_DAY.keyIntensity}
        castShadow
        shadow-mapSize={[1024, 1024]}
        // Nilai negatif mencegah striping acne pada bidang datar seperti
        // PCB, yang biasanya muncul kalau bias dibiarkan 0.
        shadow-bias={-0.0001}
        shadow-normalBias={0.02}
        // Area bayangan mengikuti footprint rakitan (±5.2 x ±4.1). Nilai lama
        // ±7 masih menutupi rakitan, tapi shadow map 1024 jadi terbuang untuk
        // area yang tidak pernah terkena bayangan, dan tepi bayangan muncul
        // kotak di luar batas.
        shadow-camera-left={-8}
        shadow-camera-right={8}
        shadow-camera-top={8}
        shadow-camera-bottom={-8}
        shadow-camera-near={0.5}
        shadow-camera-far={32}
      />
      <directionalLight
        ref={fill}
        position={[-5, 3, -4]}
        intensity={HARDWARE_DAY.fillIntensity}
        color={HARDWARE_DAY.fillColor}
      />
    </>
  );
}

/**
 * Putaran idle untuk seluruh rakitan.
 *
 * `rotation.y` bertambah pelan per frame, dibatasi oleh `still` supaya langsung
 * berhenti kalau pengguna memilih reduced motion - itu juga yang membuat scene
 * ikut `frameloop="demand"`, jadi di mode tersebut callback `useFrame` bahkan
 * tidak dijalankan dan tidak ada biaya sama sekali.
 *
 * Yang deliberately TIDAK ikut berputar: `ContactShadows`, `Grid`, dan lantai.
 * Ketiganya ada di luar grup ini di JSX. Bayangan yang ikut berputar akan
 * terlihat meluncur bersama lantai dan seluruh scene kehilangan rasa diam.
 */
function IdleSpin({ still, children }: { still: boolean; children: React.ReactNode }) {
  const group = useRef<Group>(null);

  useFrame((_, delta) => {
    if (still || !group.current) return;
    // `delta` dipakai, bukan angka tetap per frame: kalau tabnya sempat
    // ter-throttle dan beberapa frame datang sekaligus, angka tetap akan
    // membuat rakitan melompat jauh pada frame itu.
    group.current.rotation.y += delta * 0.0008;
  });

  return <group ref={group}>{children}</group>;
}

/**
 * Satu komponen di dalam PartFrame, dengan posisi dari `HARDWARE_PARTS`.
 *
 * `verdict` diteruskan sebagai prop, bukan dipanggil sendiri lewat
 * `useHardwareStatus()`. Hook itu menyimpan interval satu detik dan menulis ke
 * log store, jadi memanggilnya di sini dan sekali lagi di `HardwareCanvas`
 * akan membuat enam interval berjalan bersamaan dan setiap transisi tercatat
 * enam kali.
 */
function HardwarePart({
  id,
  verdict,
  hovered,
  selected,
  onHover,
  onSelect,
  still,
  labelHeight,
  children,
}: {
  id: HardwareComponentId;
  verdict: HardwareVerdict;
  hovered: HardwareComponentId | null;
  selected: HardwareComponentId | null;
  onHover: HardwareCanvasProps['onHover'];
  onSelect: HardwareCanvasProps['onSelect'];
  still: boolean;
  labelHeight: number;
  children: React.ReactNode;
}) {
  const part = HARDWARE_PARTS[id];

  return (
    <group position={part.position}>
      <PartFrame
        id={id}
        shortName={part.shortName}
        status={verdict[id].status}
        hovered={hovered === id}
        selected={selected === id}
        onHover={onHover}
        onSelect={onSelect}
        still={still}
        labelHeight={labelHeight}
      >
        {children}
      </PartFrame>
    </group>
  );
}

/**
 * Seluruh section perangkat keras: judul, canvas, panel detail, log, dan
 * Dev Mode.
 *
 * Disusun di file yang sama dengan `HardwareCanvas` supaya state hover dan
 * seleksi hanya ada di satu tempat. `Visualisasi.tsx` tinggal merender
 * `<HardwareSection />` di bawah scene greenhouse tanpa tahu apa pun tentang
 * isi section ini.
 */
export function HardwareSection({ still, timeOfDay = 'day' }: { still: boolean; timeOfDay?: TimeOfDay }) {
  const [hovered, setHovered] = useState<HardwareComponentId | null>(null);
  const [selected, setSelected] = useState<HardwareComponentId | null>(null);
  const [cursor, setCursor] = useState({ x: 0, y: 0 });
  const controlsRef = useRef<HardwareOrbitHandle>(null);
  // Hanya aktif kalau URL punya `?fps=1`, jadi tidak ada biaya di pemakaian normal.
  const showFps = useFpsFlag();

  // Section ini berada di bawah greenhouse pada halaman yang sama, jadi canvas
  // harus berhenti menggambar saat tidak terlihat.
  const [stageRef, stageInView] = useInViewCallback<HTMLDivElement>();
  const { tier, fps } = useAdaptiveQuality(stageInView);

  const verdict = useHardwareStatus();

  const onHover = useCallback((id: HardwareComponentId | null, point: { x: number; y: number } | null) => {
    setHovered(id);
    if (point) setCursor(point);
  }, []);

  const onSelect = useCallback((id: HardwareComponentId) => {
    setSelected((prev) => (prev === id ? null : id));
  }, []);

  return (
    // Lebar penuh sampai batas sidebar, sama seperti scene greenhouse di atas.
    // Padding-nya kecil supaya panel di bawah scene tidak terlihat sempit
    // dibanding canvas yang sekarang mengisi lebar penuh.
    <section className="relative w-full px-4 pb-10 pt-6 lg:px-6">
      <header className="mb-4">
        <h2 className="text-[20px] font-semibold text-foreground">Perangkat Keras ESP32</h2>
        <p className="mt-1 max-w-3xl text-[13px] leading-relaxed text-muted-foreground">
          {Object.keys(HARDWARE_PARTS).length} komponen dirender (termasuk komponen simulasi/tambahan
          untuk visualisasi) dengan {HARDWARE_WIRES.length} kabel koneksi. Model dibuat dari bentuk
          dasar three.js, tanpa file model eksternal. Klik komponen untuk melihat fungsi dan daftar pinnya.
        </p>
      </header>

      {/*
        Tinggi mengikuti viewport dengan batas atas dan bawah. Batas atas
        mencegah scene jadi terlalu tinggi di monitor besar, batas bawah
        menjaga kamera tetap punya jarak yang masuk akal di laptop pendek.
      */}
      <div
        ref={stageRef}
        className="relative h-[calc(100dvh-8rem)] max-h-[820px] min-h-[420px] w-full overflow-hidden rounded-xl border border-border"
      >
        <FpsMeter enabled={showFps} fps={fps} tier={tier} paused={!stageInView} />
        <HardwareCanvas
          verdict={verdict}
          still={still}
          hovered={hovered}
          selected={selected}
          onHover={onHover}
          onSelect={onSelect}
          controlsRef={controlsRef}
          quality={tier}
          active={stageInView}
          timeOfDay={timeOfDay}
        />

        {/*
          Reset tampilan memakai helper yang sama dengan kontrol orbit di dalam
          Canvas, jadi tidak perlu membuat instance Canvas kedua.
        */}
        <button
          type="button"
          onClick={() => resetHardwareView(controlsRef.current)}
          className="absolute right-4 top-4 z-10 rounded-xl border border-white/15 bg-black/70 px-3.5 py-2 text-[13px] text-white/90 shadow-xl backdrop-blur-md transition-colors hover:bg-black/85 hover:text-white"
        >
          Reset tampilan
        </button>

        {hovered !== null && (
          <div
            style={{ left: cursor.x + 14, top: cursor.y + 14 }}
            className="pointer-events-none absolute z-20 rounded-lg border border-white/15 bg-black/85 px-2.5 py-1.5 backdrop-blur-md"
          >
            <p className="text-[12px] font-medium text-white">
              {HARDWARE_PARTS[hovered].name}
            </p>
            <p
              className="font-[family-name:var(--font-mono)] text-[11px]"
              style={{ color: STATUS_COLOR[verdict[hovered].status] }}
            >
              {STATUS_LABEL[verdict[hovered].status]}
            </p>
          </div>
        )}
      </div>

      {/*
        Panel dikemas dua kolom di layar lebar, satu kolom di layar sempit.

        `items-stretch` (nilai default grid) dipakai sadar: kedua kolom
        memakai tinggi baris yang sama, sehingga panel detail mengikuti tinggi
        kolom log dan tidak terlihat setengah jadi dengan celah kosong di
        bawahnya.

        `min-h` pada grid memberi tinggi minimum yang mengikuti viewport. Tanpa
        itu, tinggi baris hanya ditentukan kolom log, dan di layar tinggi
        panel detail akan ikut pendek walau isinya sudah muat semua.

        Kolom kanan adalah flex container dengan `min-h-0`, dan tinggi area
        daftar log dikunci di dalam panelnya sendiri: `HardwareLogPanel` memakai
        `max-h-[400px] sm:max-h-[500px]` sebagai plafon, dan hanya `<ul>` di
        dalamnya yang bergulir. Versi sebelumnya membungkus log dengan
        `<div className="max-h-80">` yang merupakan blok biasa. Akibatnya
        `flex-1` di dalam daftar log tidak pernah mendapat tinggi terikat:
        daftar tumbuh mengikuti isi, melewati `max-h-80`, lalu menimpa Dev Mode
        di bawahnya.

        `gap-4` di kolom kanan itu yang mengukur jarak 16px antara Log Hardware
        dan Dev Mode. Keduanya adalah saudara di flex column, bukan anak dari
        area gulir, jadi posisi Dev Mode tidak pernah ikut bergeser saat daftar
        log digulir.
      */}
      <div className="mt-4 grid grid-cols-1 items-stretch gap-4 lg:min-h-[calc(100vh-18rem)] lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <ComponentDetailPanel
          selected={selected}
          verdict={verdict}
          still={still}
          quality={tier}
          onSelect={setSelected}
          onClear={() => setSelected(null)}
        />
        <div className="flex min-h-0 flex-col gap-4">
          <HardwareLogPanel />
          <DevSimulationPanel />
        </div>
      </div>
    </section>
  );
}

export { HARDWARE_ORBIT_TARGET };
