const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');
const { DatabaseSync } = require('node:sqlite');
const {
  rootDir,
  contentDir,
  publicDir,
  blogHtmlDir,
  queueFile,
  historyFile,
  dbCandidates
} = require('./config.js');
const { parseFrontmatter, auditArticle } = require('./quality-gate.js');
const { publishToGoogleBusinessProfile } = require('./gbp-publisher.js');

function logHistory(entry) {
  let history = [];
  if (fs.existsSync(historyFile)) {
    try {
      history = JSON.parse(fs.readFileSync(historyFile, 'utf8'));
    } catch (e) {
      history = [];
    }
  }
  history.unshift(entry);
  fs.writeFileSync(historyFile, JSON.stringify(history, null, 2), 'utf8');
}

function updateDatabases(article) {
  const insertSql = `
    INSERT INTO blogs (id, title, slug, content, excerpt, status, author, featured_image, tags, seo_keywords, seo_description, views, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      title=excluded.title,
      slug=excluded.slug,
      content=excluded.content,
      excerpt=excluded.excerpt,
      status=excluded.status,
      author=excluded.author,
      featured_image=excluded.featured_image,
      tags=excluded.tags,
      seo_keywords=excluded.seo_keywords,
      seo_description=excluded.seo_description,
      views=excluded.views,
      created_at=excluded.created_at,
      updated_at=excluded.updated_at
  `;

  let updatedCount = 0;
  const nowUnix = Math.floor(Date.now() / 1000);
  const toUnix = val => {
    if (!val) return null;
    const ms = new Date(val).getTime();
    return Number.isNaN(ms) ? null : Math.floor(ms / 1000);
  };

  for (const dbPath of dbCandidates) {
    if (fs.existsSync(dbPath)) {
      try {
        const db = new DatabaseSync(dbPath);
        // Find existing ID and created_at by slug if already present
        let targetId = article.id;
        let existingCreatedAt = null;
        try {
          const existing = db.prepare('SELECT id, created_at FROM blogs WHERE slug = ?').get(article.slug);
          if (existing && existing.id) {
            targetId = existing.id;
          }
          if (existing && existing.created_at) {
            existingCreatedAt = typeof existing.created_at === 'number'
              ? (existing.created_at < 10000000000 ? existing.created_at : Math.floor(existing.created_at / 1000))
              : toUnix(existing.created_at);
          }
        } catch (e) {}

        if (!targetId) {
          targetId = `art_${article.slug.replace(/[^a-z0-9]/gi, '_')}`;
        }

        const createdAtUnix = toUnix(article.createdAt) || existingCreatedAt || nowUnix;
        const updatedAtUnix = toUnix(article.updatedAt) || nowUnix;

        const stmt = db.prepare(insertSql);
        stmt.run(
          targetId,
          article.title,
          article.slug,
          article.content,
          article.excerpt || '',
          'published',
          article.author || 'Kunal Sharma',
          article.featuredImage || '/assets/images/about_hero_bg.jpg',
          JSON.stringify(article.tags || ['Web Development']),
          article.seoKeywords || '',
          article.seoDescription || '',
          article.views || 0,
          createdAtUnix,
          updatedAtUnix
        );
        updatedCount++;
        console.log(`   ✓ Updated SQLite database: ${path.relative(rootDir, dbPath)} (ID: ${targetId})`);
      } catch (err) {
        console.warn(`   ⚠️ SQLite update note on ${dbPath}: ${err.message}`);
      }
    }
  }
  return updatedCount;
}

function updateQueueStatus(slug, publishedAtIso = new Date().toISOString()) {
  if (!fs.existsSync(queueFile)) return;
  try {
    const raw = JSON.parse(fs.readFileSync(queueFile, 'utf8'));
    if (Array.isArray(raw)) {
      const item = raw.find(q => q.slug === slug);
      if (item) {
        item.status = 'published';
        item.publishedAt = publishedAtIso;
        fs.writeFileSync(queueFile, JSON.stringify(raw, null, 2) + '\n', 'utf8');
        console.log(`   ✓ Marked queue item "${slug}" as published.`);
      }
      return;
    }
    const items = Array.isArray(raw.items) ? raw.items : [];
    const idx = items.findIndex(q => q && q.slug === slug);
    if (idx !== -1) {
      items[idx].status = 'published';
      items[idx].publishedAt = publishedAtIso;
    }
    raw.items = items;
    raw.updatedAt = publishedAtIso;
    fs.writeFileSync(queueFile, JSON.stringify(raw, null, 2) + '\n', 'utf8');
    if (idx !== -1) {
      console.log(`   ✓ Marked scheduled item "${slug}" as published in blog-schedule.json.`);
    }
  } catch (e) {
    console.warn('   ⚠️ Could not update schedule file:', e.message);
  }
}

async function distributeArticle(article, canonicalUrl, options = {}) {
  const results = { indexNow: false, googleIndexing: false, gbp: false };

  console.log(`\n🌐 [Opt-In Distribution] Dispatching external notifications for ${canonicalUrl}`);

  // IndexNow
  if (options.indexNow !== false) {
    try {
      const indexNowOut = execSync(`node scripts/submit-indexnow.js ${canonicalUrl}`, { cwd: rootDir, encoding: 'utf8', timeout: 30000 });
      const match = indexNowOut.match(/HTTP \d+ \w+/);
      console.log(`   ✓ [IndexNow / Bing] Response: ${match ? match[0] : 'Submitted'}`);
      results.indexNow = true;
    } catch (e) {
      console.warn(`   ⚠️ [IndexNow] Ping note: ${e.message}`);
    }
  }

  // Google Rapid Indexing API
  if (options.googleIndexing !== false) {
    const keyFile = process.env.GOOGLE_APPLICATION_CREDENTIALS || path.join(rootDir, 'service-account.json');
    if (fs.existsSync(keyFile)) {
      try {
        const gIndexOut = execSync(`node scripts/speed-index.js ${canonicalUrl}`, { cwd: rootDir, encoding: 'utf8' });
        const okLine = gIndexOut.split('\n').find(l => l.includes('URL_UPDATED') || l.includes('✓'));
        console.log(`   ✓ [Google Indexing API] ${okLine ? okLine.trim() : 'Submitted event to Googlebot'}`);
        results.googleIndexing = true;
      } catch (e) {
        console.warn(`   ℹ️ [Google Indexing API] Ping note: ${e.message}`);
      }
    } else {
      console.log(`   ℹ️ [Google Indexing API] service-account.json not active; Googlebot will discover via updated sitemap.xml.`);
    }
  }

  // Google Business Profile (Local Post via Windsor)
  if (options.gbp !== false) {
    try {
      await publishToGoogleBusinessProfile(article, canonicalUrl);
      results.gbp = true;
    } catch (gbpErr) {
      console.warn(`   ⚠️ [GBP Automation] Error posting update:`, gbpErr.message);
    }
  }

  return results;
}

async function publishMarkdownFile(filePath, options = {}) {
  const allowDistribute = options.distribute === true;
  console.log(`\n======================================================`);
  console.log(`🚀 [Blog Publisher] Processing: ${path.basename(filePath)} (${allowDistribute ? 'local + distribute' : 'local-only'})`);
  console.log(`======================================================`);

  if (!fs.existsSync(filePath)) {
    throw new Error(`File not found: ${filePath}`);
  }

  const raw = fs.readFileSync(filePath, 'utf8');
  const { metadata, content } = parseFrontmatter(raw);
  const mdStatus = String(metadata.status || '').trim().toLowerCase();
  if (mdStatus !== 'published') {
    const reason = `Refusing publishMarkdownFile: ${path.basename(filePath)} has status "${metadata.status || 'missing'}" (must be "published").`;
    console.error(`\n❌ [Blog Publisher] ${reason}`);
    return { success: false, error: reason };
  }

  const slug = metadata.slug || path.basename(filePath, '.md');
  const article = {
    id: metadata.id,
    slug: slug,
    title: metadata.title || 'Untitled Post',
    excerpt: metadata.excerpt || '',
    author: metadata.author || 'Kunal Sharma',
    featuredImage: metadata.featuredImage || metadata.featured_image || `/assets/images/blog/${slug}-cover.jpg`,
    tags: metadata.tags || ['Web Development'],
    seoKeywords: metadata.seoKeywords || metadata.seo_keywords || '',
    seoDescription: metadata.seoDescription || metadata.seo_description || '',
    views: metadata.views || 0,
    createdAt: metadata.date || metadata.publishedAt || metadata.createdAt || metadata.scheduledDate || null,
    updatedAt: metadata.updated || metadata.updatedAt || metadata.modified || metadata.lastModified || null,
    content: content
  };

  // 1. Run Editorial Quality Gate
  console.log(`\n🔍 [Step 1/5] Auditing Editorial & Technical Quality...`);
  const audit = auditArticle(article);

  if (audit.warnings.length > 0) {
    console.log(`   ⚠️ Warnings (${audit.warnings.length}):`);
    audit.warnings.forEach(w => console.log(`      - ${w}`));
  }

  if (!audit.passed) {
    console.error(`\n❌ [Quality Gate REJECTED] Article failed verification:`);
    audit.issues.forEach(iss => console.error(`   - ${iss}`));
    logHistory({
      timestamp: new Date().toISOString(),
      slug: article.slug,
      status: 'failed_quality_gate',
      errors: audit.issues
    });
    return { success: false, errors: audit.issues };
  }

  console.log(`   ✓ Quality Gate Passed: ${audit.wordCount} words, ${audit.h2Count} H2s, ${audit.internalLinksCount} internal links, zero disallowed claims.`);

  // 2. Persist to SQLite Databases
  console.log(`\n💾 [Step 2/5] Ingesting into SQLite Database...`);
  updateDatabases(article);

  // 3. Compile Static HTML, RSS/Atom Feeds & Sitemap
  console.log(`\n⚡ [Step 3/5] Building Blog Static Artifacts, RSS Feeds & Sitemap...`);
  try {
    const buildOutput = execSync('node scripts/build-blog.js && node scripts/build-rss.js', { cwd: rootDir, encoding: 'utf8' });
    console.log(buildOutput.split('\n').filter(l => l.startsWith('✓') || l.startsWith('  ->') || l.startsWith('🚀')).join('\n'));
  } catch (err) {
    console.error(`❌ [Build Error] blog/rss build failed:`, err.message);
    return { success: false, error: err.message };
  }

  // Verify HTML file was generated
  const outputHtml = path.join(blogHtmlDir, `${slug}.html`);
  if (!fs.existsSync(outputHtml)) {
    console.error(`❌ [Verification Error] Expected output file not found: ${outputHtml}`);
    return { success: false, error: `Output HTML ${outputHtml} missing` };
  }
  console.log(`   ✓ Verified public/blog/${slug}.html generated (${(fs.statSync(outputHtml).size / 1024).toFixed(1)} KB)`);

  // 4. Update Queue File
  console.log(`\n📋 [Step 4/5] Updating Topic Queue & Schedule History...`);
  updateQueueStatus(slug);

  // 5. External Search Engine Indexing & Distribution (Opt-In Only)
  const canonicalUrl = `https://kawaki.co.in/blog/${slug}`;
  let distribution = { skipped: true, reason: 'local-only default' };
  if (allowDistribute) {
    distribution = await distributeArticle(article, canonicalUrl, options);
  } else {
    console.log(`\n⏸️ [Step 5/5] External indexing & GBP distribution skipped (local-only default).`);
    console.log(`   Pass --distribute or run "node scripts/blog-automation.js distribute ${slug}" when explicitly approved.`);
  }

  logHistory({
    timestamp: new Date().toISOString(),
    slug: article.slug,
    title: article.title,
    wordCount: audit.wordCount,
    canonicalUrl,
    distributed: allowDistribute,
    status: 'published'
  });

  console.log(`\n🎉 [Blog Publisher] Local build complete for "${article.title}" (${allowDistribute ? 'external pings sent' : 'local-only'})!\n`);
  return { success: true, slug, canonicalUrl, distributed: allowDistribute, distribution };
}

module.exports = {
  publishMarkdownFile,
  distributeArticle,
  updateDatabases
};
