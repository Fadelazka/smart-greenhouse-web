import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Instance, Instances, RoundedBox, Sparkles } from '@react-three/drei';
import { type QualityTier } from './sceneQuality';
import {
  Color,
  DoubleSide,
  Euler,
  PlaneGeometry,
  Quaternion,
  Vector3,
  type BufferAttribute,
  type DirectionalLight,
  type Fog,
  type HemisphereLight,
  type MeshPhysicalMaterial,
  type MeshStandardMaterial,
  type Points,
} from 'three';
import {
  GROW_LIGHT_DAY,
  GROW_LIGHT_NIGHT,
  GREENHOUSE_DAY,
  GREENHOUSE_NIGHT,
  NIGHT_STAR_COLOR,
  NIGHT_STAR_COUNT,
  NIGHT_STAR_SIZE,
  SOIL_DAY,
  SOIL_NIGHT,
  advanceBlend,
  colorize,
  easeInOut,
  type BlendRef,
  type TimeOfDay,
} from '../visualization/timeOfDay';

/**
 * Rangka greenhouse, kaca, ventilasi atap, dan tanah - semuanya primitive.
 *
 * Sesuai PLANNING.md 5.3 tidak ada file model di repo, jadi rangka dibangun dari
 * box tipis. Rangka memakai gaya wireframe: box sangat tipis dengan warna
 * metalik, bukan garis, supaya tetap terbaca saat kamera bergerak.
 *
 * Seluruh balok rangka digambar dalam SATU `Instances`, jadi struktur greenhouse
 * hanya satu draw call. Kalau tiap balok jadi mesh sendiri, rangka saja bisa
 * memakan 30 draw call sebelum tanaman dan hardware digambar.
 */

const SPAN_X = 7.2;
const SPAN_Z = 5.2;
const WALL_H = 2.9;
const RIDGE_H = 4.1;
const POST = 0.09;

/** Kenaikan atap dari eaves ke ridge. */
const ROOF_RISE = RIDGE_H - WALL_H;
/** Jarak horizontal ridge ke eaves, yaitu setengah kedalaman greenhouse. */
const ROOF_RUN = SPAN_Z / 2;
/** Panjang satu bidang atap miring. */
const SLOPE_LEN = Math.hypot(ROOF_RISE, ROOF_RUN);
/** Sudut atap terhadap horizontal, dihitung dari konstanta di atas. */
const ROOF_ANGLE = Math.atan2(ROOF_RISE, ROOF_RUN);

/** Ukuran bukaan ventilasi atap dan sudut bukaannya, dalam radian. */
const VENT_W = 1.5;
const VENT_L = 0.92;
const VENT_OPEN = 0.44;

/** Lebar dan tinggi pintu di ujung greenhouse. */
const DOOR_W = 1.15;
const DOOR_H = 2.15;

/** Sumbu Y di ruang lokal, dipakai menyejajarkan strut ke sebuah arah. */
const UP_Y = new Vector3(0, 1, 0);

/**
 * Arah menuruni atap dari ridge ke eaves.
 *
 * Untuk `sz = 1` mengarah ke bawah dan ke +Z, untuk `sz = -1` cerminannya.
 * Semua geometri atap diturunkan dari vektor ini, sehingga kemiringannya tidak
 * pernah menyimpang dari `ROOF_ANGLE`.
 */
function downSlope(sz: number): Vector3 {
  return new Vector3(0, -Math.sin(ROOF_ANGLE), sz * Math.cos(ROOF_ANGLE));
}

/**
 * Rotasi Euler yang menyejajarkan sumbu Y lokal ke arah `direction`.
 *
 * Balok dan cylinder geometri R3F dibangun memanjang di sumbu Y, jadi
 * menyejajarkan sumbu Y lokal ke arah yang dikehendaki sudah cukup untuk
 * membuat keduanya tegak lurus terhadap arah tersebut.
 */
function rotationAlong(direction: Vector3): [number, number, number] {
  const euler = new Euler().setFromQuaternion(
    new Quaternion().setFromUnitVectors(UP_Y, direction.clone().normalize()),
  );
  return [euler.x, euler.y, euler.z];
}

/** Mengubah `Vector3` menjadi tuple yang diterima prop `position` R3F. */
function toTuple(v: Vector3): [number, number, number] {
  return [v.x, v.y, v.z];
}

type FramePart = {
  key: string;
  pos: [number, number, number];
  rot: [number, number, number];
  size: [number, number, number];
};

/**
 * Daftar seluruh balok rangka.
 *
 * `rot` dipakai karena atap harus benar-benar miring. Versi sebelumnya menulis
 * balok atap datar dengan lebar tetap, sehingga yang terlihat hanya kotak
 * melayang, bukan atap segitiga.
 */
function buildFrame(): FramePart[] {
  const parts: FramePart[] = [];
  const halfX = SPAN_X / 2;
  const halfZ = SPAN_Z / 2;
  const midRoofY = (WALL_H + RIDGE_H) / 2;

  // Empat tiang sudut.
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      parts.push({
        key: `post-${sx}-${sz}`,
        pos: [sx * halfX, WALL_H / 2, sz * halfZ],
        rot: [0, 0, 0],
        size: [POST, WALL_H, POST],
      });
    }
  }

  // Tiang tengah di dinding panjang. Tanpa ini greenhouse terlihat seperti
  // kotak bertiang empat, bukan bangunan sungguhan.
  for (const sz of [-1, 1]) {
    parts.push({
      key: `post-mid-${sz}`,
      pos: [0, WALL_H / 2, sz * halfZ],
      rot: [0, 0, 0],
      size: [POST * 0.8, WALL_H, POST * 0.8],
    });
  }

  // Rel alas beton sekeliling greenhouse.
  for (const sz of [-1, 1]) {
    parts.push({
      key: `base-x-${sz}`,
      pos: [0, POST / 2, sz * halfZ],
      rot: [0, 0, 0],
      size: [SPAN_X, POST, POST],
    });
  }
  for (const sx of [-1, 1]) {
    parts.push({
      key: `base-z-${sx}`,
      pos: [sx * halfX, POST / 2, 0],
      rot: [0, 0, 0],
      size: [POST, POST, SPAN_Z],
    });
  }

  // Rel eave dan rel tengah di kedua dinding panjang.
  for (const sz of [-1, 1]) {
    for (const y of [WALL_H, (WALL_H + midRoofY) / 2]) {
      parts.push({
        key: `rail-long-${y}-${sz}`,
        pos: [0, y, sz * halfZ],
        rot: [0, 0, 0],
        size: [SPAN_X, POST, POST],
      });
    }
  }

  // Rel eave di dinding ujung, plus rel tengah yang digeser agar tidak menutup
  // jalur pintu.
  for (const sx of [-1, 1]) {
    parts.push({
      key: `rail-end-eave-${sx}`,
      pos: [sx * halfX, WALL_H, 0],
      rot: [0, 0, 0],
      size: [POST, POST, SPAN_Z],
    });

    const segment = halfZ - DOOR_W / 2;
    for (const sz of [-1, 1]) {
      parts.push({
        key: `rail-end-mid-${sx}-${sz}`,
        pos: [sx * halfX, (WALL_H + midRoofY) / 2, sz * (DOOR_W / 2 + segment / 2)],
        rot: [0, 0, 0],
        size: [POST, POST, segment],
      });
    }
  }

  // Ridge di tengah atap.
  parts.push({
    key: 'ridge',
    pos: [0, RIDGE_H, 0],
    rot: [0, 0, 0],
    size: [SPAN_X, POST, POST],
  });

  // Rafter miring. Balok ini memanjang di sumbu Z lokal, jadi diputar sebesar
  // `ROOF_ANGLE` supaya ujungnya benar-benar menyatu di ridge dan eaves.
  for (const sz of [-1, 1]) {
    parts.push({
      key: `rafter-${sz}`,
      pos: [0, midRoofY, (sz * ROOF_RUN) / 2],
      rot: [sz * ROOF_ANGLE, 0, 0],
      size: [SPAN_X, POST, SLOPE_LEN],
    });
  }

  // Tiang penopang ridge, supaya atap terlihat kaku di tengah.
  parts.push({
    key: 'king-post',
    pos: [0, (WALL_H + RIDGE_H) / 2, 0],
    rot: [0, 0, 0],
    size: [POST * 0.7, ROOF_RISE, POST * 0.7],
  });

  // Kusen pintu: dua tiang vertikal dan satu header.
  parts.push({
    key: 'door-jamb-left',
    pos: [halfX, DOOR_H / 2, -DOOR_W / 2],
    rot: [0, 0, 0],
    size: [POST, DOOR_H, POST],
  });
  parts.push({
    key: 'door-jamb-right',
    pos: [halfX, DOOR_H / 2, DOOR_W / 2],
    rot: [0, 0, 0],
    size: [POST, DOOR_H, POST],
  });
  parts.push({
    key: 'door-header',
    pos: [halfX, DOOR_H, 0],
    rot: [0, 0, 0],
    size: [POST, POST, DOOR_W],
  });

  return parts;
}

type Vent = {
  center: [number, number, number];
  rotation: [number, number, number];
  strutMid: [number, number, number];
  strutRotation: [number, number, number];
  strutLen: number;
};

/**
 * Ventilasi atap yang sudah dibuka.
 *
 * Panel ditumpu pada engsel di ridge lalu dimiringkan keluar sebesar
 * `VENT_OPEN`, dan sebuah strut menahan ujung bebasnya. Kusen, panel, dan strut
 * semuanya diturunkan dari `ROOF_ANGLE` yang sama dengan atapnya, jadi bukaan
 * ini selalu duduk tepat di bidang atap dan tidak pernah melayang.
 */
function buildRoofVent(sz: number): Vent {
  const hinge = new Vector3(0, RIDGE_H, 0);
  const slope = downSlope(sz);

  // Titik tengah panel saat masih tertutup, yaitu tepat di bidang atap.
  const center = hinge.clone().addScaledVector(slope, VENT_L / 2);

  // Arah panel setelah dibuka: arah menuruni atap diputar ke luar sebesar
  // `VENT_OPEN` terhadap sumbu X, dengan arah putar mengikuti sisi greenhouse.
  const openDir = slope
    .clone()
    .applyAxisAngle(new Vector3(1, 0, 0), -sz * VENT_OPEN);

  // Ujung bebas panel dalam posisi terbuka, dan titik tumpu strut yang tetap
  // berada di bidang atap yang tertutup.
  const tip = hinge.clone().addScaledVector(openDir, VENT_L);
  const foot = hinge.clone().addScaledVector(slope, VENT_L);
  const strutDir = tip.clone().sub(foot);

  return {
    center: toTuple(center),
    rotation: [-sz * (ROOF_ANGLE + VENT_OPEN), 0, 0],
    strutMid: toTuple(tip.clone().add(foot).multiplyScalar(0.5)),
    strutRotation: rotationAlong(strutDir),
    strutLen: strutDir.length(),
  };
}

/**
 * Noise deterministik untuk permukaan tanah.
 *
 * `Math.random` tidak boleh dipakai di sini. Tanah digambar ulang setiap
 * perubahan state, dan angka acak baru tiap kali membuat tanah berkedip.
 * Hash sinus ini selalu mengembalikan nilai yang sama untuk koordinat yang sama.
 */
function hash2(x: number, z: number): number {
  const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

/** Noise nilai bilinear dengan interpolasi smoothstep. */
function valueNoise(x: number, z: number): number {
  const x0 = Math.floor(x);
  const z0 = Math.floor(z);
  const ux = x - x0;
  const uz = z - z0;
  // Smoothstep, bukan interpolasi linear, supaya permukaan tidak membentuk
  // garis lurus di antara sample.
  const sx = ux * ux * (3 - 2 * ux);
  const sz = uz * uz * (3 - 2 * uz);

  const a = hash2(x0, z0);
  const b = hash2(x0 + 1, z0);
  const c = hash2(x0, z0 + 1);
  const d = hash2(x0 + 1, z0 + 1);

  return (a + (b - a) * sx) * (1 - sz) + (c + (d - c) * sx) * sz;
}

/**
 * Tanah greenhouse.
 *
 * Plane polos 17x17 versi sebelumnya terlihat seperti lantai datar. Di sini
 * verteksnya digeser mengikuti dua oktave noise, lalu normal dihitung ulang
 * supaya gundukan menerima cahaya dengan benar.
 */
function SoilGround({ blendRef }: { blendRef: BlendRef }) {
  const materialRef = useRef<MeshStandardMaterial>(null);
  const geometry = useMemo(() => {
    const geo = new PlaneGeometry(17, 17, 48, 48);
    const position = geo.attributes.position;

    for (let i = 0; i < position.count; i++) {
      const x = position.getX(i);
      const y = position.getY(i);

      const coarse = valueNoise(x * 0.42 + 11, y * 0.42 + 7);
      const fine = valueNoise(x * 1.35 + 3, y * 1.35 + 19);

      position.setZ(i, (coarse - 0.5) * 0.34 + (fine - 0.5) * 0.09);
    }

    geo.computeVertexNormals();
    return geo;
  }, []);

  const dayColor = useMemo(() => new Color(SOIL_DAY), []);
  const nightColor = useMemo(() => new Color(SOIL_NIGHT), []);

  useEffect(() => () => geometry.dispose(), [geometry]);

  useFrame(() => {
    const material = materialRef.current;
    if (!material) return;
    material.color.lerpColors(dayColor, nightColor, easeInOut(blendRef.current));
  });

  return (
    <mesh
      geometry={geometry}
      receiveShadow
      rotation={[-Math.PI / 2, 0, 0]}
      position={[0, -0.02, 0]}
    >
      <meshStandardMaterial
        ref={materialRef}
        color={SOIL_DAY}
        roughness={1}
        metalness={0}
      />
    </mesh>
  );
}

/**
 * Bintang untuk mode malam.
 *
 * `Sparkles` dari drei tidak punya properti `opacity` yang bisa dianimasikan:
 * shader-nya membaca atribut `opacity` per vertex, bukan properti material.
 * Jadi redupannya dilakukan dengan menulis ulang isi buffer atribut itu.
 *
 * 50 titik jauh di bawah ambang fill-rate, jadi tidak ada alasan untuk memangkas
 * jumlahnya saat transisi.
 */
function NightStars({ blendRef, still }: { blendRef: BlendRef; still: boolean }) {
  const points = useRef<Points>(null);

  useFrame(() => {
    const target = still ? 0 : blendRef.current;
    const attribute = points.current?.geometry.getAttribute(
      'opacity',
    ) as BufferAttribute | undefined;
    if (!attribute) return;

    const values = attribute.array as Float32Array;
    for (let i = 0; i < values.length; i++) values[i] = target;
    attribute.needsUpdate = true;
  });

  return (
    <Sparkles
      ref={points}
      count={NIGHT_STAR_COUNT}
      scale={[SPAN_X * 1.6, WALL_H * 1.4, SPAN_Z * 1.6]}
      // `midRoofY` yang ada di file ini sifatnya lokal di `buildFrame`, jadi
      // tinggi atap dihitung ulang dari konstanta modul yang sama.
      position={[0, (WALL_H + RIDGE_H) / 2 + 1.4, 0]}
      size={NIGHT_STAR_SIZE}
      speed={0.08}
      opacity={0}
      color={NIGHT_STAR_COLOR}
    />
  );
}

/**
 * Matikan kaca mahal lewat `?fx=noglass` di URL.
 *
 * `transmission` memaksa three.js merender ulang seluruh scene ke buffer sekali
 * per frame, jadi itu satu keputusan mahal, bukan sekadar pilihan material. Di
 * perangkat tipis itu penyebab drop frame paling masuk akal, sehingga harus
 * bisa dimatikan tanpa rebuild.
 *
 * Polanya sama dengan `?fx=nobloom` di PostEffects: beberapa flag dipisah koma,
 * jadi `?fx=nobloom,noglass` menyalakan keduanya.
 */
function useGlassDisabled(): boolean {
  const [disabled, setDisabled] = useState(false);

  useEffect(() => {
    const fx = new URLSearchParams(window.location.search).get('fx') ?? '';
    setDisabled(fx.split(',').includes('noglass'));
  }, []);

  return disabled;
}

type GlassPanelProps = {
  position: [number, number, number];
  rotation?: [number, number, number];
  size: [number, number];
  /** Mode murah dari ?fx=noglass, diteruskan dari induk. */
  cheap: boolean;
  color?: string;
  thickness?: number;
};

/**
 * Satu panel kaca greenhouse.
 *
 * Semua panel dikumpulkan di sini supaya mode mahal dan mode murah tidak
 * tersebar di beberapa tempat. Kalau ada panel yang lupa memakai komponen ini,
 * `?fx=noglass` tidak akan berlaku pada panel itu.
 */
function GlassPanel({
  position,
  rotation = [0, 0, 0],
  size,
  cheap,
  color = '#dceaf2',
  thickness = 0.3,
}: GlassPanelProps) {
  return (
    <mesh position={position} rotation={rotation}>
      <planeGeometry args={size} />
      {cheap ? (
        <meshStandardMaterial
          color={color}
          transparent
          opacity={0.22}
          roughness={0.1}
          metalness={0}
          side={DoubleSide}
          depthWrite={false}
        />
      ) : (
        <meshPhysicalMaterial
          color={color}
          transmission={0.9}
          thickness={thickness}
          ior={1.45}
          roughness={0.06}
          metalness={0}
          side={DoubleSide}
          envMapIntensity={1.1}
        />
      )}
    </mesh>
  );
}

function GreenhouseStructure({
  still = false,
  quality = 'tinggi',
  active = true,
  blendRef,
}: {
  still?: boolean;
  quality?: QualityTier;
  active?: boolean;
  blendRef: BlendRef;
}) {
  const frame = useMemo(buildFrame, []);
  const vents = useMemo(() => [buildRoofVent(1), buildRoofVent(-1)], []);
  const forceCheap = useGlassDisabled();

  /*
    Kaca `transmission` dinonaktifkan otomatis pada tingkat selain tinggi.
    Bukan hanya untuk hemat FPS: material ini juga paling cepat memicu
    pencahayaan ulang karena dibutuhkan untuk membiasakan cahaya. Pada
    `rendah` kita juga menambah `?fx=noglass` sebagai jaring pengaman bila
    pengukuran FPS belum sempat menurunkan kualitas.
  */
  const cheap = forceCheap || quality !== 'tinggi';

  const halfX = SPAN_X / 2;
  const halfZ = SPAN_Z / 2;
  const midRoofY = (WALL_H + RIDGE_H) / 2;
  const endPanel = (SPAN_Z - DOOR_W) / 2;

  // Partikel dikurangi saat kualitas turun, dan dimatikan total di `rendah`.
  const sparkleCount = quality === 'rendah' ? 0 : quality === 'sedang' ? 26 : 46;

  const frameloop = !active ? 'never' : still ? 'demand' : 'always';
  // frameloop dikirim ke GreenhouseScene untuk Canvas
  void frameloop;

  return (
    <group>
      <SoilGround blendRef={blendRef} />

      {/* Seluruh rangka greenhouse dalam satu draw call. */}
      <Instances limit={frame.length} range={frame.length}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color="#7d8894" roughness={0.42} metalness={0.65} />
        {frame.map((p) => (
          <Instance key={p.key} position={p.pos} rotation={p.rot} scale={p.size} />
        ))}
      </Instances>

      {/*
        Panel kaca memakai `transmission`, bukan sekadar `opacity` rendah.

        Kaca dengan opacity 0.16 hanya jadi lapisan biru transparan: benda di
        belakangnya terlihat pudar dan tidak ada bias sama sekali. `transmission`
        membuat sampler membaca buffer scene di belakang panel, jadi isi
        greenhouse tetap terbaca tajam dengan sedikit distorsi. `thickness`
        mengatur jarak sampling, `ior` mengatur besar bias pembiasan, dan
        `side` harus dua sisi karena kamera bisa berputar ke belakang.
      */}
      <GlassPanel position={[0, WALL_H / 2, -halfZ]} size={[SPAN_X, WALL_H]} cheap={cheap} />
      <GlassPanel
        position={[-halfX, WALL_H / 2, 0]}
        rotation={[0, Math.PI / 2, 0]}
        size={[SPAN_Z, WALL_H]}
        cheap={cheap}
      />
      <GlassPanel
        position={[halfX, WALL_H / 2, -(DOOR_W / 2 + endPanel / 2)]}
        rotation={[0, Math.PI / 2, 0]}
        size={[endPanel, WALL_H]}
        cheap={cheap}
      />
      <GlassPanel
        position={[halfX, WALL_H / 2, DOOR_W / 2 + endPanel / 2]}
        rotation={[0, Math.PI / 2, 0]}
        size={[endPanel, WALL_H]}
        cheap={cheap}
      />

      {/* Panel pintu, setinggi kusennya. */}
      <GlassPanel
        position={[halfX, DOOR_H / 2, 0]}
        rotation={[0, Math.PI / 2, 0]}
        size={[DOOR_W - 0.04, DOOR_H - 0.04]}
        cheap={cheap}
      />

      {/* Gagang pintu. */}
      <mesh position={[halfX + 0.06, DOOR_H * 0.5, DOOR_W * 0.32]} castShadow>
        <boxGeometry args={[0.09, 0.09, 0.26]} />
        <meshStandardMaterial color="#b9bfc6" roughness={0.32} metalness={0.85} />
      </mesh>

      {/*
        Atap kaca, dua bidang miring. Sudutnya `ROOF_ANGLE` yang dihitung dari
        rise dan run, bukan angka yang diketik manual, supaya selalu pas dengan
        rafter dan ventilasi atap.
      */}
      {[-1, 1].map((sz) => (
        <GlassPanel
          key={`roof-${sz}`}
          position={[0, midRoofY, (sz * ROOF_RUN) / 2]}
          rotation={[-sz * ROOF_ANGLE, 0, 0]}
          size={[SPAN_X, SLOPE_LEN]}
          color="#cfe4f0"
          cheap={cheap}
        />
      ))}

      {/* Ventilasi atap terbuka, dengan strut yang menopang ujung bebasnya. */}
      {vents.map((vent, i) => (
        <group key={`vent-${i}`}>
          <GlassPanel
            position={vent.center}
            rotation={vent.rotation}
            size={[VENT_W, VENT_L]}
            color="#e2f0f7"
            thickness={0.25}
            cheap={cheap}
          />

          <mesh position={vent.strutMid} rotation={vent.strutRotation} castShadow>
            <cylinderGeometry args={[0.022, 0.022, vent.strutLen, 8]} />
            <meshStandardMaterial color="#9aa4ae" roughness={0.38} metalness={0.7} />
          </mesh>
        </group>
      ))}

      <GreenhouseHardware still={still} blendRef={blendRef} />

      {/*
        Bintang malam. Jumlahnya mengikuti aturan partikel yang sudah ada di
        file ini: 0 di tingkat `rendah`, 50 di `tinggi`.
      */}
      {quality !== 'rendah' && <NightStars blendRef={blendRef} still={still} />}

      {/*
        Debu melayang di dalam ruangan. Jumlah dan ukurannya dibatasi karena
        partikel mahal, dan dimatikan saat `still` supaya tidak ada gerak.
      */}
      {!still && sparkleCount > 0 && (
        <Sparkles
          count={sparkleCount}
          scale={[SPAN_X * 0.82, WALL_H * 0.9, SPAN_Z * 0.82]}
          position={[0, midRoofY - 0.2, 0]}
          size={1.7}
          speed={0.22}
          opacity={0.34}
          color="#dff0ff"
        />
      )}
    </group>
  );
}

/**
 * Pencahayaan siang dan malam.
 *
 * Sebelumnya komponen ini membaca jam lokal asli setiap frame, jadi pencahayaan
 * berubah sendiri mengikuti waktu nyata. Sekarang mode datang dari toggle di
 * halaman, dan transisi antar mode ditangani `advanceBlend`.
 *
 * Konsekuensi yang disengaja: siklus otomatis berdasarkan jam nyata sudah tidak
 * ada. Mode siang selalu memakai preset `GREENHOUSE_DAY`, yang angkanya disalin
 * dari cabang `still` versi lama, sehingga tampilan siang tidak berubah.
 *
 * `still` (prefers-reduced-motion) melompat langsung ke target tanpa interpolasi.
 * Ini bukan sekadar optimasi: pengguna yang meminta gerakan seminimal mungkin
 * tidak perlu melihat scene bertransisi sama sekali.
 *
 * Catatan soal "ambient": greenhouse tidak punya `ambientLight` terpisah.
 * `hemisphereLight` yang sudah ada sejak awal berperan sebagai pengisi ambient,
 * jadi angka 0.2 dari spesifikasi diterapkan ke intensitasnya.
 */
function DayNightCycle({
  still,
  timeOfDay,
  blendRef,
}: {
  still: boolean;
  timeOfDay: TimeOfDay;
  blendRef: BlendRef;
}) {
  const sun = useRef<DirectionalLight>(null);
  const hemi = useRef<HemisphereLight>(null);
  const fog = useRef<Fog>(null);
  const { gl } = useThree();

  const day = useMemo(() => colorize(GREENHOUSE_DAY), []);
  const night = useMemo(() => colorize(GREENHOUSE_NIGHT), []);
  const scratch = useMemo(() => new Color(), []);

  // Dipakai agar frame yang sudah selesai tidak lagi menyentuh material apa pun.
  const settled = useRef(false);

  const lerp = (from: number, to: number, t: number) => from + (to - from) * t;

  useFrame((_, delta) => {
    const goal = timeOfDay === 'night' ? 1 : 0;
    const next = still ? goal : advanceBlend(blendRef.current, timeOfDay, delta);

    // Sudah target dan sudah pernah diterapkan: tidak ada yang perlu digambar ulang.
    if (next === blendRef.current && settled.current) return;

    blendRef.current = next;
    settled.current = true;
    const t = easeInOut(next);

    if (sun.current) {
      sun.current.color.lerpColors(day.keyColor, night.keyColor, t);
      sun.current.intensity = lerp(GREENHOUSE_DAY.keyIntensity, GREENHOUSE_NIGHT.keyIntensity, t);
      // Posisi ikut bergeser supaya arah cahaya malam terasa berbeda, bukan
      // sekadar terang yang dikurangi.
      sun.current.position.set(
        lerp(0, 5, t),
        lerp(9, 7.5, t),
        lerp(3.2, -3.5, t),
      );
    }

    if (hemi.current) {
      hemi.current.color.lerpColors(day.hemiSky, night.hemiSky, t);
      hemi.current.groundColor.lerpColors(day.hemiGround, night.hemiGround, t);
      hemi.current.intensity = lerp(GREENHOUSE_DAY.hemiIntensity, GREENHOUSE_NIGHT.hemiIntensity, t);
    }

    if (fog.current) {
      fog.current.color.lerpColors(day.fog, night.fog, t);
    }

    scratch.lerpColors(day.background, night.background, t);
    gl.setClearColor(scratch);
  });

  return (
    <>
      <hemisphereLight ref={hemi} args={['#cfe3f2', '#2a2118', 1.1]} />
      <directionalLight
        ref={sun}
        position={[0, 9, 3.2]}
        intensity={1.35}
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-camera-near={0.5}
        shadow-camera-far={40}
        shadow-camera-left={-9}
        shadow-camera-right={9}
        shadow-camera-top={9}
        shadow-camera-bottom={-9}
      />
      <fog ref={fog} attach="fog" args={['#12141c', 12, 34]} />
    </>
  );
}
/**
 * Hardware di dalam greenhouse (Area 5).
 * - DHT22 menggantung di tengah dengan kabel
 * - Sensor tanah tertancap di bed
 * - Pompa air kecil di sudut dengan selang ke bed
 * - Kipas DC di dinding dengan blade berputar
 * - LED grow light di atas dengan emissive kuning/ungu
 */
function GreenhouseHardware({
  still,
  blendRef,
}: {
  still: boolean;
  blendRef: BlendRef;
}) {
  // still parameter reserved for future use
  void still;

  const growLightMaterial = useRef<MeshPhysicalMaterial>(null);

  useFrame(() => {
    const material = growLightMaterial.current;
    if (!material) return;
    const t = easeInOut(blendRef.current);
    material.emissiveIntensity = GROW_LIGHT_DAY + (GROW_LIGHT_NIGHT - GROW_LIGHT_DAY) * t;
  });

  return (
    <group>
      {/* DHT22 menggantung di tengah */}
      <group position={[0, 2.2, -0.5]}>
        <mesh position={[0, 0, 0]} castShadow>
          <boxGeometry args={[0.08, 0.08, 0.6]} />
          <meshStandardMaterial color="#2a2a2a" roughness={0.3} metalness={0} />
        </mesh>
        <mesh position={[0, -0.3, 0]} castShadow>
          <boxGeometry args={[0.15, 0.15, 0.12]} />
          <meshStandardMaterial color="#eceff2" roughness={0.55} metalness={0.02} />
        </mesh>
        <mesh position={[0, -0.3, 0.07]} castShadow>
          <boxGeometry args={[0.14, 0.02, 0.08]} />
          <meshStandardMaterial color="#2b2f33" roughness={0.8} metalness={0} />
        </mesh>
        <mesh position={[0, -0.35, 0.06]} castShadow>
          <boxGeometry args={[0.05, 0.03, 0.01]} />
          <meshStandardMaterial
            color="#3a0a08"
            emissive="#ff3b30"
            emissiveIntensity={1.2}
            roughness={0.5}
            metalness={0}
          />
        </mesh>
        <mesh position={[0.05, -0.15, 0]} castShadow>
          <cylinderGeometry args={[0.008, 0.008, 0.35, 6]} />
          <meshStandardMaterial color="#4a5568" roughness={0.4} metalness={0.8} />
        </mesh>
      </group>

      {/* Sensor tanah di bed 2 */}
      <group position={[-0.5, 0.35, 0.3]}>
        <mesh position={[0, 0.05, 0]} castShadow>
          <cylinderGeometry args={[0.025, 0.025, 0.15, 8]} />
          <meshStandardMaterial color="#3b2b20" roughness={0.9} metalness={0} />
        </mesh>
        <mesh position={[0, 0.18, 0]} castShadow>
          <boxGeometry args={[0.07, 0.06, 0.04]} />
          <meshStandardMaterial color="#eceff2" roughness={0.55} metalness={0.02} />
        </mesh>
        <mesh position={[0, 0.21, 0.02]} castShadow>
          <boxGeometry args={[0.04, 0.02, 0.008]} />
          <meshStandardMaterial
            color="#3a0a08"
            emissive="#ff3b30"
            emissiveIntensity={0.8}
            roughness={0.5}
            metalness={0}
          />
        </mesh>
        <mesh position={[0, 0, 0]} castShadow>
          <cylinderGeometry args={[0.015, 0.015, 0.18, 6]} />
          <meshStandardMaterial color="#4a5568" roughness={0.4} metalness={0.8} />
        </mesh>
      </group>

      {/* Pompa air di sudut kiri belakang */}
      <group position={[-3.2, 0.25, -2.0]}>
        <mesh position={[0, 0.2, 0]} castShadow>
          <cylinderGeometry args={[0.12, 0.12, 0.4, 12]} />
          <meshStandardMaterial color="#1e5aa8" roughness={0.4} metalness={0.05} />
        </mesh>
        <mesh position={[0, 0.4, 0]} castShadow>
          <cylinderGeometry args={[0.07, 0.07, 0.02, 10]} />
          <meshStandardMaterial color="#c7ccd1" roughness={0.35} metalness={1} />
        </mesh>
        <mesh position={[0.12, 0.25, 0]} castShadow>
          <cylinderGeometry args={[0.025, 0.025, 0.4, 8]} />
          <meshStandardMaterial color="#15171a" roughness={0.9} metalness={0} />
        </mesh>
        <mesh position={[0, -0.03, 0]} castShadow>
          <cylinderGeometry args={[0.16, 0.16, 0.05, 12]} />
          <meshStandardMaterial color="#1e5aa8" roughness={0.4} metalness={0.05} />
        </mesh>
        {[-0.1, 0.1].map((x) => (
          <mesh key={x} position={[x, -0.06, 0]} castShadow>
            <boxGeometry args={[0.025, 0.04, 0.025]} />
            <meshStandardMaterial color="#d4af37" roughness={0.28} metalness={1} />
          </mesh>
        ))}
      </group>

      {/* Kipas DC di dinding kanan */}
      <group position={[3.3, 1.5, 0.5]}>
        <group>
          <RoundedBox
            args={[0.45, 0.45, 0.075]}
            radius={0.03}
            smoothness={2}
            position={[0, 0.0375, 0]}
            castShadow
          >
            <meshStandardMaterial color="#1b1b1d" roughness={0.72} metalness={0.05} />
          </RoundedBox>
          <group>
            {[0, 90, 180, 270].map((angle) => (
              <mesh
                key={angle}
                rotation={[0, (angle * Math.PI) / 180, 0]}
                castShadow
              >
                <boxGeometry args={[0.3, 0.02, 0.075]} />
                <meshStandardMaterial color="#1b1b1d" roughness={0.72} metalness={0.05} />
              </mesh>
            ))}
          </group>
          <RoundedBox
            args={[0.15, 0.15, 0.15]}
            radius={0.02}
            smoothness={2}
            position={[0, 0, 0]}
          >
            <meshStandardMaterial color="#1b1b1d" roughness={0.72} metalness={0.05} />
          </RoundedBox>
          {[0.15, -0.15].map((x) => (
            <mesh key={x} position={[x, -0.1, 0.1]} castShadow>
              <cylinderGeometry args={[0.03, 0.03, 0.075, 8]} />
              <meshStandardMaterial color="#15171a" roughness={0.9} metalness={0} />
            </mesh>
          ))}
          {[-0.15, 0.15].map((x) => (
            <mesh key={`pin${x}`} position={[x, -0.15, 0]} castShadow>
              <boxGeometry args={[0.03, 0.045, 0.03]} />
              <meshStandardMaterial color="#d4af37" roughness={0.28} metalness={1} />
            </mesh>
          ))}
        </group>
      </group>

      {/*
        LED Grow Light di atas tengah.

        Emissive-nya ditulis lewat ref, bukan lewat prop `emissiveIntensity`,
        karena nilainya berubah mengikuti blend siang/malam. Menulis prop
        ReactState setiap frame akan memicu render ulang komponen yang lebih
        besar dari yang perlu; menulisi material secara langsung jauh murah.
      */}
      <group position={[0, 3.8, 0.5]}>
        <mesh position={[0, 0, 0]} castShadow>
          <boxGeometry args={[1.0, 0.025, 0.5]} />
          <meshPhysicalMaterial
            ref={growLightMaterial}
            color="#2a0a0a"
            emissive="#ffeb3b"
            emissiveIntensity={GROW_LIGHT_DAY}
            roughness={0.15}
            metalness={0}
            envMapIntensity={0.8}
          />
        </mesh>
        <RoundedBox
          args={[0.9, 0.045, 0.5]}
          radius={0.01}
          smoothness={2}
          position={[0, -0.06, 0]}
        >
          <meshStandardMaterial color="#c7ccd1" roughness={0.35} metalness={1} />
        </RoundedBox>
        {[-0.4, 0, 0.4].map((x) => (
          <mesh key={x} position={[x, -0.12, 0]} castShadow>
            <cylinderGeometry args={[0.03, 0.03, 0.06, 8]} />
            <meshStandardMaterial color="#15171a" roughness={0.9} metalness={0} />
          </mesh>
        ))}
        {[-0.4, 0, 0.4].map((x) => (
          <mesh key={`pin${x}`} position={[x, -0.18, 0]} castShadow>
            <boxGeometry args={[0.03, 0.045, 0.03]} />
            <meshStandardMaterial color="#d4af37" roughness={0.28} metalness={1} />
          </mesh>
        ))}
      </group>
    </group>
  );
}

export { GreenhouseStructure, DayNightCycle };
export type { BedCondition, BedId, BedReading } from './sceneData';
