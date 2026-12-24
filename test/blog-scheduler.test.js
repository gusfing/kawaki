const assert = require('assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const {
  getIstDate,
  addDaysToIstDate,
  loadSchedule,
  scheduleMarkdownFile,
  scheduleBatch,
  getDueScheduledItems,
  promoteDraftFrontmatter
} = require('../scripts/blog-automation/scheduler.js');
const { runTopicResearch } = require('../scripts/blog-automation/research.js');
const { auditArticle } = require('../scripts/blog-automation/quality-gate.js');

function writeValidArticle(filePath, { slug, title, status = 'draft', dateLine = '' }) {
  const paragraph = 'Clean web architecture keeps client JavaScript minimal, uses typed REST APIs, and validates database schemas on every deploy.';
  const lines = [
    '---',
    `title: ${JSON.stringify(title)}`,
    `seoTitle: ${JSON.stringify(title.slice(0, 55))}`,
    `slug: ${JSON.stringify(slug)}`,
    'primaryKeyword: "custom web development"',
    'excerpt: "How teams structure custom web platforms cleanly with clear boundaries, fast pages, and milestone ownership."',
    'seoDescription: "How teams structure custom web platforms cleanly with clear API boundaries, fast pages, and milestone ownership."',
    'tags: ["Web Development", "Architecture"]',
    `featuredImage: "/assets/images/blog/${slug}-cover.jpg"`,
    'author: "Kunal Sharma"',
    ...(dateLine ? [dateLine] : []),
    `status: ${JSON.stringify(status)}`,
    '---',
    '',
    `# ${title}`,
    '',
    '## Section one architecture',
    `Read about [custom web development](/services/custom-web-development) and [pricing](/pricing).`,
    Array(260).fill(paragraph).join(' '),
    '',
    '## Section two implementation',
    Array(260).fill(paragraph).join(' '),
    '',
    '## Frequently Asked Questions',
    '### How long does a build take?',
    'A typical marketing website takes 4 to 8 weeks with milestone delivery.'
  ];
  fs.writeFileSync(filePath, lines.join('\n'), 'utf8');
}

async function run() {
  // 1. Real repo check: existing draft without scheduled status does NOT auto-queue for daily run
  const currentDue = getDueScheduledItems({ dateIst: '2026-12-24' });
  assert.ok(Array.isArray(currentDue));
  assert.equal(
    currentDue.some(i => i.slug === 'whatsapp-automation-for-business-what-you-can-automate'),
    false,
    'Unscheduled drafts must not auto-publish unless explicitly scheduled'
  );

  // 2. Temp workspace: batch scheduling 3 posts across consecutive IST dates and daily drip isolation
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kawaki-sched-'));
  const tmpContent = path.join(tmpDir, 'content');
  const tmpHtml = path.join(tmpDir, 'public-blog');
  const tmpSched = path.join(tmpDir, 'blog-schedule.json');
  fs.mkdirSync(tmpContent, { recursive: true });
  fs.mkdirSync(tmpHtml, { recursive: true });

  const f1 = path.join(tmpContent, 'post-one.md');
  const f2 = path.join(tmpContent, 'post-two.md');
  const f3 = path.join(tmpContent, 'post-three.md');
  const fDraft = path.join(tmpContent, 'loose-draft.md');
  const fRedirected = path.join(tmpContent, 'ai-chatbot-development-cost-and-process.md');

  writeValidArticle(f1, { slug: 'post-one', title: 'Custom Web Platform Architecture One', dateLine: 'date: "2026-12-01T00:00:00.000Z"' });
  writeValidArticle(f2, { slug: 'post-two', title: 'Custom Web Platform Architecture Two' });
  writeValidArticle(f3, { slug: 'post-three', title: 'Custom Web Platform Architecture Three' });
  writeValidArticle(fDraft, { slug: 'loose-draft', title: 'Unscheduled Work In Progress Draft', status: 'draft' });
  writeValidArticle(fRedirected, { slug: 'ai-chatbot-development-cost-and-process', title: 'Redirected Chatbot Draft Test Post' });

  const batch = scheduleBatch([f1, f2, f3], {
    startDate: '2026-12-25',
    agent: 'antigravity',
    deferCover: true,
    scheduleFile: tmpSched,
    blogHtmlDir: tmpHtml
  });
  assert.equal(batch.length, 3);
  assert.deepEqual(batch.map(b => b.scheduledFor), ['2026-12-25', '2026-12-26', '2026-12-27']);

  // Stale draft date cleared on schedule; status set to scheduled
  const postOneRaw = fs.readFileSync(f1, 'utf8');
  assert.ok(postOneRaw.includes('status: "scheduled"'));
  assert.ok(postOneRaw.includes('scheduledFor: "2026-12-25"'));
  assert.equal(/^date:/m.test(postOneRaw), false);

  const schedDoc = loadSchedule(tmpSched);
  assert.equal(schedDoc.items.length, 3);

  // Redirect collision rejected cleanly
  assert.throws(
    () => scheduleMarkdownFile(fRedirected, {
      date: '2026-12-28',
      deferCover: true,
      scheduleFile: tmpSched,
      blogHtmlDir: tmpHtml
    }),
    /collides with a redirect/
  );

  // Daily drip selection by IST date
  assert.equal(
    getDueScheduledItems({ dateIst: '2026-12-24', contentDir: tmpContent, scheduleFile: tmpSched, blogHtmlDir: tmpHtml }).length,
    0
  );
  const dueDec25 = getDueScheduledItems({ dateIst: '2026-12-25', max: 1, contentDir: tmpContent, scheduleFile: tmpSched, blogHtmlDir: tmpHtml });
  assert.equal(dueDec25.length, 1);
  assert.equal(dueDec25[0].slug, 'post-one');

  // Catch-up still drips 1 per run in chronological order, ignoring unscheduled drafts
  const dueDec27 = getDueScheduledItems({ dateIst: '2026-12-27', max: 1, contentDir: tmpContent, scheduleFile: tmpSched, blogHtmlDir: tmpHtml });
  assert.equal(dueDec27.length, 1);
  assert.equal(dueDec27[0].slug, 'post-one');

  // 3. promoteDraftFrontmatter stamps real publish ISO timestamp
  const prom = promoteDraftFrontmatter(f1, '2026-12-25T04:00:00.000Z');
  assert.equal(prom.changed, true);
  const publishedRaw = fs.readFileSync(f1, 'utf8');
  assert.ok(publishedRaw.includes('status: "published"'));
  assert.ok(publishedRaw.includes('date: "2026-12-25T04:00:00.000Z"'));
  assert.equal(promoteDraftFrontmatter(f1, '2026-12-29T04:00:00.000Z').changed, false);

  fs.rmSync(tmpDir, { recursive: true, force: true });

  // 4. auditArticle allows headings followed by a fenced code block, while rejecting truly empty headings
  const baseBody = (section) => [
    '## Section One',
    'Explanation linking to [custom web development](/services/custom-web-development) and [pricing](/pricing). ' +
      Array(260).fill('Clean static templates and verifiable telemetry checks keep deployments reliable.').join(' '),
    section,
    '## Frequently Asked Questions',
    '### Question one?',
    'Answer one with clear engineering scope.'
  ].join('\n\n');

  const withCode = auditArticle({
    title: 'Sample Technical Guide',
    slug: 'what-is-editorial-engineering',
    featuredImage: '/assets/images/blog/what-is-editorial-engineering-cover.jpg',
    content: baseBody('### CLI Diagnostics\n```bash\necho ok\n```\n\n## Next Section\nDetails follow here.')
  });
  assert.equal(withCode.issues.some(i => i.includes('CLI Diagnostics')), false);

  const trulyEmpty = auditArticle({
    title: 'Sample Technical Guide',
    slug: 'what-is-editorial-engineering',
    featuredImage: '/assets/images/blog/what-is-editorial-engineering-cover.jpg',
    content: baseBody('### Empty Subheading\n\n## Next Section\nDetails follow here.')
  });
  assert.equal(trulyEmpty.issues.some(i => i.includes('Empty heading section "Empty Subheading"')), true);

  // 5. Research helper produces non-redirected topic recommendations & consecutive open IST slots
  const research = await runTopicResearch({ count: 3, noWrite: true });
  assert.equal(research.openScheduleDates.length, 3);
  assert.ok(research.recommendedBatch.length >= 1 && research.recommendedBatch.length <= 3);
  for (const rec of research.recommendedBatch) {
    assert.equal(rec.redirectConflict, false);
    assert.ok(/^\d{4}-\d{2}-\d{2}$/.test(rec.recommendedDate));
  }
  assert.equal(addDaysToIstDate('2026-12-31', 1), '2027-01-01');
  assert.ok(/^\d{4}-\d{2}-\d{2}$/.test(getIstDate()));

  console.log('✓ All blog scheduler tests passed.');
}

run().catch(err => {
  console.error(err);
  process.exit(1);
});
