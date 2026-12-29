import { NextResponse } from "next/server";

import { bffPost } from "@/lib/bff";
import { BFF_PATHS } from "@/lib/constants";
import { clientIp } from "@/lib/session";

export const maxDuration = 60;
// A piece of a video part is 2 MB, a little under 3 MB as text.
const BODY_MAX = 3 * 1024 * 1024;
const CALL = /^[a-z0-9-]{1,40}$/;
const KEY = /^Bearer (rk_[A-Za-z0-9_-]{43})$/;
const STATUS: Record<string, number> = { ok: 200, key_invalid: 401, too_many: 429, unknown_call: 404, refused: 422 };

interface RenderResult {
  call?: string | null;
  ok?: boolean;
  code?: string | null;
  note?: string | null;
  data?: unknown;
}

const reply = (status: number, call: string, code: string, note: string, data: unknown = {}) =>
  NextResponse.json({ call, ok: code === "ok", code, note, data }, { status, headers: { "Cache-Control": "no-store" } });

// The door a render laptop uses with its key (no sign-in: the key is the proof). Only render work is behind it. The key is never logged.
export async function POST(request: Request, context: { params: Promise<{ call: string }> }) {
  const { call } = await context.params;
  const key = KEY.exec(request.headers.get("authorization") ?? "")?.[1];
  if (!key) return reply(401, call, "key_invalid", "Send the key in the header: Authorization: Bearer rk_…");
  if (!CALL.test(call)) return reply(404, call, "unknown_call", "There is no such call.");
  if (Number(request.headers.get("content-length") ?? 0) > BODY_MAX) return reply(413, call, "refused", "The body is too large.");
  const raw = await request.text();
  if (raw.length > BODY_MAX) return reply(413, call, "refused", "The body is too large.");
  let data: unknown = {};
  if (raw.trim()) {
    try {
      data = JSON.parse(raw);
    } catch {
      return reply(400, call, "refused", "The body is not JSON.");
    }
  }
  if (typeof data !== "object" || data === null || Array.isArray(data)) return reply(400, call, "refused", "The body must be one JSON object.");
  const result = await bffPost<RenderResult>(BFF_PATHS.renderKeyCall, { key, call, data }, { ip: clientIp(request), timeoutMs: 50000 });
  if (!result.body || result.body.status !== 1 || !result.body.data) return reply(503, call, "not_reachable", "The server is away just now.");
  const made = result.body.data;
  const code = made.code || (made.ok ? "ok" : "refused");
  return reply(STATUS[code] ?? 422, call, code, made.note ?? "", made.data ?? {});
}
