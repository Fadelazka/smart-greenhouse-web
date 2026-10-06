import { cn } from '@/lib/utils';

/**
 * Ilustrasi daun kecil untuk sudut card / elemen dekoratif.
 * Bisa dipakai sebagai accent visual di header card, footer, atau background.
 */
export function LeafAccent({
  className,
  variant = 'default',
  size = 24,
  ...props
}: {
  className?: string;
  variant?: 'default' | 'sun' | 'water' | 'warmth';
  size?: number;
  [key: string]: any;
}) {
  const colors = {
    default: '#22c55e',    // hijau daun
    sun: '#facc15',        // kuning matahari
    water: '#0ea5e9',      // biru air
    warmth: '#fb923c',     // oranye hangat
  };

  const color = colors[variant];

  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={cn('shrink-0', className)}
      width={size}
      height={size}
      aria-hidden="true"
      {...props}
    >
      <path d="M12 2 C8 6, 4 12, 6 18 C8 22, 12 22, 12 22 C12 22, 16 22, 18 18 C20 12, 16 6, 12 2 Z" />
      <path d="M12 2 L12 22" strokeWidth="1" opacity="0.4" />
      <path d="M6 18 L18 18" strokeWidth="1" opacity="0.3" />
    </svg>
  );
}

/**
 * Ilustrasi matahari kecil untuk accent cerah.
 */
export function SunAccent({
  className,
  size = 24,
  ...props
}: {
  className?: string;
  size?: number;
  [key: string]: any;
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="#facc15"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={cn('shrink-0', className)}
      width={size}
      height={size}
      aria-hidden="true"
      {...props}
    >
      <circle cx="12" cy="12" r="5" />
      {Array.from({ length: 8 }, (_, i) => (
        <line
          key={i}
          x1={12}
          y1={12}
          x2={12 + Math.cos(i * Math.PI / 4) * 14}
          y2={12 + Math.sin(i * Math.PI / 4) * 14}
          strokeWidth={1.5}
          opacity={0.7}
        />
      ))}
    </svg>
  );
}

/**
 * Ilustrasi tetes air untuk kelembaban.
 */
export function DropletAccent({
  className,
  size = 24,
  ...props
}: {
  className?: string;
  size?: number;
  [key: string]: any;
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="#0ea5e9"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={cn('shrink-0', className)}
      width={size}
      height={size}
      aria-hidden="true"
      {...props}
    >
      <path d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z" />
    </svg>
  );
}

/**
 * Ilustrasi tanaman kecil untuk dekorasi.
 */
export function PlantAccent({
  className,
  size = 24,
  ...props
}: {
  className?: string;
  size?: number;
  [key: string]: any;
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="#22c55e"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={cn('shrink-0', className)}
      width={size}
      height={size}
      aria-hidden="true"
      {...props}
    >
      <path d="M12 22v-5" />
      <path d="M9 17l3-3 3 3" />
      <path d="M12 17v-9" />
      <path d="M7 22l5-10 5 10" />
    </svg>
  );
}

/**
 * Bundel semua accent untuk kemudahan import.
 */
export const Accents = {
  Leaf: LeafAccent,
  Sun: SunAccent,
  Droplet: DropletAccent,
  Plant: PlantAccent,
};