import type { APIRoute, GetStaticPaths } from "astro";
import { getCollection } from "astro:content";
import type { CollectionEntry } from "astro:content";

import { issueMarkdown } from "@/lib/issue-markdown";
import { markdown } from "@/lib/markdown-response";

export const prerender = true;

export const getStaticPaths = (async () => {
  const issues = await getCollection("archive");
  return issues.map((issue) => ({
    params: { slug: issue.id },
    props: { issue },
  }));
}) satisfies GetStaticPaths;

export const GET: APIRoute<{ issue: CollectionEntry<"archive"> }> = ({
  props: { issue },
}) => markdown(issueMarkdown(issue));
