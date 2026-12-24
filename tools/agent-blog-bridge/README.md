# Kawaki Agent Blog Bridge

Authenticated bridge allowing your AI agents (ChatGPT Actions, Claude, OpenCode, n8n, Make.com, or CLI scripts) to submit draft or published blog posts to `https://kawaki.co.in/api/agent-blog`.

## Security model

1. **Fail-closed Bearer secret (`AGENT_BLOG_SECRET`):** Must be at least 32 characters. No default fallback secret exists in code; if unset, the endpoint returns `503`. Checked with SHA-256 `crypto.timingSafeEqual`.
2. **Optional / strict HMAC-SHA256 signing (`AGENT_HMAC_SECRET` + `AGENT_HMAC_REQUIRED=1`):** Signs `${timestamp}.${rawBody}` with a 5-minute replay window (`X-Agent-Timestamp`, `X-Agent-Signature: sha256=<hex>`).
3. **Agent allowlist (`AGENT_ALLOWED_IDS`):** Optional comma-separated list of approved `X-Agent-Id` names (e.g., `kunal-claude,n8n-bot`).
4. **No browser CSRF/CORS:** Rejects requests carrying `Origin` or `Sec-Fetch-*` headers and never sends permissive CORS headers.
5. **Server-side quality & safety gate:** Rejects `<script>`/`<iframe>` HTML, banned phrases/characters in `data/writing-rules.json`, disallowed claims in `data/kawaki-facts.json`, redirected slugs in `vercel.json`, and under-length `published` posts (< 1,500 words, < 3 `##` headings, < 2 internal links, or missing FAQ).
6. **Review-first option:** Pass `"mode": "pr"` (or set `AGENT_BLOG_DEFAULT_MODE=pr`) to force every agent submission into a GitHub Pull Request instead of committing straight to `main`.

## Setup (once)

1. Generate strong secrets locally:
   ```bash
   node tools/agent-blog-bridge/cli.js keygen
   ```
2. Create a **Fine-Grained GitHub Personal Access Token** restricted to ONLY the `gusfing/kawaki` repository with permissions:
   - `Contents`: Read and write
   - `Pull requests`: Read and write (if using `mode: "pr"`)
3. Add these environment variables in **Vercel -> Project Settings -> Environment Variables** (Production & Preview):
   - `AGENT_BLOG_SECRET` (from `keygen`)
   - `AGENT_HMAC_SECRET` (from `keygen`)
   - `AGENT_HMAC_REQUIRED=1` (set to `0` only if your agent platform, such as a no-code ChatGPT Action, can only send `Authorization: Bearer`)
   - `AGENT_ALLOWED_IDS=kunal-claude,openclaw,n8n-bot` (optional)
   - `AGENT_BLOG_DEFAULT_MODE=direct` (or `pr` for manual merge approval)
   - `GITHUB_BLOG_TOKEN=<fine-grained PAT>`
   - `GITHUB_BLOG_REPO=gusfing/kawaki`
   - `GITHUB_BLOG_BRANCH=main`

## Posting from an agent or CLI

- **CLI (auto-signs with HMAC + Bearer):**
  ```bash
  node tools/agent-blog-bridge/cli.js check content/my-post.md
  node tools/agent-blog-bridge/cli.js post content/my-post.md --mode pr
  node tools/agent-blog-bridge/cli.js post content/my-post.md --scheduled-for 2026-12-26
  ```
- **Fetch OpenAPI 3.1 schema (for ChatGPT Actions / tool builders):**
  ```bash
  curl -H "Authorization: Bearer $AGENT_BLOG_SECRET" "https://kawaki.co.in/api/agent-blog?format=openapi"
  ```
- **What happens after `POST /api/agent-blog` succeeds:**
  The bridge commits `content/<slug>.md` to GitHub. When committed to `main` (or when a PR is merged), `.github/workflows/agent-blog-build.yml` generates any missing cover image (`scripts/make-blog-cover.js`), runs `npm run build` (full SEO + writing + sitemap gates), and pushes the built `public/` files so Vercel deploys automatically. Posts submitted with `status: "scheduled"` and `scheduledFor: "YYYY-MM-DD"` remain hidden from `public/` until `.github/workflows/daily-blog-automation.yml` publishes them on their scheduled Asia/Kolkata date.
