import type { APIRoute } from "astro";
import { getCollection } from "astro:content";

import { markdown } from "@/lib/markdown-response";
import { issuesMarkdown } from "@/lib/page-markdown";

export const prerender = true;

export const GET: APIRoute = async () => {
  const archive = await getCollection("archive");
  const issues = archive
    .toSorted((a, b) => b.data.issue - a.data.issue)
    .map((issue) => ({
      date: issue.data.date.toISOString().slice(0, 10),
      description: issue.data.description,
      id: issue.id,
      issue: issue.data.issue,
      title: issue.data.title,
    }));

  return markdown(issuesMarkdown(issues));
};
