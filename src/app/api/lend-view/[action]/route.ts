import { NextResponse } from "next/server";

import { bffPost } from "@/lib/bff";
import { BFF_PATHS, ERROR_CODE, MESSAGES } from "@/lib/constants";
import { httpStatusFor, messageFor } from "@/lib/errors";
import { clientIp } from "@/lib/session";

// The person's own page sends "I've paid" and remarks here (no sign-in). Only these two actions go on to the BFF, with the caller's address for its limits.
const ACTIONS: Record<string, string> = { paid: BFF_PATHS.lendPaid, remark: BFF_PATHS.lendRemark };

export async function POST(request: Request, { params }: { params: Promise<{ action: string }> }) {
  const { action } = await params;
  const path = ACTIONS[action];
  if (!path) {
    return NextResponse.json({ error: MESSAGES.somethingWrong }, { status: 404 });
  }
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: messageFor(ERROR_CODE.invalidRequest) }, { status: 400 });
  }
  const result = await bffPost<unknown>(path, body, { ip: clientIp(request) });
  if (result.body?.status === 1) {
    return NextResponse.json({ ok: true });
  }
  if (!result.body) {
    return NextResponse.json({ error: MESSAGES.notReachable }, { status: 502 });
  }
  const code = result.body.errorCode;
  return NextResponse.json({ errorCode: code, error: messageFor(code) }, { status: httpStatusFor(code) });
}
