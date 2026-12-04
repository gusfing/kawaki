#!/usr/bin/env node
/**
 * Kawaki Studios - Deterministic Blog Cover & In-Article Diagram Generator
 *
 * Uses local headless Chromium (playwright's cached chrome-headless-shell / Chrome / CHROME_BIN)
 * and ffmpeg (on PATH or ms-playwright cache) without adding npm dependencies or using AI stock renders.
 *
 * Produces:
 *   1. Cover image from templates/blog-cover/cover.html:
 *        public/assets/images/blog/<slug>-cover.jpg        (1376x768)
 *        public/assets/images/blog/<slug>-cover.webp       (1376x768)
 *        public/assets/images/blog/<slug>-cover-720.webp   (720x402)
 *   2. Supporting in-article SVG/HTML technical diagrams in the Kawaki palette:
 *        public/assets/images/blog/<slug>-<id>.webp        (1280x720 or custom size)
 *
 * Fails non-zero if browser screenshot or ffmpeg conversion is unavailable; never substitutes stock images.
 * Refuses overwriting existing published article images unless --overwrite is passed.
 */

const fs = require('fs');
const path = require('path');
const os = require('os');
const { execFileSync, spawnSync } = require('child_process');
const { pathToFileURL } = require('url');

const ROOT = path.resolve(__dirname, '..', '..');
const OUT_DIR = path.join(ROOT, 'public', 'assets', 'images', 'blog');
const COVER_TEMPLATE = path.join(ROOT, 'templates', 'blog-cover', 'cover.html');
const FONTS_DIR = path.join(ROOT, 'public', 'assets', 'fonts');
const PUBLISHED_JSON = path.join(ROOT, 'data', 'all-published-articles.json');

function resolveChromiumBinary() {
  const candidates = [process.env.CHROME_BIN].filter(Boolean);
  const msPwRoots = [
    process.env.PLAYWRIGHT_BROWSERS_PATH,
    path.join(os.homedir(), 'AppData', 'Local', 'ms-playwright'),
    path.join(os.homedir(), '.cache', 'ms-playwright')
  ].filter(Boolean);
  for (const msPwDir of msPwRoots) {
    if (!fs.existsSync(msPwDir)) continue;
    for (const entry of fs.readdirSync(msPwDir).sort().reverse()) {
      if (entry.startsWith('chromium_headless_shell-')) {
        candidates.push(path.join(msPwDir, entry, 'chrome-headless-shell-win64', 'chrome-headless-shell.exe'));
        candidates.push(path.join(msPwDir, entry, 'chrome-headless-shell-linux64', 'chrome-headless-shell'));
        candidates.push(path.join(msPwDir, entry, 'chrome-headless-shell-linux', 'chrome-headless-shell'));
      }
      if (entry.startsWith('chromium-')) {
        candidates.push(path.join(msPwDir, entry, 'chrome-win64', 'chrome.exe'));
        candidates.push(path.join(msPwDir, entry, 'chrome-linux64', 'chrome'));
        candidates.push(path.join(msPwDir, entry, 'chrome-linux', 'chrome'));
      }
    }
  }
  if (process.platform === 'win32') {
    candidates.push(
      'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
      'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
    );
  } else {
    candidates.push('/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/snap/bin/chromium');
  }

  for (const bin of candidates) {
    if (bin && fs.existsSync(bin)) return bin;
  }
  return null;
}

function resolveFfmpegBinary() {
  const direct = spawnSync('ffmpeg', ['-version'], { encoding: 'utf8' });
  if (direct.status === 0) return 'ffmpeg';

  const msPwDir = path.join(os.homedir(), 'AppData', 'Local', 'ms-playwright');
  if (fs.existsSync(msPwDir)) {
    for (const entry of fs.readdirSync(msPwDir).sort().reverse()) {
      if (entry.startsWith('ffmpeg-')) {
        const winBin = path.join(msPwDir, entry, 'ffmpeg-win64.exe');
        if (fs.existsSync(winBin)) return winBin;
      }
    }
  }
  return null;
}

function getProtectedSlugs() {
  const set = new Set();
  if (fs.existsSync(PUBLISHED_JSON)) {
    try {
      const list = JSON.parse(fs.readFileSync(PUBLISHED_JSON, 'utf8'));
      for (const a of list) if (a.slug) set.add(a.slug);
    } catch (e) {
      // ignore
    }
  }
  const blogDir = path.join(ROOT, 'public', 'blog');
  if (fs.existsSync(blogDir)) {
    for (const f of fs.readdirSync(blogDir).filter(x => x.endsWith('.html'))) {
      set.add(path.basename(f, '.html'));
    }
  }
  return set;
}

function getWebpDimensions(filePath) {
  const buf = fs.readFileSync(filePath);
  if (buf.length < 30 || buf.toString('ascii', 0, 4) !== 'RIFF' || buf.toString('ascii', 8, 12) !== 'WEBP') {
    return null;
  }
  const chunk = buf.toString('ascii', 12, 16);
  if (chunk === 'VP8X' && buf.length >= 30) {
    const w = 1 + (buf[24] | (buf[25] << 8) | (buf[26] << 16));
    const h = 1 + (buf[27] | (buf[28] << 8) | (buf[29] << 16));
    return { width: w, height: h };
  }
  if (chunk === 'VP8 ' && buf.length >= 30) {
    const w = buf.readUInt16LE(26) & 0x3fff;
    const h = buf.readUInt16LE(28) & 0x3fff;
    return { width: w, height: h };
  }
  if (chunk === 'VP8L' && buf.length >= 25) {
    const b0 = buf[21], b1 = buf[22], b2 = buf[23], b3 = buf[24];
    const bits = b0 | (b1 << 8) | (b2 << 16) | (b3 << 24);
    return { width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 };
  }
  return null;
}

function renderHtmlScreenshot(chromeBin, htmlFile, urlQuery, outPng, width, height) {
  const targetUrl = pathToFileURL(htmlFile).href + (urlQuery ? `?${urlQuery}` : '');
  const tmpProfile = fs.mkdtempSync(path.join(os.tmpdir(), 'kawaki-render-'));
  try {
    const args = [
      '--headless=new',
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--disable-gpu',
      '--hide-scrollbars',
      `--user-data-dir=${tmpProfile}`,
      '--no-first-run',
      `--window-size=${width},${height}`,
      '--virtual-time-budget=3000',
      `--screenshot=${outPng}`,
      targetUrl
    ];
    execFileSync(chromeBin, args, { stdio: 'pipe', timeout: 30000 });
    if (!fs.existsSync(outPng) || fs.statSync(outPng).size < 1000) {
      throw new Error(`Screenshot output missing or empty at ${outPng}`);
    }
  } finally {
    try {
      fs.rmSync(tmpProfile, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
    } catch (e) {
      // ignore transient Windows file lock on Chromium temp profile cleanup
    }
  }
}

function buildDiagramHtmlDocument(spec) {
  const width = spec.width || 1280;
  const height = spec.height || 720;
  const fontDisplay = pathToFileURL(path.join(FONTS_DIR, 'bricolage-display.woff2')).href;
  const fontText = pathToFileURL(path.join(FONTS_DIR, 'bricolage-text.woff2')).href;
  const fontMono = pathToFileURL(path.join(FONTS_DIR, 'geist-mono-400_600-normal.woff2')).href;

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<style>
  @font-face { font-family: 'Bricolage'; src: url('${fontDisplay}') format('woff2'); font-weight: 640 800; font-stretch: 75% 92%; }
  @font-face { font-family: 'Bricolage'; src: url('${fontText}') format('woff2'); font-weight: 400 639; font-stretch: 88% 100%; }
  @font-face { font-family: 'Geist Mono'; src: url('${fontMono}') format('woff2'); font-weight: 400 600; }
  :root {
    --indigo: #23003F;
    --raised: #2E0B4F;
    --deep: #18002C;
    --yellow: #FFFDB4;
    --lilac: #BCACCE;
    --red: #F94500;
    --line: rgba(188, 172, 206, 0.24);
  }
  * { box-sizing: border-box; }
  html, body {
    margin: 0; padding: 0;
    width: ${width}px; height: ${height}px;
    background: var(--indigo); color: var(--yellow);
    font-family: 'Bricolage', system-ui, sans-serif;
    overflow: hidden;
  }
  .canvas {
    position: relative; width: 100%; height: 100%; padding: 48px 56px;
    display: flex; flex-direction: column; justify-content: space-between;
    background-image:
      linear-gradient(to right, rgba(188, 172, 206, 0.05) 1px, transparent 1px),
      linear-gradient(to bottom, rgba(188, 172, 206, 0.05) 1px, transparent 1px);
    background-size: 40px 40px;
  }
  .head { display: flex; justify-content: space-between; align-items: baseline; border-bottom: 1px solid var(--line); padding-bottom: 18px; }
  .kicker { font: 500 13px/1 'Geist Mono', monospace; letter-spacing: 0.08em; text-transform: uppercase; color: var(--red); margin: 0 0 8px; }
  .title { font: 760 34px/1.08 'Bricolage', sans-serif; letter-spacing: -0.025em; font-stretch: 84%; margin: 0; color: var(--yellow); }
  .tag { font: 500 12px/1 'Geist Mono', monospace; letter-spacing: 0.07em; text-transform: uppercase; color: var(--lilac); }
  .body { flex: 1; display: flex; align-items: center; justify-content: center; padding: 20px 0; }
  .foot { display: flex; justify-content: space-between; border-top: 1px solid var(--line); padding-top: 14px; font: 500 12px/1 'Geist Mono', monospace; color: var(--lilac); letter-spacing: 0.06em; text-transform: uppercase; }
  ${spec.extraCss || ''}
</style>
</head>
<body>
  <div class="canvas">
    <div class="head">
      <div>
        <p class="kicker">${spec.kicker || 'ARCHITECTURE SPEC'}</p>
        <h1 class="title">${spec.title}</h1>
      </div>
      <span class="tag">${spec.tag || 'KAWAKI STUDIOS'}</span>
    </div>
    <div class="body">
      ${spec.bodyHtml}
    </div>
    <div class="foot">
      <span>${spec.footerLeft || 'KAWAKI.CO.IN // ENGINEERING GUIDE'}</span>
      <span>${spec.footerRight || ''}</span>
    </div>
  </div>
</body>
</html>`;
}

function generateCover({ slug, title, topic, words, overwrite = false }) {
  if (!slug || !title) throw new Error('generateCover requires slug and title.');
  if (!overwrite && getProtectedSlugs().has(slug)) {
    throw new Error(`Refusing to overwrite image for published slug "${slug}" without --overwrite.`);
  }
  const chromeBin = resolveChromiumBinary();
  if (!chromeBin) throw new Error('Headless Chromium binary not found (set CHROME_BIN or install Chromium).');
  const ffmpegBin = resolveFfmpegBinary();
  if (!ffmpegBin) throw new Error('ffmpeg binary not found on PATH or ms-playwright cache.');

  fs.mkdirSync(OUT_DIR, { recursive: true });
  const tmpPng = path.join(os.tmpdir(), `${slug}-cover-${Date.now()}.png`);
  const outJpg = path.join(OUT_DIR, `${slug}-cover.jpg`);
  const outWebp = path.join(OUT_DIR, `${slug}-cover.webp`);
  const out720 = path.join(OUT_DIR, `${slug}-cover-720.webp`);
  if (!overwrite && [outJpg, outWebp, out720].some(p => fs.existsSync(p))) {
    throw new Error(`Refusing to overwrite existing cover image(s) for "${slug}" without --overwrite.`);
  }

  const params = new URLSearchParams({
    t: title,
    k: topic || 'Engineering',
    s: slug,
    w: words || 'Architecture|Real builds|cut:Hype|cut:Bloat'
  });

  try {
    renderHtmlScreenshot(chromeBin, COVER_TEMPLATE, params.toString(), tmpPng, 1376, 768);
    execFileSync(ffmpegBin, ['-v', 'error', '-y', '-i', tmpPng, '-q:v', '2', outJpg]);
    execFileSync(ffmpegBin, ['-v', 'error', '-y', '-i', outJpg, '-c:v', 'libwebp', '-quality', '84', outWebp]);
    execFileSync(ffmpegBin, ['-v', 'error', '-y', '-i', outJpg, '-vf', 'scale=720:-2', '-c:v', 'libwebp', '-quality', '82', out720]);
  } finally {
    if (fs.existsSync(tmpPng)) fs.unlinkSync(tmpPng);
  }

  return {
    featuredImage: `/assets/images/blog/${slug}-cover.jpg`,
    files: [
      { path: `/assets/images/blog/${slug}-cover.jpg`, bytes: fs.statSync(outJpg).size, dimensions: { width: 1376, height: 768 } },
      { path: `/assets/images/blog/${slug}-cover.webp`, bytes: fs.statSync(outWebp).size, dimensions: getWebpDimensions(outWebp) },
      { path: `/assets/images/blog/${slug}-cover-720.webp`, bytes: fs.statSync(out720).size, dimensions: getWebpDimensions(out720) }
    ]
  };
}

function generateDiagrams({ slug, diagrams = [], overwrite = false }) {
  if (!slug || !Array.isArray(diagrams) || diagrams.length === 0) return [];
  if (!overwrite && getProtectedSlugs().has(slug)) {
    throw new Error(`Refusing to overwrite diagrams for published slug "${slug}" without --overwrite.`);
  }
  const chromeBin = resolveChromiumBinary();
  if (!chromeBin) throw new Error('Headless Chromium binary not found (set CHROME_BIN).');
  const ffmpegBin = resolveFfmpegBinary();
  if (!ffmpegBin) throw new Error('ffmpeg binary not found.');

  fs.mkdirSync(OUT_DIR, { recursive: true });
  const results = [];

  for (const spec of diagrams) {
    const id = spec.id;
    const width = spec.width || 1280;
    const height = spec.height || 720;
    const outWebp = path.join(OUT_DIR, `${slug}-${id}.webp`);
    if (!overwrite && fs.existsSync(outWebp)) {
      throw new Error(`Refusing to overwrite existing diagram "${path.basename(outWebp)}" without --overwrite.`);
    }
    const tmpHtml = path.join(os.tmpdir(), `${slug}-${id}-${Date.now()}.html`);
    const tmpPng = path.join(os.tmpdir(), `${slug}-${id}-${Date.now()}.png`);

    try {
      fs.writeFileSync(tmpHtml, buildDiagramHtmlDocument({ ...spec, width, height }), 'utf8');
      renderHtmlScreenshot(chromeBin, tmpHtml, '', tmpPng, width, height);
      execFileSync(ffmpegBin, ['-v', 'error', '-y', '-i', tmpPng, '-c:v', 'libwebp', '-quality', '88', outWebp]);
      const dims = getWebpDimensions(outWebp);
      results.push({
        id,
        path: `/assets/images/blog/${slug}-${id}.webp`,
        bytes: fs.statSync(outWebp).size,
        dimensions: dims || { width, height },
        alt: spec.alt || spec.title,
        caption: spec.caption || '',
        placementSection: spec.placementSection || ''
      });
    } finally {
      if (fs.existsSync(tmpHtml)) fs.unlinkSync(tmpHtml);
      if (fs.existsSync(tmpPng)) fs.unlinkSync(tmpPng);
    }
  }
  return results;
}

function parseCliArgs(argv) {
  const arg = k => {
    const i = argv.indexOf(`--${k}`);
    return i > -1 ? argv[i + 1] : null;
  };
  return {
    slug: arg('slug'),
    title: arg('title'),
    topic: arg('topic'),
    words: arg('words'),
    specPath: arg('spec'),
    overwrite: argv.includes('--overwrite'),
    checkOnly: argv.includes('--check')
  };
}

if (require.main === module) {
  try {
    const args = parseCliArgs(process.argv.slice(2));
    if (args.checkOnly) {
      const chromeBin = resolveChromiumBinary();
      const ffmpegBin = resolveFfmpegBinary();
      console.log(JSON.stringify({ ok: Boolean(chromeBin && ffmpegBin), chromeBin, ffmpegBin }, null, 2));
      process.exit(chromeBin && ffmpegBin ? 0 : 1);
    }

    const out = {};
    if (args.specPath) {
      const spec = JSON.parse(fs.readFileSync(path.resolve(ROOT, args.specPath), 'utf8'));
      out.cover = generateCover({ ...spec.cover, slug: spec.slug, overwrite: args.overwrite });
      out.diagrams = generateDiagrams({ slug: spec.slug, diagrams: spec.diagrams || [], overwrite: args.overwrite });
      if (spec.manifestOut) {
        fs.mkdirSync(path.dirname(path.resolve(ROOT, spec.manifestOut)), { recursive: true });
        fs.writeFileSync(path.resolve(ROOT, spec.manifestOut), JSON.stringify(out, null, 2) + '\n', 'utf8');
      }
    } else {
      out.cover = generateCover(args);
    }
    console.log(JSON.stringify(out, null, 2));
  } catch (err) {
    console.error('❌ [generate-images]', err.message);
    process.exit(1);
  }
}

module.exports = {
  resolveChromiumBinary,
  resolveFfmpegBinary,
  getProtectedSlugs,
  getWebpDimensions,
  generateCover,
  generateDiagrams
};
