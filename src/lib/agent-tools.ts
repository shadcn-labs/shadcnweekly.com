import { getCollection } from "astro:content";
import { z } from "zod";

import { ROUTES } from "@/constants/routes";
import { SITE } from "@/constants/site";
import { TOOL_CATEGORIES } from "@/constants/tools";
import { issueMarkdown } from "@/lib/issue-markdown";

const DEFAULT_LIMIT = 10;
const MAX_LIMIT = 50;

const limit = z
  .number()
  .int()
  .min(1)
  .max(MAX_LIMIT)
  .default(DEFAULT_LIMIT)
  .describe("Maximum number of results.");

const issueUrl = (id: string) =>
  new URL(`${ROUTES.ISSUES}/${id}`, SITE.URL).href;

const getIssues = async () => {
  const issues = await getCollection("archive");
  return issues.toSorted((a, b) => b.data.issue - a.data.issue);
};

/** True when every word of the query appears in the text. */
const matches = (text: string, query = "") => {
  const haystack = text.toLowerCase();
  return query
    .toLowerCase()
    .split(/\s+/u)
    .every((word) => haystack.includes(word));
};

const searchToolsInput = z.object({
  category: z
    .enum(TOOL_CATEGORIES)
    .optional()
    .describe("Only return tools in this category."),
  limit,
  query: z
    .string()
    .max(200)
    .optional()
    .describe("Words to match in the tool name and description."),
});

const searchToolsOutput = z.object({
  tools: z.array(
    z.object({
      category: z.enum(TOOL_CATEGORIES),
      description: z.string(),
      issue: z.number(),
      title: z.string(),
      url: z.string(),
    })
  ),
  total: z.number(),
});

const listIssuesInput = z.object({
  limit,
  query: z
    .string()
    .max(200)
    .optional()
    .describe("Words to match in the issue title, description and content."),
});

const listIssuesOutput = z.object({
  issues: z.array(
    z.object({
      date: z.string(),
      description: z.string(),
      issue: z.number(),
      title: z.string(),
      url: z.string(),
    })
  ),
  total: z.number(),
});

const getIssueInput = z.object({
  issue: z
    .number()
    .int()
    .positive()
    .optional()
    .describe("Issue number. Omit it for the latest issue."),
});

const getIssueOutput = z.object({
  issue: z.number(),
  markdown: z.string(),
  url: z.string(),
});

export const AGENT_TOOLS = {
  get_issue: {
    description: `Read one ${SITE.NAME} issue as Markdown. Returns the latest issue unless a number is given.`,
    inputSchema: getIssueInput,
    outputSchema: getIssueOutput,
    title: "Get an issue",
  },
  list_issues: {
    description: `List or search ${SITE.NAME} newsletter issues, newest first.`,
    inputSchema: listIssuesInput,
    outputSchema: listIssuesOutput,
    title: "List issues",
  },
  search_tools: {
    description:
      "Search the directory of shadcn/ui tools, libraries, registries and themes featured in the newsletter.",
    inputSchema: searchToolsInput,
    outputSchema: searchToolsOutput,
    title: "Search shadcn/ui tools",
  },
};

export const searchTools = async (
  input: z.output<typeof searchToolsInput>
): Promise<z.output<typeof searchToolsOutput>> => {
  const collection = await getCollection("tools");
  const found = collection
    .filter(
      ({ data }) =>
        (!input.category || data.category === input.category) &&
        matches(`${data.title} ${data.description}`, input.query)
    )
    .toSorted(
      (a, b) =>
        b.data.issue - a.data.issue || a.data.title.localeCompare(b.data.title)
    );

  return {
    tools: found
      .slice(0, input.limit)
      .map(({ data: { category, description, issue, title, url } }) => ({
        category,
        description,
        issue,
        title,
        url,
      })),
    total: found.length,
  };
};

export const listIssues = async (
  input: z.output<typeof listIssuesInput>
): Promise<z.output<typeof listIssuesOutput>> => {
  const issues = await getIssues();
  const found = issues.filter((issue) =>
    matches(
      `${issue.data.title} ${issue.data.description} ${issue.body ?? ""}`,
      input.query
    )
  );

  return {
    issues: found.slice(0, input.limit).map((issue) => ({
      date: issue.data.date.toISOString().slice(0, 10),
      description: issue.data.description,
      issue: issue.data.issue,
      title: issue.data.title,
      url: issueUrl(issue.id),
    })),
    total: found.length,
  };
};

export const getIssue = async (
  input: z.output<typeof getIssueInput>
): Promise<z.output<typeof getIssueOutput>> => {
  const issues = await getIssues();
  const issue = input.issue
    ? issues.find((entry) => entry.data.issue === input.issue)
    : issues[0];

  if (!issue) {
    throw new Error(`Issue #${input.issue ?? "latest"} was not found.`);
  }

  return {
    issue: issue.data.issue,
    markdown: issueMarkdown(issue),
    url: issueUrl(issue.id),
  };
};
