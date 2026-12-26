// Each story's time in CI, for tests/run.mjs to deal the shards by (tests/story-times.json).
// A story's time is the wall clock from the line before it to its own (the Actions log stamps each line),
// so the work between stories (resetting the game, the GPU catching up, up to 5 minutes in act 3) counts too;
// a page's first story counts its own time only. A page's opening is timed the same way (`boot <page>`), when it
// isn't the one its shard began with. One runner can be twice as slow as the next, so give it the story job logs of
// several recent runs (open pull requests' too, for the stories they add): each time is the median of those seen.
//   node tools/story-times.mjs run1-shard1.log run1-shard2.log … run2-shard1.log …
import fs from 'node:fs';

const seen = {}, see = (k, ms) => (seen[k] ||= []).push(ms);
for (const f of process.argv.slice(2)) {
  let prev = null;
  for (const line of fs.readFileSync(f, 'utf8').split('\n')) {
    const m = /^(\S+Z) (?:[✓✗] (\S+) {2}\((\d+) ms\)|Story shard |Page (\S+) is open|.*page crashed|.*was stopped)/.exec(line);
    if (!m) continue;
    const at = Date.parse(m[1]);
    if (m[2]) see(m[2], Math.max(+m[3], prev == null ? 0 : at - prev));
    if (m[4] && prev != null) see(`boot ${m[4]}`, at - prev);
    prev = m[2] ? at : null;   // a page opened, a shard's start, a crash or a hang: the next story's page is fresh
  }
}
if (!Object.keys(seen).length) throw new Error('no timestamped story lines ("<time> ✓ name  (N ms)") in the logs given');
const median = (a) => a.sort((x, y) => x - y)[a.length >> 1];
const sorted = Object.fromEntries(Object.keys(seen).sort().map((k) => [k, Math.round(median(seen[k]) / 100) / 10]));   // seconds, to 0.1
fs.writeFileSync(new URL('../tests/story-times.json', import.meta.url), JSON.stringify(sorted, null, 0).replace(/,"/g, ',\n"') + '\n');
console.log(`${Object.keys(sorted).length} times written to tests/story-times.json`);
