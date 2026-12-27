import { cookies } from "next/headers";

// The JWT lives only in this httpOnly cookie; no script in the browser can read it.
export const TOKEN_COOKIE = "wealth_token";

export async function getToken(): Promise<string | undefined> {
  return (await cookies()).get(TOKEN_COOKIE)?.value;
}

// True when the browser reached us over HTTPS (Vercel says so in x-forwarded-proto). Over plain HTTP, for example a phone on the PC's address in local use, a Secure cookie is refused
// by the browser and login would never stick, so the cookie is Secure only when the request was HTTPS.
export function isHttps(request: Request): boolean {
  return request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim() === "https" || new URL(request.url).protocol === "https:";
}

export async function setToken(token: string, maxAgeSeconds: number, secure: boolean): Promise<void> {
  (await cookies()).set(TOKEN_COOKIE, token, {
    httpOnly: true,
    secure,
    sameSite: "lax",
    path: "/",
    maxAge: maxAgeSeconds,
  });
}

export async function clearToken(): Promise<void> {
  (await cookies()).delete(TOKEN_COOKIE);
}

// The first address of x-forwarded-for is the caller; the BFF and BSS use it for the login limits.
export function clientIp(request: Request): string | undefined {
  const forwarded = request.headers.get("x-forwarded-for");
  const first = forwarded?.split(",")[0]?.trim();
  return first || request.headers.get("x-real-ip") || undefined;
}
