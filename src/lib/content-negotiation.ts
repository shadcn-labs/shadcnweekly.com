import { negotiateFormat } from "@usenotra/agentside";

/**
 * Negotiation for the pages this site renders on demand. Prerendered pages
 * never reach it: the Agentside routes written into the Vercel build output
 * send agents to the `.md` twin from the CDN, without a function call.
 *
 * The decision comes from Agentside's `negotiateFormat`, so a request answered
 * at the origin and one answered by the CDN agree on what
 * `Accept: text/markdown` means.
 */

/** True when the `Accept` header asks for the Markdown twin. */
export const prefersMarkdown = (header: string | null): boolean =>
  negotiateFormat(header, "contains") === "markdown";

/** Adds a token to `Vary` without duplicating an existing one. */
const appendVary = (headers: Headers, token: string): void => {
  const existing = headers.get("Vary");
  if (!existing) {
    headers.set("Vary", token);
    return;
  }

  const tokens = existing.split(",").map((value) => value.trim().toLowerCase());
  if (!tokens.includes(token.toLowerCase())) {
    headers.set("Vary", `${existing}, ${token}`);
  }
};

/** Adds `Accept` to `Vary` without duplicating an existing token. */
export const appendVaryAccept = (headers: Headers): void => {
  appendVary(headers, "Accept");
};

/**
 * Adds `User-Agent` to `Vary` without duplicating an existing token. The CDN
 * routes serve twins to known AI agents by user agent, so shared caches must
 * key on it as well as `Accept`.
 */
export const appendVaryUserAgent = (headers: Headers): void => {
  appendVary(headers, "User-Agent");
};
