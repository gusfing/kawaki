#!/usr/bin/env node
/**
 * Kawaki Studios - Complete Draft Content QA Gate
 *
 * Extends existing Kawaki validators (check-writing, audit-blog-links, quality-gate,
 * build-blog, sitemap/feed exclusions) into one deterministic pre-review gate for
 * content/<slug>.md drafts:
 *   - Frontmatter & draft-status enforcement
 *   - Writing compliance & disallowed claims (writing-rules.json & kawaki-facts.json)
 *   - SEO title/description lengths + sitewide uniqueness across public/
 *   - Canonical URL, H1, Open Graph, and BlogPosting/BreadcrumbList/FAQPage JSON-LD
 *   - Internal link route & redirect verification
 *   - Cover (-cover.jpg/.webp/-720.webp) and inline image existence, binary dimensions, sizes, alt text
 *   - Exclusion check across getPublishedArticles(), public/blog/, sitemaps, and RSS/Atom feeds
 */

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');
const PUB_DIR = path.join(ROOT, 'public');
const VERCEL_PATH = path.join(ROOT, 'vercel.json');
const WRITING_RULES_PATH = path.join(ROOT, 'data', 'writing-rules.json');
const FACTS_PATH = path.join(ROOT, 'data', 'kawaki-facts.json');
const MANIFEST_DIR = path.join(ROOT, 'data', 'image-manifests');

const { getPublishedArticles, generateArticleHtml } = require('../build-blog.js');
const { classifyHref, extractMarkdownLinks } = require('../audit-blog-links.js');
const { isApprovedLicense, isBlockedDomain } = require('./source-images.js');
const PLACEHOLDER_RE = /\bblog-plan-fallback\b|\{\{(?:title|slug|keyword|topic|body|excerpt|primaryKeyword|date)\}\}|\[insert\s+[^\]]+\]|\blorem\s+ipsum\b|\bTODO:/i;
const { countWords, auditArticle } = require('../blog-automation/quality-gate.js');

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

function readImageDimensions(filePath) {
  const buf = fs.readFileSync(filePath);
  if (buf.length < 24) return null;

  // PNG
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) {
    return { format: 'png', width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
  }

  // WebP
  if (buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') {
    const chunk = buf.toString('ascii', 12, 16);
    if (chunk === 'VP8X' && buf.length >= 30) {
      return {
        format: 'webp',
        width: 1 + (buf[24] | (buf[25] << 8) | (buf[26] << 16)),
        height: 1 + (buf[27] | (buf[28] << 8) | (buf[29] << 16))
      };
    }
    if (chunk === 'VP8 ' && buf.length >= 30) {
      return { format: 'webp', width: buf.readUInt16LE(26) & 0x3fff, height: buf.readUInt16LE(28) & 0x3fff };
    }
    if (chunk === 'VP8L' && buf.length >= 25) {
      const bits = buf.readUInt32LE(21);
      return { format: 'webp', width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 };
    }
  }

  // JPEG
  if (buf[0] === 0xff && buf[1] === 0xd8) {
    let offset = 2;
    while (offset + 9 < buf.length) {
      if (buf[offset] !== 0xff) break;
      const marker = buf[offset + 1];
      const len = buf.readUInt16BE(offset + 2);
      if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
        return {
          format: 'jpeg',
          height: buf.readUInt16BE(offset + 5),
          width: buf.readUInt16BE(offset + 7)
        };
      }
      offset += 2 + len;
    }
  }

  return null;
}

function extractInlineImages(mdBody) {
  const cleanBody = mdBody.replace(/```[\s\S]*?```/g, ' ');
  const imgs = [];
  const mdRe = /!\[([^\]]*)\]\(([^)\s]+)(?:\s+"([^"]*)")?\)/g;
  let m;
  while ((m = mdRe.exec(cleanBody)) !== null) {
    imgs.push({ alt: m[1].trim(), src: m[2].trim(), title: (m[3] || '').trim(), kind: 'markdown' });
  }
  const htmlRe = /<img\b[^>]*>/gi;
  while ((m = htmlRe.exec(cleanBody)) !== null) {
    const tag = m[0];
    const srcM = tag.match(/\bsrc=["']([^"']+)["']/i);
    const altM = tag.match(/\balt=["']([^"']*)["']/i);
    const srcsetM = tag.match(/\bsrcset=["']([^"']+)["']/i);
    const wM = tag.match(/\bwidth=["'](\d+)["']/i);
    const hM = tag.match(/\bheight=["'](\d+)["']/i);
    if (srcM) {
      imgs.push({
        alt: (altM ? altM[1] : '').trim(),
        src: srcM[1].trim(),
        srcset: srcsetM ? srcsetM[1].trim() : '',
        width: wM ? Number(wM[1]) : null,
        height: hM ? Number(hM[1]) : null,
        title: '',
        kind: 'html'
      });
    }
  }
  return imgs;
}

function walkPublicHtml(dir = PUB_DIR) {
  if (!fs.existsSync(dir)) return [];
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (['assets', 'admin', 'www.gstatic.com'].includes(entry.name)) continue;
      out.push(...walkPublicHtml(path.join(dir, entry.name)));
    } else if (entry.name.endsWith('.html')) {
      out.push(path.join(dir, entry.name));
    }
  }
  return out;
}

function runDraftQa(filePath, options = {}) {
  const absPath = path.isAbsolute(filePath) ? filePath : path.resolve(ROOT, filePath);
  const expectDraft = options.expectDraft !== false;
  const issues = [];
  const warnings = [];

  if (!fs.existsSync(absPath)) {
    return { passed: false, file: filePath, issues: [`File not found: ${absPath}`], warnings: [] };
  }

  const raw = fs.readFileSync(absPath, 'utf8');
  const parsed = parseMarkdownFrontmatter(raw);
  if (!parsed) {
    return { passed: false, file: filePath, issues: ['Missing YAML frontmatter block.'], warnings: [] };
  }

  const meta = parsed.meta;
  const body = parsed.body.trim();
  const slug = meta.slug || path.basename(absPath, '.md');
  const status = String(meta.status || '').trim().toLowerCase();

  // 1. Draft & Frontmatter completeness
  const requiredFields = ['title', 'seoTitle', 'slug', 'primaryKeyword', 'excerpt', 'seoDescription', 'tags', 'featuredImage', 'author', 'date', 'status'];
  for (const f of requiredFields) {
    if (!meta[f] || (Array.isArray(meta[f]) && meta[f].length === 0)) {
      issues.push(`Frontmatter missing required field "${f}".`);
    }
  }
  if (expectDraft && status !== 'draft') {
    issues.push(`Draft safety gate: expected status "draft", found "${status || 'missing'}".`);
  }
  if (!/^[a-z0-9-]+$/.test(slug)) {
    issues.push(`Invalid slug "${slug}" (must be lowercase alphanumeric with hyphens).`);
  }
  if (meta.date && Number.isNaN(new Date(meta.date).getTime())) {
    issues.push(`Invalid frontmatter date "${meta.date}".`);
  }

  // 2. Title & Description length checks
  const titleStr = String(meta.title || '');
  const seoTitleStr = String(meta.seoTitle || '');
  const seoDescStr = String(meta.seoDescription || '');
  if (titleStr.length > 60) {
    issues.push(`Frontmatter title (${titleStr.length} chars) exceeds 60-character limit.`);
  }
  if (seoTitleStr && seoTitleStr.length > 60) {
    issues.push(`Frontmatter seoTitle (${seoTitleStr.length} chars) exceeds 60 chars before brand suffix.`);
  }
  if (seoDescStr.length < 120 || seoDescStr.length > 160) {
    issues.push(`seoDescription length (${seoDescStr.length} chars) outside strict 120-160 range.`);
  }

  // 3. Existing quality-gate (disallowedClaims, writing-rules, headings, base link/cover check)
  const qg = auditArticle({
    title: titleStr,
    slug,
    content: body,
    excerpt: meta.excerpt || '',
    seoDescription: seoDescStr,
    seoKeywords: meta.primaryKeyword || meta.seoKeywords || '',
    featuredImage: meta.featuredImage || '',
    imageType: meta.imageType || ''
  });
  for (const issue of qg.issues) issues.push(`[quality-gate] ${issue}`);
  for (const w of qg.warnings) warnings.push(`[quality-gate] ${w}`);

  // Writing rules explicit check on seoTitle too
  if (fs.existsSync(WRITING_RULES_PATH)) {
    const rules = JSON.parse(fs.readFileSync(WRITING_RULES_PATH, 'utf8'));
    for (const p of rules.bannedPhrases || []) {
      const m = seoTitleStr.match(new RegExp(p, 'i'));
      if (m) issues.push(`seoTitle matches banned phrase "${m[0]}".`);
    }
    for (const ch of rules.bannedCharacters || []) {
      if (seoTitleStr.includes(ch) || raw.includes(ch)) {
        issues.push(`Banned dash character "${ch}" detected in file.`);
      }
    }
  }
  if (fs.existsSync(FACTS_PATH)) {
    const facts = JSON.parse(fs.readFileSync(FACTS_PATH, 'utf8'));
    for (const claim of facts.disallowedClaims || []) {
      const re = new RegExp(`\\b${claim.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
      if (re.test(seoTitleStr) || re.test(seoDescStr)) {
        issues.push(`Metadata contains disallowed studio claim "${claim}".`);
      }
    }
  }
  if (PLACEHOLDER_RE.test(raw.replace(/```[\s\S]*?```/g, ' ').replace(/`[^`]*`/g, ' '))) {
    issues.push('Contains fallback or placeholder text.');
  }

  // 3b. Keyword stuffing guard
  const primaryKw = String(meta.primaryKeyword || meta.seoKeywords || '').trim();
  const bodyWordCount = countWords(body);
  if (primaryKw && primaryKw.length >= 4 && !primaryKw.includes(',')) {
    const kwRe = new RegExp(primaryKw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
    const kwBodyHits = (body.match(kwRe) || []).length;
    const maxBodyHits = Math.max(14, Math.ceil(bodyWordCount / 85));
    if (kwBodyHits > maxBodyHits) {
      issues.push(`Keyword stuffing detected: "${primaryKw}" appears ${kwBodyHits} times in body (max ${maxBodyHits}).`);
    }
    const h2List = body.match(/^##\s+[^\n]+/gm) || [];
    const h2KwCount = h2List.filter(h => kwRe.test(h)).length;
    if (h2List.length >= 3 && h2KwCount > Math.ceil(h2List.length * 0.5)) {
      issues.push(`Primary keyword "${primaryKw}" stuffed across ${h2KwCount}/${h2List.length} H2 headings.`);
    }
  }

  // 4. Internal & external links check
  const links = extractMarkdownLinks(body);
  const internalLinks = [];
  const externalLinks = [];
  const htmlHrefRe = /<a\b[^>]*\bhref=["'](https?:\/\/[^"']+)["'][^>]*>/gi;
  let extMatch;
  while ((extMatch = htmlHrefRe.exec(body)) !== null) {
    externalLinks.push(extMatch[1]);
  }
  for (const href of links) {
    if (/^https?:\/\//i.test(href)) {
      externalLinks.push(href);
      continue;
    }
    const res = classifyHref(href);
    if (res.kind === 'ignore') continue;
    internalLinks.push({ href, status: res.kind });
    if (res.kind === 'broken' || res.kind === 'malformed' || res.kind === 'www') {
      issues.push(`Internal link issue (${href}): ${res.reason || res.kind}`);
    } else if (res.kind === 'redirect') {
      issues.push(`Internal link "${href}" hits vercel redirect -> "${res.destination}".`);
    }
  }
  for (const extUrl of [...new Set(externalLinks)]) {
    try {
      const parsedExt = new URL(extUrl);
      const h = parsedExt.hostname.toLowerCase();
      if (['localhost', '127.0.0.1', '0.0.0.0', 'example.com', 'example.org', 'test.com'].includes(h) || /^10\.|^192\.168\.|^172\.(1[6-9]|2\d|3[0-1])\./.test(h)) {
        issues.push(`Invalid or placeholder external citation URL: "${extUrl}".`);
      }
    } catch (_) {
      issues.push(`Malformed external URL: "${extUrl}".`);
    }
  }
  if (internalLinks.length < 2) {
    issues.push(`Found ${internalLinks.length} internal links; expected at least 2 canonical internal links.`);
  }

  // 5. Image existence, format, dimensions, file sizes, and alt text validation
  const checkedImages = [];
  const featured = String(meta.featuredImage || '');
  if (!featured || !featured.startsWith('/assets/images/blog/')) {
    issues.push(`featuredImage must live under /assets/images/blog/ (got "${featured}").`);
  } else {
    const coverFiles = [featured];
    if (/-cover\.jpe?g$/i.test(featured)) {
      coverFiles.push(featured.replace(/\.jpe?g$/i, '.webp'));
      coverFiles.push(featured.replace(/\.jpe?g$/i, '-720.webp'));
    }
    for (const relUrl of coverFiles) {
      const diskPath = path.join(PUB_DIR, relUrl.replace(/^\//, ''));
      if (!fs.existsSync(diskPath)) {
        issues.push(`Missing cover image file on disk: public${relUrl}`);
      } else {
        const bytes = fs.statSync(diskPath).size;
        const dims = readImageDimensions(diskPath);
        if (!bytes || !dims || !dims.width || !dims.height) {
          issues.push(`Invalid or unreadable cover image dimensions/bytes: public${relUrl}`);
        } else {
          checkedImages.push({ role: 'cover', path: relUrl, bytes, ...dims });
        }
      }
    }
  }

  const inlineImgs = extractInlineImages(body);
  for (const img of inlineImgs) {
    if (/^https?:\/\//i.test(img.src)) {
      issues.push(`Hotlinked external inline image detected (${img.src}); must download and store locally under /assets/images/blog/.`);
      continue;
    }
    if (!img.src.startsWith('/assets/images/blog/')) {
      issues.push(`Inline image "${img.src}" must be stored locally under /assets/images/blog/.`);
      continue;
    }
    const diskPath = path.join(PUB_DIR, img.src.replace(/^\//, ''));
    if (!fs.existsSync(diskPath)) {
      issues.push(`Missing inline image file on disk: public${img.src}`);
      continue;
    }
    const bytes = fs.statSync(diskPath).size;
    const dims = readImageDimensions(diskPath);
    if (!bytes || !dims || !dims.width || !dims.height) {
      issues.push(`Unreadable image dimensions or empty file: public${img.src}`);
    } else {
      if (bytes > 350 * 1024) {
        warnings.push(`Inline image public${img.src} is ${Math.round(bytes / 1024)}KB (target <= 350KB).`);
      }
      if (img.width && img.height) {
        const htmlRatio = img.width / img.height;
        const actualRatio = dims.width / dims.height;
        if (Math.abs(htmlRatio - actualRatio) / actualRatio > 0.03) {
          issues.push(`Inline image "${img.src}" aspect ratio mismatch: HTML ${img.width}x${img.height} vs file ${dims.width}x${dims.height}.`);
        }
      }
      checkedImages.push({ role: 'inline', path: img.src, bytes, alt: img.alt, ...dims });
    }
    const expectedRespRel = img.src.replace(/\.webp$/i, '-720.webp');
    const expectedRespAbs = path.join(PUB_DIR, expectedRespRel.replace(/^\//, ''));
    if (/\.webp$/i.test(img.src) && (!fs.existsSync(expectedRespAbs) || !fs.statSync(expectedRespAbs).size)) {
      issues.push(`Missing responsive 720w image variant on disk: public${expectedRespRel}`);
    }
    if (img.srcset) {
      const candidates = img.srcset.split(',').map(s => s.trim().split(/\s+/)[0]).filter(Boolean);
      for (const relSrc of candidates) {
        if (/^https?:\/\//i.test(relSrc) || !relSrc.startsWith('/assets/images/blog/')) {
          issues.push(`Invalid or hotlinked srcset candidate "${relSrc}" on ${img.src}.`);
          continue;
        }
        const varAbs = path.join(PUB_DIR, relSrc.replace(/^\//, ''));
        const varDims = fs.existsSync(varAbs) ? readImageDimensions(varAbs) : null;
        if (!fs.existsSync(varAbs) || !fs.statSync(varAbs).size || !varDims) {
          issues.push(`Missing or invalid responsive srcset image on disk: public${relSrc}`);
        } else if (relSrc !== img.src) {
          checkedImages.push({ role: 'inline-responsive', path: relSrc, bytes: fs.statSync(varAbs).size, ...varDims });
        }
      }
    } else if (/\.webp$/i.test(img.src)) {
      issues.push(`Inline image "${img.src}" is missing responsive srcset attribute (-720.webp + full).`);
    }
    if (!img.alt || img.alt.length < 12) {
      issues.push(`Inline image "${img.src}" alt text too short or missing ("${img.alt}").`);
    }
    if (meta.primaryKeyword && img.alt.toLowerCase() === String(meta.primaryKeyword).toLowerCase()) {
      issues.push(`Inline image "${img.src}" alt text equals exact primaryKeyword instead of describing visual content.`);
    }
  }

  // 5b. Verify machine-readable license & attribution manifest when present or required
  const manifestPath = path.join(MANIFEST_DIR, `${slug}.json`);
  let manifestVerified = null;
  if (fs.existsSync(manifestPath) || options.requireImageManifest) {
    if (!fs.existsSync(manifestPath)) {
      issues.push(`Missing image attribution manifest: data/image-manifests/${slug}.json`);
      manifestVerified = false;
    } else {
      try {
        const mf = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
        const mfInline = Array.isArray(mf.inlineImages) ? mf.inlineImages : [];
        const mfTech = Array.isArray(mf.technicalDiagrams) ? mf.technicalDiagrams : [];
        const trackedPaths = new Set([...mfInline.map(i => i.localPath), ...mfTech.map(d => d.localPath)]);
        for (const img of inlineImgs) {
          if (!trackedPaths.has(img.src)) {
            issues.push(`Inline image "${img.src}" is not recorded in data/image-manifests/${slug}.json.`);
          }
        }
        const GENERIC_CREATOR_RE = /^(unknown|n\/a|none|contributor|unsplash contributor|pexels contributor|author unknown|photographer)$/i;
        for (const entry of mfInline) {
          if (!/^https?:\/\//i.test(String(entry.originalImageUrl || '')) || isBlockedDomain(entry.originalImageUrl)) {
            issues.push(`Manifest entry "${entry.id}" missing valid or unblocked originalImageUrl.`);
          }
          if (!/^https?:\/\//i.test(String(entry.sourcePageUrl || '')) || isBlockedDomain(entry.sourcePageUrl)) {
            issues.push(`Manifest entry "${entry.id}" missing valid or unblocked sourcePageUrl.`);
          }
          if (!entry.creator || !String(entry.creator).trim() || GENERIC_CREATOR_RE.test(String(entry.creator).trim())) {
            issues.push(`Manifest entry "${entry.id}" has missing or generic placeholder creator attribution ("${entry.creator || ''}").`);
          }
          if (!isApprovedLicense(entry.license)) {
            issues.push(`Manifest entry "${entry.id}" has unapproved or unclear license "${entry.license || 'missing'}".`);
          }
          if (!/^https?:\/\//i.test(String(entry.licenseUrl || ''))) {
            issues.push(`Manifest entry "${entry.id}" missing licenseUrl.`);
          }
          if (!entry.downloadedAt && !entry.verifiedAt) {
            issues.push(`Manifest entry "${entry.id}" missing downloadedAt/verifiedAt timestamp.`);
          }
          if (!entry.responsivePath) {
            issues.push(`Manifest entry "${entry.id}" missing responsivePath (-720.webp).`);
          }
          if (entry.httpStatus !== 200) {
            issues.push(`Manifest entry "${entry.id}" HTTP download verification failed (status=${entry.httpStatus}).`);
          }
          if (entry.attributionRequired && !body.includes(String(entry.creator || ''))) {
            issues.push(`Inline image attribution for creator "${entry.creator}" missing from article body <figcaption>.`);
          }
        }
        for (const diag of mfTech) {
          if (!diag || !diag.localPath || (!diag.caption && !diag.description)) {
            issues.push('Manifest technicalDiagrams entry missing localPath or explanatory caption/description.');
          }
        }
        manifestVerified = true;
      } catch (e) {
        issues.push(`Invalid JSON in data/image-manifests/${slug}.json: ${e.message}`);
        manifestVerified = false;
      }
    }
  }

  // 6. Redirect collision & Render / Metadata uniqueness / Structured data validation
  const vercel = fs.existsSync(VERCEL_PATH) ? JSON.parse(fs.readFileSync(VERCEL_PATH, 'utf8')) : { redirects: [] };
  if ((vercel.redirects || []).some(r => r.source === `/blog/${slug}`)) {
    issues.push(`Slug "/blog/${slug}" collides with a vercel.json redirect.`);
  }

  const publishedArticles = getPublishedArticles();
  const renderedHtml = generateArticleHtml({
    id: `art_${slug.replace(/[^a-z0-9]/gi, '_')}`,
    title: titleStr,
    slug,
    content: body,
    excerpt: meta.excerpt || '',
    status: status || 'draft',
    author: meta.author || 'Kunal Sharma',
    featuredImage: featured,
    tags: Array.isArray(meta.tags) ? meta.tags : [String(meta.tags || 'Engineering')],
    seoTitle: seoTitleStr || undefined,
    seoKeywords: meta.primaryKeyword || meta.seoKeywords || '',
    seoDescription: seoDescStr,
    createdAt: meta.date || new Date().toISOString(),
    updatedAt: meta.date || new Date().toISOString()
  }, publishedArticles);

  const renderedTitle = ((renderedHtml.match(/<title>([^<]+)<\/title>/i) || [])[1] || '').trim();
  const renderedDesc = ((renderedHtml.match(/<meta\s+name="description"\s+content="([^"]+)"/i) || [])[1] || '').trim();
  const renderedCanonical = ((renderedHtml.match(/<link\s+rel="canonical"\s+href="([^"]+)"/i) || [])[1] || '').trim();
  const h1Count = (renderedHtml.match(/<h1\b[^>]*>/gi) || []).length;
  const ogImagePresent = /<meta\s+property="og:image"\s+content="[^"]+"/i.test(renderedHtml);

  if (h1Count !== 1) issues.push(`Rendered HTML has ${h1Count} <h1> tags (expected exactly 1).`);
  if (renderedCanonical !== `https://kawaki.co.in/blog/${slug}`) {
    issues.push(`Canonical URL mismatch: got "${renderedCanonical}", expected "https://kawaki.co.in/blog/${slug}".`);
  }
  if (!ogImagePresent) issues.push('Rendered HTML missing og:image metadata.');

  // Cross-site uniqueness against public/**/*.html (ignoring self if published file existed)
  for (const htmlFile of walkPublicHtml(PUB_DIR)) {
    const rel = path.relative(PUB_DIR, htmlFile).replace(/\\/g, '/');
    if (rel === `blog/${slug}.html`) continue;
    const html = fs.readFileSync(htmlFile, 'utf8');
    const t = ((html.match(/<title>([^<]+)<\/title>/i) || [])[1] || '').trim();
    const d = ((html.match(/<meta\s+name="description"\s+content="([^"]+)"/i) || [])[1] || '').trim();
    if (t && t === renderedTitle) issues.push(`Duplicate <title> "${renderedTitle}" collides with public/${rel}.`);
    if (d && d === renderedDesc) issues.push(`Duplicate meta description collides with public/${rel}.`);
  }

  // JSON-LD schema verification
  let schemaNodes = [];
  const ldMatch = renderedHtml.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/i);
  if (!ldMatch) {
    issues.push('Rendered HTML missing JSON-LD script block.');
  } else {
    try {
      const ld = JSON.parse(ldMatch[1]);
      schemaNodes = Array.isArray(ld['@graph']) ? ld['@graph'] : [];
      const bp = schemaNodes.find(n => n['@type'] === 'BlogPosting');
      const bc = schemaNodes.find(n => n['@type'] === 'BreadcrumbList');
      const faq = schemaNodes.find(n => n['@type'] === 'FAQPage');
      if (!bp || !bp.headline || !bp.author || !bp.publisher || !bp.image) {
        issues.push('BlogPosting JSON-LD incomplete or missing.');
      }
      if (!bc) issues.push('BreadcrumbList JSON-LD missing.');
      if (/^##\s+(?:Frequently Asked Questions|FAQs?)/im.test(body) && (!faq || !Array.isArray(faq.mainEntity) || faq.mainEntity.length < 2)) {
        issues.push('FAQ heading exists in Markdown but FAQPage JSON-LD has fewer than 2 valid Q&A entries.');
      }
    } catch (e) {
      issues.push(`Invalid JSON-LD JSON: ${e.message}`);
    }
  }

  // 7. Draft exclusion verification against build, public/blog, sitemaps, and RSS feeds
  const draftExcludedFromBuild = !publishedArticles.some(a => a.slug === slug);
  const builtHtmlExists = fs.existsSync(path.join(PUB_DIR, 'blog', `${slug}.html`));
  if (expectDraft && !draftExcludedFromBuild) {
    issues.push(`Draft "${slug}" leaked into getPublishedArticles()!`);
  }
  if (expectDraft && builtHtmlExists) {
    issues.push(`Built HTML file public/blog/${slug}.html exists while article is draft!`);
  }
  const exclusionChecks = {};
  for (const relArtifact of ['sitemap.xml', 'sitemap-blog.xml', 'rss.xml', 'feed.xml']) {
    const full = path.join(PUB_DIR, relArtifact);
    const leaked = fs.existsSync(full) && fs.readFileSync(full, 'utf8').includes(`/blog/${slug}`);
    exclusionChecks[relArtifact] = !leaked;
    if (expectDraft && leaked) {
      issues.push(`Draft URL /blog/${slug} found in public/${relArtifact}!`);
    }
  }

  const report = {
    passed: issues.length === 0,
    file: path.relative(ROOT, absPath).replace(/\\/g, '/'),
    slug,
    status,
    metrics: {
      wordCount: countWords(body),
      titleLength: titleStr.length,
      seoTitleLength: seoTitleStr.length,
      renderedTitle,
      seoDescriptionLength: seoDescStr.length,
      h2Count: qg.h2Count,
      h3Count: qg.h3Count,
      internalLinksCount: internalLinks.length,
      inlineImagesCount: inlineImgs.length,
      manifestVerified,
      schemaTypes: schemaNodes.map(n => n['@type']).filter(Boolean),
      draftExcludedFromBuild,
      builtHtmlExists,
      feedAndSitemapExcluded: exclusionChecks
    },
    images: checkedImages,
    internalLinks,
    issues,
    warnings
  };

  if (options.reportPath) {
    const rAbs = path.isAbsolute(options.reportPath) ? options.reportPath : path.resolve(ROOT, options.reportPath);
    fs.mkdirSync(path.dirname(rAbs), { recursive: true });
    fs.writeFileSync(rAbs, JSON.stringify(report, null, 2) + '\n', 'utf8');
  }

  return report;
}

function parseCliArgs(argv) {
  const fileIdx = argv.indexOf('--file');
  const reportIdx = argv.indexOf('--report');
  return {
    file: fileIdx > -1 ? argv[fileIdx + 1] : null,
    reportPath: reportIdx > -1 ? argv[reportIdx + 1] : null,
    expectDraft: !argv.includes('--allow-published'),
    requireImageManifest: argv.includes('--require-image-manifest')
  };
}

if (require.main === module) {
  const args = parseCliArgs(process.argv.slice(2));
  if (!args.file) {
    console.error('Usage: node scripts/trend-seo/qa-draft.js --file content/<slug>.md [--report path.json] [--allow-published]');
    process.exit(1);
  }
  const result = runDraftQa(args.file, args);
  console.log(JSON.stringify(result, null, 2));
  if (!result.passed) {
    console.error(`\n❌ [qa-draft] Failed with ${result.issues.length} issue(s).`);
    process.exit(1);
  }
  console.log(`\n✓ [qa-draft] ${result.file} passed all gates.`);
}

module.exports = { runDraftQa, readImageDimensions, extractInlineImages };
