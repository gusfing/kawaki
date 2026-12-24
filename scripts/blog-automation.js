#!/usr/bin/env node

const path = require('path');
const fs = require('fs');
const { contentDir, blogHtmlDir, blogPlanFile, scheduleFile } = require('./blog-automation/config.js');
const {
  getIstDate,
  loadSchedule,
  scheduleBatch,
  runDailyBatch
} = require('./blog-automation/scheduler.js');
const { runTopicResearch } = require('./blog-automation/research.js');
const { publishMarkdownFile, distributeArticle } = require('./blog-automation/publisher.js');
const { parseFrontmatter } = require('./blog-automation/quality-gate.js');

const args = process.argv.slice(2);
const cmd = (args[0] || 'help').toLowerCase();

function flagVal(name, fallback = null) {
  const idx = args.indexOf(`--${name}`);
  return idx > -1 && args[idx + 1] ? args[idx + 1] : fallback;
}

function hasFlag(name) {
  return args.includes(`--${name}`);
}

function collectPositionalArgs() {
  const out = [];
  const flagsWithValues = new Set(['--count', '--pillars', '--date', '--start-date', '--agent', '--max', '--min-score']);
  for (let i = 1; i < args.length; i++) {
    const a = args[i];
    if (flagsWithValues.has(a)) {
      i++;
      continue;
    }
    if (a.startsWith('--') || a.startsWith('-')) continue;
    out.push(a);
  }
  return out;
}

function resolveContentFiles(inputs) {
  return inputs.map(inp => {
    if (inp.endsWith('.md') && fs.existsSync(inp)) return inp;
    const inContent = inp.endsWith('.md') ? path.join(contentDir, path.basename(inp)) : path.join(contentDir, `${inp}.md`);
    return inContent;
  });
}

async function main() {
  switch (cmd) {
    case 'research': {
      const count = Number(flagVal('count', 3));
      const pillars = flagVal('pillars', undefined);
      const startDate = flagVal('start-date', undefined);
      const minScore = Number(flagVal('min-score', 50));
      const report = await runTopicResearch({
        count,
        pillars,
        startDate,
        minScore,
        live: hasFlag('live'),
        liveFeeds: hasFlag('live-feeds'),
        deep: hasFlag('deep')
      });
      console.log(`\n======================================================`);
      console.log(`🔎 KAWAKI BLOG TOPIC & KEYWORD RESEARCH (IST: ${report.todayIst})`);
      console.log(`======================================================`);
      console.log(`Open schedule dates: ${report.openScheduleDates.join(', ')}`);
      console.log(`Currently scheduled: ${report.scheduledCount}\n`);
      if (report.recommendedBatch.length === 0) {
        console.log('No eligible unscheduled topics found.');
      } else {
        report.recommendedBatch.forEach((item, idx) => {
          console.log(`[${idx + 1}] ${item.title} -> slot ${item.recommendedDate}`);
          console.log(`    Slug: ${item.slug} | Source: ${item.sourceType} (score ${item.score}) | Draft: ${item.localDraftStatus}`);
          console.log(`    Primary Keyword: "${item.primaryKeyword}" (vol: ${item.volume}, KD: ${item.kd}) | Link: ${item.targetUrl}`);
        });
      }
      console.log(`\nSaved brief: reports/seo/content-automation/latest-research.json (.md)`);
      break;
    }

    case 'schedule': {
      const inputs = collectPositionalArgs();
      if (inputs.length === 0) {
        console.error('❌ Provide 1 to 3 Markdown files or slugs: node scripts/blog-automation.js schedule content/a.md content/b.md [--date YYYY-MM-DD] [--render-cover]');
        process.exit(1);
      }
      const files = resolveContentFiles(inputs);
      const results = scheduleBatch(files, {
        date: flagVal('date', undefined),
        startDate: flagVal('start-date', undefined),
        agent: flagVal('agent', 'antigravity'),
        renderCover: hasFlag('render-cover'),
        deferCover: hasFlag('defer-cover') || !hasFlag('render-cover')
      });
      console.log(`\n✓ Scheduled ${results.length} post(s) cleanly:`);
      results.forEach((r, idx) => {
        console.log(`  ${idx + 1}. [${r.scheduledFor}] /blog/${r.slug} (${r.wordCount} words, agent=${r.scheduledBy})`);
      });
      break;
    }

    case 'daily-run':
    case 'auto':
    case 'run':
    case 'next': {
      const res = await runDailyBatch({
        force: hasFlag('force'),
        dryRun: hasFlag('dry-run'),
        dateIst: flagVal('date', undefined),
        max: Number(flagVal('max', 1)),
        distribute: hasFlag('distribute')
      });
      console.log(JSON.stringify({
        executed: res.executed,
        dryRun: Boolean(res.dryRun),
        slug: res.item ? res.item.slug : null,
        scheduledFor: res.item ? res.item.scheduledFor : null,
        message: res.message || null
      }, null, 2));
      break;
    }

    case 'status':
    case 'queue':
    case 'list': {
      const doc = loadSchedule(scheduleFile);
      const todayIst = getIstDate();
      const scheduled = doc.items.filter(i => i && i.status === 'scheduled');
      const published = doc.items.filter(i => i && i.status === 'published');
      const plan = fs.existsSync(blogPlanFile) ? JSON.parse(fs.readFileSync(blogPlanFile, 'utf8')) : { next: [] };
      console.log(`\n======================================================`);
      console.log(`📋 KAWAKI BLOG SCHEDULE (IST: ${todayIst} | Daily Cap: ${doc.dailyCap})`);
      console.log(`======================================================\n`);
      console.log(`Scheduled (${scheduled.length}):`);
      if (scheduled.length === 0) {
        console.log('  (none)');
      } else {
        scheduled.forEach((q, idx) => {
          const dueTag = q.scheduledFor <= todayIst ? 'DUE NOW' : 'UPCOMING';
          console.log(`  [${idx + 1}] ${q.scheduledFor} (${dueTag}) | ${q.title}`);
          console.log(`      /blog/${q.slug} | keyword: "${q.primaryKeyword || 'n/a'}" | by: ${q.scheduledBy || 'agent'}`);
        });
      }
      console.log(`\nRecently Published via Schedule (${published.length}):`);
      published.slice(0, 5).forEach(p => {
        console.log(`  ✅ ${p.publishedAt || p.scheduledFor} | /blog/${p.slug}`);
      });
      console.log(`\nBlog Plan Next Topics (${(plan.next || []).length}):`);
      (plan.next || []).slice(0, 5).forEach((p, idx) => {
        console.log(`  ${idx + 1}. ${p.slug} -> "${p.primaryKeyword}" (${p.linkTo})`);
      });
      console.log('');
      break;
    }

    case 'publish': {
      const targetArg = collectPositionalArgs()[0];
      if (!targetArg) {
        console.error('❌ Specify a file path or slug to publish. E.g.: node scripts/blog-automation.js publish my-slug');
        process.exit(1);
      }
      const [filePath] = resolveContentFiles([targetArg]);
      if (!fs.existsSync(filePath)) {
        console.error(`❌ File not found: ${filePath}`);
        process.exit(1);
      }
      await publishMarkdownFile(filePath, { distribute: hasFlag('distribute') });
      break;
    }

    case 'distribute': {
      const targetArg = collectPositionalArgs()[0];
      if (!targetArg) {
        console.error('❌ Specify a file path or slug to distribute.');
        process.exit(1);
      }
      const [filePath] = resolveContentFiles([targetArg]);
      if (!fs.existsSync(filePath)) {
        console.error(`❌ File not found: ${filePath}`);
        process.exit(1);
      }
      const raw = fs.readFileSync(filePath, 'utf8');
      const { metadata } = parseFrontmatter(raw);
      const slug = metadata.slug || path.basename(filePath, '.md');
      if (String(metadata.status || '').trim().toLowerCase() !== 'published') {
        console.error(`❌ Refusing distribution: content/${path.basename(filePath)} has status "${metadata.status || 'missing'}" (must be "published").`);
        process.exit(1);
      }
      const htmlPath = path.join(blogHtmlDir, `${slug}.html`);
      if (!fs.existsSync(htmlPath)) {
        console.error(`❌ Refusing distribution: public/blog/${slug}.html does not exist. Build first.`);
        process.exit(1);
      }
      await distributeArticle(
        {
          slug,
          title: metadata.title || slug,
          excerpt: metadata.excerpt || '',
          featuredImage: metadata.featuredImage || metadata.featured_image || '',
          seoDescription: metadata.seoDescription || metadata.seo_description || ''
        },
        `https://kawaki.co.in/blog/${slug}`
      );
      break;
    }

    default:
      console.log(`
Kawaki Studios - Unified Agent Blog Automation CLI

Commands:
  npm run blog:research [-- --count 3 --live]   Research fresh topics, keywords & open dates
  node scripts/blog-automation.js schedule <files...> [--date YYYY-MM-DD] [--render-cover]
                                                Validate, render covers & schedule 1-3+ posts
  npm run blog:status                           Show scheduled queue & upcoming plan topics
  npm run blog:daily [-- --dry-run]             Publish next due scheduled post (used by Actions)
  node scripts/blog-automation.js publish <slug> [--distribute]
                                                Manually publish a Markdown post with status=published
      `);
      break;
  }
}

main().catch(err => {
  console.error('❌ [Blog Automation] Error:', err.message || err);
  process.exit(1);
});
