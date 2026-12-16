// The trailer's cut list (tools/trailer-cut.json) lies on the bar grid: every output's shots tile it with no gap,
// 32 bars at 128 BPM are exactly 1800 frames, and no lower-third card is over 5 words (tools/trailer.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { barFrames, frameSpan, validate } from '../tools/trailer.mjs';

const cut = JSON.parse(fs.readFileSync(new URL('../tools/trailer-cut.json', import.meta.url), 'utf8'));

test('a bar is 56.25 frames at 128 BPM and the three cuts have the planned lengths', () => {
  assert.equal(barFrames(1, 128), 56.25);
  assert.deepEqual(['main', 'vertical', 'loop'].map((n) => Math.round(barFrames(cut.outputs[n].bars, cut.bpm))), [1238, 675, 169]);
});
test('every shot starts where the last ended', () => {
  for (const [n, o] of Object.entries(cut.outputs)) assert.deepEqual(validate(n, o, cut.bpm), [], n);
});
test('validate names a gap and a long card', () => {
  const o = { bars: 2, shots: [{ bar: 1, bars: 0.5, scene: 'a' }, { bar: 2, bars: 1, scene: 'b', text: 'one two three four five six' }] };
  const bad = validate('x', o, 128);
  assert.equal(bad.length, 2);
  assert.match(bad[0], /starts at frame 56, the last shot ended at 28/);
  assert.match(bad[1], /over 5 words/);
  assert.deepEqual(frameSpan({ bar: 28.25, bars: 0.25 }, 128), [1533, 1547]);
});
test('validate rejects a card that runs past its shot', () => {
  const bad = validate('x', { bars: 1, shots: [{ bar: 1, bars: 1, scene: 'a', text: [{ t: 'Hi', beats: 8, style: 'lower' }] }] }, 128);
  assert.equal(bad.length, 1);
  assert.match(bad[0], /runs past the shot/);
});
