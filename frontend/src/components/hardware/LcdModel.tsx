import { useEffect, useMemo, Suspense } from 'react';
import { RoundedBox, Text } from '@react-three/drei';
import { CanvasTexture, LinearFilter, SRGBColorSpace } from 'three';
import { HARDWARE_PARTS } from './hardwareData';
import { FONT_MONO_BOLD } from './fonts';
import { useHardwareMaterials } from './materials';

/**
 * LCD 1602 I2C 16x2 (skala 1.5x), alamat I2C 0x27, 16 karakter per baris, 2 baris.
 *
 * Detail tambahan (Area 4):
 * - Backlight emissive hijau-kuning
 * - Modul I2C di belakang dengan label "PCF8574"
 * - Layar live text (M:xx% T:xx.xC / PUMP: ACTIVE|IDLE)
 * - Potensiometer kontras + slot
 * - 4 pin header emas (VCC GND SDA SCL)
 */

const TEX_W = 256;
const TEX_H = 64;
const FONT_PX = 13;

const SCREEN_COLOR = '#173d22';
const PIXEL_COLOR = '#a6f0bb';

const [W, H, D] = HARDWARE_PARTS.lcd.size;
const BACKPACK_T = 0.09;

export type LcdModelProps = {
  moisture: number | null;
  temperature: number | null;
  pumpActive: boolean;
};

export function LcdModel({ moisture, temperature, pumpActive }: LcdModelProps) {
  const m = useHardwareMaterials();

  const screenMaterial = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = TEX_W;
    canvas.height = TEX_H;

    const tex = new CanvasTexture(canvas);
    tex.colorSpace = SRGBColorSpace;
    tex.minFilter = LinearFilter;
    tex.magFilter = LinearFilter;

    return { tex, ctx: canvas.getContext('2d') };
  }, []);

  useEffect(() => {
    const { ctx, tex } = screenMaterial;
    if (!ctx) return;

    ctx.fillStyle = SCREEN_COLOR;
    ctx.fillRect(0, 0, TEX_W, TEX_H);

    ctx.fillStyle = PIXEL_COLOR;
    ctx.font = `bold ${FONT_PX}px "JetBrains Mono", ui-monospace, monospace`;
    ctx.textBaseline = 'top';

    const line1 =
      moisture === null || temperature === null
        ? 'M:--% T:---.-C'
        : `M:${moisture.toFixed(0)}% T:${temperature.toFixed(1)}C`;

    const line2 = `PUMP: ${pumpActive ? 'ACTIVE' : 'IDLE'}`;

    ctx.fillText(line1, 8, 10);
    ctx.fillText(line2, 8, 36);

    tex.needsUpdate = true;
  }, [screenMaterial, moisture, temperature, pumpActive]);

  useEffect(
    () => () => {
      screenMaterial.tex.dispose();
    },
    [screenMaterial],
  );

  return (
    <group>
      <mesh position={[0, H / 2, -D / 2 - BACKPACK_T / 2]} castShadow material={m.pcbGreen}>
        <boxGeometry args={[W - 0.21, H - 0.15, BACKPACK_T]} />
      </mesh>

      <Suspense fallback={null}>
        <Text
          font={FONT_MONO_BOLD}
          fontSize={0.06}
          color="#2b2f33"
          anchorX="center"
          anchorY="middle"
          position={[-0.63, H / 2, -D / 2 - BACKPACK_T - 0.012]}
          rotation={[-Math.PI / 2, 0, 0]}
          outlineWidth={0}
        >
          PCF8574
        </Text>
      </Suspense>

      <mesh position={[0, H / 2, -D / 2 - BACKPACK_T - 0.012]} material={m.cavity}>
        <boxGeometry args={[0.15, 0.105, 0.024]} />
      </mesh>

      <RoundedBox
        args={[W, H, D]}
        radius={0.018}
        smoothness={2}
        position={[0, H / 2, 0]}
        castShadow
        receiveShadow
        material={m.pcbGreen}
      />

      <mesh position={[0, H / 2, D / 2 + 0.0015]} material={m.cavity}>
        <boxGeometry args={[W - 0.09, H - 0.075, 0.003]} />
      </mesh>

      <mesh position={[0, H / 2 + 0.018, D / 2 + 0.0045]} material={m.lcdGlass}>
        <boxGeometry args={[W - 0.15, H - 0.135, 0.006]} />
      </mesh>

      <mesh position={[0, H / 2 + 0.018, D / 2 + 0.009]}>
        <planeGeometry args={[W - 0.24, H - 0.21]} />
        <meshStandardMaterial
          map={screenMaterial.tex}
          emissiveMap={screenMaterial.tex}
          emissive="#ffffff"
          emissiveIntensity={1.2}
          roughness={0.3}
          metalness={0}
        />
      </mesh>

      <mesh position={[W / 2 - 0.135, H / 2 - 0.09, D / 2 + 0.018]} castShadow material={m.knobBlack}>
        <cylinderGeometry args={[0.048, 0.048, 0.045, 12]} />
      </mesh>
      <mesh position={[W / 2 - 0.135, H / 2 - 0.09, D / 2 + 0.042]} material={m.silkscreen}>
        <boxGeometry args={[0.063, 0.009, 0.012]} />
      </mesh>

      {[
        [-W / 2 + 0.075, H - 0.075],
        [-W / 2 + 0.075, 0.075],
      ].map(([x, y], i) => (
        <mesh key={`hole${i}`} position={[x, y, D / 2 + 0.003]} material={m.cavity}>
          <cylinderGeometry args={[0.027, 0.027, 0.009, 12]} />
        </mesh>
      ))}

      {[-0.18, -0.06, 0.06, 0.18].map((x, i) => (
        <mesh
          key={`pin${i}`}
          position={[x, 0.042, -D / 2 - BACKPACK_T / 2]}
          castShadow
          material={m.gold}
        >
          <boxGeometry args={[0.045, 0.084, 0.045]} />
        </mesh>
      ))}

      <Suspense fallback={null}>
        <Text
          font={FONT_MONO_BOLD}
          fontSize={0.054}
          color="#2b2f33"
          anchorX="center"
          anchorY="middle"
          position={[0, H / 2, -D / 2 - BACKPACK_T - 0.012]}
          rotation={[-Math.PI / 2, 0, 0]}
          outlineWidth={0}
        >
          PCF8574
        </Text>
      </Suspense>
    </group>
  );
}