const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const WRITING_RULES = require('../data/writing-rules.json');
const FACTS = require('../data/kawaki-facts.json');
const BLOG_PLAN = require('../data/blog-plan.json');
const VERCEL_CONFIG = require('../vercel.json');
const SCHEDULE_PATH = path.join(ROOT, 'data', 'blog-schedule.json');

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const MAX_BODY_BYTES = 512 * 1024;
const HMAC_MAX_SKEW_SECONDS = 300;
const MIN_SECRET_LENGTH = 32;
const DANGEROUS_HTML_RE = /<\s*(script|iframe|object|embed|form|svg|style)\b|javascript\s*:|on[a-z]+\s*=/i;
const PLACEHOLDER_RE = /\bblog-plan-fallback\b|\{\{(?:title|slug|keyword|topic|body|excerpt|primaryKeyword|date)\}\}|\[insert\s+[^\]]+\]|\blorem\s+ipsum\b|\bTODO:/i;

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  if (typeof res.writeHead === 'function' && typeof res.end === 'function') {
    res.writeHead(statusCode, {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'X-Robots-Tag': 'noindex, nofollow'
    });
    res.end(body);
    return;
  }
  if (typeof res.setHeader === 'function') {
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  }
  if (typeof res.status === 'function') {
    return res.status(statusCode).send(body);
  }
  res.statusCode = statusCode;
  res.end(body);
}

function getHeader(req, name) {
  const headers = req && req.headers ? req.headers : {};
  const target = name.toLowerCase();
  for (const [k, v] of Object.entries(headers)) {
    if (k.toLowerCase() === target) {
      return Array.isArray(v) ? v[0] : String(v);
    }
  }
  return '';
}

function timingSafeEqualString(a, b) {
  const digestA = crypto.createHash('sha256').update(String(a || '')).digest();
  const digestB = crypto.createHash('sha256').update(String(b || '')).digest();
  return crypto.timingSafeEqual(digestA, digestB);
}

function isBrowserRequest(req) {
  // Node/undici fetch() automatically sets `sec-fetch-mode: cors` without browser context,
  // so only check headers that exclusively come from browser navigation or CORS origins.
  return Boolean(
    getHeader(req, 'origin') ||
    getHeader(req, 'sec-fetch-site') ||
    getHeader(req, 'sec-fetch-dest')
  );
}

function extractBearerOrToken(req) {
  const auth = getHeader(req, 'authorization');
  if (auth) {
    const m = /^Bearer\s+(.+)$/i.exec(auth.trim());
    if (m) return m[1].trim();
  }
  const direct = getHeader(req, 'x-agent-token');
  return direct ? direct.trim() : '';
}

function readRawAndParsedBody(req) {
  return new Promise((resolve, reject) => {
    if (req.body !== undefined && req.body !== null) {
      if (Buffer.isBuffer(req.body)) {
        const raw = req.body.toString('utf8');
        try {
          return resolve({ rawBody: raw, body: raw ? JSON.parse(raw) : {} });
        } catch (err) {
          return reject(new Error('Invalid JSON body'));
        }
      }
      if (typeof req.body === 'string') {
        try {
          return resolve({ rawBody: req.body, body: req.body ? JSON.parse(req.body) : {} });
        } catch (err) {
          return reject(new Error('Invalid JSON body'));
        }
      }
      if (typeof req.body === 'object') {
        return resolve({ rawBody: JSON.stringify(req.body), body: req.body });
      }
    }

    const chunks = [];
    let size = 0;
    req.on('data', chunk => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject(new Error('Payload too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8');
      if (!raw.trim()) return resolve({ rawBody: '', body: {} });
      try {
        resolve({ rawBody: raw, body: JSON.parse(raw) });
      } catch (err) {
        reject(new Error('Invalid JSON body'));
      }
    });
    req.on('error', err => reject(err));
  });
}

function verifyHmacSignature({ req, rawBody, parsedBody, hmacSecret, required, nowSec }) {
  const sigHeader = getHeader(req, 'x-agent-signature');
  const tsHeader = getHeader(req, 'x-agent-timestamp');

  if (!sigHeader && !tsHeader) {
    if (required) {
      return { ok: false, status: 401, error: 'Missing X-Agent-Timestamp or X-Agent-Signature' };
    }
    return { ok: true, signed: false };
  }

  if (!sigHeader || !tsHeader) {
    return { ok: false, status: 401, error: 'Both X-Agent-Timestamp and X-Agent-Signature are required' };
  }

  const ts = Number(tsHeader);
  if (!Number.isFinite(ts) || Math.abs(nowSec - ts) > HMAC_MAX_SKEW_SECONDS) {
    return { ok: false, status: 401, error: 'Expired or invalid X-Agent-Timestamp' };
  }

  const hex = sigHeader.trim().replace(/^sha256=/i, '');
  if (!/^[a-f0-9]{64}$/i.test(hex)) {
    return { ok: false, status: 401, error: 'Malformed X-Agent-Signature' };
  }

  const candidates = [rawBody];
  if (parsedBody && typeof parsedBody === 'object') {
    const compact = JSON.stringify(parsedBody);
    if (compact !== rawBody) candidates.push(compact);
  }

  const matched = candidates.some(payload => {
    const expected = crypto
      .createHmac('sha256', hmacSecret)
      .update(`${tsHeader.trim()}.${payload || ''}`)
      .digest('hex');
    return timingSafeEqualString(hex.toLowerCase(), expected.toLowerCase());
  });

  if (!matched) {
    return { ok: false, status: 401, error: 'Invalid X-Agent-Signature' };
  }

  return { ok: true, signed: true };
}

function authorizeAgent(req, env, rawBody, parsedBody, nowSec) {
  if (isBrowserRequest(req)) {
    return { ok: false, status: 403, error: 'Browser-originated requests are blocked on this bridge' };
  }

  const secret = String(env.AGENT_BLOG_SECRET || env.AGENT_BRIDGE_TOKEN || '').trim();
  if (secret.length < MIN_SECRET_LENGTH) {
    return {
      ok: false,
      status: 503,
      error: 'Agent blog bridge is not configured (set AGENT_BLOG_SECRET with at least 32 characters)'
    };
  }

  const token = extractBearerOrToken(req);
  if (!token || !timingSafeEqualString(token, secret)) {
    return { ok: false, status: 401, error: 'Unauthorized: invalid or missing agent token' };
  }

  const hmacRequired = String(env.AGENT_HMAC_REQUIRED || '').trim() === '1';
  const hmacSecret = String(env.AGENT_HMAC_SECRET || secret).trim();
  const hmacCheck = verifyHmacSignature({
    req,
    rawBody,
    parsedBody,
    hmacSecret,
    required: hmacRequired,
    nowSec
  });
  if (!hmacCheck.ok) return hmacCheck;

  const agentId = (getHeader(req, 'x-agent-id') || (parsedBody && parsedBody.agentId) || 'agent').trim();
  if (!/^[a-z0-9._-]{1,64}$/i.test(agentId)) {
    return { ok: false, status: 400, error: 'Invalid agentId format' };
  }

  const allowedRaw = String(env.AGENT_ALLOWED_IDS || '').trim();
  if (allowedRaw) {
    const allowedSet = new Set(allowedRaw.split(',').map(s => s.trim()).filter(Boolean));
    if (!allowedSet.has(agentId)) {
      return { ok: false, status: 403, error: `Agent "${agentId}" is not in AGENT_ALLOWED_IDS` };
    }
  }

  return { ok: true, agentId, signed: hmacCheck.signed };
}

function getRedirectedSlugs(vercelConfig = VERCEL_CONFIG) {
  const out = new Set();
  for (const r of vercelConfig.redirects || []) {
    if (r && typeof r.source === 'string' && r.source.startsWith('/blog/')) {
      out.add(r.source.slice('/blog/'.length).replace(/\/$/, ''));
    }
  }
  return out;
}

function stripCodeBlocks(text) {
  return String(text || '').replace(/```[\s\S]*?```/g, ' ').replace(/`[^`]*`/g, ' ');
}

function countWords(md) {
  return String(md || '')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`[^`]*`/g, ' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/<[^>]+>/g, ' ')
    .replace(/[#*_~>\-|]/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
}

function validatePostPayload(input) {
  const errors = [];
  if (!input || typeof input !== 'object') {
    return { ok: false, errors: ['Request body must be a JSON object'] };
  }

  const title = String(input.title || '').trim();
  const slug = String(input.slug || title)
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '');
  const content = String(input.content || '').trim();
  const scheduledForRaw = String(input.scheduledFor || input.scheduled_for || '').trim();
  const status = String(input.status || (scheduledForRaw ? 'scheduled' : 'draft')).trim().toLowerCase();
  const mode = String(input.mode || 'direct').trim().toLowerCase();
  const primaryKeyword = String(input.primaryKeyword || input.primary_keyword || '').trim();
  const seoTitle = String(input.seoTitle || input.seo_title || '').trim();
  const excerpt = String(input.excerpt || '').trim();
  const seoDescription = String(input.seoDescription || input.seo_description || excerpt).trim();
  const author = String(input.author || 'Kunal Sharma').trim();
  const allowUpdate = Boolean(input.allowUpdate);
  const tags = Array.isArray(input.tags)
    ? input.tags.map(t => String(t).trim()).filter(Boolean).slice(0, 6)
    : ['Web Development'];

  if (!title || title.length < 10 || title.length > 140) {
    errors.push('title must be between 10 and 140 characters');
  }
  if (!SLUG_RE.test(slug) || slug.length < 3 || slug.length > 96) {
    errors.push('slug must be lowercase kebab-case (3 to 96 chars, a-z, 0-9, hyphens)');
  }
  if (getRedirectedSlugs().has(slug)) {
    errors.push(`slug "${slug}" matches a redirect in vercel.json`);
  }
  if (!['draft', 'scheduled', 'published'].includes(status)) {
    errors.push('status must be "draft", "scheduled", or "published"');
  }
  let scheduledFor = null;
  if (status === 'scheduled') {
    if (scheduledForRaw) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(scheduledForRaw)) {
        errors.push('scheduledFor must be YYYY-MM-DD (Asia/Kolkata date)');
      } else {
        scheduledFor = scheduledForRaw;
      }
    } else {
      const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000);
      scheduledFor = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Kolkata',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
      }).format(tomorrow);
    }
  }
  if (!['direct', 'pr'].includes(mode)) {
    errors.push('mode must be "direct" or "pr"');
  }
  if (!content) {
    errors.push('content (Markdown body) is required');
  }
  if (!excerpt || excerpt.length < 30 || excerpt.length > 320) {
    errors.push('excerpt must be between 30 and 320 characters');
  }
  if (!seoDescription || seoDescription.length < 50 || seoDescription.length > 160) {
    errors.push('seoDescription must be between 50 and 160 characters');
  }
  if (seoTitle && seoTitle.length > 65) {
    errors.push('seoTitle must be 65 characters or fewer');
  }

  const allTextFields = [title, seoTitle, excerpt, seoDescription, content].join('\n');
  if (DANGEROUS_HTML_RE.test(allTextFields)) {
    errors.push('Disallowed HTML tag or script attribute detected');
  }
  if (PLACEHOLDER_RE.test(stripCodeBlocks(allTextFields))) {
    errors.push('Placeholder or fallback marker text is not allowed');
  }

  const checkableText = stripCodeBlocks([title, seoTitle, excerpt, seoDescription, content].join('\n'));
  for (const rawPhrase of WRITING_RULES.bannedPhrases || []) {
    const re = new RegExp(rawPhrase, 'i');
    const hit = re.exec(checkableText);
    if (hit) {
      errors.push(`Banned phrase detected: "${hit[0]}" (see data/writing-rules.json)`);
    }
  }
  for (const ch of WRITING_RULES.bannedCharacters || []) {
    if (checkableText.includes(ch)) {
      errors.push(`Banned character detected: "${ch}" (use commas, colons, full stops, or "to")`);
    }
  }
  for (const claim of FACTS.disallowedClaims || []) {
    const escaped = claim.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`\\b${escaped}\\b`, 'i');
    if (re.test(checkableText)) {
      errors.push(`Disallowed studio claim detected: "${claim}" (see data/kawaki-facts.json)`);
    }
  }

  const wordCount = countWords(content);
  const h2Count = (content.match(/^##\s+/gm) || []).length;
  const internalLinks = (content.match(/\]\(\/[a-z0-9][^)]*\)/gi) || []).length;

  if (status === 'published' || status === 'scheduled') {
    if (wordCount < 1500) {
      errors.push(`Scheduled/published articles require at least 1,500 words (got ${wordCount}); submit with status: "draft" for shorter notes`);
    }
    if (h2Count < 3) {
      errors.push(`Scheduled/published articles require at least 3 ## headings (got ${h2Count})`);
    }
    if (internalLinks < 2) {
      errors.push(`Scheduled/published articles require at least 2 internal links to Kawaki pages (got ${internalLinks})`);
    }
    if (!/^##\s+(?:\d+\.\s*)?(?:Frequently Asked Questions|FAQs?)\b/im.test(content)) {
      errors.push('Scheduled/published articles require a "## Frequently Asked Questions" or "## FAQ" section');
    }
  }

  const featuredImage = String(
    input.featuredImage || `/assets/images/blog/${slug}-cover.jpg`
  ).trim();
  if (!featuredImage.startsWith('/assets/images/blog/') || !/\.(jpe?g|png|webp)$/i.test(featuredImage)) {
    errors.push('featuredImage must be a local path under /assets/images/blog/ ending in .jpg, .png, or .webp');
  }

  return {
    ok: errors.length === 0,
    errors,
    stats: { wordCount, h2Count, internalLinks },
    post: {
      title,
      seoTitle: seoTitle || undefined,
      slug,
      primaryKeyword: primaryKeyword || undefined,
      excerpt,
      seoDescription,
      tags: tags.length ? tags : ['Web Development'],
      featuredImage,
      author,
      status,
      scheduledFor: scheduledFor || undefined,
      mode,
      allowUpdate,
      content
    }
  };
}

function yamlStr(val) {
  return JSON.stringify(String(val || ''));
}

function buildMarkdownDocument(post, nowIso = new Date().toISOString(), existingDate = null) {
  const lines = [
    '---',
    `title: ${yamlStr(post.title)}`
  ];
  if (post.seoTitle) lines.push(`seoTitle: ${yamlStr(post.seoTitle)}`);
  lines.push(`slug: ${yamlStr(post.slug)}`);
  if (post.primaryKeyword) lines.push(`primaryKeyword: ${yamlStr(post.primaryKeyword)}`);
  lines.push(`excerpt: ${yamlStr(post.excerpt)}`);
  lines.push(`seoDescription: ${yamlStr(post.seoDescription)}`);
  lines.push(`tags: ${JSON.stringify(post.tags)}`);
  lines.push(`featuredImage: ${yamlStr(post.featuredImage)}`);
  lines.push(`author: ${yamlStr(post.author)}`);
  if (post.status === 'scheduled') {
    if (post.scheduledFor) lines.push(`scheduledFor: ${yamlStr(post.scheduledFor)}`);
    lines.push(`scheduledBy: ${yamlStr(post.agentId || 'agent-bridge')}`);
  } else if (existingDate) {
    lines.push(`date: ${yamlStr(existingDate)}`);
    lines.push(`updated: ${yamlStr(nowIso)}`);
  } else {
    lines.push(`date: ${yamlStr(nowIso)}`);
  }
  lines.push(`status: ${yamlStr(post.status)}`);
  lines.push('---', '', post.content.trim(), '');
  return lines.join('\n');
}

function extractFrontmatterDate(rawMarkdown) {
  const m = String(rawMarkdown || '').match(/^date:\s*(.+)$/m);
  if (!m) return null;
  return m[1].trim().replace(/^['"]|['"]$/g, '');
}

async function githubRequest(fetchFn, token, apiPath, options = {}) {
  const url = `https://api.github.com${apiPath}`;
  const res = await fetchFn(url, {
    method: options.method || 'GET',
    headers: {
      'Authorization': `Bearer ${token}`,
      'Accept': 'application/vnd.github+json',
      'User-Agent': 'kawaki-agent-blog-bridge/1.0',
      'X-GitHub-Api-Version': '2022-11-28',
      ...(options.body ? { 'Content-Type': 'application/json' } : {})
    },
    body: options.body ? JSON.stringify(options.body) : undefined
  });
  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch (e) {
    data = { raw: text };
  }
  return { ok: res.ok, status: res.status, data };
}

async function commitToGithub({ post, agentId, env, fetchFn = fetch, nowIso = new Date().toISOString() }) {
  const ghToken = String(env.GITHUB_BLOG_TOKEN || env.GITHUB_TOKEN || '').trim();
  const repo = String(env.GITHUB_BLOG_REPO || 'gusfing/kawaki').trim();
  const baseBranch = String(env.GITHUB_BLOG_BRANCH || 'main').trim();
  const defaultMode = String(env.AGENT_BLOG_DEFAULT_MODE || '').trim().toLowerCase();
  const effectiveMode = defaultMode === 'pr' ? 'pr' : post.mode;

  if (!ghToken) {
    return {
      ok: false,
      status: 503,
      error: 'GITHUB_BLOG_TOKEN is not configured on the bridge server'
    };
  }
  if (!/^[a-z0-9_.-]+\/[a-z0-9_.-]+$/i.test(repo)) {
    return { ok: false, status: 500, error: 'Invalid GITHUB_BLOG_REPO configuration' };
  }

  const filePath = `content/${post.slug}.md`;
  const existingRes = await githubRequest(
    fetchFn,
    ghToken,
    `/repos/${repo}/contents/${encodeURIComponent(filePath)}?ref=${encodeURIComponent(baseBranch)}`
  );

  let existingSha = null;
  let existingDate = null;
  if (existingRes.ok && existingRes.data && existingRes.data.sha) {
    if (!post.allowUpdate) {
      return {
        ok: false,
        status: 409,
        error: `Article "${post.slug}" already exists. Pass allowUpdate: true to modify it.`
      };
    }
    existingSha = existingRes.data.sha;
    if (existingRes.data.content) {
      const decoded = Buffer.from(existingRes.data.content, 'base64').toString('utf8');
      existingDate = extractFrontmatterDate(decoded);
    }
  } else if (existingRes.status !== 404) {
    return {
      ok: false,
      status: 502,
      error: `GitHub lookup failed (${existingRes.status}): ${(existingRes.data && existingRes.data.message) || 'Unknown error'}`
    };
  }

  const markdown = buildMarkdownDocument({ ...post, agentId }, nowIso, existingDate);
  const contentB64 = Buffer.from(markdown, 'utf8').toString('base64');
  const commitMsg = `${existingSha ? 'chore' : 'feat'}(blog): ${existingSha ? 'update' : 'post'} ${post.slug} via ${agentId}`;

  let targetBranch = baseBranch;
  let prUrl = null;

  if (effectiveMode === 'pr') {
    const refRes = await githubRequest(fetchFn, ghToken, `/repos/${repo}/git/ref/heads/${encodeURIComponent(baseBranch)}`);
    if (!refRes.ok || !refRes.data || !refRes.data.object || !refRes.data.object.sha) {
      return { ok: false, status: 502, error: 'Could not read base branch SHA from GitHub' };
    }
    targetBranch = `agent-blog/${post.slug}-${Date.now()}`;
    const branchRes = await githubRequest(fetchFn, ghToken, `/repos/${repo}/git/refs`, {
      method: 'POST',
      body: { ref: `refs/heads/${targetBranch}`, sha: refRes.data.object.sha }
    });
    if (!branchRes.ok) {
      return { ok: false, status: 502, error: `Could not create branch on GitHub (${branchRes.status})` };
    }
  }

  const putRes = await githubRequest(fetchFn, ghToken, `/repos/${repo}/contents/${encodeURIComponent(filePath)}`, {
    method: 'PUT',
    body: {
      message: commitMsg,
      content: contentB64,
      branch: targetBranch,
      ...(existingSha ? { sha: existingSha } : {})
    }
  });

  if (!putRes.ok) {
    return {
      ok: false,
      status: 502,
      error: `GitHub commit failed (${putRes.status}): ${(putRes.data && putRes.data.message) || 'Unknown error'}`
    };
  }

  if (effectiveMode === 'pr') {
    const prRes = await githubRequest(fetchFn, ghToken, `/repos/${repo}/pulls`, {
      method: 'POST',
      body: {
        title: `[Agent Blog] ${post.title}`,
        head: targetBranch,
        base: baseBranch,
        body: `Submitted by \`${agentId}\` via Kawaki Agent Blog Bridge.\n\n- Slug: \`/blog/${post.slug}\`\n- Status: \`${post.status}\`\n- Primary Keyword: \`${post.primaryKeyword || 'n/a'}\``
      }
    });
    if (prRes.ok && prRes.data && prRes.data.html_url) {
      prUrl = prRes.data.html_url;
    }
  }

  return {
    ok: true,
    status: existingSha ? 200 : 201,
    data: {
      slug: post.slug,
      status: post.status,
      mode: effectiveMode,
      branch: targetBranch,
      filePath,
      commitSha: putRes.data && putRes.data.commit ? putRes.data.commit.sha : null,
      scheduledFor: post.scheduledFor || null,
      prUrl,
      url: `https://kawaki.co.in/blog/${post.slug}`
    }
  };
}

function getOpenApiSpec(baseUrl = 'https://kawaki.co.in') {
  return {
    openapi: '3.1.0',
    info: {
      title: 'Kawaki Studios Agent Blog Bridge',
      version: '1.0.0',
      description: 'Authenticated bridge allowing authorized AI agents to submit draft or published Markdown articles to Kawaki Studios.'
    },
    servers: [{ url: baseUrl }],
    paths: {
      '/api/agent-blog': {
        get: {
          summary: 'Inspect bridge status, planned blog topics, and writing constraints',
          security: [{ BearerAuth: [] }],
          responses: { '200': { description: 'Bridge status and blog plan' } }
        },
        post: {
          summary: 'Create or update a blog post in content/<slug>.md',
          security: [{ BearerAuth: [] }],
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['title', 'slug', 'excerpt', 'seoDescription', 'content'],
                  properties: {
                    title: { type: 'string' },
                    seoTitle: { type: 'string', maxLength: 65 },
                    slug: { type: 'string' },
                    primaryKeyword: { type: 'string' },
                    excerpt: { type: 'string' },
                    seoDescription: { type: 'string', maxLength: 160 },
                    tags: { type: 'array', items: { type: 'string' } },
                    featuredImage: { type: 'string' },
                    author: { type: 'string' },
                    status: { type: 'string', enum: ['draft', 'scheduled', 'published'], default: 'draft' },
                    scheduledFor: { type: 'string', description: 'Optional YYYY-MM-DD (Asia/Kolkata) publication date when status is scheduled' },
                    mode: { type: 'string', enum: ['direct', 'pr'], default: 'direct' },
                    allowUpdate: { type: 'boolean', default: false },
                    agentId: { type: 'string' },
                    content: { type: 'string' }
                  }
                }
              }
            }
          },
          responses: {
            '201': { description: 'Blog article committed' },
            '401': { description: 'Unauthorized' },
            '422': { description: 'Failed editorial, writing, or fact validation' }
          }
        }
      }
    },
    components: {
      securitySchemes: {
        BearerAuth: { type: 'http', scheme: 'bearer' }
      }
    }
  };
}

async function handleAgentBlogRequest(req, res, deps = {}) {
  const env = deps.env || process.env;
  const fetchFn = deps.fetchFn || fetch;
  const nowSec = deps.nowSec !== undefined ? deps.nowSec : Math.floor(Date.now() / 1000);
  const nowIso = deps.nowIso || new Date(nowSec * 1000).toISOString();

  if (req.method === 'OPTIONS') {
    return sendJson(res, 403, { success: false, error: 'Cross-origin browser requests are disabled' });
  }

  let parsed = { rawBody: '', body: {} };
  if (req.method === 'POST') {
    try {
      parsed = await readRawAndParsedBody(req);
    } catch (err) {
      return sendJson(res, err.message === 'Payload too large' ? 413 : 400, {
        success: false,
        error: err.message
      });
    }
  }

  const auth = authorizeAgent(req, env, parsed.rawBody, parsed.body, nowSec);
  if (!auth.ok) {
    return sendJson(res, auth.status, { success: false, error: auth.error });
  }

  if (req.method === 'GET') {
    const reqUrl = new URL(req.url || '/api/agent-blog', 'https://kawaki.co.in');
    if (reqUrl.searchParams.get('format') === 'openapi') {
      return sendJson(res, 200, getOpenApiSpec());
    }
    let scheduledPosts = [];
    try {
      if (fs.existsSync(SCHEDULE_PATH)) {
        const sched = JSON.parse(fs.readFileSync(SCHEDULE_PATH, 'utf8'));
        scheduledPosts = (Array.isArray(sched.items) ? sched.items : [])
          .filter(i => i && i.status === 'scheduled')
          .map(i => ({ slug: i.slug, title: i.title, scheduledFor: i.scheduledFor, primaryKeyword: i.primaryKeyword || '' }));
      }
    } catch (_) {}
    return sendJson(res, 200, {
      success: true,
      agentId: auth.agentId,
      signed: auth.signed,
      hmacRequired: String(env.AGENT_HMAC_REQUIRED || '').trim() === '1',
      defaultMode: String(env.AGENT_BLOG_DEFAULT_MODE || 'direct').trim().toLowerCase() === 'pr' ? 'pr' : 'direct',
      scheduledPosts,
      plannedTopics: (BLOG_PLAN.next || []).map(p => ({
        slug: p.slug,
        title: p.title,
        primaryKeyword: p.primaryKeyword,
        linkTo: p.linkTo
      }))
    });
  }

  if (req.method !== 'POST') {
    return sendJson(res, 405, { success: false, error: 'Method not allowed; use GET or POST' });
  }

  const validation = validatePostPayload(parsed.body);
  if (!validation.ok) {
    return sendJson(res, 422, {
      success: false,
      error: 'Article failed Kawaki writing/SEO validation',
      errors: validation.errors,
      stats: validation.stats
    });
  }

  const commitRes = await commitToGithub({
    post: validation.post,
    agentId: auth.agentId,
    env,
    fetchFn,
    nowIso
  });

  if (!commitRes.ok) {
    return sendJson(res, commitRes.status, { success: false, error: commitRes.error });
  }

  return sendJson(res, commitRes.status, {
    success: true,
    agentId: auth.agentId,
    signed: auth.signed,
    stats: validation.stats,
    ...commitRes.data
  });
}

module.exports = {
  handleAgentBlogRequest,
  authorizeAgent,
  validatePostPayload,
  buildMarkdownDocument,
  getOpenApiSpec,
  countWords
};
