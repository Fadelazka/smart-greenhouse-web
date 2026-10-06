import { Suspense } from 'react';
import { RoundedBox, Text } from '@react-three/drei';
import { HARDWARE_PARTS } from './hardwareData';
import { FONT_MONO_BOLD } from './fonts';
import { useHardwareMaterials } from './materials';

/**
 * OLED Display kecil SSD1306 128x64 I2C (skala 1.5x).
 *
 * Digunakan untuk status sistem tambahan. Layar hitam dengan teks putih.
 */

const [W, H, D] = HARDWARE_PARTS.oled?.size ?? [0.525, 0.375, 0.15];

export function OledModel() {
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

      <mesh position={[0, H / 2 + 0.002, D / 2 + 0.001]} material={m.lcdGlass}>
        <boxGeometry args={[W - 0.09, H - 0.075, 0.003]} />
      </mesh>

      <mesh position={[0, H / 2 + 0.002, D / 2 + 0.003]}>
        <planeGeometry args={[W - 0.15, H - 0.1]} />
        <meshStandardMaterial
          color="#000000"
          emissive="#ffffff"
          emissiveIntensity={0.8}
          roughness={0.1}
          metalness={0}
        />
      </mesh>

      <mesh position={[0, 0.03, -0.12]} castShadow material={m.pcbGreen}>
        <boxGeometry args={[0.45, 0.06, 0.09]} />
      </mesh>

      {[-0.12, -0.04, 0.04, 0.12].map((x, i) => (
        <mesh key={`pin${i}`} position={[x, 0.03, -0.15]} castShadow material={m.gold}>
          <boxGeometry args={[0.03, 0.056, 0.03]} />
        </mesh>
      ))}

      <Suspense fallback={null}>
        <Text
          font={FONT_MONO_BOLD}
          fontSize={0.04}
          color="#2b2f33"
          anchorX="center"
          anchorY="middle"
          position={[0, H / 2, 0.12]}
          rotation={[-Math.PI / 2, 0, 0]}
          outlineWidth={0}
        >
          SSD1306
        </Text>
      </Suspense>
    </group>
  );
}