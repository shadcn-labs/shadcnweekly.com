import { markdownResponse } from "@usenotra/agentside/effect";

/**
 * Cache policy for every Markdown twin: an hour in the browser, a day at the
 * CDN. The CDN routes set the same headers for twins served from disk, so a
 * request answered by an endpoint and one answered by the CDN agree.
 */
const CACHE_CONTROL = "public, max-age=3600, s-maxage=86400";

/**
 * Agentside reads the response headers it needs from the config, and the
 * endpoints own no routes: the CDN serves these twins from the build output.
 */
const CONFIG = { cacheControl: CACHE_CONTROL, routes: {} };

/**
 * Builds the `text/markdown` response for a twin, with the negotiation headers
 * Agentside uses everywhere: `Content-Type`, `X-Markdown-Tokens`, `Vary`,
 * `Cache-Control` and `X-Robots-Tag`.
 */
export const markdown = (body: string, status = 200): Response =>
  markdownResponse(body, CONFIG, status);
