import { useLayoutEffect, useMemo, useRef, Suspense } from 'react';
import { RoundedBox, Text } from '@react-three/drei';
import { Matrix4 } from 'three';
import { HARDWARE_PARTS } from './hardwareData';
import { FONT_MONO_BOLD } from './fonts';
import { useHardwareMaterials } from './materials';

/**
 * Sensor suhu dan kelembapan DHT22 (skala 1.5x).
 *
 * Detail tambahan (Area 4):
 * - Grid lubang ventilasi 4x6 (InstancedMesh) di bagian atas
 * - Pin emas (gold material) - 3 kaki
 * - Tulisan "DHT22" di sisi housing
 * - LED indikator di dalam housing
 * - PCB dasar
 */

const [W, H, D] = HARDWARE_PARTS.dht22.size;

const SLOT_COUNT = 5;
const SLOT_PITCH = 0.123;
const SLOT_W = 0.057;

const GRID_ROWS = 4;
const GRID_COLS = 6;
const GRID_PITCH_X = (W - 0.3) / (GRID_COLS - 1);
const GRID_PITCH_Z = (D - 0.3) / (GRID_ROWS - 1);

const PIN_X = [-W / 3, 0, W / 3] as const;

function useGridMatrices(count: number) {
  return useMemo(() => {
    const matrices: Matrix4[] = [];
    for (let i = 0; i < count; i++) {
      const row = Math.floor(i / GRID_COLS);
      const col = i % GRID_COLS;
      const x = - (W - 0.3) / 2 + col * GRID_PITCH_X;
      const z = - (D - 0.3) / 2 + row * GRID_PITCH_Z;
      matrices.push(
        new Matrix4().makeTranslation(x, H - 0.012, z)
      );
    }
    return matrices;
  }, [count]);
}

export function Dht22Model() {
  const m = useHardwareMaterials();
  const gridRef = useRef<any>(null);
  const gridMatrices = useGridMatrices(GRID_ROWS * GRID_COLS);

  useLayoutEffect(() => {
    const mesh = gridRef.current;
    if (!mesh) return;
    gridMatrices.forEach((matrix, i) => mesh.setMatrixAt(i, matrix));
    mesh.instanceMatrix.needsUpdate = true;
  }, [gridMatrices]);

  const slots = useMemo(
    () =>
      Array.from({ length: SLOT_COUNT }, (_, i) => ({
        key: `slot${i}`,
        z: (i - (SLOT_COUNT - 1) / 2) * SLOT_PITCH,
      })),
    [],
  );

  return (
    <group>
      <RoundedBox
        args={[W, H, D]}
        radius={0.027}
        smoothness={2}
        position={[0, H / 2, 0]}
        castShadow
        receiveShadow
        material={m.plasticWhite}
      />

      <instancedMesh ref={gridRef} args={[undefined, undefined, GRID_ROWS * GRID_COLS]} material={m.cavity}>
        <boxGeometry args={[0.045, 0.03, 0.045]} />
      </instancedMesh>

      {slots.map((slot) => (
        <mesh key={slot.key} position={[0, H - 0.012, slot.z]} material={m.cavity}>
          <boxGeometry args={[W - 0.24, 0.03, SLOT_W]} />
        </mesh>
      ))}

      <mesh position={[0, H + 0.009, 0]} castShadow material={m.plasticWhite}>
        <boxGeometry args={[W - 0.09, 0.018, D - 0.09]} />
      </mesh>

      <mesh position={[0, H * 0.42, D / 2 + 0.009]} material={m.ledSoftRed}>
        <boxGeometry args={[0.075, 0.042, 0.018]} />
      </mesh>

      {PIN_X.map((x, i) => (
        <mesh key={`pin${i}`} position={[x, 0.0675, 0]} castShadow material={m.gold}>
          <boxGeometry args={[0.0825, 0.135, 0.039]} />
        </mesh>
      ))}

      <mesh position={[0, 0.144, 0]} material={m.pcbGreen}>
        <boxGeometry args={[W - 0.18, 0.021, D - 0.15]} />
      </mesh>

      <Suspense fallback={null}>
        <Text
          font={FONT_MONO_BOLD}
          fontSize={0.06}
          color="#2b2f33"
          anchorX="center"
          anchorY="middle"
          position={[0, H * 0.45, D / 2 + 0.015]}
          rotation={[-Math.PI / 2, 0, 0]}
          outlineWidth={0}
        >
          DHT22
        </Text>
      </Suspense>
    </group>
  );
}