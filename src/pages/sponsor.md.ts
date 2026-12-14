import type { APIRoute } from "astro";

import { getAudienceStats, getSponsorClickRate } from "@/lib/kit";
import { markdown } from "@/lib/markdown-response";
import { sponsorMarkdown } from "@/lib/page-markdown";

// Rendered on demand so the audience stats stay fresh, like the HTML page.
export const prerender = false;

const formatRate = (rate: number) =>
  `${rate.toLocaleString("en-US", { maximumFractionDigits: 1 })}%`;

export const GET: APIRoute = async () => {
  const [audience, sponsorClickRate] = await Promise.all([
    getAudienceStats(),
    getSponsorClickRate(),
  ]);

  const stats = audience
    ? [
        audience.subscribers === null
          ? null
          : {
              label: "Subscribers",
              value: `${audience.subscribers.toLocaleString("en-US")}+`,
            },
        audience.openRate === null
          ? null
          : {
              label: "Avg. open rate",
              value: formatRate(audience.openRate),
            },
        audience.clickRate === null
          ? null
          : {
              label: "Avg. click rate",
              value: formatRate(audience.clickRate),
            },
        sponsorClickRate === null
          ? null
          : {
              label: "Sponsorship CTR",
              value: formatRate(sponsorClickRate),
            },
      ].filter((stat) => stat !== null)
    : [];

  return markdown(sponsorMarkdown(stats));
};
