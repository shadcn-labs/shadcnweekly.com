import type { APIRoute } from "astro";
import { z } from "zod";

export const prerender = false;

const KIT_API = "https://api.kit.com/v4";
const KIT_TIMEOUT_MS = 10_000;
const MAX_BODY_BYTES = 10_000;
const MAX_REFERRER_LENGTH = 1000;
const SOURCE_PATTERN = /^[a-z0-9][a-z0-9-]{0,49}$/u;

const SUBSCRIBE_ALLOWED_ORIGINS = import.meta.env.SUBSCRIBE_ALLOWED_ORIGINS as
  | string
  | undefined;

/** Lab sites come from `SUBSCRIBE_ALLOWED_ORIGINS` (comma-separated). */
const allowedOrigins = new Set<string>([
  "https://shadcnweekly.com",
  "https://www.shadcnweekly.com",
  "http://localhost:3000",
  "http://localhost:4321",
  ...(SUBSCRIBE_ALLOWED_ORIGINS ?? "").split(",").flatMap((origin) => {
    const trimmed = origin.trim();
    return trimmed ? [trimmed] : [];
  }),
]);

type KitState = "active" | "bounced" | "cancelled" | "complained" | "inactive";

interface KitSubscribersResponse {
  subscribers?: { state: KitState }[];
}

interface KitErrorPayload {
  errors?: string[];
}

class KitError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "KitError";
    this.status = status;
  }
}

/**
 * Optional attribution never blocks a signup: non-strings become undefined
 * here, and invalid strings are dropped in buildReferrer.
 */
const attribution = z
  .unknown()
  .transform((value) => (typeof value === "string" ? value : undefined))
  .optional();

const INVALID_EMAIL = { error: "Enter a valid email address" };

const subscribeSchema = z.object({
  email: z
    .string(INVALID_EMAIL)
    .trim()
    .max(254, INVALID_EMAIL)
    .pipe(z.email(INVALID_EMAIL)),
  page: attribution,
  referrer: attribution,
  source: attribution,
  website: z.string().max(200).optional(),
});

const corsHeaders = (origin: string | null) => {
  const headers = new Headers({ "Cache-Control": "no-store" });

  if (origin && allowedOrigins.has(origin)) {
    headers.set("Access-Control-Allow-Origin", origin);
    headers.set("Access-Control-Allow-Methods", "POST, OPTIONS");
    headers.set("Access-Control-Allow-Headers", "Content-Type");
    headers.set("Access-Control-Max-Age", "86400");
    headers.set("Vary", "Origin");
  }

  return headers;
};

const reply = (
  status: number,
  message: string,
  origin: string | null,
  extra?: Record<string, string>
) => {
  const headers = corsHeaders(origin);
  headers.set("Content-Type", "application/json");

  for (const [key, value] of Object.entries(extra ?? {})) {
    headers.set(key, value);
  }

  return Response.json({ message }, { headers, status });
};

/** Compares hosts without the www prefix so the apex and www both work. */
const normalizeHost = (host: string) => host.replace(/^www\./u, "");

const sameSiteReferrer = (value: string | undefined, requestUrl: string) => {
  if (!value || value.length > MAX_REFERRER_LENGTH) {
    return null;
  }

  try {
    const referrer = new URL(value);
    const request = new URL(requestUrl);
    return normalizeHost(referrer.host) === normalizeHost(request.host)
      ? value
      : null;
  } catch {
    return null;
  }
};

/**
 * Kit stores a single referrer URL and parses its UTM params into subscriber
 * attribution. Same-site referrers (the shadcnweekly form) are kept as-is;
 * lab signups become a shadcnweekly URL tagged with the project name.
 */
const buildReferrer = (input: {
  page?: string;
  referrer?: string;
  requestUrl: string;
  source?: string;
}) => {
  const sameSite = sameSiteReferrer(input.referrer, input.requestUrl);

  if (sameSite) {
    return sameSite;
  }

  // Any project slug is accepted; a malformed one just skips attribution.
  if (!input.source || !SOURCE_PATTERN.test(input.source)) {
    return null;
  }

  const url = new URL(new URL(input.requestUrl).origin);
  url.searchParams.set("utm_source", input.source);
  url.searchParams.set("utm_medium", "subscribe_prompt");
  url.searchParams.set("utm_campaign", "shadcn_weekly");

  // Keep only path-like values; anything else is dropped, not rejected.
  if (input.page?.startsWith("/") && !input.page.startsWith("//")) {
    url.searchParams.set("utm_content", input.page.slice(0, 200));
  }

  return url.toString();
};

const kit = async <T>(path: string, init: RequestInit = {}): Promise<T> => {
  const apiKey = import.meta.env.KIT_API_KEY as string | undefined;

  if (!apiKey) {
    throw new KitError("KIT_API_KEY is not configured", 500);
  }

  const response = await fetch(`${KIT_API}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      "X-Kit-Api-Key": apiKey,
    },
    signal: AbortSignal.timeout(KIT_TIMEOUT_MS),
  });
  const text = await response.text();
  let data: unknown = {};

  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = {};
    }
  }

  if (!response.ok) {
    const { errors } = data as KitErrorPayload;
    throw new KitError(
      errors?.[0] ?? `Kit request failed (${response.status})`,
      response.status
    );
  }

  return data as T;
};

const getSubscriberState = async (email: string) => {
  const data = await kit<KitSubscribersResponse>(
    `/subscribers?email_address=${encodeURIComponent(email)}&status=all&slim=true`
  );

  return data.subscribers?.[0]?.state ?? null;
};

const kitFormId = () => {
  const formId = import.meta.env.KIT_FORM_ID as string | undefined;

  if (!formId) {
    throw new KitError("KIT_FORM_ID is not configured", 500);
  }

  return formId;
};

const addToForm = (email: string, referrer: string | null) =>
  kit(`/forms/${kitFormId()}/subscribers`, {
    body: JSON.stringify({
      email_address: email,
      ...(referrer ? { referrer } : {}),
    }),
    method: "POST",
  });

/**
 * Creates the subscriber as inactive so Kit sends its double opt-in email,
 * then adds it to the shared Shadcn Weekly form for attribution.
 */
const subscribeToKit = async (email: string, referrer: string | null) => {
  const state = await getSubscriberState(email);

  if (state === "active") {
    return "active" as const;
  }

  if (state === "inactive") {
    await addToForm(email, referrer);
    return "inactive" as const;
  }

  await kit("/subscribers", {
    body: JSON.stringify({ email_address: email, state: "inactive" }),
    method: "POST",
  });
  await addToForm(email, referrer);

  return "subscribed" as const;
};

const CONFIRMATION_MESSAGE =
  "Thanks! Please check your email to confirm your subscription.";

// oxlint-disable-next-line sonarjs/function-name
export const OPTIONS: APIRoute = ({ request }) => {
  const origin = request.headers.get("origin");

  if (origin && !allowedOrigins.has(origin)) {
    return new Response(null, { status: 403 });
  }

  return new Response(null, { headers: corsHeaders(origin), status: 204 });
};

// oxlint-disable-next-line sonarjs/function-name
export const POST: APIRoute = async ({ request }) => {
  const origin = request.headers.get("origin");

  if (origin && !allowedOrigins.has(origin)) {
    return reply(403, "This origin is not allowed to subscribe.", origin);
  }

  let raw: string;
  try {
    raw = await request.text();
  } catch {
    return reply(400, "Send a JSON body with an email address.", origin);
  }

  if (new TextEncoder().encode(raw).byteLength > MAX_BODY_BYTES) {
    return reply(413, "Request body is too large.", origin);
  }

  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return reply(400, "Send a JSON body with an email address.", origin);
  }

  const parsed = subscribeSchema.safeParse(body);

  if (!parsed.success) {
    return reply(
      400,
      parsed.error.issues[0]?.message ?? "Enter a valid email address.",
      origin
    );
  }

  const { email, page, referrer, source, website } = parsed.data;

  // Honeypot: pretend it worked so bots do not learn to skip the field.
  if (website) {
    return reply(200, CONFIRMATION_MESSAGE, origin);
  }

  const attributionReferrer = buildReferrer({
    page,
    referrer,
    requestUrl: request.url,
    source,
  });

  try {
    const status = await subscribeToKit(email, attributionReferrer);

    switch (status) {
      case "active": {
        return reply(
          409,
          "You're already subscribed. See you on Monday!",
          origin
        );
      }
      case "inactive": {
        return reply(
          409,
          "You've already signed up. Check your inbox (and spam folder) for the confirmation email.",
          origin
        );
      }
      default: {
        return reply(200, CONFIRMATION_MESSAGE, origin);
      }
    }
  } catch (error) {
    if (error instanceof KitError) {
      if (error.status === 429) {
        return reply(
          429,
          "We're getting a lot of signups right now. Please try again in a minute.",
          origin,
          { "Retry-After": "60" }
        );
      }

      // Every other Kit failure (5xx, rejected API key, invalid form config)
      // is a service problem, not a visitor-validation problem: log it and
      // return the temporary-unavailability response instead of upstream text.
      console.error(`[subscribe] Kit ${error.status}: ${error.message}`);
      return reply(
        500,
        "Subscriptions are temporarily unavailable. Please try again later.",
        origin
      );
    }

    console.error("[subscribe] Unexpected error", error);
    return reply(500, "Something went wrong. Please try again.", origin);
  }
};
