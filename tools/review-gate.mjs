// The Review gate (.github/workflows/review-gate.yml): which pull requests need a fresh
// agent's review (.claude/skills/cross-review/SKILL.md) before they merge. Pure functions plus a small CLI:
//   node tools/review-gate.mjs <files.json>   (files.json: GitHub's pull request files list)
// prints { review, label, why }. No dependencies, no network.
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';

// Changes Game checks can judge alone. Everything else (src/, worker/, tests/, tools/, .github/,
// index.html, vendor/, a new or reworded content line, a file nobody listed here) gets a review.
const FREE = [
  /\.md$/,                       // docs, skills, notes, README, CHANGELOG
  /^docs\//,
  /^changes\//,
  /^content\/look\.css$/,        // look values
  /^assets\//,                   // baked data, textures, sounds, models
  /^src\/layout-baked\.js$/,     // a layout bake (tools/bake-layout.mjs)
];

const shape = (line) => line.slice(1).replace(/-?\d+(?:\.\d+)?/g, '#').trim();

// true when a content file's patch only changes numbers on lines that already exist
export function numbersOnly(patch) {
  if (typeof patch !== 'string') return false;   // GitHub leaves out very large patches
  const minus = [], plus = [];
  for (const line of patch.split('\n')) {
    if (line.startsWith('@@')) continue;
    if (line.startsWith('-')) minus.push(shape(line));
    else if (line.startsWith('+')) plus.push(shape(line));
  }
  minus.sort(); plus.sort();
  return minus.length === plus.length && minus.every((s, i) => s === plus[i]);
}

// why this file needs a review, or '' when it doesn't
export function needsReview(file) {
  const name = file.filename;
  if (FREE.some((re) => re.test(name))) return '';
  if (/^content\/[^/]+\.kdl$/.test(name) && file.status === 'modified' && numbersOnly(file.patch)) return '';
  if (/^content\/[^/]+\.kdl$/.test(name)) return `${name}: new or changed words, not just numbers`;
  return `${name}: code`;
}

// The owner's call (Dec 30 2026): a review from this many changed lines up, added and removed, in the files above that need one.
// Reviews asked for fixes on 18 of 30 changes over 400 lines, and on 3 of 28 under 100.
export const LINES = 100;
export function gate(files) {
  const need = files.filter(needsReview), lines = need.reduce((n, f) => n + (f.changes ?? LINES), 0);   // no count: assume a big one
  const review = need.length > 0 && lines >= LINES;
  return { review, lines, label: review ? 'review:claude' : '', why: review ? need.map(needsReview).slice(0, 10) : [] };
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const [, , list] = process.argv;
  process.stdout.write(JSON.stringify(gate(JSON.parse(fs.readFileSync(list, 'utf8')))) + '\n');
}
