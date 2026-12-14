import { readdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { KNOWN_AGENTS } from "@usenotra/agentside";
import { llmsFullTxt, vercelRoutes } from "@usenotra/agentside/build";

// Writes the Agentside routes into the Vercel build output after `astro build`,
// in front of `{"handle": "filesystem"}`, so the CDN answers an agent with the
// `.md` twin and no function runs. `astro build` rewrites `config.json`, so the
// routes are inserted once per build.

const outputDir = fileURLToPath(new URL("../.vercel/output", import.meta.url));
const staticDir = path.join(outputDir, "static");
const configFile = path.join(outputDir, "config.json");

// No static twin: the endpoint renders these, and Vercel routes the rewrite to
// the page, which negotiates on `Accept` at the origin.
const ON_DEMAND_TWINS = ["/sponsor"];

// Vercel's filesystem handler resolves `/` to the index.* file in the output
// root, so a root index.md would answer browsers with the Markdown twin. The
// home twin is stored as home.md and its routes point back at it.
const HOME_FILE = "index.md";
const HOME_TWIN = "home.md";
const HOME_URL = "/index.md";

// Vercel rejects a route whose `has` value passes 4096 characters, and the
// regex for all known agents is far longer, so the agents are split into groups
// with one route pair each. The budget keeps a margin under the hard limit.
const MAX_CONDITION_LENGTH = 4096;
const CONDITION_BUDGET = 3500;

const siteUrl =
  process.env.SITE_URL ??
  (process.env.VERCEL_PROJECT_PRODUCTION_URL
    ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
    : "https://shadcnweekly.com");

const pagePathOf = (file) => {
  const twin = file.slice(0, -".md".length).split(path.sep).join("/");
  if (twin === "home") {
    return "/";
  }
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

// The user-agent rewrites for one group of agents, without the shared routes.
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

const longestCondition = (routes) =>
  Math.max(
    0,
    ...routes.flatMap((route) =>
      (route.has ?? []).map((condition) =>
        typeof condition.value === "string" ? condition.value.length : 0
      )
    )
  );

// Fewest groups whose user-agent regexes fit one route, spread evenly.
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

// Routes from the last run, so a second run without a rebuild replaces them.
const markerFile = path.join(path.dirname(outputDir), "agentside-routes.json");

const previousRoutes = async () => {
  try {
    const routes = JSON.parse(await readFile(markerFile, "utf-8"));
    return new Set(routes.map((route) => JSON.stringify(route)));
  } catch {
    return new Set();
  }
};

// Routes the generated home routes at home.md, the file the twin actually has
// after the move, so `/` and `/index.md` never touch a root index.md.
const retargetHome = (routes) =>
  routes.map((route) => {
    const next = { ...route };
    if (next.dest === HOME_URL) {
      next.dest = `/${HOME_TWIN}`;
    }
    if (next.src === "^/index\\.md$" && next.continue) {
      delete next.continue;
      next.dest = `/${HOME_TWIN}`;
    }
    return next;
  });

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

await rename(path.join(staticDir, HOME_FILE), path.join(staticDir, HOME_TWIN));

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
  { headers: { Location: HOME_URL }, src: "^/home\\.md$", status: 308 },
  ...retargetHome([
    ...vercelRoutes(paths, { agents: false, llms: true, siteUrl }).routes,
    ...groupAgentRoutes(paths),
  ]),
];

await insertRoutes(routes);

console.log(
  `agentside: routed ${paths.length} twins in ${routes.length} routes and wrote llms-full.txt`
);
