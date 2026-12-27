import { NextResponse } from "next/server";

import { bffPost } from "@/lib/bff";
import { BFF_PATHS, ERROR_CODE, MESSAGES } from "@/lib/constants";
import { httpStatusFor, messageFor } from "@/lib/errors";
import { clientIp } from "@/lib/session";

// The Wealth SMS app suggests a sender name for one of its owner's banks (no sign-in: the phone's own token is in the body). Pending until an admin decides.
export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: messageFor(ERROR_CODE.invalidRequest) }, { status: 400 });
  }
  const result = await bffPost<unknown>(BFF_PATHS.smsSuggest, body, { ip: clientIp(request) });
  if (result.body?.status === 1) {
    return NextResponse.json({ ok: true, bank: result.body.data });
  }
  if (!result.body) {
    return NextResponse.json({ error: MESSAGES.notReachable }, { status: 502 });
  }
  const code = result.body.errorCode;
  return NextResponse.json({ errorCode: code, error: messageFor(code) }, { status: httpStatusFor(code) });
}
