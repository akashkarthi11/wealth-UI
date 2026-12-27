import { NextResponse } from "next/server";

import { bffBase, ensureBffPicked } from "@/lib/bff";
import { BFF_API_PREFIX, MESSAGES } from "@/lib/constants";
import { clearToken, clientIp, getToken } from "@/lib/session";

export const dynamic = "force-dynamic";

const AI_CHAT_STREAM_PATH = "ai-chat/stream";
const AI_CHAT_TIMEOUT_MS = 90000;
const PROMPT_MAX = 4000;
const HISTORY_MAX = 10;

// The answer as it is written: the BFF stream is passed to the browser as it arrives. A refusal comes back as the usual JSON.
export async function POST(request: Request) {
  const token = await getToken();
  if (!token) {
    return NextResponse.json({ error: MESSAGES.signInRequired }, { status: 401 });
  }
  let prompt = "";
  let history: { role: string; text: string }[] = [];
  try {
    const body = (await request.json()) as { prompt?: unknown; history?: unknown };
    prompt = typeof body.prompt === "string" ? body.prompt.trim() : "";
    if (Array.isArray(body.history)) {
      history = body.history
        .filter((turn): turn is { role: string; text: string } => typeof turn?.role === "string" && typeof turn?.text === "string")
        .slice(-HISTORY_MAX)
        .map((turn) => ({ role: turn.role, text: turn.text }));
    }
  } catch {
    prompt = "";
  }
  if (!prompt || prompt.length > PROMPT_MAX) {
    return NextResponse.json({ error: MESSAGES.aiChatEmpty }, { status: 400 });
  }
  await ensureBffPicked();
  const base = bffBase();
  if (!base) {
    return NextResponse.json({ error: MESSAGES.notReachable }, { status: 503 });
  }
  const headers: Record<string, string> = { "Content-Type": "application/json", Authorization: `Bearer ${token}` };
  const ip = clientIp(request);
  if (ip) headers["X-Forwarded-For"] = ip;
  let upstream: Response;
  try {
    upstream = await fetch(`${base}${BFF_API_PREFIX}${AI_CHAT_STREAM_PATH}`, { method: "POST", headers, body: JSON.stringify({ prompt, history }), cache: "no-store", signal: AbortSignal.timeout(AI_CHAT_TIMEOUT_MS) });
  } catch {
    return NextResponse.json({ error: MESSAGES.notReachable }, { status: 502 });
  }
  if (upstream.status === 401) {
    await clearToken();
  }
  const type = upstream.headers.get("content-type") ?? "";
  if (!upstream.ok || !type.includes("text/event-stream") || !upstream.body) {
    const text = await upstream.text().catch(() => "");
    let body: unknown = null;
    try {
      body = text ? JSON.parse(text) : null;
    } catch {
      body = null;
    }
    return NextResponse.json(body ?? { error: MESSAGES.notReachable }, { status: upstream.ok ? 502 : upstream.status });
  }
  return new Response(upstream.body, { headers: { "Content-Type": "text/event-stream", "Cache-Control": "no-cache, no-transform" } });
}
