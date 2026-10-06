import { useFrame } from '@react-three/fiber';
import { useRef, Suspense } from 'react';
import { RoundedBox, Text } from '@react-three/drei';
import { Group } from 'three';
import { FONT_MONO_BOLD } from './fonts';
import { useHardwareMaterials } from './materials';

/**
 * Kipas DC 120mm untuk ventilasi greenhouse (skala 1.5x).
 *
 * Frame plastik, blade berputar (animasi), kabel 2 pin.
 */

export function FanModel({ still = false }: { still?: boolean }) {
  const m = useHardwareMaterials();
  const bladeRef = useRef<Group>(null);

  useFrame((state) => {
    if (!bladeRef.current || still) return;
    bladeRef.current.rotation.z += state.clock.getDelta() * 8;
  });

  return (
    <group>
      <RoundedBox
        args={[0.45, 0.45, 0.075]}
        radius={0.03}
        smoothness={2}
        position={[0, 0.0375, 0]}
        castShadow
        material={m.pcbBlack}
      />

      <group ref={bladeRef}>
        {[0, 90, 180, 270].map((angle) => (
          <mesh key={angle} rotation={[0, (angle * Math.PI) / 180, 0]} castShadow material={m.pcbBlack}>
            <boxGeometry args={[0.3, 0.02, 0.075]} />
          </mesh>
        ))}
      </group>

      <RoundedBox
        args={[0.15, 0.15, 0.15]}
        radius={0.02}
        smoothness={2}
        position={[0, 0, 0]}
        material={m.pcbBlack}
      />

      {[0.15, -0.15].map((x) => (
        <mesh key={x} position={[x, -0.1, 0.1]} castShadow material={m.rubber}>
          <cylinderGeometry args={[0.03, 0.03, 0.075, 8]} />
        </mesh>
      ))}

      {[-0.15, 0.15].map((x) => (
        <mesh key={`pin${x}`} position={[x, -0.15, 0]} castShadow material={m.gold}>
          <boxGeometry args={[0.03, 0.045, 0.03]} />
        </mesh>
      ))}

      <Suspense fallback={null}>
        <Text
          font={FONT_MONO_BOLD}
          fontSize={0.04}
          color="#eef1f4"
          anchorX="center"
          anchorY="middle"
          position={[0, 0.25, 0.12]}
          rotation={[-Math.PI / 2, 0, 0]}
          outlineWidth={0}
        >
          FAN 12V
        </Text>
      </Suspense>
    </group>
  );
}