import type { APIRoute } from "astro";
import type { CollectionEntry } from "astro:content";
import { getCollection } from "astro:content";

import { ROUTES } from "@/constants/routes";

export const GET: APIRoute = async ({ url }) => {
  let latest: CollectionEntry<"archive"> | undefined;
  for (const issue of await getCollection("archive")) {
    if (!latest || issue.data.issue > latest.data.issue) {
      latest = issue;
    }
  }

  const path = latest ? `${ROUTES.ISSUES}/${latest.id}` : ROUTES.ISSUES;
  return new Response(null, {
    headers: {
      "Cache-Control": "no-store",
      Location: `${path}${url.search}`,
    },
    status: 302,
  });
};
