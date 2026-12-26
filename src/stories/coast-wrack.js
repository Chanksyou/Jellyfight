// Stories: the Morrowstrand's strandline: what the sea has put down, and the pools of the black reef (src/coast-wrack.js), played on coast number 7. Shared helpers are in ./kit.js and ./coast.js; src/stories.js imports this file in order.
import * as THREE from 'three';
import { G, fresh, ok, sim, step, story, tp } from './kit.js';
import { CELL, HALF, N, PLAY, smooth } from '../jungle-land.js';
import { makeCoast } from '../coast-land.js';
import { Swell } from '../coast-swell.js';
import { lightFrom } from '../coast-horizon.js';
import { buildWrack } from '../coast-wrack.js';
import { coast, stand } from './coast.js';

const drift = () => coast().parts.find((p) => p.drift).drift, r3 = (v) => +v.toFixed(3), gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
// the strandline of eight coasts, laid on each one's land as src/coast.js lays it, and not drawn
let eight = null;
const coasts = () => eight ||= [1, 2, 3, 4, 5, 6, 7, 8].map((seed) => {
  const land = makeCoast(seed), swell = new Swell(land), start = { x: land.home.sx * 2.78, z: land.home.sz * 2.78 }, ways = [...land.roads, land.wayIn], road = (x, z) => Math.min(...ways.flat().map(([a, b]) => Math.hypot(a - x, b - z))), sinks = land.sinks.map((p) => ({ x: p.x, z: p.z, r: p.r * 1.2 }));
  const near = new Float32Array(N * N).fill(0.6), mid = (i) => (i + 0.5) * CELL - HALF, q = Math.ceil(0.6 / CELL);
  for (const [a, b] of ways.flat()) { const ci = Math.floor((a + HALF) / CELL), cj = Math.floor((b + HALF) / CELL); for (let j = Math.max(0, cj - q); j <= Math.min(N - 1, cj + q); j++) for (let i = Math.max(0, ci - q); i <= Math.min(N - 1, ci + q); i++) near[j * N + i] = Math.min(near[j * N + i], Math.hypot(mid(i) - a, mid(j) - b)); }
  const square = (v) => Math.max(0, Math.min(N - 1, Math.floor((v + HALF) / CELL))), here = (x, z) => ({ road: near[square(z) * N + square(x)], black: land.rockAt[0](x, z), stone: land.rockAt[1](x, z), salt: land.rockAt[2](x, z), calm: smooth(0.72, 0.95, Math.min(...land.tops.map((t) => Math.hypot(t.x - x, t.z - z)))) });
  const ctx = { root: new THREE.Group(), land, swell, here, start, seed, from: lightFrom(land), rooted: [...sinks], perches: [], taken: (x, z, r) => Math.hypot(start.x - x, start.z - z) < 0.2 + r || sinks.some((p) => Math.hypot(p.x - x, p.z - z) < p.r + r), uniforms: { uLand: { value: { image: { data: new Uint16Array(N * N * 2) } } }, uDrawn: { value: { image: { data: Float32Array.from(land.H) } } } } };
  return { seed, land, swell, start, road, sinks, D: buildWrack(ctx).drift, drawn: ctx.uniforms.uDrawn.value.image.data };
});

story('coast/wrack-marks-where-the-long-wave-stops', {
  about: 'On eight coasts there are at least ten metres of wrack along the beaches. No water ever comes to it, the long wave\'s neither, so above it is safe; and the water does come to just below it: within 4 cm of height and a hand or two down the beach, out where the long wave runs and in the still water where it never gets to. Where a trail crosses it there is hardly any, and none of it lies where the jelly starts.',
  coast: true,
  setup() { fresh(); },
  play() {
    const maps = coasts().map(({ seed, land, swell, road, start, D }) => {
      // the highest the sea ever stands here: a common wave at its tallest, or the long wave while it is here
      const most = (x, z) => { let y = swell.tall(x, z); if (swell.longShare(x, z) > 0.01) for (let s = -0.4; s < 1.4; s += 0.1) { swell.set(40, swell.longTime(x, z) + s, 1); y = Math.max(y, swell.level(x, z)); } return y; };
      const line = D.lines.wrack.flat().filter((_, i) => i % 6 === 0), gaps = [], down = []; let wet = 0, far = 0;
      for (const [X, Z] of line) {
        const y = land.at(X, Z); wet += most(X, Z) > y; let x = X, z = Z, d = 0; const e = 0.03;
        while (d < 0.45 && most(x, z) < land.at(x, z) + 0.001) { const gx = land.at(x + e, z) - land.at(x - e, z), gz = land.at(x, z + e) - land.at(x, z - e), l = Math.hypot(gx, gz) || 1; x -= gx / l * 0.015; z -= gz / l * 0.015; d += 0.015; }
        if (d < 0.45) { gaps.push(y - land.at(x, z)); down.push(d); } else far++;
      }
      swell.set(0); const of = (a, k) => r3(a.sort((p, q) => p - q)[Math.floor((a.length - 1) * k)]), bits = D.laid.filter((p) => p.line === 'wrack' && p.kind !== 'mat'), on = bits.filter((p) => road(p.x, p.z) < 0.1).length;
      return { seed, long: r3(D.lines.wrack.reduce((n, l) => n + l.slice(1).reduce((m, p, i) => m + Math.hypot(p[0] - l[i][0], p[1] - l[i][1]), 0), 0)), wet, far: r3(far / line.length), up: of(gaps, 0.5), upMost: of(gaps, 0.9), down: of(down, 0.9), onTrails: r3(on / bits.length), fromStart: r3(Math.min(...D.laid.map((p) => gap(p, start) - (p.kind === 'mat' ? 0 : p.r)))), pieces: bits.length };
    });
    return ok(maps.every((m) => m.long > 10 && m.wet === 0 && m.far < 0.1 && m.up < 0.035 && m.upMost < 0.05 && m.down < 0.25 && m.onTrails < 0.03 && m.fromStart > 0.2 && m.pieces > 60), { maps });
  },
});

story('coast/wrack-lies-on-the-ground', {
  about: 'On eight coasts not one piece floats: each shell, stick, stone and strand of weed, every star and barnacle, the tree and the ribs have their foot in the ground (or on the weed they lie on), and none is buried whole.',
  coast: true,
  setup() { fresh(); },
  play() {
    const maps = coasts().map(({ seed, D }) => { let up = -9, gone = 0, worst = ''; for (const p of D.laid) { const { foot, top } = D.heights(p), over = foot - (p.up || 0); if (over > up) { up = over; worst = p.kind; } gone += top < 0.0004; } return { seed, pieces: D.laid.length, up: +up.toFixed(5), worst, gone: r3(gone / D.laid.length) }; });
    return ok(maps.every((m) => m.up < 0.001 && m.gone < 0.02 && m.pieces > 900), { maps });
  },
});

story('coast/sand-is-drawn-where-it-is-walked-on', {
  about: 'Where sand is banked up against the tree and the ribs, it is drawn as high as it is stood on: everywhere on eight coasts without their rocks, and beside each of the great things on this one.',
  coast: true,
  setup() { fresh(); },
  play() {
    const off = (H, drawn, of = () => true) => H.reduce((n, y, k) => n + (of(k) && Math.abs(y - drawn[k]) > 0.001), 0), mid = (i) => (i + 0.5) * CELL - HALF, M = coast(), spots = drift().big.flatMap((b) => b.spots), by = (k) => spots.some((q) => Math.hypot(mid(k % N) - q.x, mid((k / N) | 0) - q.z) < q.r + 0.04);
    const eight_ = coasts().map(({ land, drawn }) => off(land.H, drawn)), was = makeCoast(M.seed).H, raised = off(M.land.H, was, by), here = off(M.land.H, M.uniforms.uDrawn.value.image.data, by);
    return ok(eight_.every((n) => n === 0) && raised > 50 && here === 0, { eight: eight_, raised, here });
  },
});

story('coast/the-sea-brings-something-of-each-world', {
  about: "On eight coasts the wrack holds seeds of the jungle, black wood of the bog and salt of the Paleshore among its shells and weed; and there are two or three great things: the tree, the ribs, and the line of dry bells, which all face the light at the sea's edge.",
  coast: true,
  setup() { fresh(); },
  play() {
    const maps = coasts().map(({ seed, land, D }) => { const n = (k) => D.laid.filter((p) => p.kind === k).length, want = Math.atan2(land.sun.x, land.sun.z); return { seed, seed_: n('seed'), bog: n('bog'), salt: n('salt'), shells: ['cockle', 'whelk', 'razor', 'nautilus', 'limpet'].map(n).join(), big: D.big.map((b) => b.kind).join(), bells: D.row.length, turned: r3(Math.max(0, ...D.row.map((b) => Math.abs(Math.atan2(Math.sin(b.face - want), Math.cos(b.face - want)))))) }; });
    return ok(maps.every((m) => m.seed_ > 4 && m.bog > 4 && m.salt > 0 && !m.shells.split(',').includes('0') && m.big.split(',').length >= 2 && m.turned < 0.35) && maps.filter((m) => m.bells > 3).length > 5, { maps });
  },
});

story('coast/the-great-things-stand-clear', {
  about: "On eight coasts neither the tree, the ribs nor the bells stand on a trail, at the start, in sand that sinks, or where an Elite fights.",
  coast: true,
  setup() { fresh(); },
  play() {
    const maps = coasts().map(({ seed, land, start, road, sinks, D }) => { const S = D.big.flatMap((b) => b.spots.map((p) => ({ ...p, kind: b.kind }))), least = (f) => r3(Math.min(...S.map(f))); return { seed, trail: least((p) => road(p.x, p.z) - p.r), start: least((p) => gap(p, start) - p.r), sink: least((p) => Math.min(9, ...sinks.map((q) => gap(p, q) - q.r - p.r))), fight: least((p) => Math.min(...land.tops.map((t) => gap(p, t)))), edge: least((p) => PLAY - Math.max(Math.abs(p.x), Math.abs(p.z))) }; });
    return ok(maps.every((m) => m.trail > 0.1 && m.start > 0.5 && m.sink > 0.05 && m.fight > 0.85 && m.edge > 0), { maps });
  },
});

story('coast/the-great-things-never-trap-you', {
  about: 'Wherever the jelly comes down on or beside the driftwood tree, its roots, the ribs or the bells, it can walk or hop away. The trunk is solid from both sides, and its hidden shape faces outward, so nothing gets into it; the bells give way.',
  coast: true,
  setup() { fresh({ bubbles: false, elites: false }); },
  play() {
    const D = drift(), P = G().player.position, stuck = []; let tried = 0;
    const away = (x, z) => { let best = 0; for (let k = 0; k < 6 && best < 0.3; k++) { tp(x, coast().land.at(x, z) + 0.3, z, k * Math.PI / 3); step(30); const from = { x: P.x, z: P.z }; sim(1.4, ['KeyW'], 0.4); best = Math.max(best, gap(P, from)); } return best; };
    for (const { kind, spots } of D.big) for (const [i, p] of spots.entries()) for (const [a, d] of [[i * 1.7, 0.1], [i * 1.7 + 2.6, p.r + 0.04]]) { const x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d, b = away(x, z); tried++; if (b < 0.3) stuck.push([kind, i, r3(b)]); }
    // (straight at the trunk from each side: it comes to a stop outside it, or goes over the top, and is never inside)
    const tree = D.big.find((b) => b.kind === 'tree').spots, u = { x: tree[3].x - tree[1].x, z: tree[3].z - tree[1].z }, l = Math.hypot(u.x, u.z), solid = D.solids.find((m) => m.name === 'driftwood'), V = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), ray = new THREE.Raycaster(); solid.updateMatrixWorld(); let inside = 0;
    const within = () => { ray.set(V.set(P.x, P.y + 0.045, P.z), up); return ray.intersectObject(Object.assign(solid.clone(), { material: new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }) })).length % 2; };
    for (const c of tree.slice(1, 4)) for (const s of [-1, 1]) { const x = c.x - u.z / l * 0.3 * s, z = c.z + u.x / l * 0.3 * s; stand(x, z, Math.atan2(c.x - x, c.z - z) + Math.PI); for (let i = 0; i < 24; i++) { sim(0.05, ['KeyW']); inside += within(); } }
    // (seen from its own middle: it is open where it goes into the sand, so from anywhere else the sum says nothing)
    const outward = D.solids.every((m) => { const q = m.geometry.attributes.position, ix = m.geometry.index.array, [A, B, C, O] = Array.from({ length: 4 }, () => new THREE.Vector3()); for (let i = 0; i < q.count; i++) O.addScaledVector(A.fromBufferAttribute(q, i), 1 / q.count); let v = 0; for (let i = 0; i < ix.length; i += 3) v += A.fromBufferAttribute(q, ix[i]).sub(O).dot(B.fromBufferAttribute(q, ix[i + 1]).sub(O).cross(C.fromBufferAttribute(q, ix[i + 2]).sub(O))); return v > 0; });
    const row = D.row, b = row[1], s = { x: b.x - coast().land.sun.x * 0.25, z: b.z - coast().land.sun.z * 0.25 }; stand(s.x, s.z, Math.atan2(b.x - s.x, b.z - s.z) + Math.PI); let through = 9; for (let i = 0; i < 30; i++) { sim(0.05, ['KeyW']); through = Math.min(through, gap(P, b)); }
    return ok(!stuck.length && tried > 20 && inside === 0 && outward && through < 0.05, { tried, stuck, inside, outward, through: r3(through) });
  },
});

story('coast/the-wrack-costs-little', {
  about: 'All the strandline and all the life of the pools is two draws, and never more than 15,000 triangles wherever the camera is; and nothing small is drawn, or stops being drawn, while it can still be seen: it has sunk into the sand by then.',
  coast: true,
  setup() { fresh({ bubbles: false, elites: false }); },
  play() {
    const D = drift(), L = coast().land, seen = []; let draws = 0; coast().root.traverse((o) => { if (o.isMesh && o.visible && /^coast (wrack|bells)$/.test(o.name)) draws++; });
    for (const o of [...L.reef.filter((_, i) => i % 5 === 0), ...L.places, ...D.big.map((b) => b.spots[0])]) for (const yaw of [0, 1.6, 3.1, 4.7]) { tp(Math.max(-3.3, Math.min(3.3, o.x)), L.at(o.x, o.z) + 0.02, Math.max(-3.3, Math.min(3.3, o.z)), yaw); step(3); seen.push(D.mesh.geometry.drawRange.count / 3); }
    const most = Math.max(...seen) + D.husks.geometry.index.count / 3, far = D.laid.filter((p, i) => !p.keep && D.now[i] >= 0 && p.off > 3.9).length;
    return ok(draws === 2 && most < 15000 && far === 0, { draws, most, views: seen.length, far });
  },
});
