#!/usr/bin/env node
/**
 * Kawaki Studios - Trend-Led SEO Topic Discovery & 100-Point Scoring Engine
 *
 * Uses the installed `last30days` skill (`scripts/last30days.py`) to gather recent
 * community discussions across Kawaki's service domains, then scores candidates
 * against:
 *   - Search demand & keyword opportunity (0-20)
 *   - Relevance to Kawaki services & buyers (0-20)
 *   - Recent community interest & evidence (0-15)
 *   - Search intent clarity (0-15)
 *   - Original engineering expertise / depth (0-15)
 *   - Ranking feasibility & competition (0-10)
 *   - Timeliness & content shelf life (0-5)
 *
 * Never invents search volumes or KD values ("unknown" when unmeasured),
 * checks cannibalization across content/, data.db, seo-pages.json, redirects,
 * blog-plan.json, and GSC data, and writes reports under:
 *   reports/seo/content-automation/runs/<runId>/
 */

const fs = require('fs');
const path = require('path');
const os = require('os');
const { execFileSync, spawnSync } = require('child_process');
const { DatabaseSync } = require('node:sqlite');

const ROOT = path.resolve(__dirname, '..', '..');
const REPORTS_BASE = path.join(ROOT, 'reports', 'seo', 'content-automation');
const RUNS_DIR = path.join(REPORTS_BASE, 'runs');
const HISTORY_PATH = path.join(ROOT, 'data', 'trend-content-history.json');
const LEGACY_HISTORY_PATH = path.join(REPORTS_BASE, 'history.json');

const KEYWORD_MAP_PATH = path.join(ROOT, 'data', 'keyword-map.json');
const BLOG_PLAN_PATH = path.join(ROOT, 'data', 'blog-plan.json');
const SEO_PAGES_PATH = path.join(ROOT, 'data', 'seo-pages.json');
const FACTS_PATH = path.join(ROOT, 'data', 'kawaki-facts.json');
const VERCEL_PATH = path.join(ROOT, 'vercel.json');
const CONTENT_DIR = path.join(ROOT, 'content');
const DB_PATH = path.join(ROOT, 'data.db');
const GSC_QUERIES_PATH = path.join(ROOT, 'reports', 'seo', 'phase-b', 'raw', '3m-latest', 'Queries.csv');
const GSC_PAGES_PATH = path.join(ROOT, 'reports', 'seo', 'phase-b', 'raw', '3m-latest', 'Pages.csv');

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'from', 'into', 'that', 'this', 'what', 'when',
  'where', 'which', 'how', 'why', 'are', 'you', 'your', 'can', 'will', 'does',
  'about', 'best', 'top', 'guide', 'using', 'use', 'vs', 'versus', 'in', 'on',
  'of', 'to', 'a', 'an', 'is', 'or', 'by', 'as', 'at', 'be', 'it', 'new', '2025', '2026'
]);

/**
 * Prioritized Kawaki business pillars matching editorial strategy.
 */
const PILLARS = [
  {
    id: 'nextjs-react',
    name: 'Next.js, React & Modern Web Architecture',
    query: 'Next.js React server components performance caching',
    subreddits: ['nextjs', 'reactjs', 'webdev'],
    targetService: '/services/custom-web-development',
    secondaryService: '/services/web-application-development',
    intentKeywords: ['nextjs', 'next.js', 'react', 'hydration', 'rsc', 'caching', 'app router', 'typescript'],
    expertiseSignals: ['TypeScript', 'Next.js', 'App Router', 'Core Web Vitals'],
    kdBaseline: 24,
    geo: 'Global + India'
  },
  {
    id: 'shopify-ecommerce',
    name: 'Shopify & Ecommerce Engineering',
    query: 'Shopify checkout customization slow storefront scripts headless',
    subreddits: ['shopify', 'ecommerce', 'webdev'],
    targetService: '/services/shopify-development',
    secondaryService: '/services/custom-web-development',
    intentKeywords: ['shopify', 'liquid', 'checkout', 'storefront', 'headless', 'ecommerce', 'cart'],
    expertiseSignals: ['Shopify Liquid', 'Storefront API', 'custom apps'],
    kdBaseline: 18,
    geo: 'US + India'
  },
  {
    id: 'ai-automation-agents',
    name: 'AI Automation, Agents & Business Workflows',
    query: 'AI agents workflow automation n8n reliability webhook production',
    subreddits: ['n8n', 'AI_Agents', 'LocalLLaMA', 'automation'],
    targetService: '/services/ai-automation',
    secondaryService: '/ai-agent-development',
    intentKeywords: ['agent', 'automation', 'workflow', 'webhook', 'n8n', 'make.com', 'evals', 'chatbot'],
    expertiseSignals: ['n8n', 'Make.com', 'bounded AI workflows', 'REST webhooks'],
    kdBaseline: 20,
    geo: 'India + US'
  },
  {
    id: 'saas-mvp',
    name: 'SaaS, MVP Engineering & Product Systems',
    query: 'SaaS MVP architecture billing auth database multi-tenant',
    subreddits: ['SaaS', 'startups', 'webdev', 'node'],
    targetService: '/solutions/ai-saas-mvp-development',
    secondaryService: '/services/web-application-development',
    intentKeywords: ['saas', 'mvp', 'multi-tenant', 'onboarding', 'architecture', 'postgres', 'sqlite'],
    expertiseSignals: ['Node.js', 'Next.js', 'PostgreSQL', 'SQLite'],
    kdBaseline: 25,
    geo: 'US + India'
  },
  {
    id: 'mobile-apps',
    name: 'Mobile Application Development',
    query: 'React Native vs Flutter production bugs performance upgrade',
    subreddits: ['reactnative', 'FlutterDev', 'mobiledev'],
    targetService: '/services/mobile-app-development',
    secondaryService: '/services/web-application-development',
    intentKeywords: ['react native', 'flutter', 'mobile app', 'ios', 'android', 'offline', 'expo'],
    expertiseSignals: ['React Native', 'Expo', 'Flutter'],
    kdBaseline: 26,
    geo: 'India + US'
  },
  {
    id: 'technical-seo-geo',
    name: 'Technical SEO, Web Performance & AI Search',
    query: 'technical SEO AI search citations structured data Core Web Vitals INP',
    subreddits: ['TechSEO', 'SEO', 'webdev'],
    targetService: '/technical-seo',
    secondaryService: '/services/ai-search-optimization',
    intentKeywords: ['seo', 'cwv', 'inp', 'lcp', 'schema', 'json-ld', 'indexing', 'ai search', 'citations'],
    expertiseSignals: ['Semantic HTML', 'JSON-LD schema', 'Core Web Vitals'],
    kdBaseline: 22,
    geo: 'US + India'
  },
  {
    id: 'security-maintenance',
    name: 'WordPress Security, Malware & Maintenance',
    query: 'WordPress malware backdoor plugin vulnerability security cleanup',
    subreddits: ['WordPress', 'cybersecurity', 'sysadmin'],
    targetService: '/services/wordpress-malware-removal',
    secondaryService: '/website-maintenance',
    intentKeywords: ['wordpress', 'malware', 'backdoor', 'redirect', 'hacked', 'security', 'maintenance'],
    expertiseSignals: ['Forensic checksum audits', 'malware remediation', 'hardening'],
    kdBaseline: 19,
    geo: 'US + India'
  },
  {
    id: 'business-erp-workflows',
    name: 'Custom Business Software, ERP & Operations',
    query: 'custom internal portal ERP replacement spreadsheet automation business',
    subreddits: ['smallbusiness', 'operations', 'softwarearchitecture'],
    targetService: '/solutions/school-erp-development',
    secondaryService: '/workflow-automation',
    intentKeywords: ['erp', 'portal', 'spreadsheet', 'booking', 'inventory', 'clinic', 'school', 'internal tool'],
    expertiseSignals: ['NextSchool ERP architecture', 'custom REST portals', 'SQLite/PostgreSQL'],
    kdBaseline: 22,
    geo: 'India'
  }
];

function resolveSkillDir(explicitDir) {
  const candidates = [
    explicitDir,
    process.env.LAST30DAYS_SKILL_DIR,
    path.join(os.homedir(), '.agents', 'skills', 'last30days'),
    path.join(os.homedir(), '.gemini', 'config', 'skills', 'last30days')
  ].filter(Boolean);

  for (const dir of candidates) {
    const resolved = path.resolve(dir);
    if (
      fs.existsSync(path.join(resolved, 'SKILL.md')) &&
      fs.existsSync(path.join(resolved, 'scripts', 'last30days.py'))
    ) {
      return resolved;
    }
  }
  throw new Error(
    `Could not locate installed last30days skill directory. Checked: ${candidates.join(', ')}`
  );
}

function readSkillVersion(skillDir) {
  const skillMd = fs.readFileSync(path.join(skillDir, 'SKILL.md'), 'utf8');
  const m = skillMd.match(/^version:\s*["']?([^"'\r\n]+)["']?/m);
  return m ? m[1].trim() : 'unknown';
}

function resolvePython312() {
  const candidates = [
    process.env.LAST30DAYS_PYTHON,
    'python3.14',
    'python3.13',
    'python3.12',
    'python3',
    'python'
  ].filter(Boolean);

  for (const py of candidates) {
    try {
      const check = spawnSync(
        py,
        ['-I', '-c', 'import sys; raise SystemExit(0 if sys.version_info >= (3, 12) else 1)'],
        { encoding: 'utf8', timeout: 5000 }
      );
      if (check.status === 0) return py;
    } catch (e) {
      // try next interpreter
    }
  }
  throw new Error('last30days v4 requires Python 3.12+. Set LAST30DAYS_PYTHON or install Python 3.12+.');
}

function runLast30Days(pythonBin, skillDir, args, timeoutMs = 180000) {
  const scriptPath = path.join(skillDir, 'scripts', 'last30days.py');
  const fullArgs = [scriptPath, ...args];
  const res = spawnSync(pythonBin, fullArgs, {
    cwd: ROOT,
    encoding: 'utf8',
    timeout: timeoutMs,
    maxBuffer: 25 * 1024 * 1024,
    env: { ...process.env }
  });
  return {
    status: res.status,
    stdout: res.stdout || '',
    stderr: res.stderr || '',
    error: res.error ? res.error.message : null
  };
}

function extractTrailingJson(text) {
  const s = String(text || '');
  const idx = s.indexOf('\n{');
  const start = idx !== -1 ? idx + 1 : s.indexOf('{');
  if (start === -1) return null;
  const candidate = s.slice(start).trim();
  return JSON.parse(candidate);
}

function tokenize(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9.+/-]+/g, ' ')
    .split(/\s+/)
    .map(t => t.replace(/^[./-]+|[./-]+$/g, ''))
    .filter(t => t.length >= 2 && !STOP_WORDS.has(t));
}

function jaccard(tokensA, tokensB) {
  const a = new Set(tokensA);
  const b = new Set(tokensB);
  if (a.size === 0 || b.size === 0) return 0;
  let inter = 0;
  for (const x of a) if (b.has(x)) inter++;
  return inter / (a.size + b.size - inter);
}

function parseCsvRows(filePath) {
  if (!fs.existsSync(filePath)) return [];
  const raw = fs.readFileSync(filePath, 'utf8').replace(/^\uFEFF/, '');
  const lines = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    if (ch === '"') {
      if (inQuotes && raw[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if ((ch === '\n' || ch === '\r') && !inQuotes) {
      if (cur.trim()) lines.push(cur);
      cur = '';
    } else {
      cur += ch;
    }
  }
  if (cur.trim()) lines.push(cur);
  if (lines.length < 2) return [];

  const splitRow = line => {
    const cols = [];
    let field = '';
    let q = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (q && line[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          q = !q;
        }
      } else if (ch === ',' && !q) {
        cols.push(field.trim());
        field = '';
      } else {
        field += ch;
      }
    }
    cols.push(field.trim());
    return cols;
  };

  const headers = splitRow(lines[0]);
  return lines.slice(1).map(l => {
    const vals = splitRow(l);
    const obj = {};
    headers.forEach((h, idx) => {
      obj[h] = vals[idx] || '';
    });
    return obj;
  });
}

function loadSiteInventory() {
  const keywordMap = fs.existsSync(KEYWORD_MAP_PATH)
    ? JSON.parse(fs.readFileSync(KEYWORD_MAP_PATH, 'utf8'))
    : { pages: {}, skipForNow: [] };
  const blogPlan = fs.existsSync(BLOG_PLAN_PATH)
    ? JSON.parse(fs.readFileSync(BLOG_PLAN_PATH, 'utf8'))
    : { next: [], done: [] };
  const seoPages = fs.existsSync(SEO_PAGES_PATH)
    ? JSON.parse(fs.readFileSync(SEO_PAGES_PATH, 'utf8'))
    : [];
  const vercel = fs.existsSync(VERCEL_PATH)
    ? JSON.parse(fs.readFileSync(VERCEL_PATH, 'utf8'))
    : { redirects: [] };
  const facts = fs.existsSync(FACTS_PATH)
    ? JSON.parse(fs.readFileSync(FACTS_PATH, 'utf8'))
    : {};

  // Existing content/*.md (published + draft + legacy)
  const markdownDocs = [];
  if (fs.existsSync(CONTENT_DIR)) {
    for (const file of fs.readdirSync(CONTENT_DIR).filter(f => f.endsWith('.md')).sort()) {
      const raw = fs.readFileSync(path.join(CONTENT_DIR, file), 'utf8');
      const fm = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
      const meta = {};
      if (fm) {
        for (const line of fm[1].split(/\r?\n/)) {
          const idx = line.indexOf(':');
          if (idx === -1) continue;
          const k = line.slice(0, idx).trim();
          const v = line.slice(idx + 1).trim().replace(/^["']|["']$/g, '');
          meta[k] = v;
        }
      }
      const slug = meta.slug || path.basename(file, '.md');
      markdownDocs.push({
        file: `content/${file}`,
        slug,
        url: `/blog/${slug}`,
        title: meta.title || slug,
        primaryKeyword: meta.primaryKeyword || '',
        status: (meta.status || (fm ? 'missing' : 'legacy')).toLowerCase(),
        tokens: tokenize(`${meta.title || ''} ${meta.primaryKeyword || ''} ${slug.replace(/-/g, ' ')}`)
      });
    }
  }

  // SQLite blogs table
  const dbDocs = [];
  if (fs.existsSync(DB_PATH)) {
    try {
      const db = new DatabaseSync(DB_PATH);
      for (const row of db.prepare('SELECT id, slug, title, status, seo_keywords FROM blogs').all()) {
        dbDocs.push({
          id: row.id,
          slug: row.slug,
          url: `/blog/${row.slug}`,
          title: row.title,
          status: row.status,
          keywords: row.seo_keywords || '',
          tokens: tokenize(`${row.title} ${row.seo_keywords || ''} ${row.slug.replace(/-/g, ' ')}`)
        });
      }
      db.close();
    } catch (e) {
      // ignore if read-only lock missing
    }
  }

  const redirects = (vercel.redirects || []).map(r => ({ source: r.source, destination: r.destination }));
  const commercialPages = (seoPages || [])
    .filter(p => p.kawakiUrl && !p.kawakiUrl.startsWith('/blog/') && p.kawakiUrl !== '/blog')
    .map(p => ({
      url: p.kawakiUrl,
      primaryKeyword: p.primaryKeyword || '',
      title: p.title || '',
      type: p.pageType || '',
      tokens: tokenize(`${p.primaryKeyword || ''} ${p.title || ''} ${p.kawakiUrl}`)
    }));

  const gscQueries = parseCsvRows(GSC_QUERIES_PATH);
  const gscPages = parseCsvRows(GSC_PAGES_PATH);
  let historyEntries = [];
  const histSource = fs.existsSync(HISTORY_PATH) ? HISTORY_PATH : LEGACY_HISTORY_PATH;
  if (fs.existsSync(histSource)) {
    try {
      const parsedHist = JSON.parse(fs.readFileSync(histSource, 'utf8'));
      if (Array.isArray(parsedHist)) historyEntries = parsedHist;
    } catch (e) {
      historyEntries = [];
    }
  }

  return {
    keywordMap,
    blogPlan,
    facts,
    markdownDocs,
    dbDocs,
    redirects,
    commercialPages,
    gscQueries,
    gscPages,
    historyEntries
  };
}

function parseNumericVolume(vol) {
  if (typeof vol === 'number') return vol;
  const matches = String(vol || '').match(/[\d,]+/g);
  if (!matches) return null;
  const nums = matches.map(m => Number(m.replace(/,/g, ''))).filter(n => Number.isFinite(n));
  return nums.length ? Math.max(...nums) : null;
}

function parseNumericKd(kd) {
  if (typeof kd === 'number') return kd;
  const matches = String(kd || '').match(/\d+/g);
  if (!matches) return null;
  const nums = matches.map(Number).filter(Number.isFinite);
  return nums.length ? Math.round(nums.reduce((a, b) => a + b, 0) / nums.length) : null;
}

function matchKeywordAndGsc(topicText, inventory) {
  const topicTokens = tokenize(topicText);
  let bestKw = null;
  let bestKwScore = 0;

  const entries = [
    ...Object.entries(inventory.keywordMap.pages || {}).map(([url, data]) => ({
      source: 'keyword-map',
      url,
      keyword: data.primary,
      volume: data.volume,
      kd: data.kd,
      market: data.market || 'unknown'
    })),
    ...(inventory.blogPlan.next || []).map(item => ({
      source: 'blog-plan:next',
      url: item.linkTo,
      slug: item.slug,
      keyword: item.primaryKeyword,
      volume: item.volume,
      kd: item.kd,
      market: 'India/US'
    })),
    ...(inventory.blogPlan.done || []).map(item => ({
      source: 'blog-plan:done',
      url: `/blog/${item.slug}`,
      slug: item.slug,
      keyword: item.primaryKeyword,
      volume: item.volume,
      kd: item.kd,
      market: 'India/US'
    }))
  ];

  for (const e of entries) {
    const sim = jaccard(topicTokens, tokenize(e.keyword));
    if (sim > bestKwScore && sim >= 0.34) {
      bestKwScore = sim;
      bestKw = { ...e, similarity: Number(sim.toFixed(2)) };
    }
  }

  const matchedGsc = [];
  for (const row of inventory.gscQueries || []) {
    const q = row['Top queries'] || '';
    const sim = jaccard(topicTokens, tokenize(q));
    if (sim >= 0.33) {
      matchedGsc.push({
        query: q,
        clicks: Number(row.Clicks || 0),
        impressions: Number(row.Impressions || 0),
        position: Number(row.Position || 0),
        similarity: Number(sim.toFixed(2))
      });
    }
  }
  matchedGsc.sort((a, b) => b.impressions - a.impressions);

  return {
    matchedKeywordEntry: bestKw,
    searchVolume: bestKw && bestKw.volume != null ? bestKw.volume : 'unknown',
    numericVolume: bestKw ? parseNumericVolume(bestKw.volume) : null,
    keywordDifficulty: bestKw && bestKw.kd != null ? bestKw.kd : 'unknown',
    numericKd: bestKw ? parseNumericKd(bestKw.kd) : null,
    gscMatches: matchedGsc.slice(0, 5)
  };
}

function checkCannibalization(topicText, pillar, inventory) {
  const tokens = tokenize(topicText);
  const existingMatches = [];

  for (const doc of inventory.markdownDocs) {
    const kwMatch = doc.primaryKeyword && topicText.toLowerCase().includes(doc.primaryKeyword.toLowerCase());
    const sim = kwMatch ? Math.max(0.65, jaccard(tokens, doc.tokens)) : jaccard(tokens, doc.tokens);
    if (sim >= 0.35) {
      existingMatches.push({
        kind: doc.status === 'published' ? 'published-article' : `markdown-${doc.status}`,
        url: doc.url,
        file: doc.file,
        title: doc.title,
        similarity: Number(sim.toFixed(2))
      });
    }
  }
  for (const row of inventory.dbDocs) {
    if (existingMatches.some(m => m.url === row.url)) continue;
    const sim = jaccard(tokens, row.tokens);
    if (sim >= 0.35) {
      existingMatches.push({
        kind: `db-${row.status}`,
        url: row.url,
        title: row.title,
        similarity: Number(sim.toFixed(2))
      });
    }
  }

  const commercialOverlap = [];
  for (const page of inventory.commercialPages) {
    const sim = jaccard(tokens, page.tokens);
    if (sim >= 0.55) {
      commercialOverlap.push({
        url: page.url,
        primaryKeyword: page.primaryKeyword,
        similarity: Number(sim.toFixed(2))
      });
    }
  }

  const redirectHits = inventory.redirects.filter(r =>
    r.source.startsWith('/blog/') && jaccard(tokens, tokenize(r.source.replace('/blog/', '').replace(/-/g, ' '))) >= 0.45
  );

  // Check skipForNow (jobs, courses, salaries, free templates, agency-owner advice, paid tutors)
  const skipHit = (inventory.keywordMap.skipForNow || []).some(rule => {
    const rLower = rule.toLowerCase();
    return /\b(salary|salaries|jobs|courses|free templates|earn online|tutor|1-on-1|worth getting into|own crm)\b/i.test(topicText) ||
      (/\bn8n workflows\b|\bwhat is n8n\b/i.test(topicText) && rLower.includes('what is n8n'));
  }) || /\b(looking for a paid|make money|how to earn)\b/i.test(topicText);

  existingMatches.sort((a, b) => b.similarity - a.similarity);

  let action = 'new-article';
  let rationale = 'Distinct informational angle supporting target commercial page without duplicating existing coverage.';

  const historyOverlap = (inventory.historyEntries || []).find(entry => {
    if (!entry || (entry.outcomeStatus || entry.status) !== 'completed' || !entry.selectedTopic) return false;
    const prevTokens = tokenize(`${entry.selectedTopic.title || ''} ${(entry.slug || '').replace(/-/g, ' ')}`);
    return jaccard(tokens, prevTokens) >= 0.55;
  });

  if (skipHit) {
    action = 'skip';
    rationale = 'Matches keyword-map skipForNow rule (low-buyer-fit / job / generic tool tutorial).';
  } else if (historyOverlap) {
    action = 'skip';
    rationale = `Duplicate of topic/slug already produced in daily run "${historyOverlap.runId}" (${historyOverlap.slug || historyOverlap.selectedTopic.title}).`;
  } else if (existingMatches.some(m => m.similarity >= 0.55)) {
    const top = existingMatches[0];
    action = top.kind.startsWith('published') ? 'refresh-existing' : 'skip';
    rationale = `Strong overlap (${top.similarity}) with existing ${top.kind} ${top.url} ("${top.title}").`;
  } else if (commercialOverlap.some(c => c.similarity >= 0.72 && !/(how|why|vs|checklist|guide|architecture|fix|debug|comparison)/i.test(topicText))) {
    action = 'skip';
    rationale = `Targets same bare commercial intent as ${commercialOverlap[0].url}.`;
  }

  return {
    recommendedAction: action,
    rationale,
    existingArticleMatches: existingMatches.slice(0, 4),
    commercialOverlap: commercialOverlap.slice(0, 3),
    redirectHits
  };
}

function scoreCandidate(candidate, pillar, inventory) {
  const topicText = `${candidate.title} ${candidate.summary || ''}`.trim();
  const kwData = matchKeywordAndGsc(topicText, inventory);
  const cannib = checkCannibalization(topicText, pillar, inventory);

  // 1. Search demand & keyword opportunity (0-20)
  let searchDemand = 7; // conservative baseline when volume is unmeasured
  if (kwData.numericVolume !== null) {
    if (kwData.numericVolume >= 2000) searchDemand = 19;
    else if (kwData.numericVolume >= 800) searchDemand = 16;
    else if (kwData.numericVolume >= 300) searchDemand = 13;
    else searchDemand = 10;
  } else if (kwData.gscMatches.length > 0) {
    const totalImpr = kwData.gscMatches.reduce((acc, g) => acc + g.impressions, 0);
    searchDemand = totalImpr >= 20 ? 15 : 11;
  } else if (/\b(how|why|vs|compare|fix|error|guide|migration|architecture|checklist|cost)\b/i.test(candidate.title)) {
    searchDemand = 11;
  }

  // 2. Relevance to Kawaki's services & audience (0-20)
  const topicTokens = tokenize(topicText);
  const intentMatches = pillar.intentKeywords.filter(k => topicText.toLowerCase().includes(k.toLowerCase())).length;
  let relevance = Math.min(20, 10 + intentMatches * 3);
  if (/\b(crypto|meme|politics|celebrity|gaming|salary)\b/i.test(topicText)) relevance = 2;

  // 3. Recent community interest & evidence (0-15)
  const sourcesCount = (candidate.sources || []).length;
  const eng = Number(candidate.engagement_total || 0);
  let communityInterest = 4;
  if (sourcesCount >= 3 || eng >= 250) communityInterest = 14;
  else if (sourcesCount >= 2 || eng >= 80) communityInterest = 12;
  else if (eng >= 20 || sourcesCount >= 1) communityInterest = 9;
  if (candidate.itemsCount >= 5) communityInterest = Math.min(15, communityInterest + 1);

  // 4. Search intent clarity (0-15)
  const hasClearInformationalPattern = /\b(vs|versus|how to|why|fix|migration|checklist|guide|architecture|benchmark|comparison|limit|pricing|cost|troubleshoot)\b/i.test(topicText);
  let intentClarity = hasClearInformationalPattern ? 13 : 9;
  if (cannib.commercialOverlap.length > 0 && !hasClearInformationalPattern) intentClarity = 6;

  // 5. Ability to provide original expertise / implementation detail (0-15)
  const archSignal = /\b(architecture|webhook|api|schema|cache|migration|security|database|hydration|template|queue|latency|audit|checkout|liquid|build)\b/i.test(topicText);
  const originalExpertise = archSignal ? 14 : 10;

  // 6. Ranking feasibility & competition (0-10)
  let rankingFeasibility = 5; // unmeasured KD stays conservative
  if (kwData.numericKd !== null) {
    if (kwData.numericKd <= 15) rankingFeasibility = 9;
    else if (kwData.numericKd <= 28) rankingFeasibility = 8;
    else if (kwData.numericKd <= 40) rankingFeasibility = 5;
    else rankingFeasibility = 3;
  } else if (topicTokens.length >= 4 && archSignal) {
    rankingFeasibility = 7; // specific multi-term technical topic
  }

  // 7. Timeliness & content shelf life (0-5)
  const evergreenPattern = /\b(architecture|guide|checklist|migration|comparison|security|caching|workflow|pricing)\b/i.test(topicText);
  const timelyPattern = /\b(2026|release|update|v\d|new|change|deprecation)\b/i.test(topicText);
  const shelfLife = evergreenPattern && timelyPattern ? 5 : evergreenPattern ? 4 : 3;

  let totalScore = searchDemand + relevance + communityInterest + intentClarity + originalExpertise + rankingFeasibility + shelfLife;
  if (cannib.recommendedAction === 'skip') {
    totalScore = Math.min(totalScore, 35);
  } else if (cannib.recommendedAction === 'refresh-existing') {
    totalScore = Math.min(totalScore, 68);
  }

  return {
    title: candidate.title,
    pillarId: pillar.id,
    pillarName: pillar.name,
    targetService: pillar.targetService,
    secondaryService: pillar.secondaryService,
    geo: pillar.geo,
    sources: candidate.sources || [],
    itemsCount: candidate.itemsCount || 0,
    engagementTotal: eng,
    sampleUrls: (candidate.urls || []).slice(0, 4),
    summary: candidate.summary || '',
    keywordData: {
      matchedKeyword: kwData.matchedKeywordEntry ? kwData.matchedKeywordEntry.keyword : 'unmapped-trend',
      matchedSource: kwData.matchedKeywordEntry ? kwData.matchedKeywordEntry.source : null,
      volume: kwData.searchVolume,
      kd: kwData.keywordDifficulty,
      gscMatches: kwData.gscMatches
    },
    cannibalization: cannib,
    scores: {
      searchDemand,
      relevance,
      communityInterest,
      intentClarity,
      originalExpertise,
      rankingFeasibility,
      shelfLife,
      total: totalScore
    }
  };
}

function buildCandidatesFromPayload(payload, pillar) {
  const clusters = Array.isArray(payload.clusters) ? payload.clusters : [];
  const items = Array.isArray(payload.results)
    ? payload.results
    : (Array.isArray(payload.items) ? payload.items : []);
  const candidates = [];

  clusters.forEach((c, idx) => {
    if (!c || !c.title) return;
    const cTokens = tokenize(c.title);
    const matchingItems = items.filter(it => {
      if (it.cluster !== undefined && it.cluster === idx) return true;
      const iText = `${it.title || ''} ${it.summary || it.snippet || ''}`;
      return jaccard(cTokens, tokenize(iText)) >= 0.25;
    });
    const urls = [...new Set(matchingItems.map(i => i.url || i.candidate_id).filter(u => /^https?:\/\//i.test(String(u || ''))))];
    candidates.push({
      title: c.title,
      summary: c.summary || '',
      sources: c.sources || [],
      engagement_total: c.engagement_total || 0,
      itemsCount: matchingItems.length || (c.sources || []).length,
      urls
    });
  });

  // Also promote high-signal individual items not captured in clusters
  const sortedItems = [...items].sort((a, b) => {
    const ea = Number(a.relevance_score || a.local_rank_score || 0) + Number((a.engagement && (a.engagement.score || a.engagement.points || a.engagement.likes || a.engagement.views || 0)) || 0);
    const eb = Number(b.relevance_score || b.local_rank_score || 0) + Number((b.engagement && (b.engagement.score || b.engagement.points || b.engagement.likes || b.engagement.views || 0)) || 0);
    return eb - ea;
  });

  for (const it of sortedItems.slice(0, 8)) {
    const title = (it.title || '').trim();
    if (!title || title.length < 15) continue;
    const dup = candidates.some(c => jaccard(tokenize(c.title), tokenize(title)) >= 0.45);
    if (dup) continue;
    const engObj = it.engagement || {};
    const engTotal = Number(engObj.score || engObj.likes || engObj.points || engObj.upvotes || engObj.num_comments || 0);
    candidates.push({
      title,
      summary: it.why_relevant || it.summary || it.snippet || '',
      sources: [it.source].filter(Boolean),
      engagement_total: engTotal,
      itemsCount: 1,
      urls: [it.url || it.candidate_id].filter(u => /^https?:\/\//i.test(String(u || '')))
    });
  }

  return candidates;
}

function writeShortlistMarkdown(report, outPath) {
  const lines = [
    `# Kawaki Studios - Trend-Led SEO Topic Shortlist`,
    ``,
    `- **Run ID:** \`${report.runId}\``,
    `- **Timestamp:** ${report.timestamp}`,
    `- **last30days Skill Version:** \`${report.skillVersion}\``,
    `- **Mode:** ${report.mode}`,
    `- **Active Sources (${report.availableSources.length}):** ${report.availableSources.join(', ') || 'none'}`,
    `- **Pillars Queried:** ${report.pillarsRun.map(p => p.pillarId).join(', ')}`,
    ``,
    `## Top Selection`,
    ``
  ];

  if (!report.selectedTopic) {
    lines.push(`No candidate met the minimum viability threshold (${report.minScore}/100) cleanly without cannibalization. No article draft generated.`);
  } else {
    const s = report.selectedTopic;
    lines.push(
      `**Winner:** ${s.title} (**${s.scores.total}/100** | Action: \`${s.cannibalization.recommendedAction}\`)`,
      `- **Pillar:** ${s.pillarName} -> Target service: \`${s.targetService}\``,
      `- **Keyword Evidence:** \`${s.keywordData.matchedKeyword}\` | Volume: \`${s.keywordData.volume}\` | KD: \`${s.keywordData.kd}\``,
      `- **Community Evidence:** Sources=[${s.sources.join(', ')}], Items=${s.itemsCount}, Engagement=${s.engagementTotal}`,
      `- **Cannibalization Check:** ${s.cannibalization.rationale}`,
      ``
    );
  }

  lines.push(
    `## Ranked Candidates (100-Point Model)`,
    ``,
    `| Rank | Score | Candidate | Pillar | Volume / KD | Sources | Action |`,
    `|---:|---:|---|---|---|---|---|`
  );
  report.rankedCandidates.slice(0, 15).forEach((c, i) => {
    lines.push(
      `| ${i + 1} | **${c.scores.total}** | ${c.title.replace(/\|/g, '/')} | ${c.pillarId} | ${c.keywordData.volume} / ${c.keywordData.kd} | ${c.sources.join(', ')} | ${c.cannibalization.recommendedAction} |`
    );
  });

  if (report.coverageNotes.length > 0) {
    lines.push('', '## Source Coverage & Failures', '');
    for (const note of report.coverageNotes) lines.push(`- ${note}`);
  }

  fs.writeFileSync(outPath, lines.join('\n') + '\n', 'utf8');
}

async function runDiscoveryAndScoring(options = {}) {
  const runId = options.runId || new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19) + 'Z';
  const runDir = path.join(RUNS_DIR, runId);
  const rawDir = path.join(runDir, 'raw');
  fs.mkdirSync(rawDir, { recursive: true });

  const skillDir = resolveSkillDir(options.skillDir);
  const skillVersion = readSkillVersion(skillDir);
  const pythonBin = resolvePython312();

  // Always inspect source health non-destructively with browser cookies disabled for unattended safety
  const diagRes = runLast30Days(pythonBin, skillDir, ['--diagnose', '--no-browser-cookies'], 30000);
  const diag = extractTrailingJson(diagRes.stdout) || {};
  const availableSources = diag.available_sources || [];

  const inventory = loadSiteInventory();
  const minScore = Number(options.minScore || 58);

  const selectedPillarIds = options.pillars
    ? String(options.pillars).split(',').map(s => s.trim()).filter(Boolean)
    : ['nextjs-react', 'shopify-ecommerce', 'ai-automation-agents', 'technical-seo-geo', 'saas-mvp'];

  const pillarsToRun = PILLARS.filter(p => selectedPillarIds.includes(p.id));
  const pillarsRun = [];
  const allScored = [];
  const coverageNotes = [];

  if (options.dryRun) {
    coverageNotes.push('Dry-run mode enabled: skipped live network queries to last30days sources; evaluated runtime, inventory, and rubric cleanly.');
    const planCandidates = (inventory.blogPlan.next || []).map(item => {
      const p = PILLARS.find(pl => pl.targetService === item.linkTo || pl.secondaryService === item.linkTo) || PILLARS[0];
      return {
        pillar: p,
        raw: {
          title: item.title,
          summary: `Planned SEO queue topic targeting "${item.primaryKeyword}" (${item.volume || 'unknown'})`,
          sources: ['blog-plan'],
          engagement_total: 0,
          itemsCount: 1,
          urls: []
        }
      };
    });
    for (const entry of planCandidates) {
      allScored.push(scoreCandidate(entry.raw, entry.pillar, inventory));
    }
  } else {
    for (const pillar of pillarsToRun) {
      const jsonOutPath = path.join(rawDir, `${pillar.id}.json`);
      let payload = null;
      let res = { status: 0, stdout: '', stderr: '', error: null };
      if (options.reuseRaw && fs.existsSync(jsonOutPath) && fs.statSync(jsonOutPath).size > 20) {
        try {
          payload = JSON.parse(fs.readFileSync(jsonOutPath, 'utf8'));
        } catch (e) {
          payload = null;
        }
      }
      if (!payload) {
        const engineArgs = [
          pillar.query,
          '--emit=json',
          '--json-profile=agent',
          '--no-browser-cookies',
          '--auto-resolve',
          `--subreddits=${pillar.subreddits.join(',')}`,
          `--save-dir=${rawDir}`,
          `--save-suffix=${pillar.id}`,
          `--output=${jsonOutPath}`
        ];
        if (options.quick !== false) engineArgs.push('--quick');
        if (options.days) engineArgs.push(`--days=${options.days}`);

        res = runLast30Days(pythonBin, skillDir, engineArgs, 180000);
        if (fs.existsSync(jsonOutPath)) {
          try {
            payload = JSON.parse(fs.readFileSync(jsonOutPath, 'utf8'));
          } catch (e) {
            payload = extractTrailingJson(res.stdout);
          }
        } else {
          payload = extractTrailingJson(res.stdout);
        }
      }

      if (!payload || (res.status !== 0 && !payload.items && !payload.clusters)) {
        const msg = `Pillar "${pillar.id}" returned no usable payload (exit ${res.status}): ${(res.stderr || res.error || '').trim().slice(0, 200)}`;
        coverageNotes.push(msg);
        pillarsRun.push({ pillarId: pillar.id, ok: false, rawFile: null, itemsCount: 0 });
        continue;
      }

      const rawResults = Array.isArray(payload.results) ? payload.results : (Array.isArray(payload.items) ? payload.items : []);
      const itemsCount = rawResults.length;
      pillarsRun.push({
        pillarId: pillar.id,
        ok: true,
        rawFile: path.relative(ROOT, jsonOutPath).replace(/\\/g, '/'),
        itemsCount,
        sourceStatus: payload.source_status || null
      });

      if (payload.source_status) {
        const degraded = Object.entries(payload.source_status)
          .filter(([, st]) => st && st.status && !['ok', 'no-results'].includes(st.status))
          .map(([src, st]) => `${src}=${st.status}`);
        if (degraded.length > 0) {
          coverageNotes.push(`Pillar "${pillar.id}" partial/degraded sources: ${degraded.join(', ')}`);
        }
      }

      const candidates = buildCandidatesFromPayload(payload, pillar);
      for (const c of candidates) {
        allScored.push(scoreCandidate(c, pillar, inventory));
      }
    }
  }

  // Deduplicate and rank descending by total score
  const deduped = [];
  for (const cand of allScored.sort((a, b) => b.scores.total - a.scores.total)) {
    const dup = deduped.some(existing => jaccard(tokenize(existing.title), tokenize(cand.title)) >= 0.65);
    if (!dup) deduped.push(cand);
  }

  const eligibleNew = deduped.filter(
    c => c.cannibalization.recommendedAction === 'new-article' && c.scores.total >= minScore
  );
  const selectedTopic = eligibleNew[0] || null;

  const report = {
    runId,
    timestamp: new Date().toISOString(),
    mode: options.dryRun ? 'dry-run' : 'live-discovery',
    skillDir,
    skillVersion,
    pythonBin,
    minScore,
    availableSources,
    diagnoseSafe: Boolean(diag.safe),
    pillarsRun,
    coverageNotes,
    candidatesCount: deduped.length,
    selectedTopic,
    rankedCandidates: deduped.slice(0, 25)
  };

  const reportJsonPath = path.join(runDir, 'discovery-report.json');
  const shortlistMdPath = path.join(runDir, 'shortlist.md');
  fs.writeFileSync(reportJsonPath, JSON.stringify(report, null, 2) + '\n', 'utf8');
  writeShortlistMarkdown(report, shortlistMdPath);

  // Stop cleanly if zero sources succeeded during a live run
  const succeededPillars = pillarsRun.filter(p => p.ok).length;
  if (!options.dryRun && pillarsToRun.length > 0 && succeededPillars === 0) {
    const failurePath = path.join(runDir, 'failure-report.json');
    fs.writeFileSync(
      failurePath,
      JSON.stringify({ runId, timestamp: report.timestamp, error: 'All discovery pillars failed.', coverageNotes }, null, 2) + '\n',
      'utf8'
    );
    return { ok: false, runDir, reportJsonPath, shortlistMdPath, failurePath, report };
  }

  return { ok: true, runDir, reportJsonPath, shortlistMdPath, report };
}

function parseCliArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--dry-run') out.dryRun = true;
    else if (a === '--deep') out.quick = false;
    else if (a === '--reuse-raw') out.reuseRaw = true;
    else if (a === '--pillars' && argv[i + 1]) out.pillars = argv[++i];
    else if (a === '--days' && argv[i + 1]) out.days = argv[++i];
    else if (a === '--min-score' && argv[i + 1]) out.minScore = argv[++i];
    else if (a === '--run-id' && argv[i + 1]) out.runId = argv[++i];
    else if (a === '--skill-dir' && argv[i + 1]) out.skillDir = argv[++i];
  }
  return out;
}

if (require.main === module) {
  runDiscoveryAndScoring(parseCliArgs(process.argv.slice(2)))
    .then(res => {
      console.log(JSON.stringify({
        ok: res.ok,
        runDir: path.relative(ROOT, res.runDir).replace(/\\/g, '/'),
        reportJsonPath: path.relative(ROOT, res.reportJsonPath).replace(/\\/g, '/'),
        shortlistMdPath: path.relative(ROOT, res.shortlistMdPath).replace(/\\/g, '/'),
        candidatesCount: res.report.candidatesCount,
        selectedTopic: res.report.selectedTopic ? {
          title: res.report.selectedTopic.title,
          score: res.report.selectedTopic.scores.total,
          action: res.report.selectedTopic.cannibalization.recommendedAction,
          targetService: res.report.selectedTopic.targetService
        } : null
      }, null, 2));
      if (!res.ok) process.exit(1);
    })
    .catch(err => {
      console.error('❌ [discover-and-score]', err.message);
      process.exit(1);
    });
}

module.exports = {
  PILLARS,
  tokenize,
  jaccard,
  resolveSkillDir,
  readSkillVersion,
  resolvePython312,
  loadSiteInventory,
  checkCannibalization,
  scoreCandidate,
  runDiscoveryAndScoring
};
