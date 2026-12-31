---
title: "Website Migration SEO Checklist: Canonicals and Redirects"
seoTitle: "Website Migration SEO Checklist: Canonicals, Redirects"
slug: "website-migration-seo-checklist-canonicals-redirects"
primaryKeyword: "website migration seo checklist canonicals redirects"
seoKeywords: "website migration SEO, canonical tags, 301 redirects, redirect map, SEO migration checklist, Next.js redirects, Search Console validation"
excerpt: "A migration fails quietly when canonicals and redirects disagree. Here is the order of operations, the tests, and the rollback plan."
seoDescription: "Plan a website migration with a URL inventory, tested 301 redirects, self-referencing canonicals, and a 30-day Search Console watch after launch."
tags: ["SEO", "Website Migration", "Technical SEO", "Next.js"]
featuredImage: "/assets/images/blog/website-migration-seo-checklist-canonicals-redirects-cover.jpg"
author: "Kunal Sharma"
date: "2026-12-15T04:33:04.555Z"
updated: "2026-12-30T20:44:46.187Z"
status: "published"
---

<p>A migration usually breaks search visibility in boring ways. A canonical still points at the old domain. A redirect chain adds two hops. One template drops the trailing slash rule for a section nobody tested. None of these failures is exotic. The hard part is sequencing the work so canonicals, redirects, sitemaps, and internal links agree on the same final URL.</p>

<p>This website migration SEO checklist is built around that sequence. It fits a marketing site, a React or Next.js application, or a Shopify storefront, and it assumes a short launch window with real traffic to protect. The same steps apply whether your team sits in New Delhi, Denver, or Berlin; only the review schedule changes.</p>

## Build the URL inventory before you touch DNS

<p>Start with a complete list of URLs that currently receive traffic or links. Pull from the XML sitemap, the CMS export, analytics landing pages, server access logs, Search Console link reports, and an external crawl. Merge the lists, remove duplicates, and keep the source next to each row. A URL that appears only in an old backlink report still matters because that link may send referrals and pass signals.</p>

<p>Classify every URL into four buckets: keep, move, merge, or retire. Keep means the URL survives with the same content. Move means a new path. Merge means two or more pages become one. Retire means the page goes away and should return 410 or 404. Record the current status code, organic sessions, top queries, canonical target, title, and backlink count. This sheet becomes your redirect map and your rollback reference.</p>

<p>Decide URL policy before the map grows. Pick one host form, one trailing slash rule, one case rule, and one parameter strategy. If the old site mixed <code>/about</code> and <code>/about/</code>, the new site should not preserve that accident. Write the rule down and apply it in the router, the server, and the CMS. Inconsistent rules create duplicate URLs that canonicals then have to clean up.</p>

<figure>
  <img src="/assets/images/blog/website-migration-seo-checklist-canonicals-redirects-url-inventory-mapping.webp" srcset="/assets/images/blog/website-migration-seo-checklist-canonicals-redirects-url-inventory-mapping-720.webp 720w, /assets/images/blog/website-migration-seo-checklist-canonicals-redirects-url-inventory-mapping.webp 1000w" sizes="(max-width: 760px) 100vw, 760px" alt="Engineer comparing a printed URL list against a spreadsheet on a laptop" width="1000" height="562" loading="lazy" decoding="async">
  <figcaption>A URL inventory turns guesswork into a redirect map. Source: Google via <a href="https://developers.google.com/search/blog/authors/karin-gadasi" target="_blank" rel="noopener noreferrer">Official Source</a> (Official brand documentation / press asset (developers.google.com)).</figcaption>
</figure>

<p>For a Next.js or React build, list dynamic routes and the data that generates them. A product page with ten thousand variants needs a rule, not ten thousand manual rows. For Shopify, export products, collections, pages, blogs, and policy URLs. For a static marketing site, include every hand-built landing page. The inventory is done when a crawl of the old site produces no URL that is missing from the sheet.</p>

## The website migration SEO checklist: canonicals and redirects in one pass

<p>Treat redirects and canonicals as one decision, not two projects. A redirect tells a browser and a crawler that the old URL has moved. A canonical tells a crawler which URL represents the page when several URLs return content. If the two disagree, you get soft signals, delayed consolidation, and a reporting mess.</p>

<p>For every moved URL, the old path should return a single 301 to the final destination. The final destination should return 200 and carry a self-referencing canonical. Do not point a canonical at a URL that itself redirects. Do not leave an old URL returning 200 with a canonical to the new page unless you have a short, deliberate reason and a date to remove it. A 301 is the stronger, simpler signal.</p>

<p>Deploy redirect rules before DNS changes. On a Next.js site, put permanent moves in <code>next.config.js</code> or in middleware with an explicit status code, not in a client-side effect. Client-side redirects can render a flash of the old page and may not be seen by every crawler. Server or edge rules are easier to test and easier to roll back. Keep the rules in version control and review them like code.</p>

<p>Update the XML sitemap to final URLs only. Remove retired URLs. Check <code>robots.txt</code> for stray <code>Disallow</code> lines that block the new paths or the sitemap. Update internal links in navigation, footer, body copy, and structured data. Internal links that still point at old URLs create needless redirect hops and slow consolidation.</p>

<p>If the domain changes, plan the Change of Address step in Search Console for the property that is moving. If only paths change, skip that tool and rely on redirects plus the updated sitemap. For multilingual sites, keep hreflang entries on final URLs and make each language page self-canonical. A canonical that points every language to one page undoes the hreflang work.</p>

<p>Kawaki Studios builds migrations like this inside <a href="/services/custom-web-development">custom web development</a> engagements, with the redirect map reviewed before launch rather than after.</p>

## Redirect maps: status codes, chains, and the tests that catch them

<p>Use 301 for permanent moves. Use 308 when the method and body must be preserved, which matters for some API endpoints but rarely for marketing pages. Use 302 only for temporary tests. Use 410 for pages that are gone on purpose and 404 for URLs that never existed. Returning 200 with a friendly not-found page is a common mistake because it tells crawlers the page is fine.</p>

<p>Map one old URL to one final URL. Wildcards are useful for large sets, but order matters. Put specific rules before broad ones. A rule that sends every <code>/blog/*</code> path to the blog index will swallow a post that should go to a new article URL. Test the map with real examples from each rule group, including uppercase paths, trailing slashes, and query strings.</p>

<table>
<thead>
<tr>
<th>Redirect layer</th>
<th>Control</th>
<th>SEO risk if misconfigured</th>
<th>Best use</th>
</tr>
</thead>
<tbody><tr>
<td>Edge or CDN rule</td>
<td>High</td>
<td>Cache can serve an old rule after a rollback</td>
<td>High-volume host and path moves</td>
</tr>
<tr>
<td>Web server config</td>
<td>High</td>
<td>A syntax error can take the whole site down</td>
<td>Apache or Nginx fronted apps</td>
</tr>
<tr>
<td>Application router</td>
<td>Medium</td>
<td>Framework order can override a rule</td>
<td>Next.js, React, and CMS routes</td>
</tr>
<tr>
<td>Client-side redirect</td>
<td>Low</td>
<td>Crawlers may miss it and users see a flash</td>
<td>Temporary UI flows only</td>
</tr>
</tbody></table>

<p>Preserve query parameters that change the page or are required for attribution. For an old campaign URL, carry UTM and other required campaign parameters through the redirect, or capture the attribution before stripping them. Keep the canonical URL clean. Fragments are not sent to the server, so check relevant client-side anchor behaviour separately. See <a href="https://support.google.com/analytics/answer/14452452">Google Analytics guidance on redirect attribution</a>.</p>

<p>Build a test crawl that requests every old URL and checks its assigned outcome: moved pages should reach the correct live destination through one permanent redirect (301 or 308); retained pages should return their expected final response; retired pages should return the selected 404 or 410 status. Check the self-referencing canonical on indexable destinations. Follow <a href="https://developers.google.com/search/docs/crawling-indexing/site-move-with-url-changes">Google's site move guidance</a>. Add checks for redirect loops, mixed case duplicates, and links that point to a redirect instead of the final page. Run the same crawl after launch. A spreadsheet review is useful, but a crawl is the proof.</p>

<p>For application routes, <a href="/services/web-application-development">web application development</a> work should include the redirect map in the same repository as the router. That keeps the rules visible when someone changes a route six months later.</p>

## Canonicals after migration: self-references, pagination, and parameters

<p>Every indexable page should have one canonical URL. Use an absolute URL with the final scheme and host. <code>https://example.com/guides/seo-migration</code> is clear. A relative canonical, a staging host, or a URL with a session parameter is not. Template the canonical from the same source that builds the sitemap so the two cannot drift.</p>

<p>On paginated archives, each page should be self-canonical. Page two is not page one. If you canonicalize every page to the first page, you hide the deeper items from crawlers that would otherwise discover them. If the archive is thin or duplicative, consider <code>noindex</code> on later pages instead of a canonical to page one, and keep the links crawlable.</p>

<p>Faceted navigation needs a policy. A color filter that creates a useful landing page can be indexable with a self-canonical. A filter combination that creates thousands of near-duplicates should be blocked, canonicalized to the clean category, or marked <code>noindex</code>. Pick one approach per pattern and document it. Mixing approaches across templates produces conflicting signals.</p>

<p>Check the common duplicate sources: uppercase paths, trailing slashes, <code>www</code> versus non-<code>www</code>, HTTP versus HTTPS, and query parameters such as <code>?ref=</code> or <code>?sort=</code>. Redirect the variants you can. Use canonicals for the ones you cannot redirect without breaking a user flow. Do not use a canonical to fix a page that should redirect.</p>

<p>If you run Shopify, review theme templates for hardcoded canonical tags and duplicate collection URLs. If you run Next.js, review metadata generation so every route emits one canonical, not a default from a parent layout. After launch, spot-check twenty high-traffic URLs by viewing source and confirming the canonical, the status code, and the internal links.</p>

## Test in staging, then watch Search Console for 30 days

<p>Staging should be reachable only to the team. Protect it with authentication or a network rule, and keep it out of search results with <code>noindex</code> or a robots block. Test redirects with the production host header so the rules behave as they will after cutover. Crawl staging, compare the result to the old-site crawl, and fix every mismatch before DNS moves.</p>

<p>On launch day, deploy the redirect rules and canonical changes first, then change DNS. Lower the TTL on the relevant records a day before if you control them. Keep a snapshot of the old site, a database backup, and the previous redirect map. If the new site fails, you want a rollback that takes minutes, not a rebuild under pressure.</p>

<p>After launch, submit the new sitemap and check the following daily for the first week: server errors, 404 spikes, redirect chains, canonical mismatches, and blocked resources. Use Search Console page indexing reports and the crawl stats view to see how the new URLs are treated. If the domain changed, confirm the Change of Address request and keep the old domain redirecting for at least a year.</p>

### Launch-week checklist

<ul>
<li>Every old URL in the inventory has a decision and a final destination.</li>
<li>Every moved URL returns one 301 to a 200 page.</li>
<li>Every indexable page has an absolute self-referencing canonical.</li>
<li>The sitemap contains final URLs only and returns 200.</li>
<li><code>robots.txt</code> does not block the new site or the sitemap.</li>
<li>Internal links and navigation use final URLs.</li>
<li>Hreflang and language canonicals agree.</li>
<li>Staging crawl passes, including case and trailing slash tests.</li>
<li>Backups, DNS TTL, and the rollback map are ready.</li>
<li>Search Console and analytics access is confirmed for the new property.</li>
</ul>

<figure>
  <img src="/assets/images/blog/website-migration-seo-checklist-canonicals-redirects-staging-redirect-testing.webp" srcset="/assets/images/blog/website-migration-seo-checklist-canonicals-redirects-staging-redirect-testing-720.webp 720w, /assets/images/blog/website-migration-seo-checklist-canonicals-redirects-staging-redirect-testing.webp 1280w" sizes="(max-width: 760px) 100vw, 760px" alt="Developer running a redirect crawl in a terminal beside a staging browser window" width="1280" height="1008" loading="lazy" decoding="async">
  <figcaption>Crawl staging before DNS changes go live. Source: Google via <a href="https://codelabs.developers.google.com/codelabs/cloud-foundation-one" target="_blank" rel="noopener noreferrer">Official Source</a> (Official brand documentation / press asset (developers.google.com)).</figcaption>
</figure>

<p>Budget conversations differ by market. US teams often scope a migration as an audit plus a launch block plus a post-launch watch, and they expect named owners for redirects, content, and DNS. India teams often keep the same scope but split it across a smaller group, so the written map matters more. Ask for a fixed-scope quote that lists URL count, redirect complexity, QA crawls, and the post-launch window. A low quote that omits testing is not a saving; it moves the cost to lost traffic.</p>

<p>Kawaki Studios works from New Delhi with remote teams across India and abroad. If you need a migration review, a redirect map audit, or ongoing checks after launch, see <a href="/pricing">pricing</a>, <a href="/website-maintenance">website maintenance</a>, or <a href="/contact">contact</a> the studio directly.</p>

## Frequently Asked Questions

### How long should redirects stay in place?

Keep permanent redirects in place for at least a year, and longer for high-value URLs. Search engines and external links need time to update. Removing a redirect after a few weeks can resurrect old URLs and create new 404s.

### Should I use a 301 or a 302 during a migration?

Use a 301 for permanent moves. A 302 is for temporary tests or seasonal changes. If you are unsure whether a move is permanent, decide before launch; a temporary code on a permanent move slows consolidation.

### Do canonicals replace redirects?

No. A canonical is a hint about the preferred URL when more than one URL returns content. A redirect is a direct instruction that the old URL has moved. Use redirects for moved pages and self-referencing canonicals on the final pages.
