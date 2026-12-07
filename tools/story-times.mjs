// Each story's time in CI, for tests/run.mjs to deal the shards by (tests/story-times.json).
// Refresh it from a green main run's story logs (the Actions job logs, or the ci-stories.log artifacts):
//   node tools/story-times.mjs shard1.log shard2.log …
import fs from 'node:fs';

const times = {};
for (const f of process.argv.slice(2)) {
  for (const m of fs.readFileSync(f, 'utf8').matchAll(/[✓✗] (\S+) {2}\((\d+) ms\)/g)) times[m[1]] = Math.max(times[m[1]] || 0, +m[2]);
}
if (!Object.keys(times).length) throw new Error('no story lines ("✓ name  (N ms)") in the logs given');
const sorted = Object.fromEntries(Object.keys(times).sort().map((k) => [k, Math.round(times[k] / 100) / 10]));   // seconds, to 0.1
fs.writeFileSync(new URL('../tests/story-times.json', import.meta.url), JSON.stringify(sorted, null, 0).replace(/,"/g, ',\n"') + '\n');
console.log(`${Object.keys(sorted).length} story times written to tests/story-times.json`);
