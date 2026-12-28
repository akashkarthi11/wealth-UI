import { NextResponse } from "next/server";

import { AI_BODY_MAX_BYTES, AI_CALL, aiBodyFits, aiKeyOf, aiRefusal, askAi, type AiAnswer } from "@/lib/aiDoor";
import { clientIp } from "@/lib/session";

// An upload call asks Google before it answers, so this route waits longer than the others.
export const maxDuration = 60;
const START = "start";
const HEADERS = { "Cache-Control": "no-store" } as const;

const reply = (made: { status: number; answer: AiAnswer }, headers: Record<string, string> = HEADERS) => NextResponse.json(made.answer, { status: made.status, headers });

const answer = (status: number, call: string, code: string, note: string) => reply(aiRefusal(status, call, code, note));

// The door an AI uses with its key (no sign-in: the key in the Authorization header is the proof). The key and the call's name go on to the BFF in the body,
// with the caller's address for its limits. Only the video part is behind it. The key is never logged.
async function handle(request: Request, call: string, sent: Record<string, unknown>) {
  const key = aiKeyOf(request);
  if (!key) {
    return answer(401, call, "key_invalid", "Send the key in the header: Authorization: Bearer wk_…");
  }
  if (!AI_CALL.test(call)) {
    return answer(404, call, "unknown_call", `There is no such call. Ask "${START}" for the list.`);
  }
  return reply(await askAi(key, call, sent, clientIp(request)));
}

export async function POST(request: Request, context: { params: Promise<{ call: string }> }) {
  const { call } = await context.params;
  if (Number(request.headers.get("content-length") ?? 0) > AI_BODY_MAX_BYTES) {
    return answer(413, call, "refused", "The body is too large: 100 KB at most.");
  }
  const raw = await request.text();
  if (!aiBodyFits(request, raw)) {
    return answer(413, call, "refused", "The body is too large: 100 KB at most.");
  }
  let sent: unknown = {};
  if (raw.trim()) {
    try {
      sent = JSON.parse(raw);
    } catch {
      return answer(400, call, "refused", "The body is not JSON.");
    }
  }
  if (typeof sent !== "object" || sent === null || Array.isArray(sent)) {
    return answer(400, call, "refused", "The body must be one JSON object.");
  }
  return handle(request, call, sent as Record<string, unknown>);
}

// Only the first call may be a plain GET, so an AI can open the address it was given.
export async function GET(request: Request, context: { params: Promise<{ call: string }> }) {
  const { call } = await context.params;
  if (call !== START) {
    return reply(aiRefusal(405, call, "refused", "Use POST for this call."), { ...HEADERS, Allow: "POST" });
  }
  return handle(request, call, {});
}
