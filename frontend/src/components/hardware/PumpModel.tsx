import { Suspense } from 'react';
import { Text } from '@react-three/drei';
import { FONT_MONO_BOLD } from './fonts';
import { useHardwareMaterials } from './materials';

export function PumpModel() {
  const m = useHardwareMaterials();

  return (
    <group>
      <mesh position={[0, 0.2, 0]} castShadow material={m.plasticBlue}>
        <cylinderGeometry args={[0.135, 0.135, 0.45, 16]} />
      </mesh>

      <mesh position={[0, 0.44, 0]} castShadow material={m.silver}>
        <cylinderGeometry args={[0.09, 0.09, 0.03, 12]} />
      </mesh>

      <mesh position={[0.12, 0.3, 0]} castShadow material={m.rubber}>
        <cylinderGeometry args={[0.03, 0.03, 0.225, 8]} />
      </mesh>

      <mesh position={[0, -0.03, 0]} castShadow material={m.plasticBlue}>
        <cylinderGeometry args={[0.18, 0.18, 0.06, 16]} />
      </mesh>

      {[-0.12, 0.12].map((x) => (
        <mesh key={x} position={[x, -0.06, 0]} castShadow material={m.gold}>
          <boxGeometry args={[0.03, 0.045, 0.03]} />
        </mesh>
      ))}

      <Suspense fallback={null}>
        <Text
          font={FONT_MONO_BOLD}
          fontSize={0.036}
          color="#eef1f4"
          anchorX="center"
          anchorY="middle"
          position={[0, 0.05, 0.12]}
          rotation={[-Math.PI / 2, 0, 0]}
          outlineWidth={0}
        >
          PUMP 12V
        </Text>
      </Suspense>
    </group>
  );
}