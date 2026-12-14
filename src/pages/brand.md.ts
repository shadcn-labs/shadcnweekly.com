import type { APIRoute } from "astro";

import { markdown } from "@/lib/markdown-response";
import { brandMarkdown } from "@/lib/page-markdown";

export const prerender = true;

export const GET: APIRoute = () => markdown(brandMarkdown());
