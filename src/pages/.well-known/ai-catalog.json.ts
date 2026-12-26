import type { APIRoute } from "astro";

import { aiCatalog, discoveryResponse } from "@/lib/agent-discovery";

export const prerender = false;

export const GET: APIRoute = () =>
  discoveryResponse(aiCatalog(), "application/ai-catalog+json");
