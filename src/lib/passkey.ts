import { apiPost } from "./api";
import { ENDPOINTS } from "./constants";
import type { PasskeyList, PasskeyStart } from "./types";

// Browser side of passkeys: asks the server for options, lets the device answer, sends the answer back.
const NOT_SUPPORTED = "This browser cannot use passkeys. Sign in with your password.";
const CANCELLED = "The passkey was cancelled. Try again, or sign in with your password.";

interface Json {
  toJSON(): unknown;
}
interface PasskeyBrowser {
  parseRequestOptionsFromJSON(options: unknown): PublicKeyCredentialRequestOptions;
  parseCreationOptionsFromJSON(options: unknown): PublicKeyCredentialCreationOptions;
}

export const passkeysSupported = () => typeof window !== "undefined" && "PublicKeyCredential" in window && typeof (PublicKeyCredential as unknown as Partial<PasskeyBrowser>).parseRequestOptionsFromJSON === "function";

// Yubico answers { publicKey: {...} }; the browser parser takes the inner object.
function optionsOf(start: PasskeyStart): unknown {
  return (JSON.parse(start.options) as { publicKey: unknown }).publicKey;
}

async function ceremony(start: PasskeyStart, create: boolean): Promise<string | null> {
  try {
    const parser = PublicKeyCredential as unknown as PasskeyBrowser;
    const credential = create
      ? await navigator.credentials.create({ publicKey: parser.parseCreationOptionsFromJSON(optionsOf(start)) })
      : await navigator.credentials.get({ publicKey: parser.parseRequestOptionsFromJSON(optionsOf(start)) });
    return credential ? JSON.stringify((credential as unknown as Json).toJSON()) : null;
  } catch {
    return null;
  }
}

export interface PasskeyOutcome {
  ok: boolean;
  error: string;
}

// Sign in with no email typed: the browser offers the passkeys it holds for this site.
export async function signInWithPasskey(): Promise<PasskeyOutcome> {
  if (!passkeysSupported()) return { ok: false, error: NOT_SUPPORTED };
  const origin = window.location.origin;
  const started = await apiPost<PasskeyStart>(ENDPOINTS.auth.passkeyStart, { origin });
  if (!started.ok || !started.data) return { ok: false, error: started.error };
  const credential = await ceremony(started.data, false);
  if (!credential) return { ok: false, error: CANCELLED };
  const finished = await apiPost(ENDPOINTS.auth.passkeyFinish, { origin, challengeId: started.data.challengeId, credential });
  return { ok: finished.ok, error: finished.error };
}

// Signed in: adds a passkey for this device to the caller's own account.
export async function addPasskey(label: string): Promise<PasskeyOutcome & { items?: PasskeyList["items"] }> {
  if (!passkeysSupported()) return { ok: false, error: NOT_SUPPORTED };
  const origin = window.location.origin;
  const started = await apiPost<PasskeyStart>(ENDPOINTS.passkeys.registerStart, { origin });
  if (!started.ok || !started.data) return { ok: false, error: started.error };
  const credential = await ceremony(started.data, true);
  if (!credential) return { ok: false, error: CANCELLED };
  const finished = await apiPost<PasskeyList>(ENDPOINTS.passkeys.registerFinish, { origin, challengeId: started.data.challengeId, credential, label });
  return { ok: finished.ok, error: finished.error, items: finished.data?.items };
}
