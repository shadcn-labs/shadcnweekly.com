import type { APIRoute } from "astro";

import { skillsIndex, discoveryResponse } from "@/lib/agent-discovery";

export const prerender = false;

export const GET: APIRoute = () =>
  discoveryResponse(skillsIndex(), "application/json");
