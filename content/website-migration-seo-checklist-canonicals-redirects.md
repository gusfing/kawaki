---
title: "Website Migration SEO Checklist: Canonicals and Redirects"
seoTitle: "Website Migration SEO Checklist: Redirects & Canonicals"
slug: "website-migration-seo-checklist-canonicals-redirects"
primaryKeyword: "website migration seo checklist"
seoKeywords: "website migration seo checklist, url redirect mapping, canonical tags migration, preserve search rankings redesign"
excerpt: "A step-by-step website migration SEO checklist covering URL inventory, 1-to-1 permanent redirects, self-referencing canonicals, XML sitemaps, and post-cutover verification."
seoDescription: "A practical website migration SEO checklist covering URL inventory, 1-to-1 redirects, self-referencing canonicals, sitemaps, and post-cutover QA."
tags: ["Technical SEO", "Website Migration", "Architecture"]
featuredImage: "/assets/images/blog/website-migration-seo-checklist-canonicals-redirects-cover.jpg"
author: "Kunal Sharma"
status: "scheduled"
scheduledFor: "2026-12-26"
scheduledBy: "antigravity"
---

Most organic traffic drops after a website launch have nothing to do with visual design or search engine algorithm luck. They happen because URLs changed without permanent 1-to-1 redirects, canonical tags still point at staging or an old subdomain, or important service pages were dropped from XML sitemaps during cutover. Following a disciplined **website migration SEO checklist** turns domain switches, CMS replatforms, and redesigns from risky guesses into verifiable engineering steps.

Whether you are moving from WordPress or a visual page builder to custom Next.js or static architecture, changing URL hierarchies across service hubs, or consolidating `www` and apex hosts onto one canonical domain, every migration affects how crawlers discover, canonicalize, and index your pages. This checklist lays out the pre-launch inventory, staging verification rules, cutover gates, and post-launch Search Console checks required to protect search visibility.

---

## Why URLs, canonicals, and sitemaps break during migrations

Search engines treat URL paths as durable identifiers. When a redesign updates navigation labels, restructures `/services/...` folders, enables extensionless clean URLs (stripping `.html`), or switches between `www` and non-`www` hosts, three failure patterns appear immediately:

1. **Unmapped legacy URLs return 404 or redirect to the homepage:** Crawlers hit dead ends on pages that earned backlinks and Search Console impressions, or treat mass homepage redirects as soft 404s.
2. **Self-referencing canonicals contradict redirect rules:** A page at `/custom-web-development` serves a `<link rel="canonical">` still pointing to `www.` or `/custom-web-development.html`, forcing Google to pick a different canonical or mark pages "Crawled - currently not indexed."
3. **Sitemaps include redirected or blocked URLs:** Automated build scripts leave legacy `.html` URLs or redirected slugs inside `sitemap.xml`, wasting crawl budget and confusing indexation signals.

<figure class="article-diagram-wrapper">
  <img src="/assets/images/blog/website-migration-seo-checklist-canonicals-redirects-cutover-flow.webp" alt="Four-phase technical SEO migration flow covering baseline crawl, 1-to-1 redirect mapping, staging parity checks, and post-DNS monitoring" width="1280" height="720" loading="lazy" decoding="async" />
  <figcaption>The four-phase verification sequence connecting pre-launch URL audits to post-cutover indexing checks.</figcaption>
</figure>

---

## Phase 1: Baseline inventory before touching templates

Before writing redirects or deploying staging builds, capture an exact snapshot of every URL currently earning impressions, clicks, or external links. Skipping baseline capture makes post-launch troubleshooting blind guesswork.

### Pre-migration data export checklist
- **Full crawl of the live domain:** Record every status 200 URL, title tag, meta description, `<h1>`, canonical URL, meta robots directive, and structured data type.
- **Google Search Console export:** Pull top pages and top queries over the last 90 days so high-impression commercial pages, blog posts, and location URLs receive explicit protection.
- **Existing XML sitemaps and backlink targets:** Export all URLs in current `sitemap.xml` and sub-sitemaps, plus any historical URLs receiving external referral links or citations.
- **Hosting configuration audit:** Inspect server redirect rules, `vercel.json`, `.htaccess`, or edge router config for host normalization (`http` to `https`, `www` vs apex) and extension handling (`cleanUrls` or trailing-slash behavior).

---

## Phase 2: Building a clean 1-to-1 redirect map

A **website migration SEO checklist** lives or dies on redirect accuracy. Never rely on wildcard rules or lazy catch-all redirects to the homepage.

### Rules for reliable URL redirects
- **Keep unchanged URLs unchanged:** If a page slug already ranks well and communicates clearly, preserve the exact path on the new platform.
- **Map retired URLs 1-to-1 to the closest intent match:** Match old service pages to the new canonical service page, retired city variants to the relevant city or service hub, and merged articles to the updated destination article.
- **Eliminate redirect chains and loops:** Point every legacy path directly to its final canonical destination (`A -> C`, never `A -> B -> C`). Pay special attention when `cleanUrls` strips `.html` extensions automatically, so an explicit redirect rule never points back to an `.html` target or a deleted path.
- **Preserve query-string legacy endpoints when needed:** If legacy blog routes used query parameters such as `/blog-post?slug=example`, route them cleanly to `/blog/example` via server-side 301 rewrites/handlers rather than dropping them.

| Migration Trap | What Happens to Crawlers | Engineering Fix |
| :--- | :--- | :--- |
| **Redirecting old pages to `/`** | Google treats bulk homepage redirects as soft 404s and drops rankings | Map each legacy URL 1-to-1 to the closest matching topic or service page |
| **Host + path double hops (`http://www` -> `https://www` -> `https://`)** | Wastes crawl budget and triggers redirect errors in Search Console | Normalize host/protocol in one hop and verify final destination status 200 |
| **Broken `.html` cleanUrls assumptions** | Extensionless request redirects cleanly, or lands on 404 if file isn't deployed | Confirm final built HTML and clean URL paths both resolve cleanly on staging |
| **Redirected URLs left in `sitemap.xml`** | Search Console flags sitemap warnings and split canonicals | Exclude every redirect source from sitemaps and verify zero collisions in CI |

---

## Phase 3: Staging parity, canonicals, and schema checks

Before switching DNS or merging the migration branch to production, verify your staging build against the baseline inventory using automated scripts. You can review how we pair redesign architecture with search equity protection on our [website redesign service](/services/website-redesign) and [website migration overview](/website-migration), or dive deeper into redesign scope in our [redesign rankings guide](/blog/website-redesign-checklist-keep-your-rankings).

### Staging verification checklist
- **Self-referencing `<link rel="canonical">` tags:** Every indexable HTML file declares an absolute self-referencing canonical URL matching your single preferred host (for example, `https://kawaki.co.in/services/website-redesign`) and zero `www.` leftovers.
- **Robots and indexability:** Confirm staging `noindex` headers are stripped cleanly on the production target, while genuine utility or API endpoints (`/api/*`, admin views) stay `noindex`.
- **Internal links updated to canonical targets:** Never leave internal anchor tags pointing at legacy redirect URLs or non-canonical hostnames. Every internal link across navigation, footers, blog posts, and sitemaps should resolve straight to status `200`.
- **XML sitemap parity and partition checks:** Confirm `sitemap.xml` and granular topic sub-sitemaps (services, blog, case studies, locations) list only final canonical URLs returning status 200, with accurate `<lastmod>` dates and zero duplicate URLs.
- **JSON-LD structured data consistency:** Verify `Organization`, `WebSite`, `Service`, `BlogPosting`, and `FAQPage` entities keep consistent `@id` and `url` fields aligned with the canonical host.

At Kawaki Studios, we bake these checks into automated pre-deploy build gates so `check-writing`, link audits, canonical self-reference validation, and sitemap conflict checks fail the build before bad HTML ever reaches edge servers. Read more about our [technical SEO architecture](/technical-seo) and [technical audit process](/technical-audit).

---

## Phase 4: Cutover day and post-launch monitoring

Cutover does not end when DNS propagates. Search engines take days or weeks to recrawl changed architectures, and small config mismatches caught in the first 48 hours prevent prolonged indexing dips.

### Launch-day and first-14-days checklist
1. **Verify live HTTP headers on top 100 baseline URLs:** Confirm `200 OK` on preserved canonical pages and direct single-hop `301` or `308` permanent redirects on retired paths, never accidental `302` temporary redirects unless intentionally temporary.
2. **Test `robots.txt` and `sitemap.xml` live:** Confirm crawlers can fetch both cleanly over HTTPS with zero server `5xx` errors or HTML error pages served with XML content types.
3. **Resubmit updated sitemaps in Google Search Console and Bing Webmaster Tools:** Monitor sitemap fetch status explicitly rather than assuming discovery happened automatically.
4. **Watch server logs and Search Console Page Indexing reports:** Check daily for emerging `404` spikes, unexpected "Redirect error" notices, or "Google chose different canonical than user" entries and patch missing rules quickly.
5. **Preserve historical `sitemap.xml` monitoring:** Verify individual sub-sitemaps remain accessible and match live built artifacts.

### Pre-cutover verification commands for engineering teams
Before flipping DNS records, verify status codes, location headers, and canonical tags directly from the command line against your staging or preview host rather than trusting visual browser checks alone. Browsers cache `301` redirects aggressively and often mask redirect chains or mismatched canonical hosts:

```bash
# Confirm single-hop permanent redirect resolves to a live 200 canonical page
curl -sIL https://staging.example.com/legacy-service-page

# Confirm extensionless clean URL returns 200 without trailing-slash loops
curl -sI https://staging.example.com/services/website-redesign

# Verify self-referencing canonical and robots directives in rendered HTML
curl -s https://staging.example.com/services/website-redesign | grep -iE "canonical|robots"
```

Pay close attention to two failure patterns in HTTP headers: first, any redirect pointing to a target that returns `404` (common when edge clean-URL rules rewrite `.html` paths unconditionally before checking deployed HTML files); second, temporary `302` or `307` status codes left behind on permanently retired URLs, which slow canonical consolidation in Google Search Console.

For teams running static builds behind automated CI, add a release gate that fails whenever any URL inside `sitemap.xml` matches a redirect rule in hosting config, returns a non-`200` status, or emits a canonical host different from the production apex domain. Catching those mismatches in CI prevents weeks of post-launch indexation cleanup.

---

## Frequently Asked Questions

### How long does it take search engines to process a website migration?
Discovery of updated sitemaps and high-priority pages usually begins within days, while full recrawling of deeper service and blog URLs can span several weeks depending on site size and crawl frequency. Clean 1-to-1 permanent redirects and clean sitemaps shorten stabilization time significantly.

### Should legacy `.html` URLs redirect or return 404?
If legacy `.html` URLs were previously indexed or linked externally, keep permanent redirects (`301`/`308`) pointing directly to the matching clean canonical URL rather than letting crawlers hit 404 errors. Ensure the target clean URL actually exists and returns `200 OK`.

### What is the biggest mistake teams make with canonical tags during a redesign?
Leaving staging domains, `http://`, or alternate `www`/apex hosts inside `<link rel="canonical">`, or referencing URLs that redirect to another path. Canonicals must always match the final, indexable `200 OK` destination.

### Can you migrate design and stack without losing existing blog or case-study traffic?
Yes, provided existing URLs either stay identical or redirect cleanly 1-to-1, titles and headings retain core topical clarity, internal links stay intact, and structured data plus sitemaps ship verified on day one.

---

## Conclusion

A clean **website migration SEO checklist** protects years of accumulated search visibility while allowing engineering teams to upgrade codebases, templates, and Core Web Vitals safely. When baseline exports, 1-to-1 redirects, canonical parity, and automated sitemap validation run together before DNS switchover, launch week stays predictable.

If you are planning a platform rebuild, domain consolidation, or template overhaul, review our [website migration service](/website-migration) and [website redesign capabilities](/services/website-redesign), or [contact our engineers](/contact) to audit your URL map before launch.
