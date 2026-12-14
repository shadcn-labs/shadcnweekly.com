import type { APIRoute } from "astro";

import { markdown } from "@/lib/markdown-response";
import { contactMarkdown } from "@/lib/page-markdown";

export const prerender = true;

export const GET: APIRoute = () => markdown(contactMarkdown());
