// Stories: the Paleshore's dead trees and the deep root (src/shore-trees.js), played on shore number 7 (`shore: true`). Shared helpers are in ./kit.js; src/stories.js imports this file in order.
import * as THREE from 'three';
import { G, V, fresh, ok, record, sim, spawn, step, story, tp } from './kit.js';
import { PLAYER } from '../events.js';
import { PLAY, rng } from '../jungle-land.js';
import { makeShore } from '../shore-land.js';
import { MIRROR } from '../shore-salt.js';
import { NEAR, RING, ROOM, placeTrees } from '../shore-trees.js';

const shore = () => G().APT.jungle, trees = () => shore().parts.find((p) => p.trees);
const stand = (x, z, yaw = 0) => { tp(x, shore().land.at(x, z) + 0.01, z, yaw); step(2); };
const toLine = (list, x, z) => Math.min(...list.map(([a, b]) => Math.hypot(a - x, b - z)));
const falling = (t) => t.state === 'creaks' || t.state === 'falls';

// what is wrong with where these trees stand, and with the ways they may fall
function amiss(land, start, list) {
  const bad = [], ways = [...land.roads, land.deepRoot], road = (x, z) => Math.min(...ways.map((l) => toLine(l, x, z))), ring = (x, z) => Math.min(...land.tops.map((t) => Math.hypot(t.x - x, t.z - z)));
  const glass = land.tops.find((t) => t.make === 'mirror'), film = list.filter((t) => Math.hypot(t.x - glass.x, t.z - glass.z) < MIRROR).length;
  if (list.length < 14 || list.length > 20) bad.push(`${list.length} trees`);
  if (film < 2 || film > 5) bad.push(`${film} on the mirror`);
  if (new Set(list.map((t) => t.way)).size < 5) bad.push('too much alike');
  if (Math.hypot(list[0].x - start.x, list[0].z - start.z) > 2.4) bad.push('none by the start');
  if (list.filter((t) => t.falls.length).length < 4) bad.push('too few by the channels');
  for (const t of list) {
    const at = `${t.way} ${t.x.toFixed(2)},${t.z.toFixed(2)}`;
    if (t.tall < 0.35 || t.tall > 1.5) bad.push(`${at}: ${t.tall} m`);
    if (road(t.x, t.z) < ROOM || ring(t.x, t.z) < RING || Math.hypot(t.x - start.x, t.z - start.z) < 0.6 || land.water(t.x, t.z) > 0.002 || Math.max(Math.abs(t.x), Math.abs(t.z)) > PLAY) bad.push(`${at}: in the way`);
    if (t.falls.length && t.bed > NEAR) bad.push(`${at}: would fall, ${t.bed.toFixed(2)} m from a channel`);
    for (const a of t.falls) for (let u = 0.1; u <= 1; u += 0.1) { const x = t.x + Math.cos(a) * u * t.tall, z = t.z + Math.sin(a) * u * t.tall; if (road(x, z) < ROOM || ring(x, z) < RING) { bad.push(`${at}: would fall across a road or a fighting ground`); break; } }
  }
  return bad;
}

story('shore/dead-trees-stand-clear', {
  about: '14 to 20 dead trees of many builds stand on every shore, one of them on the way in and a few in the mirror ground\'s film, and none stands in, or could fall across, a road, the deep root\'s trail or the middle of a high ground.',
  shore: true,
  setup() { fresh(); },
  play() {
    const M = shore(), bad = {}, here = amiss(M.land, M.start, trees().trees); if (here.length) bad.here = here;
    for (let seed = 1; seed <= 6; seed++) { const land = makeShore(seed), start = { x: land.home.sx * 2.78, z: land.home.sz * 2.78 }, wrong = amiss(land, start, placeTrees({ land, start, moonAt: { x: -land.home.sx, z: -land.home.sz }, random: rng(seed + 210) })); if (wrong.length) bad[seed] = wrong; }
    return ok(!Object.keys(bad).length, { bad, trees: trees().trees.length });
  },
});

story('shore/dead-trees-fall-by-the-river', {
  about: 'Once the river has come, the dead trees by its channels creak and come down one after another, dust and a pulse where they land, hurting no one and growing small things after; those far from it stay up; and a new night stands them all up again.',
  shore: true,
  setup() { fresh({ bubbles: false }); },
  play() {
    const M = shore(), T = trees(), { run } = G(), hurt = record('damage_taken'), said = record('shore_sound'), began = [], took = []; stand(M.start.x, M.start.z); step(120); const own = () => T.trees.reduce((n, t) => n + t.perches.filter((p) => T.perches.includes(p)).length, 0), perches = own(), spots = () => T.life.map((L) => L.spots.length).join(), grew = spots();
    const before = T.trees.filter((t) => t.state).length; for (let i = 0; i < 3; i++) M.wake(i, 1);
    let most = 0, was = null, since = 0;
    step(60 * 26, (i) => { const f = T.trees.filter(falling); most = Math.max(most, f.length); if (f[0] && f[0] !== was) { was = f[0]; since = i; began.push(+(i / 60).toFixed(1)); } if (was && was.state === 'lies' && since) { took.push(+((i - since) / 60).toFixed(1)); since = 0; } });
    const down = T.trees.filter((t) => t.state === 'lies'), far = T.trees.filter((t) => t.bed > NEAR), flat = down.every((t) => t.over > 0.9 && Math.abs(T.fell[t.i * 4 + 2] - t.over) < 1e-4);
    // they lie where they are walked over, and things come up on them
    const back = (t) => { let best = [0, 0, 0]; for (let u = 0.15; u < 0.6; u += 0.05) for (const s of [-0.06, -0.03, 0, 0.03, 0.06]) { const x = t.x + t.dx * t.tall * u - t.dz * s, z = t.z + t.dz * t.tall * u + t.dx * s, y = M.crawl.rise(x, z); if (y > best[2]) best = [x, z, y]; } return best; }, crawls = down.filter((t) => back(t)[2] > 0.01).length;
    step(60 * 16); const grown = T.life.map((L) => L.spots.filter((s) => s.born < T.t).length), low = T.life.every((L) => L.spots.every((s) => s.born < 0 || Math.abs(s.y - M.land.at(s.x, s.z)) < 0.3)), sounds = ['tree-creak', 'tree-fall'].map((w) => said.filter((s) => s.what === w).length);
    const left = own(), lost = T.trees.reduce((a, t) => a + (t.state ? t.perches.length : 0), 0), info = { perches, left, before, most, began, took, down: down.length, far: far.length, farDown: far.filter((t) => t.state).length, flat, low, lost, crawls, grown, sounds, hurt: hurt.filter((d) => d.targetId === PLAYER).length };
    const lay = down.map(back).filter((p) => p[2] > 0.01), { range } = M.parts.find((p) => p.flocks), mids = down.map((t) => T.gone(t, t.bones[4], t.over, V())), room = () => mids.reduce((sum, p) => sum + range.gap(p.x, p.z), 0) / mids.length; info.taken = room();      // (and the birds go round them)
    run.t = 0; step(3); info.stood = T.trees.every((t) => !t.state && !t.over) && T.fell.every((v) => v === 0) && spots() === grew && lay.every(([x, z, y]) => M.crawl.rise(x, z) < y); info.back = own(); info.room = room();
    return ok(perches >= 12 && lost > 0 && left === perches - lost && info.back === perches && !before && most === 1 && down.length >= 3 && flat && !info.farDown && far.length >= 4 && began.every((t, i) => !i || t - began[i - 1] > 3) && took.every((t) => t > 1.8 && t < 6) && crawls >= down.length - 1 && grown.every((n) => n >= 3) && low && sounds.every((n) => n >= down.length) && !info.hurt && info.stood && info.taken < 0.05 && info.room > info.taken + 0.05, info);
  },
});

story('shore/dead-trees-by-a-spring', {
  about: 'Where the ground was never dry a tree is alive from the start: one stands by a spring, with moss, sprouts and caps on it already, and it does not come down when the river does.',
  shore: true,
  setup() { fresh({ bubbles: false }); },
  play() {
    // a shore with a spring in it has a tree there
    const land = makeShore(3), start = { x: land.home.sx * 2.78, z: land.home.sz * 2.78 }, plant = (awakeAt) => placeTrees({ land, start, moonAt: { x: -land.home.sx, z: -land.home.sz }, awakeAt, random: rng(213) }), s = plant().at(-1), by = plant((x, z) => +(Math.hypot(x - s.x, z - s.z) < 0.45)).filter((t) => Math.hypot(t.x - s.x, t.z - s.z) < 0.45).length;
    // and one that lives has its guests, and stays
    const M = shore(), T = trees(), t = T.fallers[0]; t.lives = true; T.sleep(); step(2);
    const guests = T.life.map((L) => L.spots.filter((p) => p.born < T.t && Math.hypot(p.x - t.x, p.z - t.z) < t.tall).length), moss = T.fed[t.i]; for (let i = 0; i < 3; i++) M.wake(i, 1);
    step(60 * 15); const stood = !t.state && !t.over, others = T.trees.filter((o) => o.state).length; t.lives = false; T.sleep();
    return ok(by >= 1 && guests.every((n) => n >= 8) && moss > 1 && stood && others >= 1, { by, guests, moss, stood, others });
  },
});

story('shore/dead-trees-miss-the-jelly', {
  about: 'A dead tree about to come down where the jelly stands goes another way.',
  shore: true,
  setup() { fresh({ bubbles: false }); },
  play() {
    const M = shore(), T = trees(), t = T.fallers[0], a = t.falls[0], x = t.x + Math.cos(a) * t.tall * 0.6, z = t.z + Math.sin(a) * t.tall * 0.6; stand(x, z); for (let i = 0; i < 3; i++) M.wake(i, 1);
    const hold = () => { G().player.position.set(x, G().player.position.y, z); }, n = step(60 * 40, () => { hold(); return t.state === 'lies'; }), off = t.state ? T.off(t, t.dx, t.dz, x, z) : 9;
    return ok(off > 0.4, { state: t.state, after: n / 60, off });
  },
});

story('shore/deep-root-walked-over', {
  about: 'The Elderbell\'s deep root lies across the way from the start to the hill, and the jelly walks along it and over it, and bugs crawl over it, without catching on it.',
  shore: true,
  setup() { fresh({ bubbles: false }); },
  play() {
    const M = shore(), { line } = trees().deep, { player } = G(), P = player.position, stuck = []; let top = 0, under = 0;
    const look = () => { const y = P.y - M.land.at(P.x, P.z); top = Math.max(top, y); under = Math.min(under, y); };
    // across it, from either side, all along its length (what is caught on it gets no further than its middle)
    for (let i = 6; i < line.length - 6; i += 9) for (const hand of [-1, 1]) {
      const p = line[i], dx = -p.dz * hand, dz = p.dx * hand; stand(p.x - dx * 0.24, p.z - dz * 0.24, Math.atan2(dx, dz) + Math.PI);
      for (let k = 0; k < 14; k++) { sim(0.1, ['KeyW']); look(); } const past = (P.x - p.x) * dx + (P.z - p.z) * dz; if (past < 0.12) stuck.push([i, hand, +past.toFixed(2)]);
    }
    // and a bug, over the highest of it
    const high = line.slice(8, -8).reduce((a, b) => (M.crawl.rise(b.x, b.z) > M.crawl.rise(a.x, a.z) ? b : a)), rise = M.crawl.rise(high.x, high.z), put = (d) => V(high.x - high.dz * d, 0, high.z + high.dx * d);
    const to = put(-0.35), from = put(0.3); from.y = M.land.at(from.x, from.z) + 0.005; stand(to.x, to.z); const e = spawn('roach', from, { hp: 9999 }); let climbed = 0;
    const n = step(300, () => { climbed = Math.max(climbed, e.pos.y - M.land.at(e.pos.x, e.pos.z)); return (e.pos.x - high.x) * -high.dz + (e.pos.z - high.z) * high.dx < -0.12; });
    return ok(!stuck.length && top > 0.015 && under > -0.012 && rise > 0.02 && rise < 0.06 && n < 300 && climbed > 0.012, { stuck, top, under, rise, bug: n / 60, climbed });
  },
});

story('shore/dead-trees-are-drawn-where-they-are-seen', {
  about: 'Only the dead trees in the camera\'s view are drawn, with nothing of one in view left out; a near one is drawn finer than a far one, and one that has fallen is still drawn.',
  shore: true,
  setup() { fresh({ elites: false, bubbles: false }); },
  play() {
    const { tpc } = G(), T = trees(), L = shore().land, g = T.mesh.geometry, P = g.attributes.position, eye = new THREE.Vector3(), bad = [], most = [];
    const range = (t) => t[t.as || 'plain'], sum = () => T.trees.reduce((n, t) => n + (t.as ? range(t)[1] - range(t)[0] : 0), 0);
    for (let k = 0; k < 24; k++) {
      const r = 0.6 + 2.6 * (k % 4) / 3, a = k * 2.4, x = Math.cos(a) * r, z = Math.sin(a) * r; tp(x, L.at(x, z) + 0.01, z, k * 1.7); step(3); let drawn = 0;
      for (const t of T.trees) {
        let seen = false; for (let i = t.fine[0]; i < t.fine[1] && !seen; i += 5) { const v = T.all[0][i]; seen = eye.set(P.getX(v), P.getY(v), P.getZ(v)).applyMatrix4(tpc.camera.matrixWorldInverse).z < 0 && Math.abs(eye.applyMatrix4(tpc.camera.projectionMatrix).x) < 1 && Math.abs(eye.y) < 1; }
        if (seen && !t.as) bad.push([k, t.i]); if (t.as) drawn++;
        const d = tpc.camera.position.distanceTo(eye.set(t.x, t.y, t.z)) - t.reach; if (t.as === 'fine' ? d > 1.8 : t.as && d < 1.55) bad.push([k, t.i, t.as, +d.toFixed(2)]);
      }
      if (g.drawRange.count !== sum()) bad.push([k, g.drawRange.count, sum()]); most.push(drawn);
    }
    const t = T.fallers[0]; let lain = true; if (t) { shore().wake(t.by, 1); for (let i = 0; i < 90 && t.state !== 'lies'; i++) step(30); tp(t.x + 0.5, L.at(t.x + 0.5, t.z) + 0.01, t.z, Math.PI / 2); step(5); lain = t.state === 'lies' && t.as === 'fine'; }
    shore().sleep(); return ok(!bad.length && Math.min(...most) < T.trees.length / 2 && P.count < 65536 && lain, { bad: bad.slice(0, 5), most: Math.max(...most), least: Math.min(...most), trees: T.trees.length, lain });
  },
});
story('shore/dead-trees-budget', {
  about: 'The dead trees, their likenesses, everything that comes up along them and the deep root together keep to 8 draws and 45,000 triangles.',
  shore: true,
  setup() { fresh(); },
  play() {
    const T = trees(), list = [T.mesh, T.glass, T.deep.mesh, T.dust.mesh, ...T.life.map((L) => L.mesh)], tris = (m) => m.geometry.index.count / 3, life = T.life.reduce((a, L) => a + L.triangles * L.data.count, 0), most = tris(T.mesh) + tris(T.glass) + tris(T.deep.mesh) + life;
    return ok(list.length <= 8 && most <= 45000, { draws: list.length, most, trees: tris(T.mesh), glass: tris(T.glass), root: tris(T.deep.mesh), life });
  },
});
