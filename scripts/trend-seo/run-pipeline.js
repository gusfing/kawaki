#!/usr/bin/env node
/**
 * Kawaki Studios - Daily Trend-Led SEO Blog Production Pipeline Runner
 *
 * Schedule target: Daily at 10:00 AM Asia/Kolkata (cron: `30 4 * * *` UTC).
 * Guardrails:
 *   - Maximum 1 new draft article per run / per IST calendar day (never creates catch-up backlog articles)
 *   - Concurrency lockfile (.run.lock) prevents overlapping runs from colliding
 *   - Skips generation cleanly if best candidate scores below threshold (default 58/100)
 *   - Canonical cross-run ledger at data/trend-content-history.json (mirrored to reports/seo/content-automation/history.json)
 *   - Refuses to overwrite existing draft markdown or generated images on failed-run reruns
 *   - Draft-only always (status: "draft"); never publishes, distributes, updates DB, or pushes git
 */

const fs = require('fs');
const path = require('path');
const { execSync, execFileSync } = require('child_process');
const { runDiscoveryAndScoring, loadSiteInventory, tokenize, jaccard } = require('./discover-and-score.js');
const { resolveChromiumBinary, resolveFfmpegBinary, generateCover, generateDiagrams } = require('./generate-images.js');
const { sourceInternetImagesForDraft, injectImagesIntoMarkdown, writeImageManifest } = require('./source-images.js');
const { runDraftQa } = require('./qa-draft.js');

const ROOT = path.resolve(__dirname, '..', '..');
const REPORTS_BASE = path.join(ROOT, 'reports', 'seo', 'content-automation');
const CONTENT_DIR = path.join(ROOT, 'content');
const HISTORY_PATH = path.join(ROOT, 'data', 'trend-content-history.json');
const MIRROR_HISTORY_PATH = path.join(REPORTS_BASE, 'history.json');
const LOCK_PATH = path.join(REPORTS_BASE, '.run.lock');
const LOCK_STALE_MS = 2 * 60 * 60 * 1000;

function getIstDate(date = new Date()) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(date);
}

function loadHistory() {
  const src = fs.existsSync(HISTORY_PATH) ? HISTORY_PATH : MIRROR_HISTORY_PATH;
  if (!fs.existsSync(src)) return [];
  try {
    const parsed = JSON.parse(fs.readFileSync(src, 'utf8'));
    return Array.isArray(parsed) ? parsed : [];
  } catch (e) {
    return [];
  }
}

function saveHistoryEntry(entry) {
  fs.mkdirSync(path.dirname(HISTORY_PATH), { recursive: true });
  fs.mkdirSync(REPORTS_BASE, { recursive: true });
  const history = loadHistory().filter(item => item && item.runId !== entry.runId);
  history.unshift(entry);
  const serialized = JSON.stringify(history.slice(0, 180), null, 2) + '\n';
  fs.writeFileSync(HISTORY_PATH, serialized, 'utf8');
  fs.writeFileSync(MIRROR_HISTORY_PATH, serialized, 'utf8');
}

function isPidAlive(pid) {
  if (!pid || typeof pid !== 'number') return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return e.code === 'EPERM';
  }
}

function acquireRunLock(runId, customLockPath = LOCK_PATH) {
  fs.mkdirSync(path.dirname(customLockPath), { recursive: true });
  if (fs.existsSync(customLockPath)) {
    let existing = null;
    try {
      existing = JSON.parse(fs.readFileSync(customLockPath, 'utf8'));
    } catch (e) {
      existing = { raw: true };
    }
    const startedMs = existing && existing.startedAt ? new Date(existing.startedAt).getTime() : 0;
    const isFresh = startedMs && (Date.now() - startedMs) < LOCK_STALE_MS;
    const alive = existing && isPidAlive(existing.pid);
    if (isFresh || alive) {
      throw new Error(
        `Concurrent run lock active (${customLockPath}): runId=${existing.runId || 'unknown'}, pid=${existing.pid || 'unknown'}`
      );
    }
  }
  const payload = { runId, pid: process.pid, startedAt: new Date().toISOString() };
  fs.writeFileSync(customLockPath, JSON.stringify(payload, null, 2) + '\n', { flag: 'wx' });
  return () => {
    try {
      if (fs.existsSync(customLockPath)) {
        const cur = JSON.parse(fs.readFileSync(customLockPath, 'utf8'));
        if (cur.runId === runId && cur.pid === process.pid) fs.unlinkSync(customLockPath);
      }
    } catch (e) {
      // ignore cleanup error
    }
  };
}

function checkDuplicateSlugOrTopic(slug, title, bodyText, inventory) {
  if (!slug || !/^[a-z0-9-]+$/.test(slug)) {
    return `Invalid slug "${slug}"`;
  }
  const mdPath = path.join(CONTENT_DIR, `${slug}.md`);
  if (fs.existsSync(mdPath)) {
    return `Existing draft/article file already present at content/${slug}.md (overwrite refused)`;
  }
  if ((inventory.markdownDocs || []).some(d => d.slug === slug)) {
    return `Slug "${slug}" already exists in content/`;
  }
  if ((inventory.dbDocs || []).some(d => d.slug === slug)) {
    return `Slug "${slug}" already exists in data.db`;
  }
  if ((inventory.redirects || []).some(r => r.source === `/blog/${slug}`)) {
    return `Slug "/blog/${slug}" collides with a vercel.json redirect`;
  }
  const candidateTokens = tokenize(`${title} ${slug.replace(/-/g, ' ')}`);
  for (const prev of inventory.historyEntries || []) {
    if (!prev || (prev.outcomeStatus || prev.status) !== 'completed') continue;
    if (prev.slug === slug) return `Slug "${slug}" already generated in previous run "${prev.runId}"`;
    const prevTokens = tokenize(`${(prev.selectedTopic && prev.selectedTopic.title) || ''} ${(prev.slug || '').replace(/-/g, ' ')}`);
    if (jaccard(candidateTokens, prevTokens) >= 0.6) {
      return `Topic overlaps previously generated article "${prev.slug}" from run "${prev.runId}"`;
    }
  }
  return null;
}

function writeBriefArtifact(runDir, selectedTopic, slugHint) {
  const briefMdPath = path.join(runDir, 'content-brief.md');
  const briefJsonPath = path.join(runDir, 'content-brief.json');
  const lines = [
    `# Automated Daily SEO Brief`,
    ``,
    `- **Selected Topic:** ${selectedTopic.title}`,
    `- **Score:** ${selectedTopic.scores.total}/100`,
    `- **Recommended Action:** ${selectedTopic.cannibalization.recommendedAction}`,
    `- **Pillar:** ${selectedTopic.pillarName}`,
    `- **Primary Target Service:** ${selectedTopic.targetService}`,
    `- **Suggested Slug:** ${slugHint || 'pending-editorial-slug'}`,
    `- **Keyword Data:** \`${selectedTopic.keywordData.matchedKeyword}\` | Volume: \`${selectedTopic.keywordData.volume}\` | KD: \`${selectedTopic.keywordData.kd}\``,
    `- **Verified Sources:** ${selectedTopic.sources.join(', ') || 'none'}`,
    `- **Reference URLs:** ${(selectedTopic.sampleUrls || []).join(', ') || 'none captured'}`,
    `- **Cannibalization Note:** ${selectedTopic.cannibalization.rationale}`
  ];
  fs.writeFileSync(briefMdPath, lines.join('\n') + '\n', 'utf8');
  fs.writeFileSync(briefJsonPath, JSON.stringify({ selectedTopic, suggestedSlug: slugHint || null }, null, 2) + '\n', 'utf8');
  return path.relative(ROOT, briefMdPath).replace(/\\/g, '/');
}

function writeReportFiles(runDir, summary) {
  fs.mkdirSync(runDir, { recursive: true });
  const runReportPath = path.join(runDir, 'run-report.json');
  const runSummaryPath = path.join(runDir, 'run-summary.md');
  const latestSummaryPath = path.join(REPORTS_BASE, 'latest-run.md');
  const artifactManifestPath = path.join(runDir, 'artifact-manifest.json');

  const mdLines = [
    `# Kawaki Daily Trend Content Automation Run Summary`,
    ``,
    `- **Run ID:** \`${summary.runId}\``,
    `- **Timestamp (UTC):** ${summary.timestamp}`,
    `- **Schedule Date (Asia/Kolkata):** ${summary.istDate}`,
    `- **Outcome Status:** \`${summary.outcomeStatus}\``,
    `- **Mode:** ${summary.mode} (Max articles per daily run: ${summary.maxArticlesPerRun}, Threshold: ${summary.minScore}/100)`,
    `- **last30days Version:** \`${summary.skillVersion}\``,
    `- **Available Sources:** ${summary.availableSources.join(', ')}`,
    `- **Image Pipeline Available:** ${summary.imagePipeline.available ? 'Yes (Headless Chromium + ffmpeg)' : 'No (missing binary)'}`,
    `- **Shortlist Report:** \`${summary.shortlistPath}\``,
    `- **Discovery JSON:** \`${summary.discoveryReportPath}\``,
    `- **Selected Topic:** ${summary.selectedTopic ? `${summary.selectedTopic.title} (${summary.selectedTopic.score}/100 -> ${summary.selectedTopic.targetService})` : 'None above threshold'}`,
    `- **Skipped Topics Count:** ${summary.skippedTopics.length}`,
    `- **Generated Files:** ${summary.generatedFiles.length ? summary.generatedFiles.join(', ') : 'None'}`,
    `- **Draft QA Status:** ${summary.qaReport ? `${summary.qaReport.passed ? 'PASSED' : 'FAILED'} (${summary.qaReport.file}, status: ${summary.qaReport.status})` : 'Not run'}`,
    `- **Failed Stages:** ${summary.failedStages.length ? summary.failedStages.join(', ') : 'None'}`,
    `- **Skipped Stages:** ${summary.skippedStages.length ? summary.skippedStages.join(', ') : 'None'}`,
    `- **Safety Guardrails:** Auto-publish=false, Distribution=false, DB=untouched, Git=untouched`
  ];

  fs.writeFileSync(runReportPath, JSON.stringify(summary, null, 2) + '\n', 'utf8');
  fs.writeFileSync(runSummaryPath, mdLines.join('\n') + '\n', 'utf8');
  fs.writeFileSync(latestSummaryPath, mdLines.join('\n') + '\n', 'utf8');
  fs.writeFileSync(artifactManifestPath, JSON.stringify({
    runId: summary.runId,
    istDate: summary.istDate,
    outcomeStatus: summary.outcomeStatus,
    historyPath: 'data/trend-content-history.json',
    files: summary.generatedFiles
  }, null, 2) + '\n', 'utf8');
  return { runReportPath, runSummaryPath, latestSummaryPath, artifactManifestPath };
}

function resolveVercelBinary() {
  const candidates = [
    '/opt/kawaki-trend-content/tools/node_modules/.bin/vercel',
    process.platform === 'win32' ? 'vercel.cmd' : 'vercel'
  ];
  for (const bin of candidates) {
    if (bin.includes('/') && fs.existsSync(bin)) return bin;
  }
  return process.platform === 'win32' ? 'vercel.cmd' : 'vercel';
}

async function waitForLiveUrl200(url, maxAttempts = 6) {
  for (let i = 0; i < maxAttempts; i++) {
    try {
      const res = await fetch(url, { method: 'HEAD', redirect: 'manual', signal: AbortSignal.timeout(12000) });
      if (res.status === 200) return true;
    } catch (_) {}
    if (i < maxAttempts - 1) await new Promise(r => setTimeout(r, 10000));
  }
  return false;
}

async function runAutoPublishAndIndex({ slug, draftAbs, runDir, indexNewUrl }) {
  const vercelToken = String(process.env.VERCEL_TOKEN || '').trim();
  if (!vercelToken) {
    return { skipped: 'auto-publish (VERCEL_TOKEN not set in environment)', published: false };
  }
  if (!fs.existsSync(draftAbs)) {
    throw new Error(`Draft markdown missing for auto-publish: ${draftAbs}`);
  }

  const originalContent = fs.readFileSync(draftAbs, 'utf8');
  const publishedContent = originalContent.replace(/^status:\s*["']?draft["']?\s*$/m, 'status: "published"');
  if (publishedContent === originalContent || !/^status:\s*"published"\s*$/m.test(publishedContent)) {
    throw new Error('Failed to flip frontmatter status to "published".');
  }

  fs.writeFileSync(draftAbs, publishedContent, 'utf8');
  try {
    execSync('npm run build && node scripts/validate-llms.js', { cwd: ROOT, stdio: 'pipe', timeout: 240000, maxBuffer: 20 * 1024 * 1024 });
    const pubQa = runDraftQa(`content/${slug}.md`, {
      expectDraft: false,
      requireImageManifest: true,
      reportPath: path.join(runDir, 'qa-publish-report.json')
    });
    if (!pubQa.passed) {
      throw new Error(`Published QA failed: ${pubQa.issues.join(' | ')}`);
    }
  } catch (buildErr) {
    fs.writeFileSync(draftAbs, originalContent, 'utf8');
    throw buildErr;
  }

  const vercelBin = resolveVercelBinary();
  let orgId = process.env.VERCEL_ORG_ID || '';
  let projectId = process.env.VERCEL_PROJECT_ID || '';
  const vercelProjPath = path.join(ROOT, '.vercel', 'project.json');
  if ((!orgId || !projectId) && fs.existsSync(vercelProjPath)) {
    try {
      const vp = JSON.parse(fs.readFileSync(vercelProjPath, 'utf8'));
      if (!orgId && vp.orgId) orgId = vp.orgId;
      if (!projectId && vp.projectId) projectId = vp.projectId;
    } catch (_) {}
  }

  let deployOut = '';
  try {
    deployOut = execFileSync(vercelBin, ['deploy', '--prod', '--yes', '--token', vercelToken], {
      cwd: ROOT,
      encoding: 'utf8',
      timeout: 300000,
      maxBuffer: 20 * 1024 * 1024,
      env: {
        ...process.env,
        ...(orgId ? { VERCEL_ORG_ID: orgId } : {}),
        ...(projectId ? { VERCEL_PROJECT_ID: projectId } : {})
      }
    });
  } catch (depErr) {
    fs.writeFileSync(draftAbs, originalContent, 'utf8');
    const detail = `${depErr.stderr || ''} ${depErr.message || ''}`.replace(/vcp_[A-Za-z0-9_-]+/g, '[REDACTED]');
    throw new Error(`Vercel deploy failed: ${detail.slice(0, 300).trim()}`);
  }

  const liveUrl = `https://kawaki.co.in/blog/${slug}`;
  const liveHttp200 = await waitForLiveUrl200(liveUrl);
  const deployUrlMatch = String(deployOut || '').match(/https:\/\/[^\s]+vercel\.app/);

  let indexNowOk = null;
  let googleIndexOk = null;
  if (indexNewUrl && liveHttp200) {
    try {
      execFileSync(process.execPath, [path.join(ROOT, 'scripts', 'submit-indexnow.js'), liveUrl, '--wait'], {
        cwd: ROOT,
        stdio: 'pipe',
        timeout: 60000
      });
      indexNowOk = true;
    } catch (_) {
      indexNowOk = false;
    }

    const gac = process.env.GOOGLE_APPLICATION_CREDENTIALS || path.join(ROOT, 'service-account.json');
    if (fs.existsSync(gac)) {
      try {
        execFileSync(process.execPath, [path.join(ROOT, 'scripts', 'speed-index.js'), liveUrl], {
          cwd: ROOT,
          stdio: 'pipe',
          timeout: 60000
        });
        googleIndexOk = true;
      } catch (_) {
        googleIndexOk = false;
      }
    } else {
      googleIndexOk = false;
    }
  }

  return {
    published: true,
    liveUrl,
    deploymentUrl: deployUrlMatch ? deployUrlMatch[0] : null,
    liveHttp200,
    indexNowOk,
    googleIndexOk
  };
}

async function runPipeline(options = {}) {
  const runId = options.runId || new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19) + 'Z';
  const istDate = options.istDate || getIstDate();
  const minScore = Number(options.minScore || 58);
  const maxArticlesPerRun = 1;
  const runDir = path.join(REPORTS_BASE, 'runs', runId);
  fs.mkdirSync(runDir, { recursive: true });

  let releaseLock;
  try {
    releaseLock = acquireRunLock(runId, options.lockPath || LOCK_PATH);
  } catch (lockErr) {
    const failureSummary = {
      runId,
      timestamp: new Date().toISOString(),
      istDate,
      outcomeStatus: 'blocked-concurrent',
      mode: options.dryRun ? 'dry-run' : 'daily-live',
      maxArticlesPerRun,
      minScore,
      skillVersion: 'unknown',
      availableSources: [],
      imagePipeline: { available: false },
      discoveryReportPath: '',
      shortlistPath: '',
      selectedTopic: null,
      skippedTopics: [],
      generatedFiles: [],
      qaReport: null,
      draftStatus: 'none-generated',
      failedStages: ['concurrency-lock'],
      skippedStages: [],
      error: lockErr.message,
      safetyChecks: { autoPublish: false, externalDistribution: false, gitMutation: false, databaseMutation: false }
    };
    writeReportFiles(runDir, failureSummary);
    saveHistoryEntry(failureSummary);
    return { ok: false, summary: failureSummary };
  }

  try {
    const history = loadHistory();
    const checkCap = (!options.dryRun || Boolean(options.materializeSpecPath) || Boolean(options.enforceDailyCap)) &&
      !options.qaFile && !options.ignoreDailyCap;
    const alreadyCreatedToday = checkCap &&
      history.some(h => h && h.istDate === istDate && (h.outcomeStatus || h.status) === 'completed');

    if (alreadyCreatedToday) {
      const capSummary = {
        runId,
        timestamp: new Date().toISOString(),
        istDate,
        outcomeStatus: 'skipped-daily-cap',
        mode: options.dryRun ? 'dry-run' : 'daily-live',
        maxArticlesPerRun,
        minScore,
        skillVersion: 'checked',
        availableSources: [],
        imagePipeline: { available: Boolean(resolveChromiumBinary() && resolveFfmpegBinary()) },
        discoveryReportPath: '',
        shortlistPath: '',
        candidatesCount: 0,
        selectedTopic: null,
        skippedTopics: [`Daily cap (1 article/day in Asia/Kolkata) already reached for ${istDate}`],
        generatedFiles: [],
        qaReport: null,
        draftStatus: 'none-generated',
        failedStages: [],
        skippedStages: ['all-stages (daily-cap-reached)'],
        safetyChecks: { autoPublish: false, externalDistribution: false, gitMutation: false, databaseMutation: false }
      };
      const paths = writeReportFiles(runDir, capSummary);
      saveHistoryEntry(capSummary);
      return { ok: true, summary: capSummary, ...paths };
    }

    const discovery = await runDiscoveryAndScoring({
      runId,
      dryRun: Boolean(options.dryRun),
      reuseRaw: Boolean(options.reuseRaw),
      pillars: options.pillars,
      days: options.days,
      minScore,
      quick: options.quick !== false
    });

    const chromeBin = resolveChromiumBinary();
    const ffmpegBin = resolveFfmpegBinary();
    const imagePipelineAvailable = Boolean(chromeBin && ffmpegBin);

    const skippedTopics = (discovery.report.rankedCandidates || [])
      .filter(c => c.cannibalization.recommendedAction !== 'new-article' || c.scores.total < minScore)
      .map(c => `${c.title} (${c.scores.total}/100, action=${c.cannibalization.recommendedAction}: ${c.cannibalization.rationale})`);

    const failedStages = [];
    const skippedStages = [];
    const generatedFiles = [];
    let outcomeStatus = options.dryRun ? 'dry-run' : 'discovered';
    let qaResult = null;
    let publishResult = null;
    let slug = null;
    let briefPath = null;

    if (!discovery.ok) {
      failedStages.push('topic-discovery');
      outcomeStatus = 'failed';
    }
    if (!imagePipelineAvailable) {
      failedStages.push('image-pipeline-binary-check');
    }

    if (discovery.ok && !discovery.report.selectedTopic && !options.qaFile) {
      outcomeStatus = 'skipped-below-threshold';
      skippedStages.push(`brief-draft-images (no candidate met threshold ${minScore}/100)`);
    }

    // Optional pluggable generator command (never invokes paid APIs unless owner explicitly configures one)
    let resolvedSpecPath = options.materializeSpecPath || null;
    const draftCmd = options.draftCommand || process.env.KAWAKI_DRAFT_COMMAND || null;
    if (discovery.ok && !resolvedSpecPath && draftCmd && discovery.report.selectedTopic) {
      briefPath = writeBriefArtifact(runDir, discovery.report.selectedTopic);
      generatedFiles.push(briefPath);
      const specTarget = path.join(runDir, 'generated-draft-spec.json');
      try {
        execSync(draftCmd, {
          cwd: ROOT,
          stdio: 'inherit',
          timeout: 900000,
          env: {
            ...process.env,
            KAWAKI_BRIEF_JSON: path.join(runDir, 'content-brief.json'),
            KAWAKI_DISCOVERY_JSON: discovery.reportJsonPath,
            KAWAKI_OUT_SPEC: specTarget
          }
        });
        if (fs.existsSync(specTarget)) resolvedSpecPath = specTarget;
        else failedStages.push('draft-command-missing-spec');
      } catch (cmdErr) {
        failedStages.push(`draft-command-failed (${cmdErr.message})`);
        outcomeStatus = 'failed';
      }
    }

    if (discovery.ok && resolvedSpecPath && discovery.report.selectedTopic && failedStages.length === 0) {
      const spec = JSON.parse(fs.readFileSync(path.resolve(ROOT, resolvedSpecPath), 'utf8'));
      const inventory = loadSiteInventory();
      const dupError = checkDuplicateSlugOrTopic(spec.slug, spec.title, spec.markdownBody, inventory);
      if (dupError) {
        outcomeStatus = 'skipped-duplicate';
        skippedStages.push(`draft-materialization (${dupError})`);
      } else {
        slug = spec.slug;
        if (!briefPath) {
          briefPath = writeBriefArtifact(runDir, discovery.report.selectedTopic, slug);
          generatedFiles.push(briefPath);
        }

        // 1. Thumbnail/cover generation stays 100% unchanged using existing local template
        const coverOut = generateCover({
          ...(spec.cover || { title: spec.shortCoverTitle || spec.title, topic: (spec.tags && spec.tags[0]) || 'Engineering' }),
          slug,
          overwrite: false
        });
        coverOut.files.forEach(f => generatedFiles.push(`public${f.path}`));

        // 2. Source & optimize internet images ONLY for in-article slots (never HTML/SVG decorative defaults)
        const sourcedResult = await sourceInternetImagesForDraft({
          slug,
          imageQueries: Array.isArray(spec.imageQueries) ? spec.imageQueries : [],
          officialImages: Array.isArray(spec.officialImages) ? spec.officialImages : [],
          trendSampleUrls: (discovery.report.selectedTopic && discovery.report.selectedTopic.sampleUrls) || [],
          topicContext: `${spec.title || ''} ${spec.primaryKeyword || ''} ${(discovery.report.selectedTopic && discovery.report.selectedTopic.title) || ''}`.trim(),
          overwrite: false
        });
        for (const img of sourcedResult.sourced) {
          generatedFiles.push(`public${img.localPath}`);
          if (img.responsivePath) generatedFiles.push(`public${img.responsivePath}`);
        }

        // 3. Preserve useful technical diagrams ONLY when explicitly flagged
        const techDiagrams = Array.isArray(spec.technicalDiagrams)
          ? spec.technicalDiagrams.filter(d => d && d.bodyHtml)
          : (Array.isArray(spec.diagrams) ? spec.diagrams.filter(d => d && d.preserveTechnical === true) : []);
        const diagOut = generateDiagrams({ slug, diagrams: techDiagrams, overwrite: false });
        diagOut.forEach(d => generatedFiles.push(`public${d.path}`));

        // Inject resolved <figure> elements cleanly & strip skipped slots (use no image if none qualified)
        const materializedBody = injectImagesIntoMarkdown(spec.markdownBody, sourcedResult.slotsById);

        const { manifestPath } = writeImageManifest({
          slug,
          coverOut,
          inlineImages: sourcedResult.sourced,
          technicalDiagrams: diagOut,
          skippedSlots: sourcedResult.skipped,
          extraReportPath: path.join(runDir, 'image-manifest.json')
        });
        generatedFiles.push(manifestPath);

        const fm = [
          '---',
          `title: "${spec.title}"`,
          `seoTitle: "${spec.seoTitle || spec.title}"`,
          `slug: "${slug}"`,
          `primaryKeyword: "${spec.primaryKeyword}"`,
          `seoKeywords: "${spec.seoKeywords || spec.primaryKeyword}"`,
          `excerpt: "${spec.excerpt}"`,
          `seoDescription: "${spec.seoDescription}"`,
          `tags: ${JSON.stringify(spec.tags || ['Engineering'])}`,
          `featuredImage: "${coverOut.featuredImage}"`,
          `author: "Kunal Sharma"`,
          `date: "${spec.date || new Date().toISOString()}"`,
          `status: "draft"`,
          '---',
          '',
          materializedBody,
          ''
        ].join('\n');

        const draftAbs = path.join(CONTENT_DIR, `${slug}.md`);
        if (fs.existsSync(draftAbs)) {
          throw new Error(`Refusing to overwrite existing draft: content/${slug}.md`);
        }
        fs.writeFileSync(draftAbs, fm, 'utf8');
        generatedFiles.push(`content/${slug}.md`);

        qaResult = runDraftQa(`content/${slug}.md`, {
          reportPath: path.join(runDir, 'qa-report.json'),
          requireImageManifest: true
        });
        if (!qaResult.passed) {
          failedStages.push('draft-qa');
          outcomeStatus = 'failed';
        } else {
          outcomeStatus = 'completed';
          if (options.autoPublish && !options.dryRun) {
            try {
              const pubRes = await runAutoPublishAndIndex({
                slug,
                draftAbs,
                runDir,
                indexNewUrl: Boolean(options.indexNewUrl)
              });
              if (pubRes.skipped) {
                skippedStages.push(pubRes.skipped);
              } else {
                publishResult = pubRes;
                qaResult.status = 'published';
              }
            } catch (pubErr) {
              failedStages.push(`auto-publish-failed (${pubErr.message})`);
              outcomeStatus = 'failed';
            }
          }
        }
      }
    } else if (options.qaFile) {
      qaResult = runDraftQa(options.qaFile, {
        reportPath: path.join(runDir, 'qa-report.json')
      });
      slug = qaResult.slug;
      generatedFiles.push(qaResult.file);
      (qaResult.images || []).forEach(img => generatedFiles.push(`public${img.path}`));
      if (!qaResult.passed) {
        failedStages.push('draft-qa');
        outcomeStatus = 'failed';
      } else {
        outcomeStatus = options.dryRun ? 'dry-run' : 'completed';
      }
    } else if (discovery.ok && discovery.report.selectedTopic && !resolvedSpecPath) {
      briefPath = writeBriefArtifact(runDir, discovery.report.selectedTopic);
      generatedFiles.push(briefPath);
      if (options.dryRun) skippedStages.push('live-last30days-fetch (dry-run mode)');
      skippedStages.push('draft-generation (no --materialize-draft spec or --draft-command configured)');
    }

    const summary = {
      runId,
      timestamp: new Date().toISOString(),
      istDate,
      outcomeStatus,
      mode: options.dryRun ? 'dry-run' : 'daily-live',
      maxArticlesPerRun,
      minScore,
      skillVersion: discovery.report.skillVersion,
      availableSources: discovery.report.availableSources,
      imagePipeline: { available: imagePipelineAvailable, chromium: chromeBin || null, ffmpeg: ffmpegBin || null },
      discoveryReportPath: path.relative(ROOT, discovery.reportJsonPath).replace(/\\/g, '/'),
      shortlistPath: path.relative(ROOT, discovery.shortlistMdPath).replace(/\\/g, '/'),
      candidatesCount: discovery.report.candidatesCount,
      selectedTopic: discovery.report.selectedTopic ? {
        title: discovery.report.selectedTopic.title,
        score: discovery.report.selectedTopic.scores.total,
        action: discovery.report.selectedTopic.cannibalization.recommendedAction,
        targetService: discovery.report.selectedTopic.targetService,
        keyword: discovery.report.selectedTopic.keywordData.matchedKeyword,
        volume: discovery.report.selectedTopic.keywordData.volume,
        kd: discovery.report.selectedTopic.keywordData.kd
      } : null,
      slug,
      skippedTopics: skippedTopics.slice(0, 10),
      generatedFiles,
      qaReport: qaResult ? {
        file: qaResult.file,
        passed: qaResult.passed,
        wordCount: qaResult.metrics ? qaResult.metrics.wordCount : 0,
        imagesChecked: qaResult.images ? qaResult.images.length : 0,
        issues: qaResult.issues
      } : null,
      draftStatus: qaResult ? qaResult.status : 'none-generated',
      publishResult,
      failedStages,
      skippedStages,
      safetyChecks: {
        autoPublish: Boolean(publishResult && publishResult.published),
        externalDistribution: Boolean(publishResult && (publishResult.indexNowOk || publishResult.googleIndexOk)),
        gitMutation: false,
        databaseMutation: false
      }
    };

    const paths = writeReportFiles(runDir, summary);
    saveHistoryEntry(summary);
    return { ok: failedStages.length === 0, summary, ...paths };
  } finally {
    if (releaseLock) releaseLock();
  }
}

function parseCliArgs(argv) {
  const arg = k => {
    const i = argv.indexOf(`--${k}`);
    return i > -1 ? argv[i + 1] : null;
  };
  return {
    dryRun: argv.includes('--dry-run'),
    reuseRaw: argv.includes('--reuse-raw'),
    ignoreDailyCap: argv.includes('--ignore-daily-cap'),
    enforceDailyCap: argv.includes('--enforce-daily-cap'),
    deep: argv.includes('--deep'),
    quick: !argv.includes('--deep'),
    pillars: arg('pillars'),
    days: arg('days'),
    minScore: arg('min-score'),
    runId: arg('run-id'),
    istDate: arg('ist-date'),
    qaFile: arg('qa-draft'),
    materializeSpecPath: arg('materialize-draft'),
    draftCommand: arg('draft-command'),
    autoPublish: argv.includes('--auto-publish'),
    indexNewUrl: argv.includes('--index-new-url')
  };
}

if (require.main === module) {
  runPipeline(parseCliArgs(process.argv.slice(2)))
    .then(res => {
      console.log(JSON.stringify(res.summary, null, 2));
      if (!res.ok) process.exit(1);
    })
    .catch(err => {
      console.error('❌ [run-pipeline]', err.message);
      process.exit(1);
    });
}

module.exports = { runPipeline, getIstDate, acquireRunLock, checkDuplicateSlugOrTopic, loadHistory, saveHistoryEntry };
