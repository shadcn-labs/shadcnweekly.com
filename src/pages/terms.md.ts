import type { APIRoute } from "astro";

import { markdown } from "@/lib/markdown-response";
import { termsMarkdown } from "@/lib/page-markdown";

export const prerender = true;

export const GET: APIRoute = () => markdown(termsMarkdown());
