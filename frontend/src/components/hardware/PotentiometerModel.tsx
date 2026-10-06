import { Suspense, useMemo } from 'react';
import { RoundedBox, Text } from '@react-three/drei';
import { HARDWARE_PARTS } from './hardwareData';
import { FONT_MONO_BOLD } from './fonts';
import { useHardwareMaterials } from './materials';

/**
 * Potensiometer putar untuk simulasi sensor kelembapan tanah (skala 1.5x).
 *
 * Detail tambahan (Area 4):
 * - Knob dengan alur (knurling 20x) + penanda putih
 * - Scale marks (garis-garis di sekitar knob)
 * - 3 pin emas (gold material)
 * - Label "POT 10K" di sisi bodi
 */

const KNURL_COUNT = 20;

const KNOB_R = 0.225;

const [W, H, D] = HARDWARE_PARTS.potentiometer.size;

const PIN_X = [-W / 3, 0, W / 3] as const;

const SCALE_MARKS = 12;
const MARK_LENGTH = 0.025;

export function PotentiometerModel() {
  const m = useHardwareMaterials();

  const knurls = useMemo(
    () =>
      Array.from({ length: KNURL_COUNT }, (_, i) => {
        const angle = (i / KNURL_COUNT) * Math.PI * 2;
        return {
          key: `knurl${i}`,
          angle,
          x: Math.cos(angle) * KNOB_R,
          z: Math.sin(angle) * KNOB_R,
        };
      }),
    [],
  );

  const scaleMarks = useMemo(
    () =>
      Array.from({ length: SCALE_MARKS }, (_, i) => {
        const angle = (i / (SCALE_MARKS - 1)) * Math.PI * 1.5 - Math.PI * 0.75;
        return {
          key: `mark${i}`,
          angle,
          x: Math.cos(angle) * (KNOB_R + 0.015),
          z: Math.sin(angle) * (KNOB_R + 0.015),
          rot: angle + Math.PI / 2,
        };
      }),
    [],
  );

  return (
    <group>
      <RoundedBox
        args={[W, H, D]}
        radius={0.03}
        smoothness={2}
        position={[0, H / 2, 0]}
        castShadow
        receiveShadow
        material={m.plasticBlue}
      />

      <mesh position={[0, H - 0.0225, 0]} castShadow material={m.silver}>
        <cylinderGeometry args={[0.0825, 0.0825, 0.075, 16]} />
      </mesh>

      <mesh position={[0, H + 0.0825, 0]} castShadow material={m.knobBlack}>
        <cylinderGeometry args={[KNOB_R, KNOB_R * 0.94, 0.165, 32]} />
      </mesh>

      {knurls.map((k) => (
        <mesh
          key={k.key}
          position={[k.x, H + 0.0825, k.z]}
          rotation={[0, -k.angle, 0]}
          material={m.knobBlack}
        >
          <boxGeometry args={[0.024, 0.15, 0.045]} />
        </mesh>
      ))}

      <mesh position={[KNOB_R * 0.55, H + 0.0825, 0]} rotation={[0, 0, Math.PI / 2]} material={m.silkscreen}>
        <boxGeometry args={[KNOB_R * 0.8, 0.156, 0.024]} />
      </mesh>

      <mesh position={[0, H + 0.168, 0]} material={m.knobBlack}>
        <cylinderGeometry args={[KNOB_R * 0.9, KNOB_R * 0.9, 0.018, 32]} />
      </mesh>

      {scaleMarks.map((mark) => (
        <mesh
          key={mark.key}
          position={[mark.x, H + 0.0825, mark.z]}
          rotation={[0, mark.rot, 0]}
          material={m.silkscreen}
        >
          <boxGeometry args={[MARK_LENGTH, 0.156, 0.012]} />
        </mesh>
      ))}

      <mesh position={[0, H + 0.183, 0]} material={m.knobBlack}>
        <cylinderGeometry args={[KNOB_R * 0.9, KNOB_R * 0.9, 0.018, 32]} />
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
          fontSize={0.072}
          color="#eef1f4"
          anchorX="center"
          anchorY="middle"
          position={[0, H * 0.32, D / 2 + 0.006]}
          outlineWidth={0}
        >
          POT 10K
        </Text>
      </Suspense>
    </group>
  );
}