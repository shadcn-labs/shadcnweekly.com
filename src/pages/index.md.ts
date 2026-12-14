import type { APIRoute } from "astro";
import { getCollection } from "astro:content";

import { homeMarkdown } from "@/lib/agent-markdown";
import { markdown } from "@/lib/markdown-response";

export const prerender = true;

export const GET: APIRoute = async () => {
  const archive = await getCollection("archive");
  const [latestIssue] = archive.toSorted((a, b) => b.data.issue - a.data.issue);

  return markdown(
    homeMarkdown(
      latestIssue
        ? {
            description: latestIssue.data.description,
            id: latestIssue.id,
            issue: latestIssue.data.issue,
            title: latestIssue.data.title,
          }
        : undefined
    )
  );
};
