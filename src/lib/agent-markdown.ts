import { ROUTES } from "@/constants/routes";
import { SITE } from "@/constants/site";

const url = (path: string) => new URL(path, SITE.URL).href;

interface LatestIssue {
  description: string;
  id: string;
  issue: number;
  title: string;
}

export const homeMarkdown = (latestIssue?: LatestIssue): string => {
  const latest = latestIssue
    ? `- [#${latestIssue.issue}: ${latestIssue.title}](${url(
        `${ROUTES.ISSUES}/${latestIssue.id}`
      )}): ${latestIssue.description}`
    : "- The first issue is coming soon.";

  return `# ${SITE.NAME}

> A free newsletter for developers, designers and founders building with shadcn/ui, React and Tailwind CSS.

[${SITE.AUTHOR.NAME}](${SITE.AUTHOR.URL}) handpicks the links for each issue, published every Monday by [${SITE.ORG.NAME}](${SITE.ORG.URL}).

## What's inside every issue

- News and releases from the shadcn/ui ecosystem, including Base UI
- Articles, tutorials and migration guides
- New components, blocks, registries, community projects and developer tools

## Latest issue

${latest}

## Pages

- [Home](${url(ROUTES.HOME)}): Subscribe to one email a week. Unsubscribe anytime.
- [Issues](${url(ROUTES.ISSUES)}): Browse the full archive by date or link to a specific issue
- [Tools](${url(ROUTES.TOOLS)}): Find every featured project by category
- [Sponsor](${url(ROUTES.SPONSOR)}): Sponsorship placements and pricing
- [About](${url(ROUTES.ABOUT)}): Who publishes the newsletter and how links are picked
- [Contact](${url(ROUTES.CONTACT)}): Get in touch

For installation and API references, use the official shadcn/ui documentation rather than the newsletter.

## Machine-readable

Every page has a Markdown twin: append \`.md\` to any page URL, or send \`Accept: text/markdown\`.

- [llms.txt](${url(ROUTES.LLMS)}): Agent overview of the site
- [llms-full.txt](${url("/llms-full.txt")}): Every page and issue in one file
- [RSS](${url(ROUTES.RSS)}), [Atom](${url(ROUTES.ATOM)}), [JSON Feed](${url(
    ROUTES.JSON_FEED
  )})
- [Sitemap](${url(ROUTES.SITEMAP)}): Every indexable page
`;
};

/**
 * Markdown body for 404 responses. Kept separate from the HTML 404 page so an
 * agent that asked for Markdown gets a short explanation plus links back into
 * the site instead of an HTML document.
 */
export const notFoundMarkdown = (path: string): string => `# Page not found

We couldn't find \`${path}\` on ${SITE.NAME}. It may have moved, or the link may be wrong.

## Where to go next

- [Home](${url(ROUTES.HOME)}): Subscribe to the newsletter
- [Issues](${url(ROUTES.ISSUES)}): Archive of every issue
- [Tools](${url(ROUTES.TOOLS)}): Directory of shadcn/ui tools, libraries and resources
- [llms.txt](${url(ROUTES.LLMS)}): Agent overview of the site
- [Sitemap](${url(ROUTES.SITEMAP)}): Every indexable page
`;
