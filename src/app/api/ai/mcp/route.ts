import { NextResponse } from "next/server";

import { AI_BODY_MAX_BYTES, aiBodyFits, aiKeyOf, askAi } from "@/lib/aiDoor";
import { AI_TOOLS, aiToolSent } from "@/lib/aiTools";
import { clientIp } from "@/lib/session";

// The AI key as an MCP server (Streamable HTTP): the calls of /api/ai/v1/<call> as tools. Stateless, one JSON answer per POST, the key never logged.
// Serves revision 2026-07-28 (every request carries its version) and, for older clients, the initialize handshake of 2025-03-26 to 2025-11-25.
export const maxDuration = 60;

const MODERN = "2026-07-28";
const LEGACY = ["2025-11-25", "2025-06-18", "2025-03-26"];
const SUPPORTED = [MODERN, ...LEGACY];
const SERVER = { name: "wealth-video-channels", title: "Wealth video channels", version: "1.0.0" };
const INSTRUCTIONS = "Tools to make and upload videos for the YouTube channels this key may work for. Call start first: it lists the channels, the order of work and the fixed rules. "
  + "The app decides and enforces the rules; when a call is refused, do not look for another way.";
const HEADERS = { "Cache-Control": "no-store" } as const;
const META_VERSION = "io.modelcontextprotocol/protocolVersion";
const META_CAPABILITIES = "io.modelcontextprotocol/clientCapabilities";
const META_SERVER = "io.modelcontextprotocol/serverInfo";
const LIST_TTL_MS = 300000;
const DISCOVER_TTL_MS = 3600000;
// JSON-RPC and MCP error codes.
const PARSE_ERROR = -32700;
const INVALID_REQUEST = -32600;
const METHOD_NOT_FOUND = -32601;
const INVALID_PARAMS = -32602;
const HEADER_MISMATCH = -32020;
const UNSUPPORTED_VERSION = -32022;
const BASE64_VALUE = /^=\?base64\?([A-Za-z0-9+/=]*)\?=$/;

type Json = Record<string, unknown>;
type Id = string | number;

const isObject = (value: unknown): value is Json => typeof value === "object" && value !== null && !Array.isArray(value);

const json = (status: number, body: unknown, extra: Record<string, string> = {}) => NextResponse.json(body, { status, headers: { ...HEADERS, ...extra } });

// id undefined = the request's id could not be read.
const failed = (status: number, id: Id | undefined, code: number, message: string, data?: Json) =>
  json(status, { jsonrpc: "2.0", ...(id === undefined ? {} : { id }), error: { code, message, ...(data ? { data } : {}) } });

const done = (id: Id, result: Json) => json(200, { jsonrpc: "2.0", id, result });

const noKey = (note: string) => json(401, { error: "key_invalid", note }, { "WWW-Authenticate": 'Bearer realm="wealth-ai-key"' });

const notAllowed = () => json(405, { error: "method_not_allowed", note: "This MCP endpoint takes POST only." }, { Allow: "POST" });

// A result of the 2026-07-28 revision names its type and the server; older revisions get the plain result.
const result = (modern: boolean, body: Json, cache?: { ttlMs: number }): Json =>
  modern ? { resultType: "complete", ...body, ...(cache ? { ttlMs: cache.ttlMs, cacheScope: "public" } : {}), _meta: { [META_SERVER]: SERVER } } : body;

// A header value as the client meant it: plain, or Base64 in the marked form.
function headerValue(value: string | null): string | null {
  const marked = value === null ? null : BASE64_VALUE.exec(value);
  return marked ? Buffer.from(marked[1], "base64").toString("utf8") : value;
}

function initialize(id: Id, params: Json) {
  const asked = typeof params.protocolVersion === "string" ? params.protocolVersion : "";
  return done(id, { protocolVersion: LEGACY.includes(asked) ? asked : LEGACY[0], capabilities: { tools: { listChanged: false } }, serverInfo: SERVER, instructions: INSTRUCTIONS });
}

const listTools = (id: Id, modern: boolean) => done(id, result(modern, { tools: AI_TOOLS }, { ttlMs: LIST_TTL_MS }));

async function callTool(request: Request, key: string, id: Id, params: Json, modern: boolean) {
  const name = typeof params.name === "string" ? params.name : "";
  const args = params.arguments === undefined || params.arguments === null ? {} : params.arguments;
  if (!AI_TOOLS.some((tool) => tool.name === name)) {
    return failed(modern ? 400 : 200, id, INVALID_PARAMS, `Unknown tool: ${name.slice(0, 80)}`);
  }
  if (!isObject(args)) {
    return failed(modern ? 400 : 200, id, INVALID_PARAMS, "Invalid params: arguments must be an object.");
  }
  const made = await askAi(key, name, aiToolSent(args), clientIp(request));
  if (made.answer.code === "key_invalid") {
    return noKey(made.answer.note);
  }
  const { ok, code, note, data } = made.answer;
  // A refusal by the app and an outage both come back as a tool result the model can read; the text says which.
  return done(id, result(modern, { content: [{ type: "text", text: JSON.stringify({ ok, code, note, data }) }], isError: !ok }));
}

async function modernCall(request: Request, key: string, id: Id, method: string, params: Json, bodyVersion: string | undefined, headerVersion: string | undefined) {
  if (headerVersion === undefined) {
    return failed(400, id, HEADER_MISMATCH, "Header mismatch: the MCP-Protocol-Version header is missing.");
  }
  if (bodyVersion === undefined) {
    return failed(400, id, INVALID_PARAMS, `Invalid params: _meta["${META_VERSION}"] is required.`);
  }
  if (headerVersion !== bodyVersion) {
    return failed(400, id, HEADER_MISMATCH, "Header mismatch: the MCP-Protocol-Version header does not match the version in the body.");
  }
  if (bodyVersion !== MODERN) {
    return failed(400, id, UNSUPPORTED_VERSION, "Unsupported protocol version", { supported: SUPPORTED, requested: bodyVersion.slice(0, 40) });
  }
  if (!isObject((params._meta as Json)[META_CAPABILITIES])) {
    return failed(400, id, INVALID_PARAMS, `Invalid params: _meta["${META_CAPABILITIES}"] is required.`);
  }
  const headerMethod = request.headers.get("mcp-method");
  if (headerMethod === null || headerMethod !== method) {
    return failed(400, id, HEADER_MISMATCH, headerMethod === null ? "Header mismatch: the Mcp-Method header is missing." : "Header mismatch: the Mcp-Method header does not match the method in the body.");
  }
  if (method === "server/discover") {
    return done(id, result(true, { supportedVersions: SUPPORTED, capabilities: { tools: { listChanged: false } }, instructions: INSTRUCTIONS }, { ttlMs: DISCOVER_TTL_MS }));
  }
  if (method === "tools/list") {
    return listTools(id, true);
  }
  if (method === "tools/call") {
    const headerName = headerValue(request.headers.get("mcp-name"));
    if (headerName === null || headerName !== params.name) {
      return failed(400, id, HEADER_MISMATCH, headerName === null ? "Header mismatch: the Mcp-Name header is missing." : "Header mismatch: the Mcp-Name header does not match the tool's name in the body.");
    }
    return callTool(request, key, id, params, true);
  }
  return failed(404, id, METHOD_NOT_FOUND, `Method not found: ${method.slice(0, 80)}`);
}

function legacyCall(request: Request, key: string, id: Id, method: string, params: Json) {
  if (method === "ping") {
    return done(id, {});
  }
  if (method === "tools/list") {
    return listTools(id, false);
  }
  if (method === "tools/call") {
    return callTool(request, key, id, params, false);
  }
  return failed(200, id, METHOD_NOT_FOUND, `Method not found: ${method.slice(0, 80)}`);
}

export async function POST(request: Request) {
  const key = aiKeyOf(request);
  if (!key) {
    return noKey("Send the key in the header: Authorization: Bearer wk_…");
  }
  // A browser page of another site must not reach this endpoint with someone's key (DNS rebinding rule of the transport).
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin) {
    return failed(403, undefined, INVALID_REQUEST, "This origin is not allowed.");
  }
  if (Number(request.headers.get("content-length") ?? 0) > AI_BODY_MAX_BYTES) {
    return failed(413, undefined, INVALID_REQUEST, "The body is too large: 100 KB at most.");
  }
  const raw = await request.text();
  if (!aiBodyFits(request, raw)) {
    return failed(413, undefined, INVALID_REQUEST, "The body is too large: 100 KB at most.");
  }
  let message: unknown;
  try {
    message = JSON.parse(raw);
  } catch {
    return failed(400, undefined, PARSE_ERROR, "Parse error: the body is not JSON.");
  }
  if (Array.isArray(message)) {
    return failed(400, undefined, INVALID_REQUEST, "Invalid request: send one JSON-RPC message per POST, not a batch.");
  }
  if (!isObject(message) || message.jsonrpc !== "2.0" || typeof message.method !== "string" || message.method.length === 0) {
    return failed(400, undefined, INVALID_REQUEST, "Invalid request: one JSON-RPC 2.0 request or notification is expected.");
  }
  // A notification gets no answer; this server needs none of them.
  if (!("id" in message)) {
    return new NextResponse(null, { status: 202, headers: HEADERS });
  }
  if (typeof message.id !== "string" && !(typeof message.id === "number" && Number.isInteger(message.id))) {
    return failed(400, undefined, INVALID_REQUEST, "Invalid request: the id must be a string or a whole number.");
  }
  const id = message.id;
  const method = message.method;
  if (message.params !== undefined && !isObject(message.params)) {
    return failed(400, id, INVALID_PARAMS, "Invalid params: params must be an object.");
  }
  const params: Json = isObject(message.params) ? message.params : {};
  if (params._meta !== undefined && !isObject(params._meta)) {
    return failed(400, id, INVALID_PARAMS, "Invalid params: _meta must be an object.");
  }
  if (method === "initialize") {
    return initialize(id, params);
  }
  const meta: Json = isObject(params._meta) ? params._meta : {};
  const bodyVersion = typeof meta[META_VERSION] === "string" ? (meta[META_VERSION] as string) : undefined;
  const headerVersion = request.headers.get("mcp-protocol-version")?.trim() || undefined;
  // A version in the body, or the new revision in the header, means the client speaks the stateless revision.
  if (bodyVersion !== undefined || headerVersion === MODERN) {
    return modernCall(request, key, id, method, { ...params, _meta: meta }, bodyVersion, headerVersion);
  }
  // Older clients name the version they agreed at initialize; none named = the oldest one served.
  if (headerVersion !== undefined && !LEGACY.includes(headerVersion)) {
    return failed(400, id, UNSUPPORTED_VERSION, "Unsupported protocol version", { supported: SUPPORTED, requested: headerVersion.slice(0, 40) });
  }
  return legacyCall(request, key, id, method, params);
}

export const GET = notAllowed;
export const DELETE = notAllowed;
