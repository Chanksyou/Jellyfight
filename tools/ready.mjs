// Is this branch ready to push? One command before every push (CLAUDE.md, "The workflow"), so a fault costs
// minutes here and not a 15-minute round of Game checks. It prints only what is wrong; the whole output is in .wrangler/ready.log.
//   node tools/ready.mjs           everything below
//   node tools/ready.mjs --plan    say what it would play, and play nothing
// 1. everything is committed and merges into origin/main   2. a game change has its note in changes/
// 3. which open pull requests touch the same files (a warning)   4. tests/check.mjs
// 5. the stories nearest the changed files, up to BUDGET seconds of them. Game checks still plays every story.
import fs from 'node:fs';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { gate } from './review-gate.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const REPO = 'Chanksyou/Jellyfight', BUDGET = 600;   // seconds as CI measured them; three pages play side by side here
const stem = (f) => path.basename(f, '.js').split('-')[0];

// The stories nearest a change: those in the story files it edits, then those in story files named after a changed
// source file (src/farbell-attacks.js: farbell*.js), until the budget is spent.
//   near(changed paths, { 'farbell.js': text }, { story name: seconds }) gives { names, left, seconds }
export function near(changed, stories, times, budget = BUDGET) {
  const edited = changed.filter((f) => f.startsWith('src/stories/')).map((f) => path.basename(f));
  const stems = new Set(changed.filter((f) => /^src\/[^/]+\.js$/.test(f)).map(stem));
  const files = [...new Set([...edited, ...Object.keys(stories).filter((f) => stems.has(stem(f)))])].filter((f) => stories[f]);
  const names = new Set(), left = new Set();
  let seconds = 0;
  for (const f of files) {
    const base = path.basename(f, '.js');
    const quoted = [...stories[f].matchAll(/['"`]([a-z0-9-]+\/[a-z0-9-]+)['"`]/g)].map((m) => m[1]).filter((n) => n in times || stories[f].includes(`story('${n}'`));
    // names a helper puts together: coast/farbell-… in farbell.js, or veilcrane/… in a veilcrane.js that spells out none
    const own = Object.keys(times).filter((n) => n.split('/')[1]?.startsWith(`${base}-`) || (!quoted.length && n.startsWith(`${base}/`)));
    for (const n of new Set([...quoted, ...own])) {
      if (names.has(n)) continue;
      const s = times[n] ?? 0.45;
      if (seconds + s > budget) { left.add(n); continue; }
      names.add(n); seconds += s;
    }
  }
  return { names: [...names], left: [...left], seconds: Math.round(seconds) };
}

// a change players could notice needs its note (changes/README.md)
export const needsNote = (changed) => changed.some((f) => /^(src|content|assets)\/|^index\.html$/.test(f) && !f.startsWith('src/stories/'))
  && !changed.some((f) => /^changes\/(?!README).+\.md$/.test(f));

const run = (cmd, args) => spawnSync(cmd, args, { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 28 });

async function main() {
  const plan = process.argv.includes('--plan'), started = Date.now(), problems = [];
  const git = (...a) => { const r = run('git', a); if (r.status) throw new Error(`git ${a.join(' ')}: ${r.stderr}`); return r.stdout.trim(); };
  git('fetch', '-q', 'origin', 'main');
  const branch = git('rev-parse', '--abbrev-ref', 'HEAD'), base = git('merge-base', 'origin/main', 'HEAD');
  const changed = git('diff', '--name-only', '--no-renames', base, 'HEAD').split('\n').filter(Boolean);
  if (!changed.length) { console.log('Nothing committed that origin/main lacks.'); process.exit(1); }

  if (git('status', '--porcelain')) problems.push('uncommitted files: commit them, or this checks something else than you push');
  const merge = run('git', ['merge-tree', '--write-tree', '--name-only', '--no-messages', 'origin/main', 'HEAD']);
  if (merge.status === 1) problems.push(`conflicts with main, so GitHub would run no checks: merge origin/main first (${merge.stdout.trim().split('\n').slice(1).join(', ')})`);
  else if (merge.status) console.log(`Not checked: conflicts with main (${merge.stderr.trim().split('\n')[0]})`);
  if (needsNote(changed)) problems.push('no note in changes/ for a game change (changes/README.md)');

  const status = Object.fromEntries(git('diff', '--name-status', '--no-renames', base, 'HEAD').split('\n').map((l) => l.split('\t').reverse()));
  const g = gate(changed.map((f) => ({ filename: f, status: status[f] === 'M' ? 'modified' : 'added', patch: f.endsWith('.kdl') ? git('diff', '-U0', base, 'HEAD', '--', f).split('\n').filter((l) => !/^(diff|index|---|\+\+\+)/.test(l)).join('\n') : '' })), branch);

  const open = run('gh', ['api', `repos/${REPO}/pulls?state=open&per_page=100`, '--jq', '.[]|[.number,.head.ref,.title]|@tsv']);
  if (open.status) console.log('Not checked: open pull requests on the same files (gh is missing or refused)');
  else for (const [n, ref, title] of open.stdout.split('\n').filter(Boolean).map((l) => l.split('\t'))) {
    if (ref === branch) continue;
    const theirs = run('gh', ['api', `repos/${REPO}/pulls/${n}/files?per_page=100`, '--jq', '.[].filename']).stdout.split('\n');
    const same = changed.filter((f) => theirs.includes(f));
    if (same.length) console.log(`Overlap: #${n} (${title}) also changes ${same.slice(0, 4).join(', ')}${same.length > 4 ? ` and ${same.length - 4} more` : ''}`);
  }

  const dir = path.join(ROOT, 'src/stories'), stories = Object.fromEntries(fs.readdirSync(dir).filter((f) => f.endsWith('.js')).map((f) => [f, fs.readFileSync(path.join(dir, f), 'utf8')]));
  const pick = near(changed, stories, JSON.parse(fs.readFileSync(path.join(ROOT, 'tests/story-times.json'), 'utf8')));
  console.log(`${changed.length} files changed. Nearest stories: ${pick.names.length} (about ${pick.seconds} s of play)${pick.left.length ? `, ${pick.left.length} more left to Game checks` : ''}`);
  if (plan) { console.log(pick.names.join(',')); process.exit(problems.length ? (console.log(problems.map((p) => `✗ ${p}`).join('\n')), 1) : 0); }

  // the slow part only once the quick part is right, both halves side by side
  let log = '';
  const play = (what, args) => new Promise((done) => {
    const p = spawn(process.execPath, args, { cwd: ROOT });
    let out = '';
    for (const pipe of [p.stdout, p.stderr]) pipe.setEncoding('utf8').on('data', (d) => { out += d; });
    p.on('error', (e) => { out += e.stack; }).on('close', (code) => {
      log += `\n=== ${what}\n${out}`;
      const lines = out.split('\n'), bad = lines.flatMap((l, i) => (/^\s*(✗|✖|not ok)/.test(l) ? [l, lines[i + 1] || ''] : []));
      if (code !== 0) problems.push(`${what} failed\n${(bad.length ? bad.slice(0, 24) : lines.slice(-8)).join('\n').slice(0, 3000)}`);
      done();
    });
  });
  if (!problems.length) await Promise.all([play('tests/check.mjs', ['tests/check.mjs']), pick.names.length && play('the nearest stories', ['tests/run.mjs', pick.names.join(','), '--no-mobile'])]);
  fs.mkdirSync(path.join(ROOT, '.wrangler'), { recursive: true });
  fs.writeFileSync(path.join(ROOT, '.wrangler/ready.log'), log);
  if (problems.length) { console.log(`${problems.map((p) => `✗ ${p}`).join('\n')}\nNot ready. Fix all of it, then run this again before you push.`); process.exit(1); }
  console.log(`Ready: ${git('rev-parse', '--short', 'HEAD')}, ${pick.names.length} nearest stories passed, ${g.review ? 'needs a cross-review' : 'no review needed'} (${Math.round((Date.now() - started) / 1000)} s). Paste this line in the pull request.`);
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) await main();
