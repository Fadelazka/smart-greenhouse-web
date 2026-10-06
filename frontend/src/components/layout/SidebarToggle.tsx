import { motion } from 'framer-motion';
import { PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import { useReducedMotion } from '@/hooks/useReducedMotion';

/**
 * Tombol lipat sidebar.
 *
 * Ikon `PanelLeftClose`/`PanelLeftOpen` dipakai, bukan chevron, karena bentuk
 * ikon itu meniru panelnya sendiri: menutup berarti panel menghilang ke kiri,
 * membuka berarti panel kembali ke tempatnya. Chevron hanya menunjukkan arah
 * dan tidak menjelaskan apa yang terjadi pada sidebar.
 *
 * Ukurannya dua: 32px saat sidebar expand, 28px saat kolaps. Di rail 76px
 * tombol 32px memakan 42% lebar, dan bersama logo 40px di baris yang sama
 * membuat keduanya saling dorong sampai terlihat nempel jadi satu elemen.
 * Karena itu saat kolaps pemanggil menaruh tombol ini di baris sendiri di bawah
 * logo, dan ukurannya ikut dikecilkan supaya tidak mendominasi rail.
 */
export function SidebarToggle({
  collapsed,
  onToggle,
}: {
  collapsed: boolean;
  onToggle: () => void;
}) {
  const reducedMotion = useReducedMotion();
  const Icon = collapsed ? PanelLeftOpen : PanelLeftClose;

  return (
    <motion.button
      type="button"
      onClick={onToggle}
      aria-label={collapsed ? 'Perlebar sidebar' : 'Ciutkan sidebar'}
      aria-expanded={!collapsed}
      className={`
        mx-auto grid shrink-0 place-items-center rounded-md text-white
        transition-all duration-300 ease-out
        hover:bg-white/15 focus-visible:ring-2 focus-visible:ring-white/70 focus-visible:outline-none
        ${collapsed ? 'size-7' : 'size-8'}
      `}
      whileHover={reducedMotion ? undefined : { scale: 1.06 }}
      whileTap={reducedMotion ? undefined : { scale: 0.94 }}
      transition={{ duration: 0.15, ease: 'easeOut' }}
    >
      <Icon className={collapsed ? 'size-[14px]' : 'size-[18px]'} strokeWidth={2} aria-hidden="true" />
    </motion.button>
  );
}
