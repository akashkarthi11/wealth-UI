import { NextResponse } from "next/server";

import { bffBase, ensureBffPicked } from "@/lib/bff";
import { BFF_API_PREFIX, MESSAGES } from "@/lib/constants";
import { getToken } from "@/lib/session";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const ID_PATTERN = /^[0-9a-fA-F-]{36}$/;
const PASS = ["content-type", "content-range", "content-length", "accept-ranges"];
const FILE_PATH = "/wealth-service/api/v1/movie-files";

// The movie address on this site, two ways:
// - ?via=proxy (the old way): the bytes pass through this site, one slice per request, taken from the BFF with the signed-in user's token. Works on any network that reaches this site, but uses Vercel transfer.
// - without it: checks the sign-in, gets a short-lived ticket from the BFF and redirects the player to the movie server, so the bytes do not pass through Vercel.
export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  if (!ID_PATTERN.test(id)) return NextResponse.json({ error: MESSAGES.notFound }, { status: 404 });
  const token = await getToken();
  if (!token) return NextResponse.json({ error: MESSAGES.signInRequired }, { status: 401 });
  await ensureBffPicked();
  const base = bffBase();
  if (!base) return NextResponse.json({ error: MESSAGES.notReachable }, { status: 503 });
  if (new URL(request.url).searchParams.get("via") === "proxy") return proxy(request, base, token, id);
  try {
    const reply = await fetch(`${base}${BFF_API_PREFIX}movies/ticket`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ id, scope: "watch" }),
      cache: "no-store",
    });
    const body = (await reply.json().catch(() => null)) as { status?: number; data?: { ticket?: string; baseUrl?: string } } | null;
    const ticket = body?.status === 1 ? body.data : null;
    if (!ticket?.ticket || !ticket.baseUrl) return NextResponse.json({ error: MESSAGES.notReachable }, { status: 502 });
    const target = `${ticket.baseUrl}${FILE_PATH}/${id}/stream?t=${encodeURIComponent(ticket.ticket)}`;
    return new Response(null, { status: 307, headers: { Location: target, "Cache-Control": "private, no-store" } });
  } catch {
    return NextResponse.json({ error: MESSAGES.notReachable }, { status: 502 });
  }
}

async function proxy(request: Request, base: string, token: string, id: string) {
  const headers: Record<string, string> = { Authorization: `Bearer ${token}` };
  const range = request.headers.get("range");
  if (range) headers.Range = range;
  try {
    const upstream = await fetch(`${base}${BFF_API_PREFIX}movies/stream/${id}`, { headers, cache: "no-store", signal: request.signal });
    const out = new Headers({ "Cache-Control": "private, no-store" });
    for (const name of PASS) {
      const value = upstream.headers.get(name);
      if (value) out.set(name, value);
    }
    return new Response(upstream.ok ? upstream.body : null, { status: upstream.ok ? upstream.status : upstream.status === 416 ? 416 : 502, headers: out });
  } catch {
    return NextResponse.json({ error: MESSAGES.notReachable }, { status: 502 });
  }
}
