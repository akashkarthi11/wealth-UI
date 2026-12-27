"use client";

import { useSyncExternalStore } from "react";

// True while the browser matches the media query, and it follows a turn or a resize. False on the server.
export function useMedia(query: string): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const list = window.matchMedia(query);
      list.addEventListener("change", onChange);
      return () => list.removeEventListener("change", onChange);
    },
    () => window.matchMedia(query).matches,
    () => false,
  );
}
