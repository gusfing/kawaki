#!/usr/bin/env node
/* Kawaki Studios: blog internal-link & publication-integrity validator.
   Audits:
   1. All published Markdown articles in content/*.md (or a single --file path)
   2. All rendered HTML files in public/blog/*.html
   Checks internal links (root-relative /... and https://kawaki.co.in/...) against public/ routes,
   flags broken routes, vercel.json redirect targets, www host links, malformed URLs, and
   generator/fallback placeholders in published articles. Exits non-zero on errors. */

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const PUB = path.join(ROOT, 'public');
const CONTENT = path.join(ROOT, 'content');
const BLOG_PUB = path.join(PUB, 'blog');
const VERCEL_PATH = path.join(ROOT, 'vercel.json');

const vercel = fs.existsSync(VERCEL_PATH) ? JSON.parse(fs.readFileSync(VERCEL_PATH, 'utf8')) : {};
const redirects = new Map((vercel.redirects || []).map(r => [r.source, r.destination]));
const rewrites = new Set((vercel.rewrites || []).filter(r => !r.source.includes('(')).map(r => r.source));

const ASSET_EXT_RE = /\.(css|js|webp|jpe?g|png|svg|gif|ico|woff2?|xml|txt|webmanifest|pdf|json)$/i;
const PLACEHOLDER_RE = /\bblog-plan-fallback\b|\{\{(?:title|slug|keyword|topic|body|excerpt|primaryKeyword|date)\}\}|\[insert\s+[^\]]+\]|\blorem\s+ipsum\b|\bTODO:/i;

function stripCode(text) {
  return String(text || '')
    .replace(/<pre[\s\S]*?<\/pre>|<code[\s\S]*?<\/code>/gi, ' ')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`[^`]*`/g, ' ');
}

function parseFrontmatter(raw) {
  const m = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!m) return { meta: {}, body: raw };
  const meta = {};
  for (const line of m[1].split(/\r?\n/)) {
    const idx = line.indexOf(':');
    if (idx === -1) continue;
    const k = line.slice(0, idx).trim();
    let v = line.slice(idx + 1).trim();
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
      v = v.slice(1, -1);
    }
    meta[k] = v;
  }
  return { meta, body: m[2] };
}

function resolvePublicRoute(cleanPath) {
  if (cleanPath === '' || cleanPath === '/') return fs.existsSync(path.join(PUB, 'index.html'));
  const rel = cleanPath.replace(/^\//, '').replace(/\/$/, '');
  if (!rel) return fs.existsSync(path.join(PUB, 'index.html'));
  if (fs.existsSync(path.join(PUB, rel)) && fs.statSync(path.join(PUB, rel)).isFile()) return true;
  if (fs.existsSync(path.join(PUB, `${rel}.html`))) return true;
  if (fs.existsSync(path.join(PUB, rel, 'index.html'))) return true;
  if (rewrites.has(`/${rel}`)) return true;
  return false;
}

function classifyHref(rawHref) {
  const href = String(rawHref || '').trim();
  if (!href) return { kind: 'malformed', reason: 'empty href' };
  if (href.startsWith('#') || /^mailto:/i.test(href) || /^tel:/i.test(href)) {
    return { kind: 'ignore' };
  }
  if (/^javascript:/i.test(href) || /\$\{/.test(href) || /\s/.test(href)) {
    return { kind: 'malformed', reason: `unsafe or malformed href "${href}"` };
  }
  if (/^https?:\/\/www\.kawaki\.co\.in(\/|$)/i.test(href)) {
    return { kind: 'www', reason: `non-canonical www host "${href}"` };
  }
  let internal = null;
  if (/^https?:\/\/kawaki\.co\.in(\/|$)/i.test(href)) {
    internal = href.replace(/^https?:\/\/kawaki\.co\.in/i, '') || '/';
  } else if (/^https?:\/\//i.test(href)) {
    return { kind: 'ignore' }; // external URL
  } else if (href.startsWith('//')) {
    return { kind: 'malformed', reason: `protocol-relative href "${href}"` };
  } else if (href.startsWith('/')) {
    internal = href;
  } else {
    return { kind: 'malformed', reason: `relative non-root href "${href}"` };
  }

  const clean = internal.split('#')[0].split('?')[0] || '/';
  const normalized = clean.length > 1 && clean.endsWith('/') ? clean.slice(0, -1) : clean;

  if (normalized.startsWith('/assets/') || normalized.startsWith('/api/') || normalized.startsWith('/favicon') || ASSET_EXT_RE.test(normalized)) {
    const assetRel = normalized.replace(/^\//, '');
    if (normalized.startsWith('/api/')) return { kind: 'ignore' };
    if (!fs.existsSync(path.join(PUB, assetRel))) {
      return { kind: 'broken', target: normalized, reason: `missing static asset "${normalized}"` };
    }
    return { kind: 'ok' };
  }

  if (redirects.has(normalized)) {
    return { kind: 'redirect', target: normalized, destination: redirects.get(normalized) };
  }
  if (!resolvePublicRoute(normalized)) {
    return { kind: 'broken', target: normalized, reason: `route "${normalized}" not found in public/` };
  }
  return { kind: 'ok' };
}

function extractMarkdownLinks(mdBody) {
  const stripped = mdBody
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`[^`]*`/g, ' ');
  const links = [];
  // [label](href) excluding images ![alt](src)
  const mdRe = /(?:^|[^!])\[[^\]]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g;
  let m;
  while ((m = mdRe.exec(stripped)) !== null) {
    links.push(m[1]);
  }
  const htmlRe = /<a\b[^>]*\bhref=["']([^"']*)["']/gi;
  while ((m = htmlRe.exec(stripped)) !== null) {
    links.push(m[1]);
  }
  return links;
}

function extractHtmlLinks(html) {
  const body = html.replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<style[\s\S]*?<\/style>/gi, ' ');
  const links = [];
  const re = /<a\b[^>]*\bhref=["']([^"']*)["']/gi;
  let m;
  while ((m = re.exec(body)) !== null) {
    links.push(m[1]);
  }
  return links;
}

function auditLinks(sourceLabel, hrefs, errors) {
  let checked = 0;
  for (const href of hrefs) {
    const res = classifyHref(href);
    if (res.kind === 'ignore') continue;
    checked++;
    if (res.kind === 'broken' || res.kind === 'malformed' || res.kind === 'www') {
      errors.push(`${sourceLabel}: ${res.reason || href}`);
    } else if (res.kind === 'redirect') {
      errors.push(`${sourceLabel}: internal link "${res.target}" hits redirect -> use canonical "${res.destination}"`);
    }
  }
  return checked;
}

function main() {
  const args = process.argv.slice(2);
  const fileIdx = args.indexOf('--file');
  const errors = [];
  const warnings = [];
  let checkedMd = 0;
  let checkedHtml = 0;
  let totalLinks = 0;

  if (fileIdx !== -1) {
    const target = path.resolve(ROOT, args[fileIdx + 1] || '');
    if (!fs.existsSync(target)) {
      console.error(`❌ [audit-blog-links] File not found: ${target}`);
      process.exit(1);
    }
    const raw = fs.readFileSync(target, 'utf8');
    const { meta, body } = parseFrontmatter(raw);
    if (PLACEHOLDER_RE.test(stripCode(raw))) {
      errors.push(`${path.relative(ROOT, target)}: contains generator/placeholder text`);
    }
    totalLinks += auditLinks(path.relative(ROOT, target), extractMarkdownLinks(body), errors);
    checkedMd = 1;
    if (meta.status && meta.status !== 'published') {
      warnings.push(`${path.relative(ROOT, target)}: frontmatter status is "${meta.status}" (not published)`);
    }
  } else {
    const mdStatusBySlug = new Map();
    if (fs.existsSync(CONTENT)) {
      const mdFiles = fs.readdirSync(CONTENT).filter(f => f.endsWith('.md')).sort();
      for (const f of mdFiles) {
        const full = path.join(CONTENT, f);
        const raw = fs.readFileSync(full, 'utf8');
        const hasFrontmatter = /^---\r?\n[\s\S]*?\r?\n---/.test(raw);
        const { meta, body } = parseFrontmatter(raw);
        const slug = meta.slug || path.basename(f, '.md');
        const status = meta.status ? meta.status.toLowerCase() : null;
        if (hasFrontmatter) mdStatusBySlug.set(slug, status || 'missing-status');

        if (status !== 'published') continue;
        checkedMd++;
        if (PLACEHOLDER_RE.test(stripCode(raw))) {
          errors.push(`content/${f}: published article contains placeholder/fallback text`);
        }
        totalLinks += auditLinks(`content/${f}`, extractMarkdownLinks(body), errors);
      }
    }

    if (fs.existsSync(BLOG_PUB)) {
      const htmlFiles = fs.readdirSync(BLOG_PUB).filter(f => f.endsWith('.html')).sort();
      for (const f of htmlFiles) {
        const full = path.join(BLOG_PUB, f);
        const html = fs.readFileSync(full, 'utf8');
        const slug = path.basename(f, '.html');
        checkedHtml++;
        totalLinks += auditLinks(`public/blog/${f}`, extractHtmlLinks(html), errors);

        const mdStatus = mdStatusBySlug.get(slug);
        if (mdStatus && mdStatus !== 'published') {
          warnings.push(`public/blog/${f}: live HTML exists while content/${slug}.md has non-published status "${mdStatus}"`);
        }
        if (redirects.has(`/blog/${slug}`)) {
          warnings.push(`public/blog/${f}: file on disk collides with vercel.json redirect -> ${redirects.get(`/blog/${slug}`)}`);
        }
        if (PLACEHOLDER_RE.test(stripCode(html))) {
          warnings.push(`public/blog/${f}: contains fallback/placeholder text`);
        }
      }
    }
  }

  for (const w of warnings) {
    console.warn(`⚠️ [audit-blog-links] ${w}`);
  }
  if (errors.length > 0) {
    console.error(`\n❌ [audit-blog-links] Failed with ${errors.length} error(s):`);
    for (const e of errors) console.error(`   - ${e}`);
    process.exit(1);
  }
  console.log(`✓ [audit-blog-links] Verified ${checkedMd} published Markdown file(s) & ${checkedHtml} blog HTML file(s) (${totalLinks} internal links, 0 broken).`);
}

if (require.main === module) {
  main();
}

module.exports = { classifyHref, extractMarkdownLinks, extractHtmlLinks, resolvePublicRoute };
