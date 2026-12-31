const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { marked } = require('marked');
const sanitizeHtmlLib = require('sanitize-html');
const { getDb, formatBlogRow, FALLBACK_BLOGS } = require('../lib/db-api-handler.js');
const { generateLlms } = require('./generate-llms.js');
const { generateArticleHtml, formatDate } = require('./render-article.js');

const PLACEHOLDER_RE = /\bblog-plan-fallback\b|\{\{(?:title|slug|keyword|topic|body|excerpt|primaryKeyword|date)\}\}|\[insert\s+[^\]]+\]|\blorem\s+ipsum\b|\bTODO:/i;

function stripCodeForCheck(text) {
  return String(text || '').replace(/```[\s\S]*?```/g, ' ').replace(/`[^`]*`/g, ' ');
}

function getRedirectedBlogSlugs(vercelPath = path.join(rootDir, 'vercel.json')) {
  try {
    if (!fs.existsSync(vercelPath)) return new Set();
    const vj = JSON.parse(fs.readFileSync(vercelPath, 'utf8'));
    return new Set(
      (vj.redirects || [])
        .map(r => r.source || '')
        .filter(s => s.startsWith('/blog/'))
        .map(s => s.slice('/blog/'.length).replace(/\/$/, ''))
    );
  } catch (e) {
    return new Set();
  }
}

function parseMarkdownFrontmatter(raw) {
  const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!match) return null;
  const meta = {};
  const lines = match[1].split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line.trim() || line.trim().startsWith('#')) continue;
    const idx = line.indexOf(':');
    if (idx === -1) continue;
    const k = line.slice(0, idx).trim();
    let v = line.slice(idx + 1).trim();
    if (!v) {
      const listItems = [];
      while (i + 1 < lines.length && /^\s*-\s+(.+)$/.test(lines[i + 1])) {
        i++;
        let item = lines[i].replace(/^\s*-\s+/, '').trim();
        if ((item.startsWith('"') && item.endsWith('"')) || (item.startsWith("'") && item.endsWith("'"))) {
          item = item.slice(1, -1);
        }
        listItems.push(item);
      }
      if (listItems.length > 0) {
        meta[k] = listItems;
        continue;
      }
    }
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
      v = v.slice(1, -1);
    } else if (v.startsWith('[') && v.endsWith(']')) {
      try {
        v = JSON.parse(v);
      } catch (e) {
        v = v.slice(1, -1).split(',').map(s => s.trim().replace(/^['"]|['"]$/g, '')).filter(Boolean);
      }
    }
    meta[k] = v;
  }
  return { meta, body: match[2] };
}

const rootDir = path.resolve(__dirname, '..');
const publicDir = path.resolve(rootDir, 'public');
const blogDir = path.resolve(publicDir, 'blog');
const blogIndexFile = path.resolve(publicDir, 'blog.html');
const sitemapFile = path.resolve(publicDir, 'sitemap.xml');

// Ensure public/blog directory exists
if (!fs.existsSync(blogDir)) {
  fs.mkdirSync(blogDir, { recursive: true });
}

function toIsoDate(val, fallback) {
  if (val === undefined || val === null || val === '') return fallback;
  let d;
  if (typeof val === 'number' || /^\d+$/.test(String(val).trim())) {
    const n = Number(val);
    d = new Date(n < 1e10 ? n * 1000 : n);
  } else {
    d = new Date(val);
  }
  return Number.isNaN(d.getTime()) ? fallback : d.toISOString();
}


// Track reader-visible editorial data, not just the body or a build timestamp.
// A real edit must update the accepted ledger in the same source commit.
const EDITORIAL_FIELDS = ['title','seoTitle','excerpt','seoDescription','content','author',
  'featuredImage','featuredImageAlt','featuredImageCaption','featuredImageWidth',
  'featuredImageHeight','featuredImageSource','featuredImageLicense','tags','citations',
  'takeaways','relatedSlugs'];
function articleEditorialDigest(article) {
  return crypto.createHash('sha256').update(JSON.stringify(
    Object.fromEntries(EDITORIAL_FIELDS.map(k => [k, article[k] ?? null]))
  )).digest('hex');
}
function recordEditorialUpdate(previous, article, verifiedModified, evidence) {
  const digest = articleEditorialDigest(article);
  const nextDate = toIsoDate(verifiedModified, null);
  const previousDate = toIsoDate(previous?.modified, null);
  if (!previous || !toIsoDate(previous.published, null) || !previousDate ||
      !nextDate || nextDate <= previousDate || digest === previous.editorialSha256 || digest === previous.alternateEditorialSha256 ||
      !String(evidence || '').trim()) {
    throw new Error('A real editorial edit requires a new digest, a verified newer modification date, and evidence');
  }
  const { alternateEditorialSha256, ...accepted } = previous;
  return { ...accepted, modified: nextDate, editorialSha256: digest,
    bodySha256: crypto.createHash('sha256').update(String(article.content || '').trim()).digest('hex'),
    evidence: String(evidence).trim() };
}

// 1. Deterministic Article Loader (DB priority -> Fallback merge)
function getPublishedArticles(options = {}) {
  const articlesMap = new Map();
  const contentDirectory = options.contentDir || path.resolve(rootDir, 'content');
  const vercelPath = options.vercelFile || path.join(rootDir, 'vercel.json');
  const fallbackList = options.fallbackBlogs !== undefined ? options.fallbackBlogs : FALLBACK_BLOGS;
  // The date ledger is based on verified prior releases, not filesystem mtime.
  const ledgerPath = path.join(rootDir, 'data', 'blog-date-ledger.json');
  const dateLedger = options.dateLedger !== undefined ? options.dateLedger :
    (options.contentDir ? {} : fs.existsSync(ledgerPath) ? JSON.parse(fs.readFileSync(ledgerPath, 'utf8')) : {});

  // Load fallback inventory first as base
  if (Array.isArray(fallbackList)) {
    for (const b of fallbackList) {
      if (b.status === 'published' && b.slug) {
        articlesMap.set(b.slug, { ...b });
      }
    }
  }

  // Override / supplement with database records when available
  try {
    const db = options.db !== undefined ? options.db : getDb();
    if (db) {
      const rows = db.prepare("SELECT * FROM blogs WHERE status = 'published'").all();
      if (Array.isArray(rows)) {
        for (const row of rows) {
          const formatted = formatBlogRow(row);
          if (formatted && formatted.slug) {
            articlesMap.set(formatted.slug, formatted);
          }
        }
      }
    }
  } catch (err) {
    if (err.message === 'Invalid persisted blog date') throw err;
    console.warn('[Build Blog] DB load note (using fallback):', err.message);
  }

  // Scan content/*.md: legacy files without YAML frontmatter defer to DB/fallback;
  // files WITH YAML frontmatter must declare status: "published", otherwise they block DB/fallback too.
  const blockedSlugs = new Set(getRedirectedBlogSlugs(vercelPath));
  const publishedMdArticles = [];
  if (fs.existsSync(contentDirectory)) {
    const mdFiles = fs.readdirSync(contentDirectory).filter(f => f.endsWith('.md'));
    for (const f of mdFiles) {
      try {
        const filePath = path.join(contentDirectory, f);
        const raw = fs.readFileSync(filePath, 'utf8');
        const parsed = parseMarkdownFrontmatter(raw);
        if (!parsed) continue;
        const { meta, body } = parsed;

        const slug = meta.slug || path.basename(f, '.md');
        const status = String(meta.status || '').trim().toLowerCase();
        if (status !== 'published') {
          if (slug) blockedSlugs.add(slug);
          continue;
        }
        if (PLACEHOLDER_RE.test(stripCodeForCheck(raw))) {
          console.error(`❌ [Build Blog] Refusing content/${f}: contains fallback or placeholder content.`);
          if (slug) blockedSlugs.add(slug);
          continue;
        }
        if (slug && !blockedSlugs.has(slug)) {
          const existing = articlesMap.get(slug);
          const knownDate = dateLedger[slug];
          let tags = ['Web Development'];
          if (meta.tags) {
            if (Array.isArray(meta.tags)) tags = meta.tags;
            else tags = String(meta.tags).replace(/[\[\]"]/g, '').split(',').map(t => t.trim()).filter(Boolean);
          }
          const takeaways = Array.isArray(meta.takeaways) && meta.takeaways.length > 0
            ? meta.takeaways
            : (existing ? existing.takeaways : undefined);
          const createdAt = toIsoDate(
            (knownDate && knownDate.published) || meta.date || meta.publishedAt || meta.createdAt || (existing && existing.createdAt) || meta.scheduledDate,
            null
          );
          const rawModified = meta.updated || meta.updatedAt || meta.modified || meta.lastModified;
          const explicitModified = toIsoDate(rawModified, null);
          if (rawModified && !explicitModified) {
            throw new Error(`Date ledger validation: invalid modification date for ${slug}`);
          }
          const updatedAt = explicitModified || createdAt;
          publishedMdArticles.push({
            id: meta.id || (existing ? existing.id : `art_${slug.replace(/[^a-z0-9]/gi, '_')}`),
            title: meta.title || (existing ? existing.title : slug),
            slug: slug,
            content: body.trim(),
            excerpt: meta.excerpt || (existing ? existing.excerpt : ''),
            status: 'published',
            author: meta.author || (existing ? existing.author : 'Kunal Sharma'),
            featuredImage: meta.featuredImage || meta.featured_image || (existing ? existing.featuredImage : `/assets/images/blog/${slug}-cover.jpg`),
            featuredImageAlt: meta.featuredImageAlt || (existing && existing.featuredImageAlt),
            featuredImageCaption: meta.featuredImageCaption || (existing && existing.featuredImageCaption),
            featuredImageWidth: Number(meta.featuredImageWidth) || undefined,
            featuredImageHeight: Number(meta.featuredImageHeight) || undefined,
            featuredImageSource: meta.featuredImageSource,
            featuredImageLicense: meta.featuredImageLicense,
            relatedSlugs: Array.isArray(meta.relatedSlugs) ? meta.relatedSlugs : undefined,
            citations: Array.isArray(meta.citations) ? meta.citations : undefined,
            tags: tags,
            seoTitle: meta.seoTitle || meta.seo_title || (existing ? existing.seoTitle : undefined),
            takeaways: takeaways,
            seoKeywords: meta.primaryKeyword || meta.seoKeywords || (existing ? existing.seoKeywords : ''),
            seoDescription: meta.seoDescription || (existing ? existing.seoDescription : ''),
            createdAt,
            updatedAt
          });
        }
      } catch (err) {
        if (err.message.startsWith('Date ledger validation:')) throw err;
        console.warn(`[Build Blog] Error reading markdown ${f}:`, err.message);
      }
    }
  }

  for (const slug of blockedSlugs) {
    articlesMap.delete(slug);
  }
  for (const [slug, art] of Array.from(articlesMap.entries())) {
    if (PLACEHOLDER_RE.test(stripCodeForCheck(String(art.content || '')))) {
      console.error(`❌ [Build Blog] Skipping DB/fallback article "${slug}": contains placeholder/fallback text.`);
      articlesMap.delete(slug);
    }
  }
  for (const art of publishedMdArticles) {
    articlesMap.set(art.slug, art);
  }

  // DB/fallback records must use their recorded publication dates; never date an
  // undated article to build time. The verified ledger also covers historical DB rows.
  for (const [slug, art] of articlesMap.entries()) {
    const known = dateLedger[slug];
    const created = toIsoDate(known?.published || art.createdAt, null);
    if (!created) throw new Error(`Published article ${slug} has no verified publication date`);
    if (known) {
      const modified = toIsoDate(known.modified, null);
      if (!modified || modified < created || !known.editorialSha256) {
        throw new Error(`Date ledger validation: invalid or incomplete accepted record for ${slug}`);
      }
      const editorial = articleEditorialDigest(art);
      if (editorial !== known.editorialSha256 && editorial !== known.alternateEditorialSha256) {
        throw new Error(`Date ledger validation: changed article ${slug} needs an accepted edited digest and a verified explicit updated date before publication`);
      }
      // A timestamp-only change must never make an undisturbed article look newly edited.
      art.updatedAt = modified;
    } else {
      const explicit = art.updatedAt == null ? created : toIsoDate(art.updatedAt, null);
      if (!explicit || explicit < created) {
        throw new Error(`Date ledger validation: invalid modification date for new article ${slug}`);
      }
      art.updatedAt = explicit;
    }
    art.createdAt = created;

  }

  // Deterministic sort: createdAt descending, tie-break by slug
  const articles = Array.from(articlesMap.values()).sort((a, b) => {
    const timeA = new Date(a.createdAt || 0).getTime();
    const timeB = new Date(b.createdAt || 0).getTime();
    if (timeB !== timeA) return timeB - timeA;
    return a.slug.localeCompare(b.slug);
  });

  return articles;
}

// 2. Hardened AST-based Allowlist HTML Sanitizer
function sanitizeHtml(html) {
  return sanitizeHtmlLib(html, {
    allowedTags: [
      'p', 'h2', 'h3', 'h4', 'h5', 'h6',
      'ul', 'ol', 'li',
      'strong', 'b', 'em', 'i', 'u', 's', 'strike', 'del',
      'blockquote', 'code', 'pre',
      'a', 'img', 'br', 'hr', 'span',
      'figure', 'figcaption',
      'table', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td'
    ],
    allowedAttributes: {
      'a': ['href', 'title', 'target', 'rel'],
      'img': ['src', 'srcset', 'sizes', 'alt', 'title', 'width', 'height', 'loading', 'decoding'],
      'figure': ['class', 'style'],
      'figcaption': ['class', 'style'],
      'code': ['class'],
      'pre': ['class'],
      'span': ['class'],
      'th': ['align', 'colspan', 'rowspan'],
      'td': ['align', 'colspan', 'rowspan']
    },
    allowedSchemes: ['http', 'https', 'mailto'],
    allowedSchemesByTag: {
      a: ['http', 'https', 'mailto'],
      img: ['http', 'https']
    },
    allowedSchemesAppliedTo: ['href', 'src'],
    allowProtocolRelative: false,
    disallowedTagsMode: 'discard'
  });
}

// 3. Convert Markdown to Safe Semantic HTML (ensuring exactly one H1 per page)
function renderMarkdown(md, articleTitle) {
  if (!md) return '';
  let cleanedMd = md.trim();
  // Strip duplicate leading # title if it matches or is at the start
  cleanedMd = cleanedMd.replace(/^#\s+[^\n]+\n+/, '');
  // Downgrade any remaining markdown # to ## so the header H1 remains the single page H1
  cleanedMd = cleanedMd.replace(/^#\s+(.+)$/gm, '## $1');
  const rawHtml = marked.parse(cleanedMd, {
    gfm: true,
    breaks: true
  });
  return sanitizeHtml(rawHtml);
}

// Contextual service links by category or slug
function getContextualService(article) {
  const slug = (article.slug || '').toLowerCase();
  const category = (article.tags && article.tags[0] ? article.tags[0] : '').toLowerCase();

  if (slug === 'bank-cyber-attacks-website-security-checklist') {
    return { name: 'Website Security Hardening', url: '/services/website-security-hardening', label: 'Explore website security hardening' };
  }
  if (slug === 'shopify-liquid-vs-headless' || slug.includes('liquid-vs-headless')) {
    return {
      name: 'Shopify Development',
      url: '/services/shopify-development',
      contactUrl: '/contact?service=shopify-development',
      label: 'Explore Shopify & Headless Commerce Engineering'
    };
  }
  if (slug.includes('shopify') || slug.includes('commerce') || category.includes('commerce')) {
    return {
      name: 'Shopify Development',
      url: '/services/shopify-development',
      label: 'Explore Shopify & Headless Commerce Engineering'
    };
  }
  if (slug.includes('state-management') || slug.includes('api-boundaries') || slug.includes('web-application')) {
    return {
      name: 'Web Application Development',
      url: '/services/web-application-development',
      label: 'Explore Full-Stack Web Application Engineering'
    };
  }
  if (slug.includes('performance') || slug.includes('speed') || slug.includes('core-web-vitals') || category.includes('performance')) {
    return {
      name: 'Website Performance Optimization',
      url: '/services/website-performance-optimization',
      label: 'Explore Website Performance & Core Web Vitals Optimization'
    };
  }
  if (slug.includes('backdoor') || slug.includes('web-shell') || category.includes('backdoor')) {
    return {
      name: 'WordPress Backdoor Removal',
      url: '/services/wordpress-backdoor-removal',
      contactUrl: '/contact?service=wordpress-backdoor-removal',
      label: 'Explore WordPress Backdoor Removal & Forensic Incident Response'
    };
  }
  if (slug.includes('redirect') || category.includes('redirect')) {
    return {
      name: 'WordPress Malicious Redirect Removal',
      url: '/services/malicious-redirect-removal',
      contactUrl: '/contact?service=malicious-redirect-removal',
      label: 'Explore WordPress Malicious Redirect Removal & Injected Script Cleanup'
    };
  }
  if (slug.includes('keyword-hack') || slug.includes('seo-spam') || slug.includes('spam-removal') || category.includes('spam') || slug.includes('malware') || category.includes('malware')) {
    return {
      name: 'SEO Spam Removal',
      url: '/services/seo-spam-removal',
      contactUrl: '/contact?service=seo-spam-removal',
      label: 'Explore WordPress SEO Spam Removal & Recovery'
    };
  }
  if (slug.includes('wordpress')) {
    return {
      name: 'WordPress Development',
      url: '/services/wordpress-development',
      label: 'Explore Custom WordPress Engineering & Gutenberg Architecture'
    };
  }
  if (slug.includes('search') || slug.includes('aeo') || slug.includes('geo')) {
    return {
      name: 'AI Search Optimization',
      url: '/services/ai-search-optimization',
      label: 'Explore AI Search Optimization & Search Engineering'
    };
  }
  if (slug === 'ai-automation-vs-ai-agents' || slug.includes('automation-vs-ai-agents')) {
    return {
      name: 'AI Automation',
      url: '/services/ai-automation',
      contactUrl: '/contact?service=ai-automation',
      label: 'Explore AI Automation & Workflow Architecture'
    };
  }
  if (slug.includes('ai-') || slug.includes('automation') || category.includes('ai') || category.includes('automation')) {
    return {
      name: 'AI Automation',
      url: '/services/ai-automation',
      label: 'Explore AI Automation & Workflow Architecture'
    };
  }
  if (slug.includes('custom-web') || slug.includes('no-code') || slug.includes('web-development')) {
    return {
      name: 'Custom Web Development',
      url: '/services/custom-web-development',
      contactUrl: '/contact?service=custom-web-development',
      label: 'Explore Custom Web Development & Architectural Tiers'
    };
  }
  return {
    name: 'Custom Web Development',
    url: '/services/custom-web-development',
    label: 'Explore Custom Web Development & Architectural Tiers'
  };
}

// 4. Generate Single Article HTML (Delegated to render-article.js)

// 5. Update Blog Index Grid & Script in public/blog.html
function updateBlogIndexHtml(articles) {
  const html = require('./lib/article-page').blogIndexPage(articles, { formatDate });
  fs.writeFileSync(blogIndexFile, html, 'utf8');
  console.log(`\u2713 Wrote public/blog.html with ${articles.length} articles.`);
}

// 5b. Sync homepage #journal cards to the latest 3 published articles (Asia/Kolkata dates)
function updateHomepageJournal(articles) {
  const top = (articles || []).slice(0, 3);
  if (top.length < 3) return;
  const esc = s => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const istIso = d => {
    const dt = new Date(d || '2026-09-01T09:00:00.000Z');
    if (Number.isNaN(dt.getTime())) return '2026-09-01';
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(dt);
  };
  const readMins = a => Math.max(4, Math.ceil(String(a.content || '').split(/\s+/).filter(Boolean).length / 200));
  const snippet = a => String(a.excerpt || a.seoDescription || '').replace(/\s+/g, ' ').trim();
  const [f, s1, s2] = top;
  const block = [
    '            <div class="posts grid">',
    '                <article class="post post--feature">',
    `                    <p class="post__meta"><time datetime="${istIso(f.createdAt)}">${formatDate(f.createdAt)}</time><span>${readMins(f)} min read</span></p>`,
    `                    <h3 class="post__title"><a href="/blog/${f.slug}"><span>${esc(f.title)}</span></a></h3>`,
    `                    <p class="post__excerpt">${esc(snippet(f))}</p>`,
    '                </article>',
    '                <div class="post-list">',
    '                    <article class="post post--small">',
    `                        <p class="post__meta"><time datetime="${istIso(s1.createdAt)}">${formatDate(s1.createdAt)}</time><span>${readMins(s1)} min read</span></p>`,
    `                        <h3 class="post__title"><a href="/blog/${s1.slug}"><span>${esc(s1.title)}</span></a></h3>`,
    `                        <p class="post__excerpt">${esc(snippet(s1))}</p>`,
    '                    </article>',
    '                    <article class="post post--small">',
    `                        <p class="post__meta"><time datetime="${istIso(s2.createdAt)}">${formatDate(s2.createdAt)}</time><span>${readMins(s2)} min read</span></p>`,
    `                        <h3 class="post__title"><a href="/blog/${s2.slug}"><span>${esc(s2.title)}</span></a></h3>`,
    `                        <p class="post__excerpt">${esc(snippet(s2))}</p>`,
    '                    </article>',
    '                </div>',
    '            </div>'
  ].join('\n');

  const re = /<div class="posts grid">[\s\S]*?<\/div>\s*<\/div>\s*(?=<\/section>)/;
  for (const rel of ['public/index.html', 'templates/home/home-body.html']) {
    const abs = path.resolve(rootDir, rel);
    if (!fs.existsSync(abs)) continue;
    const src = fs.readFileSync(abs, 'utf8');
    if (re.test(src)) {
      fs.writeFileSync(abs, src.replace(re, block + '\n'), 'utf8');
    }
  }
}

function updateSitemap(articles) {
  try {
    const { execSync } = require('child_process');
    execSync('node scripts/build-sitemap.js', { stdio: 'inherit', cwd: rootDir });
  } catch (err) {
    console.warn('⚠️ Warning updating sitemap via build-sitemap.js:', err.message);
  }
}

// 7. Stale Article Reconciliation & Cleanup (Tightened Generator Ownership Boundary)
const ARTICLE_FILE_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*\.html$/;

function reconcileStaleArticles(articles) {
  const expectedFiles = new Set(articles.map(a => `${a.slug}.html`));
  const removedFiles = [];

  if (fs.existsSync(blogDir)) {
    const existingEntries = fs.readdirSync(blogDir);
    for (const entry of existingEntries) {
      const entryPath = path.join(blogDir, entry);
      const isFile = fs.statSync(entryPath).isFile();

      // 1. Must be a file and match clean slug filename pattern
      if (!isFile || !ARTICLE_FILE_PATTERN.test(entry)) {
        continue;
      }

      // 2. If it is in the current expected published inventory, keep it
      if (expectedFiles.has(entry)) {
        continue;
      }

      // 3. Verify generator ownership before deleting (never delete arbitrary custom HTML)
      try {
        const fileHead = fs.readFileSync(entryPath, 'utf8').slice(0, 2048);
        const isGeneratorOwned = fileHead.includes('<meta name="generator" content="Kawaki Blog Engine"') ||
                                 fileHead.includes('id="articleWrapper"');
        if (isGeneratorOwned) {
          fs.unlinkSync(entryPath);
          removedFiles.push(entry);
          console.log(`  🗑️ [Cleanup] Removed stale generator-owned article: public/blog/${entry}`);
        } else {
          console.log(`  ℹ️ [Preserved] Skipping non-generator HTML file: public/blog/${entry}`);
        }
      } catch (readErr) {
        console.warn(`  ⚠️ Could not inspect public/blog/${entry}: ${readErr.message}`);
      }
    }
  }

  if (removedFiles.length === 0) {
    console.log('✓ Verified public/blog inventory: 0 stale article files found.');
  } else {
    console.log(`✓ Stale article cleanup complete: removed ${removedFiles.length} file(s).`);
  }
  return removedFiles;
}

// 8. Main Runner
function build() {
  console.log('⚡ [Build Blog] Loading published articles from inventory...');
  const articles = getPublishedArticles();
  console.log(`✓ Loaded ${articles.length} published articles.`);

  if (articles.length === 0) {
    console.error('❌ [Build Blog] No published articles found!');
    process.exit(1);
  }

  // Reconcile and clean up any stale generated article files
  const removedStale = reconcileStaleArticles(articles);

  // Generate individual article pages
  for (const article of articles) {
    const articleHtml = generateArticleHtml(article, articles);
    const targetFile = path.resolve(blogDir, `${article.slug}.html`);
    fs.writeFileSync(targetFile, articleHtml, 'utf8');
    console.log(`  -> Generated public/blog/${article.slug}.html`);
  }

  // Update blog index grid and homepage journal section
  updateBlogIndexHtml(articles);
  updateHomepageJournal(articles);

  // Update sitemap.xml
  updateSitemap(articles);

  // Update llms.txt and llms-full.txt
  generateLlms(articles);

  console.log('\n🚀 [Build Blog] Successfully pre-rendered all articles, sitemaps, and llms.txt!\n');
  return { articles, removedStale };
}

if (require.main === module) {
  build();
}

module.exports = {
  getPublishedArticles,
  articleEditorialDigest,
  recordEditorialUpdate,
  reconcileStaleArticles,
  renderMarkdown,
  sanitizeHtml,
  generateArticleHtml,
  updateBlogIndexHtml,
  updateHomepageJournal,
  updateSitemap,
  build
};
