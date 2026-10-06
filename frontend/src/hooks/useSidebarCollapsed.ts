import { useCallback, useEffect, useState } from 'react';

/** Kunci localStorage: dipakai di sidebar desktop dan drawer mobile. */
export const SIDEBAR_COLLAPSED_KEY = 'sidebar-collapsed';

/**
 * Lebar sidebar dalam piksel, dipakai bersama oleh aside dan margin konten.
 *
 * Nilainya bukan gaya, tapi keputusan layout: konten utama mendapat
 * `margin-left` sebesar lebar sidebar supaya tidak ada yang tertutup. Kalau
 * angka ini diubah di satu tempat saja, sidebar dan konten langsung tidak
 * sinkron dan muncul celah atau tumpang tindih.
 */
export const SIDEBAR_WIDTH_EXPANDED = 260;
export const SIDEBAR_WIDTH_COLLAPSED = 76;

/** Batas breakpoint yang dipakai sebagai pemisah desktop dan mobile. */
const DESKTOP_QUERY = '(min-width: 1024px)';

function readStored(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === '1';
  } catch {
    // Safari mode privat bisa melempar error saat localStorage tidak bisa
    // diakses. Menolak menyimpan lebih baik daripada halaman gagal render.
    return false;
  }
}

function isDesktop(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return true;
  return window.matchMedia(DESKTOP_QUERY).matches;
}

/**
 * Sidebar bisa diciutkan jadi strip ikon.
 *
 * Default-nya expand di desktop dan kolom di mobile, jadi pilihan pengguna tidak
 * ikut terbawa ke perangkat lain: tablet yang memakai jaringan yang sama tidak
 * ikut jadi sempit.
 *
 * Di mobile lebar sidebar tidak memakai nilai ini. Mobile memakai drawer
 * overlay penuh (260px) yang muncul lewat tombol menu, sehingga state
 * collapse hanya relevan di desktop dan tidak memaksa label ikut hilang.
 */
export function useSidebarCollapsed(): {
  collapsed: boolean;
  setCollapsed: (next: boolean) => void;
  toggle: () => void;
  width: number;
  desktop: boolean;
} {
  const [collapsed, setCollapsedState] = useState<boolean>(readStored);
  const [desktop, setDesktop] = useState<boolean>(isDesktop);

  useEffect(() => {
    const mq = window.matchMedia(DESKTOP_QUERY);
    const sync = () => setDesktop(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  const setCollapsed = useCallback((next: boolean) => {
    setCollapsedState(next);
    try {
      window.localStorage.setItem(SIDEBAR_COLLAPSED_KEY, next ? '1' : '0');
    } catch {
      // Pilihan tidak bisa disimpan, tapi state di sesi ini tetap berlaku.
    }
  }, []);

  const toggle = useCallback(() => {
    setCollapsedState((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(SIDEBAR_COLLAPSED_KEY, next ? '1' : '0');
      } catch {
        // Diabaikan dengan sengaja, lihat setCollapsed.
      }
      return next;
    });
  }, []);

  return {
    collapsed,
    setCollapsed,
    toggle,
    // Di mobile drawer selalu memakai lebar penuh. `collapsed` tetap ikut
    // dikembalikan supaya tombol lipat dan tooltip desktop tetap punya
    // sumber state yang sama, hanya lebarnya yang diabaikan.
    width: desktop && collapsed ? SIDEBAR_WIDTH_COLLAPSED : SIDEBAR_WIDTH_EXPANDED,
    desktop,
  };
}
