// Stories: is the Paleshore alive where the player looks? The first minute of a normal run, its rivers asleep and its bugs coming (src/shore.js `living`; each part's own `living`)
import { G, fresh, ok, step, story, tp } from './kit.js';

const shore = () => G().APT.jungle;
// The jelly goes along the roads by itself: in along the nearest, over the middle, out along the next, back, and out along the last: never across country from one road's end to another's, where something may stand in the way. `go()` is one step of the game
export function walker() {
  const { player, tpc, input, run } = G(), P = player.position, off = (p) => Math.hypot(p[0] - P.x, p[1] - P.z), out = (l) => (Math.hypot(...l[0]) > Math.hypot(...l.at(-1)) ? l : l.slice().reverse());
  const roads = shore().land.roads.map(out).sort((a, b) => Math.min(...a.map(off)) - Math.min(...b.map(off))), line = [...roads[0], ...roads[1].slice().reverse(), ...roads[1], ...roads[2].slice().reverse()]; let i = roads[0].reduce((m, p, k) => (off(p) < off(roads[0][m]) ? k : m), 0), n = 0, was = P.clone(), held = 0;
  return () => {
    while (i < line.length - 1 && off(line[i]) < 0.3) i++; let d = Math.atan2(line[i][0] - P.x, line[i][1] - P.z) + Math.PI - tpc.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); tpc.yaw += Math.sign(d) * Math.min(Math.abs(d) * 0.03, 0.022); input.keys = new Set(['KeyW']); run.health = run.maxHealth;
    if (++n % 30 === 0) { held = P.distanceTo(was) < 0.05 ? held + 1 : 0; was.copy(P); if (held) input.jumpQueued = true; if (held > 3) { i = Math.min(line.length - 1, i + 2); held = 0; } }
    step(1);
  };
}

story('shore/the-first-minute-is-alive', {
  about: 'A normal run on the Paleshore, its rivers asleep and its bugs coming, the jelly walking the roads for a minute: something harmless moves in the picture nearly all the time, most often two kinds at once, five kinds and more over the minute, and never four seconds without any.',
  shore: true,
  setup() { fresh({ waves: true }); shore().sleep(); },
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

story('shore/life-gives-a-great-fight-room', {
  about: 'An Elite that sleeps is nobody\'s business. Once it is awake beside the jelly, and when a Boss is, the Saltlings go within a few seconds and stay away, the small crabs near it are down their holes, and the shore\'s sound draws in; when it is over they come again.',
  shore: true,
  setup() { fresh({ elites: false, bubbles: false }); G().tpc.pitch = 1.05; },
  play() {
    const S = shore(), { player, enemies } = G(), P = player.position, F = shore().parts.find((p) => p.trail);
    const looks = (secs) => { let n = 0; step(secs * 60, () => { n += F.state !== 'away' && [...Array(F.many).keys()].some((i) => S.view.sees(F.x[i], F.y[i], F.z[i])); return false; }); return n / secs / 60; };
    const calm = () => { step(120); return S.hears(P).calm; };
    const at = P.clone(); at.x += 0.5; at.y = S.land.at(at.x, at.z);
    const elite = { position: at, r: 0.12, hp: 9, awake: false, state: 'idle', dead: false, damage() {} }, e = enemies.addProxy(elite), before = [looks(25), calm()], minded = S.view.foes.includes(e);
    elite.awake = true; step(420); const fight = [looks(20), calm()]; e.dead = true; step(60); const after = [looks(30), calm()];
    const boss = enemies.addProxy({ position: at, r: 0.3, hp: 9, dead: false, damage() {} }); step(420); const bossFight = [looks(10), calm()]; boss.dead = true; step(30);
    return ok(!minded && before[0] > 0.2 && before[1] > 0.7 && fight[0] === 0 && fight[1] < 0.3 && after[0] > 0.2 && after[1] > 0.7 && bossFight[0] === 0 && bossFight[1] < 0.3, { minded, before, fight, after, bossFight });
  },
});
