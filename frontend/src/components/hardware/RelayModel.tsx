import { Suspense } from 'react';
import { RoundedBox, Text } from '@react-three/drei';
import { HARDWARE_PARTS } from './hardwareData';
import { FONT_MONO_BOLD } from './fonts';
import { useHardwareMaterials } from './materials';

/**
 * Modul relay 2-channel untuk pompa air (skala 1.5x).
 *
 * Detail tambahan (Area 4):
 * - 2 relay kubit biru dengan silkscreen putih
 * - Terminal sekrup hijau (6 lubang) + kepala sekrup silver
 * - LED per channel (amber)
 * - Kapasitor kecil + resistor di PCB
 * - Label K1/K2
 */

const [W, , D] = HARDWARE_PARTS.relay.size;
const RELAY_X = [-0.39, 0.39] as const;
const PCB_T = 0.036;

export function RelayModel() {
  const m = useHardwareMaterials();

  return (
    <group>
      <mesh position={[0, PCB_T / 2, 0]} castShadow receiveShadow material={m.pcbRed}>
        <boxGeometry args={[W, PCB_T, D]} />
      </mesh>

      {RELAY_X.map((x) => (
        <group key={`relay${x}`}>
          <RoundedBox
            args={[0.57, 0.45, 0.45]}
            radius={0.018}
            smoothness={2}
            position={[x, PCB_T + 0.225, -0.18]}
            castShadow
            material={m.relayBlue}
          />

          <Suspense fallback={null}>
            <Text
              font={FONT_MONO_BOLD}
              fontSize={0.05}
              color="#f2ecea"
              anchorX="center"
              anchorY="middle"
              position={[x, PCB_T + 0.46, -0.18]}
              rotation={[-Math.PI / 2, 0, 0]}
              outlineWidth={0}
            >
              RELAY
            </Text>
          </Suspense>

          {Array.from({ length: 5 }, (_, i) => {
            const z = -0.18 + (i - 2) * 0.075;
            return (
              <mesh
                key={`relayPin${i}`}
                position={[x + (i % 2 === 0 ? -0.165 : 0.165), PCB_T + 0.018, z]}
                material={m.silver}
              >
                <boxGeometry args={[0.039, 0.036, 0.03]} />
              </mesh>
            );
          })}
        </group>
      ))}

      {/* Terminal sekrup 6 lubang (3 per relay) - hijau */}
      {RELAY_X.map((x, relayIdx) => (
        [
          { offset: -0.25, material: m.terminalGreen },
          { offset: -0.08, material: m.terminalGreen },
          { offset: 0.09, material: m.terminalGreen },
        ].map((term, i) => (
          <group key={`terminal${relayIdx}-${i}`}>
            <RoundedBox
              args={[0.36, 0.24, 0.45]}
              radius={0.015}
              smoothness={2}
              position={[x + term.offset, PCB_T + 0.12, 0.3]}
              castShadow
              material={term.material}
            />
            <mesh position={[x + term.offset, PCB_T + 0.2625, 0.3]} castShadow material={m.silver}>
              <cylinderGeometry args={[0.0675, 0.0675, 0.045, 12]} />
            </mesh>
            <mesh position={[x + term.offset, PCB_T + 0.2865, 0.3]} material={m.cavity}>
              <boxGeometry args={[0.075, 0.009, 0.021]} />
            </mesh>
          </group>
        ))
      ))}

      {[
        { x: -0.48, material: m.terminalGreen },
        { x: 0.48, material: m.terminalBlue },
      ].map((terminal) => (
        <group key={`terminal${terminal.x}`}>
          <RoundedBox
            args={[0.36, 0.24, 0.45]}
            radius={0.015}
            smoothness={2}
            position={[terminal.x, PCB_T + 0.12, 0.3]}
            castShadow
            material={terminal.material}
          />
          <mesh position={[terminal.x, PCB_T + 0.2625, 0.3]} castShadow material={m.silver}>
            <cylinderGeometry args={[0.0675, 0.0675, 0.045, 12]} />
          </mesh>
          <mesh position={[terminal.x, PCB_T + 0.2865, 0.3]} material={m.cavity}>
            <boxGeometry args={[0.075, 0.009, 0.021]} />
          </mesh>
        </group>
      ))}

      {/* Soket header 4 pin di sisi -Z */}
      {[-0.225, -0.075, 0.075, 0.225].map((x, i) => (
        <mesh key={`pin${i}`} position={[x, PCB_T + 0.075, -D / 2 + 0.09]} castShadow material={m.gold}>
          <boxGeometry args={[0.042, 0.114, 0.042]} />
        </mesh>
      ))}

      <mesh position={[0, PCB_T + 0.033, -D / 2 + 0.09]} material={m.knobBlack}>
        <boxGeometry args={[0.63, 0.0675, 0.15]} />
      </mesh>

      {RELAY_X.map((x) => (
        <mesh key={`led${x}`} position={[x, PCB_T + 0.03, -D / 2 + 0.09]} material={m.warnAmber}>
          <boxGeometry args={[0.06, 0.036, 0.045]} />
        </mesh>
      ))}

      <mesh position={[0, PCB_T + 0.003, 0.09]} material={m.silkscreen}>
        <boxGeometry args={[W - 0.24, 0.006, 0.03]} />
      </mesh>

      {/* Kapasitor kecil (silinder biru) */}
      <mesh position={[-0.6, PCB_T + 0.018, -0.2]} castShadow material={m.terminalBlue}>
        <cylinderGeometry args={[0.045, 0.045, 0.12, 12]} />
      </mesh>
      <mesh position={[-0.6, PCB_T + 0.078, -0.2]} material={m.silkscreen}>
        <boxGeometry args={[0.03, 0.006, 0.02]} />
      </mesh>

      {/* Resistor kecil (kotak biru dengan color bands) */}
      <mesh position={[-0.45, PCB_T + 0.018, -0.05]} castShadow material={m.terminalBlue}>
        <boxGeometry args={[0.09, 0.036, 0.036]} />
      </mesh>
      <mesh position={[-0.45, PCB_T + 0.036, -0.05]} material={m.silkscreen}>
        <boxGeometry args={[0.015, 0.024, 0.04]} />
      </mesh>

      <Suspense fallback={null}>
        {RELAY_X.map((x) => (
          <Text
            key={`label${x}`}
            font={FONT_MONO_BOLD}
            fontSize={0.063}
            color="#f2ecea"
            anchorX="center"
            anchorY="middle"
            position={[x, PCB_T + 0.0075, 0.09]}
            rotation={[-Math.PI / 2, 0, 0]}
            outlineWidth={0}
          >
            {x < 0 ? 'K1' : 'K2'}
          </Text>
        ))}
      </Suspense>
    </group>
  );
}