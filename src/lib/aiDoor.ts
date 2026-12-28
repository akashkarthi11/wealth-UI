import { bffPost } from "./bff";
import { BFF_PATHS, MESSAGES } from "./constants";
import { messageFor } from "./errors";

// What the two doors of an AI key share: the plain HTTP calls (/api/ai/v1/<call>) and the MCP server (/api/ai/mcp).
// An upload call asks Google before it answers, so both wait longer than the other routes.
export const AI_CALL_TIMEOUT_MS = 50000;
export const AI_BODY_MAX_BYTES = 100 * 1024;
export const AI_CALL = /^[a-z0-9-]{1,40}$/;
const KEY = /^Bearer (wk_[A-Za-z0-9_-]{43})$/;
// What the answer's code becomes as an HTTP status; a refusal without a known code is 422.
const STATUS: Record<string, number> = { ok: 200, key_invalid: 401, too_many: 429, channel_refused: 403, unknown_call: 404, refused: 422 };

export interface AiAnswer {
  call: string;
  ok: boolean;
  code: string;
  note: string;
  data: unknown;
}

interface AiResult {
  call?: string | null;
  ok?: boolean;
  code?: string | null;
  note?: string | null;
  data?: unknown;
}

const text = (value: unknown): string | undefined => (typeof value === "string" ? value : undefined);

// The key from the Authorization header when it has the shape of a key; it is never logged.
export const aiKeyOf = (request: Request): string | undefined => KEY.exec(request.headers.get("authorization") ?? "")?.[1];

// The body's size in bytes is within the limit (the header first, then the text itself).
export const aiBodyFits = (request: Request, raw: string): boolean =>
  Number(request.headers.get("content-length") ?? 0) <= AI_BODY_MAX_BYTES && new TextEncoder().encode(raw).length <= AI_BODY_MAX_BYTES;

export const aiRefusal = (status: number, call: string, code: string, note: string): { status: number; answer: AiAnswer } =>
  ({ status, answer: { call, ok: false, code, note, data: {} } });

// One call of an AI with its key, passed to the BFF with the caller's address for its limits. Only channelId, ideaId, kind, text and data go on.
export async function askAi(key: string, call: string, sent: Record<string, unknown>, ip: string | undefined): Promise<{ status: number; answer: AiAnswer }> {
  const data = typeof sent.data === "object" && sent.data !== null && !Array.isArray(sent.data) ? sent.data : undefined;
  const body = { key, call, channelId: text(sent.channelId), ideaId: text(sent.ideaId), kind: text(sent.kind), text: text(sent.text), data };
  const result = await bffPost<AiResult>(BFF_PATHS.aiKeyCall, body, { ip, timeoutMs: AI_CALL_TIMEOUT_MS });
  if (!result.body) {
    return aiRefusal(502, call, "not_reachable", MESSAGES.notReachable);
  }
  if (result.body.status !== 1 || !result.body.data) {
    // The BFF answered with an error of its own (the server behind it is away or failed): not a refusal by a rule.
    return aiRefusal(503, call, "not_reachable", messageFor(result.body.errorCode));
  }
  const made = result.body.data;
  const ok = made.ok === true;
  const code = made.code || (ok ? "ok" : "refused");
  return { status: ok ? 200 : STATUS[code] && STATUS[code] !== 200 ? STATUS[code] : 422, answer: { call: made.call ?? call, ok, code, note: made.note ?? "", data: made.data ?? {} } };
}
