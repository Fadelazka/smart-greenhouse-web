import { RoundedBox } from '@react-three/drei';
import { HARDWARE_PARTS } from './hardwareData';
import { useHardwareMaterials } from './materials';

/**
 * Sensor LDR (Light Dependent Resistor) untuk deteksi cahaya (skala 1.5x).
 *
 * Komponen kecil dengan fotoreceptor transparan di atas, 3 kaki di bawah.
 */

const [W, H, D] = HARDWARE_PARTS.ldr?.size ?? [0.375, 0.225, 0.375];

export function LdrModel() {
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
        material={m.plasticWhite}
      />

      <mesh position={[0, H + 0.002, 0]} castShadow material={m.lcdGlass}>
        <cylinderGeometry args={[0.12, 0.12, 0.03, 16]} />
      </mesh>

      <mesh position={[0, 0.045, 0]} material={m.cavity}>
        <cylinderGeometry args={[0.09, 0.09, 0.012, 12]} />
      </mesh>

      {[W / 3 * -1, 0, W / 3].map((x, i) => (
        <mesh key={`pin${i}`} position={[x, 0.03, 0]} castShadow material={m.gold}>
          <boxGeometry args={[0.045, 0.06, 0.0225]} />
        </mesh>
      ))}

      <mesh position={[0, 0.0225, 0]} material={m.pcbGreen}>
        <boxGeometry args={[W - 0.09, 0.015, D - 0.09]} />
      </mesh>
    </group>
  );
}