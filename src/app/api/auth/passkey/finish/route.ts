import { NextResponse } from "next/server";

import { bffPost } from "@/lib/bff";
import { BFF_PATHS, ERROR_CODE, MESSAGES } from "@/lib/constants";
import { httpStatusFor, messageFor } from "@/lib/errors";
import { clientIp, isHttps, setToken } from "@/lib/session";
import type { LoginResponse } from "@/lib/types";

// Public: checks the browser's passkey answer and signs in exactly like the password route does.
export async function POST(request: Request) {
  let input: { origin?: unknown; challengeId?: unknown; credential?: unknown };
  try {
    input = await request.json();
  } catch {
    return NextResponse.json({ error: messageFor(ERROR_CODE.invalidRequest) }, { status: 400 });
  }
  const body = {
    origin: typeof input.origin === "string" ? input.origin : "",
    challengeId: typeof input.challengeId === "string" ? input.challengeId : "",
    credential: typeof input.credential === "string" ? input.credential : "",
  };
  const result = await bffPost<LoginResponse>(BFF_PATHS.passkeyLoginFinish, body, { ip: clientIp(request) });
  const data = result.body?.data;
  if (result.body?.status === 1 && data?.token) {
    await setToken(data.token, data.expiresIn, isHttps(request));
    // The token itself is never sent to the browser.
    return NextResponse.json({ user: data.user });
  }
  if (!result.body) {
    return NextResponse.json({ error: MESSAGES.notReachable }, { status: 502 });
  }
  const code = result.body.errorCode;
  return NextResponse.json({ errorCode: code, error: messageFor(code) }, { status: httpStatusFor(code) });
}
