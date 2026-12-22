import { useEffect, useRef, type ReactNode } from 'react';

/** A page of parchment over the game. Closes with the button, Escape or a tap beside it. */
export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const close = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const was = document.activeElement as HTMLElement | null, key = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    close.current?.focus({ preventScroll: true });
    window.addEventListener('keydown', key);
    return () => { window.removeEventListener('keydown', key); was?.focus?.({ preventScroll: true }); };
  }, [onClose]);
  return (
    <div className="results-backdrop sheet-backdrop" onPointerDown={(e) => { e.stopPropagation(); if (e.target === e.currentTarget) onClose(); }}>
      <div className="scroll sheet" role="dialog" aria-modal="true" aria-label={title}>
        <button ref={close} className="sheet-close" onClick={onClose} aria-label="Close">✕</button>
        <div className="scroll-title">{title}</div>
        {children}
      </div>
    </div>
  );
}
