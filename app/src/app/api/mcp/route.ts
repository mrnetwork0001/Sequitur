// MCP server for AI agents (Streamable HTTP, stateless): see lib/agent-tools.
// Connect with e.g. `claude mcp add --transport http sequitur <origin>/api/mcp`.
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { createSequiturMcp } from "../../../lib/agent-tools";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET, POST, DELETE, OPTIONS",
  "access-control-allow-headers": "content-type, accept, mcp-session-id, mcp-protocol-version, last-event-id",
  "access-control-expose-headers": "mcp-session-id, mcp-protocol-version",
};

function origin(req: Request) {
  const env = process.env.NEXT_PUBLIC_SITE_URL;
  if (env) return env.replace(/\/$/, "");
  const url = new URL(req.url);
  const host = req.headers.get("x-forwarded-host") ?? url.host;
  const proto = req.headers.get("x-forwarded-proto") ?? url.protocol.replace(":", "");
  return `${proto}://${host}`;
}

async function handle(req: Request) {
  // Stateless: a fresh server per request, so it runs the same on a serverless host.
  const server = createSequiturMcp(origin(req));
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  });
  await server.connect(transport);
  const res = await transport.handleRequest(req);
  const headers = new Headers(res.headers);
  for (const [k, v] of Object.entries(CORS)) headers.set(k, v);
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
}

/**
 * Stateless means there is no session to stream to or to end, so GET (the optional
 * server-to-client stream) and DELETE answer 405, as the spec allows. Answering GET with
 * an idle event stream made SDK clients stall: their next POST waited behind it.
 */
function notAllowed() {
  return new Response(JSON.stringify({ jsonrpc: "2.0", error: { code: -32000, message: "Method not allowed: this server is stateless, use POST" }, id: null }), {
    status: 405,
    headers: { ...CORS, allow: "POST, OPTIONS", "content-type": "application/json" },
  });
}

export const POST = handle;
export const GET = notAllowed;
export const DELETE = notAllowed;

export function OPTIONS() {
  return new Response(null, { status: 204, headers: CORS });
}
