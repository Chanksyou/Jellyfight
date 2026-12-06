// Real-scale audit: measures the apartment's named pieces in every act and prints them beside a short table of
// real sizes, flagging any more than 15% outside its range. It changes nothing in the game: a fix means a re-export
// and a re-bake, so it is the owner's call.
//
//   node tools/scale-audit.mjs                 all four acts, a table of what is off on screen
//   node tools/scale-audit.mjs --all           every piece in the table, not only the ones that are off
//   node tools/scale-audit.mjs --out=FILE      also write the report as Markdown
//
// Uses the test runner's Playwright (tests/lib.mjs). Sizes are metres of the piece's world box ('h' its height,
// 'long' its longest side), instances of one piece are each measured and the worst reported.
import fs from 'node:fs';
import { start, openGame } from '../tests/lib.mjs';

// name (the piece's name in the apartment, spaces as underscores) -> [what, min, max] in metres
export const REAL = {
  Mug: ['h', 0.08, 0.11], Glass_cup: ['h', 0.09, 0.13], Mason_jar: ['h', 0.1, 0.18], Juice_glass: ['h', 0.08, 0.13],
  Kettle: ['h', 0.17, 0.27], Paper_towels: ['h', 0.25, 0.4], Soap_dispenser: ['h', 0.14, 0.24], Lotion_bottle: ['h', 0.14, 0.24],
  Spray_bottle: ['h', 0.2, 0.3], Mouthwash: ['h', 0.15, 0.3], Small_bottle: ['h', 0.08, 0.2],
  'door-front': ['h', 1.95, 2.15], 'door-bedroom': ['h', 1.95, 2.15], 'door-bath': ['h', 1.95, 2.15], 'door-coat': ['h', 1.95, 2.15], 'door-laundry': ['h', 1.95, 2.15],
  Corduroy_sofa: ['long', 1.7, 2.3], Glass_coffee_table: ['h', 0.38, 0.5], Bed: ['long', 1.85, 2.15], Lounge_chair: ['h', 0.7, 1.0],
  Refrigerator: ['h', 1.6, 1.95], Bathtub: ['long', 1.4, 1.8], Task_chair: ['h', 0.85, 1.25], Standing_desk: ['long', 1.1, 1.8],
  Nightstand: ['h', 0.45, 0.65], Blue_pillow: ['long', 0.35, 0.6], Gray_towel: ['h', 0.5, 1.4], Dish_cloth: ['h', 0.2, 0.45],
};
const args = process.argv.slice(2), out = args.find((a) => a.startsWith('--out='))?.slice(6);
const env = await start();
const found = new Map();   // name -> { act, size }[]
try {
  for (const act of [1, 2, 3, 4]) {
    const { page } = await openGame(env, { act: { act } });
    const rows = await page.evaluate(async (names) => {
      const THREE = await import('three');
      const base = (n) => n.replace(/(\.\d+|_\d+)+$/, ''), got = [];
      APT.scene.updateMatrixWorld(true);
      APT.scene.traverse((o) => {
        const n = base(o.name);
        if (!names.includes(n) || o.isMesh) return;
        const b = new THREE.Box3().setFromObject(o), s = b.getSize(new THREE.Vector3());
        if (b.isEmpty()) return;
        got.push({ name: n, h: s.y, long: Math.max(s.x, s.y, s.z) });
      });
      return got;
    }, Object.keys(REAL));
    for (const r of rows) (found.get(r.name) || found.set(r.name, []).get(r.name)).push({ act, h: r.h, long: r.long });
    await page.close?.();
  }
} finally { await env.close(); }

const lines = ['| Piece | Measures | Real range | Off by |', '|---|---|---|---|'];
let off = 0;
for (const [name, [what, lo, hi]] of Object.entries(REAL)) {
  const list = found.get(name) || [];
  if (!list.length) { if (args.includes('--all')) lines.push(`| ${name} | not found | ${lo}-${hi} m | |`); continue; }
  const worst = list.map((r) => ({ ...r, v: r[what] })).sort((a, b) => Math.abs(b.v - (lo + hi) / 2) - Math.abs(a.v - (lo + hi) / 2))[0];
  const pct = worst.v < lo ? (lo - worst.v) / lo : worst.v > hi ? (worst.v - hi) / hi : 0;
  if (pct > 0.15) off++;
  if (pct > 0.15 || args.includes('--all')) lines.push(`| ${name} (act ${worst.act}) | ${what} ${worst.v.toFixed(3)} m | ${lo}-${hi} m | ${pct ? (pct * 100).toFixed(0) + '%' : 'in range'} |`);
}
const report = `# Real-scale audit\n\n${off} of ${Object.keys(REAL).length} pieces are more than 15% outside their real range.\n\n${lines.join('\n')}\n`;
console.log(report);
if (out) fs.writeFileSync(out, report);
