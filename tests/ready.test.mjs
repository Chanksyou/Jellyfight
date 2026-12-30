// What tools/ready.mjs plays before a push, and when it asks for a note.
import test from 'node:test';
import assert from 'node:assert/strict';
import { near, needsNote } from '../tools/ready.mjs';

const stories = {
  'farbell.js': "story('coast/farbell-rings', {});\nstory('coast/farbell-new', {});",
  'farbell-sound.js': "story('coast/farbell-is-heard', {});",
  'nightmantle.js': "story('coast/nightmantle-dives', {});",
};
const times = { 'coast/farbell-rings': 5, 'coast/farbell-is-heard': 5, 'coast/nightmantle-dives': 5, 'coast/nightmantle-well-it-greets-you': 5 };

test('a source file brings the story files named after it, new stories included', () => {
  assert.deepEqual(near(['src/farbell-attacks.js'], stories, times).names.sort(), ['coast/farbell-is-heard', 'coast/farbell-new', 'coast/farbell-rings']);
  assert.deepEqual(near(['docs/a.md', 'content/look.css'], stories, times).names, []);
});
test('a file that builds its names from its own area still brings its stories', () => {
  assert.deepEqual(near(['src/veilcrane.js'], { 'veilcrane.js': "story('veilcrane/' + name, {});" }, { 'veilcrane/slams': 5, 'coast/a-veilcrane': 5 }).names, ['veilcrane/slams']);
});
test('an edited story file comes first, with the stories a helper names for it', () => {
  const r = near(['src/farbell.js', 'src/stories/nightmantle.js'], stories, times, 10);
  assert.deepEqual(r.names.slice(0, 2).sort(), ['coast/nightmantle-dives', 'coast/nightmantle-well-it-greets-you']);
  assert.ok(r.left.includes('coast/farbell-rings'));
});
test('a game change needs a note; stories, tools and docs do not', () => {
  assert.equal(needsNote(['src/run.js']), true);
  assert.equal(needsNote(['content/look.css', 'changes/README.md']), true);
  assert.equal(needsNote(['src/run.js', 'changes/claude-x.md']), false);
  assert.equal(needsNote(['src/stories/run.js', 'tools/a.mjs', 'docs/b.md']), false);
});
