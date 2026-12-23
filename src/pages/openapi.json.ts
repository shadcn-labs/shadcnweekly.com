import type { APIRoute } from "astro";

import { openApi, discoveryResponse } from "@/lib/agent-discovery";

export const prerender = false;

export const GET: APIRoute = () =>
  discoveryResponse(openApi(), "application/openapi+json");
