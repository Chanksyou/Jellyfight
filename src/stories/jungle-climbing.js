// Stories: how bugs get about on the test jungle's hills and cliffs (src/bug-crawl.js), played on jungle number 7.
// Shared helpers are in ./kit.js; src/stories.js imports this file in order.
import { G, V, fresh, ok, spawn, step, story, stub, tp } from './kit.js';
import { bus } from '../events.js';
import { Crawl } from '../bug-crawl.js';
import { HALF, makeLand } from '../jungle-land.js';
import { TYPES } from '../enemies.js';

// steep faces at least `tall` m high, `apart` m from each other: the middle, the way up (ux, uz), the ground `out` m below and above it
function faces(at, { tall = 0.3, out = 0.25, apart = 1, clear = () => true } = {}) {
  const all = [];
  for (let x = -2.9; x <= 2.9; x += 0.1) for (let z = -2.9; z <= 2.9; z += 0.1) {
    const a = at(x + 0.05, z) - at(x - 0.05, z), b = at(x, z + 0.05) - at(x, z - 0.05), l = Math.hypot(a, b), ux = a / l, uz = b / l;
    if (!(l > 0.2)) continue;
    const foot = [x - ux * out, z - uz * out], top = [x + ux * out, z + uz * out], rise = at(...top) - at(...foot);
    if (rise > tall && clear(...foot) && clear(...top)) all.push({ x, z, ux, uz, foot, top, rise });
  }
  return all.sort((a, b) => b.rise - a.rise).filter((f, i, A) => A.slice(0, i).every((q) => Math.hypot(q.x - f.x, q.z - f.z) > apart)).slice(0, 6);
}
const here = () => { const { land, taken } = G().APT.jungle; return faces(land.at, { clear: (x, z) => !taken(x, z, 0.06) }); };
const put = (kind, x, z) => { const e = spawn(kind, V(x, G().enemies.crawl.at(x, z), z), { hp: 1e7 }); e.grounded = true; return e; };
const holdJelly = (x, z) => { const { player, APT } = G(); tp(x, APT.jungle.land.at(x, z) + 0.01, z, 0); step(20); return player.position; };

story('jungle/every-walking-bug-climbs-a-cliff', {
  about: 'Every kind of bug that walks, set down at the foot of a cliff with the jelly above it, climbs straight up and reaches it (Ants and House spiders, which stop to shoot, climb most of the way, till they have the jelly in sight). None is ever under the ground.',
  jungle: true,
  setup() { fresh({ bubbles: false, lash: false, elites: false }); },
  play() {
    const { enemies, player } = G(), F = here(), kinds = Object.keys(TYPES).filter((k) => !TYPES[k].fly && !TYPES[k].rooted && TYPES[k].words.some((w) => w.ground)), late = [];
    let under = 0;
    for (const f of F.slice(0, 3)) {
      const P = holdJelly(...f.top).clone(), pc = P.clone().setY(P.y + 0.045), bugs = kinds.map((k, i) => put(k, f.foot[0] - f.uz * (i - kinds.length / 2) * 0.05, f.foot[1] + f.ux * (i - kinds.length / 2) * 0.05)), got = bugs.map(() => false);
      step(60 * 25, () => {   // (the Stag beetle plods, and stops for each shot, but its kick never slides it back down)
        player.position.copy(P);   // (their hits don't throw it about)
        bugs.forEach((e, i) => {
          if (!e.under && e.pos.y < enemies.crawl.at(e.pos.x, e.pos.z) - 1e-3) under++;
          got[i] ||= (e.grounded && Math.hypot(e.pos.x - P.x, e.pos.z - P.z) < 0.6 && P.y - e.pos.y < (['ants', 'spider'].includes(e.type) ? f.rise / 2 : 0.12) && enemies.sees(pc, e));
        });
        return got.every(Boolean);
      });
      got.forEach((g, i) => { if (!g) late.push(kinds[i]); });
      for (const e of bugs) enemies.kill(e, true);
    }
    return ok(F.length >= 3 && kinds.length >= 7 && !late.length && !under, { kinds, late, under, rises: F.map((f) => +f.rise.toFixed(2)) });
  },
});

story('jungle/no-slope-is-too-steep-on-any-map', {
  about: 'On six more maps a Cockroach walks at the tallest cliffs. It goes up every one without stopping, at its own speed along the face, and so it does up a wall ten times as steep.',
  jungle: true,
  setup() { fresh({ bubbles: false, lash: false, elites: false }); },
  play() {
    const { enemies, run } = G(), tried = [], speed = 0.3, dt = 1 / 60;
    stub(run.world, 'sweepSphere', () => false);   // (this page's own stones aren't on those maps)
    const climb = (at, f, name) => {
      stub(enemies, 'crawl', new Crawl(at, [], HALF));
      const e = put('roach', ...f.foot), far = Math.hypot(f.top[0] - f.foot[0], f.top[1] - f.foot[1]);
      let way = 0, slow = Infinity, n = 0, gone = 0, mark = e.pos.clone();
      for (; n < 60 * 8 && gone < far; n++) {
        const was = e.pos.clone();
        e.vel.set(f.ux * speed, 0, f.uz * speed); enemies.moveGround(e, dt);
        way += e.pos.distanceTo(was);
        if (n % 10 === 9) { slow = Math.min(slow, e.pos.distanceTo(mark) / dt / 10); mark.copy(e.pos); }   // (over a sixth of a second: a corner in the ground takes a frame or two)
        gone = (e.pos.x - f.foot[0]) * f.ux + (e.pos.z - f.foot[1]) * f.uz;
      }
      enemies.kill(e, true);
      tried.push({ name, up: +(at(e.pos.x, e.pos.z) - at(...f.foot)).toFixed(2), there: gone >= far - 1e-6, slow: +slow.toFixed(3), mean: +(way / n / dt).toFixed(3) });
    };
    for (let s = 300; s < 306; s++) { const { at } = makeLand(s); for (const f of faces(at).slice(0, 3)) climb(at, f, s); }
    climb((x) => Math.min(0.5, Math.max(0, x * 60)), { ux: 1, uz: 0, foot: [-0.1, 0], top: [0.1, 0] }, 'wall');
    return ok(tried.length >= 16 && tried.every((t) => t.there && t.up > 0.25 && t.slow > speed * 0.5 && t.mean > speed * 0.85 && t.mean < speed * 1.3), { tried });
  },
});

story('jungle/bugs-lie-flat-on-a-slope', {
  about: "On a cliff a bug's body turns flat to the face, its middle standing out from it, and a Giant millipede bends over the ground, every piece of it on the surface. On level ground they stand upright.",
  jungle: true,
  setup() { fresh({ bubbles: false, lash: false, elites: false }); },
  play() {
    const { enemies } = G(), C = enemies.crawl, f = here()[0], normal = V(0, 1, 0), up = V(0, 1, 0), at = V(0, 0, 0);
    holdJelly(...f.top);
    const lean = (e) => { C.slope(e.pos.x, e.pos.z, e.r * 0.8); normal.set(-C.gx, 1, -C.gz).normalize(); e.root.updateMatrixWorld(true); up.set(0, 1, 0).transformDirection(e.root.matrixWorld); return { flat: up.dot(normal), tilt: up.y }; };
    const held = (kind, x, z) => { const e = put(kind, x, z); e.hold = true; e.vel.set(0, 0, 0); step(40); return e; };
    const roach = held('roach', f.x, f.z), on = lean(roach), out = enemies.center(roach).sub(roach.pos).dot(normal) / roach.r;
    const { x, z } = G().APT.jungle.start, level = lean(held('roach', x, z));
    const worm = put('millipede', ...f.foot); let off = 0;
    step(90, () => { if (worm.curlK > 0) return true; worm.root.updateMatrixWorld(true); for (const s of worm.shadowLinks) { s.getWorldPosition(at); C.slope(at.x, at.z, 0.01); off = Math.max(off, Math.abs(at.y - C.at(at.x, at.z)) / Math.hypot(1, C.gx, C.gz)); } });
    return ok(on.tilt < 0.6 && on.flat > 0.97 && out > 0.95 && level.tilt > 0.95 && off < worm.r * 1.65, { on, out, level, off, r: worm.r });
  },
});

story('jungle/a-hard-shove-throws-a-bug-off-a-cliff', {
  about: 'A small knock slides a bug along the cliff it is climbing and it keeps its hold. A hard shove away from the face throws it off: it falls to the foot, lands on its feet and climbs again. One thrown up leaves the ground and comes down.',
  jungle: true,
  setup() { fresh({ bubbles: false, lash: false, elites: false }); },
  play() {
    const { enemies } = G(), C = enemies.crawl, f = here()[0], e = put('roach', f.x, f.z), away = V(-f.ux, 0, -f.uz);
    holdJelly(...f.top); e.pos.set(f.x, C.at(f.x, f.z), f.z); e.grounded = true; e.vel.set(0, 0, 0);
    const y0 = e.pos.y;
    bus.emit('knockback', { targetId: e.id, dir: away.clone(), force: 0.015 });
    const small = { grounded: e.grounded, slid: +(y0 - e.pos.y).toFixed(3) };
    bus.emit('knockback', { targetId: e.id, dir: away.clone(), force: 0.12 });
    const hang = e.pos.y - C.at(e.pos.x, e.pos.z), thrown = !e.grounded;
    let lands = 0, top = -9;
    step(60 * 6, (i) => { if (!lands && e.grounded) lands = i / 60; top = Math.max(top, e.pos.y); return lands && e.pos.y > C.at(...f.top) - 0.05; });
    const { x, z } = G().APT.jungle.start, up = put('roach', x, z);
    bus.emit('knockback', { targetId: up.id, dir: away.clone(), force: 0, lift: 0.4 });
    let peak = 0; step(60 * 3, () => { peak = Math.max(peak, up.pos.y - C.at(up.pos.x, up.pos.z)); return peak > 0.03 && up.grounded; });
    return ok(peak > 0.05 && up.grounded && small.grounded && small.slid > 0 && small.slid < 0.02 && thrown && hang > 0.05 && lands > 0.1 && top > C.at(...f.top) - 0.06, { peak, small, hang, lands, top, brow: C.at(...f.top) });
  },
});

story('jungle/fliers-clear-the-hills', {
  about: 'A Mosquito flying level at a cliff is carried up the face and over the top, never into the ground, and hardly slower than its own speed.',
  jungle: true,
  setup() { fresh({ bubbles: false, lash: false, elites: false }); },
  play() {
    const { enemies } = G(), C = enemies.crawl, speed = 0.4, tried = [];
    for (const f of here()) {
      const e = spawn('mosquito', V(f.foot[0], C.at(...f.foot) + 0.08, f.foot[1]), { hp: 1e7 }), far = Math.hypot(f.top[0] - f.foot[0], f.top[1] - f.foot[1]), d = V(0, 0, 0);
      let n = 0, gone = 0, under = 0;
      for (; n < 600 && gone < far; n++) {
        enemies.move(e, d.set(f.ux, 0, f.uz).multiplyScalar(speed / 60));
        if (e.pos.y < C.at(e.pos.x, e.pos.z) + e.r * 0.9) under++;
        gone = (e.pos.x - f.foot[0]) * f.ux + (e.pos.z - f.foot[1]) * f.uz;
      }
      enemies.kill(e, true);
      tried.push({ rise: +f.rise.toFixed(2), took: +(n / 60).toFixed(2), most: +((far + f.rise) / speed * 1.15).toFixed(2), under, over: gone >= far - 1e-6 });
    }
    return ok(tried.length >= 3 && tried.every((t) => t.over && !t.under && t.took < t.most), { tried });
  },
});
