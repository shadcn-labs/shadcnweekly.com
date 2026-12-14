import { markdownResponse } from "@usenotra/agentside/effect";

/**
 * An hour in the browser, a day at the CDN, matching the headers the CDN routes
 * set for twins served from disk.
 */
const CACHE_CONTROL = "public, max-age=3600, s-maxage=86400";

// The endpoints own no routes: the CDN serves these twins from the build output.
const CONFIG = { cacheControl: CACHE_CONTROL, routes: {} };

export const markdown = (body: string, status = 200): Response =>
  markdownResponse(body, CONFIG, status);
