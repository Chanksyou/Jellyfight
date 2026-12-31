// The bugs' floor map (src/bug-nav.js): what it marks agrees with the real body sweep, its flood
// stays off the frame clock, and moving a piece of furniture marks the floor again.
import * as THREE from 'three';
import { markMoved } from '../static-batch.js';
import { BugNav, CELL, SIZES } from '../bug-nav.js';
import { SOURCES, codeKey, mapCode, mapKey, navStore } from '../nav-store.js';
import { CONTENT } from '../content.js';
import { G, V, act2, act3, fresh, holdJelly, night4, ok, pillow, setupFight, spawn, step, story, stub, tp } from './kit.js';

const centre = (L, k) => [L.x0 + (k % L.nx + 0.5) * CELL, L.z0 + (((k / L.nx) | 0) + 0.5) * CELL];
const reached = (L, s, k) => L.dist[s][k] !== 0xffff;
const bytes = (list) => list.map((a) => new Uint8Array(a.buffer, a.byteOffset, a.byteLength));
const sameBytes = (a, b) => !!a && !!b && a.length === b.length && bytes(a).every((p, i) => { const q = bytes(b)[i]; return p.length === q.length && p.every((v, j) => v === q[j]); });
const settle = () => { const N = G().enemies.nav, n = N.floods; step(300, () => N.floods > n && !N.job.L && !N.marking); };
// from now on, the most body sweeps the floor map makes in one frame (`most()`)
function mapSweeps() {
  const { enemies, world } = G(), { update } = enemies.nav, { sweepSphere } = world;
  let n = 0, inMap = false, most = 0;
  stub(world, 'sweepSphere', function (...a) { if (inMap) n++; return sweepSphere.apply(this, a); });
  stub(enemies.nav, 'update', function (...a) { n = 0; inMap = true; try { return update.apply(this, a); } finally { inMap = false; most = Math.max(most, n); } });
  return () => most;
}
const FRAME_SWEEPS = 1000;   // a frame's worth: marking all of a piece's squares at once took 18,000 (the pillow) and 110,000 (the Clog's tub), a freeze of 0.15 and 0.6 s

story('nav/floor-map-matches-the-room', {
  about: 'The floor map agrees with how a bug really moves: a body stepped between two squares it calls open is never stopped, one stepped across an edge it calls closed is stopped; it reaches most of the room, round the furniture, never shorter than a straight line, and finds cover under the low furniture that only small bugs fit under.',
  setup() { setupFight({ bubbles: false, lash: false }); holdJelly(); },
  play() {
    const { enemies } = G(), N = enemies.nav;
    settle();
    const L = N.levels[0], P = G().player.position;
    let floor = 0, small = 0, big = 0, bigOnly = 0, shorter = 0, coverSmallOnly = 0;
    for (let k = 0; k < L.n; k++) {
      if (L.region[k] !== 2 || Number.isNaN(L.floor[k])) continue;
      floor++;
      if (reached(L, 0, k)) small++;
      if (reached(L, 1, k)) { big++; if (!reached(L, 0, k)) bigOnly++; }
      if (L.cover[k] && reached(L, 0, k) && !reached(L, 1, k)) coverSmallOnly++;
      const [x, z] = centre(L, k);
      if (reached(L, 0, k) && L.dist[0][k] / 5 * CELL < Math.hypot(x - P.x, z - P.z) - CELL * 1.5) shorter++;
    }
    // The real body (a Cockroach, held still, lifted as the map's sweep is) stepped across sampled edges
    const e = spawn('roach', P.clone(), { still: true });
    const open = [], shut = [];
    for (let tries = 0; tries < 20000 && (open.length < 40 || shut.length < 40); tries++) {
      const k = Math.floor(Math.random() * L.n), i = k % L.nx, j = (k / L.nx) | 0, east = Math.random() < 0.5;
      const b = east ? k + 1 : k + L.nx;
      if ((east ? i + 1 >= L.nx : j + 1 >= L.nz) || Number.isNaN(L.floor[k]) || Number.isNaN(L.floor[b]) || Math.abs(L.floor[k] - L.floor[b]) > 0.004) continue;
      const isOpen = (L.pass[0][k] & (east ? 1 : 2)) !== 0;
      if ((isOpen ? open : shut).length >= 40) continue;
      const [x, z] = centre(L, k);
      e.pos.set(x, L.floor[k] + 0.012 + (SIZES[0] - e.r), z);   // the body's middle where the map's small ball had it
      const blocked = enemies.move(e, V(east ? CELL : 0, 0, east ? 0 : CELL), 1, false);
      (isOpen ? open : shut).push(blocked);
    }
    enemies.kill(e, true);
    const openStopped = open.filter(Boolean).length, shutPassed = shut.filter((x) => !x).length;
    return ok(N.ready && small > floor * 0.5 && big < small && bigOnly === 0 && shorter === 0 && coverSmallOnly > 20
      && open.length === 40 && shut.length === 40 && openStopped === 0 && shutPassed <= 2,
    { floor, small, big, bigOnly, shorter, coverSmallOnly, openStopped, shutPassed, of: [open.length, shut.length] });
  },
});

story('nav/a-wide-body-never-passes-where-a-narrow-one-is-stopped', {
  about: 'No edge of the floor map is open to the wide body and shut to the small one, in any act: under low furniture (the gas range\'s toe-kick) a wide ball can start behind a surface that stops a narrow one, so there each size is swept for itself.',
  setup() { setupFight({ bubbles: false, lash: false }); holdJelly(); },
  play() {
    const { enemies } = G(), N = enemies.nav;
    settle();
    const L = N.levels[0];
    let wideOnly = 0;
    for (let k = 0; k < L.n; k++) for (const bit of [1, 2]) if ((L.pass[1][k] & bit) && !(L.pass[0][k] & bit)) wideOnly++;
    return ok(N.ready && wideOnly === 0, { wideOnly });
  },
});

// With the jelly up on the kitchen counter, then on the sofa: the flood starts on the open floor beside it, never in the sealed gap
// under the cabinets or the sofa, and 200 arrivals (Cockroach, Ant) all come out on the open floor
function floodsOpenFloorUp() {
  const { run, enemies } = G(), N = enemies.nav, L = N.levels[0], A = CONTENT.waves.arrive, cell = (x, z) => N.cellOf(L, x, z), out = [];
  for (const [name, at, gap, home] of [['counter', [4.5, 0.96, 1.5], [[4.55, 2.2], [4.8, 3.9], [4.6, 1.2]], [4.0, 1.5]], ['sofa', [1.6, 0.52, 1.66], [[2.05, 1.28], [1.28, 1.19]], [2.4, 2.4]]]) {
    tp(...at, 0); holdJelly();
    N.reset(); settle(); N.label(L);
    const bad = gap.filter(([x, z]) => reached(L, 0, cell(x, z)));
    const open = reached(L, 0, cell(...home));
    let into = 0;
    for (let i = 0; i < 100; i++) for (const type of ['roach', 'ants']) {
      const p = run.arriveFrom(type, A);
      if (p && L.comp[0][cell(p.x, p.z)] !== L.big[0]) into++;
    }
    out.push({ name, bad, open, into });
  }
  return { good: out.every((r) => r.bad.length === 0 && r.open && r.into === 0), out };
}

story('nav/flood-runs-off-the-frame-clock', {
  about: 'The floor map floods from the jelly only when its square changes, at most 5 times a second, and a flood is spread over several frames: a still jelly costs no floods, and one crossing a square every frame for 2 s about 10. With the jelly up on the kitchen counter or the sofa it floods from the open floor beside it, never the sealed gap under them, and arrivals all come out on the open floor.',
  setup() { setupFight({ bubbles: false, lash: false }); holdJelly(); },
  play() {
    const N = G().enemies.nav, P = G().player.position;
    settle();
    const a = N.floods;
    step(120);
    const still = N.floods - a;
    // a new square: the flood takes more than one frame to finish
    P.x += CELL * 3;
    const b = N.floods, frames = step(60, () => N.floods > b) + 1;
    const c = N.floods, x0 = P.x;
    step(120, (i) => { P.x = x0 + ((i % 20) - 10) * CELL; });
    const moving = N.floods - c;
    const up = floodsOpenFloorUp();
    return ok(still === 0 && frames > 1 && frames < 30 && moving >= 4 && moving <= 11 && up.good, { still, framesForOne: frames, movingFor2s: moving, up: up.out });
  },
});

story('nav/moved-furniture-updates-the-map', {
  about: 'Moving a piece of furniture (the cat scratcher and its box, with markMoved) marks the floor again: where it stood opens up to the flood, where it now stands is closed, and moving it back puts the map back as it was.',
  setup() { setupFight({ bubbles: false, lash: false }); holdJelly(); },
  play() {
    const { enemies, APT, world } = G(), N = enemies.nav, node = APT.root.getObjectByName('Cat_scratcher_and_box');
    settle();
    const L = N.levels[0], was = node.position.clone(), w0 = node.getWorldPosition(V(0, 0, 0));
    const open = (x, z) => N.distAt(x, 0, z, SIZES[0]) < Infinity;
    const box = new THREE.Box3();   // its middle, from its pieces' collision bounds
    world.colliders.forEach((m, i) => { for (let o = m; o; o = o.parent) if (o === node) { box.union(world.sweepBounds[i].box); break; } });
    const pot = box.getCenter(V(0, 0, 0));
    // somewhere open on the floor 60 cm or more from it, with 30 cm round it open too
    let to = null, best = Infinity;
    for (let k = 0; k < L.n; k++) {
      const [x, z] = centre(L, k), d = Math.hypot(x - pot.x, z - pot.z);
      if (d < 0.6 || d > best || !open(x, z)) continue;
      let clear = true;
      for (let a = -0.3; a <= 0.3 && clear; a += CELL) for (let b = -0.3; b <= 0.3 && clear; b += CELL) clear = open(x + a, z + b);
      if (clear) { best = d; to = V(x, 0, z); }
    }
    const before = [open(pot.x, pot.z), open(to.x, to.z)];
    node.position.copy(node.parent.worldToLocal(w0.clone().add(V(to.x - pot.x, 0, to.z - pot.z))));
    markMoved(node);
    settle();
    const moved = [open(pot.x, pot.z), open(to.x, to.z)];
    node.position.copy(was);
    markMoved(node);
    settle();
    const back = [open(pot.x, pot.z), open(to.x, to.z)];
    return ok(!before[0] && before[1] && moved[0] && !moved[1] && !back[0] && back[1], { at: [pot.x, pot.z].map((v) => +v.toFixed(2)), to: [to.x, to.z].map((v) => +v.toFixed(2)), before, moved, back });
  },
});

// every act's floor, and the Clog's tub (a level of its own, 15 cm up): the flood from where the jelly starts reaches most of it
function coverage(L) {
  let floor = 0, small = 0, big = 0;
  for (let k = 0; k < L.n; k++) if (L.region[k] === 2 && !Number.isNaN(L.floor[k])) { floor++; if (reached(L, 0, k)) small++; if (reached(L, 1, k)) big++; }
  return { floor, small, big, share: +(small / Math.max(1, floor)).toFixed(2) };
}
const actFloor = { setup() { fresh({ bubbles: false, lash: false }); holdJelly(); }, play() { const N = G().enemies.nav; settle(); const c = coverage(N.levels[0]); return ok(N.ready && N.levels[0].flooded && c.share > 0.5 && c.big > 0, c); } };
act3('bug-map-covers-the-floor', { about: 'The bugs\' floor map covers act 3\'s bedroom: from where the jelly starts, its flood reaches most of the floor.', ...actFloor });
night4('bug-map-covers-the-floor', { about: 'The bugs\' floor map covers act 4\'s living room (act 1\'s layout): from where the jelly starts, its flood reaches most of the floor.', ...actFloor });
act2('bug-map-covers-the-floor-and-the-tub', {
  about: 'The bugs\' floor map covers act 2\'s hallway and bathroom, and the Clog\'s widened tub as a level of its own: in the boss fight the flood runs on the tub\'s floor, where its Hair tangles walk. The room rearranged for the fight is marked again a few squares a frame (all at once froze the game for over half a second).',
  setup() { fresh({ bubbles: false, lash: false }); holdJelly(); },
  play() {
    const { enemies, run } = G(), N = enemies.nav;
    settle();
    const floor = coverage(N.levels[0]), most = mapSweeps();
    run.startBossIntro();
    step(60 * 8, () => run.phase === 'boss' && run.boss);
    holdJelly();
    settle();
    const P = G().player.position, l = N.levels.length > 1 ? N.levelAt(P.x, P.y, P.z) : -1, tub = l > 0 ? coverage(N.levels[l]) : null;
    return ok(floor.share > 0.5 && l === 1 && N.levels[1].flooded && tub.small > 100 && tub.share > 0.5 && most() > 0 && most() < FRAME_SWEEPS, { most: most(), floor, level: l, tub, y: +P.y.toFixed(3) });
  },
});

night4('a-pillow-growing-back-never-freezes-the-game', {
  about: 'The Mushroom Pillow Elite beaten, the real pillow grows back on the sofa over half a second: the bugs\' floor map waits until it stands still, then marks round it a few squares a frame (all at once, every frame it grew, froze the game at 7 fps), and ends up the same as a map made afresh.',
  setup() { fresh({ bubbles: false, lash: false }); tp(1.2, 0.53, 1.85, 0); holdJelly(); },
  async play() {
    const { enemies, run, world } = G(), N = enemies.nav, e = pillow();
    settle();
    const most = mapSweeps(), before = N.arrays().map((a) => a.slice());
    e.hp = 0; e.dead = true;
    step(60);
    const back = run.elites.returns[0]?.t === 1;
    settle();
    const again = new BugNav(world, run.rooms, run.stage, enemies.crawl), sweeps = most();
    await again.build(null);
    const changed = !sameBytes(before, N.arrays()), same = sameBytes(again.arrays(), N.arrays());
    return ok(back && changed && same && sweeps > 0 && sweeps < FRAME_SWEEPS, { back, changed, same, sweeps });
  },
});

story('nav/stored-map-equals-a-fresh-map', {
  about: 'The floor map and climb map kept in IndexedDB (src/nav-store.js) come back byte for byte as they were marked, and a map built from them marks nothing again. Any change to what they are made from (a piece moved, a piece hidden) gives another key, so a stale map is never loaded; with no working IndexedDB the map is marked as before.',
  setup() {},
  async play() {
    const { world, run } = G(), mk = () => new BugNav(world, run.rooms, run.stage);
    const fresh = mk();
    await fresh.build(null);
    const key = await fresh.mapKey(), arrays = fresh.arrays();
    const store = navStore('story');
    const saved = await store.save(key, arrays);
    const loaded = await store.load(key);
    const stale = await store.load(key + 'x');
    // a map built with the store restores instead of marking
    const again = mk(); again.store = store;
    let swept = 0;
    const sweep = world.sweepSphere;
    stub(world, 'sweepSphere', function (...a) { swept++; return sweep.apply(this, a); });
    await again.build(null);
    const sweptRestoring = swept;
    const restored = again.ready && sameBytes(again.arrays(), arrays) && again.climb.tops.length === fresh.climb.tops.length && again.climb.count().tops === fresh.climb.count().tops;
    // each input changes the key, and putting it back brings the key back
    // (a collider shown all the way up: hiding one under an already hidden piece changes nothing the key reads)
    const up = (o) => { for (; o; o = o.parent) if (!o.visible) return false; return true; };
    const m = world.colliders.find((c, i) => i >= world.colliders.length >> 1 && up(c)), e = m.matrixWorld.elements, was = e[13], shown = m.visible;
    e[13] += 0.01; const moved = await fresh.mapKey(); e[13] = was;
    m.visible = !shown; const hidden = await fresh.mapKey(); m.visible = shown;
    const keys = [key, moved, hidden];
    const back = await fresh.mapKey() === key;
    // no IndexedDB: a miss and a failed save, and the map is swept as before
    stub(indexedDB, 'open', () => { throw new Error('blocked'); });
    const broken = mk(); broken.store = store;
    await broken.build(null);
    const noDb = [await store.load(key), await store.save(key, arrays)];
    return ok(saved && sameBytes(loaded, arrays) && stale === null && restored && sweptRestoring === 0
      && new Set(keys).size === 3 && back && broken.ready && swept > 0 && noDb[0] === null && noDb[1] === false && sameBytes(broken.arrays(), arrays),
    { saved, loaded: !!loaded, stale, restored, sweptWhenRestoring: sweptRestoring, keys: new Set(keys).size, back, sweptWithoutDb: swept, noDb });
  },
});

story('nav/map-key-follows-the-code-not-the-build', {
  about: 'The stored map\'s key (src/nav-store.js) stays the same across a deploy that leaves the marking alone (another BUILD), so a returning phone reads its map instead of marking it again; and it changes when anything in the code the map is made with changes: a knob or helper in bug-nav.js or bug-climb.js, the body sweep in collision.js, the vendored BVH.',
  setup() {},
  async play() {
    const { world, run } = G(), nav = new BugNav(world, run.rooms, run.stage), build = window.JF_BUILD;
    const key = await nav.mapKey();
    window.JF_BUILD = 'other'; const rebuilt = await nav.mapKey(); window.JF_BUILD = build;
    // the code part is the whole text of the files (so a helper or constant outside the marking functions counts too)
    const texts = await Promise.all(SOURCES.map((f) => fetch(f).then((r) => r.text())));
    const same = codeKey(texts) === await mapCode();
    const edits = [[0, 'const LIFT = 0.012;', 'const LIFT = 0.013;'], [1, 'const HEAD = 0.06;', 'const HEAD = 0.07;'],
      [1, 'const v = (x, y, z) => V1.set(x, y, z)', 'const v = (x, y, z) => V1.set(x, y + 1e-3, z)'], [2, 'const CELL = 0.5;', 'const CELL = 0.25;'],
      [2, 'tri.closestPointToPoint(s.onLine, s.point);', 'tri.closestPointToPoint(s.line.end, s.point);'], [3, 'three-mesh-bvh 0.8.3', 'three-mesh-bvh 0.8.4']];
    const keys = edits.map(([i, from, to]) => { if (!texts[i].includes(from)) return null; const t = texts.slice(); t[i] = t[i].replace(from, to); return mapKey(nav, codeKey(t)); });
    const changed = keys.filter((k) => k && k !== key).length;
    return ok(!!key && rebuilt === key && same && changed === edits.length && new Set(keys).size === edits.length,
      { key, rebuilt: rebuilt === key, same, changed, of: edits.length, missing: edits.filter((_, n) => !keys[n]).map(([, from]) => from) });
  },
});

story('nav/a-database-that-opens-late-is-closed', {
  about: 'If IndexedDB takes longer than the wait to open, the map is a miss and the database is closed when it does arrive, never left open (src/nav-store.js).',
  setup() {},
  async play() {
    let closed = 0, opened = 0;
    stub(indexedDB, 'open', () => {
      const r = {}, db = { close() { closed++; }, createObjectStore() {} };
      setTimeout(() => { opened++; r.result = db; r.onsuccess?.(); }, 1800);   // later than the 1.5 s wait
      return r;
    });
    const store = navStore('late'), got = await store.load('k');
    const before = closed;
    await new Promise((res) => setTimeout(res, 500));
    return ok(got === null && before === 0 && opened === 1 && closed === 1, { got, before, opened, closed });
  },
});
