// The owner's taste, where a machine can hold it: the playbooks any agent works from (AGENTS.md, docs/taste/,
// .claude/skills/task-*) stay complete, short and true, and a few settled looks can't drift back.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from './lib.mjs';

const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const list = (d, re) => fs.readdirSync(path.join(ROOT, d)).filter((f) => re.test(f));
const playbooks = list('.claude/skills', /^task-/), door = read('AGENTS.md');
const file = (p) => `.claude/skills/${p}/SKILL.md`;
const guides = ['AGENTS.md', ...list('docs/taste', /\.md$/).map((f) => `docs/taste/${f}`), ...playbooks.map(file)];
const front = (text, key) => new RegExp(`^${key}: (.+)$`, 'm').exec(text)?.[1];

test('every playbook has its parts, its row in AGENTS.md and its entry for other tools', () => {
  assert.ok(playbooks.length >= 8);
  for (const p of playbooks) {
    const text = read(file(p)), entry = read(`.agents/skills/${p}/SKILL.md`);
    for (const part of ['## Read first', '## What the owner requires', '## Scorecard', '## Review', '## Done']) assert.ok(text.includes(part), `${p} has no "${part}"`);
    assert.ok(door.includes(`(${file(p)})`), `AGENTS.md sends no task to ${p}`);
    assert.equal(front(text, 'name'), p);
    assert.ok(!/: | #|^["'[{>|*&!%@`]/.test(front(text, 'description')), `${p}: a description with ": " in it isn't valid YAML, and tools drop the skill without a word`);
    for (const key of ['name', 'description']) assert.equal(front(entry, key), front(text, key), `.agents/skills/${p}: ${key} differs from the playbook's`);
  }
});

// The owner corrects the rules by their source: their own words, our reading, a project note, or this repository
test('every rule says where it comes from', () => {
  for (const p of playbooks) {
    const rules = read(file(p)).split('## What the owner requires')[1].split('\n## ')[0].split(/^(?=\d+\. )/m).slice(1);
    assert.ok(rules.length > 0, `${p} has no numbered rules`);
    for (const r of rules) assert.match(r, /`\[[^\]`]*\b(owner|reading|note|repo)\b[^\]`]*\]`/, `${p}: no source on "${r.slice(0, 60)}"`);
  }
});

// Antigravity cuts a rules file at 24,000 bytes and Codex stops at 32 KiB in all; a guide nobody finishes is no guide
test('the guides stay short enough to be read whole', () => {
  for (const f of guides) assert.ok(Buffer.byteLength(read(f)) <= 9216, `${f} is over 9 KB: cut its weakest rule`);
  assert.ok(Buffer.byteLength(read('CLAUDE.md')) + Buffer.byteLength(door) < 32768, 'CLAUDE.md and AGENTS.md together are over 32 KB');
});

test('every file, picture and story a guide names exists', () => {
  const stories = list('src/stories', /\.js$/).map((f) => read(`src/stories/${f}`)).join('\n');
  const areas = new Set([...stories.matchAll(/story\(['"`]([a-z0-9-]+)\//g)].map((m) => m[1]));
  for (const f of guides) {
    const text = read(f);
    for (const [, to] of text.matchAll(/\]\(([^)#]+)(?:#[^)]*)?\)/g)) {
      assert.ok(fs.existsSync(path.resolve(ROOT, path.dirname(f), to)), `${f} links ${to}, which is missing`);
    }
    for (const [, code] of text.matchAll(/`([^`\s]+)`/g)) {
      if (/^(src|docs|tests|tools|content|assets|\.claude)\/.*\.\w+$/.test(code)) { assert.ok(fs.existsSync(path.join(ROOT, code)), `${f} names ${code}, which is missing`); continue; }
      const s = /^([a-z0-9-]+)\/([a-z0-9-]+)$/.exec(code);
      if (s && (areas.has(s[1]) || /-/.test(s[2]))) assert.ok(new RegExp(`['"\`/]${s[2]}['"\`]`).test(stories), `${f} names the story ${code}, which is missing`);
    }
  }
  for (const p of list('docs/taste/pictures', /./)) {
    assert.ok(fs.statSync(path.join(ROOT, 'docs/taste/pictures', p)).size <= 300 * 1024, `${p} is over 300 KB`);
    assert.ok(guides.some((f) => read(f).includes(p)), `no guide shows ${p}`);
  }
});

// The owner's calls (Dec 24 and 27): no shell over a Warning, a thin outline, a nearly clear inside
test('Warnings stay flat, thin and nearly clear', () => {
  const css = read('content/look.css'), num = (k) => Number(new RegExp(`^\\s*--${k}:\\s*([\\d.]+)`, 'm').exec(css)?.[1]);
  assert.equal(num('warning-volume-show'), 0);
  assert.ok(num('warning-line') <= 0.006, 'the outline is thick again');
  assert.ok(num('warning-fill') + num('warning-filled') <= 0.15, 'the inside is solid again');
});

// The owner's call (Dec 27): a Boss ships with its own fight music. A Boss is a block with a `brain` and a `line`
test('every new-world Boss names its own music', () => {
  const lines = list('src', /\.js$/).flatMap((f) => read(`src/${f}`).split('\n')).filter((l) => /name: '.+brain: \w+, line: '/.test(l));
  assert.ok(lines.length >= 4);
  const tracks = lines.map((l) => /track: '([^']+)'/.exec(l)?.[1]);
  lines.forEach((l, i) => assert.ok(tracks[i], `no track: ${l.trim().slice(0, 80)}`));
  assert.equal(new Set(tracks).size, tracks.length, 'two Bosses share a track');
});
