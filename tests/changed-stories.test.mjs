import assert from 'node:assert/strict';
import { test } from 'node:test';
import { changedLines, touched } from './changed-stories.mjs';

const text = `const kStory = (name, about, play) => story('act2/' + name, {
  setup() { fresh(1); }, play });
for (const k of kinds) story((k ? 'phone/' : 'ui/') + k, {
  about: 'x',
  play() {
    step(k);
  },
});
kStory('one', 'x', () => {
  step(1);
});
story('ui/c', {
  setup() { fresh(); },
  play() { step(3); } });`;
const loop = 'play() {\n    step(k);\n  }', setup = 'setup() { fresh(); }', one = '() => {\n  step(1);\n}', of = (name, play, ...more) => ({ name, play, code: [play, ...more] });
const stories = [of('phone/a', loop), of('ui/b', loop), of('act2/one', one, 'setup() { fresh(1); }'), of('ui/c', 'play() { step(3); }', setup), of('elsewhere', 'play() { step(4); }', setup)];
const at = (...lines) => touched([{ text, lines }], stories);

test('a changed line belongs to the stories whose code it is in, however their names are written', () => {
  assert.deepEqual(at(6), ['phone/a', 'ui/b']);
  assert.deepEqual(at(10), ['act2/one']);
  assert.deepEqual(at(2), ['act2/one']);   // (its helper's setup)
  assert.deepEqual(at(13), ['ui/c']);   // (not a story elsewhere whose setup reads the same)
  assert.deepEqual(at(4), []);                        // (only its words)
});

test('changed lines are read from a diff: added, replaced and deleted', () => {
  assert.deepEqual(changedLines('+++ b/a.js\n@@ -1 +1,2 @@\n+x\n+y\n@@ -9,2 +10,0 @@\n-z\n+++ /dev/null\n@@ -1 +0,0 @@'), { 'a.js': [1, 2, 10] });
});
