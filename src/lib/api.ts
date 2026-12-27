import { API_BASE, MESSAGES } from "./constants";
import { messageFor } from "./errors";

export interface ApiResult<T> {
  ok: boolean;
  status: number;
  // The payload: for a BFF answer, the envelope's data.
  data: T | null;
  // Ready to show: the message from our route or the BFF error code, or a generic one.
  error: string;
  // The BFF error code of a refusal, for the few screens that act on which one it was.
  code?: string | null;
}

interface Envelope {
  status: number;
  errorCode: string | null;
  data: unknown;
}

// A BFF answer is { data, status (1 ok, 0 refused), errorCode }; our own routes answer a plain object.
// A read that has not answered by now is treated as unreachable instead of leaving the screen waiting.
const GET_TIMEOUT_MS = 10000;

const isEnvelope = (body: unknown): body is Envelope =>
  typeof body === "object" && body !== null && typeof (body as Envelope).status === "number" && "errorCode" in body;

// A 401 from our own API means the session ended: back to the login page, once, never from a public page.
const PUBLIC_PATHS = ["/login", "/signup", "/l/", "/pay", "/privacy", "/sms-link", "/delete-account", "/account-deleted"];
// Saved reads (see useApi) are dropped when the session ends.
export const SAVED_PREFIX = "wx:swr:";
export function clearSavedReads() {
  try {
    Object.keys(sessionStorage).filter((k) => k.startsWith(SAVED_PREFIX)).forEach((k) => sessionStorage.removeItem(k));
  } catch {
    // storage unavailable
  }
}

// In-memory caches register a clearer here (useApi cannot be imported without a cycle).
const memoryClearers = new Set<() => void>();
export const onApiCacheReset = (fn: () => void) => void memoryClearers.add(fn);

// Clears every saved read: sessionStorage entries and all in-memory maps.
export function resetApiCache() {
  clearSavedReads();
  memoryClearers.forEach((fn) => fn());
}

function endSession() {
  if (typeof window === "undefined") return;
  resetApiCache();
  const path = window.location.pathname;
  if (PUBLIC_PATHS.some((p) => path === p || path.startsWith(p.endsWith("/") ? p : `${p}/`))) return;
  window.location.assign("/login?expired=1");
}

async function request<T>(method: "GET" | "POST", endpoint: string, body?: unknown, timeoutMs?: number): Promise<ApiResult<T>> {
  try {
    const response = await fetch(`${API_BASE}${endpoint}`, {
      method,
      cache: "no-store",
      signal: timeoutMs ? AbortSignal.timeout(timeoutMs) : undefined,
      headers: body === undefined ? undefined : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const parsed = (await response.json().catch(() => null)) as unknown;
    if (response.status === 401) endSession();
    if (isEnvelope(parsed)) {
      const accepted = response.ok && parsed.status === 1;
      return {
        ok: accepted,
        status: response.status,
        data: accepted ? (parsed.data as T | null) : null,
        error: accepted ? "" : messageFor(parsed.errorCode),
        code: accepted ? null : parsed.errorCode,
      };
    }
    const plain = parsed as (T & { error?: string }) | null;
    return {
      ok: response.ok,
      status: response.status,
      data: plain,
      error: response.ok ? "" : (plain?.error ?? MESSAGES.somethingWrong),
    };
  } catch {
    return { ok: false, status: 0, data: null, error: MESSAGES.notReachable };
  }
}

// The one way a screen calls the backend: our own /api routes, which forward to the BFF.
export const apiGet = <T>(endpoint: string) => request<T>("GET", endpoint, undefined, GET_TIMEOUT_MS);
export const apiPost = <T>(endpoint: string, body?: unknown, timeoutMs?: number) => request<T>("POST", endpoint, body, timeoutMs);

// True when a file on this website is really served (a missing file answers the HTML page, which does not count).
export async function fileExists(path: string): Promise<boolean> {
  try {
    const response = await fetch(path, { method: "HEAD", cache: "no-store" });
    return response.ok && !(response.headers.get("content-type") ?? "").includes("text/html");
  } catch {
    return false;
  }
}

// The public page's calls (no sign-in): our own route answers { ok: true } or { error }. The secret travels in the body only.
export async function apiPublicPost(url: string, body: unknown): Promise<{ ok: boolean; error: string }> {
  try {
    const response = await fetch(url, { method: "POST", cache: "no-store", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const parsed = (await response.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
    if (response.ok && parsed?.ok) return { ok: true, error: "" };
    return { ok: false, error: parsed?.error ?? MESSAGES.somethingWrong };
  } catch {
    return { ok: false, error: MESSAGES.notReachable };
  }
}
