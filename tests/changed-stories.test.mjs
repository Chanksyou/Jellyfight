import assert from 'node:assert/strict';
import { test } from 'node:test';
import { changedLines, touched } from './changed-stories.mjs';

const text = `import x from 'y';
act2('one', {
  play() { record('damage_taken'); },
});
for (const k of kinds) {
  story(\`elites/\${k}-bites\`, {
    play() {},
  });
}
scStory('rises-' + name, 'about', () => {
  step(1);
});`;
const all = ['act2/one', 'elites/ram-bites', 'elites/ram-bites-twice', 'shore/stillclaw-rises-slowly', 'shore/rises-slowly'];
const at = (...lines) => touched([{ text, lines }], all);

test('a changed line belongs to the story it is in, however its name is written', () => {
  assert.deepEqual(at(3), ['act2/one']);   // (not the call with a string in it)
  assert.deepEqual(at(7), ['elites/ram-bites']);
  assert.deepEqual(at(11), ['shore/rises-slowly']);
  assert.deepEqual(at(1), []);
});

test('changed lines are read from a diff: added, replaced and deleted', () => {
  assert.deepEqual(changedLines('+++ b/a.js\n@@ -1 +1,2 @@\n+x\n+y\n@@ -9,2 +10,0 @@\n-z\n+++ /dev/null\n@@ -1 +0,0 @@'), { 'a.js': [1, 2, 10] });
});
