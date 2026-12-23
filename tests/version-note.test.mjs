// The notes in changes/ and the title screen's list of the last 5 versions (tools/version-note.mjs, src/versions.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { readNote, withVersions, SHORT_MAX } from '../tools/version-note.mjs';
import { VERSIONS } from '../src/versions.js';

const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

test('every waiting note has a changelog entry and a short line', () => {
  for (const f of fs.readdirSync(new URL('../changes/', import.meta.url)).filter((f) => f.endsWith('.md') && f !== 'README.md')) assert.equal(readNote(read(`changes/${f}`)).problem, '', `changes/${f}`);
});
test('a note splits into its entry and its short line', () => {
  assert.deepEqual(readNote('Short: Bugs are "faster".\n\nmakes bugs\nfaster.\n'), { entry: 'makes bugs faster.', short: 'Bugs are "faster".', problem: '' });
  assert.match(readNote('makes bugs faster.').problem, /Short:/);
  assert.match(readNote('Short: Faster.').problem, /entry/);
  assert.match(readNote(`Short: ${'x'.repeat(SHORT_MAX + 1)}\nfaster`).problem, /at most/);
});
test('the bot puts new versions on top and keeps 5, newest being the BUILD that runs', async () => {
  const next = withVersions(read('src/versions.js'), [['v9001', 'It\'s $& "new"; [really].']]);
  const { VERSIONS: after } = await import(`data:text/javascript,${encodeURIComponent(next)}`);
  assert.deepEqual(after, [['v9001', 'It\'s $& "new"; [really].'], ...VERSIONS.slice(0, 4)]);
  assert.equal(VERSIONS.length, 5);
  assert.equal(VERSIONS[0][0], /const BUILD = '(v\d+)';/.exec(read('src/main.js'))[1]);
});
