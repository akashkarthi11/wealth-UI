import { NextResponse } from "next/server";

import { bffPost } from "@/lib/bff";
import { BFF_PATHS, MESSAGES } from "@/lib/constants";
import { messageFor } from "@/lib/errors";
import { clientIp } from "@/lib/session";

// An upload call asks Google before it answers, so this route waits longer than the others.
export const maxDuration = 60;
const CALL_TIMEOUT_MS = 50000;
const BODY_MAX_BYTES = 100 * 1024;
const KEY = /^Bearer (wk_[A-Za-z0-9_-]{43})$/;
const CALL = /^[a-z0-9-]{1,40}$/;
const START = "start";
const HEADERS = { "Cache-Control": "no-store" } as const;
// What the answer's code becomes as an HTTP status; a refusal without a known code is 422.
const STATUS: Record<string, number> = { ok: 200, key_invalid: 401, too_many: 429, channel_refused: 403, unknown_call: 404, refused: 422 };

interface AiResult {
  call?: string | null;
  ok?: boolean;
  code?: string | null;
  note?: string | null;
  data?: unknown;
}

const answer = (status: number, call: string, code: string, note: string) =>
  NextResponse.json({ call, ok: false, code, note, data: {} }, { status, headers: HEADERS });

const text = (value: unknown): string | undefined => (typeof value === "string" ? value : undefined);

// The door an AI uses with its key (no sign-in: the key in the Authorization header is the proof). The key and the call's name go on to the BFF in the body,
// with the caller's address for its limits. Only the video part is behind it. The key is never logged.
async function handle(request: Request, call: string, sent: Record<string, unknown>) {
  const key = KEY.exec(request.headers.get("authorization") ?? "")?.[1];
  if (!key) {
    return answer(401, call, "key_invalid", "Send the key in the header: Authorization: Bearer wk_…");
  }
  if (!CALL.test(call)) {
    return answer(404, call, "unknown_call", `There is no such call. Ask "${START}" for the list.`);
  }
  const data = typeof sent.data === "object" && sent.data !== null && !Array.isArray(sent.data) ? sent.data : undefined;
  const body = { key, call, channelId: text(sent.channelId), ideaId: text(sent.ideaId), kind: text(sent.kind), text: text(sent.text), data };
  const result = await bffPost<AiResult>(BFF_PATHS.aiKeyCall, body, { ip: clientIp(request), timeoutMs: CALL_TIMEOUT_MS });
  if (!result.body) {
    return answer(502, call, "not_reachable", MESSAGES.notReachable);
  }
  if (result.body.status !== 1 || !result.body.data) {
    const code = result.body.errorCode;
    // The BFF answered with an error of its own (the server behind it is away or failed): not a refusal by a rule.
    return answer(503, call, "not_reachable", messageFor(code));
  }
  const made = result.body.data;
  const ok = made.ok === true;
  const code = made.code || (ok ? "ok" : "refused");
  return NextResponse.json({ call: made.call ?? call, ok, code, note: made.note ?? "", data: made.data ?? {} }, { status: ok ? 200 : STATUS[code] && STATUS[code] !== 200 ? STATUS[code] : 422, headers: HEADERS });
}

export async function POST(request: Request, context: { params: Promise<{ call: string }> }) {
  const { call } = await context.params;
  if (Number(request.headers.get("content-length") ?? 0) > BODY_MAX_BYTES) {
    return answer(413, call, "refused", "The body is too large: 100 KB at most.");
  }
  const raw = await request.text();
  if (new TextEncoder().encode(raw).length > BODY_MAX_BYTES) {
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
    return NextResponse.json({ call, ok: false, code: "refused", note: "Use POST for this call.", data: {} }, { status: 405, headers: { ...HEADERS, Allow: "POST" } });
  }
  return handle(request, call, {});
}
