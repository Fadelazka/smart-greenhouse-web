import { createContext, useContext, useState, useCallback, useEffect, type ReactNode } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { CheckCircle, AlertTriangle, AlertCircle, Info, X } from 'lucide-react';

/**
 * Toast system untuk notifikasi non-intrusif.
 *
 * Berbeda dengan AlertBanner yang khusus untuk alert sensor, toast ini
 * untuk feedback umum: sukses, warning, error, info.
 *
 * Menggunakan Radix-style portal + framer-motion animasi.
 */

export type ToastType = 'success' | 'warning' | 'error' | 'info';

export type Toast = {
  id: string;
  type: ToastType;
  title: string;
  description?: string;
  action?: { label: string; onClick: () => void };
  duration?: number;
};

type ToastContextValue = {
  toasts: Toast[];
  addToast: (toast: Omit<Toast, 'id'>) => string;
  removeToast: (id: string) => void;
};

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);

  const addToast = useCallback((toast: Omit<Toast, 'id'>) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
    const newToast = { ...toast, id };
    setToasts((prev) => [...prev, newToast]);
    return id;
  }, []);

  const removeToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  return (
    <ToastContext.Provider value={{ toasts, addToast, removeToast }}>
      {children}
      <ToastContainer toasts={toasts} onRemove={removeToast} />
    </ToastContext.Provider>
  );
}

function ToastContainer({ toasts, onRemove }: { toasts: Toast[]; onRemove: (id: string) => void }) {
  if (toasts.length === 0) return null;

  return (
    // Fixed + pointer-events-none di wadahnya, lalu pointer-events-auto pada
    // tiap toast. Tanpa ini, container-nya ikut capturing klik dan memblokir
    // tombol di baliknya selama toast terlihat.
    //
    // AnimatePresence tetap jadi parent langsung dari tiap ToastItem: kalau
    // dibungkus div lain, exit animation-nya tidak jalan karena item yang
    // dilacak AnimatePresence bukan elemen yang dianimasikan.
    <div className="pointer-events-none fixed right-4 bottom-4 z-50 flex flex-col items-end gap-2">
      <AnimatePresence initial={false}>
        {toasts.map((toast) => (
          <ToastItem key={toast.id} toast={toast} onRemove={onRemove} />
        ))}
      </AnimatePresence>
    </div>
  );
}

function ToastItem({ toast, onRemove }: { toast: Toast; onRemove: (id: string) => void }) {
  const [show, setShow] = useState(true);

  useEffect(() => {
    const timer = setTimeout(() => {
      setShow(false);
      setTimeout(() => onRemove(toast.id), 200);
    }, toast.duration ?? 4000);
    return () => clearTimeout(timer);
  }, [toast, onRemove]);

  if (!show) return null;

  const config: Record<ToastType, { icon: typeof CheckCircle; color: string; bg: string; border: string }> = {
    success: { icon: CheckCircle, color: 'text-[color:var(--color-canopy)]', bg: 'bg-[color:color-mix(in_oklab,var(--color-canopy)_12%,transparent)]', border: 'border-[color:color-mix(in_oklab,var(--color-canopy)_45%,transparent)]' },
    warning: { icon: AlertTriangle, color: 'text-[color:var(--color-warmth)]', bg: 'bg-[color:color-mix(in_oklab,var(--color-warmth)_12%,transparent)]', border: 'border-[color:color-mix(in_oklab,var(--color-warmth)_45%,transparent)]' },
    error: { icon: AlertCircle, color: 'text-[color:var(--color-destructive)]', bg: 'bg-[color:color-mix(in_oklab,var(--color-destructive)_12%,transparent)]', border: 'border-[color:color-mix(in_oklab,var(--color-destructive)_45%,transparent)]' },
    info: { icon: Info, color: 'text-[color:var(--color-water)]', bg: 'bg-[color:color-mix(in_oklab,var(--color-water)_12%,transparent)]', border: 'border-[color:color-mix(in_oklab,var(--color-water)_45%,transparent)]' },
  };

  const cfg = config[toast.type];
  const Icon = cfg.icon;

  return (
    <motion.div
      role="status"
      aria-live="polite"
      initial={{ opacity: 0, x: 20 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: 20 }}
      transition={{ duration: 0.25 }}
      className={`pointer-events-auto flex w-[min(380px,calc(100vw-2.5rem))] items-start gap-3 rounded-xl border p-4 ${cfg.bg} ${cfg.border} shadow-xl`}
    >
      <motion.span
        aria-hidden="true"
        initial={{ scale: 0 }}
        animate={{ scale: 1 }}
        transition={{ delay: 0.1, type: 'spring', stiffness: 260, damping: 15 }}
        className={`mt-0.5 shrink-0 ${cfg.color}`}
      >
        <Icon className="size-5" />
      </motion.span>

      <div className="min-w-0 flex-1">
        <p className="font-medium text-[color:var(--color-fg)]">{toast.title}</p>
        {toast.description && (
          <p className="mt-1 text-[13px] text-[color:var(--color-fg-muted)]">{toast.description}</p>
        )}
        {toast.action && (
          <button
            onClick={() => {
              toast.action!.onClick();
              setShow(false);
              setTimeout(() => onRemove(toast.id), 200);
            }}
            className="mt-3 rounded-[8px] border border-[color:var(--color-border-strong)] bg-[color:var(--color-surface)] px-3 py-1.5 text-[13px] font-medium text-[color:var(--color-fg)] transition-colors hover:bg-[color:var(--color-surface-raised)]"
          >
            {toast.action.label}
          </button>
        )}
      </div>

      <button
          onClick={() => {
            setShow(false);
            setTimeout(() => onRemove(toast.id), 200);
          }}
          className="flex-shrink-0 rounded-md p-1 text-[color:var(--color-fg-subtle)] hover:text-[color:var(--color-fg)] transition-colors"
          aria-label="Tutup notifikasi"
          title="Tutup notifikasi"
        >
          <X className="size-4" aria-hidden="true" />
        </button>
    </motion.div>
  );
}

export function useToast() {
  const context = useContext(ToastContext);
  if (!context) throw new Error('useToast harus dipakai dalam ToastProvider');
  return context;
}