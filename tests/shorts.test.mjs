// The shorts list (tools/shorts.json): every short has a hook inside 1 s, short captions that fit, and no Encore scene.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { validate, post } from '../tools/shorts.mjs';

const list = JSON.parse(fs.readFileSync(new URL('../tools/shorts.json', import.meta.url), 'utf8'));

test('every short in the list is sound and ids are unique', () => {
  for (const s of list.shorts) assert.deepEqual(validate(s), [], s.id);
  assert.equal(new Set(list.shorts.map((s) => s.id)).size, list.shorts.length);
});
test('validate names a late hook, a long caption, a caption past the end and an Encore scene', () => {
  const bad = validate({ id: 'x', scene: 'stage-lasers', secs: 5, title: 't', text: [{ t: 'one two three four five six seven', from: 2, to: 9 }] });
  assert.equal(bad.length, 4);
  assert.match(bad.join('\n'), /Encore/);
  assert.match(bad.join('\n'), /inside 1 s/);
  assert.match(bad.join('\n'), /over 6 words/);
  assert.match(bad.join('\n'), /outside the 5 s short/);
});
test('a post carries a tagged link and hashtags', () => {
  const p = post({ id: 'kettle', title: 'T', tags: ['a', 'b'] }, 'https://jellyrun.org/?from=short-');
  assert.match(p, /from=short-kettle/);
  assert.match(p, /#a #b/);
});
