const assert = require('assert/strict');
const crypto = require('crypto');
const {
  handleAgentBlogRequest,
  validatePostPayload,
  buildMarkdownDocument
} = require('../lib/agent-blog-bridge.js');

const SECRET = 'a'.repeat(48);
const HMAC_SECRET = 'b'.repeat(48);

function makeRes() {
  return {
    statusCode: null,
    headers: null,
    body: '',
    writeHead(code, headers) {
      this.statusCode = code;
      this.headers = headers;
    },
    end(chunk) {
      if (chunk) this.body += chunk;
    },
    json() {
      return JSON.parse(this.body);
    }
  };
}

function makeSignedReq({ method = 'POST', url = '/api/agent-blog', body = {}, headers = {}, token = SECRET, hmacSecret = HMAC_SECRET, nowSec = 1798000000, sign = true }) {
  const rawBody = method === 'POST' ? JSON.stringify(body) : '';
  const finalHeaders = { ...headers };
  if (token) finalHeaders['authorization'] = `Bearer ${token}`;
  if (sign) {
    const ts = String(nowSec);
    const sig = crypto.createHmac('sha256', hmacSecret).update(`${ts}.${rawBody}`).digest('hex');
    finalHeaders['x-agent-timestamp'] = ts;
    finalHeaders['x-agent-signature'] = `sha256=${sig}`;
  }
  return {
    method,
    url,
    headers: finalHeaders,
    body: method === 'POST' ? body : undefined
  };
}

function validDraftPayload(overrides = {}) {
  return {
    title: 'Custom Web Apps With Typed APIs',
    slug: 'custom-web-apps-typed-apis',
    primaryKeyword: 'custom web apps',
    excerpt: 'How typed REST APIs prevent silent data bugs between front-end screens and databases.',
    seoDescription: 'How typed REST APIs prevent silent data bugs between front-end screens, webhooks and relational databases.',
    tags: ['Engineering', 'APIs'],
    status: 'draft',
    content: [
      '## Why typed contracts matter',
      'Plain markdown content explaining [custom web development](/services/custom-web-development) and [contact](/contact).',
      '## Frequently Asked Questions',
      '### How do you check schemas?',
      'Every endpoint validates inputs before writing to the database.'
    ].join('\n\n'),
    ...overrides
  };
}

function longPublishedPayload(overrides = {}) {
  const fillerParagraph = 'Real engineering teams validate webhook payloads, schema boundaries, staging builds, and database migrations before deploying updates to production servers across India and abroad.';
  const body = [
    '## Architecture overview',
    Array(28).fill(fillerParagraph).join(' '),
    '## Implementation steps',
    Array(28).fill(fillerParagraph).join(' '),
    '## Trade-offs and pricing',
    `Explore [custom web development](/services/custom-web-development) or review [pricing](/pricing) before scoping a build.`,
    Array(20).fill(fillerParagraph).join(' '),
    '## Frequently Asked Questions',
    '### How long does it take?',
    'A typical marketing website takes 4 to 8 weeks from discovery to launch.'
  ].join('\n\n');
  return validDraftPayload({ status: 'published', content: body, ...overrides });
}

async function runTests() {
  const nowSec = 1798000000;
  const baseEnv = {
    AGENT_BLOG_SECRET: SECRET,
    AGENT_HMAC_SECRET: HMAC_SECRET,
    AGENT_HMAC_REQUIRED: '1',
    AGENT_ALLOWED_IDS: 'openclaw,local-cli',
    GITHUB_BLOG_TOKEN: 'ghp_test_token',
    GITHUB_BLOG_REPO: 'gusfing/kawaki',
    GITHUB_BLOG_BRANCH: 'main'
  };

  // 1. Fail closed when AGENT_BLOG_SECRET is missing or too short
  {
    const res = makeRes();
    await handleAgentBlogRequest(
      makeSignedReq({ method: 'GET' }),
      res,
      { env: { AGENT_BLOG_SECRET: 'short' }, nowSec }
    );
    assert.equal(res.statusCode, 503);
  }

  // 2. Reject browser Origin / Sec-Fetch-Site requests, but allow server fetch() sec-fetch-mode: cors
  {
    const res = makeRes();
    await handleAgentBlogRequest(
      makeSignedReq({ method: 'GET', headers: { origin: 'https://evil.example' } }),
      res,
      { env: baseEnv, nowSec }
    );
    assert.equal(res.statusCode, 403);

    const resSite = makeRes();
    await handleAgentBlogRequest(
      makeSignedReq({ method: 'GET', headers: { 'sec-fetch-site': 'cross-site' } }),
      resSite,
      { env: baseEnv, nowSec }
    );
    assert.equal(resSite.statusCode, 403);

    const resNodeFetch = makeRes();
    await handleAgentBlogRequest(
      makeSignedReq({ method: 'GET', headers: { 'sec-fetch-mode': 'cors', 'x-agent-id': 'local-cli' } }),
      resNodeFetch,
      { env: baseEnv, nowSec }
    );
    assert.equal(resNodeFetch.statusCode, 200);
  }

  // 3. Reject missing/wrong Bearer token
  {
    const res = makeRes();
    await handleAgentBlogRequest(
      makeSignedReq({ method: 'GET', token: 'wrong-token' }),
      res,
      { env: baseEnv, nowSec }
    );
    assert.equal(res.statusCode, 401);
  }

  // 4. Reject unsigned or expired HMAC when AGENT_HMAC_REQUIRED=1
  {
    const res1 = makeRes();
    await handleAgentBlogRequest(
      makeSignedReq({ method: 'POST', body: validDraftPayload(), sign: false }),
      res1,
      { env: baseEnv, nowSec }
    );
    assert.equal(res1.statusCode, 401);

    const reqExpired = makeSignedReq({ method: 'POST', body: validDraftPayload(), nowSec: nowSec - 600 });
    const res2 = makeRes();
    await handleAgentBlogRequest(reqExpired, res2, { env: baseEnv, nowSec });
    assert.equal(res2.statusCode, 401);
  }

  // 5. Reject unauthorized agentId when AGENT_ALLOWED_IDS is set
  {
    const res = makeRes();
    await handleAgentBlogRequest(
      makeSignedReq({ method: 'GET', headers: { 'x-agent-id': 'rogue-bot' } }),
      res,
      { env: baseEnv, nowSec }
    );
    assert.equal(res.statusCode, 403);
  }

  // 6. Reject banned AI phrases, em dashes, disallowed claims, script tags, and redirected slugs
  {
    const badPhrase = validatePostPayload(validDraftPayload({ content: 'This seamless workflow elevates your stack.' }));
    assert.equal(badPhrase.ok, false);
    assert.ok(badPhrase.errors.some(e => e.includes('Banned phrase')));

    const badDash = validatePostPayload(validDraftPayload({ content: 'Fast builds — zero fuss.' }));
    assert.equal(badDash.ok, false);

    const badClaim = validatePostPayload(validDraftPayload({ content: 'Hosted on Cloudflare with Stripe billing.' }));
    assert.equal(badClaim.ok, false);

    const badHtml = validatePostPayload(validDraftPayload({ content: '<script>alert(1)</script>' }));
    assert.equal(badHtml.ok, false);

    const badRedirect = validatePostPayload(validDraftPayload({ slug: 'core-web-vitals-checklist' }));
    assert.equal(badRedirect.ok, false);

    const shortPublished = validatePostPayload(validDraftPayload({ status: 'published' }));
    assert.equal(shortPublished.ok, false);
    assert.ok(shortPublished.errors.some(e => e.includes('1,500 words')));
  }

  // 7. Authenticated GET returns planned topics and OpenAPI schema
  {
    const res = makeRes();
    await handleAgentBlogRequest(
      makeSignedReq({ method: 'GET', url: '/api/agent-blog?format=openapi', headers: { 'x-agent-id': 'openclaw' } }),
      res,
      { env: baseEnv, nowSec }
    );
    assert.equal(res.statusCode, 200);
    assert.equal(res.json().openapi, '3.1.0');
  }

  // 8. Successful POST commits valid markdown via GitHub API (direct mode)
  {
    const calls = [];
    const mockFetch = async (url, opts) => {
      calls.push({ url, method: opts.method, body: opts.body ? JSON.parse(opts.body) : null });
      if (opts.method === 'GET') {
        return { ok: false, status: 404, text: async () => JSON.stringify({ message: 'Not Found' }) };
      }
      if (opts.method === 'PUT') {
        return { ok: true, status: 201, text: async () => JSON.stringify({ commit: { sha: 'abc1234' } }) };
      }
      throw new Error(`Unexpected fetch: ${opts.method} ${url}`);
    };

    const payload = longPublishedPayload({ agentId: 'openclaw' });
    const res = makeRes();
    await handleAgentBlogRequest(
      makeSignedReq({ method: 'POST', body: payload, headers: { 'x-agent-id': 'openclaw' } }),
      res,
      { env: baseEnv, fetchFn: mockFetch, nowSec, nowIso: '2026-12-21T01:30:00.000Z' }
    );
    assert.equal(res.statusCode, 201);
    const out = res.json();
    assert.equal(out.success, true);
    assert.equal(out.commitSha, 'abc1234');
    assert.equal(out.branch, 'main');
    assert.equal(calls[1].method, 'PUT');
    const committedMd = Buffer.from(calls[1].body.content, 'base64').toString('utf8');
    assert.ok(committedMd.includes('status: "published"'));
    assert.ok(committedMd.includes('date: "2026-12-21T01:30:00.000Z"'));
  }

  // 9. Conflict (409) when file exists and allowUpdate is false
  {
    const mockFetch = async () => ({
      ok: true,
      status: 200,
      text: async () => JSON.stringify({ sha: 'existing-sha' })
    });
    const res = makeRes();
    await handleAgentBlogRequest(
      makeSignedReq({ method: 'POST', body: validDraftPayload(), headers: { 'x-agent-id': 'openclaw' } }),
      res,
      { env: baseEnv, fetchFn: mockFetch, nowSec }
    );
    assert.equal(res.statusCode, 409);
  }

  // 10. PR mode creates branch, commits file, and opens Pull Request
  {
    const calls = [];
    const mockFetch = async (url, opts) => {
      calls.push({ url, method: opts.method });
      if (url.includes('/contents/') && opts.method === 'GET') {
        return { ok: false, status: 404, text: async () => '{}' };
      }
      if (url.includes('/git/ref/heads/main')) {
        return { ok: true, status: 200, text: async () => JSON.stringify({ object: { sha: 'base-sha' } }) };
      }
      if (url.endsWith('/git/refs')) {
        return { ok: true, status: 201, text: async () => '{}' };
      }
      if (url.includes('/contents/') && opts.method === 'PUT') {
        return { ok: true, status: 201, text: async () => JSON.stringify({ commit: { sha: 'pr-commit' } }) };
      }
      if (url.endsWith('/pulls')) {
        return { ok: true, status: 201, text: async () => JSON.stringify({ html_url: 'https://github.com/gusfing/kawaki/pull/99' }) };
      }
      throw new Error(`Unexpected fetch: ${opts.method} ${url}`);
    };

    const res = makeRes();
    await handleAgentBlogRequest(
      makeSignedReq({ method: 'POST', body: validDraftPayload({ mode: 'pr' }), headers: { 'x-agent-id': 'openclaw' } }),
      res,
      { env: baseEnv, fetchFn: mockFetch, nowSec }
    );
    assert.equal(res.statusCode, 201);
    assert.equal(res.json().prUrl, 'https://github.com/gusfing/kawaki/pull/99');
  }

  // 11. buildMarkdownDocument preserves existing date and adds updated on updates
  {
    const md = buildMarkdownDocument(validDraftPayload(), '2026-12-21T02:00:00.000Z', '2026-11-10T09:00:00.000Z');
    assert.ok(md.includes('date: "2026-11-10T09:00:00.000Z"'));
    assert.ok(md.includes('updated: "2026-12-21T02:00:00.000Z"'));
  }

  // 12. Scheduled posts require full length, validate YYYY-MM-DD, and omit date until publication
  {
    const shortScheduled = validatePostPayload(validDraftPayload({ status: 'scheduled', scheduledFor: '2026-12-26' }));
    assert.equal(shortScheduled.ok, false);
    assert.ok(shortScheduled.errors.some(e => e.includes('1,500 words')));

    const badDate = validatePostPayload(longPublishedPayload({ status: 'scheduled', scheduledFor: '12-26-2026' }));
    assert.equal(badDate.ok, false);
    assert.ok(badDate.errors.some(e => e.includes('YYYY-MM-DD')));

    const goodScheduled = validatePostPayload(longPublishedPayload({ status: 'scheduled', scheduledFor: '2026-12-26' }));
    assert.equal(goodScheduled.ok, true);
    const md = buildMarkdownDocument({ ...goodScheduled.post, agentId: 'openclaw' }, '2026-12-23T20:00:00.000Z');
    assert.ok(md.includes('status: "scheduled"'));
    assert.ok(md.includes('scheduledFor: "2026-12-26"'));
    assert.ok(md.includes('scheduledBy: "openclaw"'));
    assert.equal(/^date:/m.test(md), false);
  }

  console.log('✓ All 12 agent-blog-bridge tests passed.');
}

runTests().catch(err => {
  console.error(err);
  process.exit(1);
});
