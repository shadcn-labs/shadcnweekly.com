import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { describe, it } from "node:test";

const root = path.join(import.meta.dirname, "..");
const outputDir = path.join(root, ".vercel/output");
const staticDir = path.join(outputDir, "static");
const configPath = path.join(outputDir, "config.json");
const built = existsSync(configPath) && existsSync(staticDir);

const suite = built ? describe : describe.skip;

const MARKDOWN = /^text\/markdown/iu;
const MARKDOWN_ACCEPT = "text/markdown";
const BROWSER_ACCEPT = "text/html,application/xhtml+xml,*/*;q=0.8";
const BROWSER_AGENT =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36";
const GPTBOT =
  "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; GPTBot/1.2; +https://openai.com/gptbot";
const CLAUDEBOT =
  "Mozilla/5.0 (compatible; ClaudeBot/1.0; +claudebot@anthropic.com)";
const PERPLEXITYBOT =
  "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; PerplexityBot/1.0; +https://perplexity.ai/perplexitybot)";
const CCBOT = "CCBot/2.0 (https://commoncrawl.org/faq/)";

/** Vercel rejects a route whose `has` value runs past this length. */
const MAX_CONDITION_LENGTH = 4096;

const config = built
  ? JSON.parse(await readFile(configPath, "utf-8"))
  : { routes: [] };

const routes = config.routes ?? [];

const staticEntries = built
  ? await readdir(staticDir, { recursive: true })
  : [];

const staticFiles = staticEntries
  .filter((entry) => entry.endsWith(".md"))
  .map((entry) => `/${entry.split(path.sep).join("/")}`);

/** Replaces `$1`-style backreferences in a route's headers and destination. */
const fill = (value, match) =>
  value.replaceAll(
    /\$(?<index>\d)/gu,
    (_, index) => match[Number(index)] ?? ""
  );

/**
 * Vercel's header conditions take a regex without flags, so match the way the
 * platform does: case-insensitively, anywhere in the header value.
 */
const conditionsHold = (route, headers) =>
  (route.has ?? []).every((condition) =>
    new RegExp(condition.value, "iu").test(headers[condition.key] ?? "")
  ) &&
  (route.missing ?? []).every(
    (condition) =>
      !new RegExp(condition.value, "iu").test(headers[condition.key] ?? "")
  );

/**
 * Walks the built routes the way Vercel does: `src` matches the path, header
 * conditions decide, `continue` keeps walking and `dest` rewrites the path and
 * the remaining routes see the new one. `{ handle: "filesystem" }` is where a
 * file is served, which is where every twin stops.
 */
const route = (pathname, requestHeaders = {}, from = 0, inherited = {}) => {
  const headers = inherited;

  for (let index = from; index < routes.length; index += 1) {
    const entry = routes[index];

    if (entry.handle) {
      return { dest: pathname, headers, status: 200 };
    }

    const match = new RegExp(entry.src, "u").exec(pathname);
    if (!match || !conditionsHold(entry, requestHeaders)) {
      continue;
    }

    // Later routes add to the headers already collected for this request,
    // the way Vercel merges them onto the eventual response.
    for (const [name, value] of Object.entries(entry.headers ?? {})) {
      headers[name.toLowerCase()] = fill(value, match);
    }

    if (entry.status) {
      return { headers, location: headers.location, status: entry.status };
    }

    if (entry.dest) {
      return route(fill(entry.dest, match), requestHeaders, index + 1, headers);
    }
  }

  return { dest: pathname, headers, status: 200 };
};

const markdownDestOf = (page) => (page === "/" ? "/index.md" : `${page}.md`);

const pagePathsOf = () => {
  const pages = staticFiles.map(
    (file) => file.replace(/\.md$/u, "").replace(/(?:^|\/)index$/u, "") || "/"
  );
  return [...new Set(pages)].toSorted();
};

suite("agentside routes (built output)", () => {
  it("inserts the routes in front of the filesystem handler", () => {
    const filesystem = routes.findIndex(
      (entry) => entry.handle === "filesystem"
    );

    assert.ok(filesystem > 0, "expected a filesystem handler");
    assert.ok(
      routes[filesystem - 1].dest,
      "expected an Agentside rewrite right before filesystem"
    );
    assert.ok(routes[filesystem - 1].has, "expected header conditions on it");
  });

  it("serves the Markdown twin to Accept: text/markdown", () => {
    const { dest, headers } = route("/about", { accept: MARKDOWN_ACCEPT });

    assert.equal(dest, "/about.md");
    assert.match(headers["content-type"], MARKDOWN);
    assert.equal(headers["x-agentside-variant"], "control");
    assert.match(headers.link, /rel="canonical"/u);
    // On the page URL the twin is the page itself, so it stays indexable.
    assert.equal(headers["x-robots-tag"], undefined);
    assert.match(headers.vary, /accept/iu);
    assert.match(headers.vary, /user-agent/iu);
  });

  it("serves the Markdown twin to a known AI agent by user agent", () => {
    const { dest } = route("/about", {
      accept: BROWSER_ACCEPT,
      "user-agent": GPTBOT,
    });

    assert.equal(dest, "/about.md");
  });

  it("keeps every header condition under Vercel's 4096-character limit", () => {
    for (const entry of routes) {
      for (const condition of [
        ...(entry.has ?? []),
        ...(entry.missing ?? []),
      ]) {
        if (typeof condition.value !== "string") {
          continue;
        }

        assert.ok(
          condition.value.length <= MAX_CONDITION_LENGTH,
          `${entry.src} has a ${condition.value.length}-character ${condition.key} condition`
        );
      }
    }
  });

  it("matches every agent across the split user-agent routes", () => {
    // The known agents do not fit in one Vercel condition, so they are split
    // over several routes. Each of these has to reach the twin on its own.
    for (const agent of [GPTBOT, CLAUDEBOT, PERPLEXITYBOT, CCBOT]) {
      const { dest } = route("/about", {
        accept: BROWSER_ACCEPT,
        "user-agent": agent,
      });

      assert.equal(dest, "/about.md", `${agent} did not reach the twin`);
    }
  });

  it("keeps serving HTML to browsers and points them at the twin", () => {
    const { dest, headers } = route("/about", {
      accept: BROWSER_ACCEPT,
      "user-agent": BROWSER_AGENT,
    });

    assert.equal(dest, "/about");
    assert.equal(headers["content-type"], undefined);
    assert.match(
      headers.link,
      /^<\/about\.md>; rel="alternate"; type="text\/markdown"/u
    );
    assert.match(headers.link, /<\/llms\.txt>; rel="describedby"/u);
    assert.match(headers.vary, /accept/iu);
    assert.match(headers.vary, /user-agent/iu);
  });

  it("marks a direct .md request noindex and keeps its type", () => {
    const { dest, headers } = route("/about.md", {
      "user-agent": BROWSER_AGENT,
    });

    assert.equal(dest, "/about.md");
    assert.match(headers["content-type"], MARKDOWN);
    assert.equal(headers["x-robots-tag"], "noindex");
  });

  it("redirects the nested .md URL to the twin", () => {
    const { location, status } = route("/about/.md");

    assert.equal(status, 308);
    assert.equal(location, "/about.md");
  });

  it("serves the homepage twin from /index.md", () => {
    const agent = route("/", { accept: MARKDOWN_ACCEPT });

    assert.equal(agent.dest, "/index.md");
    assert.match(agent.headers["content-type"], MARKDOWN);
    assert.equal(route("/index.md").dest, "/index.md");
  });

  it("rewrites every twin to its .md file", () => {
    for (const page of pagePathsOf()) {
      const { dest } = route(page, { accept: MARKDOWN_ACCEPT });

      assert.equal(dest, markdownDestOf(page), `${page} did not reach a twin`);
    }
  });

  it("rewrites the on-demand /sponsor twin, which has no file at build time", () => {
    const { dest } = route("/sponsor", { accept: MARKDOWN_ACCEPT });

    assert.equal(dest, "/sponsor.md");
    assert.ok(
      !staticFiles.includes("/sponsor.md"),
      "sponsor should be rendered on demand"
    );
  });

  it("leaves pages without a twin on HTML", () => {
    const { dest, headers } = route("/sponsor/thanks", {
      accept: MARKDOWN_ACCEPT,
      "user-agent": GPTBOT,
    });

    assert.equal(dest, "/sponsor/thanks");
    assert.equal(headers["content-type"], undefined);
    assert.equal(headers.link, undefined);
  });

  it("writes llms-full.txt from every twin", async () => {
    const body = await readFile(path.join(staticDir, "llms-full.txt"), "utf-8");
    const sources = body.match(/^Source: \S+$/gmu) ?? [];

    assert.equal(sources.length, pagePathsOf().length);
    assert.match(body, /^Source: https?:\/\/\S+\n\n# Shadcn Weekly/u);
    assert.match(body, /\n---\n/u);
  });
});
