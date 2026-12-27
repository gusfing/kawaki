/* Kawaki Studios: per-slug editorial overrides for standalone service pages.
   Keeps closely related services (SEO types, automation workflows, security recovery steps)
   distinct in structure, deliverables, and FAQs instead of repeating one group template.
   Strictly uses verified facts from data/kawaki-facts.json and passes check-writing.js. */

const C = (title, body) => ({ title, body });
const S = (n, title, desc) => ({ num: n, title, desc });

const OVERRIDES = {
  'technical-seo': {
    section1Title: 'What technical SEO fixes in the code',
    overview: 'Technical SEO at Kawaki Studios works inside your templates, routing, and server configuration rather than stacking SEO plugins. We fix crawl blocks, JavaScript rendering delays, canonical conflicts, broken redirect chains, XML sitemaps, internal link depth, and JSON-LD schema so search engines index the right URLs cleanly.',
    cards: [
      C('Crawl and render hygiene', 'Clean HTTP status codes, robots rules, and server-rendered HTML crawlers can parse immediately.'),
      C('Single canonical truth', 'Self-referencing canonicals, XML sitemaps, and internal links pointing to the same final URL.'),
      C('Schema matched to page', 'Organization, Service, Article, and FAQPage JSON-LD aligned word-for-word with visible text.')
    ],
    challengeTitle: 'Why technical SEO issues accumulate quietly',
    challenge: 'Sites lose visibility slowly through duplicate parameter URLs, orphaned city or product pages, redirect hops added across migrations, and bloated client-side bundles that delay rendering. Technical SEO removes those structural bottlenecks before you spend more on content.',
    deliverables: [
      C('Crawl and indexation audit', 'Full template and Search Console review covering excluded, redirected, and non-indexed URLs.'),
      C('Canonical and redirect cleanup', 'Single-hop 301/308 redirects, clean URLs, and aligned sitemap partitioning.'),
      C('Internal link architecture', 'Important commercial pages surfaced from hubs and footers instead of buried four clicks deep.'),
      C('Core Web Vitals fixes', 'Font loading, image sizing, layout-shift prevention, and third-party script reduction.')
    ],
    archTitle: 'How a technical SEO engagement runs',
    arch: 'Four stages grounded in your Search Console coverage report, deployed on staging before production.',
    steps: [
      S(1, 'Crawl and GSC triage', 'Audit live responses, robots.txt, sitemaps, and Search Console exclusions.'),
      S(2, 'Template patches', 'Fix metadata, canonicals, headings, and internal links directly in code.'),
      S(3, 'Speed and schema', 'Prune heavy scripts, enforce semantic HTML, and verify JSON-LD graphs.'),
      S(4, 'Verification', 'Validate sitemap integrity and re-check Search Console crawl behavior.')
    ],
    faqs: [
      { q: 'What is included in a technical SEO audit and fix?', a: 'We check HTTP status codes, redirect chains, robots.txt, XML sitemap completeness, canonical tags, JavaScript rendering, Core Web Vitals, internal link depth, and JSON-LD structured data, then fix issues directly in your templates.' },
      { q: 'Do you promise first-page rankings from technical SEO?', a: 'No. Search engines decide rankings using competition and off-site signals outside our control. We commit to removing crawl, indexation, and speed barriers cleanly and reporting measurable coverage changes.' },
      { q: 'Can you fix technical SEO on Next.js, Shopify, and WordPress?', a: 'Yes. We work inside Next.js App Router, Shopify Liquid themes, static HTML pipelines, and custom WordPress setups without relying on heavy all-in-one plugins.' },
      { q: 'How is technical SEO priced?', a: 'Technical SEO is quoted per project after inspecting your Search Console report and codebase, with each fix batch agreed in writing before work starts.' }
    ]
  },

  'technical-audit': {
    section1Title: 'What our technical audit inspects',
    overview: 'A technical audit gives engineering and marketing teams a prioritized, reproducible diagnosis before committing to a rebuild or content sprint. We inspect live HTTP headers, crawl logs, Search Console exclusions, rendering behavior, script weight, and security exposure, then deliver a ranked fix specification.',
    cards: [
      C('Evidence before guesses', 'Every finding cites exact URLs, HTTP headers, template files, and Search Console counts.'),
      C('Engineering-ready tickets', 'Issues ordered by impact and effort so your developers or ours can patch them directly.'),
      C('No generic tool dumps', 'Manual code and template inspection rather than raw automated crawler exports.')
    ],
    challengeTitle: 'When a technical audit pays for itself',
    challenge: 'Publishing new pages onto a site with redirect loops, conflicting canonicals, or unrendered content wastes editorial budget. A targeted technical audit isolates why pages are discovered but not indexed or why organic clicks stall after a redesign.',
    deliverables: [
      C('Indexation and canonical report', 'Exact breakdown of 404s, redirect chains, duplicate templates, and canonical mismatches.'),
      C('Rendering and performance check', 'Inspection of DOM readiness, layout stability, oversized assets, and main-thread blocking.'),
      C('Internal link and sitemap diff', 'Gaps between published canonical URLs, HTML navigation, and XML sitemaps.'),
      C('Prioritized remediation plan', 'Concrete code-level fixes scoped into clear sprints or handed to your team.')
    ],
    archTitle: 'How the audit process works',
    arch: 'Four diagnostic steps completed with read-only access to Search Console, analytics, and your repository.',
    steps: [
      S(1, 'Access and baseline', 'Review Search Console exclusions, Analytics traffic drops, and live HTTP responses.'),
      S(2, 'Code and template review', 'Trace routing, metadata generation, and client scripts at the source.'),
      S(3, 'Findings specification', 'Document root causes, affected URL patterns, and exact remediation steps.'),
      S(4, 'Walkthrough call', 'Review priorities with your team so urgent fixes ship first.')
    ],
    faqs: [
      { q: 'How is a technical audit different from an automated SEO score?', a: 'Automated scanners flag generic warnings without reading your templates. We inspect live Googlebot responses, your codebase, and Search Console data to separate harmless exclusions from real ranking blockers.' },
      { q: 'Do we get a report we can hand to our own developers?', a: 'Yes. Every audit ends with exact file paths, URL examples, and verification checks your internal team can ship, or we can implement the fixes milestone by milestone.' },
      { q: 'How long does a technical audit take?', a: 'Timing depends on site size and template count and is confirmed after a brief discovery check of Search Console access.' }
    ]
  },

  'shopify-seo': {
    section1Title: 'What Shopify SEO fixes on a store',
    overview: 'Shopify stores commonly leak search equity through tagged collection URLs, `/collections/.../products/...` duplicate product paths, unmapped legacy blog redirects, and slow third-party app scripts. We fix these inside your Shopify Liquid theme and URL redirects rather than installing another app.',
    cards: [
      C('Clean product canonicals', 'Product cards updated to link to canonical `/products/` paths instead of nested collection URLs.'),
      C('App-bloat pruning', 'Unnecessary theme scripts and duplicate tracking pixels removed to speed up mobile product pages.'),
      C('Safe migration redirects', 'Automated redirect mapping when moving legacy WordPress or custom blogs and catalogues into Shopify.')
    ],
    challengeTitle: 'Common Shopify store SEO leaks',
    challenge: 'Out of the box, many themes generate competing variant or filter URLs, thin collection descriptions, missing Product and Offer structured data, and slow mobile interaction scores. Our Shopify SEO work repairs those template defaults at the Liquid and URL level.',
    deliverables: [
      C('Liquid theme canonical cleanup', 'Fix collection/product internal linking and pagination metadata inside `.liquid` templates.'),
      C('Blog and catalogue redirects', 'Pattern-based redirect CSVs when importing legacy posts or retiring seasonal SKUs.'),
      C('Product and FAQ schema', 'Clean JSON-LD matching visible price, availability, currency, and brand details.'),
      C('Collection content structure', 'Distinct collection headings, buying notes, and logical cross-links without keyword spam.')
    ],
    archTitle: 'How Shopify SEO improvements ship',
    arch: 'Four milestone stages tested on a duplicate Shopify theme before publishing live.',
    steps: [
      S(1, 'Store and Search Console review', 'Audit indexed `/collections/` duplicates, theme scripts, and mobile Core Web Vitals.'),
      S(2, 'Duplicate theme edits', 'Patch Liquid snippets, schema, and canonical links safely off the live store.'),
      S(3, 'Redirects and cleanup', 'Verify old blog or category redirects resolve in a single hop.'),
      S(4, 'Publish and monitor', 'Push the updated theme live and watch indexation in Search Console.')
    ],
    faqs: [
      { q: 'How do you handle duplicate collection product URLs in Shopify?', a: 'We inspect theme product-grid templates so internal links point directly to canonical `/products/<handle>` URLs rather than splitting internal signals across `/collections/<name>/products/<handle>` paths.' },
      { q: 'Can you migrate legacy blog posts to Shopify without broken links?', a: 'Yes. We map every legacy post and category URL into Shopify URL redirects before launch so old links resolve directly to their matching `/blogs/` URLs.' },
      { q: 'Do we need paid Shopify SEO apps for this?', a: 'Usually no. Fixing titles, JSON-LD, image dimensions, and canonical URLs directly inside Liquid avoids adding recurring monthly app fees and extra JavaScript.' }
    ]
  },

  'ecommerce-seo': {
    section1Title: 'What ecommerce SEO covers across catalogues',
    overview: 'Ecommerce SEO focuses on category architecture, faceted filter indexation, out-of-stock product handling, and clear structured data across Shopify, WooCommerce, and decoupled storefronts. We structure stores so category pages capture buyer searches without indexing thousands of empty filter URLs.',
    cards: [
      C('Faceted filter control', 'Prevent color, size, and sort parameters from flooding Google with duplicate low-value pages.'),
      C('Category hierarchy', 'Clear parent-to-subcategory breadcrumbs and buying descriptions written for real shoppers.'),
      C('Verified commerce schema', 'Accurate Product, Offer, price, currency, and BreadcrumbList JSON-LD on every item.')
    ],
    challengeTitle: 'Why large catalogues stall in organic search',
    challenge: 'Growing stores often have thin category hubs, overlapping product descriptions copied from suppliers, and slow JavaScript filters. Ecommerce SEO fixes crawl budget waste first so Google indexes your commercial categories and hero SKUs.',
    deliverables: [
      C('Facet and parameter rules', 'Clean `robots.txt` and canonical handling for sort, price, and attribute query strings.'),
      C('Category template upgrades', 'Unique category intros, size/specification tables, and internal sub-collection links.'),
      C('Discontinued SKU workflow', 'Clear 301/410 decisions for seasonal products so authority stays on active lines.'),
      C('Checkout-safe speed work', 'Optimised product image `srcset` loading without breaking cart or payment scripts.')
    ],
    archTitle: 'How our ecommerce SEO work progresses',
    arch: 'Four data-led stages built around your highest-margin product categories and Search Console queries.',
    steps: [
      S(1, 'Catalogue crawl', 'Map parameter bloat, duplicate product paths, and unindexed categories.'),
      S(2, 'Template and filter rules', 'Clean canonicals, breadcrumbs, and Product schema on staging.'),
      S(3, 'Category enrichment', 'Add buyer guides, specification links, and clear collection internal links.'),
      S(4, 'Release and review', 'Verify crawl stats and query impressions in Search Console after launch.')
    ],
    faqs: [
      { q: 'Should out-of-stock product pages be deleted or kept?', a: 'Temporary stockouts stay live with clear availability status; permanently discontinued SKUs redirect to the closest active replacement product or parent category.' },
      { q: 'Do you work on both Shopify and custom Next.js storefronts?', a: 'Yes. We handle Shopify Liquid themes, WooCommerce stores, and decoupled storefronts built with Next.js and the Shopify Storefront API.' },
      { q: 'How are ecommerce SEO engagements scoped?', a: 'Scope depends on SKU count, platform, and filter complexity, and is quoted per project after reviewing Search Console and staging access.' }
    ]
  },

  'perplexity-seo': {
    section1Title: 'Optimizing content structure for Perplexity citations',
    overview: 'Perplexity retrieves live web pages, scores passage relevance, and cites primary sources inline. Rather than chasing arbitrary scores, we ensure PerplexityBot can crawl cleanly, put direct verifiable answers high on the page, align Schema.org JSON-LD with visible text, and verify external profile consistency.',
    cards: [
      C('Unblocked PerplexityBot crawl', 'Explicit `robots.txt` rules and fast server-rendered HTML with zero hidden JS gates.'),
      C('Quotable passage blocks', 'Clear definitions, specification tables, and comparison points structured to survive extraction.'),
      C('Cross-web entity agreement', 'Consistent facts across your site, GitHub, directories, and documentation.')
    ],
    challengeTitle: 'Why AI citation tools skip strong businesses',
    challenge: 'Even accurate businesses get left out of AI answers when key claims sit inside vague marketing copy, contradicting listings exist on third-party directories, or bot-protection rules block retrieval crawlers.',
    deliverables: [
      C('Crawler and render check', 'Verify `PerplexityBot`, `OAI-SearchBot`, `ClaudeBot`, and `Googlebot` receive full HTML.'),
      C('Answer-first restructuring', 'Rewrite vague intros into plain, extractable definitions and factual spec blocks.'),
      C('Structured knowledge graph', 'Interlinked Organization, Service, Article, and FAQPage JSON-LD nodes.'),
      C('Baseline and repeat prompt log', 'Test a fixed prompt set before and after changes to track citation shifts honestly.')
    ],
    archTitle: 'How Perplexity and AI citation work runs',
    arch: 'Four transparent stages anchored in repeatable prompt testing rather than guesswork.',
    steps: [
      S(1, 'Prompt baseline', 'Run buyer prompts across Perplexity, ChatGPT Search, and AI Overviews.'),
      S(2, 'Crawl and clarity fixes', 'Verify bot access, `llms.txt`, and answer-first HTML structure.'),
      S(3, 'Corroboration', 'Align third-party profiles, documentation, and verified case studies.'),
      S(4, 'Re-measure', 'Re-run the same prompt panel and log cited URLs and accuracy.')
    ],
    faqs: [
      { q: 'Can you guarantee Perplexity will cite our website?', a: 'No agency can guarantee citations in Perplexity or any generative engine. We remove crawl blockers, improve factual extractability, and strengthen corroborated third-party presence so models have clear reasons to cite you.' },
      { q: 'Does blocking GPTBot hurt Perplexity visibility?', a: 'Perplexity uses its own `PerplexityBot` crawler as well as live search retrieval, so checking each crawler policy explicitly in `robots.txt` avoids accidental blocks.' },
      { q: 'How do you measure Perplexity SEO results?', a: 'We combine Search Console referral/impression trends with a fixed monthly prompt set logging whether your brand is mentioned, where it appears, and which URLs are cited.' }
    ]
  },

  'website-maintenance': {
    section1Title: 'What ongoing website maintenance covers',
    overview: 'Website maintenance keeps production sites secure, fast, and upgradable after launch without waiting for an emergency. We cover Next.js, Node.js, and WordPress dependency patching, off-site backup verification, uptime and error checks, broken-link/redirect hygiene, and predictable monthly retainers.',
    cards: [
      C('Patching without surprises', 'Security advisories triaged quickly; routine dependency updates batched on staging first.'),
      C('Verified off-site backups', 'Automated database and media backups stored off the host and test-restored periodically.'),
      C('Clear SLA boundaries', 'Written response windows, staging checks, and exact scope defined before retainer billing starts.')
    ],
    challengeTitle: 'Why unmaintained websites silently break',
    challenge: 'Skipped Next.js security advisories, unmonitored SSL renewals, plugin drift, and broken contact webhooks often go unnoticed until enquiries stop or Search Console flags spam. Structured website maintenance keeps small updates routine.',
    deliverables: [
      C('Framework and CVE patching', 'Urgent security updates applied cleanly for Next.js, Node.js, and WordPress core/plugins.'),
      C('Uptime and form monitoring', 'Automated alerts if critical routes, checkout steps, or lead forms fail.'),
      C('Backup and rollback readiness', 'Versioned Git history paired with off-server database and file snapshots.'),
      C('Search and speed checkups', 'Monthly review of Search Console 404s, sitemap health, and Core Web Vitals drift.')
    ],
    archTitle: 'How monthly maintenance operates',
    arch: 'Four recurring disciplines agreed in a plain website maintenance agreement with no lock-in.',
    steps: [
      S(1, 'Baseline audit', 'Document stack versions, backup locations, DNS, and critical enquiry paths.'),
      S(2, 'Staging pipeline', 'Ensure every dependency or template change tests on staging before live.'),
      S(3, 'Routine cadence', 'Scheduled updates, backup test restores, and Search Console checks.'),
      S(4, 'Monthly notes', 'Plain summary of patches shipped, incidents caught, and hours remaining.')
    ],
    faqs: [
      { q: 'What should a website maintenance agreement include?', a: 'A clear agreement states which stack components are covered, response windows for outages versus small edits, backup frequency and storage location, staging rules, and how unused hours or extra work are handled.' },
      { q: 'Do you maintain Next.js apps as well as WordPress sites?', a: 'Yes. We run patch workflows for Next.js and Node.js applications as well as custom WordPress and Shopify stores.' },
      { q: 'How are website maintenance packages priced?', a: 'Essential is ₹10,000/month for website care and local SEO; Growth is ₹20,000/month for SEO, website updates and content. Exact scope is agreed after review.' }
    ]
  },

  'website-security-maintenance': {
    section1Title: 'What security maintenance keeps closed',
    overview: 'Security maintenance combines regular software patching, file-integrity monitoring, least-privilege access reviews, and tested off-site backups so cleaned sites stay clean. It closes the gap between a one-off malware cleanup and ongoing operational safety.',
    cards: [
      C('Integrity and access checks', 'Watch for modified core files, rogue admin accounts, and unexpected scheduled tasks.'),
      C('Timely CVE patching', 'Close known theme, plugin, and framework vulnerabilities before automated scanners exploit them.'),
      C('Tested recovery path', 'Off-site backups verified by actual test restores rather than assumed to work.')
    ],
    challengeTitle: 'Why a clean site gets reinfected later',
    challenge: 'Sites cleaned once often get hit again months later because an abandoned plugin remained unpatched, an old FTP/cPanel password stayed active, or backups sat on the same compromised server.',
    deliverables: [
      C('Weekly patch cadence', 'Review and test core, plugin, and dependency updates on staging.'),
      C('Admin and credential hygiene', 'Enforce two-factor sign-in, remove dormant accounts, and tighten file permissions.'),
      C('Security log monitoring', 'Watch failed login spikes, modified PHP files, and Search Console security notices.'),
      C('Isolated backup checks', 'Store encrypted backups off-server and verify restoration readiness periodically.')
    ],
    archTitle: 'How ongoing security maintenance runs',
    arch: 'Four steady checks designed to stop reinfection and keep recovery simple if hosting hardware fails.',
    steps: [
      S(1, 'Hardening baseline', 'Lock permissions, verify core checksums, and move backups off-server.'),
      S(2, 'Patch schedule', 'Test security releases and minor updates on staging every cycle.'),
      S(3, 'Integrity review', 'Audit admin users, cron hooks, and modified files regularly.'),
      S(4, 'Incident readiness', 'Keep documented DNS, repo, and backup restore steps ready.')
    ],
    faqs: [
      { q: 'How is security maintenance different from one-time malware removal?', a: 'Malware removal cleans an active infection and closes the current entry point; security maintenance keeps updates, user audits, and off-site backups running month after month so new vulnerabilities do not reopen it.' },
      { q: 'Can you look after security maintenance for a site you did not build?', a: 'Yes. We start with a baseline audit of files, users, plugins, and hosting configuration, fix any leftover risk, and put the site onto a regular patch schedule.' },
      { q: 'What happens if an issue is detected between monthly checks?', a: 'Active security alerts and malicious redirects are prioritized under agreed response rules in your maintenance scope.' }
    ]
  },

  'website-backup-setup': {
    section1Title: 'What reliable backup architecture includes',
    overview: 'A real backup setup never leaves database dumps and site files sitting inside the same hosting directory an attacker or disk failure can wipe. We set up automated, incremental off-site backups with clear retention rules and verify that a clean database and media restore actually boots on staging.',
    cards: [
      C('Stored off the server', 'Encrypted database and media snapshots kept separate from your primary web host.'),
      C('Both files and database', 'Code, uploaded media, environment templates, and relational tables backed up in sync.'),
      C('Proven by test restore', 'A backup only counts once we restore it onto a test target and verify login and pages work.')
    ],
    challengeTitle: 'Why default host backups fail when you need them',
    challenge: 'Shared hosting plans often overwrite daily backups with infected copies after seven days, omit environment configuration, or lock accounts during abuse suspensions. Off-site backup setup keeps a clean copy under your control.',
    deliverables: [
      C('Automated backup schedule', 'Daily database snapshots and regular media/file syncs sized to your change rate.'),
      C('Retention and rotation rules', 'Layered daily and weekly restore points so silent infections do not overwrite clean history.'),
      C('Off-server storage config', 'Credentials scoped to append/write cleanly inside accounts your business owns.'),
      C('Restore runbook', 'Step-by-step tested instructions so any engineer can rebuild quickly.')
    ],
    archTitle: 'How we configure and test backups',
    arch: 'Four steps ending with a verified test restore before we consider backup setup finished.',
    steps: [
      S(1, 'Inventory data', 'Map databases, uploaded media folders, cron state, and DNS/env dependencies.'),
      S(2, 'Configure off-site sync', 'Automate encrypted snapshots to isolated storage you control.'),
      S(3, 'Test restore', 'Spin up a staging restore from backup to verify integrity and completeness.'),
      S(4, 'Document runbook', 'Deliver credentials, alert hooks, and step-by-step restore notes.')
    ],
    faqs: [
      { q: 'Why are hosting-panel backups not enough on their own?', a: 'If a hosting account is compromised or suspended, backups stored inside the same account can be deleted, corrupted, or inaccessible right when you need them.' },
      { q: 'How often should a business website be backed up?', a: 'Sites with daily orders, bookings, or form leads typically need daily database snapshots; code belongs in Git with media synced incrementally.' },
      { q: 'Do you test that the backup actually works?', a: 'Yes. Every backup setup includes a verification restore onto staging to confirm the database imports cleanly and pages render without missing assets.' }
    ]
  },

  'website-backup-restoration': {
    section1Title: 'How safe backup restoration works',
    overview: 'Restoring a broken or hacked site carelessly can overwrite recent orders or restore the exact backdoor that caused the breach. We audit available snapshots first, separate clean media from corrupted files, restore database tables cleanly on staging, and close the entry point before switching traffic.',
    cards: [
      C('Pre-restore forensic diff', 'Compare backups against clean core releases so hidden shells are not restored onto production.'),
      C('Preserve newer data', 'Carefully reconcile recent leads or ecommerce orders when restoring from an older snapshot.'),
      C('Staged cutover', 'Verify database integrity, links, and forms on staging before replacing live traffic.')
    ],
    challengeTitle: 'Risks of blind one-click backup restores',
    challenge: 'Blindly clicking restore inside a hosting panel often wipes days of customer orders and still leaves malicious cron tasks or outdated plugins in place, leading to immediate re-compromise.',
    deliverables: [
      C('Snapshot cleanliness check', 'Inspect candidate backups for injected admin users, modified PHP, and spam records.'),
      C('Clean database and file restore', 'Rebuild core code from official sources, restore clean uploads, and re-import verified tables.'),
      C('Entry-point remediation', 'Update vulnerable packages, rotate DB/API credentials, and harden directories post-restore.'),
      C('Broken URL and DNS checks', 'Confirm clean SSL, canonical URLs, and working forms immediately after cutover.')
    ],
    archTitle: 'Four stages of clean website restoration',
    arch: 'A careful recovery workflow designed to restore your site cleanly without losing preventable data.',
    steps: [
      S(1, 'Preserve current state', 'Snapshot existing broken files and databases before touching anything.'),
      S(2, 'Vet clean backup', 'Identify the newest clean snapshot and scan it for residual backdoors.'),
      S(3, 'Stage and patch', 'Restore onto staging, update vulnerable code, and rotate credentials.'),
      S(4, 'Verify and go live', 'Confirm checkout, forms, and Search Console status after switch-over.')
    ],
    faqs: [
      { q: 'What if our only backup is already infected?', a: 'We combine clean core files from official releases with cleaned uploaded media and sanitized database exports rather than restoring infected executables.' },
      { q: 'Can you keep orders placed after the backup date?', a: 'In many WordPress and WooCommerce cases, we can inspect and export legitimate recent orders or form entries separately before re-importing.' },
      { q: 'How quickly do you start an urgent restoration?', a: 'Outages and compromised live sites are prioritized; send your domain and hosting status via WhatsApp or the contact form so we can review immediately.' }
    ]
  },

  'website-database-recovery': {
    section1Title: 'What database recovery cleans and repairs',
    overview: 'Malicious redirects, spam links, and site outages frequently live inside database tables (`wp_options`, `wp_posts`, `wp_users`, `siteurl`) rather than visible files alone. We isolate injected payloads, purge rogue administrator records, repair corrupted tables, and restore clean site data without dropping legitimate content.',
    cards: [
      C('Targeted table cleanup', 'Strip injected scripts, spam rows, and tampered option records while keeping real posts and orders.'),
      C('Rogue account purge', 'Remove unauthorized admin users, expired session tokens, and malicious scheduled events.'),
      C('Pre-edit safety dump', 'Take a full isolated export before running any cleanup or table repair query.')
    ],
    challengeTitle: 'Signs the infection or break is in your database',
    challenge: 'Even after replacing every PHP file, sites keep redirecting visitors or showing Japanese spam titles because injected scripts remain stored inside post bodies, widget options, or cron rows in the database.',
    deliverables: [
      C('Database injection audit', 'Search posts, metadata, options, and user tables for obfuscated JS/PHP payloads.'),
      C('Rogue admin and cron purge', 'Delete unauthorized user accounts and malicious scheduled hooks.'),
      C('Corrupted table repair', 'Fix broken indexes, crashed MySQL/PostgreSQL tables, and mismatched table prefixes.'),
      C('Post-cleanup hardening', 'Rotate database passwords, salt keys, and block unauthorized write paths.')
    ],
    archTitle: 'How database recovery proceeds safely',
    arch: 'Four controlled steps executed on a verified copy before touching production tables.',
    steps: [
      S(1, 'Full safety export', 'Take an untouched copy of the live database before inspecting or editing rows.'),
      S(2, 'Audit and strip', 'Locate injected spam posts, `base64`/`eval` rows, and unauthorized users.'),
      S(3, 'Verify on staging', 'Test the cleaned database against clean code to confirm zero redirects remain.'),
      S(4, 'Rotate and restore', 'Swap database credentials, update salts, and switch production cleanly.')
    ],
    faqs: [
      { q: 'Will database cleanup delete our blog posts or WooCommerce orders?', a: 'No. We audit queries on a cloned copy first and remove only injected payloads, spam rows, and unauthorized users while keeping legitimate content intact.' },
      { q: 'Why did replacing WordPress files fail to stop our redirect?', a: 'Many attacks write malicious `<script>` tags or tampered `siteurl` values straight into `wp_options` or `wp_posts`, which survive a file-only cleanup.' },
      { q: 'Do you repair non-WordPress PostgreSQL or MySQL databases too?', a: 'Yes. We inspect and recover MySQL and PostgreSQL databases for custom Node.js, PHP, and web application setups as well.' }
    ]
  },

  'website-security-audit': {
    section1Title: 'What a website security audit inspects',
    overview: 'A website security audit gives you an unvarnished view of exposed endpoints, vulnerable dependencies, weak access controls, and potential persistence paths before an incident forces downtime. We inspect your codebase, dependencies, server headers, user roles, and database permissions, delivering a ranked fix list.',
    cards: [
      C('Code and dependency scan', 'Check framework packages, themes, plugins, and API handlers against known vulnerabilities.'),
      C('Auth and role review', 'Inspect admin accounts, API tokens, webhook signature checks, and upload validation.'),
      C('Ranked remediation list', 'Concrete patches ordered from immediate critical exposure down to routine hygiene.')
    ],
    challengeTitle: 'What automated scanners usually miss',
    challenge: 'Surface scanners miss business-logic auth flaws, unverified webhooks, leaked `.env` or backup archives, and dormant backdoors hidden inside legitimate directories. Manual code and server-config review catches what point-and-click plugins skip.',
    deliverables: [
      C('Application and dependency audit', 'Identify outdated WordPress plugins, Next.js CVEs, and exposed configuration files.'),
      C('Access and secrets check', 'Audit admin users, API permissions, CORS headers, and repository secret hygiene.'),
      C('File integrity verification', 'Verify core checksums and inspect upload/writable directories for suspicious scripts.'),
      C('Actionable fix roadmap', 'Clear remediation steps ready for your developers or ours to patch immediately.')
    ],
    archTitle: 'How the security audit is run',
    arch: 'Four read-only inspection stages ending with a plain remediation walkthrough.',
    steps: [
      S(1, 'Scope and inventory', 'Map codebase, hosting environment, domains, plugins, and admin users.'),
      S(2, 'Code and config inspection', 'Check auth boundaries, inputs, checksums, and dependency CVEs.'),
      S(3, 'Findings report', 'Rank issues by exploitability and impact with concrete fix instructions.'),
      S(4, 'Patch verification', 'Optional re-test once your team or ours deploys the fixes.')
    ],
    faqs: [
      { q: 'Does a website security audit require taking our site offline?', a: 'No. We inspect a copy of the codebase, read-only server/admin settings, and public headers without disrupting live visitors.' },
      { q: 'Can you also fix the issues found in the audit?', a: 'Yes. You can have your own team implement the ranked fix list, or hire us per milestone to patch and harden the site directly.' },
      { q: 'Is this useful before launching a site or after inheriting an agency build?', a: 'Yes. Pre-launch and handoff audits frequently catch leftover test admin accounts, hardcoded keys, and unverified endpoints.' }
    ]
  },

  'website-security': {
    section1Title: 'Complete website security engineering',
    overview: 'Website security at Kawaki Studios covers both proactive hardening and active incident cleanup across WordPress, WooCommerce, and custom Node.js/Next.js apps. We lock down weak permissions, validate webhook and form inputs, verify clean backups, and remove malicious backdoors when sites are already hit.',
    cards: [
      C('Proactive hardening', 'Disable risky upload execution, rotate credentials, and enforce strict security headers.'),
      C('Clean code boundaries', 'Server-side input validation, verified webhooks, and minimal third-party scripts.'),
      C('Fast recovery ready', 'Isolated off-site backups and documented recovery workflows before anything goes wrong.')
    ],
    challengeTitle: 'Why security plugins alone leave sites exposed',
    challenge: 'Installing a security plugin does not fix vulnerable custom code, shared hosting neighbor leaks, leaked `.env` keys, or dormant backdoor files. Durable website security fixes server permissions, code validation, and update discipline together.',
    deliverables: [
      C('Vulnerability remediation', 'Remove abandoned plugins, update vulnerable frameworks, and patch auth bypasses.'),
      C('Directory and header hardening', 'Block PHP execution in upload folders and enforce strict HTTP security headers.'),
      C('Malware and backdoor cleanup', 'Verify checksums and clean malicious redirects or spam injections when already compromised.'),
      C('Backup and monitoring setup', 'Off-site snapshot automation and uptime/change alerts you control.')
    ],
    archTitle: 'Four-part website security workflow',
    arch: 'From auditing existing exposure to maintaining clean updates and tested backups.',
    steps: [
      S(1, 'Audit', 'Review codebase, dependencies, users, permissions, and hosting setup.'),
      S(2, 'Clean and patch', 'Eliminate malicious code if present and upgrade vulnerable components.'),
      S(3, 'Harden', 'Enforce least-privilege permissions, 2FA, and strict headers.'),
      S(4, 'Monitor', 'Verify off-site backups and watch Search Console and uptime alerts.')
    ],
    faqs: [
      { q: 'Do you handle both preventing hacks and cleaning compromised sites?', a: 'Yes. We harden clean sites before launch or after handoff, and handle full malware, backdoor, and spam cleanup for sites that have already been compromised.' },
      { q: 'Do you work on custom Next.js applications as well as WordPress?', a: 'Yes. For Next.js and Node.js apps we audit API routes, auth checks, webhook verification, and framework CVE patches; for WordPress we audit core, themes, plugins, and server rules.' },
      { q: 'Can anyone guarantee a website can never be hacked?', a: 'No honest engineer guarantees zero future risk, because new software vulnerabilities appear over time. What we build is layered hardening plus tested off-site backups so threats are blocked or caught fast.' }
    ]
  },

  'website-recovery': {
    section1Title: 'Emergency website recovery without data loss',
    overview: 'When a site goes down from a failed update, hosting crash, malware lockout, or corrupted database, recovery starts with preserving whatever remains intact. We isolate a full copy, trace what broke or let attackers in, rebuild clean application code, and bring the live domain back online safely.',
    cards: [
      C('Preserve first, fix second', 'Full disk and database copy taken before running repairs so nothing recoverable is lost.'),
      C('Root cause verified', 'Whether a bad migration, crashed table, or hack, we fix the cause before re-enabling traffic.'),
      C('Search status protected', 'Restore clean canonical URLs and request Google Safe Browsing / spam re-review if flagged.')
    ],
    challengeTitle: 'What goes wrong during rushed site recoveries',
    challenge: 'Re-uploading old files blindly or clicking host resets can wipe live orders, trigger redirect loops, or leave malicious backdoors behind. Methodical website recovery restores stability and search trust together.',
    deliverables: [
      C('Diagnostic triage', 'Identify server errors, PHP/Node crashes, corrupted database tables, or malicious files.'),
      C('Clean core and asset rebuild', 'Restore clean framework/CMS files, verified uploads, and sanitized database rows.'),
      C('DNS, SSL, and form checks', 'Verify HTTPS certificates, mail delivery, webhooks, and critical conversion paths.'),
      C('Blacklist and GSC review', 'Clean injected spam URLs and submit reconsideration or warning-removal requests.')
    ],
    archTitle: 'How website recovery steps run',
    arch: 'Four structured phases designed to minimize downtime while ensuring the site stays up cleanly.',
    steps: [
      S(1, 'Triage and snapshot', 'Take a safe snapshot and inspect error logs, DNS, and file changes.'),
      S(2, 'Rebuild clean core', 'Restore verified application code and sanitize database tables.'),
      S(3, 'Stage and harden', 'Test pages and forms on staging, rotate keys, and patch the entry point.'),
      S(4, 'Restore and monitor', 'Point traffic live and verify Search Console crawlability.')
    ],
    faqs: [
      { q: 'What kinds of website breakdowns do you recover?', a: 'We recover sites taken down by failed WordPress or Next.js upgrades, corrupted databases, hosting suspensions, and malware or backdoor infections.' },
      { q: 'Can you recover a site if we have no recent backup?', a: 'Often yes. Even without a backup, we can frequently rebuild clean CMS/framework code around recovered uploads and sanitized database records.' },
      { q: 'How do we start an urgent website recovery?', a: 'Message us on WhatsApp or via the contact page with the domain, symptoms, and hosting status so we can triage quickly.' }
    ]
  },

  'website-malware-removal': {
    section1Title: 'Complete malware and backdoor eradication',
    overview: 'Surface scanners miss obfuscated PHP backdoors, rogue cron jobs, and conditional mobile redirects. Our website malware removal verifies core checksums, inspects themes, plugins, and databases line by line, deletes every persistence vector, hardens file permissions, and clears browser warnings.',
    cards: [
      C('Every persistence vector checked', 'Files, database options, admin accounts, `.htaccess`, and scheduled tasks audited together.'),
      C('Entry point patched', 'Cleanup finishes only when we know and close how the attacker got in.'),
      C('Google warning cleanup', 'File Search Console and Safe Browsing reviews once the domain is verifiably clean.')
    ],
    challengeTitle: 'Why automated malware plugins fail to clean infections',
    challenge: 'Attackers design backdoors specifically to bypass signature scanners and re-download payloads whenever surface files are deleted. Complete cleanup requires comparing against official source checksums and auditing server/database state.',
    deliverables: [
      C('Checksum and file forensic pass', 'Replace tampered core/plugin files with verified originals and strip unknown scripts.'),
      C('Malicious redirect and spam purge', 'Remove conditional search redirects, injected spam pages, and rogue sitemaps.'),
      C('Database and user cleanup', 'Eliminate injected DB scripts, rogue admin users, and malicious cron hooks.'),
      C('Hardening and credential rotation', 'Rotate salts, DB passwords, FTP/SSH keys, and restrict upload execution.')
    ],
    archTitle: 'How we remove malware and prevent recurrence',
    arch: 'Four stages from containment and forensic cleaning to hardening and Search Console clearance.',
    steps: [
      S(1, 'Snapshot and isolate', 'Save a pre-cleanup backup and trace recently modified files and logs.'),
      S(2, 'Clean files and DB', 'Remove backdoors, redirects, spam entries, and rogue admin users.'),
      S(3, 'Close the entry point', 'Patch outdated software, lock directory execution, and rotate all secrets.'),
      S(4, 'Clear warnings', 'Verify zero redirects remain and submit Google Safe Browsing / GSC review.')
    ],
    faqs: [
      { q: 'Do you handle non-WordPress malware removal too?', a: 'Yes. Alongside WordPress and WooCommerce, we clean compromised custom PHP sites and infected static/Node.js hosting directories.' },
      { q: 'How do you make sure the malware does not return next week?', a: 'We locate and remove hidden backdoors in files, databases, and cron jobs, patch the vulnerable plugin or password leak, and rotate every hosting and database credential.' },
      { q: 'Will Google remove our hacked warning after cleanup?', a: 'Once all malicious redirects and injected pages are removed and verified clean, we help file the Search Console security review so Google re-crawls and clears the flag.' }
    ]
  },

  'whatsapp-automation': {
    section1Title: 'What WhatsApp automation reliably handles',
    overview: 'WhatsApp automation at Kawaki Studios connects the official WhatsApp Business Cloud API to your website forms, CRM, and booking workflows. We build instant lead acknowledgements, qualification prompts, appointment reminders, and clean human handovers without risking banned unofficial scraper tools.',
    cards: [
      C('Official Cloud API only', 'Built on Meta-approved webhooks and message templates so your business number stays compliant.'),
      C('Synced to your CRM', 'Every WhatsApp reply, contact detail, and enquiry status logged straight to your database or sheet.'),
      C('Clear human takeover', 'Automated routing passes qualified buyers to your team without trapping users in dead loops.')
    ],
    challengeTitle: 'Where DIY WhatsApp bots break down',
    challenge: 'Unofficial browser-extension bots get business numbers banned, while rigid menus frustrate serious buyers. Properly engineered WhatsApp automation validates incoming webhooks, uses approved templates outside 24-hour windows, and hands off cleanly.',
    deliverables: [
      C('Instant lead follow-up', 'Send structured welcome details within seconds when a prospect submits a site form.'),
      C('Guided enquiry qualification', 'Collect project type, city, or budget cleanly before routing to the right salesperson.'),
      C('Booking and payment reminders', 'Automated appointment confirmations, reschedule links, and order status updates.'),
      C('Webhook error logging', 'Signature verification, retry handling, and team alerts if message delivery fails.')
    ],
    archTitle: 'How WhatsApp automation is built',
    arch: 'Four milestone steps using n8n, Make.com, or custom Node.js webhook services inside accounts you own.',
    steps: [
      S(1, 'Workflow and template map', 'Define triggers, approved WhatsApp template messages, and human handover rules.'),
      S(2, 'Cloud API setup', 'Configure Meta Business verification, phone number webhooks, and API credentials.'),
      S(3, 'Integration build', 'Wire WhatsApp events to your forms, CRM, calendar, or Google Sheets.'),
      S(4, 'Test and handoff', 'Test opt-outs, failures, and live handovers before turning on production.')
    ],
    faqs: [
      { q: 'Do you use unofficial WhatsApp automation tools?', a: 'No. We integrate exclusively with the official WhatsApp Business Cloud API so your number stays within Meta rules and avoids sudden account bans.' },
      { q: 'Can WhatsApp automation connect to our website forms and CRM?', a: 'Yes. Website lead forms, Shopify order events, and booking calendars can trigger WhatsApp messages and log replies straight into your CRM or database.' },
      { q: 'What happens when a customer asks a complex question?', a: 'The workflow detects out-of-scope or high-value messages and routes the thread directly to a named person on your team with full context.' }
    ]
  },

  'ai-chatbot-development': {
    section1Title: 'AI chatbot engineering grounded in your data',
    overview: 'An AI chatbot earns trust when it answers accurately from your real documentation, cites what it used, refuses questions it cannot verify, and hands qualified leads to your team cleanly. We build retrieval-backed web and WhatsApp assistants with strict input validation and conversation logging.',
    cards: [
      C('Retrieval over guessing', 'Answers pulled from your approved docs, product catalogues, and pricing rules.'),
      C('Bounded tool actions', 'Booking, lookup, and lead-capture calls validated via strict schemas with narrow permissions.'),
      C('Clear human escalation', 'Confidence drops or complex billing questions route immediately to your team.')
    ],
    challengeTitle: 'Why generic website chatbots annoy buyers',
    challenge: 'Unbounded chatbots invent fake discounts, fail to capture usable contact details, and force visitors through annoying generic prompts. Production AI chatbot development pairs tight retrieval boundaries with deterministic form/CRM fallback.',
    deliverables: [
      C('Knowledge ingestion pipeline', 'Clean indexing of your FAQs, service docs, catalogues, and case studies.'),
      C('Web and WhatsApp interface', 'Fast, accessible chat widget or WhatsApp Cloud API endpoint matched to your site.'),
      C('Lead and booking tool calls', 'Structured enquiry capture synced with your email, CRM, or calendar API.'),
      C('Evaluation test suite', 'Test real customer prompts and refusal cases before launch and after prompt updates.')
    ],
    archTitle: 'How we build an AI chatbot',
    arch: 'Four controlled milestones with your team approving retrieval sources and handover rules early.',
    steps: [
      S(1, 'Scope and guardrails', 'Define allowed topics, refusal rules, and escalation triggers.'),
      S(2, 'Knowledge indexing', 'Structure verified pages and docs into retrievable, versioned chunks.'),
      S(3, 'Chat and tool build', 'Build the retrieval pipeline, UI widget, and CRM/calendar tool calls.'),
      S(4, 'Eval and monitor', 'Test against adversarial questions, launch on staging, and review transcripts.')
    ],
    faqs: [
      { q: 'How do you stop an AI chatbot from inventing prices or policies?', a: 'We ground responses strictly in retrieved snippets from your verified documents, validate structured tool outputs, and instruct the assistant to escalate to a person whenever sources do not answer.' },
      { q: 'Which models do you use for AI chatbot development?', a: 'We keep the model layer swappable behind clean API boundaries so cost, speed, and quality can adjust as providers change without rewriting your chat workflow.' },
      { q: 'How much does an AI chatbot project cost?', a: 'Chatbot builds are quoted per project based on retrieval sources, channels (web or WhatsApp), and CRM integrations, billed by milestone.' }
    ]
  },

  'ai-agent-development': {
    section1Title: 'Bounded AI agents built for real operations',
    overview: 'Production AI agents fail when given unconstrained autonomy over business tools. We engineer deterministic six-stage agent pipelines where rule engines filter routine events first, language models handle unstructured classification or drafting, and high-consequence writes require human sign-off.',
    cards: [
      C('Schema-enforced tools', 'Every tool argument validated strictly before touching your database, email, or CRM.'),
      C('Human approval gates', 'Refunds, bulk sends, and destructive mutations pause for operator confirmation.'),
      C('Retry and audit logs', 'Idempotent execution, jittered backoff on API errors, and full action traces.')
    ],
    challengeTitle: 'Why demo agents break in production',
    challenge: 'Notebook demos rarely handle duplicate webhooks, API rate limits, prompt injection inside user emails, or partial failures halfway through a multi-step workflow. Our AI agent architecture wraps models inside deterministic software guardrails.',
    deliverables: [
      C('Bounded action architecture', 'Clear state machine separating read-only lookups from human-approved write actions.'),
      C('n8n, Python, or Node.js runtime', 'Deployed inside your own infrastructure or accounts with full source ownership.'),
      C('Golden evaluation dataset', 'Repeatable offline tests measuring task completion and guardrail compliance.'),
      C('Cost and timeout controls', 'Per-run token budgets, loop limits, and Slack/WhatsApp/email failure alerts.')
    ],
    archTitle: 'How AI agent development runs',
    arch: 'Four engineering milestones moving from evaluation criteria to monitored production workflows.',
    steps: [
      S(1, 'Boundary spec', 'Document tool permissions, failure modes, and human-in-the-loop checkpoints.'),
      S(2, 'Eval harness', 'Build a real sample dataset of inputs, edge cases, and expected tool calls.'),
      S(3, 'Guardrailed build', 'Implement deterministic filters, schema validation, and idempotent writes.'),
      S(4, 'Shadow launch', 'Run in draft/approval mode on real inputs before enabling live writes.')
    ],
    faqs: [
      { q: 'When should we use a deterministic workflow instead of an AI agent?', a: 'If inputs follow predictable fields and rules, use deterministic automation (n8n, Make.com, or code): it is faster, cheaper, and repeatable. Use an AI agent only where unstructured text needs classification or synthesis.' },
      { q: 'How do you prevent infinite loops or runaway API bills?', a: 'Every agent enforces strict step caps, per-request timeouts, schema checks, and token budgets outside the model prompt.' },
      { q: 'Can we swap LLM providers later?', a: 'Yes. Tool definitions and state logic sit in standard TypeScript, Python, or n8n layers so model providers can be changed without rebuilding workflows.' }
    ]
  },

  'n8n-automation': {
    section1Title: 'Self-hosted and cloud n8n workflow engineering',
    overview: 'Teams move to n8n when Zapier or brittle manual spreadsheets get too expensive or restrictive. We design maintainable n8n workflows with custom JavaScript/HTTP nodes, signature-verified webhooks, error-trigger alerts, and clean documentation inside your own n8n instance.',
    cards: [
      C('Lower cost at scale', 'Complex branching and loops without paying per-step markups on high-volume runs.'),
      C('Custom HTTP and code nodes', 'Clean JavaScript transforms and authenticated REST calls when native nodes fall short.'),
      C('Explicit error workflows', 'Dedicated error triggers notify a named operator with the failing payload and execution link.')
    ],
    challengeTitle: 'Why tangled n8n canvases fail silently',
    challenge: 'Quickly clicked-together n8n graphs often lack webhook validation, swallow API timeouts silently, or duplicate records when webhooks retry. We structure modular sub-workflows with idempotency checks and readable naming.',
    deliverables: [
      C('Modular n8n workflows', 'Clean sub-workflows for lead routing, invoicing, reporting, and AI classification.'),
      C('Webhook security and retries', 'HMAC/header checks, deduplication keys, and safe retry backoff.'),
      C('Error-handling workflow', 'Central alert channel catching execution failures with clear context.'),
      C('Self-hosted or Cloud setup', 'Configured in your own n8n workspace with exported JSON backups in Git.')
    ],
    archTitle: 'How our n8n builds ship',
    arch: 'Four stages delivering documented workflows you can inspect, back up in Git, and modify safely.',
    steps: [
      S(1, 'Process audit', 'Map triggers, data volume, API auth, and edge cases before opening n8n.'),
      S(2, 'Prototype workflow', 'Build and test the core workflow on real sample payloads.'),
      S(3, 'Hardening and alerts', 'Add error workflows, rate-limit pauses, and webhook verification.'),
      S(4, 'Documentation and walkthrough', 'Export workflow JSONs, document credentials, and train your team.')
    ],
    faqs: [
      { q: 'Can you migrate our existing Zapier workflows to n8n?', a: 'Yes. We audit active Zaps, eliminate redundant steps, rebuild them cleanly as modular n8n workflows, and run both in parallel briefly to verify parity.' },
      { q: 'Should we run n8n Cloud or self-host?', a: 'n8n Cloud is quickest to start with minimal ops; self-hosting makes sense when privacy rules, high run counts, or custom packages require your own server.' },
      { q: 'Who owns the workflows when the project ends?', a: 'Everything runs inside your own n8n account and is exported cleanly as versioned JSON workflows with setup notes.' }
    ]
  },

  'google-business-profile-optimization': {
    section1Title: 'Google Business Profile cleanup and local alignment',
    overview: 'Google Business Profile optimization ensures your profile categories, service areas, hours, photos, and website landing pages tell Google Maps and local search the exact same story. We fix suspended or half-filled profiles, clean mismatched directory listings, and build a sustainable review workflow.',
    cards: [
      C('Accurate categories and services', 'Primary and secondary categories, service descriptions, and attributes aligned with real buyer searches.'),
      C('Matching NAP across directories', 'Name, address, phone, and website URL corrected across key local directories.'),
      C('Website local alignment', 'Location pages, contact details, and LocalBusiness schema matching your profile character for character.')
    ],
    challengeTitle: 'Why Maps visibility drops even with a live profile',
    challenge: 'Duplicate old listings, conflicting phone numbers on directories, thin category selection, missing service descriptions, and unanswered customer reviews dilute local trust. Cleaning those mismatches gives Google Maps clear confidence.',
    deliverables: [
      C('Full GBP profile audit', 'Categories, services, service-area boundaries, attributes, Q&A, and photo quality review.'),
      C('Duplicate and citation cleanup', 'Identify conflicting directory records and update core local citations cleanly.'),
      C('Website LocalBusiness schema', 'Verify JSON-LD address, opening hours, geo coordinates, and Google Maps CID links.'),
      C('Review request and reply guide', 'Practical templates so your team captures and answers real customer reviews consistently.')
    ],
    archTitle: 'Four-stage Google Business Profile workflow',
    arch: 'Grounded in Google guidelines with zero fake addresses, keyword-stuffed names, or bought reviews.',
    steps: [
      S(1, 'Audit and verify', 'Check live profile, duplicates, directory NAP consistency, and website links.'),
      S(2, 'Profile cleanup', 'Update primary/secondary categories, services, descriptions, and UTM tracking.'),
      S(3, 'Site and citation alignment', 'Sync website location pages, LocalBusiness JSON-LD, and core directories.'),
      S(4, 'Ongoing routine', 'Hand over a practical monthly checklist for posts, photos, and review replies.')
    ],
    faqs: [
      { q: 'Will you add keywords into our business name on Google Maps?', a: 'No. Stuffing keywords into a Google Business Profile name risks profile suspension. We optimize categories, services, descriptions, and your website instead.' },
      { q: 'Do you generate or buy fake reviews?', a: 'No. We help you set up a straightforward link and process to ask real customers for honest reviews and respond to them credibly.' },
      { q: 'How long until Google Business Profile edits show up?', a: 'Direct profile edits often apply within days to weeks, while directory updates and local search shifts take longer as Google re-crawls.' }
    ]
  },

  'local-seo': {
    section1Title: 'Local SEO across maps, citations, and location pages',
    overview: 'Local SEO connects your Google Business Profile, regional directories, and location landing pages into one consistent entity. We audit local search visibility, fix mismatched address and phone records, structure city or branch pages with real local details, and add accurate LocalBusiness schema.',
    cards: [
      C('Consistent local entity', 'Exact name, address, phone, and hours across your site, Google Maps, and directories.'),
      C('Substantive location pages', 'Regional pages built with genuine local service context rather than swapped city names.'),
      C('LocalBusiness JSON-LD', 'Verified coordinates, service areas, hours, and `sameAs` links matching Google Business Profile.')
    ],
    challengeTitle: 'What blocks multi-city or neighborhood rankings',
    challenge: 'Copied boilerplate location pages, missing internal links to city hubs, unlinked Google Maps profiles, and inconsistent directory citations confuse search engines. Our local SEO work fixes site structure and off-site consistency together.',
    deliverables: [
      C('GBP and Maps alignment', 'Audit profile categories, service areas, landing-page URLs, and UTM tracking.'),
      C('Location architecture fixes', 'Unique regional context, clear navigation from hubs, and XML sitemap alignment.'),
      C('Citation consistency audit', 'Find outdated addresses or phone numbers on major Indian and global directories.'),
      C('Local structured data', 'Valid `LocalBusiness` and `BreadcrumbList` JSON-LD tested cleanly.')
    ],
    archTitle: 'How local SEO work is delivered',
    arch: 'Four milestone steps combining technical on-site fixes with clean Google Business Profile alignment.',
    steps: [
      S(1, 'Local baseline', 'Check Search Console local queries, Maps profile, and existing directory citations.'),
      S(2, 'Fix site structure', 'Upgrade location page content, internal links, and `LocalBusiness` schema.'),
      S(3, 'Align profiles', 'Update Google Business Profile and priority directory listings consistently.'),
      S(4, 'Review and track', 'Track impressions, calls, and city-page discovery in Search Console and Analytics.')
    ],
    faqs: [
      { q: 'Can a studio with one office rank in other cities?', a: 'Yes, by clearly serving clients remotely where appropriate and building genuinely useful city or industry pages, without fabricating fake physical branch addresses.' },
      { q: 'How is local SEO different from Google Business Profile optimization?', a: 'Google Business Profile optimization focuses specifically on your Maps listing; local SEO also fixes your website location architecture, internal links, schema, and regional search pages.' },
      { q: 'Do you offer monthly local SEO support?', a: 'Yes. Essential combines website care and local SEO for ₹10,000/month. Growth covers SEO, website updates and content for ₹20,000/month. Scope is agreed for your business.' },
      { q: 'Do you guarantee top-3 Google Maps pack placement?', a: 'No. Map rankings depend heavily on searcher proximity and real customer review velocity alongside technical alignment.' }
    ]
  },

  'web-development': {
    section1Title: 'Custom web development without page-builder bloat',
    overview: 'Web development at Kawaki Studios means semantic HTML, Next.js or static pipelines, clean CSS, and direct API integrations written by the engineers you speak with. Every milestone ships to a staging link for review and ends with full Git repository handoff.',
    cards: [
      C('Zero page builders', 'Hand-coded layouts and design systems with no Elementor, Divi, or brittle bought themes.'),
      C('Built for search and speed', 'Clean heading hierarchy, responsive WebP media, and valid JSON-LD baked into templates.'),
      C('Full Git ownership', 'Code, architecture notes, and deployment config live in a repository you control.')
    ],
    challengeTitle: 'Signs a website needs custom engineering',
    challenge: 'When a marketing site takes seconds to paint on mobile, breaks whenever a plugin updates, or blocks custom calculators and portals, patching a template costs more than building clean code from scratch.',
    deliverables: [
      C('Architecture and wireframes', 'Information architecture, URL map, and template plan signed off before coding.'),
      C('Responsive front-end build', 'Custom typography, fluid layouts, and accessible keyboard/screen-reader markup.'),
      C('Integrations and forms', 'Validated lead forms, CRM webhooks, calendars, and analytics setup.'),
      C('Launch and redirect checks', 'Clean 301/308 redirect maps, XML sitemaps, and post-launch Search Console checks.')
    ],
    archTitle: 'How our web development sprints run',
    arch: 'Four transparent milestones from discovery to staging reviews and Git repository handoff.',
    steps: [
      S(1, 'Discovery', 'Goals, content inventory, URL map, and integration list written down.'),
      S(2, 'Design in browser', 'Typography, layout components, and responsive states reviewed early.'),
      S(3, 'Milestone build', 'Code shipped incrementally to staging links you can test on desktop and phone.'),
      S(4, 'Launch and handoff', 'Redirects, sitemap, and performance checks verified before transferring ownership.')
    ],
    faqs: [
      { q: 'How much does web development cost at Kawaki Studios?', a: 'New custom websites and web apps are quoted separately after discovery, according to content, user roles and integrations. Each milestone is agreed before work starts.' },
      { q: 'How long does a typical marketing website take?', a: 'A standard custom marketing website typically takes 4 to 8 weeks from discovery to launch; larger web applications are scoped after discovery.' },
      { q: 'Who owns the source code after launch?', a: 'You receive the full Git repository, design files, and setup documentation once the final milestone is settled, with no recurring license lock-in.' }
    ]
  },

  'ecommerce-development': {
    section1Title: 'Fast ecommerce builds on Shopify and headless stacks',
    overview: 'Ecommerce development at Kawaki Studios pairs lookbook-grade visual design with lean mobile checkout performance. We build custom Shopify Liquid themes, headless Next.js storefronts on the Shopify Storefront API, and WooCommerce builds without piling on slow scripts.',
    cards: [
      C('Custom Liquid or headless', 'Start lean on Shopify Liquid themes, or decouple with Next.js when catalogue logic requires it.'),
      C('Mobile-first product pages', 'Fast zoomable photography, clear size and material notes, and friction-free cart flows.'),
      C('Clean ERP and CRM hooks', 'Webhook-verified inventory, order, and customer syncs without fragile middlemen.')
    ],
    challengeTitle: 'Why off-the-shelf store themes hold back conversion',
    challenge: 'Stacked third-party storefront apps inject megabytes of render-blocking JavaScript onto every mobile product view while locking merchandising teams into rigid grid layouts.',
    deliverables: [
      C('Custom storefront templates', 'Editorial homepages, collection filters, and high-clarity product detail pages.'),
      C('Checkout and payment wiring', 'Standard Shopify/WooCommerce payment flows and regional shipping/tax rules verified cleanly.'),
      C('Performance and media pipeline', 'Responsive WebP image sizing and minimal script execution across product grids.'),
      C('Structured commerce SEO', 'Canonical URLs, clean blog/product redirects, and valid `Product` JSON-LD.')
    ],
    archTitle: 'How ecommerce builds ship safely',
    arch: 'Four milestone stages tested thoroughly on staging stores before switching live domains.',
    steps: [
      S(1, 'Catalogue and stack plan', 'Choose custom Liquid, headless Next.js, or WooCommerce based on SKU and team needs.'),
      S(2, 'Theme and PDP design', 'Design collections and product pages around real photography and buyer questions.'),
      S(3, 'Store build and integrations', 'Code templates, connect shipping/CRM webhooks, and migrate legacy URLs.'),
      S(4, 'QA and store launch', 'Verify test orders, redirects, analytics, and Search Console on cutover.')
    ],
    faqs: [
      { q: 'Should our store use Shopify Liquid or headless Next.js?', a: 'Most D2C brands are better served by a clean custom Liquid theme, which is faster to launch and easier to edit. Headless makes sense only when custom UX, multi-market routing, or ERP complexity hits Liquid limits.' },
      { q: 'What does an ecommerce build cost?', a: 'Custom storefronts are quoted after catalogue and integration review. More complex headless or multi-system builds are scoped by milestone.' },
      { q: 'Can you migrate our existing products, customers, and URLs?', a: 'Yes. We export catalogues cleanly, build 301/308 redirect maps for every old collection and product URL, and verify test orders before launch.' }
    ]
  },

  'website-migration': {
    section1Title: 'Website migration without losing search rankings',
    overview: 'Moving domains, changing URL structures, or switching from WordPress or Webflow to custom code or Shopify fails when old URLs 404 or canonicals drift. We inventory every indexed page, map exact 1:1 permanent redirects, preserve structured data, and monitor Search Console after cutover.',
    cards: [
      C('Every live URL mapped', 'Combine Search Console exports, analytics landing pages, and current sitemaps before touching DNS.'),
      C('Single-hop 301/308 redirects', 'Direct destination mapping with zero redirect chains, `www.` mismatches, or trailing-slash loops.'),
      C('Post-launch GSC triage', 'Immediate 404 checks, updated sitemap submission, and canonical verification on launch day.')
    ],
    challengeTitle: 'Why migrations silently drop organic traffic',
    challenge: 'Even well-built new sites lose traffic for months if developers leave staging `noindex` tags active, drop legacy blog URLs without redirects, or break internal links to key commercial pages.',
    deliverables: [
      C('Pre-migration URL inventory', 'Complete map pairing every legacy URL to its exact canonical destination.'),
      C('Content and metadata parity', 'Transfer or upgrade titles, descriptions, headings, images, and JSON-LD schema.'),
      C('Redirect testing on staging', 'Automated HTTP checks verifying every mapped rule resolves in one hop to `200 OK`.'),
      C('Launch cutover and monitoring', 'Verify `robots.txt`, XML sitemaps, analytics, and Search Console crawl errors immediately.')
    ],
    archTitle: 'Four-stage website migration protocol',
    arch: 'Executed alongside staging previews so rankings and backlinks transfer cleanly to the new stack.',
    steps: [
      S(1, 'Crawl and URL inventory', 'Export Search Console pages, sitemaps, backlinks, and legacy blog paths.'),
      S(2, 'Build redirect matrix', 'Verify 1:1 permanent destinations and remove chains or loops.'),
      S(3, 'Staging verification', 'Test canonicals, `robots.txt`, schema, and redirect rules before DNS cutover.'),
      S(4, 'Cutover and GSC watch', 'Submit updated sitemaps and verify zero unexpected 404s or 5xx responses.')
    ],
    faqs: [
      { q: 'Can you migrate a WordPress blog and domain onto Next.js or Shopify?', a: 'Yes. We preserve clean URLs or write exact 1:1 permanent redirects for legacy slugs, category pages, and media paths.' },
      { q: 'How do you prevent staging sites from appearing in Google?', a: 'Staging deployments carry `noindex` protections or auth gates that are explicitly verified removed only on the live production cutover.' },
      { q: 'What do you check right after DNS cutover?', a: 'We check HTTPS/`www` redirects, live `sitemap.xml`, `robots.txt`, top landing pages returning `200 OK`, analytics tags, and Search Console coverage.' }
    ]
  },

  'woocommerce-development': {
    section1Title: 'Clean WooCommerce engineering without plugin bloat',
    overview: 'WooCommerce slows down fast when thirty page-builder and marketing plugins run on every cart and product request. We build lean custom WooCommerce themes, optimize product query performance, harden checkout security, and integrate shipping or ERP webhooks reliably.',
    cards: [
      C('Lean custom storefront templates', 'Replace heavy multipurpose themes with clean WooCommerce template overrides.'),
      C('Database and cart speed', 'Audit slow autoloaded `wp_options` and uncached cart fragments hurting mobile checkout.'),
      C('Hardened checkout security', 'Tight admin access, validated payment hooks, and verified off-site database backups.')
    ],
    challengeTitle: 'Why WooCommerce stores turn sluggish over time',
    challenge: 'Stacked visual builders, unindexed order tables, and bloated scripts drag down product pages and cart response times. Our WooCommerce work strips redundant plugins and cleans template rendering at the PHP/JS source.',
    deliverables: [
      C('Custom theme template build', 'Fast product grids, variation selectors, and uncluttered cart/checkout views.'),
      C('Plugin and script audit', 'Retire overlapping plugins by writing clean native hooks where needed.'),
      C('Product Schema and SEO hygiene', 'Clean canonical tags, filtered catalogue rules, and accurate `Product` JSON-LD.'),
      C('Backup and patch readiness', 'Isolated off-site database backups and staging update verification.')
    ],
    archTitle: 'How our WooCommerce projects ship',
    arch: 'Four milestone stages tested on staging clones with sample orders before touching live checkout.',
    steps: [
      S(1, 'Store and plugin audit', 'Profile slow queries, active plugins, and mobile Core Web Vitals.'),
      S(2, 'Theme and hook build', 'Implement clean custom templates and retire unnecessary scripts on staging.'),
      S(3, 'Checkout and webhook QA', 'Test taxes, shipping methods, payment gateways, and order emails.'),
      S(4, 'Cutover and handoff', 'Deploy during low traffic with verified backups and repository documentation.')
    ],
    faqs: [
      { q: 'Should we fix our WooCommerce site or migrate to Shopify?', a: 'Keep WooCommerce if you need custom WordPress content workflows or complex PHP/checkout customization; move to Shopify if plugin maintenance and hosting overhead outweigh those benefits.' },
      { q: 'Can you clean up and speed up an existing slow WooCommerce store?', a: 'Yes. We audit slow database queries, autoloaded options, and heavy theme scripts on staging before applying targeted fixes.' },
      { q: 'How much does a custom WooCommerce build cost?', a: 'Custom WooCommerce builds are quoted by catalogue structure, content and external integrations after discovery.' }
    ]
  }
};

function getOverride(slug) {
  return OVERRIDES[slug] || null;
}

module.exports = { OVERRIDES, getOverride };
