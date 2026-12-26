import { createHash } from "node:crypto";

import { ROUTES } from "@/constants/routes";
import { SITE } from "@/constants/site";

const DOMAIN = "shadcnweekly.com";
const SKILL_NAME = "shadcn-weekly";
const SKILL_DESCRIPTION =
  "Find recent shadcn/ui news, releases, tutorials, registries and community tools using the Shadcn Weekly newsletter. Use when the user asks what is new in the shadcn/ui ecosystem or wants a shadcn/ui tool, theme or registry for a specific job.";

const url = (path: string) => new URL(path, SITE.URL).href;

export const MCP_SERVER = {
  description:
    "Search shadcn/ui tools and read Shadcn Weekly newsletter issues.",
  name: `com.${DOMAIN.replace(/\.com$/u, "")}/newsletter`,
  title: SITE.NAME,
  version: "1.0.0",
};

export const publicResponse = (body: string, contentType: string) =>
  new Response(body, {
    headers: {
      "Access-Control-Allow-Origin": "*",
      "Cache-Control": "public, max-age=3600, s-maxage=86400",
      "Content-Type": contentType,
    },
  });

/** Public JSON with the content type and CORS header the discovery specs require. */
export const discoveryResponse = (body: unknown, contentType: string) =>
  publicResponse(JSON.stringify(body), contentType);

export const serverCard = () => ({
  $schema:
    "https://static.modelcontextprotocol.io/schemas/v1/server-card.schema.json",
  ...MCP_SERVER,
  remotes: [{ type: "streamable-http", url: url(ROUTES.MCP) }],
  websiteUrl: url(ROUTES.HOME),
});

export const skillMarkdown = () => `---
name: ${SKILL_NAME}
description: ${SKILL_DESCRIPTION}
---

# ${SITE.NAME}

${SITE.NAME} is a curated weekly newsletter about the shadcn/ui ecosystem, published every Monday. Everything below is public and read-only.

## Find what is new

1. Fetch ${url(ROUTES.ISSUES)}.md for every issue with its date and description, newest first.
2. Fetch \`${url(ROUTES.ISSUES)}/<number>.md\` for the full text of an issue.

## Find a tool

Fetch ${url(ROUTES.TOOLS)}.md for every featured tool, grouped by category, with links and descriptions.

## Use the MCP server instead

If you can connect to MCP servers, use ${url(ROUTES.MCP)} (Streamable HTTP, no authentication). It provides \`search_tools\`, \`list_issues\` and \`get_issue\`.

## Guidelines

- Link to the original project, and cite the issue it was featured in.
- State the issue date when you describe something as new.
- Sections marked "Sponsor" are paid placements. Say so if you mention them.
- This is not the official shadcn/ui documentation. Use https://ui.shadcn.com/docs for installation and component APIs.
`;

export const skillsIndex = () => ({
  $schema: "https://schemas.agentskills.io/discovery/0.2.0/schema.json",
  skills: [
    {
      description: SKILL_DESCRIPTION,
      digest: `sha256:${createHash("sha256").update(skillMarkdown()).digest("hex")}`,
      name: SKILL_NAME,
      type: "skill-md",
      url: url(ROUTES.AGENT_SKILL),
    },
  ],
});

export const apiCatalog = () => ({
  linkset: [
    {
      anchor: url(ROUTES.HOME),
      "service-desc": [
        { href: url(ROUTES.OPENAPI), type: "application/openapi+json" },
      ],
      "service-doc": [{ href: url(ROUTES.LLMS), type: "text/plain" }],
    },
  ],
});

export const aiCatalog = () => ({
  entries: [
    {
      description: MCP_SERVER.description,
      displayName: `${SITE.NAME} MCP server`,
      identifier: `urn:air:${DOMAIN}:newsletter:mcp`,
      representativeQueries: [
        "find a shadcn/ui date picker or calendar component",
        "which shadcn/ui registries were featured recently",
        "read the latest issue of Shadcn Weekly",
      ],
      type: "application/mcp-server-card+json",
      url: url(ROUTES.MCP_SERVER_CARD),
    },
    {
      description: SKILL_DESCRIPTION,
      displayName: `${SITE.NAME} skill`,
      identifier: `urn:air:${DOMAIN}:${SKILL_NAME}:skill`,
      representativeQueries: [
        "what's new in shadcn/ui this week",
        "recommend a shadcn/ui theme or registry",
      ],
      type: "application/agent-skills+md",
      url: url(ROUTES.AGENT_SKILL),
    },
    {
      description: "Public read-only endpoints for issues, tools and feeds.",
      displayName: `${SITE.NAME} content API`,
      identifier: `urn:air:${DOMAIN}:content:openapi`,
      representativeQueries: [
        "get Shadcn Weekly issues as a JSON feed",
        "download a Shadcn Weekly issue as Markdown",
      ],
      type: "application/openapi+json",
      url: url(ROUTES.OPENAPI),
    },
  ],
  host: {
    displayName: SITE.NAME,
    documentationUrl: url(ROUTES.LLMS),
    identifier: DOMAIN,
    logoUrl: url(ROUTES.FAVICON),
  },
  specVersion: "0.9",
});

const markdownOperation = (operationId: string, summary: string) => ({
  operationId,
  responses: {
    200: {
      content: { "text/markdown": { schema: { type: "string" } } },
      description: "Markdown document",
    },
  },
  summary,
});

export const openApi = () => ({
  info: {
    contact: { url: url(ROUTES.CONTACT) },
    description: `Public read-only endpoints of ${SITE.NAME}. No authentication.`,
    title: `${SITE.NAME} content API`,
    version: "1.0.0",
  },
  openapi: "3.1.0",
  paths: {
    [ROUTES.JSON_FEED]: {
      get: {
        operationId: "getFeed",
        responses: {
          200: {
            content: {
              "application/json": {
                schema: {
                  properties: {
                    items: {
                      items: {
                        properties: {
                          content_html: { type: "string" },
                          date_modified: {
                            format: "date-time",
                            type: "string",
                          },
                          id: { type: "string" },
                          summary: { type: "string" },
                          title: { type: "string" },
                          url: { format: "uri", type: "string" },
                        },
                        type: "object",
                      },
                      type: "array",
                    },
                    title: { type: "string" },
                    version: { type: "string" },
                  },
                  required: ["version", "title", "items"],
                  type: "object",
                },
              },
            },
            description: "JSON Feed 1.0 document",
          },
        },
        summary: "Every issue as a JSON Feed",
      },
    },
    [`${ROUTES.ISSUES}.md`]: {
      get: markdownOperation("listIssues", "Every issue, newest first"),
    },
    [`${ROUTES.ISSUES}/{issue}.md`]: {
      get: {
        ...markdownOperation("getIssue", "Full text of one issue"),
        parameters: [
          {
            description: "Issue number",
            in: "path",
            name: "issue",
            required: true,
            schema: { minimum: 1, type: "integer" },
          },
        ],
        responses: {
          ...markdownOperation("getIssue", "").responses,
          404: { description: "No issue with this number" },
        },
      },
    },
    [`${ROUTES.TOOLS}.md`]: {
      get: markdownOperation("listTools", "Every featured tool, by category"),
    },
  },
  servers: [{ url: new URL(SITE.URL).origin }],
});
