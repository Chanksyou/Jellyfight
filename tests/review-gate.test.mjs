// The Review gate's tiers (tools/review-gate.mjs): which pull requests need the other agent's review.
import test from 'node:test';
import assert from 'node:assert/strict';
import { gate, numbersOnly, reviewerLabel } from '../tools/review-gate.mjs';

const tune = '@@ -3,2 +3,2 @@\n-  speed 0.42\n+  speed 0.45\n   hp 12';
test('docs, notes, look values, bakes and number tunes merge without a review', () => {
  const files = [
    { filename: 'README.md', status: 'modified' },
    { filename: 'docs/agents/sound.md', status: 'modified' },
    { filename: 'changes/claude-x.md', status: 'added' },
    { filename: 'content/look.css', status: 'modified', patch: '-  --x: 1;\n+  --y: #fff;' },
    { filename: 'assets/ao-1.json', status: 'modified' },
    { filename: 'src/layout-baked.js', status: 'modified' },
    { filename: 'content/enemies.kdl', status: 'modified', patch: tune },
  ];
  assert.deepEqual(gate(files, 'claude/project-thread-abc'), { review: false, label: '', why: [] });
});
test('code, workflows and new content words get the other agent', () => {
  for (const filename of ['src/run.js', 'worker/index.js', 'tests/run.mjs', 'tools/split.mjs', '.github/workflows/x.yml', 'index.html', 'vendor/a.js', 'package.json']) {
    assert.equal(gate([{ filename, status: 'modified' }], 'claude/x').label, 'review:antigravity', filename);
  }
  const word = { filename: 'content/treasures.kdl', status: 'modified', patch: '+treasure "new" {\n+  ring 0.1\n+}' };
  assert.deepEqual(gate([word], 'ag/new-treasure'), { review: true, label: 'review:claude', why: ['content/treasures.kdl: new or changed words, not just numbers'] });
  assert.equal(gate([{ filename: 'content/waves.kdl', status: 'added', patch: tune }], 'x').review, true);
});
test('a number tune is only numbers on lines that already exist', () => {
  assert.equal(numbersOnly(tune), true);
  assert.equal(numbersOnly('-  speed 0.42\n+  speed 0.42 climbs 0.2'), false);
  assert.equal(numbersOnly('-  every 3 { ring 0.1 }\n+  every -4.5 { ring 12 }'), true);
  assert.equal(numbersOnly(undefined), false);
});
test('Claude\'s branches go to Antigravity, everyone else\'s to Claude', () => {
  assert.equal(reviewerLabel('claude/project-thread-q7a1f6'), 'review:antigravity');
  assert.equal(reviewerLabel('ag/perf-overhaul'), 'review:claude');
  assert.equal(reviewerLabel('feat/new-treasures'), 'review:claude');
});
