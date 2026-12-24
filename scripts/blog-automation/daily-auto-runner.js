#!/usr/bin/env node
/**
 * Daily automated blog runner for GitHub Actions.
 *
 * 1. Publishes the next due scheduled post from data/blog-schedule.json & content/*.md
 *    (status: "scheduled", scheduledFor <= today IST), capped at 1 post per day by default.
 * 2. Generates its brand cover (<slug>-cover.jpg / .webp / -720.webp) if missing, promotes
 *    frontmatter status -> "published" with real publication timestamp, updates data.db,
 *    builds static HTML / RSS / sitemaps / llms.txt, and marks schedule & blog-plan done.
 * 3. Writes published=true|false, slug=<slug>, scheduled_for=<YYYY-MM-DD> to GITHUB_OUTPUT
 *    so CI only rebuilds and commits when an article actually published.
 */

const fs = require('fs');
const { runDailyBatch } = require('./scheduler.js');

function writeGithubOutput(values) {
  const outPath = process.env.GITHUB_OUTPUT;
  if (!outPath) return;
  const lines = Object.entries(values).map(([k, v]) => `${k}=${v === undefined || v === null ? '' : v}`);
  fs.appendFileSync(outPath, lines.join('\n') + '\n', 'utf8');
}

function argVal(flag) {
  const idx = process.argv.indexOf(flag);
  return idx > -1 && process.argv[idx + 1] ? process.argv[idx + 1] : null;
}

async function main() {
  const dryRun = process.argv.includes('--dry-run') || String(process.env.DRY_RUN || '').toLowerCase() === 'true';
  const dateIst = argVal('--date') || String(process.env.TARGET_DATE_IST || '').trim() || undefined;
  const max = Number(argVal('--max') || process.env.MAX_POSTS_PER_RUN || 1);

  const batchRes = await runDailyBatch({ dryRun, dateIst, max });

  if (batchRes && batchRes.dryRun && batchRes.wouldPublish) {
    console.log(`🧪 [Daily Auto Runner] Dry-run matched scheduled post: ${batchRes.wouldPublish.slug} (${batchRes.wouldPublish.scheduledFor})`);
    writeGithubOutput({
      published: 'false',
      slug: batchRes.wouldPublish.slug,
      scheduled_for: batchRes.wouldPublish.scheduledFor || '',
      source: 'dry-run'
    });
    return;
  }

  if (batchRes && batchRes.executed && batchRes.item) {
    console.log(`✓ [Daily Auto Runner] Published scheduled post: ${batchRes.item.slug} (scheduledFor=${batchRes.item.scheduledFor})`);
    writeGithubOutput({
      published: 'true',
      slug: batchRes.item.slug,
      scheduled_for: batchRes.item.scheduledFor || '',
      source: 'scheduled-queue'
    });
    return;
  }

  console.log('ℹ️ [Daily Auto Runner] No scheduled posts due today; nothing published.');
  writeGithubOutput({ published: 'false', slug: '', scheduled_for: '', source: 'none' });
}

main().catch(err => {
  console.error('❌ [Daily Auto Runner] Fatal error:', err);
  writeGithubOutput({ published: 'false', slug: '', scheduled_for: '', source: 'error' });
  process.exit(1);
});
