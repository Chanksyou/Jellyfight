// README.md keeps one sentence per line. Markdown renders a single line break as a space, so the
// page looks the same, but two pull requests that edit different sentences of one paragraph or
// bullet no longer touch the same line, and git merges them without a conflict.
//
// The map (docs/agents/map/*.md) goes further, one fact per line: its lines also end at ";" and
// between the files of a list, since most edits there add a clause or a file.
//
//   node tools/one-sentence.mjs      rewrap README.md and the map (node tests/check.mjs fails until you do)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const README = path.join(ROOT, 'README.md'), MAP = path.join(ROOT, 'docs/agents/map');
export const mapFiles = () => fs.readdirSync(MAP).filter((f) => f.endsWith('.md')).map((f) => path.join(MAP, f));

// a sentence ends at . ? or ! (and any closing marks after it), then a space, then a capital
const END = /[.?!][)"'*_]*$/;
const NOT_AN_END = /(?:^|[\s(])(?:e\.g|i\.e|vs|etc|cf|approx|[A-Z])\.$/;
// a line must not start with what Markdown would read as a list, heading, quote, table or HTML
const RISKY = /^(?:[-+*>#|<=]|\d+[.)])/;

function splitLine(line) {
  const item = /^(\s*)([-*+]|\d+[.)])\s+/.exec(line);
  const indent = item ? ' '.repeat(item[0].length) : /^\s*/.exec(line)[0];
  const out = [];
  let start = 0, code = false;
  for (let i = 0; i < line.length; i++) {
    if (line[i] === '`') { code = !code; continue; }
    if (code || line[i] !== ' ' || !END.test(line.slice(start, i)) || NOT_AN_END.test(line.slice(start, i))) continue;
    let j = i; while (line[j] === ' ') j++;
    const next = line.slice(j);
    if (!/^(?:\*\*|["(_])?[A-Z]/.test(next) || RISKY.test(next)) continue;
    out.push(line.slice(start, i));
    start = j; i = j - 1;
  }
  out.push(line.slice(start));
  return out.map((s, k) => (k ? indent + s : s).trimEnd() + (k === out.length - 1 ? line.match(/ {2,}$/)?.[0] || '' : ''));
}

export function oneSentencePerLine(text) {
  let fence = false;
  return text.split('\n').flatMap((line) => {
    if (/^\s*(```|~~~)/.test(line)) { fence = !fence; return [line]; }
    if (fence || /^\s*(#|\||<)/.test(line) || /^( {4}|\t)/.test(line) && !/^\s*([-*+]|\d+[.)])\s/.test(line)) return [line];
    return splitLine(line);
  }).join('\n');
}

export function oneFactPerLine(text) {
  return text.split('\n').flatMap((line) => {
    if (/^\s*(#|\||<)/.test(line)) return [line];
    const out = [];
    let start = 0, code = false;
    for (let i = 0; i < line.length; i++) {
      if (line[i] === '`') { code = !code; continue; }
      if (code || line[i] !== ' ' || i <= start) continue;
      const done = line.slice(start, i), next = line.slice(i + 1);
      const ends = done.endsWith(';') || END.test(done) && !NOT_AN_END.test(done) && /^(?:\*\*|["(_])?[A-Z`]/.test(next)
        || done.endsWith('),') && next.startsWith('`') || done.endsWith(',') && /^`(?:src|content|assets|tools)\//.test(next);
      if (ends && next && !RISKY.test(next)) { out.push(done); start = i + 1; }
    }
    return [...out, line.slice(start).trimEnd()];
  }).join('\n');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  fs.writeFileSync(README, oneSentencePerLine(fs.readFileSync(README, 'utf8')));
  for (const f of mapFiles()) fs.writeFileSync(f, oneFactPerLine(fs.readFileSync(f, 'utf8')));
}
