# Kawaki Studios — Blog Publishing Standard Operating Procedure (SOP)

**Document type:** Production Engineering & Editorial SOP  
**Scope:** Static blog generation (`public/blog/*.html`), Markdown sources (`content/*.md`), SQLite (`data.db`), feeds (`rss.xml`, `feed.xml`), sitemaps, `llms.txt`, and manual deployment  
**Operational constraint:** Automated publishing and rapid-indexing pipelines remain **paused** (GitHub Actions workflow `413789977` disabled manually; VPS `kawaki-newsjack.timer`/`.service` inactive/disabled; `/opt/fast-indexer/scripts/push-backlog.js` cron commented out). All new posts follow the manual workflow below.

---

## 1. Architecture Overview (Source-of-Truth & Merge Order)

The Kawaki blog is compiled into static HTML at build time (`npm run build` -> Vercel `outputDirectory: public`, `cleanUrls: true`, `trailingSlash: false`). Three content sources feed `scripts/build-blog.js`:

1. **`FALLBACK_BLOGS`** in `lib/db-api-handler.js` (in-memory JS fallback inventory).
2. **`data.db`** SQLite `blogs` table (`WHERE status = 'published'`), overriding `FALLBACK_BLOGS` entries with the same `slug`.
3. **`content/*.md`** Markdown files containing YAML frontmatter (`^---\r?\n...\r?\n---`), which override `data.db` and `FALLBACK_BLOGS` entries on matching `slug`.

### Exact Resolution Order in `scripts/build-blog.js`

When `getPublishedArticles()` runs:

1. Loads all `status === 'published'` entries from `FALLBACK_BLOGS`.
2. Overlays all `status = 'published'` rows from `data.db` (`blogs` table).
3. Initializes `blockedSlugs` from every `vercel.json` `redirects[].source` starting with `/blog/`.
4. Scans `content/*.md`:
   - Files **without** YAML frontmatter (`has_fm = false`) are legacy files and are **skipped**, leaving their `data.db` / `FALLBACK_BLOGS` version active.
   - Files **with** YAML frontmatter whose `status` is anything other than `"published"` (`"draft"`, `"pending"`, `"archived"`, empty, or missing `status`) add `slug` to `blockedSlugs` (suppressing even a `'published'` row in `data.db` or `FALLBACK_BLOGS`).
   - Files with `status: "published"` matching `PLACEHOLDER_RE` (`blog-plan-fallback`, `{{title|slug|...}}`, `[insert ...]`, `lorem ipsum`, `TODO:` outside backticks/code fences) are rejected and added to `blockedSlugs`.
   - Valid `status: "published"` Markdown files not in `blockedSlugs` are queued into `publishedMdArticles`.
5. Deletes every `slug` in `blockedSlugs` and deletes any `data.db`/`FALLBACK_BLOGS` entry failing `PLACEHOLDER_RE`.
6. Applies `publishedMdArticles` over `articlesMap` (Markdown frontmatter/body wins).
7. Sorts descending by `createdAt`, tie-breaking alphabetically by `slug`.

### Current Repository Content Map (Post-Phase C0 Verified Inventory)

Across `27` SQLite rows (`26` `published`, `1` `archived`) and `31` Markdown files in `content/`:

| Group | Count | Build HTML source | Included in `rss.xml` / `feed.xml`? |
| :--- | :--- | :--- | :--- |
| Published `.md` (with frontmatter) + DB row | `10` | `content/*.md` overrides `data.db` | Yes |
| Published `.md` (with frontmatter), **no DB row** | `10` | `content/*.md` only | Yes |
| Legacy `.md` **without** frontmatter + DB row | `7` | `data.db` (frontmatterless `.md` skipped) | Yes |
| DB row (`published`) with **no `.md` file** | `8` | `data.db` only | Yes |
| Plus `1` `FALLBACK_BLOGS` / DB hybrid (`shopify-apps-vs-custom-integrations`) | `1` (already counted in `.md` published `10` above -> total `36` live posts) | `content/*.md` | Yes |
| Draft `.md` + `vercel.json` temp redirect (`permanent: false`) | `3` | Excluded (`blockedSlugs`) | No |
| Archived DB row (`welcome-to-kawaki-studios-admin`) | `1` | Excluded (`status = 'archived'`) | No |

> **Feed parity (hardened in Phase C0):**  
> `scripts/build-rss.js` now calls `getPublishedArticles()` from `scripts/build-blog.js`. Both `public/rss.xml` and `public/feed.xml` include the exact same `36` eligible published posts as `public/sitemap-blog.xml`, and automatically exclude drafts, pending, archived, missing-status frontmatter files, and `vercel.json` redirects.

---

## 2. Database Schema & Required Fields (`data.db`)

Table: `blogs` in `data.db` (indexed by `blogs_status_idx` on `status`, `blogs_slug_idx` on `slug`, plus unique constraint on `slug`).

```sql
CREATE TABLE blogs (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  content TEXT NOT NULL,
  excerpt TEXT,
  status TEXT DEFAULT 'draft',
  author TEXT NOT NULL,
  featured_image TEXT,
  tags TEXT,
  seo_keywords TEXT,
  seo_description TEXT,
  views INTEGER DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
```

### Column Rules

| Column | Required | Type / Format | Notes |
| :--- | :--- | :--- | :--- |
| `id` | Yes | `TEXT` PK | Convention: `art_<slug_with_underscores>` (e.g. `art_example_slug`). |
| `title` | Yes | `TEXT` | Plain article headline. Also add concise `<title>` override in `SEO_TITLES` if needed. |
| `slug` | Yes | `TEXT` UNIQUE | Lowercase alphanumeric + hyphens (`^[a-z0-9-]+$`). Served at `/blog/<slug>`. |
| `content` | Yes | `TEXT` | Full Markdown body (sync with `content/<slug>.md` body). |
| `excerpt` | Recommended | `TEXT` | Plain-text summary used in RSS/index featured card (`1` to `2` sentences). |
| `status` | Yes | `'draft' \| 'published' \| 'archived'` | Keep `'draft'` until owner approval; only `'published'` renders to HTML/RSS/API public lists. |
| `author` | Yes | `TEXT` | `'Kunal Sharma'` links Schema.org `author` to `https://kawaki.co.in/about#founder`. |
| `featured_image` | Recommended | `TEXT` | Root-relative local cover path: `/assets/images/blog/<slug>-cover.jpg`. |
| `tags` | Recommended | `TEXT` (JSON array) | Example: `'["WordPress","Security","Guides"]'`. First tag becomes the article category badge. |
| `seo_keywords` | Recommended | `TEXT` | Comma-separated keywords, starting with the primary keyword from `data/blog-plan.json`. |
| `seo_description` | Yes | `TEXT` | `120` to `160` chars, unique, zero banned phrases or dashes. Used in `<meta name="description">`, `og:description`, `twitter:description`, `.art__lede`, and `BlogPosting.description`. |
| `views` | Yes | `INTEGER` | Set `0` for new posts. |
| `created_at` | Yes | ISO-8601 string or Unix seconds (`INTEGER`) | Historical rows use ISO strings (`'2026-12-03T09:00:00.000Z'`); automation inserts Unix seconds. `formatBlogRow()` handles both (`n < 10000000000` treated as seconds). Use explicit ISO date strings or Unix seconds consistently for deterministic sorting. |
| `updated_at` | Yes | ISO-8601 string or Unix seconds (`INTEGER`) | Set equal to `created_at` on creation; update when editing content/metadata. |

---

## 3. Publication Status Rules

| Layer | Value | Effect |
| :--- | :--- | :--- |
| `content/<slug>.md` frontmatter | `status: "draft"`, `"pending"`, `"archived"`, or missing `status` | Adds `<slug>` to `blockedSlugs`; excluded from HTML, sitemap, and RSS/Atom feeds even if `data.db` or `FALLBACK_BLOGS` has `'published'`. |
| `content/<slug>.md` (no YAML frontmatter) | N/A | Skipped by Markdown loader; preserves legacy `data.db`/`FALLBACK_BLOGS` handling. |
| `content/<slug>.md` frontmatter | `status: "published"` | Built into `public/blog/<slug>.html` and included in RSS/Atom feeds unless blocked by `vercel.json` redirect or placeholder regex. |
| `data.db` `blogs.status` | `'published'` | Loaded by `build-blog.js`, `build-rss.js`, and `/api/blogs`. |
| `data.db` `blogs.status` | `'draft'` or `'archived'` | Excluded from `build-blog.js`, `build-rss.js`, and public listing (`FALLBACK_BLOGS` fallback can still leak unless blocked or absent; verified safe to set `'draft'` when no `FALLBACK_BLOGS` entry is `'published'`). |
| `vercel.json` `redirects` | `source: "/blog/<slug>"` | Blocks generation in `build-blog.js` and excludes from `sitemap.xml`. Never keep a `/blog/<slug>` redirect in `vercel.json` while publishing `<slug>`, or `validate-sitemap.js` / `audit-blog-links.js` will flag collisions. |

---

## 4. Required Markdown Structure & Frontmatter

Save every new post at `content/<slug>.md` using exact UTF-8 LF line endings and YAML frontmatter:

```markdown
---
title: "Primary Keyword: Concise Specific Title"
slug: "exact-url-slug"
primaryKeyword: "primary keyword from blog-plan.json"
excerpt: "One or two plain sentences summarizing the post for cards and RSS."
seoDescription: "Concise 120 to 160 character description explaining who this is for and what it covers."
tags: ["Primary Category", "Topic 2", "Topic 3"]
featuredImage: "/assets/images/blog/<slug>-cover.jpg"
date: "YYYY-MM-DDT09:00:00.000Z"
status: "draft"
---

# Primary Keyword: Concise Specific Title

Introductory paragraph containing the primary keyword naturally in plain language...

## Section One With Clear Framing

...

## Frequently Asked Questions

### Real question one?
Direct answer...

### Real question two?
Direct answer...

## Conclusion

Summary and natural links to service and contact pages.
```

### Structural & Style Rules (`AGENTS.md` §3–4b, `quality-gate.js`, `data/writing-rules.json`)

- **Topic source:** Pick the next priority title from `data/blog-plan.json` (`next[]`) unless the owner specifies another topic.
- **Length & headings:** Minimum **`1,500` words**, **`>= 3` `##` headings**, recommended `>= 2` `###` subheadings, a **`## Frequently Asked Questions`** section (with `>= 2` `###` questions so `FAQPage` JSON-LD generates automatically), and a **`## Conclusion`** section.
- **Keywords:** Put `primaryKeyword` in the `title`, the first paragraph, and at least one `##` heading. Use `also[]` secondary keywords naturally in subheadings/FAQs only where they read plainly.
- **Dates:** Include `date:` in frontmatter (`YYYY-MM-DDT09:00:00.000Z`). Without `date:`, `build-blog.js` falls back to `stats.mtime` (`fs.statSync`), which changes whenever any tooling touches the file.
- **Forbidden text (`data/writing-rules.json`):** Zero em dashes (`—`), zero en dashes (`–`), and zero banned AI phrases (`bespoke`, `seamless`, `leverage`, `elevate`, `unlock`, `unleash`, `empower`, `supercharge`, `revolutionise`, `synergy`, `delve`, `tapestry`, `world-class`, `best-in-class`, `state-of-the-art`, `cutting-edge`, `next-level`, `game-changing`, `ever-evolving`, `high-velocity`, `high-conversion`, `mission-critical`, `sub-second`, `enterprise-grade`, `award-winning`, `24/7`, `guaranteed rankings/results`, `100% IP/custom`).
- **Studio facts (`data/kawaki-facts.json`):** Do not mention disallowed technologies/claims (`Redis`, `Cloudflare`, `Stripe`, `Salesforce`, `HubSpot`, `QuickBooks`, `GraphQL`, `Sanity`, `Strapi`, `Contentful CMS`, `Payload CMS`, `4 to 6 weeks`, `8 to 12 weeks`, `6 to 12 weeks`, `enterprise WAF`, `zero-trust infrastructure`, offices/local teams outside New Delhi). Approved monthly plans: Essential ₹10,000/month (website care and local SEO) and Growth ₹20,000/month (SEO, website updates and content). New custom builds, advanced development and tailored work: Get a Quote after discovery, billed by milestone. A typical marketing site takes 4 to 8 weeks; do not add unapproved prices or timelines.
- **Sanitizer allowlist (`scripts/render-article.js`):** Standard GFM Markdown converts to HTML and passes `sanitize-html` (`p`, `h2`–`h6`, `ul`/`ol`/`li`, `strong`/`em`, `blockquote`, `code`/`pre`, `a`, `img`, `figure`/`figcaption`, `table`). Custom `<script>`, `<style>`, `<iframe>`, `<div>`, inline SVGs, and inline JS are stripped.

---

## 5. Image Requirements

- **Storage path:** `public/assets/images/blog/`.
- **Cover image generation (no AI renders):** Every post cover must be built with the typographic template in `AGENTS.md` §5:
  ```powershell
  node scripts/make-blog-cover.js --slug <slug> --title "<short title>" --topic "<topic>" --words "Kept|cut:Struck|Kept"
  ```
  This outputs:
  - `/assets/images/blog/<slug>-cover.jpg` (`1376x768`, set as `featuredImage`)
  - `/assets/images/blog/<slug>-cover.webp` (`1376w`, served as primary `<img src>`)
  - `/assets/images/blog/<slug>-cover-720.webp` (`720w`, served in `srcset`)
- **Validation requirement (`quality-gate.js` lines 134–143):**
  - Hotlinked `http://` / `https://` `featuredImage` URLs fail the gate (`noHotlinks: true`).
  - Filename must end in `-cover.jpg` / `-cover.jpeg` / `-cover.png` **with both `.webp` and `-720.webp` files present on disk**, unless frontmatter explicitly declares `imageType: "photo"` for a genuine photograph/screenshot.
- **How HTML renders images (`scripts/lib/article-page.js` `pic()`):**
  - Hero image on article page: `fetchpriority="high" decoding="async"` (`width="1376" height="768"`).
  - Cards on `/blog` and "Keep reading": `loading="lazy" decoding="async"`.
- **In-article diagrams (optional):** Build in site palette (`#23003F`, `#FFFDB4`, `#BCACCE`, `#F94500`), store locally in `public/assets/images/blog/`, and reference via `/assets/images/blog/...` with explicit `width`, `height`, and descriptive `alt` text.

---

## 6. SEO Metadata, Canonicals & Schema Generation

All article HTML metadata and structured data are assembled automatically by `scripts/lib/article-page.js` and `scripts/lib/shell.js`:

| Element | Rule / Source |
| :--- | :--- |
| **`<title>`, `og:title`, `twitter:title`, Breadcrumb** | Resolves in priority order: frontmatter `seoTitle` (recommended on new posts) -> `SEO_TITLES[slug]` in `scripts/lib/article-page.js` (legacy override map) -> `title.length > 52 ? title.split(':')[0] : title`, then appends ` \| Kawaki Studios`. Keep `title <= 52` chars or set `seoTitle` in frontmatter (`<= 60` chars before suffix). |
| **`<meta name="description">`, `og:description`, `twitter:description`, `.art__lede`** | Uses `article.seoDescription \|\| article.excerpt \|\| "${title}, from the Kawaki Studios blog."`. Target `120` to `160` characters, unique across all 264 pages. |
| **`<link rel="canonical">`, `og:url`** | Always `https://kawaki.co.in/blog/<slug>` (`cleanUrls: true`, `trailingSlash: false`). |
| **`og:image`, `twitter:image`** | `https://kawaki.co.in` + `featuredImage` (`1200x630` fallback dimensions declared in `shell.js`; cover image is `1376x768`). |
| **`BlogPosting` JSON-LD** | Generated automatically (`@id: <url>#article`), binding `headline`, `description`, `image`, `datePublished`, `dateModified` (max of `updatedAt` and `data/sitemap-lastmod.json`), `speakable`, `author` (`@id: https://kawaki.co.in/about#founder` for `Kunal Sharma`), `publisher` (`https://kawaki.co.in/#organization`), and `mainEntityOfPage`. |
| **`BreadcrumbList` JSON-LD** | `Home` -> `Blog` (`/blog`) -> `<crumbName>` (`/blog/<slug>`). |
| **`FAQPage` JSON-LD** | Generated by `faqFromMarkdown()` **only if** the post contains `## Frequently Asked Questions` (or `## FAQs`) with `>= 2` `###` question subheadings. |

---

## 7. Internal Linking, Related Articles, Sitemaps & Feeds

### Internal Links in Article Body
- Must include **`>= 2` canonical root-relative internal links** (`/services/...`, `/case-studies/...`, `/blog/...`, `/pricing`, `/contact`, etc.), including the `linkTo` URL specified in `data/blog-plan.json`.
- Never use `http://` or `https://www.kawaki.co.in`, `.html` extensions, trailing slashes (except `/`), relative non-root paths (`foo`), or any `source` URL redirected in `vercel.json`.
- `scripts/audit-blog-links.js` enforces these rules on both Markdown sources and built `public/blog/*.html`.

### Automatic Related Cards & Contextual Service Row
- **"Keep reading" (`3` cards):** `article-page.js` line 113 selects `(allArticles || []).filter(a => a.slug !== slug).slice(0, 3)` — **the 3 newest other published posts by `createdAt`**. Adding a new newest post automatically changes the "Keep reading" cards on existing posts.
- **Service CTA row:** `getContextualService(article)` (`render-article.js` / `build-blog.js`) chooses 1 service card below "Keep reading" based on slug/category keywords (for example `malware`/`spam` -> `/services/seo-spam-removal`, `shopify` -> `/services/shopify-development`, default -> `/services/custom-web-development`).

### Sitemaps, `llms.txt` & Feeds
- **`scripts/build-sitemap.js`:** Scans `public/**/*.html` (ignoring `404.html`, `admin/`, `vercel.json` redirect sources, and canonical mismatches), updates `data/sitemap-lastmod.json` by SHA-1 content hash (excluding `?v=` asset stamps), and builds `public/sitemap.xml` + `public/sitemap-blog.xml` (priority `0.80`, `changefreq: monthly`).
- **`scripts/generate-llms.js`:** Invoked at the end of `build-blog.js` to regenerate `public/llms.txt` and `public/llms-full.txt`.
- **`scripts/build-rss.js`:** Calls `getPublishedArticles()` from `scripts/build-blog.js` and writes `public/rss.xml` and `public/feed.xml`, keeping feed items synchronized with `public/sitemap-blog.xml` (`36/36` posts) while updating `<lastBuildDate>` on build.

---

## 8. Build & QA Commands

### Single-Draft Pre-Publish Checks (Safe While `status: "draft"`)

```powershell
# 1. Writing rules (banned phrases, em/en dashes)
node scripts/check-writing.js --file content/<slug>.md

# 2. Internal links + placeholder check on the draft file
node scripts/audit-blog-links.js --file content/<slug>.md

# 3. Full blog automation quality gate (word count >= 1500, >= 3 H2s, cover + WebP pair, disallowedClaims)
node -e "const fs=require('fs'), q=require('./scripts/blog-automation/quality-gate.js'); const p=q.parseFrontmatter(fs.readFileSync('content/<slug>.md','utf8')); const res=q.auditArticle({...p.metadata, content:p.content}); console.log(JSON.stringify(res,null,2)); if(!res.passed) process.exit(1);"
```

### Full Production Build & Release Gates

```powershell
# Runs minify-assets, build-blog, build-rss, build-seo-pages, build-directory,
# build-sitemap, stamp-assets, check-writing, audit-seo-pages, audit-seo-content-quality,
# audit-blog-links, validate-sitemap, and build-for-vercel:
npm run build

# Validate llms.txt and llms-full.txt after build:
node scripts/validate-llms.js
```

> **Important QA Note:** `scripts/audit-seo-pages.js` and `scripts/audit-seo-content-quality.js` audit the `214` indexable targets in `data/seo-pages.json` (which includes `/blog`, not individual `/blog/<slug>` articles). Individual `/blog/<slug>` pages are checked by `check-writing.js`, `audit-blog-links.js`, `validate-sitemap.js`, `validate-llms.js`, and `quality-gate.js`'s `auditArticle()`. Do **not** skip running a duplicate-title/duplicate-description/JSON-LD check across `public/sitemap.xml` before pushing.

---

## 9. Exact Authoring Workflow & Manual Publishing Procedure

**Local-only by default (hardened in Phase C0):** `publishMarkdownFile()` and `node scripts/blog-automation.js publish <slug>` no longer trigger IndexNow, Google Speed Index, or Google Business Profile unless explicitly opted into via `--distribute` or `node scripts/blog-automation.js distribute <slug>`. They also refuse non-`"published"` Markdown files before touching SQLite. All automated schedulers remain paused; follow the manual build steps below.

### Phase A: Author & QA as Draft (Zero Production Impact)

1. Pick the next entry from `data/blog-plan.json` (`next[0]`), noting `slug`, `title`, `primaryKeyword`, `linkTo`, and `also`.
2. Create or edit `content/<slug>.md` with `status: "draft"`, explicit `date: "<ISO-UTC>"`, and `1,500+` words following Section 4.
3. Generate the brand cover:
   ```powershell
   node scripts/make-blog-cover.js --slug <slug> --title "<short title>" --topic "<topic>" --words "<Kept|cut:Struck|Kept>"
   ```
   (Verify `<slug>-cover.jpg`, `<slug>-cover.webp`, and `<slug>-cover-720.webp` exist in `public/assets/images/blog/`.)
4. Run the three single-draft QA commands from Section 8 until all pass with `0` errors/issues.

### Phase B: Owner Approval & Manual Publication

1. Obtain owner approval for:
   - Publishing `/blog/<slug>`
   - Removing any temporary `/blog/<slug>` redirect in `vercel.json` (if present, e.g., lines `90–103`)
   - Committing, pushing, and deploying
2. If `title > 52` characters with a colon (`:`), set `seoTitle: "..."` directly in Markdown frontmatter (`<= 60` chars before `| Kawaki Studios`; no need to edit `SEO_TITLES` in `scripts/lib/article-page.js`).
3. Optional: sync a matching `published` record into `data.db` (`blogs` table) if admin dashboard visibility or `/api/blogs` parity is desired (not required for static HTML, sitemap, or RSS/Atom feeds). Do **not** modify any existing DB rows.
4. Update `content/<slug>.md`: change `status: "draft"` -> `status: "published"`.
5. Remove any `/blog/<slug>` redirect rule in `vercel.json` (only if replacing a paused redirect stub).
6. Move the entry from `next[]` to `done[]` in `data/blog-plan.json`.
7. Run `npm run build` and `node scripts/validate-llms.js`. Confirm all checks exit `0`.
8. Inspect `git status` and `git diff` to verify:
   - `public/blog/<slug>.html` was generated and `sitemap.xml` / `sitemap-blog.xml` / `rss.xml` / `feed.xml` / `blog.html` / `llms*.txt` include the new slug.
   - No unintended changes were made to existing `.md` files or other `data.db` rows (note: existing blog pages' "Keep reading" top-3 cards, `directory.html`, feeds, and `sitemap-lastmod.json` will reflect the new post).
9. Run a read-only metadata + JSON-LD check on `public/blog/<slug>.html` and across all `public/sitemap.xml` URLs (confirming `0` duplicate titles, `0` duplicate descriptions, valid JSON-LD).
10. Stage explicitly touched files (never stray scratch files), commit on `main`, push `origin main`, and wait for Vercel deployment `state: "success"`.
11. Verify `https://kawaki.co.in/blog/<slug>` live (HTTP `200`, canonical URL, `<title>`, `<meta name="description">`, `BlogPosting` & `FAQPage` JSON-LD, GA4/Clarity tags, and `sitemap-blog.xml`).
12. Fast-forward sync `/opt/newsjack-worker/repo` on VPS (`147.93.96.248`, backing up VPS `data.db` first if quarantined draft overrides must stay intact) and verify `kawaki-newsjack.timer` (`inactive/disabled`), `kawaki-newsjack.service` (`inactive`), and `/opt/fast-indexer` cron remain paused.

---

## 10. How to Add a Post Without Disturbing Existing Published Articles

Because `scripts/build-blog.js` regenerates every file in `public/blog/` cleanly and `scripts/lib/article-page.js` injects the **3 newest posts** into every article's "Keep reading" block:

- **Source-level isolation:** Never edit existing `content/*.md` files, `FALLBACK_BLOGS`, or existing `data.db` `blogs` rows when adding a new article.
- **Timestamp ordering (`date` / `created_at`):** Give the new article the exact publication `date:` in its frontmatter and `created_at` in `data.db`. Because `build-blog.js` sorts by `createdAt` descending, a post dated today becomes the newest featured card on `/blog` and enters the top-3 "Keep reading" block on older posts (which legitimately updates those pages' `lastmod` hash in `data/sitemap-lastmod.json`). Do **not** alter `date:` / `created_at` on older articles.
- **Minimal diff check before commit:** Confirm `git diff -- content/ lib/db-api-handler.js` shows **only** the new `.md` file (`content/<new-slug>.md`) and expected config updates (`blog-plan.json`, `SEO_TITLES` if needed), and query `data.db` to confirm `SELECT count(*) FROM blogs WHERE status = 'published'` increased by exactly `+1` without touching older rows.

---

## 11. Rollback Procedure (If a Published Article Must Be Pulled)

Choose one of two clean rollbacks depending on whether the URL already received external links or Google indexing:

1. **Draft-quarantine rollback (returns URL to `404` / removes from site, no redirect):**
   - Set `status: "draft"` in `content/<slug>.md` and `status = 'draft'` (or `'archived'`) in `data.db` (`blogs`).
   - Run `npm run build` (`reconcileStaleArticles` deletes `public/blog/<slug>.html` automatically because it carries `Kawaki Blog Engine`; `build-blog.js`, `build-rss.js`, `build-sitemap.js`, and `generate-llms.js` remove it from `/blog`, RSS/Atom feeds, `sitemap.xml`, `sitemap-blog.xml`, and `llms*.txt`).
   - Run `node scripts/validate-llms.js`, inspect `git diff`, commit, push, and deploy.

2. **Redirect rollback (used in Phase A when an indexed/linked URL needs a safe destination):**
   - Set `status: "draft"` in `content/<slug>.md` and `status = 'draft'` in `data.db` (`blogs`).
   - Add a redirect entry in `vercel.json` `redirects[]` (`source: "/blog/<slug>"`, `destination: "/services/<matching-service>"` or relevant canonical post, `"permanent": false` if temporary replacement is planned or `"permanent": true` if permanently retired).
   - Remove any internal links pointing to `/blog/<slug>` across `content/*.md` and templates (detected immediately by `audit-blog-links.js`).
   - Run `npm run build` + `node scripts/validate-llms.js`, verify zero redirect conflicts, commit, push, deploy, and sync VPS `data.db`.

---

## 12. Assessment: Does the Current System Support Draft -> Review -> Publish?

**Verdict: Yes (with two low-priority remaining items).** After Phase C0 hardening:

1. **Fixed — Strict status blocking (`build-blog.js`):** Any Markdown file with YAML frontmatter whose `status` is not `"published"` (`draft`, `pending`, `archived`, or missing `status`) now blocks `data.db`/`FALLBACK_BLOGS` from overriding it, while legacy frontmatterless `.md` files remain DB-backed.
2. **Fixed — Unified RSS/Atom feeds (`build-rss.js`):** Feeds now share `getPublishedArticles()`, matching `sitemap-blog.xml` (`36/36`) and excluding drafts, archived posts, and `vercel.json` redirects.
3. **Fixed — Local-only default (`publisher.js`, `blog-automation.js`):** External IndexNow, Google Speed Index, and GBP calls are separated into opt-in `distributeArticle()` / `distribute <slug>` / `--distribute` and never run during manual builds or default publish calls.
4. **Fixed — Frontmatter metadata (`article-page.js`, `render-article.js`):** `seoTitle` and `takeaways` in Markdown frontmatter work backward-compatibly without modifying legacy `SEO_TITLES` / `CURATED_TAKEAWAYS` rendering.
5. **Remaining minor improvements (non-blocking):**
   - Two editorial planning files remain (`data/blog-plan.json` for manual planning vs `data/content-queue.json` used only by legacy automation).
   - No separate non-indexed HTML preview route exists for `status: "draft"` Markdown files (review drafts directly in Markdown/QA CLI scripts before flipping `status: "published"`).

---

## 13. Recommended Safest Way to Publish One New Article Manually

Keep all three automation systems paused (`413789977` disabled, VPS `kawaki-newsjack.timer` off, `fast-indexer` cron off):

1. Author the post in `content/<slug>.md` with `status: "draft"`, explicit `date:`, optional `seoTitle:`, and cover generated via `scripts/make-blog-cover.js` (from `data/blog-plan.json`).
2. Validate the draft locally using `--file` scripts (`check-writing.js`, `audit-blog-links.js`, `quality-gate.js`) with zero changes to `public/`, `data.db`, or `vercel.json`.
3. Only after human review: set `status: "published"` in `content/<slug>.md`, optionally insert a matching `data.db` row if needed for `/api/blogs`, clear any temporary `vercel.json` redirect if replacing a stub, move the item to `done` in `data/blog-plan.json`, and run `npm run build && node scripts/validate-llms.js` (zero external pings sent).
4. Inspect `git status` + `git diff` (confirming only the new post and expected index/feed/sitemap updates), push cleanly to `main`, verify live on Vercel, and fast-forward the VPS repo.

---

## 14. Per-Article Pre-Publish Checklist

- [ ] Topic, `slug`, `primaryKeyword`, and `linkTo` taken from `data/blog-plan.json` (no duplicate topic or keyword cannibalization).
- [ ] Frontmatter complete: `title`, `slug`, `primaryKeyword`, `excerpt`, `seoDescription` (`120–160` chars, unique), `tags`, `featuredImage`, `date` (ISO-UTC), `status`.
- [ ] Cover image exists at `/assets/images/blog/<slug>-cover.jpg` with `.webp` and `-720.webp` siblings (built via `make-blog-cover.js`, no AI slop, no hotlinks).
- [ ] `title <= 52` chars OR `seoTitle` set in frontmatter (or `SEO_TITLES` in `scripts/lib/article-page.js`).
- [ ] Word count `>= 1,500`, `>= 3` `##` headings, `primaryKeyword` in `title`, first paragraph, and `>= 1` `##` heading.
- [ ] `## Frequently Asked Questions` present with `>= 2` `###` questions (triggers `FAQPage` JSON-LD) + `## Conclusion` present.
- [ ] `>= 2` canonical root-relative internal links (including `linkTo`), zero links to `www.`, `.html`, or `vercel.json` redirects.
- [ ] Passed `node scripts/check-writing.js --file content/<slug>.md` (`0` banned phrases, `0` em/en dashes, facts match `data/kawaki-facts.json`).
- [ ] Passed `node scripts/audit-blog-links.js --file content/<slug>.md` and `quality-gate.js` `auditArticle()` (`issues: []`).
- [ ] Optionally synced `blogs` row in `data.db` (`status = 'published'`), removed any temporary `vercel.json` redirect for `/blog/<slug>`, moved `blog-plan.json` entry to `done`.
- [ ] Ran `npm run build` and `node scripts/validate-llms.js` (all gates exited `0`).
- [ ] Verified rendered `public/blog/<slug>.html` (H1, canonical, meta tags, `BlogPosting` + `FAQPage` JSON-LD), RSS/feed item presence, `sitemap-blog.xml` entry, and clean `git diff` before commit/push.
- [ ] After deploy: verified HTTP `200` on live `https://kawaki.co.in/blog/<slug>`, synced VPS repo (`data.db` quarantined drafts preserved), and confirmed all 3 automation mechanisms stay paused.
