import { Suspense } from 'react';
import { Billboard, Text } from '@react-three/drei';
import { STATUS_COLOR } from './hardwareData';
import { FONT_MONO, LABEL_CHARACTERS } from './fonts';
import type { HardwareComponentId, HardwareStatus } from '@/types';

/**
 * Label nama komponen di dalam scene 3D.
 *
 * Menggunakan Billboard + Text, bukan Html.
 *
 * Kenapa bukan Html
 * ----------------
 * Html membuat elemen DOM yang posisinya diperbarui setiap frame mengikuti
 * koordinat 3D. Itu mahal di scene yang merender tiap frame, dan ukurannya
 * mengikuti aturan CSS, sehingga label bisa ikut membesar saat kamera mendekat.
 * Di scene ini, `distanceFactor` yang sama untuk semua komponen membuat LDR
 * (0.375 unit) dan ESP32 (3.6 unit) mendapat ukuran huruf yang sama, sehingga
 * yang kecil ikut tenggelam di belakang yang besar.
 *
 * Text di dalam Billboard selalu menghadap kamera, tetapi ukuran hurufnya
 * mengikuti skala dunia. Karena semua label memakai satu LABEL_FONT_SIZE yang
 * sama, proporsi label terhadap komponennya konsisten dan tidak perlu
 * distanceFactor per komponen.
 *
 * Warna teks mengikuti warna status yang sama dengan denyut PCB di PartFrame,
 * jadi tanda peringatan di label dan di board selalu warna yang sama. Glyph
 * tanda peringatan sengaja tidak dipakai: setiap glyph di luar ASCII akan
 * membuat troika menarik font pengganti dari CDN (lihat fonts.ts).
 */

/**
 * Ukuran huruf label dalam unit scene.
 *
 * Dipilih supaya shortName terpanjang di data (Pot 0-100%, 10 karakter) lebar
 * sekitar 1.1 unit. Komponen terkecil di scene adalah LDR selebar 0.375, jadi
 * labelnya memang lebih lebar dari komponennya. Itu konsekuensi dari memakai
 * satu ukuran untuk semua, dan keterbacaan label lebih penting daripada
 * menyamakan ukurannya dengan komponen.
 */
const LABEL_FONT_SIZE = 0.12;

/** Batas lebar satu baris label sebelum dipotong, dalam unit scene. */
const LABEL_MAX_WIDTH = 1.6;

export type PartLabelProps = {
  id: HardwareComponentId;
  shortName: string;
  status: HardwareStatus;
  /** Tinggi label di atas komponen, dalam unit scene. */
  labelHeight: number;
};

export function PartLabel({ id, shortName, status, labelHeight }: PartLabelProps) {
  const abnormal = status !== 'normal';

  return (
    <Billboard position={[0, labelHeight, 0]}>
      <Suspense fallback={null}>
        <Text
          font={FONT_MONO}
          // Penting: dibatasi ke ASCII. Tanpa ini troika diam-diam menarik font
          // pengganti dari CDN begitu ada karakter di luar subset latin, dan
          // scene ikut tertahan menunggumu. Lihat catatan di fonts.ts.
          characters={LABEL_CHARACTERS}
          fontSize={LABEL_FONT_SIZE}
          lineHeight={1.1}
          maxWidth={LABEL_MAX_WIDTH}
          anchorX="center"
          anchorY="bottom"
          color={abnormal ? STATUS_COLOR[status] : '#e8f0ea'}
          fillOpacity={0.92}
          outlineWidth={0.012}
          outlineColor="#050d09"
          outlineOpacity={0.85}
          // Label harus selalu terbaca, termasuk ketika komponennya berada di
          // belakang komponen lain. Tanpa ini label hilang tepat di saat
          // pengguna sedang membandingkan dua pin.
          //
          // `depthOffset` adalah cara resmi troika untuk hal ini. Mematikan `depthTest`
          // akan membuat label juga tampak di depan panel detail dan tooltip
          // DOM, dan prop itu tidak ada di tipe `TextProps` drei. `depthOffset`
          // menggeser nilai kedalaman di shader, jadi label tetap mengikuti
          // kedalaman scene tapi selalu menang dari komponen lain.
          depthOffset={1}
          renderOrder={2}
          raycast={() => null}
          userData={{ partLabelId: id }}
        >
          {shortName}
        </Text>
      </Suspense>
    </Billboard>
  );
}