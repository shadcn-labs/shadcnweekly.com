import { readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { KNOWN_AGENTS } from "@usenotra/agentside";
import { llmsFullTxt, vercelRoutes } from "@usenotra/agentside/build";

/**
 * Hands the pre-built Markdown twins to Agentside after `astro build`.
 *
 * Agentside writes routes into `.vercel/output/config.json`, the Build Output
 * API, in front of `{"handle": "filesystem"}`. Vercel then answers an agent
 * with the `.md` file from the CDN, so no edge middleware and no function runs
 * for a twin: `/about` with `Accept: text/markdown` is a cacheable static
 * response, not a request that has to negotiate anywhere.
 *
 * This runs once per build. `astro build` writes `config.json` from scratch, so
 * the routes are never inserted twice.
 */

const outputDir = fileURLToPath(new URL("../.vercel/output", import.meta.url));
const staticDir = path.join(outputDir, "static");
const configFile = path.join(outputDir, "config.json");

/**
 * Twins rendered on demand, so no `.md` file exists at build time. The rewrite
 * still applies: Vercel falls through to the endpoint, which answers with the
 * headers the CDN route would have set.
 */
const ON_DEMAND_TWINS = ["/sponsor"];

/**
 * Vercel rejects a route whose `has` value is longer than 4096 characters, and
 * Agentside matches every known agent with one user-agent regex. That regex is
 * far longer than the limit, so the agents are split into groups and each group
 * gets its own pair of routes. `CONDITION_BUDGET` keeps a margin under the
 * hard limit.
 */
const MAX_CONDITION_LENGTH = 4096;
const CONDITION_BUDGET = 3500;

const siteUrl =
  process.env.SITE_URL ??
  (process.env.VERCEL_PROJECT_PRODUCTION_URL
    ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
    : "https://shadcnweekly.com");

const pagePathOf = (file) => {
  const twin = file.slice(0, -".md".length).split(path.sep).join("/");
  const page = twin === "index" ? "" : twin.replace(/\/index$/u, "");
  return `/${page}`.replace(/\/+$/u, "") || "/";
};

const findTwins = async () => {
  const entries = await readdir(staticDir, { recursive: true });
  return entries
    .filter((entry) => entry.endsWith(".md"))
    .map((file) => ({ file, path: pagePathOf(file) }))
    .toSorted((left, right) => {
      if (left.path === "/") {
        return -1;
      }
      if (right.path === "/") {
        return 1;
      }
      return left.path.localeCompare(right.path);
    });
};

const titleOf = (markdown) =>
  /^#\s+(?<title>.+)$/mu.exec(markdown)?.groups?.title.trim() ?? "";

const agentNames = KNOWN_AGENTS.map((agent) => agent.name);

/** The user-agent rewrites for one group of agents, without the shared routes. */
const userAgentRoutes = (paths, agents) =>
  vercelRoutes(paths, {
    agents: {
      exclude: agentNames.filter((name) => !agents.includes(name)),
    },
    llms: true,
    siteUrl,
  }).routes.filter((route) =>
    route.has?.some((condition) => condition.key === "user-agent")
  );

/** The longest `has` value in a set of routes, so the caller can size a group. */
const longestCondition = (routes) =>
  Math.max(
    0,
    ...routes.flatMap((route) =>
      (route.has ?? []).map((condition) =>
        typeof condition.value === "string" ? condition.value.length : 0
      )
    )
  );

/**
 * Splits the agents into the fewest groups whose user-agent regexes fit in one
 * route, halving the group size until the longest regex is under budget, then
 * spreading the agents evenly so no group is a straggler.
 */
const groupAgentRoutes = (paths) => {
  let size = agentNames.length;

  for (;;) {
    const count = Math.ceil(agentNames.length / size);
    const width = Math.ceil(agentNames.length / count);
    const groups = [];
    for (let index = 0; index < agentNames.length; index += width) {
      groups.push(agentNames.slice(index, index + width));
    }

    const built = groups.map((agents) => userAgentRoutes(paths, agents));
    if (built.every((routes) => longestCondition(routes) <= CONDITION_BUDGET)) {
      return built.flat();
    }

    size = Math.max(1, width - 1);
  }
};

/**
 * The routes this script inserted last time, so a second run without a rebuild
 * replaces them instead of stacking a duplicate set in front of the filesystem
 * handler.
 */
const markerFile = path.join(path.dirname(outputDir), "agentside-routes.json");

const previousRoutes = async () => {
  try {
    const routes = JSON.parse(await readFile(markerFile, "utf-8"));
    return new Set(routes.map((route) => JSON.stringify(route)));
  } catch {
    return new Set();
  }
};

/**
 * Inserts the routes in front of the filesystem handler, the same place
 * `applyVercelBuildOutput` uses. The routes are written by hand because the
 * agent list needs more than one route, and the helper inserts its own set.
 */
const insertRoutes = async (routes) => {
  const config = JSON.parse(await readFile(configFile, "utf-8"));
  const inserted = await previousRoutes();
  const existing = (config.routes ?? []).filter(
    (route) => !inserted.has(JSON.stringify(route))
  );
  const filesystem = existing.findIndex(
    (route) => route.handle === "filesystem"
  );
  const at = filesystem === -1 ? 0 : filesystem;

  const tooLong = routes.filter(
    (route) => longestCondition([route]) > MAX_CONDITION_LENGTH
  );
  if (tooLong.length > 0) {
    throw new Error(
      `agentside: ${tooLong.length} routes exceed Vercel's ${MAX_CONDITION_LENGTH}-character condition limit`
    );
  }

  await writeFile(
    configFile,
    `${JSON.stringify(
      {
        ...config,
        routes: [...existing.slice(0, at), ...routes, ...existing.slice(at)],
      },
      null,
      2
    )}\n`
  );
  await writeFile(markerFile, `${JSON.stringify(routes, null, 2)}\n`);
};

const twins = await findTwins();
const paths = [...twins.map((twin) => twin.path), ...ON_DEMAND_TWINS];

const pages = await Promise.all(
  twins.map(async (twin) => {
    const markdown = await readFile(path.join(staticDir, twin.file), "utf-8");
    return { markdown, path: twin.path, title: titleOf(markdown) };
  })
);

await writeFile(
  path.join(staticDir, "llms-full.txt"),
  llmsFullTxt(pages, { siteUrl })
);

const routes = [
  ...vercelRoutes(paths, { agents: false, llms: true, siteUrl }).routes,
  ...groupAgentRoutes(paths),
];

await insertRoutes(routes);

console.log(
  `agentside: routed ${paths.length} twins in ${routes.length} routes and wrote llms-full.txt`
);
