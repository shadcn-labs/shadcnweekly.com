import type { APIRoute } from "astro";

import { skillMarkdown, publicResponse } from "@/lib/agent-discovery";

export const prerender = false;

export const GET: APIRoute = () =>
  publicResponse(skillMarkdown(), "text/markdown; charset=utf-8");
