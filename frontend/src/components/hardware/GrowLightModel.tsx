import { Suspense } from 'react';
import { RoundedBox, Text } from '@react-three/drei';
import { HARDWARE_PARTS } from './hardwareData';
import { FONT_MONO_BOLD } from './fonts';
import { useHardwareMaterials } from './materials';

/**
 * Lampu LED Grow Light full spectrum (skala 1.5x).
 *
 * Panel LED dengan emissive kuning/ungu, heatsink aluminium, driver di belakang.
 */

const [W, H, D] = HARDWARE_PARTS.growLight?.size ?? [1.125, 0.15, 0.6];

export function GrowLightModel() {
  const m = useHardwareMaterials();

  return (
    <group>
      <RoundedBox
        args={[W, H, D]}
        radius={0.015}
        smoothness={2}
        position={[0, H / 2, 0]}
        castShadow
        receiveShadow
        material={m.pcbBlack}
      />

      <mesh position={[0, H, 0]} castShadow material={m.growLight}>
        <boxGeometry args={[W - 0.09, 0.03, D - 0.09]} />
      </mesh>

      <RoundedBox
        args={[W - 0.09, 0.045, D - 0.09]}
        radius={0.01}
        smoothness={2}
        position={[0, -0.06, 0]}
        material={m.silver}
      />

      {[-0.4, 0, 0.4].map((x) => (
        <mesh key={x} position={[x, -0.12, 0]} castShadow material={m.rubber}>
          <cylinderGeometry args={[0.03, 0.03, 0.06, 8]} />
        </mesh>
      ))}

      {[-0.4, 0, 0.4].map((x) => (
        <mesh key={x} position={[x, -0.18, 0]} castShadow material={m.gold}>
          <boxGeometry args={[0.03, 0.045, 0.03]} />
        </mesh>
      ))}

      <Suspense fallback={null}>
        <Text
          font={FONT_MONO_BOLD}
          fontSize={0.045}
          color="#eef1f4"
          anchorX="center"
          anchorY="middle"
          position={[0, H / 2, D / 2 + 0.012]}
          rotation={[-Math.PI / 2, 0, 0]}
          outlineWidth={0}
        >
          GROW LIGHT
        </Text>
      </Suspense>
    </group>
  );
}