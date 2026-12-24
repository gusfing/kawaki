#!/usr/bin/env node
/**
 * Kawaki Studios - Fresh Topic & Keyword Research Engine
 *
 * Combines:
 *   1. Semrush-backed priorities from data/blog-plan.json + data/keyword-map.json
 *   2. Google Search Console query gaps (reports/seo/phase-b/raw/3m-latest/Queries.csv)
 *   3. Optional live trend discovery via scripts/trend-seo/discover-and-score.js (last30days)
 *      and lightweight public RSS/Hacker News feeds (no extra API keys needed)
 *   4. Cannibalization & redirect checks across content/, data.db, data/blog-schedule.json,
 *      data/seo-pages.json, and vercel.json
 *
 * Produces actionable topic + keyword recommendations and next open IST schedule slots
 * so Antigravity or external AI agents can write, illustrate, and schedule 2-3 posts.
 */

const fs = require('fs');
const path = require('path');
const { rootDir, contentDir, scheduleFile, blogPlanFile, researchReportFile } = require('./config.js');
const { parseFrontmatter } = require('./quality-gate.js');
const {
  PILLARS,
  tokenize,
  jaccard,
  loadSiteInventory,
  checkCannibalization,
  scoreCandidate,
  runDiscoveryAndScoring
} = require('../trend-seo/discover-and-score.js');

const DEFAULT_FEEDS_TIMEOUT_MS = 8000;

function getIstDate(date = new Date()) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(date);
}

function addDaysToIstDate(istDateStr, days) {
  const [y, m, d] = String(istDateStr).split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

function loadScheduleItems(targetScheduleFile = scheduleFile) {
  if (!fs.existsSync(targetScheduleFile)) return [];
  try {
    const data = JSON.parse(fs.readFileSync(targetScheduleFile, 'utf8'));
    return Array.isArray(data.items) ? data.items : [];
  } catch (_) {
    return [];
  }
}

function getNextOpenScheduleDates(count = 3, options = {}) {
  const startDate = options.startDate || addDaysToIstDate(getIstDate(), 1);
  const items = options.scheduleItems || loadScheduleItems(options.scheduleFile);
  const taken = new Set(
    items
      .filter(it => it && it.status === 'scheduled' && it.scheduledFor)
      .map(it => String(it.scheduledFor).slice(0, 10))
  );
  const out = [];
  let offset = 0;
  while (out.length < count && offset < 365) {
    const cand = addDaysToIstDate(startDate, offset++);
    if (!taken.has(cand)) {
      out.push(cand);
      taken.add(cand);
    }
  }
  return out;
}

function decodeXmlEntities(str) {
  return String(str || '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseRssItems(xml, sourceName) {
  const items = [];
  const blockRe = /<(?:item|entry)\b[^>]*>([\s\S]*?)<\/(?:item|entry)>/gi;
  let m;
  while ((m = blockRe.exec(xml)) !== null) {
    const block = m[1];
    const titleMatch = block.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i);
    const linkMatch = block.match(/<link\b[^>]*href=["']([^"']+)["']/i) || block.match(/<link\b[^>]*>([\s\S]*?)<\/link>/i);
    const descMatch = block.match(/<(?:description|summary)\b[^>]*>([\s\S]*?)<\/(?:description|summary)>/i);
    const title = decodeXmlEntities(titleMatch ? titleMatch[1] : '');
    const url = decodeXmlEntities(linkMatch ? linkMatch[1] : '');
    const summary = decodeXmlEntities(descMatch ? descMatch[1] : '').slice(0, 260);
    if (title && title.length >= 16) {
      items.push({ title, summary, sources: [sourceName], engagement_total: 40, itemsCount: 1, urls: url ? [url] : [] });
    }
  }
  return items;
}

async function fetchLiveTechFeeds(fetchFn = fetch) {
  const collected = [];
  const notes = [];

  try {
    const topRes = await fetchFn('https://hacker-news.firebaseio.com/v0/topstories.json', {
      signal: AbortSignal.timeout(DEFAULT_FEEDS_TIMEOUT_MS)
    });
    if (topRes.ok) {
      const ids = (await topRes.json()).slice(0, 18);
      const stories = await Promise.all(
        ids.map(async id => {
          try {
            const r = await fetchFn(`https://hacker-news.firebaseio.com/v0/item/${id}.json`, {
              signal: AbortSignal.timeout(DEFAULT_FEEDS_TIMEOUT_MS)
            });
            return r.ok ? await r.json() : null;
          } catch (_) {
            return null;
          }
        })
      );
      for (const s of stories) {
        if (!s || !s.title || s.score < 50) continue;
        collected.push({
          title: String(s.title).trim(),
          summary: `Hacker News engineering discussion (${s.score} points, ${s.descendants || 0} comments).`,
          sources: ['hacker-news'],
          engagement_total: Number(s.score || 0),
          itemsCount: 1,
          urls: s.url ? [s.url] : [`https://news.ycombinator.com/item?id=${s.id}`]
        });
      }
      notes.push(`hacker-news: ${collected.length} top stories`);
    }
  } catch (err) {
    notes.push(`hacker-news skipped (${err.message})`);
  }

  const rssSources = [
    { name: 'techcrunch', url: 'https://techcrunch.com/category/artificial-intelligence/feed/' },
    { name: 'google-trends-in', url: 'https://trends.google.com/trending/rss?geo=IN' },
    { name: 'google-trends-us', url: 'https://trends.google.com/trending/rss?geo=US' }
  ];

  for (const src of rssSources) {
    try {
      const res = await fetchFn(src.url, {
        headers: { 'User-Agent': 'KawakiStudios-Research/1.0' },
        signal: AbortSignal.timeout(DEFAULT_FEEDS_TIMEOUT_MS)
      });
      if (!res.ok) {
        notes.push(`${src.name}: HTTP ${res.status}`);
        continue;
      }
      const xml = await res.text();
      const parsed = parseRssItems(xml, src.name).slice(0, 10);
      collected.push(...parsed);
      notes.push(`${src.name}: ${parsed.length} items`);
    } catch (err) {
      notes.push(`${src.name} skipped (${err.message})`);
    }
  }

  return { candidates: collected, notes };
}

function findMatchingPillar(text, targetUrl) {
  const hay = `${text || ''} ${targetUrl || ''}`.toLowerCase();
  let best = PILLARS[0];
  let bestHits = -1;
  for (const p of PILLARS) {
    let hits = p.targetService === targetUrl || p.secondaryService === targetUrl ? 3 : 0;
    for (const kw of p.intentKeywords || []) {
      if (hay.includes(kw.toLowerCase())) hits++;
    }
    if (hits > bestHits) {
      bestHits = hits;
      best = p;
    }
  }
  return best;
}

function loadLocalContentStates(targetContentDir = contentDir, targetScheduleFile = scheduleFile) {
  const bySlug = new Map();
  if (fs.existsSync(targetContentDir)) {
    for (const f of fs.readdirSync(targetContentDir).filter(x => x.endsWith('.md'))) {
      const raw = fs.readFileSync(path.join(targetContentDir, f), 'utf8');
      const { metadata } = parseFrontmatter(raw);
      const slug = metadata.slug || path.basename(f, '.md');
      bySlug.set(slug, {
        slug,
        status: String(metadata.status || 'draft').toLowerCase(),
        scheduledFor: metadata.scheduledFor || null,
        hasYaml: /^---\r?\n/.test(raw)
      });
    }
  }
  for (const item of loadScheduleItems(targetScheduleFile)) {
    if (!item || !item.slug) continue;
    const prev = bySlug.get(item.slug) || { slug: item.slug };
    bySlug.set(item.slug, {
      ...prev,
      status: item.status || prev.status,
      scheduledFor: item.scheduledFor || prev.scheduledFor
    });
  }
  return bySlug;
}

function suggestCoverWords(tags, primaryKeyword) {
  const tagList = Array.isArray(tags) && tags.length ? tags.slice(0, 2) : [];
  const kwWord = String(primaryKeyword || 'Architecture').split(/\s+/).slice(0, 2).join(' ');
  const kept = tagList.length >= 2 ? tagList : [kwWord, 'Engineering'];
  return `${kept[0]}|cut:Guesswork|${kept[1]}`;
}

async function runTopicResearch(options = {}) {
  const count = Math.max(1, Math.min(10, Number(options.count || 3)));
  const minScore = Number(options.minScore || 50);
  const targetScheduleFile = options.scheduleFile || scheduleFile;
  const targetPlanFile = options.blogPlanFile || blogPlanFile;
  const targetContentDir = options.contentDir || contentDir;
  const outReportPath = options.reportPath || researchReportFile;

  const inventory = loadSiteInventory();
  const scheduleItems = loadScheduleItems(targetScheduleFile);
  const localStates = loadLocalContentStates(targetContentDir, targetScheduleFile);
  const redirectedSlugs = new Set(
    (inventory.redirects || [])
      .map(r => r && r.source ? String(r.source) : '')
      .filter(s => s.startsWith('/blog/'))
      .map(s => s.slice('/blog/'.length).replace(/\/$/, ''))
  );

  // Include active scheduled posts in cannibalization checks so consecutive batches don't duplicate
  for (const s of scheduleItems) {
    if (s && s.slug && s.status === 'scheduled' && !inventory.markdownDocs.some(d => d.slug === s.slug)) {
      inventory.markdownDocs.push({ slug: s.slug, title: s.title || s.slug, tokens: tokenize(`${s.title || ''} ${s.primaryKeyword || ''}`) });
    }
  }

  const coverageNotes = [];
  const plan = fs.existsSync(targetPlanFile) ? JSON.parse(fs.readFileSync(targetPlanFile, 'utf8')) : { next: [], done: [] };

  // 1. Semrush-backed blog-plan candidates
  const planRecommendations = (plan.next || []).map(item => {
    const state = localStates.get(item.slug);
    const redirectConflict = redirectedSlugs.has(item.slug);
    const pillar = findMatchingPillar(`${item.title} ${item.primaryKeyword}`, item.linkTo);
    const scored = scoreCandidate(
      {
        title: item.title,
        summary: `Semrush-planned topic for "${item.primaryKeyword}" linking to ${item.linkTo}.`,
        sources: ['blog-plan', 'semrush'],
        engagement_total: 0,
        itemsCount: 1,
        urls: []
      },
      pillar,
      inventory
    );
    return {
      sourceType: 'blog-plan',
      slug: item.slug,
      title: item.title,
      primaryKeyword: item.primaryKeyword,
      secondaryKeywords: item.also || [],
      volume: item.volume || 'unmeasured',
      kd: item.kd !== undefined ? item.kd : 'unmeasured',
      targetUrl: item.linkTo || pillar.targetService,
      localDraftStatus: state ? state.status : 'unwritten',
      scheduledFor: state ? state.scheduledFor : null,
      redirectConflict,
      score: scored.scores.total,
      cannibalization: scored.cannibalization,
      note: item.note || null,
      coverWords: suggestCoverWords([pillar.name.split('&')[0].trim(), 'Clean builds'], item.primaryKeyword)
    };
  });

  // 2. GSC high-impression / zero-click query opportunities not yet mapped
  const gscOpportunities = [];
  const existingHay = [
    ...inventory.markdownDocs.map(d => d.title.toLowerCase() + ' ' + d.slug),
    ...inventory.dbDocs.map(d => d.title.toLowerCase() + ' ' + d.slug),
    ...scheduleItems.map(s => `${s.slug} ${s.title || ''} ${s.primaryKeyword || ''}`.toLowerCase())
  ].join('\n');

  for (const row of inventory.gscQueries || []) {
    const query = String(row.query || '').trim();
    const impr = Number(row.impressions || 0);
    const clicks = Number(row.clicks || 0);
    if (!query || query.length < 14 || impr < 8 || clicks > 0) continue;
    if (/\b(kawaki|kawakistudios|bazzaro|pixza|decor lab|nursepass|urbanland|slix|index of)\b/i.test(query)) continue;
    const slugHint = query.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').split('-').slice(0, 7).join('-');
    if (existingHay.includes(query.toLowerCase()) || localStates.has(slugHint)) continue;
    const pillar = findMatchingPillar(query, '');
    const cannib = checkCannibalization(query, pillar, inventory);
    if (cannib.recommendedAction === 'skip') continue;
    gscOpportunities.push({
      sourceType: 'gsc-gap',
      slug: slugHint,
      title: query.replace(/\b\w/g, c => c.toUpperCase()).slice(0, 58),
      primaryKeyword: query,
      secondaryKeywords: [],
      volume: `${impr} GSC impressions (90d, 0 clicks)`,
      kd: 'unmeasured',
      targetUrl: pillar.targetService,
      localDraftStatus: 'unwritten',
      scheduledFor: null,
      redirectConflict: redirectedSlugs.has(slugHint),
      score: Math.min(92, 60 + Math.min(25, impr)),
      cannibalization: cannib,
      coverWords: suggestCoverWords([pillar.name.split('&')[0].trim(), 'Search clarity'], query)
    });
  }

  // 3. Optional live trend discovery (last30days and/or RSS/HN public feeds)
  const trendRecommendations = [];
  if (options.live) {
    try {
      const disc = await runDiscoveryAndScoring({
        dryRun: false,
        quick: !options.deep,
        pillars: options.pillars,
        minScore
      });
      if (disc && disc.report && Array.isArray(disc.report.rankedCandidates)) {
        for (const c of disc.report.rankedCandidates) {
          if (c.cannibalization && c.cannibalization.recommendedAction === 'new-article' && c.scores.total >= minScore) {
            const slugHint = c.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').split('-').slice(0, 7).join('-');
            trendRecommendations.push({
              sourceType: 'last30days-trend',
              slug: slugHint,
              title: c.title.slice(0, 58),
              primaryKeyword: c.keywordData.matchedKeyword !== 'unmapped-trend' ? c.keywordData.matchedKeyword : slugHint.replace(/-/g, ' '),
              secondaryKeywords: [],
              volume: c.keywordData.volume || 'unmeasured',
              kd: c.keywordData.kd || 'unmeasured',
              targetUrl: c.targetService,
              localDraftStatus: localStates.has(slugHint) ? localStates.get(slugHint).status : 'unwritten',
              scheduledFor: null,
              redirectConflict: redirectedSlugs.has(slugHint),
              score: c.scores.total,
              cannibalization: c.cannibalization,
              sampleUrls: c.sampleUrls || [],
              coverWords: suggestCoverWords([c.pillarName.split('&')[0].trim(), 'Architecture'], slugHint)
            });
          }
        }
        coverageNotes.push(`last30days live discovery scored ${disc.report.candidatesCount} candidates.`);
      }
    } catch (err) {
      coverageNotes.push(`last30days skipped (${err.message})`);
    }
  }

  if (options.liveFeeds || options.live) {
    const feedRes = await fetchLiveTechFeeds(options.fetchFn);
    coverageNotes.push(...feedRes.notes);
    for (const rawCand of feedRes.candidates) {
      const pillar = findMatchingPillar(`${rawCand.title} ${rawCand.summary}`, '');
      const scored = scoreCandidate(rawCand, pillar, inventory);
      if (scored.scores.relevance < 12) continue;
      if (scored.cannibalization.recommendedAction !== 'new-article' || scored.scores.total < minScore) continue;
      const slugHint = rawCand.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').split('-').slice(0, 7).join('-');
      if (trendRecommendations.some(t => jaccard(tokenize(t.title), tokenize(rawCand.title)) >= 0.5)) continue;
      trendRecommendations.push({
        sourceType: `feed:${(rawCand.sources || ['rss'])[0]}`,
        slug: slugHint,
        title: rawCand.title.slice(0, 58),
        primaryKeyword: scored.keywordData.matchedKeyword !== 'unmapped-trend' ? scored.keywordData.matchedKeyword : slugHint.replace(/-/g, ' '),
        secondaryKeywords: [],
        volume: scored.keywordData.volume || 'unmeasured',
        kd: scored.keywordData.kd || 'unmeasured',
        targetUrl: pillar.targetService,
        localDraftStatus: localStates.has(slugHint) ? localStates.get(slugHint).status : 'unwritten',
        scheduledFor: null,
        redirectConflict: redirectedSlugs.has(slugHint),
        score: scored.scores.total,
        cannibalization: scored.cannibalization,
        sampleUrls: rawCand.urls || [],
        coverWords: suggestCoverWords([pillar.name.split('&')[0].trim(), 'Engineering'], slugHint)
      });
    }
  }

  // Merge, filter out already published/scheduled/redirect-blocked candidates for recommended slots
  const readyCandidates = [...planRecommendations, ...trendRecommendations, ...gscOpportunities];
  const openDates = getNextOpenScheduleDates(count, {
    startDate: options.startDate,
    scheduleItems
  });

  const recommended = [];
  for (const item of readyCandidates) {
    if (recommended.length >= count) break;
    if (item.redirectConflict) continue;
    if (['published', 'scheduled'].includes(item.localDraftStatus)) continue;
    if (recommended.some(r => r.slug === item.slug || jaccard(tokenize(r.title), tokenize(item.title)) >= 0.55)) continue;
    recommended.push({
      ...item,
      recommendedDate: openDates[recommended.length] || null
    });
  }

  const report = {
    generatedAt: new Date().toISOString(),
    timezone: 'Asia/Kolkata',
    todayIst: getIstDate(),
    requestedSlots: count,
    openScheduleDates: openDates,
    scheduledCount: scheduleItems.filter(i => i && i.status === 'scheduled').length,
    coverageNotes,
    recommendedBatch: recommended,
    planStatus: planRecommendations,
    gscOpportunities: gscOpportunities.slice(0, 8),
    trendCandidates: trendRecommendations.slice(0, 8)
  };

  if (!options.noWrite) {
    fs.mkdirSync(path.dirname(outReportPath), { recursive: true });
    fs.writeFileSync(outReportPath, JSON.stringify(report, null, 2) + '\n', 'utf8');
    const mdLines = [
      '# Kawaki Studios: Fresh Topic & Keyword Research Brief',
      '',
      `- **Generated:** ${report.generatedAt}`,
      `- **Today (IST):** ${report.todayIst}`,
      `- **Open Schedule Dates:** ${openDates.join(', ')}`,
      `- **Currently Scheduled:** ${report.scheduledCount}`,
      '',
      `## Recommended ${recommended.length}-Post Batch`,
      ''
    ];
    recommended.forEach((r, idx) => {
      mdLines.push(
        `### ${idx + 1}. ${r.title} (\`${r.recommendedDate || 'unassigned'}\`)`,
        `- **Slug:** \`${r.slug}\``,
        `- **Source:** ${r.sourceType} (score ${r.score}) | **Draft state:** \`${r.localDraftStatus}\``,
        `- **Primary Keyword:** \`${r.primaryKeyword}\` | Volume: ${r.volume} | KD: ${r.kd}`,
        `- **Target Service / Link:** \`${r.targetUrl}\``,
        `- **Cover Command:** \`node scripts/make-blog-cover.js --slug ${r.slug} --title "${r.title}" --topic "${r.coverWords.split('|')[0]}" --words "${r.coverWords}"\``,
        ''
      );
    });
    const blocked = planRecommendations.filter(p => p.redirectConflict || p.localDraftStatus === 'scheduled');
    if (blocked.length > 0) {
      mdLines.push('## Blocked / Already Scheduled Items', '');
      for (const b of blocked) {
        mdLines.push(`- \`${b.slug}\`: state=\`${b.localDraftStatus}\`, redirectConflict=${b.redirectConflict}${b.scheduledFor ? `, scheduledFor=${b.scheduledFor}` : ''}`);
      }
    }
    fs.writeFileSync(outReportPath.replace(/\.json$/i, '.md'), mdLines.join('\n') + '\n', 'utf8');
  }

  return report;
}

module.exports = {
  getIstDate,
  addDaysToIstDate,
  loadScheduleItems,
  getNextOpenScheduleDates,
  fetchLiveTechFeeds,
  parseRssItems,
  runTopicResearch
};
