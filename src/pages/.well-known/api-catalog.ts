import type { APIRoute } from "astro";

import { ROUTES } from "@/constants/routes";
import { apiCatalog, discoveryResponse } from "@/lib/agent-discovery";

export const prerender = false;

export const GET: APIRoute = () => {
  const response = discoveryResponse(apiCatalog(), "application/linkset+json");
  // RFC 9727 requires this on HEAD, which Astro answers with the GET headers.
  response.headers.set("Link", `<${ROUTES.API_CATALOG}>; rel="api-catalog"`);
  return response;
};
