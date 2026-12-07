// Each story's time in CI, for tests/run.mjs to deal the shards by (tests/story-times.json).
// A story's time is the wall clock from the line before it to its own (the Actions log stamps each line),
// so the work between stories (resetting the game, the GPU catching up) counts too; a page's first story
// counts its own time only. Refresh it from a green run's story job logs:
//   node tools/story-times.mjs shard1.log shard2.log …
import fs from 'node:fs';

const times = {};
for (const f of process.argv.slice(2)) {
  let prev = null;
  for (const line of fs.readFileSync(f, 'utf8').split('\n')) {
    const m = /^(\S+Z) (?:[✓✗] (\S+) {2}\((\d+) ms\)|Story shard |.*page crashed|.*was stopped)/.exec(line);
    if (!m) continue;
    const at = Date.parse(m[1]);
    const gap = prev == null ? 0 : at - prev;   // over a minute more than the story: a page booted between (not the story's)
    if (m[2]) times[m[2]] = gap > +m[3] + 60000 ? +m[3] : Math.max(+m[3], gap);
    prev = m[2] ? at : null;   // a shard's start, a crash or a hang: the next story's page is fresh
  }
}
if (!Object.keys(times).length) throw new Error('no timestamped story lines ("<time> ✓ name  (N ms)") in the logs given');
const sorted = Object.fromEntries(Object.keys(times).sort().map((k) => [k, Math.round(times[k] / 100) / 10]));   // seconds, to 0.1
fs.writeFileSync(new URL('../tests/story-times.json', import.meta.url), JSON.stringify(sorted, null, 0).replace(/,"/g, ',\n"') + '\n');
console.log(`${Object.keys(sorted).length} story times written to tests/story-times.json`);
