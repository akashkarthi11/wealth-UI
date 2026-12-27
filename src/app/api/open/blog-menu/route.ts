import { NextResponse } from "next/server";

import { bffPost } from "@/lib/bff";
import { BFF_PATHS, BLOG_PAGES, BLOG_SITE } from "@/lib/constants";
import { clientIp } from "@/lib/session";
import type { OpenMenuItem } from "@/lib/types";

// The menus the blog shows under Wealth tools: names and addresses only. Public and read only; the server decides which menus may ever be here.
export const dynamic = "force-dynamic";
const CORS = { "Access-Control-Allow-Origin": BLOG_SITE };

export async function GET(request: Request) {
  const result = await bffPost<OpenMenuItem[]>(BFF_PATHS.openMenu, {}, { ip: clientIp(request) });
  const list = result.body?.status === 1 ? result.body.data : null;
  if (!list) {
    return NextResponse.json({ items: [] }, { status: 503, headers: { ...CORS, "Cache-Control": "no-store" } });
  }
  const items = list.filter((entry) => entry.path.startsWith("/open/")).map((entry) => ({ name: entry.label, url: BLOG_PAGES.includes(entry.key) ? `${BLOG_SITE}/p/${entry.key}.html` : new URL(entry.path, request.url).href }));
  return NextResponse.json({ items }, { headers: { ...CORS, "Cache-Control": "public, max-age=60, s-maxage=300" } });
}
