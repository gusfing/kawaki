const fs = require('fs');
const path = require('path');
const { rootDir, queueFile, contentDir, blogHtmlDir } = require('./config.js');
const { parseFrontmatter, auditArticle } = require('./quality-gate.js');
const { generateArticleForQueueItem } = require('./content-generator.js');
const { publishMarkdownFile } = require('./publisher.js');
const { generateCover } = require('../trend-seo/generate-images.js');

const VERCEL_FILE = path.join(rootDir, 'vercel.json');
const BLOG_PLAN_FILE = path.join(rootDir, 'data', 'blog-plan.json');

function getQueue() {
  if (!fs.existsSync(queueFile)) return [];
  try {
    return JSON.parse(fs.readFileSync(queueFile, 'utf8'));
  } catch (e) {
    return [];
  }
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
  } catch (e) {
    return new Set();
  }
}

function getBlogPlanOrder(planFile = BLOG_PLAN_FILE) {
  try {
    if (!fs.existsSync(planFile)) return [];
    const plan = JSON.parse(fs.readFileSync(planFile, 'utf8'));
    return Array.isArray(plan.next) ? plan.next.map(x => x.slug).filter(Boolean) : [];
  } catch (e) {
    return [];
  }
}

function markBlogPlanDone(slug, publishedAtIso, planFile = BLOG_PLAN_FILE) {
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

function inspectDraftCandidate(mdPath, redirectedSlugs) {
  if (!fs.existsSync(mdPath)) return null;
  const raw = fs.readFileSync(mdPath, 'utf8');
  const { metadata, content } = parseFrontmatter(raw);
  const slug = metadata.slug || path.basename(mdPath, '.md');
  if (!slug || redirectedSlugs.has(slug)) return null;

  const status = String(metadata.status || 'draft').trim().toLowerCase();
  const builtHtmlExists = fs.existsSync(path.join(blogHtmlDir, `${slug}.html`));
  if (status === 'published' && builtHtmlExists) return null;
  if (!['draft', 'published'].includes(status)) return null;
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
  const blockingIssues = audit.issues.filter(iss => !(canAutoCover && iss.includes('-cover.webp')));
  if (blockingIssues.length > 0) return null;

  return {
    slug,
    title: metadata.title || slug,
    seoTitle: metadata.seoTitle || metadata.seo_title || metadata.title || slug,
    tags: metadata.tags || ['Engineering'],
    featuredImage,
    targetKeyword: metadata.primaryKeyword || metadata.seoKeywords || '',
    mdPath,
    status
  };
}

function getNextPendingItem(force = false, options = {}) {
  const queue = options.queue || getQueue();
  const targetContentDir = options.contentDir || contentDir;
  const redirectedSlugs = options.redirectedSlugs || getRedirectedSlugs();
  const planOrder = options.planOrder || getBlogPlanOrder();
  const todayStr = new Date().toISOString().slice(0, 10);

  // 1. Check due pending items in content-queue.json that already have a valid markdown draft
  for (const q of queue) {
    if (q.status !== 'pending') continue;
    if (!force && q.scheduledDate > todayStr) continue;
    const mdPath = path.join(targetContentDir, `${q.slug}.md`);
    const candidate = inspectDraftCandidate(mdPath, redirectedSlugs);
    if (candidate) {
      return { ...q, mdPath, fromQueue: true };
    }
  }

  // 2. Check written drafts in content/*.md (prioritized by data/blog-plan.json order)
  if (fs.existsSync(targetContentDir)) {
    const mdFiles = fs.readdirSync(targetContentDir).filter(f => f.endsWith('.md')).sort();
    const byPriority = [
      ...planOrder.map(s => `${s}.md`).filter(f => mdFiles.includes(f)),
      ...mdFiles.filter(f => !planOrder.includes(f.replace(/\.md$/, '')))
    ];
    for (const f of byPriority) {
      const candidate = inspectDraftCandidate(path.join(targetContentDir, f), redirectedSlugs);
      if (candidate) {
        return {
          title: candidate.title,
          seoTitle: candidate.seoTitle,
          tags: candidate.tags,
          slug: candidate.slug,
          targetKeyword: candidate.targetKeyword,
          scheduledDate: todayStr,
          mdPath: candidate.mdPath,
          fromQueue: false
        };
      }
    }
  }

  return null;
}

function promoteDraftFrontmatter(mdPath, nowIso = new Date().toISOString()) {
  const original = fs.readFileSync(mdPath, 'utf8');
  const eol = original.includes('\r\n') ? '\r\n' : '\n';
  const m = original.match(/^(---\r?\n)([\s\S]*?)(\r?\n---)/);
  if (!m) return { original, changed: false };

  let fm = m[2];
  if (/^status:\s*.+$/m.test(fm)) {
    fm = fm.replace(/^status:\s*.+$/m, 'status: "published"');
  } else {
    fm += `${eol}status: "published"`;
  }
  if (!/^date:\s*.+$/m.test(fm)) {
    fm += `${eol}date: "${nowIso}"`;
  }

  const updated = m[1] + fm + m[3] + original.slice(m[0].length);
  if (updated !== original) {
    fs.writeFileSync(mdPath, updated, 'utf8');
    return { original, changed: true };
  }
  return { original, changed: false };
}

async function runDailyBatch(force = false) {
  console.log(`\n======================================================`);
  console.log(`⏰ [Blog Automation Scheduler] Checking Daily Content Queue...`);
  console.log(`   Time: ${new Date().toISOString()}`);
  console.log(`======================================================`);

  const item = getNextPendingItem(force);
  if (!item) {
    console.log(`ℹ️ [Drip Scheduler] No publish-ready draft found in queue or content/. Nothing published.`);
    return { executed: false, message: 'No publish-ready draft' };
  }

  console.log(`\n🎯 Selected Article: "${item.title}"`);
  console.log(`   Slug: ${item.slug}`);
  console.log(`   Target Keyword: ${item.targetKeyword || 'n/a'}`);

  const mdPath = item.mdPath || path.join(contentDir, `${item.slug}.md`);
  if (!fs.existsSync(mdPath)) {
    const generated = await generateArticleForQueueItem(item);
    if (!generated) {
      return { executed: false, message: 'No written draft', item };
    }
  }

  const coverBase = path.join(rootDir, 'public', 'assets', 'images', 'blog', `${item.slug}-cover`);
  if (!fs.existsSync(`${coverBase}.jpg`) || !fs.existsSync(`${coverBase}.webp`) || !fs.existsSync(`${coverBase}-720.webp`)) {
    console.log(`\n🎨 Generating missing brand cover for ${item.slug}...`);
    generateCover({
      slug: item.slug,
      title: item.seoTitle || item.title || item.slug,
      topic: (Array.isArray(item.tags) && item.tags[0]) || 'Engineering',
      overwrite: false
    });
  }

  const nowIso = new Date().toISOString();
  const promoted = promoteDraftFrontmatter(mdPath, nowIso);
  let result;
  try {
    result = await publishMarkdownFile(mdPath);
  } catch (err) {
    if (promoted.changed) fs.writeFileSync(mdPath, promoted.original, 'utf8');
    throw err;
  }

  if (!result || !result.success) {
    if (promoted.changed) fs.writeFileSync(mdPath, promoted.original, 'utf8');
    return { executed: false, message: (result && result.error) || 'Quality gate failed', result, item };
  }

  markBlogPlanDone(item.slug, nowIso);
  return { executed: true, result, item };
}

function startDailyDaemon(checkIntervalMinutes = 60) {
  console.log(`\n🤖 [Blog Automation Daemon] Started.`);
  console.log(`   Cadence: Checking queue every ${checkIntervalMinutes} minutes.`);
  runDailyBatch().catch(err => console.error('Daemon execution error:', err.message));
  const intervalMs = checkIntervalMinutes * 60 * 1000;
  setInterval(() => {
    runDailyBatch().catch(err => console.error('Daemon execution error:', err.message));
  }, intervalMs);
}

module.exports = {
  getQueue,
  getNextPendingItem,
  inspectDraftCandidate,
  promoteDraftFrontmatter,
  markBlogPlanDone,
  runDailyBatch,
  startDailyDaemon
};

if (require.main === module) {
  const isDaemon = process.argv.includes('--daemon') || process.argv.includes('-d');
  const isForce = process.argv.includes('--force') || process.argv.includes('-f');
  if (isDaemon) {
    startDailyDaemon();
  } else {
    runDailyBatch(isForce).then(res => {
      console.log('Result:', res);
      process.exit(0);
    }).catch(err => {
      console.error(err);
      process.exit(1);
    });
  }
}
