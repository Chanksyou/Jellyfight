// Stories: the Morrowstrand's life in the water: fish, rays, and the Loosed (src/coast-swimmers.js), played on coast number 7. Shared helpers are in ./kit.js and ./coast.js; src/stories.js imports this file in order.
import { G, V, fresh, ok, record, spawn, step, story, tp } from './kit.js';
import { coast, stand } from './coast.js';
import { PLAY } from '../jungle-land.js';
import { makeCoast } from '../coast-land.js';
import { Swell } from '../coast-swell.js';
import { Life } from '../coast-swimmers.js';

const r3 = (v) => +v.toFixed(3), life = () => coast().parts.find((p) => p.life).life, wide = (l) => Math.max(Math.abs(l.x), Math.abs(l.z)), P = () => G().player.position;
const apart = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), nearest = (list) => Math.min(...list.map((o) => apart(o, P())));
// wade from (x, z) by (dx, dz), at the jelly's own pace
const wade = (x, z, dx, dz, each) => { const n = Math.ceil(Math.hypot(dx, dz) / 0.42 * 60); for (let i = 0; i <= n; i++) { const X = x + dx * i / n, Z = z + dz * i / n; tp(X, coast().land.at(X, Z) + 0.01, Z, 0); step(1); each?.(); } };
const calm = () => { fresh({ bubbles: false, lash: false, elites: false }); step(2); };      // (the first tick is a new night: it makes them all again)

story('coast/what-swims-stays-under-water', {
  about: 'On six coasts, for a minute and a half with a long wave in it that draws the sea off, no fish and no ray is ever out of the water or in the sand, with the jelly wading among them.',
  coast: true,
  setup() { calm(); },
  play() {
    const maps = Array.from({ length: 6 }, (_, i) => {
      const land = makeCoast(i + 1), swell = new Swell(land), L = new Life(land, swell, i + 1), at = { x: 0, y: 0, z: 0 }, w = { P: at, bugs: [], fear: () => 0, dawn: 0, look: 0 }, seen = { fish: 9, bed: 9, ray: 9, beds: L.beds.length, out: L.loosed.length };
      for (let t = 0; t < 90; t += 1 / 30) {
        swell.set(t, t > 35 ? t - 50 : -1e3, t > 35 && t < 75 ? 1 : 0); const { hole } = L.places[t % 40 < 20 ? 'quills' : 'kelp']; at.x = hole.x + 0.4 * Math.cos(t * 0.8) * Math.sin(t * 0.21); at.z = hole.z + 0.4 * Math.sin(t * 0.8); at.y = land.at(at.x, at.z); L.step(1 / 30, w);
        for (const g of L.fish) { const top = swell.level(g.x, g.z); seen.fish = Math.min(seen.fish, top - g.y - (g.flick > 0 ? 0 : g.long * 0.08)); seen.bed = Math.min(seen.bed, g.y - land.at(g.x, g.z)); }      // (one that turns over at the top may show its side)
        for (const r of L.rays) seen.ray = Math.min(seen.ray, swell.level(r.x, r.z) - r.y);
      }
      return Object.fromEntries(Object.entries(seen).map(([k, v]) => [k, r3(v)]));
    });
    return ok(maps.every((m) => m.fish >= 0 && m.bed > 0.002 && m.ray > 0.004 && m.beds >= 6 && m.out >= 10 && m.out <= 20), { maps });
  },
});

story('coast/a-shoal-parts-round-the-jelly', {
  about: 'Wading through a shoal opens it: no fish is touched, and it closes up again behind.',
  coast: true,
  setup() { calm(); },
  play() {
    const L = life(), s = L.shoals[2], spread = () => s.list.reduce((n, g) => n + apart(g, s), 0) / s.list.length; stand(0, 2.6); step(120); s.gx = s.place.hole.x; s.gz = s.place.hole.z; s.hang = true; s.t = 60; step(60 * 9);
    const whole = spread(), x = s.x, z = s.z; let close = 9, open = 0; wade(x - 0.5, z, 1, 0, () => { close = Math.min(close, nearest(s.list)); if (apart(P(), s) < 0.12) open = Math.max(open, spread()); });
    stand(0, 2.6); step(60 * 5); const after = spread();
    return ok(close > 0.05 && open > whole * 1.15 && after < whole * 1.4, { close: r3(close), whole: r3(whole), open: r3(open), after: r3(after) });
  },
});

story('coast/fish-bolt-from-a-bug', {
  about: 'A corrupted bug over the water sends a shoal off: a moment later no fish is near it, and the shoal has gone somewhere else.',
  coast: true,
  setup() { calm(); },
  play() {
    const L = life(), s = L.shoals[0]; stand(0, 2.6); step(60); const x = s.x, z = s.z, e = spawn('firefly', V(x, 0.08, z), { still: true, hp: 1e5 }); let fast = 0;
    step(60 * 4, () => { for (const g of s.list) fast = Math.max(fast, Math.hypot(g.vx, g.vz)); }); const left = Math.min(...s.list.map((g) => apart(g, e.pos)));
    return ok(fast > 0.35 && left > 0.15 && Math.hypot(s.x - x, s.z - z) > 0.3, { fast: r3(fast), left: r3(left), went: r3(Math.hypot(s.x - x, s.z - z)) });
  },
});

story('coast/a-ray-lies-down-elsewhere', {
  about: 'A ray in the sand of the lagoon stays there till the jelly wades up to it, then goes up in a puff of sand and lies down again in another of its places, out of its way.',
  coast: true,
  setup() { calm(); },
  play() {
    const L = life(), r = L.rays[0], said = record('coast_sound'), sand = coast().parts.find((p) => p.life).grains; for (const o of L.rays) o.t = 999; stand(0, 2.6); step(60 * 3); const stayed = r.lies && r.bury === 1, x = r.x, z = r.z;
    let up = -1, i = 0, puff = 0; wade(x - 0.6, z, 0.5, 0, () => { i++; if (!r.lies && up < 0) { up = apart({ x, z }, P()); puff = sand.filter((g) => g.sand && g.t < g.life).length; } });
    const took = step(60 * 12, () => r.lies && r.bury === 1);
    return ok(stayed && up > 0.08 && up < 0.3 && puff >= 8 && r.lies && Math.hypot(r.x - x, r.z - z) > 0.15 && nearest([r]) > 0.24 && said.some((q) => q.kind === 'ray-lift') && new Set(L.rays.map((o) => o.bed)).size === L.rays.length, { stayed, up: r3(up), puff, took, went: r3(Math.hypot(r.x - x, r.z - z)), from: r3(nearest([r])) });
  },
});

story('coast/the-loosed-keep-to-the-sea', {
  about: 'Out past the breakers drift 10 to 20 of the Loosed; no more than two come into the bay, each of those smaller than the smallest bug, none ever within half a meter of the jelly, wherever it goes; and at dawn they are a little nearer.',
  coast: true,
  setup() { calm(); },
  play() {
    const M = coast(), L = life(), { hole } = L.places.kelp, sea = L.loosed.filter((l) => !l.bay), far = () => sea.reduce((n, l) => n + Math.hypot(l.x, l.z), 0) / sea.length; let near = 9, most = 0, outer = 9, came = 0, fast = 0;
    const look = () => { near = Math.min(near, nearest(L.loosed)); most = Math.max(most, L.loosed.filter((l) => wide(l) < PLAY).length); outer = Math.min(outer, ...sea.map(wide)); for (const l of L.loosed) { if (l.at && l.show > 0.1) fast = Math.max(fast, apart(l, l.at) * 60); l.at = { x: l.x, z: l.z }; } };
    stand(0, 0.8); step(60 * 5, () => { look(); came = Math.max(came, L.loosed.filter((l) => wide(l) < PLAY).length); }); const night = far();
    const [bx, bz] = [Math.sign(hole.x) * (Math.abs(hole.x) > 2), Math.sign(hole.z) * (Math.abs(hole.z) > 2)]; wade(bx, bz, bx * 2.5, bz * 2.5, look); step(60 * 3, look); for (const { to } of L.loosed.filter((l) => l.bay).map((l) => l.bay)) { stand(...to); step(30, look); }      // (wading out to where they were, and put down there)
    for (const i of [0, 1, 2]) M.wake(i, 1); step(60 * 20); const dawn = far(); M.sleep();      // (and night again for whoever plays next)
    const small = Math.max(...L.loosed.filter((l) => l.bay).map((l) => 2 * l.size));      // (a bell is two of its sizes wide)
    return ok(small < 0.05 && L.loosed.length >= 10 && L.loosed.length <= 20 && sea.length >= L.loosed.length - 2 && came >= 1 && most <= 2 && outer > 4.4 && near > 0.5 && fast < 0.3 && dawn < night * 0.95 && dawn > night * 0.7, { many: L.loosed.length, small: r3(small), came, most, outer: r3(outer), near: r3(near), fast: r3(fast), night: r3(night), dawn: r3(dawn) });
  },
});

story('coast/far-out-one-thing-at-a-time', {
  about: 'Over ten minutes the far back comes up a few times and the seabirds go by, never both at once; the back is heard once each time, and what swims is heard no more than three times in any second.',
  coast: true,
  setup() { calm(); },
  play() {
    const { land } = coast(), swell = new Swell(land), heard = [], L = new Life(land, swell, 7, (kind) => heard.push([kind, L.t])), w = { P: V(0, 0, 0), bugs: [], fear: () => 0, dawn: 0, look: Math.atan2(land.sun.z, land.sun.x) }; let backs = 0, birds = 0, both = 0, up = false, by = false, near = 99;
    for (let t = 0; t < 600; t += 1 / 20) { swell.set(t); const { hole } = L.places[t % 60 < 30 ? 'quills' : 'kelp']; w.P.set(hole.x + 0.4 * Math.cos(t * 0.6), 0, hole.z + 0.4 * Math.sin(t * 0.6)); L.step(1 / 20, w); const a = L.back.t >= 0, b = L.birds.t >= 0; both += a && b; backs += a && !up; birds += b && !by; up = a; by = b; if (a) near = Math.min(near, Math.hypot(L.back.x, L.back.z)); if (b) near = Math.min(near, Math.hypot(L.birds.x, L.birds.z)); }
    const blows = heard.filter(([k]) => k === 'far-blow').length, busy = Math.max(...heard.map(([, t]) => heard.filter(([, q]) => q >= t && q < t + 1).length));
    return ok(!both && backs >= 3 && backs <= 7 && birds >= 2 && birds <= 6 && Math.abs(blows - backs) <= 1 && near > 13 && busy <= 3 && heard.length < 300, { backs, birds, both, blows, near: r3(near), busy, heard: heard.length });
  },
});

story('coast/a-new-night-puts-the-swimmers-back', {
  about: 'After a while of wading among them, a new night has every fish, ray and drifting jelly where the last one began, and nothing far out.',
  coast: true,
  setup() { calm(); },
  play() {
    const M = coast(), { run } = G(), L = life(), again = () => { run.t = 0; run.stage.tick(run, 0); M.ran = 5; run.stage.tick(run, 0); }, where = () => [...L.fish, ...L.rays, ...L.loosed].map((o) => [r3(o.x), r3(o.z)].join()); again(); const first = where(), { hole } = L.places.quills;
    wade(hole.x - 0.6, hole.z, 1.2, 0); step(60 * 5); const moved = where().filter((q, i) => q !== first[i]).length; L.back.t = 3; again(); const same = where().every((q, i) => q === first[i]);
    return ok(moved > first.length * 0.8 && same && L.back.t < 0 && L.birds.t < 0, { moved, of: first.length, same });
  },
});
