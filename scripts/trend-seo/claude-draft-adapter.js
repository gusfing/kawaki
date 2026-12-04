#!/usr/bin/env node
/**
 * Kawaki Studios - Opt-in Claude CLI Draft Adapter
 *
 * Bridges run-pipeline.js (--draft-command) to the local Claude Code CLI (`claude -p`)
 * ONLY when Claude Code authentication/billing is active. Fails closed without invoking
 * unapproved paid APIs or substituting lower-quality fallback models.
 */

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..', '..');

function main() {
  const briefPath = process.env.KAWAKI_BRIEF_JSON;
  const discoveryPath = process.env.KAWAKI_DISCOVERY_JSON;
  const outSpecPath = process.env.KAWAKI_OUT_SPEC;

  if (!briefPath || !outSpecPath || !fs.existsSync(briefPath)) {
    console.error('❌ [claude-draft-adapter] Missing KAWAKI_BRIEF_JSON or KAWAKI_OUT_SPEC.');
    process.exit(1);
  }

  // Never inherit pay-per-token Anthropic API keys accidentally unless explicitly authorized
  if (process.env.ANTHROPIC_API_KEY && process.env.ALLOW_PAID_ANTHROPIC_API !== '1') {
    console.error('❌ [claude-draft-adapter] Refusing ANTHROPIC_API_KEY usage without ALLOW_PAID_ANTHROPIC_API=1.');
    process.exit(1);
  }

  const probe = spawnSync('claude', ['-p', 'Reply strictly with READY', '--output-format', 'text'], {
    cwd: ROOT,
    encoding: 'utf8',
    input: '',
    timeout: 20000
  });
  const combined = `${probe.stdout || ''}\n${probe.stderr || ''}`.trim();
  if (probe.status !== 0 || !/\bREADY\b/i.test(combined)) {
    console.error(`❌ [claude-draft-adapter] Claude CLI unavailable or billing/auth blocked: ${combined}`);
    process.exit(1);
  }

  const brief = JSON.parse(fs.readFileSync(briefPath, 'utf8'));
  const discoverySummary = discoveryPath && fs.existsSync(discoveryPath)
    ? JSON.parse(fs.readFileSync(discoveryPath, 'utf8'))
    : {};
  const rulesText = fs.readFileSync(path.join(ROOT, 'data', 'writing-rules.json'), 'utf8');
  const factsText = fs.readFileSync(path.join(ROOT, 'data', 'kawaki-facts.json'), 'utf8');

  const prompt = [
    'You are writing one original technical engineering blog draft for Kawaki Studios (kawaki.co.in).',
    'Output ONLY valid JSON matching this schema (no markdown fences, no commentary):',
    '{ "slug", "title" (<=60 chars), "seoTitle" (<=60 chars), "primaryKeyword", "seoKeywords", "excerpt", "seoDescription" (120-160 chars), "tags": [string], "cover": { "title", "topic", "words" }, "diagrams": [{ "id", "kicker", "title", "alt", "caption", "placementSection", "bodyHtml" }], "markdownBody" }',
    'Strict constraints:',
    '- Pass data/writing-rules.json (zero banned phrases, zero em/en dashes) and data/kawaki-facts.json disallowedClaims.',
    '- Include >= 2 canonical root-relative internal links verified against public/, >= 3 H2 sections, ## Frequently Asked Questions (>= 2 ### Q&As), and ## Conclusion.',
    '- Include 2-4 custom dark-indigo HTML diagrams matching our palette (#23003F, #2E0B4F, #18002C, #FFFDB4, #BCACCE, #F94500) and reference them cleanly in markdownBody with <figure><img src="/assets/images/blog/<slug>-<id>.webp" ... width="1280" height="720" loading="lazy" decoding="async" /><figcaption>...</figcaption></figure>.',
    '- Never fabricate case studies, client outcomes, or search volumes ("unknown" stays uninvented).',
    '',
    'Topic Brief:',
    JSON.stringify(brief.selectedTopic || brief, null, 2),
    '',
    'Evidence notes:',
    JSON.stringify({ availableSources: discoverySummary.availableSources || [] }),
    '',
    'Writing rules JSON:',
    rulesText,
    '',
    'Facts registry JSON:',
    factsText
  ].join('\n');

  const gen = spawnSync('claude', ['-p', prompt, '--output-format', 'text'], {
    cwd: ROOT,
    encoding: 'utf8',
    input: '',
    timeout: 240000,
    maxBuffer: 10 * 1024 * 1024
  });

  if (gen.status !== 0) {
    console.error(`❌ [claude-draft-adapter] Generation failed: ${gen.stderr || gen.stdout}`);
    process.exit(1);
  }

  const raw = String(gen.stdout || '').trim();
  const start = raw.indexOf('{');
  const end = raw.lastIndexOf('}');
  if (start === -1 || end <= start) {
    console.error('❌ [claude-draft-adapter] Output did not contain valid JSON spec.');
    process.exit(1);
  }

  const parsed = JSON.parse(raw.slice(start, end + 1));
  fs.writeFileSync(outSpecPath, JSON.stringify(parsed, null, 2) + '\n', 'utf8');
  console.log(`✓ [claude-draft-adapter] Wrote draft spec to ${outSpecPath}`);
}

main();
