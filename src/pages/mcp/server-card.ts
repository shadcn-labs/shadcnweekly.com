import type { APIRoute } from "astro";

import { serverCard, discoveryResponse } from "@/lib/agent-discovery";

export const prerender = false;

export const GET: APIRoute = () =>
  discoveryResponse(serverCard(), "application/mcp-server-card+json");
