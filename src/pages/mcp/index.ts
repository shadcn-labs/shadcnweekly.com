import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import type { APIRoute } from "astro";

import { MCP_SERVER } from "@/lib/agent-discovery";
import {
  AGENT_TOOLS,
  getIssue,
  listIssues,
  searchTools,
} from "@/lib/agent-tools";

export const prerender = false;

const CORS_HEADERS = {
  "Access-Control-Allow-Headers":
    "Accept, Content-Type, Last-Event-ID, Mcp-Method, Mcp-Name, Mcp-Protocol-Version, Mcp-Session-Id",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Origin": "*",
};

const annotations = { openWorldHint: false, readOnlyHint: true };

const result = <T extends Record<string, unknown>>(structuredContent: T) => ({
  content: [{ text: JSON.stringify(structuredContent), type: "text" as const }],
  structuredContent,
});

const createServer = () => {
  const server = new McpServer(MCP_SERVER);

  server.registerTool(
    "search_tools",
    { ...AGENT_TOOLS.search_tools, annotations },
    async (input) => result(await searchTools(input))
  );
  server.registerTool(
    "list_issues",
    { ...AGENT_TOOLS.list_issues, annotations },
    async (input) => result(await listIssues(input))
  );
  server.registerTool(
    "get_issue",
    { ...AGENT_TOOLS.get_issue, annotations },
    async (input) => result(await getIssue(input))
  );

  return server;
};

export const POST: APIRoute = async ({ request }) => {
  // Stateless: serverless instances share no sessions, so each request gets its own server.
  const transport = new WebStandardStreamableHTTPServerTransport({
    enableJsonResponse: true,
  });
  await createServer().connect(transport);

  const response = await transport.handleRequest(request);
  for (const [name, value] of Object.entries(CORS_HEADERS)) {
    response.headers.set(name, value);
  }
  return response;
};

export const OPTIONS: APIRoute = () =>
  new Response(null, { headers: CORS_HEADERS, status: 204 });

export const ALL: APIRoute = () =>
  Response.json(
    {
      error: { code: -32_000, message: "Method not allowed. Use POST." },
      id: null,
      jsonrpc: "2.0",
    },
    { headers: { ...CORS_HEADERS, Allow: "POST, OPTIONS" }, status: 405 }
  );
