"use client";

import { createContext, Fragment, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useState, type ReactNode } from "react";

import { setMoneyMasked } from "@/lib/format";

const STORAGE_KEY = "wealth.hideBalances";

type Privacy = { masked: boolean; toggle: () => void };

const PrivacyContext = createContext<Privacy>({ masked: false, toggle: () => undefined });

// Reading storage can throw (private mode); treat that as off.
const stored = (): boolean => {
  try {
    return window.localStorage.getItem(STORAGE_KEY) === "1";
  } catch {
    return false;
  }
};

export const usePrivacy = (): Privacy => useContext(PrivacyContext);

// Hide-balances mode: default off, remembered in localStorage, re-applied when the tab goes to the background.
export default function PrivacyProvider({ children }: { children: ReactNode }) {
  const [masked, setMasked] = useState(false);

  const apply = useCallback((next: boolean) => {
    setMoneyMasked(next);
    setMasked(next);
  }, []);

  useLayoutEffect(() => {
    if (stored()) apply(true);
  }, [apply]);

  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === "hidden" && stored()) apply(true);
    };
    document.addEventListener("visibilitychange", onHide);
    return () => document.removeEventListener("visibilitychange", onHide);
  }, [apply]);

  const toggle = useCallback(() => {
    const next = !masked;
    try {
      window.localStorage.setItem(STORAGE_KEY, next ? "1" : "0");
    } catch {
      // The choice then lasts only for this page.
    }
    apply(next);
  }, [masked, apply]);

  const value = useMemo(() => ({ masked, toggle }), [masked, toggle]);

  // The key remounts the screens so every money string is formatted again.
  return (
    <PrivacyContext.Provider value={value}>
      <Fragment key={masked ? "masked" : "shown"}>{children}</Fragment>
    </PrivacyContext.Provider>
  );
}
