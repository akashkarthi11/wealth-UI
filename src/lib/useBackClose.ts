"use client";

import { useEffect, useRef } from "react";

// A history entry given up by a closing overlay, kept for a moment so one that opens right after (or React's dev double mount) reuses it.
let spare: { mark: string; href: string; timer: ReturnType<typeof setTimeout> } | null = null;

// While a sheet, dialog or detail view is open, the phone's back button or swipe closes it instead of leaving the page.
// Opening adds one history entry; closing any other way takes that entry off again (unless the page already moved on).
export function useBackClose(active: boolean, onClose: () => void) {
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });
  useEffect(() => {
    if (!active) return;
    const href = window.location.href;
    let mark: string;
    if (spare && spare.href === href) {
      clearTimeout(spare.timer);
      mark = spare.mark;
      spare = null;
    } else {
      mark = `back-${Date.now()}-${Math.random()}`;
      window.history.pushState({ wealthBack: mark }, "", href);
    }
    let popped = false;
    const onPop = () => {
      // Still on this overlay's own entry: one that was open over it has closed, not this one.
      if ((window.history.state as { wealthBack?: string } | null)?.wealthBack === mark) return;
      popped = true;
      close.current();
    };
    window.addEventListener("popstate", onPop);
    return () => {
      window.removeEventListener("popstate", onPop);
      if (popped) return;
      const timer = setTimeout(() => {
        spare = null;
        const ours = (window.history.state as { wealthBack?: string } | null)?.wealthBack === mark;
        if (ours && window.location.href === href) window.history.back();
      }, 0);
      spare = { mark, href, timer };
    };
  }, [active]);
}
