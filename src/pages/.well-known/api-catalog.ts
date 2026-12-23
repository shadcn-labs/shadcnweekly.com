import type { APIRoute } from "astro";

import { apiCatalog, discoveryResponse } from "@/lib/agent-discovery";

export const prerender = false;

export const GET: APIRoute = () =>
  discoveryResponse(apiCatalog(), "application/linkset+json");
