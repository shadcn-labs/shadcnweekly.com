import type { APIRoute } from "astro";

import { markdown } from "@/lib/markdown-response";
import { refundsMarkdown } from "@/lib/page-markdown";

export const prerender = true;

export const GET: APIRoute = () => markdown(refundsMarkdown());
