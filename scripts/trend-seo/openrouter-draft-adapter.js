#!/usr/bin/env node
/**
 * Kawaki Studios - OpenRouter Free-Tier Draft Adapter
 *
 * Bridges run-pipeline.js (--draft-command) to OpenRouter ":free" models only.
 * Enforces strict zero-cost model guards, writing-rules compliance,
 * kawaki-facts grounding, canonical internal links, and 1,500+ word drafts.
 */

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');
const WRITING_RULES_PATH = path.join(ROOT, 'data', 'writing-rules.json');
const FACTS_PATH = path.join(ROOT, 'data', 'kawaki-facts.json');
const { auditArticle } = require(path.join(ROOT, 'scripts', 'blog-automation', 'quality-gate.js'));
const { classifyHref, extractMarkdownLinks } = require(path.join(ROOT, 'scripts', 'audit-blog-links.js'));

const DEFAULT_FREE_MODELS = [
  'nvidia/nemotron-3-ultra-550b-a55b:free',
  'nvidia/nemotron-3.5-lightning:free',
  'openrouter/free',
  'nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free',
  'recursive/flint-v1.1:free',
  'google/gemma-4-26b-a4b-it:free',
  'google/gemma-4-31b-it:free'
];

function isFreeModelId(modelId) {
  const m = String(modelId || '').trim();
  return m === 'openrouter/free' || m.endsWith(':free');
}

async function resolveDynamicFreeModelChain() {
  const envRaw = String(process.env.OPENROUTER_FREE_MODELS || process.env.OPENROUTER_FREE_MODEL || '').trim();
  const baseList = (envRaw ? envRaw.split(',').map(s => s.trim()).filter(Boolean) : DEFAULT_FREE_MODELS.slice()).filter(isFreeModelId);
  if (baseList.length === 0) {
    throw new Error('No free OpenRouter model IDs configured (expected ":free" suffix or "openrouter/free").');
  }
  try {
    const res = await fetch('https://openrouter.ai/api/v1/models', { signal: AbortSignal.timeout(6000) });
    if (res.ok) {
      const json = await res.json();
      const liveIds = new Set(
        (json.data || [])
          .filter(m => isFreeModelId(m.id) && (m.context_length || 0) >= 32000 && !String(m.id).startsWith('~') && !/toolcall|lfm-3-1\.7b/i.test(m.id))
          .map(m => m.id)
      );
      liveIds.add('openrouter/free');
      const prioritized = baseList.filter(id => liveIds.has(id));
      for (const id of liveIds) {
        if (!prioritized.includes(id)) prioritized.push(id);
      }
      if (prioritized.length > 0) return prioritized;
    }
  } catch (_) {}
  return baseList;
}

function stripDashes(text) {
  return String(text || '')
    .replace(/\s*[—–]\s*/g, ', ')
    .replace(/[—–]/g, '-');
}

function countWords(markdown) {
  return String(markdown || '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/[#>*_`[\]()]/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
}

function normalizeSlug(rawSlug, fallbackTitle) {
  const base = String(rawSlug || fallbackTitle || 'trend-draft')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  const parts = base.split('-').filter(Boolean).slice(0, 8);
  return parts.join('-') || 'engineering-architecture-guide';
}

function clampLength(str, maxLen) {
  const clean = stripDashes(str).replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLen) return clean;
  const cut = clean.slice(0, maxLen);
  const lastSpace = cut.lastIndexOf(' ');
  return (lastSpace > Math.floor(maxLen * 0.6) ? cut.slice(0, lastSpace) : cut).replace(/[,:;-]+$/, '').trim();
}

function ensureSeoDescription(desc, title, primaryKeyword) {
  let clean = stripDashes(desc).replace(/\s+/g, ' ').trim();
  if (clean.length > 160) {
    clean = clampLength(clean, 158) + '.';
  }
  if (clean.length < 120) {
    const pad = ` Practical engineering tradeoffs, validation checks, and implementation limits for ${primaryKeyword || title || 'modern web teams'}.`;
    clean = clampLength(`${clean.replace(/\.$/, '')}.${pad}`, 158);
  }
  if (clean.length < 120) {
    clean = clampLength(`${clean} Built for founders and product engineers shipping reliable production web systems.`, 158);
  }
  return clean;
}

function buildCanonicalServiceCandidates(targetService) {
  const base = [
    targetService,
    '/solutions/ai-saas-mvp-development',
    '/services/web-application-development',
    '/services/custom-web-development',
    '/services/shopify-development',
    '/services/ai-automation',
    '/services/technical-seo',
    '/services/nextjs-development',
    '/services/ecommerce-development',
    '/website-maintenance',
    '/pricing',
    '/contact',
    '/services'
  ].filter(Boolean);

  const unique = [...new Set(base)];
  return unique.filter(href => {
    const res = classifyHref(href);
    return res.kind === 'ok';
  });
}

function buildDefaultImageQueries(title, primaryKeyword, body) {
  const h2s = [...String(body || '').matchAll(/^##\s+([^\n]+)/gm)]
    .map(m => m[1].trim())
    .filter(h => !/frequently asked questions|faq|conclusion/i.test(h));
  const topicClean = stripDashes(primaryKeyword || title || 'web software engineering').toLowerCase();
  const isEcommerce = /shopify|checkout|ecommerce|store|cart/i.test(topicClean);
  const isSeo = /seo|search|geo|crawler|sitemap|indexing/i.test(topicClean);
  const isCost = /cost|pricing|budget|agency|development/i.test(topicClean);

  const q1 = isEcommerce
    ? 'ecommerce warehouse order fulfillment packages'
    : isSeo
      ? 'analytics dashboard laptop monitor office'
      : isCost
        ? 'software engineering team meeting whiteboard'
        : 'software developer coding laptop workstation';

  const q2 = isEcommerce
    ? 'online shopping laptop credit card checkout'
    : isSeo
      ? 'server rack data center network'
      : 'engineer reviewing code desktop monitor';

  return [
    {
      id: normalizeSlug(h2s[0] || 'engineering-architecture', 'engineering-architecture').slice(0, 32),
      query: q1,
      fallbackQuery: 'software developer laptop office',
      sectionHeading: h2s[0] ? `## ${h2s[0]}` : '',
      alt: `Team reviewing ${clampLength(title, 55)} engineering workflow`,
      caption: 'Practical technical planning and execution workflow.'
    },
    {
      id: normalizeSlug(h2s[1] || 'verification-checklist', 'verification-checklist').slice(0, 32),
      query: q2,
      fallbackQuery: 'server data center computer',
      sectionHeading: h2s[1] ? `## ${h2s[1]}` : '',
      alt: `Production system verification setup for ${clampLength(title, 50)}`,
      caption: 'Production monitoring and structured verification checks.'
    }
  ];
}

function sanitizeSpec(rawSpec, brief, validLinks) {
  const topic = brief.selectedTopic || brief;
  const slug = normalizeSlug(rawSpec.slug, rawSpec.title || topic.title);
  const title = clampLength(rawSpec.title || topic.title, 60);
  const seoTitle = clampLength(rawSpec.seoTitle || title, 60);
  const primaryKeyword = stripDashes(rawSpec.primaryKeyword || (topic.keyword && topic.keyword !== 'unmapped-trend' ? topic.keyword : title.toLowerCase())).trim();
  const seoDescription = ensureSeoDescription(rawSpec.seoDescription || rawSpec.excerpt || '', title, primaryKeyword);
  const excerpt = clampLength(rawSpec.excerpt || seoDescription, 180);
  const tags = Array.isArray(rawSpec.tags) && rawSpec.tags.length > 0
    ? rawSpec.tags.map(t => clampLength(t, 32)).filter(Boolean).slice(0, 4)
    : ['Engineering', 'Web Architecture'];

  let body = stripDashes(String(rawSpec.markdownBody || '')).trim();
  // Remove accidental top H1 since blog builder injects H1 from frontmatter title
  body = body.replace(/^#\s+[^\n]+\n+/, '').trim();
  // Strip any accidental external hotlinked images
  body = body.replace(/!\[[^\]]*\]\(https?:\/\/[^)]+\)/gi, '');
  body = body.replace(/<img[^>]+src=["']https?:\/\/[^"']+["'][^>]*>/gi, '');

  // Preserve technical diagrams ONLY when explicitly flagged for genuine explanatory value
  const rawTechDiagrams = Array.isArray(rawSpec.technicalDiagrams)
    ? rawSpec.technicalDiagrams
    : (Array.isArray(rawSpec.diagrams) ? rawSpec.diagrams.filter(d => d && d.preserveTechnical === true) : []);
  const technicalDiagrams = rawTechDiagrams
    .filter(d => d && d.id && d.bodyHtml && !/https?:\/\//i.test(String(d.bodyHtml)))
    .slice(0, 2)
    .map(d => ({
      id: normalizeSlug(d.id, 'diagram').slice(0, 28),
      preserveTechnical: true,
      kicker: clampLength(d.kicker || 'ARCHITECTURE', 28).toUpperCase(),
      title: clampLength(d.title || title, 64),
      alt: clampLength(d.alt || `${title} technical diagram`, 125),
      caption: clampLength(d.caption || d.title || 'Technical workflow diagram.', 120),
      bodyHtml: stripDashes(String(d.bodyHtml))
    }));

  // Dynamic section-matched internet image search slots (0 to 3; never forced or padded)
  const hasExplicitImageQueries = Array.isArray(rawSpec.imageQueries);
  let imageQueries = hasExplicitImageQueries ? rawSpec.imageQueries.slice(0, 3) : [];
  imageQueries = imageQueries
    .filter(q => q && q.query)
    .map((q, idx) => ({
      id: normalizeSlug(q.id || `photo-${idx + 1}`, `photo-${idx + 1}`).slice(0, 32),
      query: clampLength(q.query, 80),
      fallbackQuery: clampLength(q.fallbackQuery || '', 80),
      sectionHeading: stripDashes(q.sectionHeading || '').trim(),
      alt: clampLength(q.alt || `${title} reference photograph`, 125),
      caption: clampLength(q.caption || '', 120)
    }));
  if (!hasExplicitImageQueries) {
    imageQueries = buildDefaultImageQueries(title, primaryKeyword, body);
  }

  // Ensure each image slot marker is placed in markdownBody cleanly so run-pipeline.js can resolve or strip it
  const h2Matches = [...body.matchAll(/\n##\s+[^\n]+/g)];
  const faqIdx = body.search(/\n##\s+Frequently Asked Questions/i);
  imageQueries.forEach((slot, idx) => {
    const marker = `<!-- IMAGE_SLOT: ${slot.id} -->`;
    if (body.includes(marker)) return;
    const targetH2 = h2Matches[idx + 1] || h2Matches[idx];
    if (targetH2 && targetH2.index !== undefined) {
      const insertAt = targetH2.index;
      body = body.slice(0, insertAt) + `\n\n${marker}\n\n` + body.slice(insertAt);
    } else if (faqIdx !== -1) {
      body = body.slice(0, faqIdx) + `\n\n${marker}\n\n` + body.slice(faqIdx);
    } else {
      body += `\n\n${marker}`;
    }
  });

  // Ensure at least 2 verified canonical internal links exist and zero broken markdown links remain
  const existingLinks = extractMarkdownLinks(body).filter(h => h.startsWith('/'));
  const validExisting = existingLinks.filter(h => {
    const r = classifyHref(h);
    return r.kind !== 'broken' && r.kind !== 'malformed' && r.kind !== 'www' && r.kind !== 'redirect';
  });

  if (validExisting.length < 2) {
    const pickA = validLinks[0] || '/services/custom-web-development';
    const pickB = validLinks.find(l => l !== pickA) || '/contact';
    body += `\n\nExplore Kawaki Studios [engineering services](${pickA}) or [discuss your architecture roadmap](${pickB}) with our New Delhi team.\n`;
  }

  const coverWords = rawSpec.cover && rawSpec.cover.words
    ? stripDashes(String(rawSpec.cover.words))
    : `${tags[0] || 'Systems'}|Speed|cut:Bloat`;

  return {
    slug,
    title,
    seoTitle,
    primaryKeyword,
    seoKeywords: stripDashes(rawSpec.seoKeywords || `${primaryKeyword}, web engineering`),
    excerpt,
    seoDescription,
    tags,
    cover: {
      title: clampLength((rawSpec.cover && rawSpec.cover.title) || title, 46),
      topic: clampLength((rawSpec.cover && rawSpec.cover.topic) || tags[0] || 'Engineering', 24),
      words: coverWords
    },
    imageQueries,
    technicalDiagrams,
    markdownBody: body
  };
}

function validateSpecLocally(spec, rules) {
  const issues = [];
  const words = countWords(spec.markdownBody);
  if (words < 1500) {
    issues.push(`Word count is ${words}; must be at least 1500 words.`);
  }

  const h2Count = (spec.markdownBody.match(/^##\s+/gm) || []).length;
  if (h2Count < 3) {
    issues.push(`Only ${h2Count} H2 sections; expected at least 3.`);
  }

  // Validate heading nesting (no H4 jumping past missing H3, no empty heading sections)
  const bodyNoCode = String(spec.markdownBody || '').replace(/```[\s\S]*?```/g, '');
  const lines = bodyNoCode.split(/\r?\n/);
  let lastLevel = 1;
  let lastHeadingLineIdx = -1;
  let hasContentSinceHeading = true;
  lines.forEach((line, idx) => {
    const hm = line.match(/^(#{2,6})\s+(.+)/);
    if (hm) {
      const lvl = hm[1].length;
      if (lastHeadingLineIdx !== -1 && !hasContentSinceHeading && lvl <= lastLevel) {
        issues.push(`Empty heading section before "${hm[2].trim()}".`);
      }
      if (lvl > lastLevel + 1) {
        issues.push(`Skipped heading hierarchy level: H${lvl} ("${hm[2].trim()}") without parent H${lvl - 1}.`);
      }
      lastLevel = lvl;
      lastHeadingLineIdx = idx;
      hasContentSinceHeading = false;
    } else if (line.trim()) {
      hasContentSinceHeading = true;
    }
  });
  if (lastHeadingLineIdx !== -1 && !hasContentSinceHeading) {
    issues.push('Article ends with an empty heading section.');
  }

  const fullText = `${spec.title}\n${spec.seoTitle}\n${spec.excerpt}\n${spec.seoDescription}\n${spec.markdownBody}`;
  for (const p of rules.bannedPhrases || []) {
    const m = fullText.match(new RegExp(p, 'i'));
    if (m) issues.push(`Matched banned phrase "${m[0]}".`);
  }
  for (const ch of rules.bannedCharacters || []) {
    if (fullText.includes(ch)) issues.push(`Matched banned character "${ch}".`);
  }

  if (spec.primaryKeyword && spec.primaryKeyword.length >= 4) {
    const kwRe = new RegExp(spec.primaryKeyword.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
    const kwHits = (spec.markdownBody.match(kwRe) || []).length;
    const maxHits = Math.max(12, Math.ceil(words / 90));
    if (kwHits > maxHits) {
      issues.push(`Keyword stuffing risk: "${spec.primaryKeyword}" appeared ${kwHits} times (max ${maxHits}).`);
    }
  }

  const qg = auditArticle({
    title: spec.title,
    slug: spec.slug,
    content: spec.markdownBody,
    excerpt: spec.excerpt,
    seoDescription: spec.seoDescription,
    seoKeywords: spec.primaryKeyword,
    featuredImage: `/assets/images/blog/${spec.slug}-cover.jpg`
  });
  for (const qgIssue of qg.issues) {
    // Cover .webp and -720.webp are rendered immediately after this adapter returns
    if (String(qgIssue).startsWith('featuredImage needs ')) continue;
    issues.push(qgIssue);
  }

  const mdLinks = extractMarkdownLinks(spec.markdownBody);
  for (const href of mdLinks) {
    if (href.startsWith(`/assets/images/blog/${spec.slug}-`)) continue;
    const res = classifyHref(href);
    if (res.kind === 'broken' || res.kind === 'malformed' || res.kind === 'www' || res.kind === 'redirect') {
      issues.push(`Invalid internal link "${href}": ${res.reason || res.kind}`);
    }
  }

  return { words, issues };
}

async function callOpenRouter({ apiKey, model, messages, maxTokens = 7500 }) {
  for (let attempt = 1; attempt <= 2; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 180000);
    try {
      const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
        method: 'POST',
        signal: controller.signal,
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
          'HTTP-Referer': 'https://kawaki.co.in',
          'X-Title': 'Kawaki Studios Trend Content Pipeline'
        },
        body: JSON.stringify({
          model,
          messages,
          max_tokens: maxTokens,
          temperature: 0.35,
          stream: true,
          reasoning: { effort: 'low' }
        })
      });
      if (res.status === 429 && attempt === 1) {
        clearTimeout(timer);
        await new Promise(r => setTimeout(r, 4000));
        continue;
      }
      if (!res.ok) {
        const errText = await res.text();
        throw new Error(`HTTP ${res.status}: ${errText.slice(0, 260)}`);
      }
      const ct = String(res.headers.get('content-type') || '').toLowerCase();
      if (!ct.includes('text/event-stream')) {
        const text = await res.text();
        const json = JSON.parse(text);
        const content = json && json.choices && json.choices[0] && json.choices[0].message && json.choices[0].message.content;
        if (!content || !String(content).trim()) {
          throw new Error(`Empty response content from model ${model}`);
        }
        return { modelUsed: json.model || model, content: String(content) };
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder('utf-8');
      let buf = '';
      let assembled = '';
      let modelUsed = model;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        const lines = buf.split('\n');
        buf = lines.pop() || '';
        for (const rawLine of lines) {
          const line = rawLine.trim();
          if (!line.startsWith('data:')) continue;
          const payload = line.slice(5).trim();
          if (!payload || payload === '[DONE]') continue;
          try {
            const evt = JSON.parse(payload);
            if (evt.model) modelUsed = evt.model;
            const delta = evt.choices && evt.choices[0] && evt.choices[0].delta;
            if (delta && typeof delta.content === 'string') {
              assembled += delta.content;
            }
          } catch (_) {}
        }
      }
      if (!assembled.trim()) {
        throw new Error(`Empty response content from model ${model}`);
      }
      return { modelUsed, content: assembled };
    } finally {
      clearTimeout(timer);
    }
  }
}

function extractJsonObject(raw) {
  const str = String(raw || '').replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
  const start = str.indexOf('{');
  const end = str.lastIndexOf('}');
  if (start === -1 || end <= start) {
    throw new Error('Model response did not contain a JSON object.');
  }
  const slice = str.slice(start, end + 1);
  try {
    return JSON.parse(slice);
  } catch (firstErr) {
    // Repair common LLM JSON glitches (trailing commas or literal newlines/tabs inside strings)
    let inStr = false, esc = false, repaired = '';
    for (let i = 0; i < slice.length; i++) {
      const ch = slice[i];
      if (inStr) {
        if (esc) { repaired += ch; esc = false; }
        else if (ch === '\\') { repaired += ch; esc = true; }
        else if (ch === '"') { repaired += ch; inStr = false; }
        else if (ch === '\n') { repaired += '\\n'; }
        else if (ch === '\r') { /* skip */ }
        else if (ch === '\t') { repaired += '\\t'; }
        else { repaired += ch; }
      } else {
        if (ch === '"') inStr = true;
        repaired += ch;
      }
    }
    repaired = repaired.replace(/,\s*([}\]])/g, '$1');
    return JSON.parse(repaired);
  }
}

function buildDraftPrompts(brief, discovery, rules, facts, validLinks) {
  const sampleUrls = Array.isArray(brief.selectedTopic && brief.selectedTopic.sampleUrls)
    ? brief.selectedTopic.sampleUrls.filter(u => /^https?:\/\//i.test(String(u || '')))
    : [];

  const systemPrompt = [
    'You are a senior technical writer for Kawaki Studios (kawaki.co.in, based in New Delhi, India).',
    'Write plain, specific, honest engineering prose for founders and product leads.',
    'STRICTLY FORBIDDEN characters: em dash "—" and en dash "–". Never output them anywhere.',
    `STRICTLY FORBIDDEN phrases (regexes): ${JSON.stringify(rules.bannedPhrases || [])}`,
    `STRICTLY FORBIDDEN studio claims: ${JSON.stringify(facts.disallowedClaims || [])}`,
    `Editorial rules from writing-rules.json: ${JSON.stringify(rules.editorialStandards || {})}`,
    `Image & failure rules from writing-rules.json: ${JSON.stringify({ imagePolicy: rules.imagePolicy || {}, failureBehavior: rules.failureBehavior || {} })}`,
    'Never invent client counts, testimonials, prices outside verified ranges, search volumes, or unverified source URLs.',
    'Always distinguish self-reported community claims or external news from Kawaki Studios engineering interpretation.',
    'Return ONLY a single valid JSON object (no markdown fences before or after).'
  ].join('\n');

  const baseUserPrompt = [
    'Generate a complete blog draft JSON spec for this selected topic brief.',
    'Required JSON keys:',
    '{',
    '  "slug": "lowercase-kebab-case-4-to-7-words",',
    '  "title": "Sentence or clear title <= 58 chars",',
    '  "seoTitle": "SEO title <= 58 chars",',
    '  "primaryKeyword": "concise target phrase",',
    '  "seoKeywords": "comma, separated, keywords",',
    '  "excerpt": "1-2 plain sentences under 160 chars",',
    '  "seoDescription": "STRICTLY 130-155 characters summarizing practical engineering value",',
    '  "tags": ["TagOne", "TagTwo"],',
    '  "cover": { "title": "Short Cover Title <= 42 chars", "topic": "Short Topic", "words": "Word1|Word2|cut:Hype" },',
    '  "imageQueries": [',
    '    { "id": "descriptive-section-slug-1", "query": "3-5 plain photographic keywords", "fallbackQuery": "broader 2-3 keywords", "sectionHeading": "## Matching H2 heading", "alt": "Descriptive alt text describing concrete photo subject", "caption": "Short relevant section caption" }',
    '  ],',
    '  "markdownBody": "COMPLETE PRACTICAL ENGINEERING ARTICLE IN MARKDOWN (ZERO FILLER OR PADDING)"',
    '}',
    '',
    'Article requirements for markdownBody:',
    '- Write 5 substantial ## H2 sections (~300 words each) plus ## Frequently Asked Questions (3 ### questions with direct answers), totaling ~1,650 to 2,000 words of concrete decisions, criteria, tradeoffs, security/backup checks, and US + India budget context on the FIRST draft without repetitive padding or filler.',
    '- Do NOT start markdownBody with a # H1 heading. Maintain strict ## -> ### hierarchy with zero skipped levels and zero empty heading sections.',
    '- Cite verified primary source URLs directly with clean markdown links ONLY from the verified list below; if a claim lacks source evidence, omit or explicitly qualify it:',
    `  ${JSON.stringify(sampleUrls)}`,
    '- Include a concise Markdown comparison table ONLY when comparing choices genuinely helps readers decide.',
    '- Include 4-5 clear ## H2 sections, a practical implementation checklist, ## Frequently Asked Questions (3 ### questions with direct answers), and clear service/next-step CTAs.',
    '- Include 3-5 canonical internal markdown links chosen ONLY from this verified list (use exact paths):',
    `  ${JSON.stringify(validLinks)}`,
    '- imageQueries is dynamic (0 to 3 entries matching genuine visual sections; do NOT force unnecessary photos or generate decorative HTML/SVG diagrams). Place <!-- IMAGE_SLOT: <id> --> only where a matching imageQueries entry belongs.',
    '- Place primaryKeyword naturally in the intro, one ## heading, and seoTitle without repeating it mechanically.',
    '',
    'Topic Brief:',
    JSON.stringify(brief.selectedTopic || brief, null, 2),
    '',
    'Verified Studio Context:',
    JSON.stringify({
      studio: {
        name: facts.verifiedStudioFacts && facts.verifiedStudioFacts.name,
        headquarters: facts.verifiedStudioFacts && facts.verifiedStudioFacts.headquarters,
        serviceModel: facts.verifiedStudioFacts && facts.verifiedStudioFacts.serviceModel,
        collaborationModel: facts.verifiedStudioFacts && facts.verifiedStudioFacts.collaborationModel
      },
      technologies: facts.verifiedTechnologies
    }),
    '',
    'Discovery Metadata:',
    JSON.stringify({ availableSources: discovery.availableSources || [] })
  ].join('\n');

  return { systemPrompt, baseUserPrompt };
}

function buildRepairPrompt(spec, check, validLinks) {
  return [
    'Fix and expand your JSON spec so it passes all checks strictly.',
    `Current word count: ${check.words} (MUST be at least 1,650 words without repetitive filler).`,
    `Issues to resolve: ${JSON.stringify(check.issues)}`,
    `Allowed internal link paths ONLY: ${JSON.stringify(validLinks)}`,
    'Preserve all valid fields, expand the technical sections substantially with real architectural details and operational tradeoffs so wordCount exceeds 1,650 words, remove any banned phrases or em/en dashes, and return ONLY valid JSON.',
    'Previous JSON:',
    JSON.stringify(spec)
  ].join('\n');
}

async function main() {
  const briefPath = process.env.KAWAKI_BRIEF_JSON;
  const discoveryPath = process.env.KAWAKI_DISCOVERY_JSON;
  const outSpecPath = process.env.KAWAKI_OUT_SPEC;
  const apiKey = String(process.env.OPENROUTER_API_KEY || '').trim();

  if (!briefPath || !outSpecPath || !fs.existsSync(briefPath)) {
    console.error('❌ [openrouter-draft-adapter] Missing KAWAKI_BRIEF_JSON or KAWAKI_OUT_SPEC.');
    process.exit(1);
  }
  if (!apiKey) {
    console.error('❌ [openrouter-draft-adapter] Missing OPENROUTER_API_KEY in environment.');
    process.exit(1);
  }

  const modelChain = await resolveDynamicFreeModelChain();
  const brief = JSON.parse(fs.readFileSync(briefPath, 'utf8'));
  const discovery = discoveryPath && fs.existsSync(discoveryPath)
    ? JSON.parse(fs.readFileSync(discoveryPath, 'utf8'))
    : {};
  const rules = JSON.parse(fs.readFileSync(WRITING_RULES_PATH, 'utf8'));
  const facts = JSON.parse(fs.readFileSync(FACTS_PATH, 'utf8'));
  const validLinks = buildCanonicalServiceCandidates(brief.selectedTopic && brief.selectedTopic.targetService);
  const { systemPrompt, baseUserPrompt } = buildDraftPrompts(brief, discovery, rules, facts, validLinks);

  let lastErr = null;
  for (const model of modelChain) {
    try {
      console.error(`ℹ️ [openrouter-draft-adapter] Trying free model: ${model}`);
      const first = await callOpenRouter({
        apiKey,
        model,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: baseUserPrompt }
        ]
      });
      let spec = sanitizeSpec(extractJsonObject(first.content), brief, validLinks);
      let check = validateSpecLocally(spec, rules);

      // Single repair/expansion turn if too short or any writing/link gate triggered
      if (check.issues.length > 0) {
        console.error(`ℹ️ [openrouter-draft-adapter] Refining draft from ${first.modelUsed} (${check.words} words, ${check.issues.length} issue(s))...`);
        const repairPrompt = buildRepairPrompt(spec, check, validLinks);

        const second = await callOpenRouter({
          apiKey,
          model,
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: repairPrompt }
          ]
        });
        spec = sanitizeSpec(extractJsonObject(second.content), brief, validLinks);
        check = validateSpecLocally(spec, rules);
      }

      if (check.issues.length > 0) {
        throw new Error(`Validation issues remained after refinement: ${check.issues.join(' | ')}`);
      }

      fs.writeFileSync(outSpecPath, JSON.stringify(spec, null, 2) + '\n', 'utf8');
      console.log(`✓ [openrouter-draft-adapter] Generated ${spec.slug} (${check.words} words) via free model ${first.modelUsed}`);
      return;
    } catch (err) {
      lastErr = err;
      console.error(`⚠️ [openrouter-draft-adapter] Model ${model} failed: ${err.message}`);
    }
  }

  console.error(`❌ [openrouter-draft-adapter] All free models failed. Last error: ${lastErr ? lastErr.message : 'unknown'}`);
  process.exit(1);
}

if (require.main === module) {
  main();
}

module.exports = {
  buildDraftPrompts,
  buildRepairPrompt,
  buildCanonicalServiceCandidates,
  sanitizeSpec,
  validateSpecLocally,
  extractJsonObject
};
