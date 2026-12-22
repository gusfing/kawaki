#!/usr/bin/env node
/**
 * Daily automated blog runner for GitHub Actions.
 * 1. Publishes the next ready draft in content/ (via scheduler.runDailyBatch).
 * 2. If no ready draft exists and OPENROUTER_API_KEY (or --draft-command) is configured,
 *    generates 1 trend-led draft via run-pipeline.js + openrouter-draft-adapter.js,
 *    verifies all QA/writing gates, promotes it to published, and runs publishMarkdownFile.
 * 3. Writes published=true|false and slug=<slug> to GITHUB_OUTPUT so CI only rebuilds
 *    and commits when an article actually published.
 */

const fs = require('fs');
const path = require('path');
const { contentDir } = require('./config.js');
const { runDailyBatch, promoteDraftFrontmatter, markBlogPlanDone } = require('./scheduler.js');
const { publishMarkdownFile } = require('./publisher.js');
const { runPipeline } = require('../trend-seo/run-pipeline.js');

function writeGithubOutput(values) {
  const outPath = process.env.GITHUB_OUTPUT;
  if (!outPath) return;
  const lines = Object.entries(values).map(([k, v]) => `${k}=${v === undefined || v === null ? '' : v}`);
  fs.appendFileSync(outPath, lines.join('\n') + '\n', 'utf8');
}

async function main() {
  const batchRes = await runDailyBatch();
  if (batchRes && batchRes.executed && batchRes.item) {
    console.log(`✓ [Daily Auto Runner] Published existing draft: ${batchRes.item.slug}`);
    writeGithubOutput({ published: 'true', slug: batchRes.item.slug, source: 'draft-queue' });
    return;
  }

  const customCmd = process.argv.includes('--draft-command')
    ? process.argv[process.argv.indexOf('--draft-command') + 1]
    : null;
  const hasOpenRouterKey = Boolean(String(process.env.OPENROUTER_API_KEY || '').trim());

  if (!customCmd && !hasOpenRouterKey) {
    console.log('ℹ️ [Daily Auto Runner] No ready draft waiting and OPENROUTER_API_KEY is not set; skipping AI draft generation.');
    writeGithubOutput({ published: 'false', slug: '', source: 'none' });
    return;
  }

  const draftCommand = customCmd || 'node scripts/trend-seo/openrouter-draft-adapter.js';
  console.log(`\n🤖 [Daily Auto Runner] No waiting draft; generating 1 article via trend-seo pipeline (${draftCommand})...`);

  const pipeRes = await runPipeline({
    dryRun: false,
    quick: true,
    minScore: 58,
    draftCommand,
    autoPublish: false
  });

  const summary = pipeRes && pipeRes.summary;
  if (!pipeRes || !pipeRes.ok || !summary || !summary.slug || !summary.qaReport || !summary.qaReport.passed) {
    console.log('⏸ [Daily Auto Runner] Trend pipeline did not produce a passing draft today; nothing published.');
    writeGithubOutput({ published: 'false', slug: '', source: 'trend-failed' });
    return;
  }

  const slug = summary.slug;
  const mdPath = path.join(contentDir, `${slug}.md`);
  if (!fs.existsSync(mdPath)) {
    console.error(`❌ [Daily Auto Runner] Expected generated file missing: ${mdPath}`);
    writeGithubOutput({ published: 'false', slug: '', source: 'missing-file' });
    return;
  }

  const nowIso = new Date().toISOString();
  const promoted = promoteDraftFrontmatter(mdPath, nowIso);
  let pubRes;
  try {
    pubRes = await publishMarkdownFile(mdPath);
  } catch (err) {
    if (promoted.changed) fs.writeFileSync(mdPath, promoted.original, 'utf8');
    throw err;
  }

  if (!pubRes || !pubRes.success) {
    if (promoted.changed) fs.writeFileSync(mdPath, promoted.original, 'utf8');
    console.log(`⏸ [Daily Auto Runner] Generated draft "${slug}" failed publish gate; leaving as draft.`);
    writeGithubOutput({ published: 'false', slug: '', source: 'publish-gate-failed' });
    return;
  }

  markBlogPlanDone(slug, nowIso);
  console.log(`🎉 [Daily Auto Runner] Auto-generated and published: ${slug}`);
  writeGithubOutput({ published: 'true', slug, source: 'trend-auto' });
}

main().catch(err => {
  console.error('❌ [Daily Auto Runner] Fatal error:', err);
  writeGithubOutput({ published: 'false', slug: '', source: 'error' });
  process.exit(1);
});
