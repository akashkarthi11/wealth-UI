"use client";

import { ReactNode, useEffect, useRef } from "react";

import { useBackClose } from "@/lib/useBackClose";

import css from "./Sheet.module.css";

interface SheetProps {
  // The id of the heading inside the sheet.
  labelledBy: string;
  onClose: () => void;
  children: ReactNode;
}

// A sheet over the screen: from the bottom on a phone, a panel on the right when there is room beside it.
// Mount it only while it is open. Escape, the backdrop and the phone's back button close it; focus goes back to what opened it.
export default function Sheet({ labelledBy, onClose, children }: SheetProps) {
  const box = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  useBackClose(true, onClose);

  useEffect(() => {
    close.current = onClose;
  });

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    const scrollLock = document.body.style.overflow;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") close.current();
    };
    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", onKey);
    box.current?.querySelector<HTMLElement>("button:not([disabled])")?.focus();
    return () => {
      document.body.style.overflow = scrollLock;
      document.removeEventListener("keydown", onKey);
      if (opener && document.contains(opener)) opener.focus();
    };
  }, []);

  return (
    <div className={css.shade} onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <div ref={box} className={css.sheet} role="dialog" aria-modal="true" aria-labelledby={labelledBy}>
        {children}
      </div>
    </div>
  );
}
