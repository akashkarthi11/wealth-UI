import { NextResponse } from "next/server";

import { bffPost } from "@/lib/bff";
import { BFF_PATHS, ERROR_CODE, MESSAGES } from "@/lib/constants";
import { httpStatusFor, messageFor } from "@/lib/errors";
import { clientIp } from "@/lib/session";

// A batch of 50 SMS can take the BFF well over the usual limit, so this route waits longer than the others.
export const maxDuration = 60;
const PUSH_TIMEOUT_MS = 55000;

// The Wealth SMS app on a linked phone sends bank SMS here (no sign-in: the phone's own token is in the body). It goes on to the BFF with the caller's address for its limits.
export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: messageFor(ERROR_CODE.invalidRequest) }, { status: 400 });
  }
  const result = await bffPost<unknown>(BFF_PATHS.smsPush, body, { ip: clientIp(request), timeoutMs: PUSH_TIMEOUT_MS });
  if (result.body?.status === 1) {
    return NextResponse.json({ ok: true, result: result.body.data });
  }
  if (!result.body) {
    return NextResponse.json({ error: MESSAGES.notReachable }, { status: 502 });
  }
  const code = result.body.errorCode;
  return NextResponse.json({ errorCode: code, error: messageFor(code) }, { status: httpStatusFor(code) });
}
