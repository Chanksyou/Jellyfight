// Stories: the Morrowstrand's life on the sand: ghost crabs, runners at the waves' edge, and hatchlings (src/coast-walkers.js), played on coast number 7. Shared helpers are in ./kit.js and ./coast.js; src/stories.js imports this file in order.
import * as THREE from 'three';
import { G, V, fresh, ok, record, spawn, step, story } from './kit.js';
import { coast, stand } from './coast.js';
import { makeCoast } from '../coast-land.js';
import { Swell } from '../coast-swell.js';
import { Ground } from '../coast-walk.js';
import { Hatchlings } from '../coast-hatchlings.js';

const HIDDEN = 0.9, DEPTH = 0.006;      // how far down its hole a crab is out of sight; and how deep nothing on foot may ever stand (m)
const walkers = () => coast().parts.find((p) => p.crabs), r3 = (v) => +v.toFixed(3), far = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
// (the sea starts its night over too: where the waves are must not hang on which stories were played before)
const start = () => { const M = coast(); fresh({ bubbles: false, lash: false, elites: false }); M.t = 0; M.swell.uniforms.uLong.value.set(-1e3, 0); M.swell.set(0, -1e3, 0); stand(M.stage.start[0], M.stage.start[2]); walkers().sleep(); return walkers(); };
// `secs` go by on the beach alone, the jelly standing where it is; `each(t)` every frame
const pass = (secs, each) => { const M = coast(), w = walkers(), { player, APT } = G(), L = M.swell.uniforms.uLong.value; for (let i = 0; i < secs * 60; i++) { M.t += 1 / 60; if (L.y > 0) L.x += 1 / 60; M.swell.set(M.t, L.x, L.y); w.update(1 / 60, { player, bugs: [], camera: APT.camera }); if (each?.(i / 60)) return i / 60; } return secs; };
const birdsOf = (w) => w.runners.flocks.flatMap((f) => f.birds), onFoot = (b) => b.mode !== 'fly' && b.mode !== 'land';

story('coast/crabs-bolt-and-come-up-again', {
  about: 'A jelly that comes near a ghost crab makes it freeze, then run for a hole, and every crab round it is gone within two seconds; they stay down while it stands there, and a good while after it has left their eyes come up first, then they do. A corrupted bug sends them down too.',
  coast: true,
  setup() { start(); },
  play() {
    const M = coast(), w = walkers(), { crabs } = w, out = () => crabs.all.filter((c) => c.v[0] < 0.1), one = out().find((c) => out().filter((o) => far(o, c) < 0.45).length > 1) || out()[0], near = () => crabs.all.filter((c) => far(c, G().player.position) < 0.45 && c.v[0] < HIDDEN).length;
    stand(one.x + 0.2, one.z); let froze = 0, ran = 0; const gone = step(60 * 4, () => { if (one.mode === 'freeze' && Math.hypot(one.vx, one.vz) < 0.2) froze++; if (one.mode === 'bolt') ran++; return !near(); }) / 60;
    let peeped = 0; step(60 * 9, () => { peeped += near(); });
    stand(M.stage.start[0], M.stage.start[2]); let eyes = false, first = 0; const back = pass(60, (t) => { if (one.mode === 'peek' && one.v[2] > 0.9 && one.v[0] < 0.3 && one.v[0] > 0.24) { eyes = true; first ||= t; } return one.v[0] < 0.05 && one.mode !== 'in'; });
    // and a bug
    const two = out().find((c) => crabs.all.every((o) => o === c || far(o, c) > 0)), e = two && spawn('firefly', V(two.x + 0.3, M.land.at(two.x, two.z) + 0.08, two.z), { still: true, hp: 1e5 }), bug = two && step(60 * 4, () => two.v[0] > HIDDEN) / 60; if (e) G().enemies.clear();
    return ok(gone < 2 && froze > 3 && ran > 3 && !peeped && eyes && first > 3 && back < 60 && bug < 2.5, { gone: r3(gone), froze, ran, peeped, eyes, first: r3(first), back: r3(back), bug });
  },
});

story('coast/crabs-feed-behind-the-wave', {
  about: 'Left alone, the crabs come out in ones and twos, never all at once; they go down after a wave to feed where it has just been, wave at each other and square up; they are never in more than a film of water; and each always has its own hole on dry sand, where the ground is flat enough for it to lie whole.',
  coast: true,
  setup() { start(); },
  play() {
    const w = walkers(), G_ = w.ground, { all, holes } = w.crabs; let deepest = 0, fed = 0, waved = 0, most = 0;
    pass(120, () => { let up = 0; for (const c of all) { if (c.v[0] > 0.5) continue; up++; deepest = Math.max(deepest, G_.deep(c.x, c.z)); if (c.mode === 'hem' && G_.at(c.x, c.z) < G_.swell.tall(c.x, c.z)) fed++; if (c.mode === 'greet') waved++; } most = Math.max(most, up); });
    const dry = holes.every((h) => G_.at(h.x, h.z) > G_.swell.tall(h.x, h.z) && G_.may(h.x, h.z) === 2), bent = Math.max(...holes.map((h) => w.crabs.bent(h.x, h.z, h.yaw))), apart = Math.min(...holes.map((h, i) => Math.min(...holes.map((o, j) => (i === j ? 9 : far(h, o))))));
    return ok(holes.length >= 10 && dry && bent < 0.0115 && apart > 0.1 && w.crabs.trips > 5 && fed > 200 && waved > 60 && w.crabs.squared > 0 && deepest < DEPTH && most < all.length, { holes: holes.length, dry, bent: r3(bent), apart: r3(apart), trips: w.crabs.trips, fed, waved, squared: w.crabs.squared, deepest: r3(deepest), most });
  },
});

story('coast/the-flock-follows-the-waves', {
  about: 'The runners go down after the water as it draws off and are up out of the way before the next wave, over and over, each a little apart from the rest: they feed on sand a wave has just left, and none is ever caught standing in deep water.',
  coast: true,
  setup() { start(); },
  play() {
    const w = walkers(), G_ = w.ground, { swell, land } = coast(), f = w.runners.flocks.at(-1); f.mode = 'feed'; f.t = 1e3; for (const b of f.birds) b.mode = 'feed'; let deepest = 0, behind = 0, turns = 0, way = 0, low = 9, high = -9, close = 0, pairs = 0;
    pass(90, (t) => {
      let mean = 0; for (const b of birdsOf(w)) if (onFoot(b)) deepest = Math.max(deepest, G_.deep(b.x, b.z)); if (f.mode === 'air' || t < 4) return;
      for (const b of f.birds) { mean += land.shore(b.x, b.z) / f.birds.length; const h = G_.at(b.x, b.z); if (onFoot(b) && h < swell.tall(b.x, b.z) && swell.since(b.x, b.z) > 2.2) behind++; for (const o of f.birds) if (o !== b && onFoot(b) && onFoot(o)) { pairs++; close += far(b, o) < 0.01; } }
      // (out and in: each time the middle of the flock has gone 3 cm the other way)
      low = Math.min(low, mean); high = Math.max(high, mean); if (way >= 0 && mean < high - 0.03) { way = -1; turns++; low = mean; } else if (way <= 0 && mean > low + 0.03) { way = 1; turns++; high = mean; }
    });
    return ok(deepest < DEPTH && turns >= 10 && behind > 1500 && w.runners.lifts === 0 && close < pairs * 0.004, { deepest: r3(deepest), turns, behind, lifts: w.runners.lifts, hops: w.runners.hops, overlapping: r3(close / pairs) });
  },
});

story('coast/the-flock-takes-off-together', {
  about: 'A jelly that comes up to the runners puts all of them in the air within a second, the nearest first; they fly low over the surf, never through the ground, and all come down on dry sand on another beach, away from it.',
  coast: true,
  setup() { start(); },
  play() {
    const w = walkers(), G_ = w.ground, { land } = coast(), P = G().player.position, f = w.runners.flocks.at(-1), was = f.beach, pipes = record('coast_sound'), b0 = f.birds[0]; stand(b0.x + 0.3, b0.z);
    const up = new Map(); let through = 0, high = 0, leaned = 0; const t = step(60 * 20, (i) => { for (const b of f.birds) { if (!onFoot(b)) { if (!up.has(b)) up.set(b, i); high = Math.max(high, b.y - Math.max(0, land.at(b.x, b.z))); leaned = Math.max(leaned, Math.abs(b.bank)); } if (b.y < land.at(b.x, b.z)) through++; } return up.size === f.birds.length && f.mode !== 'air'; }) / 60;
    const lifts = [...up.values()], down = f.birds.every((b) => G_.may(b.x, b.z) > 0 && G_.deep(b.x, b.z) < DEPTH && far(b, P) > 0.6), piped = pipes.filter((s) => s.kind === 'runners-pipe').length;
    return ok(up.size === f.birds.length && Math.max(...lifts) < 70 && new Set(lifts).size > 2 && !through && high < 1 && leaned > 0.4 && t < 18 && down && f.beach !== was && piped > 0 && piped < 16, { lifts, through, high: r3(high), leaned: r3(leaned), t: r3(t), down, moved: r3(far(f.beach, was)), piped });
  },
});

story('coast/the-flock-is-up-before-the-long-wave', {
  about: 'When the long wave is on its way the runners are in the air before it gets to them, stay up while it is over the sand, and come down after it has gone; and the crabs above its reach are left dry or down their holes.',
  coast: true,
  setup() { start(); },
  play() {
    const w = walkers(), G_ = w.ground, L = coast().swell.uniforms.uLong.value, birds = birdsOf(w); let caught = 0, up = 0, deepest = 0; const landed = new Set(); L.set(-8, 1);
    pass(45, (t) => { for (const b of birds) if (onFoot(b)) { if (t > 38) landed.add(b); deepest = Math.max(deepest, G_.deep(b.x, b.z)); caught += G_.deep(b.x, b.z) > DEPTH; } up = Math.max(up, birds.filter((b) => b.mode === 'fly').length); for (const c of w.crabs.all) if (c.v[0] < 0.3 && G_.deep(c.x, c.z) > 0.02) caught++; });
    const down = landed.size; L.set(-1e3, 0);
    return ok(!caught && up === birds.length && down === birds.length, { caught, deepest: r3(deepest), up, down, birds: birds.length });
  },
});

story('coast/hatchlings-reach-the-sea', {
  about: 'On six coasts a clutch from each nest at the foot of the Long Dune rows down over the sand and swims out to sea, every one of them, in under two minutes, and none goes through rock, a stone or a hole.',
  coast: true,
  setup() { fresh(); },
  play() {
    const J = V(9, 0, 9), seen = [];
    for (let seed = 1; seed <= 6; seed++) {
      const land = makeCoast(seed), swell = new Swell(land), rooted = land.sinks.map((p) => ({ x: p.x, z: p.z, r: p.r * 1.2 })), start_ = { x: land.home.sx * 2.78, z: land.home.sz * 2.78 }, ways = [...land.roads, land.wayIn], ctx = { root: new THREE.Group(), land, swell, uniforms: { ...coast().uniforms, ...swell.uniforms }, seed, rooted, ways, start: start_ };
      const T = new Hatchlings(ctx, new Ground(ctx), null, () => {}); let clock = 0;
      for (let nest = 0; nest < Math.min(2, T.nests.length); nest++) {
        T.all = []; T.reached = 0; T.hatch(nest); const { length } = T.all, clutch = T.all; let rock = 0, t = 0;
        for (; t < 130 && T.reached < length; t += 1 / 30) { clock += 1 / 30; swell.set(clock); T.update(1 / 30, J, [], 0); for (const a of clutch) if (!a.gone && Math.max(land.rockAt[0](a.x, a.z), land.rockAt[1](a.x, a.z)) > 0.55 && land.at(a.x, a.z) > -0.05) rock++; else if (!a.gone && rooted.some((p) => far(p, a) < p.r)) rock++; }
        seen.push({ seed, nest, clutch: length, reached: T.reached, s: Math.round(t), rock });
      }
    }
    return ok(new Set(seen.map((s) => s.seed)).size === 6 && seen.every((s) => s.clutch >= 5 && s.clutch <= 9 && s.reached === s.clutch && s.s < 125 && !s.rock), { seen });
  },
});

story('coast/hatchlings-hurry-by-the-jelly', {
  about: 'Hatchlings with the jelly beside them hurry, keep out from under it, and leave a track in the sand that the waves and a minute take away.',
  coast: true,
  setup() { start(); },
  play() {
    const w = walkers(), T = w.hatchlings, { land } = coast(), go = (by) => { T.sleep(); coast().t = 40; T.hatch(0); pass(26); const a = T.all.filter((q) => q.afloat < 0.1 && q.mode !== 'dig')[0], P = G().player.position, home = P.clone(); if (by) P.set(a.x + 0.1, land.at(a.x + 0.1, a.z), a.z); const x = a.x, z = a.z; let near = 9, n = 0; pass(5, () => { if (++n > 60) near = Math.min(near, ...T.all.map((q) => far(q, P))); });      // (at the same time of the sea both times, or a wave may carry one; from a second on: the jelly is set down among them, and one may be right there)
      const d = Math.hypot(a.x - x, a.z - z); P.copy(home); return { d: r3(d), near: r3(near) }; };
    const alone = go(false), prints = T.prints.filter((p) => p.left > 0).length, beside = go(true); for (const a of T.all) a.gone = true; pass(62);
    return ok(beside.d > alone.d * 1.2 && beside.near > 0.03 && prints > 5 && T.prints.every((p) => p.left <= 0), { alone, beside, prints });
  },
});

story('coast/nothing-pops-on-the-sand', {
  about: 'Over two and a half minutes, with a jelly walking up to them half of the time, no crab, bird or hatchling jumps, appears or vanishes: they come up out of the sand, go down into it, fly, or swim away, a little each frame.',
  coast: true,
  setup() { start(); },
  play() {
    const w = walkers(), P = G().player.position, { land } = coast(), home = P.clone(), last = new Map(); let jump = 0, blink = 0, who = '', clutches = 0; w.hatchlings.wait = 5;
    // (how much of it there is to see, 0..1)
    const shows = (o) => ('left' in o ? o.up * o.left * (o.gone ? 0 : 1) * Math.exp(-6 * o.under) : 'hole' in o ? 1 - o.v[0] : 1);
    pass(150, (t) => {
      const all = [...w.crabs.all, ...birdsOf(w), ...w.hatchlings.all]; clutches = Math.max(clutches, w.hatchlings.all.length); if (Math.floor(t) % 20 === 10) { const c = w.crabs.all[Math.floor(t / 20) % w.crabs.all.length]; P.set(c.x + 0.4, land.at(c.x + 0.4, c.z), c.z); } else if (Math.floor(t) % 20 === 0) P.copy(home);
      for (const o of all) { const s = shows(o), l = last.get(o); if (l) { const d = s < 0.02 && l.s < 0.02 ? 0 : Math.hypot(o.x - l.x, o.z - l.z, 'hole' in o ? 0 : o.y - l.y), b = Math.abs(s - l.s); if (d > jump) { jump = d; who = `${o.mode} from ${l.mode}`; } blink = Math.max(blink, b); } else if (s > 0.1 && t > 0) blink = 1; last.set(o, { x: o.x, y: o.y, z: o.z, s, mode: o.mode }); }
      for (const [o, l] of last) if (l.s > 0.1 && !all.includes(o)) blink = 1;
    });
    P.copy(home); return ok(jump < 0.045 && blink < 0.25 && clutches >= 5, { jump: r3(jump), who, blink: r3(blink), clutches });
  },
});

story('coast/a-stuck-crab-digs-in-where-it-is', {
  about: 'A crab that cannot get to its hole, on its way home or running from something, goes down into the sand where it is, a little each frame, and is in the hole only once nothing of it shows.',
  coast: true,
  setup() { start(); },
  play() {
    const { crabs } = walkers(), seen = {};
    for (const mode of ['walk', 'bolt']) {
      walkers().sleep(); const c = crabs.all.find((q) => q.v[0] < 0.1), h = c.hole, at = { x: c.x, z: c.z }; c.x += 0.05; at.x = c.x;
      Object.assign(c, { mode, next: 'in', tx: h.x, tz: h.z, fast: 0.05, stuck: mode === 'walk' ? 1 : 0, goal: h, t: mode === 'walk' ? 5 : 0 }); let jump = 0, away = 0;
      pass(3, () => { if (c.v[0] < 0.97) { jump = Math.max(jump, far(c, at)); away = Math.max(away, far(c, h)); } at.x = c.x; at.z = c.z; });
      seen[mode] = { jump: r3(jump), away: r3(away), home: r3(far(c, h)) };
    }
    return ok(Object.values(seen).every((s) => s.jump < 0.02 && s.away > 0.03 && s.home < 0.001), seen);
  },
});

story('coast/a-hop-is-finished', {
  about: 'A bird in the middle of a hop when its flock goes from resting to feeding, or back, comes down where it was going, a little each frame.',
  coast: true,
  setup() { start(); },
  play() {
    const { runners } = walkers(), f = runners.flocks[0], b = f.birds[0], was = f.mode, last = { x: b.x, z: b.z }, to = { x: b.x + 0.1, z: b.z }; let jump = 0, down = 0;
    b.place = to; runners.touchDown(b, 0.45, 0.055); f.t = 0.1;
    pass(1, (t) => { jump = Math.max(jump, far(b, last)); last.x = b.x; last.z = b.z; if (b.mode !== 'land' && !down) down = t; });
    return ok(f.mode !== was && jump < 0.02 && down > 0.4, { was, now: f.mode, jump: r3(jump), down: r3(down) });
  },
});

story('coast/a-new-night-puts-the-beach-back', {
  about: 'A new night puts every crab, bird and hatchling back as it was when the first began: the same ones out, in the same places, no clutch on the sand and no tracks.',
  coast: true,
  setup() { start(); },
  play() {
    const w = walkers(), { run } = G(), M = coast(), look = () => JSON.stringify([w.crabs.all.map((c) => [r3(c.x), r3(c.z), c.mode]), birdsOf(w).map((b) => [r3(b.x), r3(b.y), r3(b.z), b.mode]), w.hatchlings.all.length, w.hatchlings.prints.filter((p) => p.left > 0).length]), first = look();
    w.hatchlings.hatch(0); w.runners.lift(w.runners.flocks[0], w.runners.flocks[0].birds[0]); pass(40); const later = look(); run.t = 0; M.ran = 5; run.stage.tick(run, 0); const again = look();
    return ok(first !== later && first === again, { changed: first !== later, same: first === again });
  },
});

story('coast/the-walkers-cost-little', {
  about: 'All that walks on the sand is four draws and under eight thousand triangles with every one of it in view at once; none of it is as big as the smallest bug; and it is quiet: never more than three sounds in any second.',
  coast: true,
  setup() { start(); },
  play() {
    const w = walkers(), of = [w.crabs.of, w.runners.of, w.hatchlings.of, w.marks.of], tris = of.reduce((n, o) => n + o.triangles * o.most, 0), at = [], heard = record('coast_sound'); let n = 0; w.hatchlings.wait = 3;
    pass(100, (t) => { while (n < heard.length) { n++; at.push(t); } }); let most = 0; for (const t of at) most = Math.max(most, at.filter((q) => q >= t && q < t + 1).length);
    const size = { crab: r3(Math.max(...w.crabs.all.map((c) => c.S))), runner: r3(Math.max(...birdsOf(w).map((b) => b.S))), hatchling: r3(Math.max(...w.hatchlings.all.map((a) => a.S), 0)) }, kinds = [...new Set(heard.map((h) => h.kind))].sort();
    return ok(tris <= 8000 && size.crab <= 0.04 && size.runner <= 0.03 && size.hatchling <= 0.04 && most <= 3 && heard.every((h) => Number.isFinite(h.pos.y)), { draws: of.length, tris, size, sounds: at.length, most, kinds });
  },
});
