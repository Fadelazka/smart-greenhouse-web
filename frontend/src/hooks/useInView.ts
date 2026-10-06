import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Laporkan apakah sebuah elemen sedang terlihat di area yang bisa digulir.
 *
 * Kenapa ini penting untuk scene 3D: R3F tidak pernah berhenti menggambar
 * sendiri. `frameloop="always"` merender terus sampai komponen di-unmount.
 *
 * Di halaman Visualisasi ada tiga canvas sekaligus: greenhouse di atas,
 * perangkat keras di tengah, dan mini preview di panel bawah. Ketiganya
 * memakai `frameloop="always"`, padahal pengguna hanya melihat satu per satu.
 * Canvas yang sedang di luar layar tetap membebani GPU dan membuat rAF loop
 * lain ikut lambat, sehingga hasil ukur FPS jadi bohong.
 *
 * `rootMargin` sengaja bernilai positif. Tanpa itu canvas baru merender setelah
 * benar-benar terlihat, dan pengguna sempat melihat kotak kosong beberapa frame.
 *
 * Browser tanpa IntersectionObserver dianggap selalu terlihat: lebih boros,
 * tapi tidak pernah mematikan scene yang seharusnya tampil.
 */
export function useInView<T extends Element>(
  rootMargin = '150px',
): [React.RefObject<T | null>, boolean] {
  const ref = useRef<T>(null);
  const [inView, setInView] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    if (typeof IntersectionObserver === 'undefined') {
      setInView(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) setInView(entry.isIntersecting);
      },
      { rootMargin, threshold: 0 },
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [rootMargin]);

  return [ref, inView];
}

/**
 * Varian dengan callback ref, untuk elemen yang `ref`-nya sudah dipakai hal lain
 * sehingga tidak bisa memakai `useRef` di sini.
 */
export function useInViewCallback<T extends Element>(
  rootMargin = '150px',
): [(node: T | null) => void, boolean] {
  const [inView, setInView] = useState(false);
  const observerRef = useRef<IntersectionObserver | null>(null);

  const ref = useCallback(
    (node: T | null) => {
      observerRef.current?.disconnect();
      observerRef.current = null;
      if (!node) return;

      if (typeof IntersectionObserver === 'undefined') {
        setInView(true);
        return;
      }

      const observer = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) setInView(entry.isIntersecting);
        },
        { rootMargin, threshold: 0 },
      );
      observer.observe(node);
      observerRef.current = observer;
    },
    [rootMargin],
  );

  useEffect(() => () => observerRef.current?.disconnect(), []);

  return [ref, inView];
}