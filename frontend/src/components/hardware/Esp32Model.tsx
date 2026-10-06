import { Suspense, useLayoutEffect, useMemo, useRef } from 'react';
import { RoundedBox, Text } from '@react-three/drei';
import type { InstancedMesh } from 'three';
import { Matrix4 } from 'three';
import { HARDWARE_PARTS } from './hardwareData';
import { FONT_MONO_BOLD } from './fonts';
import { useHardwareMaterials } from './materials';

/**
 * ESP32 DevKit C V4 (skala 1.5x).
 *
 * Detail tambahan (Area 4):
 * - Silkscreen jalur sirkuit putih
 * - Label pin (3V3, GND, GPIO 15, GPIO 34, GPIO 2, GPIO 21, GPIO 22) pakai Text
 * - Tombol EN & BOOT + label
 * - LED power merah emissive + LED aktivitas hijau
 * - Chip WROOM dengan tulisan "ESP32" dan "WROOM-32D"
 * - Port micro-USB dengan rongga
 * - Antena PCB
 * - Pin header 38 pin (InstancedMesh)
 */

const PINS_PER_SIDE = 19;
const PIN_PITCH = 0.062;

const [BOARD_W, BOARD_H, BOARD_D] = HARDWARE_PARTS.esp32.size;

const TOP = BOARD_H;

const TRACE_W = 0.012;

const TRACES: ReadonlyArray<{ x: number; z: number; w: number; d: number }> = [
  { x: -0.825, z: -0.51, w: 1.65, d: TRACE_W },
  { x: -0.825, z: -0.3, w: 1.65, d: TRACE_W },
  { x: -0.825, z: 0.33, w: 1.5, d: TRACE_W },
  { x: -0.75, z: 0.63, w: 1.8, d: TRACE_W },
  { x: -1.425, z: -0.405, w: TRACE_W, d: 0.21 },
  { x: -0.225, z: -0.405, w: TRACE_W, d: 0.21 },
  { x: 0.45, z: -0.135, w: TRACE_W, d: 0.39 },
  { x: 0.075, z: 0.48, w: TRACE_W, d: 0.3 },
  { x: -1.275, z: -0.84, w: TRACE_W, d: 0.24 },
  { x: -0.75, z: -0.84, w: TRACE_W, d: 0.24 },
  { x: -0.225, z: -0.84, w: TRACE_W, d: 0.24 },
  { x: 0.3, z: -0.84, w: TRACE_W, d: 0.24 },
];

// Label pin untuk kedua sisi header (sumbu Z)
const PIN_LABELS: ReadonlyArray<{ side: -1 | 1; index: number; label: string }> = [
  { side: -1, index: 0, label: '3V3' },
  { side: -1, index: 1, label: 'GND' },
  { side: -1, index: 2, label: 'GPIO 15' },
  { side: -1, index: 3, label: 'GPIO 14' },
  { side: -1, index: 4, label: 'GPIO 12' },
  { side: -1, index: 5, label: 'GPIO 13' },
  { side: -1, index: 6, label: 'GPIO 25' },
  { side: -1, index: 7, label: 'GPIO 26' },
  { side: -1, index: 8, label: 'GPIO 27' },
  { side: -1, index: 9, label: 'GPIO 33' },
  { side: -1, index: 10, label: 'GPIO 32' },
  { side: -1, index: 11, label: 'GPIO 35' },
  { side: -1, index: 12, label: 'GPIO 34' },
  { side: -1, index: 13, label: 'GPIO 39' },
  { side: -1, index: 14, label: 'GPIO 36' },
  { side: -1, index: 15, label: 'GND' },
  { side: -1, index: 16, label: 'VIN' },
  { side: -1, index: 17, label: 'EN' },
  { side: -1, index: 18, label: 'VP' },

  /*
    Sisi +Z. Entri yang sama persis labelnya sudah muncul di index lain
    dibuang: label pin pada board fisik hanya boleh muncul sekali, jadi
    "GPIO 18" dua kali bukan dua pin - itu satu pin yang tertulis ganda dan
    bikin React menabrak key duplikat.
  */
  { side: 1, index: 0, label: 'GND' },
  { side: 1, index: 1, label: '3V3' },
  { side: 1, index: 2, label: 'GPIO 2' },
  { side: 1, index: 3, label: 'GPIO 4' },
  { side: 1, index: 4, label: 'GPIO 16' },
  { side: 1, index: 5, label: 'GPIO 17' },
  { side: 1, index: 6, label: 'GPIO 5' },
  { side: 1, index: 7, label: 'GPIO 18' },
  { side: 1, index: 8, label: 'GPIO 19' },
  { side: 1, index: 9, label: 'GPIO 21' },
  { side: 1, index: 10, label: 'GPIO 22' },
  { side: 1, index: 11, label: 'GPIO 23' },
  { side: 1, index: 16, label: 'TX' },
  { side: 1, index: 17, label: 'RX' },
  { side: 1, index: 18, label: 'BOOT' },
];

function usePinMatrices(count: number) {
  return useMemo(() => {
    const matrices: Matrix4[] = [];
    const half = (PINS_PER_SIDE - 1) / 2;

    for (let i = 0; i < count; i += 1) {
      const side = i < PINS_PER_SIDE ? -1 : 1;
      const index = i % PINS_PER_SIDE;
      const offset = (index - half) * PIN_PITCH;
      matrices.push(
        new Matrix4().makeTranslation(
          offset,
          TOP + 0.0675,
          side * (BOARD_D / 2 + 0.0525),
        ),
      );
    }

    return matrices;
  }, [count]);
}

export function Esp32Model() {
  const m = useHardwareMaterials();
  const pinRef = useRef<InstancedMesh>(null);
  const pinMatrices = usePinMatrices(PINS_PER_SIDE * 2);

  useLayoutEffect(() => {
    const mesh = pinRef.current;
    if (!mesh) return;
    pinMatrices.forEach((matrix, i) => mesh.setMatrixAt(i, matrix));
    mesh.instanceMatrix.needsUpdate = true;
  }, [pinMatrices]);

  return (
    <group>
      <RoundedBox
        args={[BOARD_W, BOARD_H, BOARD_D]}
        radius={0.033}
        smoothness={3}
        position={[0, TOP / 2, 0]}
        castShadow
        receiveShadow
        material={m.pcbBlack}
      />

      <RoundedBox
        args={[1.08, 0.165, 1.17]}
        radius={0.018}
        smoothness={2}
        position={[0.93, TOP + 0.0825, 0]}
        castShadow
        material={m.silver}
      />

      <Suspense fallback={null}>
        <Text
          font={FONT_MONO_BOLD}
          fontSize={0.093}
          color="#2b2f33"
          anchorX="center"
          anchorY="middle"
          position={[0.93, TOP + 0.168, 0.09]}
          rotation={[-Math.PI / 2, 0, 0]}
          outlineWidth={0}
        >
          ESP32
        </Text>
        <Text
          font={FONT_MONO_BOLD}
          fontSize={0.054}
          color="#43484d"
          anchorX="center"
          anchorY="middle"
          position={[0.93, TOP + 0.168, -0.195]}
          rotation={[-Math.PI / 2, 0, 0]}
          outlineWidth={0}
        >
          WROOM-32D
        </Text>
      </Suspense>

      <mesh position={[1.59, TOP + 0.039, 0]} castShadow material={m.pcbBlack}>
        <boxGeometry args={[0.24, 0.045, 0.9]} />
      </mesh>

      <RoundedBox
        args={[0.21, 0.195, 0.51]}
        radius={0.015}
        smoothness={2}
        position={[-1.86, TOP + 0.0975, 0]}
        castShadow
        material={m.silver}
      />
      <mesh position={[-1.965, TOP + 0.0975, 0]} material={m.cavity}>
        <boxGeometry args={[0.03, 0.1125, 0.345]} />
      </mesh>
      <mesh position={[-1.9725, TOP + 0.045, 0]} material={m.copper}>
        <boxGeometry args={[0.018, 0.03, 0.315]} />
      </mesh>

      <instancedMesh ref={pinRef} args={[undefined, undefined, PINS_PER_SIDE * 2]} castShadow material={m.gold}>
        <boxGeometry args={[0.045, 0.135, 0.045]} />
      </instancedMesh>

      <mesh position={[-1.425, TOP + 0.0675, -0.66]} material={m.powerRed}>
        <boxGeometry args={[0.075, 0.045, 0.0525]} />
      </mesh>
      <mesh position={[-1.2, TOP + 0.0675, -0.66]} material={m.activityGreen}>
        <boxGeometry args={[0.075, 0.045, 0.0525]} />
      </mesh>

      <mesh position={[0, TOP + 0.003, -BOARD_D / 2 + 0.0675]} material={m.silkscreen}>
        <boxGeometry args={[BOARD_W - 0.3, 0.006, 0.03]} />
      </mesh>
      <mesh position={[0, TOP + 0.003, BOARD_D / 2 - 0.0675]} material={m.silkscreen}>
        <boxGeometry args={[BOARD_W - 0.3, 0.006, 0.03]} />
      </mesh>
      <mesh position={[-BOARD_W / 2 + 0.0675, TOP + 0.003, 0]} material={m.silkscreen}>
        <boxGeometry args={[0.03, 0.006, BOARD_D - 0.3]} />
      </mesh>
      <mesh position={[BOARD_W / 2 - 0.0675, TOP + 0.003, 0]} material={m.silkscreen}>
        <boxGeometry args={[0.03, 0.006, BOARD_D - 0.3]} />
      </mesh>

      {TRACES.map((trace, i) => (
        <mesh
          key={`trace${i}`}
          position={[trace.x, TOP + 0.003, trace.z]}
          material={m.silkscreen}
        >
          <boxGeometry args={[trace.w, 0.006, trace.d]} />
        </mesh>
      ))}

      <Suspense fallback={null}>
        <Text
          font={FONT_MONO_BOLD}
          fontSize={0.048}
          color="#d8dcd8"
          anchorX="center"
          anchorY="middle"
          position={[-0.93, TOP + 0.006, -0.66]}
          rotation={[-Math.PI / 2, 0, 0]}
          outlineWidth={0}
        >
          EN
        </Text>
        <Text
          font={FONT_MONO_BOLD}
          fontSize={0.048}
          color="#d8dcd8"
          anchorX="center"
          anchorY="middle"
          position={[-0.63, TOP + 0.006, -0.66]}
          rotation={[-Math.PI / 2, 0, 0]}
          outlineWidth={0}
        >
          BOOT
        </Text>
      </Suspense>

      <RoundedBox
        args={[0.165, 0.075, 0.165]}
        radius={0.018}
        smoothness={2}
        position={[-0.93, TOP + 0.039, -0.66]}
        castShadow
        material={m.knobBlack}
      />
      <RoundedBox
        args={[0.165, 0.075, 0.165]}
        radius={0.018}
        smoothness={2}
        position={[-0.63, TOP + 0.039, -0.66]}
        castShadow
        material={m.knobBlack}
      />

      {/* Label pin di kedua sisi header */}
      <Suspense fallback={null}>
        {PIN_LABELS.map((label) => {
          const half = (PINS_PER_SIDE - 1) / 2;
          const offset = (label.index - half) * PIN_PITCH;
          const z = label.side * (BOARD_D / 2 + 0.12);
          const y = TOP + 0.08;
          return (
            <Text
              key={`${label.side}-${label.index}`}
              font={FONT_MONO_BOLD}
              fontSize={0.038}
              color="#d8dcd8"
              anchorX="center"
              anchorY="middle"
              position={[offset, y, z]}
              rotation={[-Math.PI / 2, 0, label.side === 1 ? Math.PI : 0]}
              outlineWidth={0}
            >
              {label.label}
            </Text>
          );
        })}
      </Suspense>
    </group>
  );
}
