import { NextResponse } from "next/server";

import { bffPost } from "@/lib/bff";
import { BFF_PATHS, ERROR_CODE, MESSAGES } from "@/lib/constants";
import { httpStatusFor, messageFor } from "@/lib/errors";
import { clientIp } from "@/lib/session";
import type { PasskeyStart } from "@/lib/types";

// Public: the options for signing in with a passkey. Nothing is signed in yet.
export async function POST(request: Request) {
  let input: { origin?: unknown };
  try {
    input = await request.json();
  } catch {
    return NextResponse.json({ error: messageFor(ERROR_CODE.invalidRequest) }, { status: 400 });
  }
  const origin = typeof input.origin === "string" ? input.origin : "";
  const result = await bffPost<PasskeyStart>(BFF_PATHS.passkeyLoginStart, { origin }, { ip: clientIp(request) });
  if (result.body?.status === 1 && result.body.data) {
    return NextResponse.json(result.body.data);
  }
  if (!result.body) {
    return NextResponse.json({ error: MESSAGES.notReachable }, { status: 502 });
  }
  const code = result.body.errorCode;
  return NextResponse.json({ errorCode: code, error: messageFor(code) }, { status: httpStatusFor(code) });
}
