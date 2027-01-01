# Development

## Project Structure

```
src/
├── components/
│   ├── ui/              # shadcn/ui components
│   ├── head.astro       # HTML head: meta, OG/Twitter, icons, site-wide JSON-LD
│   ├── site-header.astro # Navigation bar
│   ├── site-footer.astro # Footer
│   ├── subscribe-form.astro # Subscribe form
│   ├── sponsor-modal.tsx # Sponsor booking modal
│   └── tool-card.astro  # Tool card component
├── content/
│   └── archive/         # MDX newsletter issues
├── layouts/
│   └── site.astro       # Base layout
├── lib/
│   ├── constants.ts     # Site-wide constants
│   └── utils.ts         # Utility functions
├── seo/
│   ├── json-ld.ts       # Structured data builders (WebSite, Organization, breadcrumbs, issues)
│   └── json-ld.astro    # Renders one JSON-LD object; pass page-level ones with slot="head"
└── pages/
    ├── index.astro      # Home page
    ├── issues.astro     # Issue archive
    ├── issues/[...slug].astro # Individual issue
    ├── tools.astro      # Tools page
    ├── sponsor.astro    # Sponsor page
    ├── contact.astro    # Contact page
    ├── privacy.astro    # Privacy policy
    ├── 404.astro        # Not found page
    ├── robots.txt.ts    # robots.txt (sitemap URL from SITE.URL)
    ├── llms.txt.ts      # llms.txt index of pages and issues
    ├── site.webmanifest.ts # Web app manifest
    └── api/
        └── subscribe.json.ts # Subscribe API
```

## Getting Started

```bash
# Install dependencies
pnpm install

# Start dev server
pnpm dev

# Build for production
pnpm build

# Preview production build
pnpm preview
```

## Requirements

- Node.js >= 22.12.0
- pnpm

## Scripts

| Script | Description |
| --- | --- |
| `pnpm dev` | Start development server |
| `pnpm build` | Build for production |
| `pnpm preview` | Preview production build |
| `pnpm typecheck` | Run type checking |
| `pnpm fix` | Lint and fix code |
| `pnpm check` | Lint code |
| `pnpm newsletter:draft` | Collect sources and write the next issue (`--dry-run` prints candidates only) |
| `pnpm newsletter:send <n>` | Schedule issue `<n>` as a Kit broadcast |
| `pnpm newsletter:preview [n]` | Render issue `<n>` (default: latest) as the subscriber email and print the HTML file path |

## Agent twins

Every page has a Markdown twin at `<page>.md`, built by the `src/pages/**/*.md.ts` endpoints with the same copy as the HTML page. [Agentside](https://useagentside.com/docs) decides who gets it.

- `scripts/agentside.mjs` runs after `astro build` and writes Vercel routes into `.vercel/output/config.json` for every `.md` file in the build output, plus `/sponsor`, which is rendered on demand. Vercel then answers `Accept: text/markdown` and known AI agents with the twin from the CDN: no edge middleware, no function invocation.
- The routes set `Content-Type`, `Vary: Accept, User-Agent` and `Link` on the response, and add a `rel="alternate"` link to the HTML page.
- `src/lib/markdown-response.ts` builds the same headers for twins rendered on demand, and `src/lib/content-negotiation.ts` keeps the pages that still negotiate at runtime (`/`, the 404) on the same rule as the CDN.
- The script also writes `llms-full.txt`, every twin in one file, next to the curated `llms.txt`.

A new `.md.ts` endpoint is routed automatically: the script reads the build output rather than a hand-kept list.

## Agent discovery

| Path | Purpose |
| --- | --- |
| `/mcp` | Stateless, read-only MCP server (Streamable HTTP) |
| `/mcp/server-card` | MCP Server Card |
| `/.well-known/ai-catalog.json` | Lists the MCP server, the skill and the OpenAPI description |
| `/.well-known/api-catalog` | API catalog (RFC 9727) pointing at `/openapi.json` |
| `/.well-known/agent-skills/index.json` | Skill index; the digest is computed from the served `SKILL.md` |

Tools are defined once in `src/lib/agent-tools.ts`. The MCP server registers them, and `src/components/web-mcp.astro` exposes the same tools to in-browser agents (WebMCP), running them through `/mcp`.

These endpoints render on demand because Vercel serves prerendered files without the headers set in code, and the specs require particular content types and CORS headers. A prerendered `SKILL.md` would also be picked up as an agent twin.

## Newsletter Automation

`.github/workflows/newsletter-draft.yml` opens a PR with the next issue every Monday morning IST; merging it sends the email. GitHub defers this repo's scheduled runs by about 10-14 hours, so the crons are Sunday 16:00 and 20:00 UTC (21:30 and 01:30 IST). Runs that still land on a Sunday are dated the following Monday.

1. **Collect** (`scripts/newsletter/collect.ts`) items since the last issue (max 7 days): X via FxTwitter search, new entries in the official shadcn/ui registry directory, new awesome-shadcn-ui rows, TinyFish web search (Firecrawl fallback), Hacker News and new GitHub repos. Already-published URLs are dropped; a failing source is skipped with a warning.
2. **Draft** (`scripts/newsletter/draft.ts`) with Gemini (free tier). The model references collected items by id, so every link comes from a source. Output is validated, rendered to `src/content/archive/<n>.mdx` in the standard layout, and new projects are added to `src/content/tools/` with a `category` from `TOOL_CATEGORIES` (`src/constants/tools.ts`), which drives the filter pills on `/tools`. Updates to tools already listed add nothing: the model gets the tools list and marks matches (`existingTool`), and a project whose name or URL matches a listed tool is skipped too. Sponsors come from `src/data/sponsor-bookings.json` for the issue's week: the primary booking (or `HOUSE_SPONSOR` when none) gets "Together with" plus the first sponsor block; a secondary booking adds a block after the projects section.
3. **Validate** with `pnpm build`.
4. **Open PR** from branch `newsletter/issue-<n>`. Vercel deploys a Preview for review; edit content in the PR as needed. If a previous newsletter PR is still open, drafting is skipped until it is merged or closed.
5. **Send on merge** (`.github/workflows/newsletter-send.yml`, `scripts/newsletter/send.ts`): when a push to `main` adds an archive issue, wait for `/issues/<n>` to be live, then schedule a Kit broadcast (all subscribers, 5 minutes out). Editing an existing issue never resends it; a broadcast with the same subject is never created twice. Resend manually via "Run workflow" with the issue number.

Required repository secrets: `TINYFISH_API_KEY`, `KIT_API_KEY`, and at least one of `GEMINI_API_KEY` or `OPENROUTER_API_KEY` for drafting. Set both model keys to enable cross-provider fallback. Optional: `FIRECRAWL_API_KEY` (search fallback). Run manually from the Actions tab via "Run workflow". Failed runs email the repository owner.

Drafting uses Vercel AI SDK (`ai`, `@ai-sdk/google`, `@openrouter/ai-sdk-provider`) directly against the provider APIs, not Vercel AI Gateway. `generateText` with `Output.object({ schema: draftSchema })` generates and validates the newsletter; SDK retries are disabled (`maxRetries: 0`) so the outer fallback loop owns the request budget. Gemini's free tier must remain enabled for zero-cost use; all configured OpenRouter models are free. Models are tried in order: Gemini 3.8 Flash, Gemini 2.5 Flash Lite, then OpenRouter's preferred large-context free models still in its catalog, followed by `openrouter/free`. Retryable API failures and timeouts get one delayed retry (at least 90 s, respecting numeric or HTTP-date `Retry-After` up to five minutes), then the next route takes over. Invalid output is retried with validation feedback. Duplicate/link checks and manual PR review still run after SDK validation. Free-tier availability is not guaranteed.

Tool descriptions are public copy, not serialized draft metadata. After SDK schema validation, the generator rejects descriptions containing internal field names (`existingTool`, `newRelease`, `toolDescription`) and requests a corrected answer through the existing bounded retry loop. Repeatedly contaminated output fails drafting before any issue or tool files are written; the generator never silently strips it.

### Email design

Emails mirror the issue page design. `scripts/newsletter/email.ts` renders the issue content with inline styles; `scripts/newsletter/kit-template.html` is the outer frame (with Kit's required `{{ message_content }}`, `{{ unsubscribe_url }}` and `{{ address }}`). One-time setup in Kit: Email Templates → New Email Template → Create HTML Template, paste `kit-template.html`, name it exactly `Shadcn Weekly`, save. `newsletter:send` picks that template by name (falls back to the account default with a warning). Re-paste the file into Kit whenever it changes.

The double opt-in confirmation email is edited in Kit (form → Settings → Confirmation email → Edit Email Contents) and uses the account default template. `scripts/newsletter/confirmation-email.html` holds its body as two HTML blocks placed around Kit's own confirmation button (which must stay, since it confirms the subscriber); setup steps are in the file. Set the editor's From address to "Aniket from Shadcn Weekly".

## Sponsorships

`/sponsor` sells the five offers in `src/constants/sponsor.ts` through [Dodo Payments](https://dodopayments.com). Each offer books one or more placements (`placements`); the `combo` offer books the 1st and 2nd sponsor slots in the same issue, and the booking modal upsells it from the single-issue 1st/2nd offers.

1. The booking modal collects details, placement and issue week(s); only weeks at least 3 days out and open in every placement of the offer are offered (`availableWeeks` in `src/constants/sponsor-bookings.ts`).
2. `POST /api/sponsor/checkout` re-validates, re-checks availability and creates a Dodo checkout session carrying the booking as metadata (`placement` is comma-separated for multi-placement offers).
3. Dodo calls `POST /api/sponsor/webhook` (Standard Webhooks signature verified). A `payment.succeeded` sponsor payment opens a PR on branch `sponsor/<payment_id>` adding one booking per placement to `src/data/sponsor-bookings.json`, flagging any week conflicts. Retries are idempotent.
4. Review and merge the PR; issues drafted for those weeks include the sponsor. Buyer emails are never committed: look up the payment ID in Dodo.

Bookings made outside Dodo can be added to `src/data/sponsor-bookings.json` by hand; the build validates the file.

Placement previews: `/issues/<n>?sponsor=primary,secondary` scrolls to and highlights those slots, inserting a sample block where an issue has no 2nd sponsor (`src/lib/sponsor-preview.ts`). The /sponsor page links there ("Live preview") and shows screenshots of it (light and dark, 1280px WebP) from the team's Vercel Blob store `aniket508-projects` under `shadcnweekly/sponsor/` (`SLOT_PREVIEWS` in `src/pages/sponsor.astro`). To refresh them, recapture from `/issues/1?sponsor=primary,secondary` and upload with `BLOB_READ_WRITE_TOKEN=… vercel blob put <file> --pathname shadcnweekly/sponsor/<name>.webp`. The files are served with a one-year `Cache-Control`, so upload changed screenshots under new names and update the stems rather than overwriting.

Vercel environment variables (redeploy after changing them):

| Variable | Value |
| --- | --- |
| `DODO_PAYMENTS_API_KEY` | Dodo API key |
| `DODO_PAYMENTS_ENVIRONMENT` | `test_mode` (default) or `live_mode` |
| `DODO_PAYMENTS_WEBHOOK_KEY` | Signing secret of the webhook endpoint `https://www.shadcnweekly.com/api/sponsor/webhook` (event `payment.succeeded`) |
| `DODO_PRODUCT_PRIMARY`, `DODO_PRODUCT_PRIMARY_BUNDLE`, `DODO_PRODUCT_SECONDARY`, `DODO_PRODUCT_SECONDARY_BUNDLE`, `DODO_PRODUCT_COMBO` | Dodo product IDs (one-time price matching the page) |
| `GITHUB_BOOKINGS_TOKEN` | Fine-grained token for this repo with Contents and Pull requests read/write |
| `BOOKINGS_BASE_BRANCH` | Optional target branch for booking PRs (default `main`) |

## Contact form

`/contact` posts to `POST /api/contact.json`, which emails the inbox through Gmail SMTP with the visitor as `Reply-To`. Vercel environment variables (redeploy after changing them):

| Variable | Value |
| --- | --- |
| `GMAIL_USER` | Gmail address that sends the messages |
| `GMAIL_APP_PASSWORD` | [App password](https://myaccount.google.com/apppasswords) for that account (needs 2-step verification) |
| `CONTACT_EMAIL_TO` | Optional inbox for the messages (default `GMAIL_USER`) |
