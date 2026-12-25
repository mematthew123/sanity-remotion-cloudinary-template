# Configuration

## Prerequisites

- **Node 20+** and **pnpm 10+**
- A **Sanity** project + dataset, and an **Editor** API token (see [Sanity token](#sanity-token) — this is the #1 setup pitfall)
- A **Cloudinary** account (cloud name + API key + API secret)
- A **Vercel** account — **only for the hosted deployment** (and for exercising the Vercel Sandbox render path locally). Connect a [Blob store](https://vercel.com/docs/storage/vercel-blob) to the project; see [vercel-sandbox.md](./vercel-sandbox.md). **Not required to run locally** — with no `BLOB_READ_WRITE_TOKEN` set, the render route falls back to headless Chromium on your machine, so Sanity + Cloudinary alone is a complete local render loop.

## Two env prefixes (don't mix them)

Each surface reads env differently:

| Surface | Files | Prefix | How it's read |
| --- | --- | --- | --- |
| Web (Next.js) | `apps/web/.env.local` | `NEXT_PUBLIC_*` (client) + plain (server) | `process.env.*` |
| Studio (Vite) | `apps/studio/.env` | `SANITY_STUDIO_*` | `import.meta.env.*` (bundled to client) |

Only the prefixed vars reach each client bundle. A `NEXT_PUBLIC_*` var won't appear in the Studio; a `SANITY_STUDIO_*` var won't appear in the web app.

## Env reference

### `apps/web/.env.local`
| Var | Notes |
| --- | --- |
| `NEXT_PUBLIC_SANITY_PROJECT_ID` | public |
| `NEXT_PUBLIC_SANITY_DATASET` | e.g. `production`; public |
| `SANITY_API_WRITE_TOKEN` | **Editor** token — the render route creates `video` docs. Server-only. |
| `SANITY_API_READ_TOKEN` | **Viewer** (read) token — only needed for draft-mode visual editing (the `/api/draft-mode/enable` route and `lib/sanity.live.ts`). Server-only. Leave blank if you don't use Presentation/visual editing. |
| `NEXT_PUBLIC_SANITY_STUDIO_URL` | Studio origin for stega click-to-edit overlays — e.g. your deployed Studio URL. Public. Falls back to `http://localhost:3333`. |
| `VIDEO_RENDER_SECRET` | **Optional.** Server-side fallback bearer for CI/automation. The Studio's "Render" action authenticates with the editor's Sanity session instead — see [The render trigger's auth](#the-render-triggers-auth). |
| `CLOUDINARY_CLOUD_NAME` / `CLOUDINARY_API_KEY` / `CLOUDINARY_API_SECRET` | server-only |
| `NEXT_PUBLIC_SITE_URL` | canonical public origin (e.g. `https://renderonce.dev`), no trailing slash — drives OG tags, sitemap, RSS, and newsletter CTA links. Falls back to `http://localhost:3000`. |
| `RESEND_API_KEY` / `RESEND_AUDIENCE_ID` | Resend send + broadcast; server-only |
| `RESEND_FROM_EMAIL` / `RESEND_FROM_NAME` | sender identity, e.g. `hello@renderonce.dev` / `Render Once`. **The from-domain must be verified in Resend** or sends bounce / spam-folder. Also used as the podcast feed's `<itunes:owner>` / `<itunes:author>`. |
| `NEWSLETTER_SEND_SECRET` | **Optional.** Server-side fallback bearer for CI/automation, like `VIDEO_RENDER_SECRET`. The newsletter actions (preview / welcome / send) authenticate with the editor's Sanity session instead — see [The render trigger's auth](#the-render-triggers-auth). Not mirrored into the Studio. |
| `NEWSLETTER_TOKEN_SECRET` | **Required for public newsletter signup.** Signs the double-opt-in confirm links; any long random string. Falls back to `NEWSLETTER_SEND_SECRET` if unset, but keep them separate — that one can also trigger audience sends. Without either, signup returns an error. |
| `ELEVENLABS_API_KEY` / `ELEVENLABS_VOICE_ID` | only for the `article-narrated` voiceover step (paid — see [Optional / paid features](#optional--paid-features)); leave blank otherwise. Also flip `SANITY_STUDIO_ENABLE_NARRATED=true` to surface it in the Studio. |
| `BLOB_READ_WRITE_TOKEN` | Vercel Blob token for the **Sandbox** render path — auto-injected on Vercel when a Blob store is connected; for local Sandbox renders, run `cd apps/web && vercel link && vercel env pull` (from the Vercel project root). **Optional locally:** leave blank to render with headless Chromium on your machine (uploads straight to Cloudinary, no Vercel needed). See [vercel-sandbox.md](./vercel-sandbox.md). |
| `SANITY_CONTEXT_TOKEN` | **Optional (Ask page).** Organization API token with **Context → Viewer**; project tokens are rejected. Server-only. See [sanity-context.md](./sanity-context.md). |
| `SANITY_CONTEXT_ASSISTANT_URL` / `SANITY_CONTEXT_CATALOG_URL` | **Optional (Ask page).** The `site-assistant` (Knowledge Base) and `video-catalog` (dataset) MCP endpoint URLs from the Context app. |
| `AI_GATEWAY_API_KEY` | **Optional (Ask page).** `/ask` answers with Claude Haiku 4.5 through the **Vercel AI Gateway**. On Vercel it authenticates with OIDC automatically; locally the `VERCEL_OIDC_TOKEN` from `vercel env pull` works (expires after 12h — re-pull), or set this key instead. Needs paid gateway credits. `/ask` and its nav link stay hidden until the three `SANITY_CONTEXT_*` vars and a gateway credential are present (prerendered — rebuild after setting them). |
| `KV_REST_API_URL` / `KV_REST_API_TOKEN` | **Optional.** Upstash Redis REST credentials, injected when you connect Upstash from the Vercel Marketplace (`UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN` also work). Makes the rate limits in `lib/rateLimit.ts` durable across instances; without them, they fall back to in-memory limits that are per instance and reset on cold start. `/ask` allows 20 questions per IP per 10 minutes. The render route allows 10 renders per credential per 10 minutes (see [Render limits and allowed media URLs](#render-limits-and-allowed-media-urls)). Newsletter signup sends one confirmation email per address per 60 s; a skipped or failed send gives the slot back, and a limited request returns success without sending. |
| `RENDER_ALLOWED_MEDIA_HOSTS` | **Optional.** Comma-separated extra hostnames the render route accepts for image and audio URLs in `inputProps`, e.g. a Cloudinary custom delivery hostname. See [Render limits and allowed media URLs](#render-limits-and-allowed-media-urls). |
| `LOCAL_RENDER` | Optional. Set to `true` to force the local headless-Chromium render path even when `BLOB_READ_WRITE_TOKEN` is present. Otherwise the route auto-selects local rendering only when no Blob token is set. **Ignored on Vercel deployments** (those always use the Sandbox). |

### `apps/studio/.env`
| Var | Notes |
| --- | --- |
| `SANITY_STUDIO_PROJECT_ID` / `SANITY_STUDIO_DATASET` | same project/dataset |
| `SANITY_STUDIO_RENDER_API_URL` | full render URL — `http://localhost:3000/api/video/render` locally, `https://renderonce.dev/api/video/render` in production |
| `SANITY_STUDIO_NEWSLETTER_API_URL` | base origin the newsletter actions (preview / welcome-email / send) POST to — e.g. `https://renderonce.dev` in production. Falls back to `http://localhost:3000`; set it when the web app isn't on localhost. |
| `SANITY_STUDIO_PREVIEW_URL` | web app origin for the Presentation tool's live preview — e.g. your deployed site URL. Falls back to `http://localhost:3000`. |
| `SANITY_STUDIO_ENABLE_NARRATED` | set to `true` to enable the ElevenLabs-backed `article-narrated` composition; **default off**. See [Optional / paid features](#optional--paid-features). |

## Optional / paid features

Three features ship in the codebase but lean on **paid third-party plans**. They're handled so a first-run clone on free tiers never hits a confusing failure — but you'll want to know what they cost before relying on them. For the full cost picture across *every* service (including Vercel Pro and Resend), see [Plans & costs](./plans-and-costs.md).

| Feature | What it needs | First-run behaviour |
| --- | --- | --- |
| **Sanity Assist** (the "Brand AI" field menu — *Rewrite as voice*, *Generate video copy*) | Agent Actions are a **paid feature on the Sanity Growth plan and up** (~$15/seat/mo) and consume AI credits — unavailable on Free. See [assist.md](./assist.md). | **Stays visible** (it showcases Sanity). On a Free plan the action fails gracefully with a *"Brand AI needs a Sanity Growth plan"* toast instead of a raw API error. |
| **Narrated video** (`article-narrated`, the TTS reading of the post body) | **ElevenLabs** — `ELEVENLABS_API_KEY` / `ELEVENLABS_VOICE_ID` on the web app. The free API tier has **no commercial licence and forces attribution**; real use needs at least the ~$5/mo Starter plan (verify at [elevenlabs.io/pricing](https://elevenlabs.io/pricing/api)). | **Hidden by default.** Set `SANITY_STUDIO_ENABLE_NARRATED=true` in `apps/studio/.env` to surface the *Generate voiceover* + *Render narrated reading* actions and add "Article Narrated" to the video template picker. The promo/teaser render loop needs none of this. |
| **Ask page** (`/ask` — Q&A about the template from a Sanity Context Knowledge Base) | Sanity Context enabled in Labs (Knowledge Bases are **beta**), the `apps/blueprint` stack deployed, an org Context token, and **paid Vercel AI Gateway credits** (the free tier excludes Haiku 4.5). See [sanity-context.md](./sanity-context.md). | **Hidden** until `SANITY_CONTEXT_TOKEN`, both endpoint URLs, and a gateway credential (OIDC on Vercel, or `AI_GATEWAY_API_KEY`) are present. |

## The render trigger's auth

The Studio's "Render" action authenticates with the **logged-in editor's own Sanity session token** — read off the authenticated Studio client and sent as a bearer to `/api/video/render`. The route validates it server-side (`apps/web/lib/validateStudioUser.ts`) as a **member of this project with an Administrator, Editor or Developer role**; non-members and other roles (Viewer, Contributor) get a 401. Projects with custom roles can add them to `TRIGGER_ROLES` in that file. Nothing render-related is bundled into the Studio's client JS, and the write-capable `SANITY_API_WRITE_TOKEN` stays on the server.

The **newsletter actions** (preview / welcome-email / send) use the exact same model — the editor's session token, validated by `authorizeStudioRequest`. The two read-only preview routes are `fetch()`ed with the token in an `Authorization` header and rendered into the dialog iframe via `srcDoc`, so the token never travels in a URL query string. `SANITY_STUDIO_NEWSLETTER_SECRET` is gone; nothing newsletter-related ships in the client JS.

`VIDEO_RENDER_SECRET` and `NEWSLETTER_SEND_SECRET` (web app) are **optional** and accepted **server-side only** as static fallbacks for CI/automation that POSTs without a Sanity session. Invent any long random string if you need them; leave them unset otherwise. They are never shipped to the browser. The example file's placeholder value `your_long_random_secret` is never accepted as a secret.

The Studio config sets `auth: {loginMethod: 'token'}` so the session token is stored in `localStorage` where the action can read it — the default `dual` mode may keep it in an httpOnly cookie that JS can't read and that never reaches the cross-origin route. **Editors must be signed in to the Studio to render.** Point `SANITY_STUDIO_RENDER_API_URL` at `http://localhost:3000/api/video/render` for local testing — if it targets a deployed URL, renders hit that (old) backend instead.

## Render limits and allowed media URLs

The render route checks two things beyond auth and the Zod schema:

- **`postId` is required** and must be a `post` that exists, published or as a draft. Otherwise the route returns 400. The route strips a leading `drafts.` so both forms share one render, post reference and Cloudinary asset.
- **Every media URL in `inputProps`** (`mainImageUrl`, `chunks[].audioUrl`, `images[].url`) must be `https` and point at this project's Sanity CDN (`cdn.sanity.io/images/<projectId>/<dataset>/` or `/files/...`) or this Cloudinary cloud (`res.cloudinary.com/<CLOUDINARY_CLOUD_NAME>/`). Anything else returns 400 naming the field. An empty `audioUrl` is skipped. To allow other sources, such as a Cloudinary custom delivery hostname or an external image host, list the hostnames in `RENDER_ALLOWED_MEDIA_HOSTS` (comma-separated); any `https` path on those hosts is then accepted.

The route is also **rate limited**: 10 renders per credential (the bearer token, hashed) per 10 minutes, then 429. Requests that don't start a render, meaning 400s and idempotent short-circuits, don't count. Without Upstash/KV credentials the count is kept in memory per server instance, so on Vercel it is only a real bound once `KV_REST_API_URL` / `KV_REST_API_TOKEN` are set. To change the limit, edit `limitRender` in `apps/web/app/api/video/render/route.ts`.

## Sanity token

The render route needs a token that is a **project member with write (Editor) access** to your project. This is the most common failure:

- Create it at **[sanity.io/manage](https://www.sanity.io/manage) → your project → API → Tokens → Add API token**, role **Editor**.
- Verify it before anything else — this must return a number, not an error:
  ```bash
  curl -s -H "Authorization: Bearer $TOKEN" \
    "https://<projectId>.api.sanity.io/v2024-01-01/data/query/<dataset>?query=count(*)"
  ```
- Two errors to recognize (see [troubleshooting](./troubleshooting.md)):
  - `Session not found` → the value isn't a valid API token at all.
  - `projectUserNotFoundError` → the token authenticates but its identity isn't a **project member** (e.g. a personal/CLI/org-admin token). Create the token from **that project's** API → Tokens screen.

## Dataset visibility

The website reads **published** content with **no token** (`useCdn: true`, `perspective: 'published'`). That only works if the dataset is **public**. If you keep it private, set `SANITY_API_READ_TOKEN` (a **Viewer** token) in `apps/web/.env.local` and wire it into the read client in `apps/web/lib/sanity.client.ts`. The render route's writes work either way (they use the write token).

## Custom domain & Resend sender

The reference deployment uses **`renderonce.dev`**. Two things hang off it: the public origin (`NEXT_PUBLIC_SITE_URL`) and the newsletter's verified sending domain (`RESEND_FROM_EMAIL`). Wire them up in this order — the Resend `from` only works **after** the domain verifies.

1. **Point the domain at Vercel.** Add `renderonce.dev` (+ `www` redirect) under the web project's **Settings → Domains**, then set `NEXT_PUBLIC_SITE_URL=https://renderonce.dev` in Production env and redeploy. This alone fixes OG cards, the sitemap, the podcast RSS self-link, and newsletter CTA links.
2. **Verify the domain in Resend.** **Domains → Add Domain → `renderonce.dev`**, then add the records Resend shows (an `MX` + SPF `TXT` on the `send` subdomain, a DKIM `TXT` at `resend._domainkey`, and a recommended `_dmarc` `TXT`) at your registrar. Wait for **Verified**.
3. **Flip the sender.** Once verified, set `RESEND_FROM_EMAIL=hello@renderonce.dev` and `RESEND_FROM_NAME=Render Once` (web local + Vercel). Until then, sends from an unverified domain bounce or land in spam.

> Mirror local values in `apps/web/.env.local` so previews of OG tags / feeds resolve against the real origin during development.
