#!/usr/bin/env node
/* Kawaki Agent Blog Bridge CLI
   Usage:
     node tools/agent-blog-bridge/cli.js keygen
     node tools/agent-blog-bridge/cli.js check content/my-post.md
     node tools/agent-blog-bridge/cli.js post content/my-post.md [--url https://kawaki.co.in/api/agent-blog] [--mode direct|pr] [--scheduled-for YYYY-MM-DD] [--update] [--agent-id my-agent]
     node tools/agent-blog-bridge/cli.js status [--url https://kawaki.co.in/api/agent-blog] [--openapi]
*/

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');
const { parseFrontmatter } = require(path.join(ROOT, 'scripts', 'blog-automation', 'quality-gate.js'));
const { validatePostPayload } = require(path.join(ROOT, 'lib', 'agent-blog-bridge.js'));

function loadDotEnv() {
  const envPath = path.join(ROOT, '.env');
  if (!fs.existsSync(envPath)) return;
  for (const rawLine of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq === -1) continue;
    const key = line.slice(0, eq).trim();
    let val = line.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (process.env[key] === undefined) {
      process.env[key] = val;
    }
  }
}

function flag(name, fallback = null) {
  const i = process.argv.indexOf(`--${name}`);
  return i > -1 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
}

function hasFlag(name) {
  return process.argv.includes(`--${name}`);
}

function buildPayloadFromMarkdown(filePath) {
  const abs = path.resolve(process.cwd(), filePath);
  if (!fs.existsSync(abs)) {
    throw new Error(`Markdown file not found: ${abs}`);
  }
  const raw = fs.readFileSync(abs, 'utf8');
  const { metadata, content } = parseFrontmatter(raw);
  const slug = metadata.slug || path.basename(abs, '.md');
  const rawStatus = String(metadata.status || 'draft').trim().toLowerCase();
  const scheduledFlag = flag('scheduled-for', metadata.scheduledFor || null);
  const status = scheduledFlag && rawStatus === 'draft' ? 'scheduled' : rawStatus;
  return {
    title: metadata.title || '',
    seoTitle: metadata.seoTitle || metadata.seo_title || undefined,
    slug,
    primaryKeyword: metadata.primaryKeyword || metadata.primary_keyword || undefined,
    excerpt: metadata.excerpt || '',
    seoDescription: metadata.seoDescription || metadata.seo_description || metadata.excerpt || '',
    tags: Array.isArray(metadata.tags) ? metadata.tags : ['Web Development'],
    featuredImage: metadata.featuredImage || metadata.featured_image || `/assets/images/blog/${slug}-cover.jpg`,
    author: metadata.author || 'Kunal Sharma',
    status,
    scheduledFor: scheduledFlag || undefined,
    mode: flag('mode', 'direct'),
    allowUpdate: hasFlag('update'),
    agentId: flag('agent-id', process.env.AGENT_ID || 'local-cli'),
    content: content.trim()
  };
}

function signHeaders(rawBody, token, hmacSecret, agentId) {
  const ts = String(Math.floor(Date.now() / 1000));
  const sig = crypto
    .createHmac('sha256', hmacSecret || token)
    .update(`${ts}.${rawBody}`)
    .digest('hex');
  return {
    'Authorization': `Bearer ${token}`,
    'X-Agent-Id': agentId,
    'X-Agent-Timestamp': ts,
    'X-Agent-Signature': `sha256=${sig}`
  };
}

async function main() {
  loadDotEnv();
  const cmd = (process.argv[2] || 'help').toLowerCase();

  if (cmd === 'keygen') {
    const blogSecret = crypto.randomBytes(32).toString('hex');
    const hmacSecret = crypto.randomBytes(32).toString('hex');
    console.log('# Add these to your .env (local) and Vercel Environment Variables (never commit .env):');
    console.log(`AGENT_BLOG_SECRET=${blogSecret}`);
    console.log(`AGENT_HMAC_SECRET=${hmacSecret}`);
    console.log('AGENT_HMAC_REQUIRED=1');
    return;
  }

  if (cmd === 'check') {
    const target = process.argv[3];
    if (!target) {
      console.error('Usage: node tools/agent-blog-bridge/cli.js check <file.md>');
      process.exit(1);
    }
    const payload = buildPayloadFromMarkdown(target);
    const res = validatePostPayload(payload);
    if (!res.ok) {
      console.error('Validation failed:');
      res.errors.forEach(e => console.error(' -', e));
      process.exit(1);
    }
    console.log(`OK: "${res.post.slug}" (${res.stats.wordCount} words, ${res.stats.h2Count} H2s, ${res.stats.internalLinks} internal links)`);
    return;
  }

  const endpoint = flag('url', process.env.AGENT_BLOG_URL || 'https://kawaki.co.in/api/agent-blog');
  const token = String(process.env.AGENT_BLOG_SECRET || process.env.AGENT_BRIDGE_TOKEN || '').trim();
  const hmacSecret = String(process.env.AGENT_HMAC_SECRET || token).trim();
  const agentId = flag('agent-id', process.env.AGENT_ID || 'local-cli');

  if (cmd === 'status') {
    if (!token) {
      console.error('Missing AGENT_BLOG_SECRET in environment or .env');
      process.exit(1);
    }
    const targetUrl = hasFlag('openapi') ? `${endpoint}?format=openapi` : endpoint;
    const headers = signHeaders('', token, hmacSecret, agentId);
    const res = await fetch(targetUrl, { method: 'GET', headers });
    const data = await res.json();
    console.log(JSON.stringify(data, null, 2));
    if (!res.ok) process.exit(1);
    return;
  }

  if (cmd === 'post') {
    const target = process.argv[3];
    if (!target) {
      console.error('Usage: node tools/agent-blog-bridge/cli.js post <file.md> [--mode direct|pr] [--update]');
      process.exit(1);
    }
    if (!token) {
      console.error('Missing AGENT_BLOG_SECRET in environment or .env');
      process.exit(1);
    }
    const payload = buildPayloadFromMarkdown(target);
    const check = validatePostPayload(payload);
    if (!check.ok) {
      console.error('Local preflight validation failed:');
      check.errors.forEach(e => console.error(' -', e));
      process.exit(1);
    }
    const rawBody = JSON.stringify(payload);
    const headers = {
      'Content-Type': 'application/json',
      ...signHeaders(rawBody, token, hmacSecret, payload.agentId)
    };
    const res = await fetch(endpoint, { method: 'POST', headers, body: rawBody });
    const data = await res.json();
    console.log(JSON.stringify(data, null, 2));
    if (!res.ok) process.exit(1);
    return;
  }

  console.log(`Kawaki Agent Blog Bridge CLI

Commands:
  keygen                          Generate fresh 256-bit AGENT_BLOG_SECRET and AGENT_HMAC_SECRET
  check <file.md>                 Validate a Markdown post locally against writing & SEO rules
  post <file.md> [flags]          Sign and publish/PR a Markdown post to /api/agent-blog
  status [--openapi]              Inspect bridge status, planned topics, or OpenAPI schema

Flags:
  --url <endpoint>                Defaults to AGENT_BLOG_URL or https://kawaki.co.in/api/agent-blog
  --mode <direct|pr>              Commit straight to main ("direct") or open a Pull Request ("pr")
  --scheduled-for <YYYY-MM-DD>    Submit as scheduled for a future Asia/Kolkata date
  --update                        Allow updating an existing content/<slug>.md file
  --agent-id <name>               Agent identifier logged in commits (checked against AGENT_ALLOWED_IDS)`);
}

main().catch(err => {
  console.error(err.message || err);
  process.exit(1);
});
