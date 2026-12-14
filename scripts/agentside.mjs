import { readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { applyVercelBuildOutput, llmsFullTxt } from "@usenotra/agentside/build";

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

const staticDir = fileURLToPath(
  new URL("../.vercel/output/static", import.meta.url)
);

/**
 * Twins rendered on demand, so no `.md` file exists at build time. The rewrite
 * still applies: Vercel falls through to the endpoint, which answers with the
 * headers the CDN route would have set.
 */
const ON_DEMAND_TWINS = ["/sponsor"];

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

const twins = await findTwins();
const paths = [...twins.map((twin) => twin.path), ...ON_DEMAND_TWINS];

const titleOf = (markdown) =>
  /^#\s+(?<title>.+)$/mu.exec(markdown)?.groups?.title.trim() ?? "";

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

await applyVercelBuildOutput({ llms: true, paths, siteUrl });

console.log(`agentside: routed ${paths.length} twins and wrote llms-full.txt`);
