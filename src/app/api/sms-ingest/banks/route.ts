import { NextResponse } from "next/server";

import { bffPost } from "@/lib/bff";
import { BFF_PATHS, ERROR_CODE, MESSAGES } from "@/lib/constants";
import { httpStatusFor, messageFor } from "@/lib/errors";
import { clientIp } from "@/lib/session";

// The Wealth SMS app asks which banks its owner has in Wealth and the shared sender names to read for each (no sign-in: the phone's own token is in the body).
export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: messageFor(ERROR_CODE.invalidRequest) }, { status: 400 });
  }
  const result = await bffPost<{ bank: string; senders: string[]; pending: string[] }[]>(BFF_PATHS.smsBanks, body, { ip: clientIp(request) });
  if (result.body?.status === 1) {
    return NextResponse.json({ ok: true, banks: result.body.data ?? [] });
  }
  if (!result.body) {
    return NextResponse.json({ error: MESSAGES.notReachable }, { status: 502 });
  }
  const code = result.body.errorCode;
  return NextResponse.json({ errorCode: code, error: messageFor(code) }, { status: httpStatusFor(code) });
}
