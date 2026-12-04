#!/usr/bin/env node
/**
 * Kawaki Studios - Official Brand/Press + SearXNG CC-Verified Image Sourcing
 *
 * Applies ONLY to in-article images (cover thumbnails continue using templates/blog-cover/cover.html).
 *
 * Source priority (off-topic Openverse/Flickr removed):
 *   1. Explicit official docs / press slots & primary trend-source announcement pages
 *   2. Brand/platform official documentation & newsroom assets via SearXNG (`site:<brandDomain>`)
 *   3. Unsplash (UNSPLASH_ACCESS_KEY or SearXNG `site:unsplash.com`, strictly blocking Unsplash+ / `plus.unsplash.com`)
 *   4. Pexels (PEXELS_API_KEY or SearXNG `site:pexels.com`)
 *   5. Wikimedia Commons (verified open license metadata only: CC0 / PD / CC-BY / CC-BY-SA)
 *
 * Blocks watermarked stock agencies, Unsplash+ paid assets, NC/ND/fair-use/copyrighted photos,
 * Pinterest/aggregator scrapers, hotlinks, and low-resolution images. Optimizes approved images
 * into aspect-ratio-preserving WebP + responsive -720.webp variants and writes per-draft manifests.
 */

const fs = require('fs');
const path = require('path');
const os = require('os');
const { execFileSync, execSync } = require('child_process');
const {
  resolveFfmpegBinary,
  getWebpDimensions,
  getProtectedSlugs
} = require('./generate-images.js');

const ROOT = path.resolve(__dirname, '..', '..');
const OUT_DIR = path.join(ROOT, 'public', 'assets', 'images', 'blog');
const MANIFEST_DIR = path.join(ROOT, 'data', 'image-manifests');
const USER_AGENT = 'KawakiStudios-ContentPipeline/1.0 (https://kawaki.co.in; editorial-draft-qa)';

const BLOCKED_DOMAINS = [
  'shutterstock.com', 'gettyimages.com', 'istockphoto.com', 'alamy.com',
  'depositphotos.com', 'dreamstime.com', '123rf.com', 'vecteezy.com',
  'stock.adobe.com', 'freepik.com', 'pinterest.com', 'pinimg.com',
  'plus.unsplash.com', 'tenor.com', 'giphy.com'
];

const AGGREGATOR_DOMAINS = new Set([
  'reddit.com', 'www.reddit.com', 'old.reddit.com',
  'news.ycombinator.com', 'youtube.com', 'www.youtube.com', 'youtu.be',
  'tiktok.com', 'www.tiktok.com', 'instagram.com', 'www.instagram.com',
  'x.com', 'twitter.com', 'polymarket.com'
]);

const BRAND_DOMAIN_MAP = [
  { re: /\bshopify\b/i, sites: ['shopify.dev', 'shopify.com'], brand: 'Shopify' },
  { re: /\bnext\.?js\b/i, sites: ['nextjs.org', 'vercel.com'], brand: 'Vercel / Next.js' },
  { re: /\bvercel\b/i, sites: ['vercel.com', 'nextjs.org'], brand: 'Vercel' },
  { re: /\breact\b/i, sites: ['react.dev'], brand: 'React' },
  { re: /\bwhatsapp\b/i, sites: ['business.whatsapp.com', 'whatsapp.com', 'developers.facebook.com'], brand: 'WhatsApp / Meta' },
  { re: /\bwordpress\b/i, sites: ['wordpress.org', 'developer.wordpress.org'], brand: 'WordPress.org' },
  { re: /\bgoogle\b|\bsearch console\b|\bseo\b|\bcore web vitals\b/i, sites: ['developers.google.com', 'web.dev', 'blog.google', 'developer.chrome.com'], brand: 'Google' },
  { re: /\bcloudflare\b/i, sites: ['blog.cloudflare.com', 'developers.cloudflare.com'], brand: 'Cloudflare' },
  { re: /\bstripe\b/i, sites: ['stripe.com', 'docs.stripe.com'], brand: 'Stripe' },
  { re: /\bopenai\b|\bcodex\b|\bchatgpt\b/i, sites: ['openai.com'], brand: 'OpenAI' },
  { re: /\banthropic\b|\bclaude\b/i, sites: ['anthropic.com', 'docs.anthropic.com'], brand: 'Anthropic' },
  { re: /\bn8n\b/i, sites: ['n8n.io', 'docs.n8n.io'], brand: 'n8n' },
  { re: /\bgithub\b/i, sites: ['github.blog', 'docs.github.com', 'github.com'], brand: 'GitHub' },
  { re: /\bnode\.?js\b/i, sites: ['nodejs.org'], brand: 'Node.js' },
  { re: /\bpython\b/i, sites: ['python.org', 'docs.python.org'], brand: 'Python' }
];

const OFFICIAL_CDN_ALLOW = [
  'shopifycdn.com', 'cdn.shopify.com', 'ctfassets.net', 'vercel-storage.com',
  'whatsappbusiness.com', 'wp.org', 'wordpress.org', 'googleusercontent.com',
  'gstatic.com', 'githubassets.com', 'githubusercontent.com', 'cloudfront.net',
  'stripe.com', 'openai.com', 'anthropic.com', 'cloudflare.com', 'nextjs.org',
  'vercel.com', 'react.dev', 'web.dev', 'blog.google', 'developers.google.com'
];

const REJECT_TEXT_RE = /\b(watermark|sample|preview|shutterstock|getty|istock|alamy|123rf|dreamstime|depositphotos|unsplash\+|premium-ai-image|favicon|avatar|emoji|icon[-_])\b/i;

function stripHtmlAndDashes(str) {
  return String(str || '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\s*[—–]\s*/g, ', ')
    .replace(/[—–]/g, '-')
    .replace(/\s+/g, ' ')
    .trim();
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function normalizeId(rawId, idx = 0) {
  const clean = String(rawId || `section-${idx + 1}`)
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 36);
  return clean || `section-${idx + 1}`;
}

function getHostname(urlStr) {
  try {
    return new URL(urlStr).hostname.toLowerCase();
  } catch (_) {
    return '';
  }
}

function hostMatches(host, domainList) {
  if (!host) return false;
  return domainList.some(d => host === d || host.endsWith('.' + d));
}

function isBlockedDomain(urlStr) {
  const host = getHostname(urlStr);
  if (!host) return true;
  return hostMatches(host, BLOCKED_DOMAINS);
}

function isApprovedLicense(lic) {
  const raw = String(lic || '').trim();
  if (!raw) return false;
  if (/(non[- ]?commercial|\bnc\b|no[- ]?deriv|\bnd\b|fair use|copyrighted|all rights reserved|unknown|restricted|unsplash\+)/i.test(raw)) {
    return false;
  }
  return /^(unsplash license|pexels license|cc0|cc[- ]?zero|pdm|public\s*domain|pd[- ]|cc[- ]?by(?:[- ]?sa)?(?:\s*[\d.]+)?|official[- ]?(?:brand|docs|press|product|announcement)|mit|apache|bsd)/i.test(raw);
}

function isLandscapeValidDimensions(width, height) {
  const w = Number(width) || 0;
  const h = Number(height) || 0;
  if (w < 850 || h < 420) return false;
  const ratio = w / h;
  return ratio >= 1.1 && ratio <= 2.6;
}

function parseWikimediaLicense(extmetadata) {
  const meta = extmetadata || {};
  const shortName = stripHtmlAndDashes((meta.LicenseShortName && meta.LicenseShortName.value) || '');
  const usageTerms = stripHtmlAndDashes((meta.UsageTerms && meta.UsageTerms.value) || '');
  const licUrl = stripHtmlAndDashes((meta.LicenseUrl && meta.LicenseUrl.value) || '');
  const copyrighted = stripHtmlAndDashes((meta.Copyrighted && meta.Copyrighted.value) || '');
  const attrReqRaw = stripHtmlAndDashes((meta.AttributionRequired && meta.AttributionRequired.value) || '');

  const combined = `${shortName} ${usageTerms}`.trim();
  if (!combined) return null;
  if (/(non[- ]?commercial|\bnc\b|no[- ]?deriv|\bnd\b|fair use|copyrighted|all rights reserved|trademark|personality rights)/i.test(combined)) {
    return null;
  }
  if (/^true$/i.test(copyrighted) && !/^(CC|Creative Commons|Public|PD)/i.test(shortName)) {
    return null;
  }

  let attributionRequired = !/^false$/i.test(attrReqRaw);
  if (/^(CC0|CC[- ]?Zero|Public\s*domain|PD[- ]?self|PD[- ]?user|PD[- ]?US)/i.test(shortName)) {
    attributionRequired = false;
  } else if (/^CC[- ]?BY(?:[- ]?SA)?\s*\d/i.test(shortName)) {
    attributionRequired = true;
  } else {
    return null;
  }

  return {
    license: shortName,
    licenseUrl: licUrl || 'https://commons.wikimedia.org/wiki/Commons:Licensing',
    attributionRequired
  };
}

let cachedSearxUrl = null;
function resolveSearxngBaseUrl() {
  if (process.env.SEARXNG_URL) return process.env.SEARXNG_URL.replace(/\/+$/, '');
  if (cachedSearxUrl) return cachedSearxUrl;

  if (process.platform !== 'win32') {
    try {
      const ip = execSync("docker inspect -f '{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}' n8n-stack-searxng-1 2>/dev/null", {
        encoding: 'utf8',
        timeout: 4000
      }).trim();
      if (ip) {
        cachedSearxUrl = `http://${ip}:8080`;
        return cachedSearxUrl;
      }
    } catch (_) {}
  }
  return null;
}

async function fetchJson(url, headers = {}, timeoutMs = 15000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { 'User-Agent': USER_AGENT, Accept: 'application/json', ...headers }
    });
    if (!res.ok) return { ok: false, status: res.status, data: null };
    return { ok: true, status: res.status, data: await res.json() };
  } catch (err) {
    return { ok: false, status: 0, error: err.message, data: null };
  } finally {
    clearTimeout(timer);
  }
}

async function fetchText(url, timeoutMs = 12000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      redirect: 'follow',
      headers: { 'User-Agent': USER_AGENT, Accept: 'text/html,application/xhtml+xml' }
    });
    if (!res.ok) return null;
    const ct = String(res.headers.get('content-type') || '').toLowerCase();
    if (!ct.includes('html')) return null;
    return await res.text();
  } catch (_) {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function extractTrendSourceAssets(trendUrls = []) {
  const candidates = [];
  for (const rawUrl of trendUrls.slice(0, 5)) {
    const host = getHostname(rawUrl);
    if (!host || AGGREGATOR_DOMAINS.has(host) || isBlockedDomain(rawUrl)) continue;
    const html = await fetchText(rawUrl);
    if (!html) continue;

    const ogImg = (html.match(/<meta[^>]+(?:property|name)=["'](?:og:image|twitter:image)["'][^>]+content=["']([^"']+)["']/i) || [])[1]
      || (html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["'](?:og:image|twitter:image)["']/i) || [])[1];
    const pageTitle = (html.match(/<title>([^<]+)<\/title>/i) || [])[1] || host;
    if (!ogImg) continue;

    let absImg = ogImg;
    try { absImg = new URL(ogImg, rawUrl).href; } catch (_) { continue; }
    if (isBlockedDomain(absImg) || REJECT_TEXT_RE.test(absImg)) continue;

    candidates.push({
      sourceProvider: 'official-trend-source',
      title: stripHtmlAndDashes(pageTitle),
      originalImageUrl: absImg,
      sourcePageUrl: rawUrl,
      creator: host.replace(/^www\./, ''),
      creatorUrl: `https://${host}`,
      license: `Official brand/announcement source (${host.replace(/^www\./, '')})`,
      licenseUrl: rawUrl,
      attributionRequired: true,
      width: 0,
      height: 0
    });
  }
  return candidates;
}

const GENERIC_CREATOR_RE = /^(unknown|n\/a|none|contributor|unsplash contributor|pexels contributor|author unknown|photographer)$/i;

function isGenericCreator(name) {
  const s = String(name || '').trim();
  return !s || s.length < 2 || GENERIC_CREATOR_RE.test(s);
}

function parseCreatorFromSnippet(text, sourceProvider) {
  const clean = stripHtmlAndDashes(String(text || ''));
  const m1 = clean.match(/\bPhoto by\s+([A-Z][\p{L}' .-]{1,50}?)\s+on\s+(?:Unsplash|Pexels)\b/iu);
  if (m1 && !isGenericCreator(m1[1])) return m1[1].trim();
  const m2 = clean.match(/\bby\s+([A-Z][\p{L}' .-]{1,50}?)\s*(?:\||on\s+Unsplash|on\s+Pexels|$)/iu);
  if (m2 && !isGenericCreator(m2[1])) return m2[1].trim();
  return '';
}

async function resolveCreatorFromWeb(sourcePageUrl, sourceProvider) {
  if (!sourcePageUrl) return '';
  if (sourceProvider === 'unsplash') {
    const oe = await fetchJson(`https://unsplash.com/oembed?url=${encodeURIComponent(sourcePageUrl)}`, {}, 5000);
    if (oe.ok && oe.data && oe.data.author_name && !isGenericCreator(oe.data.author_name)) {
      return { creator: stripHtmlAndDashes(oe.data.author_name), creatorUrl: oe.data.author_url || sourcePageUrl };
    }
  }
  const baseUrl = resolveSearxngBaseUrl();
  if (!baseUrl) return '';
  const photoToken = (String(sourcePageUrl).match(/([A-Za-z0-9_-]{6,})\/?$/) || [])[1] || sourcePageUrl;
  const host = getHostname(sourcePageUrl);
  const q = host ? `site:${host} "${photoToken}"` : `"${sourcePageUrl}"`;
  const u = `${baseUrl}/search?${new URLSearchParams({ q, categories: 'general', format: 'json' }).toString()}`;
  const resp = await fetchJson(u, {}, 8000);
  if (resp.ok && resp.data && Array.isArray(resp.data.results)) {
    for (const hit of resp.data.results.slice(0, 5)) {
      const found = parseCreatorFromSnippet(`${hit.title || ''} ${hit.content || ''}`, sourceProvider);
      const safeHitUrl = /^https:\/\/(?:www\.)?(?:unsplash|pexels)\.com\/(?!go\/)/i.test(String(hit.url || '')) ? hit.url : sourcePageUrl;
      if (found) return { creator: found, creatorUrl: safeHitUrl };
    }
  }
  return '';
}

async function searchSearxngImages(query) {
  const baseUrl = resolveSearxngBaseUrl();
  if (!baseUrl) return [];
  const u = `${baseUrl}/search?${new URLSearchParams({ q: query, categories: 'images', format: 'json' }).toString()}`;
  const resp = await fetchJson(u, {}, 15000);
  if (!resp.ok || !resp.data || !Array.isArray(resp.data.results)) return [];
  return resp.data.results.filter(r => r && r.img_src && r.url && !isBlockedDomain(r.img_src) && !isBlockedDomain(r.url) && !REJECT_TEXT_RE.test(`${r.title || ''} ${r.img_src}`));
}

async function searchOfficialBrandAssets(query, topicContext = '') {
  const combined = `${topicContext} ${query}`.trim();
  const matchedBrands = BRAND_DOMAIN_MAP.filter(b => b.re.test(combined));
  const out = [];

  for (const entry of matchedBrands.slice(0, 2)) {
    const allowedDomains = [...entry.sites, ...OFFICIAL_CDN_ALLOW];
    for (const site of entry.sites.slice(0, 2)) {
      const results = await searchSearxngImages(`site:${site} ${query}`);
      for (const r of results) {
        const pageHost = getHostname(r.url);
        const imgHost = getHostname(r.img_src);
        if (!hostMatches(pageHost, entry.sites)) continue;
        // Ensure image itself comes from the same official domain/CDN, not scraped Pinterest/third-party hotlinks
        if (!hostMatches(imgHost, allowedDomains)) continue;
        out.push({
          sourceProvider: 'official-brand-docs',
          title: stripHtmlAndDashes(r.title || `${entry.brand} documentation`),
          originalImageUrl: r.img_src,
          sourcePageUrl: r.url,
          creator: entry.brand,
          creatorUrl: `https://${site}`,
          license: `Official brand documentation / press asset (${site})`,
          licenseUrl: r.url,
          attributionRequired: true,
          width: 0,
          height: 0
        });
      }
    }
  }
  return out;
}

async function searchUnsplash(query) {
  const key = String(process.env.UNSPLASH_ACCESS_KEY || '').trim();
  if (key) {
    const u = `https://api.unsplash.com/search/photos?query=${encodeURIComponent(query)}&per_page=8&orientation=landscape&content_filter=high`;
    const resp = await fetchJson(u, { Authorization: `Client-ID ${key}` });
    if (resp.ok && resp.data && Array.isArray(resp.data.results)) {
      return resp.data.results
        .filter(item => item && item.urls && (item.urls.regular || item.urls.full) && isLandscapeValidDimensions(item.width, item.height))
        .filter(item => !isBlockedDomain(item.urls.raw || item.urls.regular))
        .filter(item => !REJECT_TEXT_RE.test(item.alt_description || item.description || ''))
        .map(item => ({
          sourceProvider: 'unsplash',
          title: stripHtmlAndDashes(item.alt_description || item.description || query),
          originalImageUrl: `${item.urls.raw || item.urls.full}&w=1400&q=85&auto=format`,
          sourcePageUrl: (item.links && item.links.html) || 'https://unsplash.com',
          creator: stripHtmlAndDashes((item.user && item.user.name) || ''),
          creatorUrl: (item.user && item.user.links && item.user.links.html) || '',
          license: 'Unsplash License',
          licenseUrl: 'https://unsplash.com/license',
          attributionRequired: true,
          width: item.width,
          height: item.height
        }));
    }
  }

  // Keyless fallback via SearXNG strictly filtered to free individual Unsplash photos (never /opengraph/ banners or /s/photos/ pages)
  const hits = await searchSearxngImages(`site:unsplash.com ${query}`);
  const out = [];
  for (const r of hits
    .filter(r =>
      getHostname(r.img_src) === 'images.unsplash.com' &&
      r.img_src.includes('/photo-') &&
      !r.img_src.includes('/opengraph/') &&
      getHostname(r.url).endsWith('unsplash.com') &&
      r.url.includes('/photos/') &&
      !r.url.includes('/s/photos/')
    ).slice(0, 6)) {
    let creator = parseCreatorFromSnippet(`${r.title || ''} ${r.content || ''}`, 'unsplash');
    let creatorUrl = r.url;
    if (!creator) {
      const resolved = await resolveCreatorFromWeb(r.url, 'unsplash');
      if (resolved && resolved.creator) {
        creator = resolved.creator;
        creatorUrl = resolved.creatorUrl || r.url;
      }
    }
    out.push({
      sourceProvider: 'unsplash',
      title: stripHtmlAndDashes(r.title || query),
      originalImageUrl: r.img_src,
      sourcePageUrl: r.url,
      creator: stripHtmlAndDashes(creator),
      creatorUrl,
      license: 'Unsplash License',
      licenseUrl: 'https://unsplash.com/license',
      attributionRequired: true,
      width: 0,
      height: 0
    });
  }
  return out;
}

async function searchPexels(query) {
  const key = String(process.env.PEXELS_API_KEY || '').trim();
  if (key) {
    const u = `https://api.pexels.com/v1/search?query=${encodeURIComponent(query)}&per_page=8&orientation=landscape`;
    const resp = await fetchJson(u, { Authorization: key });
    if (resp.ok && resp.data && Array.isArray(resp.data.photos)) {
      return resp.data.photos
        .filter(item => item && item.src && (item.src.large2x || item.src.original) && isLandscapeValidDimensions(item.width, item.height))
        .filter(item => !REJECT_TEXT_RE.test(item.alt || ''))
        .map(item => ({
          sourceProvider: 'pexels',
          title: stripHtmlAndDashes(item.alt || query),
          originalImageUrl: item.src.large2x || item.src.original,
          sourcePageUrl: item.url || 'https://www.pexels.com',
          creator: stripHtmlAndDashes(item.photographer || ''),
          creatorUrl: item.photographer_url || '',
          license: 'Pexels License',
          licenseUrl: 'https://www.pexels.com/license/',
          attributionRequired: true,
          width: item.width,
          height: item.height
        }));
    }
  }

  // Keyless fallback via SearXNG strictly filtered to individual Pexels photo pages (never /search/ pages)
  const hits = await searchSearxngImages(`site:pexels.com ${query}`);
  const out = [];
  for (const r of hits
    .filter(r =>
      getHostname(r.img_src) === 'images.pexels.com' &&
      r.img_src.includes('/photos/') &&
      r.url.includes('/photo/') &&
      !r.url.includes('/search/')
    ).slice(0, 6)) {
    const dlMatch = r.img_src.match(/[?&]dl=pexels-([a-z0-9-]+)-\d+/i);
    let creator = parseCreatorFromSnippet(`${r.title || ''} ${r.content || ''}`, 'pexels')
      || (dlMatch ? dlMatch[1].replace(/-/g, ' ') : '');
    let creatorUrl = r.url;
    if (isGenericCreator(creator)) {
      const resolved = await resolveCreatorFromWeb(r.url, 'pexels');
      if (resolved && resolved.creator) {
        creator = resolved.creator;
        creatorUrl = resolved.creatorUrl || r.url;
      }
    }
    const cleanImg = r.img_src.replace(/([?&])w=\d+/i, '$1w=1400');
    out.push({
      sourceProvider: 'pexels',
      title: stripHtmlAndDashes(r.title || query),
      originalImageUrl: cleanImg,
      sourcePageUrl: r.url,
      creator: stripHtmlAndDashes(creator),
      creatorUrl,
      license: 'Pexels License',
      licenseUrl: 'https://www.pexels.com/license/',
      attributionRequired: true,
      width: 0,
      height: 0
    });
  }
  return out;
}

async function searchWikimedia(query) {
  const params = new URLSearchParams({
    action: 'query',
    generator: 'search',
    gsrnamespace: '6',
    gsrsearch: `${query} filetype:bitmap`,
    gsrlimit: '10',
    prop: 'imageinfo',
    iiprop: 'url|size|mime|extmetadata',
    format: 'json'
  });
  const resp = await fetchJson(`https://commons.wikimedia.org/w/api.php?${params.toString()}`);
  if (!resp.ok || !resp.data || !resp.data.query || !resp.data.query.pages) return [];

  const out = [];
  for (const page of Object.values(resp.data.query.pages)) {
    const info = (page.imageinfo && page.imageinfo[0]) || null;
    if (!info || !info.url || !info.descriptionurl) continue;
    const mime = String(info.mime || '').toLowerCase();
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(mime)) continue;
    if (!isLandscapeValidDimensions(info.width, info.height)) continue;
    const title = stripHtmlAndDashes(page.title || '');
    if (REJECT_TEXT_RE.test(title) || /minetest|texture/i.test(title)) continue;
    const lic = parseWikimediaLicense(info.extmetadata);
    if (!lic) continue;
    const artist = stripHtmlAndDashes((info.extmetadata && info.extmetadata.Artist && info.extmetadata.Artist.value) || '') || 'Wikimedia Commons Contributor';
    out.push({
      sourceProvider: 'wikimedia-commons',
      title,
      originalImageUrl: info.url,
      sourcePageUrl: info.descriptionurl,
      creator: artist.slice(0, 70),
      creatorUrl: info.descriptionurl,
      license: lic.license,
      licenseUrl: lic.licenseUrl,
      attributionRequired: lic.attributionRequired,
      width: info.width,
      height: info.height
    });
  }
  return out;
}

function checkImageMagicBytes(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 16) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return 'image/png';
  if (buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') return 'image/webp';
  return null;
}

function probeRawDimensions(ffmpegBin, rawPath) {
  const ffprobeBin = ffmpegBin === 'ffmpeg' ? 'ffprobe' : path.join(path.dirname(ffmpegBin), 'ffprobe');
  try {
    const out = execFileSync(ffprobeBin, [
      '-v', 'error', '-select_streams', 'v:0',
      '-show_entries', 'stream=width,height', '-of', 'json', rawPath
    ], { encoding: 'utf8', timeout: 10000 });
    const st = (JSON.parse(out).streams || [])[0];
    if (st && st.width && st.height) return { width: Number(st.width), height: Number(st.height) };
  } catch (_) {}
  return null;
}

async function downloadAndOptimizeCandidate({ slug, id, candidate, ffmpegBin, overwrite }) {
  if (isBlockedDomain(candidate.originalImageUrl) || isBlockedDomain(candidate.sourcePageUrl)) {
    return { ok: false, reason: 'Blocked domain' };
  }
  if (!isApprovedLicense(candidate.license)) {
    return { ok: false, reason: `Unapproved license (${candidate.license})` };
  }
  if (isGenericCreator(candidate.creator)) {
    return { ok: false, reason: `Unverified or generic creator attribution (${candidate.creator || 'missing'})` };
  }

  fs.mkdirSync(OUT_DIR, { recursive: true });
  const outFull = path.join(OUT_DIR, `${slug}-${id}.webp`);
  const out720 = path.join(OUT_DIR, `${slug}-${id}-720.webp`);
  if (!overwrite && (fs.existsSync(outFull) || fs.existsSync(out720))) {
    throw new Error(`Refusing to overwrite existing image public/assets/images/blog/${slug}-${id}.webp without --overwrite.`);
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20000);
  let res, buf;
  try {
    res = await fetch(candidate.originalImageUrl, {
      signal: controller.signal,
      redirect: 'follow',
      headers: { 'User-Agent': USER_AGENT, Accept: 'image/webp,image/png,image/jpeg,*/*' }
    });
    if (res.status !== 200) return { ok: false, reason: `HTTP ${res.status}` };
    const ct = String(res.headers.get('content-type') || '').toLowerCase().split(';')[0].trim();
    buf = Buffer.from(await res.arrayBuffer());
    if (buf.length < 6000 || buf.length > 15 * 1024 * 1024) {
      return { ok: false, reason: `Out-of-range file size (${buf.length} bytes)` };
    }
    const magic = checkImageMagicBytes(buf);
    if (!magic || (ct && !ct.startsWith('image/'))) {
      return { ok: false, reason: `Non-image response (ct=${ct}, magic=${magic})` };
    }
  } catch (err) {
    return { ok: false, reason: `Fetch error: ${err.message}` };
  } finally {
    clearTimeout(timer);
  }

  const magicMime = checkImageMagicBytes(buf);
  const ext = magicMime === 'image/png' ? '.png' : magicMime === 'image/webp' ? '.webp' : '.jpg';
  const tmpRaw = path.join(os.tmpdir(), `kawaki-dl-${slug}-${id}-${Date.now()}${ext}`);

  try {
    fs.writeFileSync(tmpRaw, buf);
    const rawDims = probeRawDimensions(ffmpegBin, tmpRaw);
    if (rawDims && !isLandscapeValidDimensions(rawDims.width, rawDims.height)) {
      return { ok: false, reason: `Source dimensions rejected (${rawDims.width}x${rawDims.height})` };
    }

    let qFull = 82;
    for (let pass = 0; pass < 2; pass++) {
      execFileSync(ffmpegBin, [
        '-v', 'error', '-y', '-i', tmpRaw,
        '-vf', "scale='min(1280,iw)':-2",
        '-c:v', 'libwebp', '-quality', String(qFull),
        outFull
      ]);
      if (fs.statSync(outFull).size <= 320 * 1024) break;
      qFull = 68;
    }

    execFileSync(ffmpegBin, [
      '-v', 'error', '-y', '-i', tmpRaw,
      '-vf', "scale='min(720,iw)':-2",
      '-c:v', 'libwebp', '-quality', '80',
      out720
    ]);

    const fullDims = getWebpDimensions(outFull);
    const respDims = getWebpDimensions(out720);
    if (!fullDims || !respDims || !isLandscapeValidDimensions(fullDims.width, fullDims.height)) {
      if (fs.existsSync(outFull)) fs.unlinkSync(outFull);
      if (fs.existsSync(out720)) fs.unlinkSync(out720);
      return { ok: false, reason: `Optimized output invalid or too small (${fullDims ? `${fullDims.width}x${fullDims.height}` : 'none'})` };
    }

    const fullBytes = fs.statSync(outFull).size;
    const respBytes = fs.statSync(out720).size;
    if (fullBytes > 350 * 1024) {
      if (fs.existsSync(outFull)) fs.unlinkSync(outFull);
      if (fs.existsSync(out720)) fs.unlinkSync(out720);
      return { ok: false, reason: `WebP exceeds 350KB (${Math.round(fullBytes / 1024)}KB)` };
    }

    return {
      ok: true,
      httpStatus: 200,
      originalMimeType: magicMime,
      mimeType: 'image/webp',
      localPath: `/assets/images/blog/${slug}-${id}.webp`,
      responsivePath: `/assets/images/blog/${slug}-${id}-720.webp`,
      dimensions: fullDims,
      responsiveDimensions: respDims,
      bytes: fullBytes,
      responsiveBytes: respBytes
    };
  } catch (err) {
    if (fs.existsSync(outFull)) fs.unlinkSync(outFull);
    if (fs.existsSync(out720)) fs.unlinkSync(out720);
    return { ok: false, reason: `ffmpeg conversion error: ${err.message}` };
  } finally {
    if (fs.existsSync(tmpRaw)) fs.unlinkSync(tmpRaw);
  }
}

function formatAttributionText(candidate) {
  const providerLabel = candidate.sourceProvider === 'wikimedia-commons'
    ? 'Wikimedia Commons'
    : candidate.sourceProvider === 'official-brand-docs' || candidate.sourceProvider === 'official-trend-source'
      ? candidate.creator
      : candidate.sourceProvider === 'unsplash'
        ? 'Unsplash'
        : candidate.sourceProvider === 'pexels'
          ? 'Pexels'
          : candidate.sourceProvider;
  if (candidate.sourceProvider === 'unsplash' || candidate.sourceProvider === 'pexels') {
    return stripHtmlAndDashes(`Photo by ${candidate.creator} on ${providerLabel} (${candidate.license})`);
  }
  return stripHtmlAndDashes(`Image source: ${candidate.creator} (${candidate.license}, ${providerLabel})`);
}

function buildFigureHtml(entry) {
  const altClean = escapeHtml(stripHtmlAndDashes(entry.alt || entry.title || 'Supporting engineering visual'));
  const captionText = stripHtmlAndDashes(entry.caption || '');
  const safeUrl = escapeHtml(entry.sourcePageUrl || '');
  const safeCreatorUrl = escapeHtml(entry.creatorUrl || entry.sourcePageUrl || '');
  const safeCreator = escapeHtml(entry.creator || '');
  const safeProvider = escapeHtml(
    entry.sourceProvider === 'wikimedia-commons'
      ? 'Wikimedia Commons'
      : entry.sourceProvider === 'official-brand-docs' || entry.sourceProvider === 'official-trend-source'
        ? 'Official Source'
        : entry.sourceProvider === 'unsplash'
          ? 'Unsplash'
          : entry.sourceProvider === 'pexels'
            ? 'Pexels'
            : entry.sourceProvider
  );
  const safeLic = escapeHtml(entry.license || '');
  let attrHtml = `${escapeHtml(entry.attributionText || '')}.`;
  if (safeUrl && safeCreator) {
    attrHtml = (entry.sourceProvider === 'unsplash' || entry.sourceProvider === 'pexels')
      ? `Photo by <a href="${safeCreatorUrl}" target="_blank" rel="noopener noreferrer">${safeCreator}</a> on <a href="${safeUrl}" target="_blank" rel="noopener noreferrer">${safeProvider}</a> (${safeLic}).`
      : `Source: ${safeCreator} via <a href="${safeUrl}" target="_blank" rel="noopener noreferrer">${safeProvider}</a> (${safeLic}).`;
  }
  const fullCaption = captionText ? `${escapeHtml(captionText.replace(/\.$/, ''))}. ${attrHtml}` : attrHtml;
  const src720 = escapeHtml(entry.responsivePath);
  const srcFull = escapeHtml(entry.localPath);

  return [
    '<figure>',
    `  <img src="${srcFull}" srcset="${src720} ${entry.responsiveDimensions.width}w, ${srcFull} ${entry.dimensions.width}w" sizes="(max-width: 760px) 100vw, 760px" alt="${altClean}" width="${entry.dimensions.width}" height="${entry.dimensions.height}" loading="lazy" decoding="async" />`,
    `  <figcaption>${fullCaption}</figcaption>`,
    '</figure>'
  ].join('\n');
}

async function searchAllProviders(query, options = {}) {
  const cleaned = stripHtmlAndDashes(query);
  if (!cleaned) return [];
  const results = [];
  if (Array.isArray(options.trendSourceAssets) && options.trendSourceAssets.length > 0) {
    results.push(...options.trendSourceAssets);
  }
  results.push(...(await searchOfficialBrandAssets(cleaned, options.topicContext || '')));
  results.push(...(await searchUnsplash(cleaned)));
  results.push(...(await searchPexels(cleaned)));
  results.push(...(await searchWikimedia(cleaned)));
  return results;
}

async function sourceInternetImagesForDraft({
  slug,
  imageQueries = [],
  officialImages = [],
  trendSampleUrls = [],
  topicContext = '',
  overwrite = false
}) {
  if (!slug) throw new Error('sourceInternetImagesForDraft requires a slug.');
  if (!overwrite && getProtectedSlugs().has(slug)) {
    throw new Error(`Refusing to overwrite image assets for published slug "${slug}" without --overwrite.`);
  }
  const ffmpegBin = resolveFfmpegBinary();
  if (!ffmpegBin) throw new Error('ffmpeg binary not found; cannot optimize internet images.');

  const trendSourceAssets = await extractTrendSourceAssets(trendSampleUrls);
  const seenUrls = new Set();
  const entries = [];
  const slotsById = {};

  // 1. Process explicit official documentation / press slots first if provided
  for (let i = 0; i < officialImages.length; i++) {
    const slot = officialImages[i] || {};
    const id = normalizeId(slot.id, i);
    const cand = {
      sourceProvider: 'official-brand-docs',
      title: stripHtmlAndDashes(slot.alt || slot.title || ''),
      originalImageUrl: slot.directUrl || slot.originalImageUrl || '',
      sourcePageUrl: slot.sourcePageUrl || '',
      creator: stripHtmlAndDashes(slot.creator || 'Official Documentation'),
      creatorUrl: slot.creatorUrl || slot.sourcePageUrl || '',
      license: slot.license || 'Official brand documentation asset',
      licenseUrl: slot.licenseUrl || slot.sourcePageUrl || '',
      attributionRequired: slot.attributionRequired !== false
    };
    const dl = await downloadAndOptimizeCandidate({ slug, id, candidate: cand, ffmpegBin, overwrite });
    if (dl.ok) {
      seenUrls.add(cand.originalImageUrl);
      const entry = {
        id,
        role: 'inline-internet',
        status: 'verified',
        articleSlug: slug,
        sectionHeading: stripHtmlAndDashes(slot.sectionHeading || ''),
        query: 'official-asset',
        alt: stripHtmlAndDashes(slot.alt || cand.title),
        caption: stripHtmlAndDashes(slot.caption || ''),
        ...cand,
        attributionText: formatAttributionText(cand),
        downloadedAt: new Date().toISOString(),
        ...dl,
        verifiedAt: new Date().toISOString()
      };
      entries.push(entry);
      slotsById[id] = entry;
    } else {
      entries.push({ id, role: 'skipped', status: 'skipped', query: cand.originalImageUrl, reason: dl.reason });
    }
  }

  // 2. Search official brand docs + SearXNG CC (Unsplash/Pexels/Wikimedia) for each imageQueries slot
  for (let i = 0; i < imageQueries.length; i++) {
    const slot = imageQueries[i] || {};
    const id = normalizeId(slot.id, i);
    if (slotsById[id]) continue;

    const queriesToTry = [slot.query, slot.fallbackQuery].filter(Boolean);
    let resolvedEntry = null;
    const attempts = [];

    for (const q of queriesToTry) {
      const candidates = await searchAllProviders(q, {
        trendSourceAssets: i === 0 ? trendSourceAssets : [],
        topicContext
      });
      for (const cand of candidates) {
        if (!cand.originalImageUrl || seenUrls.has(cand.originalImageUrl)) continue;
        const dl = await downloadAndOptimizeCandidate({ slug, id, candidate: cand, ffmpegBin, overwrite });
        if (dl.ok) {
          seenUrls.add(cand.originalImageUrl);
          resolvedEntry = {
            id,
            role: 'inline-internet',
            status: 'verified',
            articleSlug: slug,
            sectionHeading: stripHtmlAndDashes(slot.sectionHeading || ''),
            query: q,
            alt: stripHtmlAndDashes(slot.alt || cand.title),
            caption: stripHtmlAndDashes(slot.caption || ''),
            sourceProvider: cand.sourceProvider,
            originalImageUrl: cand.originalImageUrl,
            sourcePageUrl: cand.sourcePageUrl,
            creator: cand.creator,
            creatorUrl: cand.creatorUrl,
            license: cand.license,
            licenseUrl: cand.licenseUrl,
            attributionRequired: cand.attributionRequired,
            attributionText: formatAttributionText(cand),
            httpStatus: dl.httpStatus,
            originalMimeType: dl.originalMimeType,
            mimeType: dl.mimeType,
            localPath: dl.localPath,
            responsivePath: dl.responsivePath,
            dimensions: dl.dimensions,
            responsiveDimensions: dl.responsiveDimensions,
            bytes: dl.bytes,
            responsiveBytes: dl.responsiveBytes,
            downloadedAt: new Date().toISOString(),
            verifiedAt: new Date().toISOString()
          };
          break;
        }
        attempts.push({ url: cand.originalImageUrl, provider: cand.sourceProvider, reason: dl.reason });
      }
      if (resolvedEntry) break;
    }

    if (resolvedEntry) {
      entries.push(resolvedEntry);
      slotsById[id] = resolvedEntry;
    } else {
      entries.push({
        id,
        role: 'skipped',
        status: 'skipped',
        sectionHeading: stripHtmlAndDashes(slot.sectionHeading || ''),
        query: slot.query,
        reason: 'No legally reusable official-brand, Unsplash/Pexels, or Wikimedia Commons image found; omitted cleanly.',
        attempts: attempts.slice(0, 5),
        verifiedAt: new Date().toISOString()
      });
    }
  }

  const sourced = entries.filter(e => e.role === 'inline-internet');
  const skipped = entries.filter(e => e.role === 'skipped');
  return { sourced, skipped, entries, slotsById };
}

function injectImagesIntoMarkdown(markdownBody, slotsById) {
  let body = String(markdownBody || '');
  const usedIds = new Set();

  body = body.replace(/<!--\s*IMAGE_SLOT:\s*([a-z0-9-]+)\s*-->/gi, (match, rawId) => {
    const id = normalizeId(rawId);
    const entry = slotsById[id];
    if (!entry) return '';
    usedIds.add(id);
    return `\n\n${buildFigureHtml(entry)}\n\n`;
  });

  for (const [id, entry] of Object.entries(slotsById)) {
    if (usedIds.has(id) || !entry || entry.role !== 'inline-internet') continue;
    const figureHtml = `\n\n${buildFigureHtml(entry)}\n\n`;
    const h2List = [...body.matchAll(/\n##\s+([^\n]+)/g)];
    let inserted = false;
    if (entry.sectionHeading) {
      const targetWord = entry.sectionHeading.replace(/^#+\s*/, '').toLowerCase().split(/\s+/)[0];
      const targetMatch = h2List.find(m => m[1].toLowerCase().includes(targetWord) && !/faq|frequently|conclusion/i.test(m[1]));
      if (targetMatch) {
        const afterH2 = targetMatch.index + targetMatch[0].length;
        body = body.slice(0, afterH2) + figureHtml + body.slice(afterH2);
        inserted = true;
      }
    }
    if (!inserted) {
      const candidateH2 = h2List.find(m => !/faq|frequently|conclusion/i.test(m[1]));
      if (candidateH2) {
        const afterH2 = candidateH2.index + candidateH2[0].length;
        body = body.slice(0, afterH2) + figureHtml + body.slice(afterH2);
      }
    }
    usedIds.add(id);
  }

  return body.replace(/\n{3,}/g, '\n\n').trim();
}

function writeImageManifest({
  slug,
  coverOut,
  inlineImages = null,
  inlineEntries = null,
  technicalDiagrams = null,
  diagramEntries = null,
  skippedSlots = [],
  extraReportPath = null,
  extraCopyPath = null
}) {
  fs.mkdirSync(MANIFEST_DIR, { recursive: true });
  const manifestPath = path.join(MANIFEST_DIR, `${slug}.json`);
  const allInline = inlineImages || inlineEntries || [];
  const verifiedInline = allInline.filter(x => x && x.role !== 'skipped');
  const mergedSkipped = skippedSlots.length ? skippedSlots : allInline.filter(x => x && x.role === 'skipped');
  const techList = technicalDiagrams || diagramEntries || [];

  const manifest = {
    schemaVersion: 1,
    slug,
    generatedAt: new Date().toISOString(),
    cover: {
      role: 'cover-thumbnail',
      sourceProvider: 'local-template',
      template: 'templates/blog-cover/cover.html',
      featuredImage: coverOut ? coverOut.featuredImage : `/assets/images/blog/${slug}-cover.jpg`,
      files: coverOut ? coverOut.files : []
    },
    inlineImages: verifiedInline,
    skippedSlots: mergedSkipped,
    technicalDiagrams: techList.map(d => ({
      id: d.id,
      role: 'technical-diagram',
      localPath: d.path,
      bytes: d.bytes,
      dimensions: d.dimensions,
      alt: d.alt,
      caption: d.caption
    }))
  };
  const jsonText = JSON.stringify(manifest, null, 2) + '\n';
  fs.writeFileSync(manifestPath, jsonText, 'utf8');
  const copyTarget = extraReportPath || extraCopyPath;
  if (copyTarget) {
    fs.mkdirSync(path.dirname(copyTarget), { recursive: true });
    fs.writeFileSync(copyTarget, jsonText, 'utf8');
  }
  return {
    manifestPath: path.relative(ROOT, manifestPath).replace(/\\/g, '/'),
    manifest
  };
}

function checkImageProviders() {
  return {
    ffmpegBin: resolveFfmpegBinary(),
    searxngUrl: resolveSearxngBaseUrl(),
    providers: {
      officialBrandAndTrendSources: Boolean(resolveSearxngBaseUrl()),
      unsplash: Boolean(process.env.UNSPLASH_ACCESS_KEY) || Boolean(resolveSearxngBaseUrl()),
      pexels: Boolean(process.env.PEXELS_API_KEY) || Boolean(resolveSearxngBaseUrl()),
      wikimediaCommons: true,
      openverse: false
    }
  };
}

if (require.main === module) {
  const argv = process.argv.slice(2);
  if (argv.includes('--check')) {
    const st = checkImageProviders();
    console.log(JSON.stringify({ ok: Boolean(st.ffmpegBin), ...st }, null, 2));
    process.exit(st.ffmpegBin ? 0 : 1);
  }
  const arg = k => {
    const i = argv.indexOf(`--${k}`);
    return i > -1 ? argv[i + 1] : null;
  };
  const q = arg('query');
  if (q) {
    searchAllProviders(q, { topicContext: arg('topic') || q }).then(res => {
      console.log(JSON.stringify({ count: res.length, sample: res.slice(0, 8) }, null, 2));
    });
  } else {
    console.error('Usage: node scripts/trend-seo/source-images.js --check | --query "<search>" [--topic "<context>"]');
    process.exit(1);
  }
}

module.exports = {
  sourceInternetImagesForDraft,
  injectImagesIntoMarkdown,
  writeImageManifest,
  buildFigureHtml,
  buildInlineFigureHtml: buildFigureHtml,
  isApprovedLicense,
  isBlockedDomain,
  checkImageProviders,
  searchAllProviders,
  searchOfficialBrandAssets,
  searchUnsplash,
  searchPexels,
  searchWikimedia,
  parseWikimediaLicense,
  resolveSearxngBaseUrl,
  isGenericCreator,
  downloadAndOptimizeCandidate
};
