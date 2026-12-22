const assert = require('assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { getNextPendingItem, promoteDraftFrontmatter } = require('../scripts/blog-automation/scheduler.js');

function run() {
  // 1. Real repo check: skips missing queue #10 and redirected drafts, finds ready whatsapp draft
  const next = getNextPendingItem(false);
  assert.ok(next, 'Expected a ready draft in content/');
  assert.equal(next.slug, 'whatsapp-automation-for-business-what-you-can-automate');

  // 2. Temp dir check: promoteDraftFrontmatter flips status to published and adds date
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kawaki-sched-'));
  const mdPath = path.join(tmpDir, 'sample.md');
  fs.writeFileSync(mdPath, [
    '---',
    'title: "Sample Post"',
    'slug: "sample-post"',
    'status: "draft"',
    '---',
    '',
    'Body text.'
  ].join('\n'), 'utf8');

  const res = promoteDraftFrontmatter(mdPath, '2026-12-21T10:00:00.000Z');
  assert.equal(res.changed, true);
  const updated = fs.readFileSync(mdPath, 'utf8');
  assert.ok(updated.includes('status: "published"'));
  assert.ok(updated.includes('date: "2026-12-21T10:00:00.000Z"'));
  fs.rmSync(tmpDir, { recursive: true, force: true });

  console.log('✓ All blog scheduler tests passed.');
}

run();
