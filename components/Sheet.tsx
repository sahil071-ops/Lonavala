"use client";
import { useEffect, useRef } from "react";

/** A panel that rises from the bottom. Escape or tapping outside closes it. */
export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", key);
    ref.current?.focus();
    return () => window.removeEventListener("keydown", key);
  }, [onClose]);
  return (
    <div className="sheet-backdrop" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label={title} ref={ref} tabIndex={-1}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
          <h2 className="cond" style={{ fontSize: 32, lineHeight: 1 }}>{title}</h2>
          <button className="btn btn-outline" onClick={onClose} style={{ flex: "none" }}>Close</button>
        </div>
        {children}
      </div>
    </div>
  );
}
