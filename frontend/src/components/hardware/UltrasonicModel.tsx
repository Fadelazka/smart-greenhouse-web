import { Suspense } from 'react';
import { Text } from '@react-three/drei';
import { FONT_MONO_BOLD } from './fonts';
import { useHardwareMaterials } from './materials';

/**
 * Sensor Ultrasonic HC-SR04 (skala 1.5x).
 *
 * Dua transducer (speaker + mic) berbentuk silinder, PCB hijau, 4 pin VCC GND Trig Echo.
 */

export function UltrasonicModel() {
  const m = useHardwareMaterials();

  return (
    <group>
      <mesh position={[0, 0.03, 0]} castShadow material={m.pcbGreen}>
        <boxGeometry args={[0.6, 0.06, 0.3]} />
      </mesh>

      {[-0.18, 0.18].map((x) => (
        <group key={x}>
          <mesh position={[x, 0.06, 0]} castShadow material={m.silver}>
            <cylinderGeometry args={[0.12, 0.12, 0.225, 16]} />
          </mesh>
          <mesh position={[x, 0.18, 0]} material={m.cavity}>
            <cylinderGeometry args={[0.06, 0.06, 0.015, 16]} />
          </mesh>
        </group>
      ))}

      <mesh position={[0, 0.03, 0]} castShadow material={m.pcbGreen}>
        <boxGeometry args={[0.6, 0.06, 0.3]} />
      </mesh>

      {[ -0.225, -0.075, 0.075, 0.225 ].map((x, i) => (
        <mesh key={`pin${i}`} position={[x, 0.0225, -0.15]} castShadow material={m.gold}>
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
          position={[0, 0.015, 0.12]}
          rotation={[-Math.PI / 2, 0, 0]}
          outlineWidth={0}
        >
          HC-SR04
        </Text>
      </Suspense>
    </group>
  );
}