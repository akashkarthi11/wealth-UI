"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { apiPost, onApiCacheReset, SAVED_PREFIX, type ApiResult } from "./api";

export interface ApiState<T> {
  data: T | null;
  loading: boolean;
  error: string;
  reload: () => void;
  // True while a refresh runs behind data already on screen.
  refreshing?: boolean;
  // True when the last refresh failed and the data shown is the older copy.
  stale?: boolean;
  // Why the last refresh failed (empty when it did not).
  refreshError?: string;
  // When the data shown was fetched (ms); set once data is on screen.
  savedAt?: number;
}

// Identical reads asked at the same moment (several panels, or a page opened right after another) share one call; a finished answer is reused for 2 seconds only.
const REUSE_MS = 2000;
const READ_TIMEOUT_MS = 10000;
const RETRY_BACKOFF_MS = 600;
const VISIBLE_REFETCH_MS = 30000;
const inflight = new Map<string, Promise<ApiResult<unknown>>>();
const settled = new Map<string, { at: number; result: ApiResult<unknown> }>();
// Last good answer per read, kept in memory for the life of the page.
const lastGood = new Map<string, { at: number; value: unknown }>();
const SAVED_MAX_AGE_MS = 24 * 60 * 60 * 1000;
// Anything that could carry a secret or a credential is never written to storage.
const SENSITIVE = /token|secret|passw|otp|pin|auth|session|key|credential|cvv|card|login|signup|link|consent/i;

// Sign-out, login and 401 clear every in-memory cache here.
onApiCacheReset(() => {
  inflight.clear();
  settled.clear();
  lastGood.clear();
});

const readKey = (endpoint: string, body: unknown) => `${endpoint}|${body === undefined ? "" : JSON.stringify(body)}`;

function readSaved(key: string): { at: number; value: unknown } | undefined {
  let entry = lastGood.get(key);
  if (!entry && typeof window !== "undefined" && !SENSITIVE.test(key)) {
    try {
      const raw = sessionStorage.getItem(SAVED_PREFIX + key);
      const parsed = raw === null ? null : (JSON.parse(raw) as { at?: unknown; value?: unknown } | null);
      if (parsed && typeof parsed.at === "number" && "value" in parsed) entry = { at: parsed.at, value: parsed.value };
    } catch {
      return undefined;
    }
  }
  if (!entry) return undefined;
  if (Date.now() - entry.at > SAVED_MAX_AGE_MS) {
    lastGood.delete(key);
    try {
      sessionStorage.removeItem(SAVED_PREFIX + key);
    } catch {
      // storage unavailable
    }
    return undefined;
  }
  lastGood.set(key, entry);
  return entry;
}

function writeSaved(key: string, value: unknown) {
  const entry = { at: Date.now(), value };
  lastGood.set(key, entry);
  if (typeof window === "undefined" || SENSITIVE.test(key)) return;
  try {
    sessionStorage.setItem(SAVED_PREFIX + key, JSON.stringify(entry));
  } catch {
    // storage full or unavailable: memory copy still holds
  }
}

// A timer callback that does nothing while the tab is hidden, so a backgrounded or locked page stops polling.
export const whenVisible = (fn: () => void) => () => {
  if (typeof document === "undefined" || !document.hidden) fn();
};

const pause = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

function load<T>(endpoint: string, body: unknown, fresh: boolean): Promise<ApiResult<T>> {
  const key = readKey(endpoint, body);
  if (!fresh) {
    const hit = settled.get(key);
    if (hit && Date.now() - hit.at < REUSE_MS) return Promise.resolve(hit.result as ApiResult<T>);
    const running = inflight.get(key);
    if (running) return running as Promise<ApiResult<T>>;
  }
  // A load that stalls is dropped after 10 s and asked once more after a short pause; only then is it treated as unreachable.
  const call = apiPost<T>(endpoint, body, READ_TIMEOUT_MS)
    .then(async (first) => {
      if (first.status !== 0) return first;
      await pause(RETRY_BACKOFF_MS);
      return apiPost<T>(endpoint, body, READ_TIMEOUT_MS);
    })
    .then((result) => {
      if (inflight.get(key) === call) inflight.delete(key);
      if (result.ok) {
        settled.set(key, { at: Date.now(), result });
        writeSaved(key, result.data);
      } else settled.delete(key);
      return result;
    });
  inflight.set(key, call);
  return call;
}

// Starts reads that a part of the screen will ask for only after something else has loaded, so they run together with it. The part later joins the running call or finds the answer.
export function prefetch(reads: ReadonlyArray<readonly [endpoint: string, body?: unknown]>) {
  reads.forEach(([endpoint, body]) => void load(endpoint, body, false));
}

// The one hook a screen uses to load its data: shows the last good copy at once, then refreshes quietly when the screen opens, `body` changes, reload() is called, the network returns or the tab becomes visible.
export function useApi<T>(endpoint: string, body?: unknown): ApiState<T> {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [refreshError, setRefreshError] = useState("");
  const [tick, setTick] = useState(0);
  const [savedAt, setSavedAt] = useState<number | undefined>(undefined);
  const key = JSON.stringify(body ?? null);
  const lastAt = useRef(0);

  useEffect(() => {
    let cancelled = false;
    const parsed = key === "null" ? undefined : JSON.parse(key);
    const entry = readSaved(readKey(endpoint, parsed));
    const saved = entry?.value as T | undefined;
    const hasOld = saved !== undefined;
    if (hasOld) {
      setData(saved);
      setSavedAt(entry?.at);
      setLoading(false);
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    // reload() (tick above 0) always asks again, so a screen that just saved something never shows an older copy.
    load<T>(endpoint, parsed, tick > 0).then((result) => {
      if (cancelled) return;
      lastAt.current = Date.now();
      setRefreshing(false);
      setLoading(false);
      if (result.ok) {
        setData(result.data);
        setSavedAt(Date.now());
        setError("");
        setRefreshError("");
      } else if (hasOld) {
        setRefreshError(result.error);
        setError("");
      } else {
        setData(null);
        setError(result.error);
        setRefreshError(result.error);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [endpoint, key, tick]);

  useEffect(() => {
    const refetch = () => setTick((t) => t + 1);
    const onVisible = () => {
      if (document.visibilityState === "visible" && Date.now() - lastAt.current > VISIBLE_REFETCH_MS) refetch();
    };
    window.addEventListener("online", refetch);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.removeEventListener("online", refetch);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  const reload = useCallback(() => setTick((t) => t + 1), []);
  return { data, loading, error, reload, refreshing, stale: data !== null && refreshError !== "", refreshError, savedAt };
}
