// The Review gate (.github/workflows/review-gate.yml): which pull requests need the other agent's
// review (.claude/skills/cross-review/SKILL.md), and who that is. Pure functions plus a small CLI:
//   node tools/review-gate.mjs <files.json> <branch>   (files.json: GitHub's pull request files list)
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

// claude/ branches are reviewed by Antigravity; ag/, codex/ and any other branch by Claude
export const reviewerLabel = (branch) => (/^claude\//.test(branch) ? 'review:antigravity' : 'review:claude');

export function gate(files, branch) {
  const why = files.map(needsReview).filter(Boolean);
  return { review: why.length > 0, label: why.length ? reviewerLabel(branch) : '', why: why.slice(0, 10) };
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const [, , list, branch = ''] = process.argv;
  process.stdout.write(JSON.stringify(gate(JSON.parse(fs.readFileSync(list, 'utf8')), branch)) + '\n');
}
