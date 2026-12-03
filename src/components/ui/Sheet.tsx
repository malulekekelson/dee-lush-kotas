"use client";

import { useEffect, useId, useRef } from "react";

/** Bottom sheet on phones, right-hand slide-over on larger screens. */
export function Sheet({
  open,
  onClose,
  title,
  children,
  footer,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    panelRef.current?.focus();
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end md:items-stretch md:justify-end" role="dialog" aria-modal="true" aria-labelledby={titleId}>
      <button aria-label="Close" className="animate-fade absolute inset-0 bg-black/70" onClick={onClose} tabIndex={-1} />
      <div
        ref={panelRef}
        tabIndex={-1}
        className="animate-sheet relative flex max-h-[92dvh] w-full flex-col rounded-t-3xl border-t border-coal-3 bg-coal outline-none md:max-h-none md:w-[440px] md:rounded-none md:border-l md:border-t-0"
      >
        <div className="flex items-center justify-between gap-4 border-b border-coal-3 px-5 py-4">
          <h2 id={titleId} className="heading text-xl text-gold">
            {title}
          </h2>
          <button onClick={onClose} className="rounded-full p-2 text-muted hover:bg-coal-2 hover:text-cream" aria-label="Close">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>
        <div className="flex-1 overflow-y-auto overscroll-contain px-5 py-4">{children}</div>
        {footer && <div className="border-t border-coal-3 px-5 py-4 pb-[max(1rem,env(safe-area-inset-bottom))]">{footer}</div>}
      </div>
    </div>
  );
}
