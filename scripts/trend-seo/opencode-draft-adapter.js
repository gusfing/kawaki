#!/usr/bin/env node
/**
 * Kawaki Studios - OpenCode CLI Free-Tier Draft Adapter
 *
 * Bridges run-pipeline.js (--draft-command) to `opencode run --pure --format json`
 * using strictly zero-cost OpenCode Console built-in models (cost === 0).
 * Reuses the exact editorial, factual, citation, image-policy, and QA helpers.
 */

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..', '..');
const WRITING_RULES_PATH = path.join(ROOT, 'data', 'writing-rules.json');
const FACTS_PATH = path.join(ROOT, 'data', 'kawaki-facts.json');

const {
  buildDraftPrompts,
  buildRepairPrompt,
  buildCanonicalServiceCandidates,
  sanitizeSpec,
  validateSpecLocally,
  extractJsonObject
} = require('./openrouter-draft-adapter.js');

const DEFAULT_OPENCODE_FREE_MODELS = [
  'opencode/deepseek-v4.1-flash-free',
  'opencode/mimo-v2.6-flash-free',
  'opencode/big-pickle',
  'opencode/nemotron-3.5-lightning-free',
  'opencode/flint-40b-free',
  'opencode/hy4-flash-free',
  'opencode/iceman-free'
];

function isFreeOpencodeModel(modelId) {
  const m = String(modelId || '').trim();
  return m.startsWith('opencode/') && (m.endsWith('-free') || m === 'opencode/big-pickle');
}

function resolveOpencodeBinary() {
  const candidates = [
    '/opt/kawaki-trend-content/tools/node_modules/.bin/opencode',
    process.platform === 'win32' ? 'opencode.cmd' : 'opencode'
  ];
  for (const c of candidates) {
    if (c.includes('/') && fs.existsSync(c)) return c;
  }
  return process.platform === 'win32' ? 'opencode.cmd' : 'opencode';
}

function resolveModelChain(opencodeBin) {
  const envRaw = String(process.env.OPENCODE_FREE_MODELS || process.env.OPENCODE_FREE_MODEL || '').trim();
  const baseList = (envRaw ? envRaw.split(',').map(s => s.trim()).filter(Boolean) : DEFAULT_OPENCODE_FREE_MODELS.slice()).filter(isFreeOpencodeModel);
  if (baseList.length === 0) {
    throw new Error('No zero-cost OpenCode models configured.');
  }
  try {
    const res = spawnSync(opencodeBin, ['models'], { encoding: 'utf8', input: '', timeout: 15000 });
    if (res.status === 0 && res.stdout) {
      const liveSet = new Set(
        res.stdout.split(/\r?\n/).map(s => s.trim()).filter(isFreeOpencodeModel)
      );
      if (liveSet.size > 0) {
        const prioritized = baseList.filter(m => liveSet.has(m));
        for (const m of liveSet) {
          if (!prioritized.includes(m) && !/tidepool/i.test(m)) prioritized.push(m);
        }
        if (prioritized.length > 0) return prioritized;
      }
    }
  } catch (_) {}
  return baseList;
}

function parseOpencodeNdjson(stdoutText) {
  let textOut = '';
  let totalCost = 0;
  for (const line of String(stdoutText || '').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed.startsWith('{')) continue;
    try {
      const evt = JSON.parse(trimmed);
      if (evt.type === 'text' && evt.part && typeof evt.part.text === 'string') {
        textOut += evt.part.text;
      } else if (evt.type === 'step_finish' && typeof evt.part?.cost === 'number') {
        totalCost += evt.part.cost;
      } else if (evt.type === 'error' && evt.error) {
        throw new Error(evt.error.data?.message || evt.error.name || JSON.stringify(evt.error));
      }
    } catch (e) {
      if (e.message && !e.message.includes('JSON')) throw e;
    }
  }
  return { text: textOut.trim(), totalCost };
}

function callOpencodeModel(opencodeBin, tmpDir, model, promptText) {
  const res = spawnSync(
    opencodeBin,
    ['run', '--pure', '--format', 'json', '--dir', tmpDir, '-m', model, promptText],
    {
      cwd: tmpDir,
      encoding: 'utf8',
      input: '',
      timeout: 180000,
      maxBuffer: 12 * 1024 * 1024
    }
  );
  if (res.error) throw res.error;
  if (res.status !== 0) {
    throw new Error(`Exit ${res.status}: ${(res.stderr || res.stdout || '').slice(0, 260)}`);
  }
  const parsed = parseOpencodeNdjson(res.stdout);
  if (parsed.totalCost > 0) {
    throw new Error(`Unexpected non-zero cost (${parsed.totalCost}) on model ${model}`);
  }
  if (!parsed.text) {
    throw new Error(`Empty response text from OpenCode model ${model}`);
  }
  return parsed.text;
}

function main() {
  const briefPath = process.env.KAWAKI_BRIEF_JSON;
  const discoveryPath = process.env.KAWAKI_DISCOVERY_JSON;
  const outSpecPath = process.env.KAWAKI_OUT_SPEC;

  if (!briefPath || !outSpecPath || !fs.existsSync(briefPath)) {
    console.error('❌ [opencode-draft-adapter] Missing KAWAKI_BRIEF_JSON or KAWAKI_OUT_SPEC.');
    process.exit(1);
  }

  const opencodeBin = resolveOpencodeBinary();
  const modelChain = resolveModelChain(opencodeBin);
  const brief = JSON.parse(fs.readFileSync(briefPath, 'utf8'));
  const discovery = discoveryPath && fs.existsSync(discoveryPath)
    ? JSON.parse(fs.readFileSync(discoveryPath, 'utf8'))
    : {};
  const rules = JSON.parse(fs.readFileSync(WRITING_RULES_PATH, 'utf8'));
  const facts = JSON.parse(fs.readFileSync(FACTS_PATH, 'utf8'));
  const validLinks = buildCanonicalServiceCandidates(brief.selectedTopic && brief.selectedTopic.targetService);
  const { systemPrompt, baseUserPrompt } = buildDraftPrompts(brief, discovery, rules, facts, validLinks);

  const combinedPrompt = [
    systemPrompt,
    'IMPORTANT: Do NOT invoke any tools, file operations, or shell commands. Respond directly with ONLY the raw valid JSON object.',
    '',
    baseUserPrompt
  ].join('\n');

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kawaki-oc-'));
  let lastErr = null;
  try {
    for (const model of modelChain) {
      try {
        console.error(`ℹ️ [opencode-draft-adapter] Trying free OpenCode model: ${model}`);
        const firstText = callOpencodeModel(opencodeBin, tmpDir, model, combinedPrompt);
        let spec = sanitizeSpec(extractJsonObject(firstText), brief, validLinks);
        let check = validateSpecLocally(spec, rules);

        if (check.issues.length > 0) {
          console.error(`ℹ️ [opencode-draft-adapter] Refining draft from ${model} (${check.words} words, ${check.issues.length} issue(s))...`);
          const repairPrompt = [
            systemPrompt,
            'IMPORTANT: Do NOT invoke any tools, file operations, or shell commands. Respond directly with ONLY the raw valid JSON object.',
            '',
            buildRepairPrompt(spec, check, validLinks)
          ].join('\n');
          const secondText = callOpencodeModel(opencodeBin, tmpDir, model, repairPrompt);
          spec = sanitizeSpec(extractJsonObject(secondText), brief, validLinks);
          check = validateSpecLocally(spec, rules);
        }

        if (check.issues.length > 0) {
          throw new Error(`Validation issues remained after refinement: ${check.issues.join(' | ')}`);
        }

        fs.writeFileSync(outSpecPath, JSON.stringify(spec, null, 2) + '\n', 'utf8');
        console.log(`✓ [opencode-draft-adapter] Generated ${spec.slug} (${check.words} words) via free OpenCode model ${model}`);
        return;
      } catch (err) {
        lastErr = err;
        console.error(`⚠️ [opencode-draft-adapter] Model ${model} failed: ${err.message}`);
      }
    }
  } finally {
    try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch (_) {}
  }

  console.error(`❌ [opencode-draft-adapter] All OpenCode free models failed. Last error: ${lastErr ? lastErr.message : 'unknown'}`);
  process.exit(1);
}

if (require.main === module) {
  main();
}
