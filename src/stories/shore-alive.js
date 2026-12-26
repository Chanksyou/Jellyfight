// Stories: is the Paleshore alive where the player looks? The first minute of a normal run, its rivers asleep and its bugs coming (src/shore.js `living`; each part's own `living`)
import { G, fresh, ok, step, story } from './kit.js';

const shore = () => G().APT.jungle;
// The jelly goes along the roads by itself: in along the nearest, over the middle and out along the next. `go()` is one step of the game
export function walker() {
  const { player, tpc, input, run } = G(), P = player.position, off = (p) => Math.hypot(p[0] - P.x, p[1] - P.z), out = (l) => (Math.hypot(...l[0]) > Math.hypot(...l.at(-1)) ? l : l.slice().reverse());
  const roads = shore().land.roads.map(out).sort((a, b) => Math.min(...a.map(off)) - Math.min(...b.map(off))), line = [...roads[0], ...roads[1].slice().reverse(), ...roads[2]]; let i = roads[0].reduce((m, p, k) => (off(p) < off(roads[0][m]) ? k : m), 0), n = 0, was = P.clone(), held = 0;
  return () => {
    while (i < line.length - 1 && off(line[i]) < 0.3) i++; let d = Math.atan2(line[i][0] - P.x, line[i][1] - P.z) + Math.PI - tpc.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); tpc.yaw += Math.sign(d) * Math.min(Math.abs(d) * 0.03, 0.022); input.keys = new Set(['KeyW']); run.health = run.maxHealth;
    if (++n % 30 === 0) { held = P.distanceTo(was) < 0.05 ? held + 1 : 0; was.copy(P); if (held) input.jumpQueued = true; if (held > 3) { i = Math.min(line.length - 1, i + 2); held = 0; } }
    step(1);
  };
}

story('shore/the-first-minute-is-alive', {
  about: 'A normal run on the Paleshore, its rivers asleep and its bugs coming, the jelly walking the roads for a minute: something harmless moves in the picture nearly all the time, most often two kinds at once, five kinds and more over the minute, and never four seconds without any.',
  shore: true,
  setup() { fresh({ waves: true }); },
  play() {
    const S = shore(), go = walker(), kinds = {}, asleep = S.awake.toArray().every((a) => a === 0); let looks = 0, moving = 0, two = 0, still = 0, longest = 0, most = 0;
    for (let i = 0; i < 3600; i++) {
      go(); if (i % 30) continue;
      const there = S.living().filter((a) => a.moving), of = new Set(there.map((a) => a.kind)); looks++; for (const k of of) kinds[k] = (kinds[k] ?? 0) + 1;
      if (there.length) { moving++; still = 0; } else longest = Math.max(longest, ++still); two += of.size > 1; most = Math.max(most, there.length);
    }
    const told = Object.fromEntries(Object.entries(kinds).map(([k, n]) => [k, `${Math.round(n / looks * 100)}%`]));
    return ok(asleep && moving > looks * 0.9 && two > looks * 0.6 && Object.keys(kinds).length >= 5 && longest <= 8, { asleep, moving: Math.round(moving / looks * 100), two: Math.round(two / looks * 100), longest: longest * 0.5, most, told });
  },
});
