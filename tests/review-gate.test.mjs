// The Review gate's tiers (tools/review-gate.mjs): which pull requests need a fresh agent's review.
import test from 'node:test';
import assert from 'node:assert/strict';
import { gate, LINES, numbersOnly } from '../tools/review-gate.mjs';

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
  assert.deepEqual(gate(files.map((f) => ({ ...f, changes: 900 }))), { review: false, lines: 0, label: '', why: [] });
});
test('code, workflows and new content words get a review', () => {
  for (const filename of ['src/run.js', 'worker/index.js', 'tests/run.mjs', 'tools/split.mjs', '.github/workflows/x.yml', 'index.html', 'vendor/a.js', 'package.json']) {
    assert.equal(gate([{ filename, status: 'modified', changes: LINES }]).label, 'review:claude', filename);
  }
  const word = { filename: 'content/treasures.kdl', status: 'modified', changes: LINES, patch: '+treasure "new" {\n+  ring 0.1\n+}' };
  assert.deepEqual(gate([word]), { review: true, lines: LINES, label: 'review:claude', why: ['content/treasures.kdl: new or changed words, not just numbers'] });
  assert.equal(gate([{ filename: 'content/waves.kdl', status: 'added', patch: tune }]).review, true);
});
test('a number tune is only numbers on lines that already exist', () => {
  assert.equal(numbersOnly(tune), true);
  assert.equal(numbersOnly('-  speed 0.42\n+  speed 0.42 climbs 0.2'), false);
  assert.equal(numbersOnly('-  every 3 { ring 0.1 }\n+  every -4.5 { ring 12 }'), true);
  assert.equal(numbersOnly(undefined), false);
});
// The owner's call (Dec 30 2026): block from 100 lines up
test('small code changes merge without a review, counted over every file that needs one', () => {
  const code = (changes) => ({ filename: 'src/run.js', status: 'modified', changes });
  assert.equal(gate([code(LINES - 1), { filename: 'docs/a.md', status: 'modified', changes: 500 }]).review, false);
  assert.equal(gate([code(60), { ...code(40), filename: 'tests/run.mjs' }]).review, true);
  assert.equal(gate([code(undefined)]).review, true, 'no count: assume a big one');
});
