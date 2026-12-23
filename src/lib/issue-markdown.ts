import type { CollectionEntry } from "astro:content";

import { ROUTES } from "@/constants/routes";
import { SITE } from "@/constants/site";

const prop = (attributes: string, name: string) =>
  new RegExp(`${name}="(?<value>[^"]*)"`, "u").exec(attributes)?.groups?.value;

// MDX component tags have no meaning outside the site: render the sponsor as
// plain Markdown and drop page-only UI like the subscribe CTA.
const toMarkdown = (body: string) =>
  body
    .replaceAll(
      /^<(?<tag>[A-Z]\w*)(?<attributes>[^>]*)\/>/gmu,
      (_, tag: string, attributes: string) => {
        if (
          tag !== "ArchiveSponsorSection" &&
          tag !== "ArchiveSponsorShowcase"
        ) {
          return "";
        }
        const website = prop(attributes, "website");
        const name = prop(attributes, "name") ?? website;
        const description = prop(attributes, "description");
        const heading = `## ⚡️ Sponsor: [${name}](${website})`;
        return description ? `${heading}\n\n${description}` : heading;
      }
    )
    .replaceAll(/\n{3,}/gu, "\n\n")
    .trim();

export const issueMarkdown = (issue: CollectionEntry<"archive">): string => {
  const date = issue.data.date.toISOString().slice(0, 10);
  const pageUrl = new URL(`${ROUTES.ISSUES}/${issue.id}`, SITE.URL).href;
  return `# ${SITE.NAME} #${issue.data.issue}: ${issue.data.title}

> ${issue.data.description}

Published ${date} · ${pageUrl}

${toMarkdown(issue.body ?? "")}
`;
};
