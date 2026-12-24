#!/usr/bin/env node
/**
 * Kawaki Studios - Unified Agent-First Schedule & Daily Drip Engine
 *
 * Replaces legacy queue/watcher/adapter pipelines with a clear two-phase flow:
 *   1. AI Agents (Antigravity or /api/agent-blog) research, write, generate covers/diagrams,
 *      validate, and schedule posts into content/<slug>.md (status: "scheduled", scheduledFor: "YYYY-MM-DD")
 *      plus data/blog-schedule.json.
 *   2. Daily GitHub Actions executes runDailyBatch() once per day (default cap: 1 post/run),
 *      promoting the earliest due scheduled post (scheduledFor <= todayIst), rendering missing
 *      cover variants, stamping real publication date ISO timestamp, updating data.db + static HTML +
 *      sitemaps + RSS + llms.txt, and updating blog-schedule.json & blog-plan.json.
 */

const fs = require('fs');
const path = require('path');
const { rootDir, scheduleFile, blogPlanFile, contentDir, blogHtmlDir } = require('./config.js');
const { parseFrontmatter, auditArticle } = require('./quality-gate.js');
const { publishMarkdownFile } = require('./publisher.js');
const { generateCover } = require('../trend-seo/generate-images.js');
const { classifyHref, extractMarkdownLinks } = require('../audit-blog-links.js');

const VERCEL_FILE = path.join(rootDir, 'vercel.json');
const DEFAULT_SCHEDULE_DOC = {
  timezone: 'Asia/Kolkata',
  dailyCap: 1,
  updatedAt: null,
  items: []
};

function getIstDate(dateInput = new Date()) {
  const dt = dateInput instanceof Date ? dateInput : new Date(dateInput);
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(dt);
}

function addDaysToIstDate(istDateStr, days) {
  const [y, m, d] = String(istDateStr).split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

function loadSchedule(targetScheduleFile = scheduleFile) {
  if (!fs.existsSync(targetScheduleFile)) {
    return { ...DEFAULT_SCHEDULE_DOC, items: [] };
  }
  try {
    const parsed = JSON.parse(fs.readFileSync(targetScheduleFile, 'utf8'));
    return {
      timezone: parsed.timezone || 'Asia/Kolkata',
      dailyCap: Number(parsed.dailyCap || 1),
      updatedAt: parsed.updatedAt || null,
      items: Array.isArray(parsed.items) ? parsed.items : []
    };
  } catch (_) {
    return { ...DEFAULT_SCHEDULE_DOC, items: [] };
  }
}

function saveSchedule(doc, targetScheduleFile = scheduleFile) {
  const out = {
    timezone: doc.timezone || 'Asia/Kolkata',
    dailyCap: Number(doc.dailyCap || 1),
    updatedAt: new Date().toISOString(),
    items: Array.isArray(doc.items) ? doc.items : []
  };
  fs.mkdirSync(path.dirname(targetScheduleFile), { recursive: true });
  fs.writeFileSync(targetScheduleFile, JSON.stringify(out, null, 2) + '\n', 'utf8');
  return out;
}

function getQueue(targetScheduleFile = scheduleFile) {
  return loadSchedule(targetScheduleFile).items;
}

function getRedirectedSlugs(vercelFile = VERCEL_FILE) {
  try {
    if (!fs.existsSync(vercelFile)) return new Set();
    const vj = JSON.parse(fs.readFileSync(vercelFile, 'utf8'));
    return new Set(
      (vj.redirects || [])
        .map(r => r && r.source ? String(r.source) : '')
        .filter(s => s.startsWith('/blog/'))
        .map(s => s.slice('/blog/'.length).replace(/\/$/, ''))
    );
  } catch (_) {
    return new Set();
  }
}

function getNextOpenScheduleDate({ startDateIst, scheduleItems = [] } = {}) {
  const base = startDateIst || addDaysToIstDate(getIstDate(), 1);
  const taken = new Set(
    scheduleItems
      .filter(it => it && it.status === 'scheduled' && it.scheduledFor)
      .map(it => String(it.scheduledFor).slice(0, 10))
  );
  for (let i = 0; i < 365; i++) {
    const candidate = addDaysToIstDate(base, i);
    if (!taken.has(candidate)) return candidate;
  }
  return base;
}

function coverWordsForTags(tags) {
  const list = Array.isArray(tags) && tags.length ? tags : ['Engineering'];
  return [list[0], 'cut:Filler', list[1] || 'Real code'].join('|');
}

function ensureCoverForArticle({ slug, title, seoTitle, tags, featuredImage }) {
  const expectedPath = `/assets/images/blog/${slug}-cover.jpg`;
  if (featuredImage && featuredImage !== expectedPath) return false;
  const base = path.join(rootDir, 'public', 'assets', 'images', 'blog', `${slug}-cover`);
  if (fs.existsSync(`${base}.jpg`) && fs.existsSync(`${base}.webp`) && fs.existsSync(`${base}-720.webp`)) {
    return false;
  }
  const tagList = Array.isArray(tags) && tags.length ? tags : ['Engineering'];
  generateCover({
    slug,
    title: seoTitle || title || slug,
    topic: tagList[0],
    words: coverWordsForTags(tagList),
    overwrite: true
  });
  return true;
}

function markBlogPlanDone(slug, publishedAtIso, planFile = blogPlanFile) {
  try {
    if (!fs.existsSync(planFile)) return;
    const plan = JSON.parse(fs.readFileSync(planFile, 'utf8'));
    if (!Array.isArray(plan.next)) return;
    const idx = plan.next.findIndex(x => x.slug === slug);
    if (idx === -1) return;
    const [entry] = plan.next.splice(idx, 1);
    entry.publishedAt = publishedAtIso;
    plan.done = Array.isArray(plan.done) ? plan.done : [];
    if (!plan.done.some(d => d.slug === slug)) {
      plan.done.unshift(entry);
    }
    fs.writeFileSync(planFile, JSON.stringify(plan, null, 2) + '\n', 'utf8');
    console.log(`   ✓ Moved "${slug}" from blog-plan.json next -> done`);
  } catch (e) {
    console.warn('   ⚠️ Could not update blog-plan.json:', e.message);
  }
}

function setFrontmatterFields(mdPath, updates = {}) {
  const original = fs.readFileSync(mdPath, 'utf8');
  const eol = original.includes('\r\n') ? '\r\n' : '\n';
  const m = original.match(/^(---\r?\n)([\s\S]*?)(\r?\n---)/);
  if (!m) return { original, changed: false };

  let lines = m[2].split(/\r?\n/);
  for (const [key, val] of Object.entries(updates)) {
    const keyRe = new RegExp(`^${key}\\s*:`);
    const idx = lines.findIndex(l => keyRe.test(l));
    if (val === undefined || val === null) {
      if (idx !== -1) lines.splice(idx, 1);
      continue;
    }
    const serialized = `${key}: ${JSON.stringify(String(val))}`;
    if (idx !== -1) {
      lines[idx] = serialized;
    } else {
      lines.push(serialized);
    }
  }

  const updated = m[1] + lines.join(eol) + m[3] + original.slice(m[0].length);
  if (updated !== original) {
    fs.writeFileSync(mdPath, updated, 'utf8');
    return { original, changed: true };
  }
  return { original, changed: false };
}

function promoteDraftFrontmatter(mdPath, nowIso = new Date().toISOString()) {
  const original = fs.readFileSync(mdPath, 'utf8');
  const m = original.match(/^(---\r?\n)([\s\S]*?)(\r?\n---)/);
  if (!m) return { original, changed: false };

  const fm = m[2];
  const wasPublished = /^status:\s*["']?published["']?\s*$/mi.test(fm);
  const preserveDate = /^preserveDate:\s*(?:true|"true"|'true')\s*$/mi.test(fm);
  const hasDate = /^date:\s*.+$/m.test(fm);

  const updates = { status: 'published' };
  if (!hasDate || (!wasPublished && !preserveDate)) {
    updates.date = nowIso;
  }

  return setFrontmatterFields(mdPath, updates);
}

function validateInternalLinksForArticle(body) {
  const errors = [];
  for (const href of extractMarkdownLinks(body)) {
    const res = classifyHref(href);
    if (res.kind === 'ignore') continue;
    if (res.kind === 'broken' || res.kind === 'malformed' || res.kind === 'www') {
      errors.push(res.reason || href);
    } else if (res.kind === 'redirect') {
      errors.push(`Internal link "${res.target}" hits redirect -> use canonical "${res.destination}"`);
    }
  }
  const bodyNoCode = String(body || '').replace(/```[\s\S]*?```/g, ' ').replace(/`[^`]*`/g, ' ');
  const imgRefs = [
    ...Array.from(bodyNoCode.matchAll(/!\[[^\]]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g), m => m[1]),
    ...Array.from(bodyNoCode.matchAll(/<img\b[^>]*\bsrc=["']([^"']*)["']/gi), m => m[1])
  ];
  for (const src of imgRefs) {
    if (!src.startsWith('/')) continue;
    const clean = src.split('#')[0].split('?')[0].replace(/^\//, '');
    if (!fs.existsSync(path.join(rootDir, 'public', clean))) {
      errors.push(`Missing inline image asset "${src}" in public/`);
    }
  }
  return errors;
}

function scheduleMarkdownFile(filePath, options = {}) {
  const absPath = path.resolve(rootDir, filePath);
  if (!fs.existsSync(absPath)) {
    throw new Error(`Markdown file not found: ${filePath}`);
  }

  const raw = fs.readFileSync(absPath, 'utf8');
  const { metadata, content } = parseFrontmatter(raw);
  const slug = metadata.slug || path.basename(absPath, '.md');
  const targetBlogHtmlDir = options.blogHtmlDir || blogHtmlDir;
  const targetScheduleFile = options.scheduleFile || scheduleFile;
  const redirectedSlugs = options.redirectedSlugs || getRedirectedSlugs(options.vercelFile);

  if (redirectedSlugs.has(slug)) {
    throw new Error(`Slug "/blog/${slug}" collides with a redirect in vercel.json. Remove or target another slug first.`);
  }

  const htmlExists = fs.existsSync(path.join(targetBlogHtmlDir, `${slug}.html`));
  if (htmlExists && !options.allowReschedule) {
    throw new Error(`Article "/blog/${slug}" is already published at public/blog/${slug}.html.`);
  }

  const featuredImage = metadata.featuredImage || metadata.featured_image || `/assets/images/blog/${slug}-cover.jpg`;
  const audit = auditArticle({
    slug,
    title: metadata.title || '',
    excerpt: metadata.excerpt || '',
    seoDescription: metadata.seoDescription || metadata.seo_description || '',
    featuredImage,
    tags: metadata.tags || ['Web Development'],
    content
  });

  const deferCover = options.deferCover === true;
  const allowAutoCover = featuredImage === `/assets/images/blog/${slug}-cover.jpg`;
  const blockingIssues = audit.issues.filter(iss => {
    if ((options.renderCover || deferCover) && allowAutoCover && (iss.includes('-cover.webp') || iss.includes('Featured image path does not exist locally'))) {
      return false;
    }
    return true;
  });

  const linkErrors = validateInternalLinksForArticle(content);
  const allErrors = [...blockingIssues, ...linkErrors];
  if (allErrors.length > 0) {
    throw new Error(`Post "${slug}" failed pre-schedule validation:\n - ${allErrors.join('\n - ')}`);
  }

  const scheduleDoc = loadSchedule(targetScheduleFile);
  const scheduledFor = options.date || options.scheduledFor || metadata.scheduledFor || getNextOpenScheduleDate({
    startDateIst: options.startDate,
    scheduleItems: scheduleDoc.items
  });

  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(scheduledFor))) {
    throw new Error(`Invalid scheduled date "${scheduledFor}". Expected YYYY-MM-DD (Asia/Kolkata).`);
  }

  if (options.renderCover && allowAutoCover) {
    ensureCoverForArticle({
      slug,
      title: metadata.title,
      seoTitle: metadata.seoTitle || metadata.seo_title,
      tags: metadata.tags,
      featuredImage
    });
  }

  const agentName = options.agent || metadata.scheduledBy || 'antigravity';
  setFrontmatterFields(absPath, {
    status: 'scheduled',
    scheduledFor,
    scheduledBy: agentName,
    date: null
  });

  const nowIso = new Date().toISOString();
  const entry = {
    slug,
    title: metadata.title || slug,
    primaryKeyword: metadata.primaryKeyword || metadata.primary_keyword || '',
    targetUrl: options.targetUrl || '',
    scheduledFor,
    status: 'scheduled',
    featuredImage,
    scheduledBy: agentName,
    wordCount: audit.wordCount,
    createdAt: nowIso,
    publishedAt: null
  };

  const existingIdx = scheduleDoc.items.findIndex(i => i && i.slug === slug);
  if (existingIdx !== -1) {
    entry.createdAt = scheduleDoc.items[existingIdx].createdAt || nowIso;
    scheduleDoc.items[existingIdx] = entry;
  } else {
    scheduleDoc.items.push(entry);
  }
  scheduleDoc.items.sort((a, b) => String(a.scheduledFor || '').localeCompare(String(b.scheduledFor || '')));
  saveSchedule(scheduleDoc, targetScheduleFile);

  return entry;
}

function scheduleBatch(filePaths, options = {}) {
  const results = [];
  let cursorDate = options.startDate || options.date || null;
  for (const fp of filePaths) {
    const entry = scheduleMarkdownFile(fp, {
      ...options,
      date: cursorDate || undefined
    });
    results.push(entry);
    cursorDate = addDaysToIstDate(entry.scheduledFor, 1);
  }
  return results;
}

function inspectScheduledCandidate(mdPath, redirectedSlugs, targetBlogHtmlDir = blogHtmlDir) {
  if (!fs.existsSync(mdPath)) return null;
  const raw = fs.readFileSync(mdPath, 'utf8');
  const { metadata, content } = parseFrontmatter(raw);
  const slug = metadata.slug || path.basename(mdPath, '.md');
  if (!slug || redirectedSlugs.has(slug)) return null;

  const status = String(metadata.status || 'draft').trim().toLowerCase();
  const builtHtmlExists = fs.existsSync(path.join(targetBlogHtmlDir, `${slug}.html`));
  if (status === 'published' && builtHtmlExists) return null;
  if (status !== 'scheduled') return null;
  if (metadata.autoPublish === false || String(metadata.autoPublish || '').toLowerCase() === 'false') return null;

  const featuredImage = metadata.featuredImage || metadata.featured_image || `/assets/images/blog/${slug}-cover.jpg`;
  const audit = auditArticle({
    slug,
    title: metadata.title || '',
    excerpt: metadata.excerpt || '',
    seoDescription: metadata.seoDescription || metadata.seo_description || '',
    featuredImage,
    tags: metadata.tags || ['Web Development'],
    content
  });
  const canAutoCover = featuredImage === `/assets/images/blog/${slug}-cover.jpg`;
  const blockingIssues = audit.issues.filter(iss => {
    if (canAutoCover && (iss.includes('-cover.webp') || iss.includes('Featured image path does not exist locally'))) {
      return false;
    }
    return true;
  });
  if (blockingIssues.length > 0) return null;

  return {
    slug,
    title: metadata.title || slug,
    seoTitle: metadata.seoTitle || metadata.seo_title || metadata.title || slug,
    tags: metadata.tags || ['Engineering'],
    featuredImage,
    targetKeyword: metadata.primaryKeyword || metadata.seoKeywords || '',
    scheduledFor: String(metadata.scheduledFor || '').slice(0, 10),
    mdPath,
    status
  };
}

function getDueScheduledItems(options = {}) {
  const todayIst = options.dateIst || options.todayIst || getIstDate();
  const maxPerRun = Math.max(1, Number(options.max || 1));
  const targetContentDir = options.contentDir || contentDir;
  const targetScheduleFile = options.scheduleFile || scheduleFile;
  const targetBlogHtmlDir = options.blogHtmlDir || blogHtmlDir;
  const redirectedSlugs = options.redirectedSlugs || getRedirectedSlugs(options.vercelFile);

  const scheduleDoc = loadSchedule(targetScheduleFile);
  const bySlug = new Map();

  // Read scheduled items declared in content/*.md (source of truth for article content & frontmatter)
  if (fs.existsSync(targetContentDir)) {
    for (const f of fs.readdirSync(targetContentDir).filter(x => x.endsWith('.md')).sort()) {
      const mdPath = path.join(targetContentDir, f);
      const cand = inspectScheduledCandidate(mdPath, redirectedSlugs, targetBlogHtmlDir);
      if (cand) {
        bySlug.set(cand.slug, cand);
      }
    }
  }

  // Merge scheduledFor metadata from data/blog-schedule.json when present
  for (const row of scheduleDoc.items) {
    if (!row || row.status !== 'scheduled' || !row.slug) continue;
    const cand = bySlug.get(row.slug);
    if (cand && row.scheduledFor && !cand.scheduledFor) {
      cand.scheduledFor = String(row.scheduledFor).slice(0, 10);
    }
  }

  const due = [...bySlug.values()]
    .filter(item => item.scheduledFor && item.scheduledFor <= todayIst)
    .sort((a, b) => {
      const cmp = String(a.scheduledFor).localeCompare(String(b.scheduledFor));
      return cmp !== 0 ? cmp : a.slug.localeCompare(b.slug);
    });

  return due.slice(0, maxPerRun);
}

function getNextPendingItem(force = false, options = {}) {
  const todayIst = force ? '9999-12-31' : (options.dateIst || getIstDate());
  const due = getDueScheduledItems({ ...options, dateIst: todayIst, max: 1 });
  return due[0] || null;
}

async function runDailyBatch(arg = {}) {
  const opts = typeof arg === 'boolean' ? { force: arg } : (arg || {});
  const todayIst = opts.force ? '9999-12-31' : (opts.dateIst || getIstDate());
  const maxPerRun = Math.max(1, Number(opts.max || 1));
  const dryRun = Boolean(opts.dryRun);

  console.log(`\n======================================================`);
  console.log(`⏰ [Blog Scheduler] Checking Scheduled Queue (IST: ${getIstDate()}, target <= ${todayIst})`);
  console.log(`======================================================`);

  const dueItems = getDueScheduledItems({
    dateIst: todayIst,
    max: maxPerRun,
    contentDir: opts.contentDir,
    scheduleFile: opts.scheduleFile,
    blogHtmlDir: opts.blogHtmlDir,
    vercelFile: opts.vercelFile
  });

  if (dueItems.length === 0) {
    console.log(`ℹ️ [Blog Scheduler] No scheduled posts due for publication on or before ${todayIst}.`);
    return { executed: false, publishedItems: [], message: 'No scheduled posts due' };
  }

  const item = dueItems[0];
  console.log(`\n🎯 Selected Scheduled Post: "${item.title}"`);
  console.log(`   Slug: ${item.slug} | Scheduled For: ${item.scheduledFor}`);
  console.log(`   Primary Keyword: ${item.targetKeyword || 'n/a'}`);

  if (dryRun) {
    console.log(`🧪 [Dry Run] Verified "${item.slug}" is due and valid; skipping writes.`);
    return { executed: false, dryRun: true, wouldPublish: item, item };
  }

  ensureCoverForArticle(item);

  const nowIso = new Date().toISOString();
  const promoted = promoteDraftFrontmatter(item.mdPath, nowIso);
  let result;
  try {
    result = await publishMarkdownFile(item.mdPath, { distribute: Boolean(opts.distribute) });
  } catch (err) {
    if (promoted.changed) fs.writeFileSync(item.mdPath, promoted.original, 'utf8');
    throw err;
  }

  if (!result || !result.success) {
    if (promoted.changed) fs.writeFileSync(item.mdPath, promoted.original, 'utf8');
    return { executed: false, message: (result && result.error) || 'Quality gate failed', result, item };
  }

  markBlogPlanDone(item.slug, nowIso, opts.blogPlanFile || blogPlanFile);
  return { executed: true, result, item, publishedItems: [item] };
}

module.exports = {
  getIstDate,
  addDaysToIstDate,
  loadSchedule,
  saveSchedule,
  getQueue,
  getRedirectedSlugs,
  getNextOpenScheduleDate,
  ensureCoverForArticle,
  markBlogPlanDone,
  setFrontmatterFields,
  promoteDraftFrontmatter,
  scheduleMarkdownFile,
  scheduleBatch,
  inspectScheduledCandidate,
  getDueScheduledItems,
  getNextPendingItem,
  runDailyBatch
};

if (require.main === module) {
  const isDry = process.argv.includes('--dry-run');
  const isForce = process.argv.includes('--force') || process.argv.includes('-f');
  const dateIdx = process.argv.indexOf('--date');
  const dateIst = dateIdx > -1 ? process.argv[dateIdx + 1] : undefined;
  runDailyBatch({ force: isForce, dryRun: isDry, dateIst }).then(res => {
    console.log('Result:', res);
    process.exit(0);
  }).catch(err => {
    console.error(err);
    process.exit(1);
  });
}
