// Stories: what is in the Morrowstrand's air and goes from under the jelly's feet (src/coast-air.js). Shared helpers are in ./kit.js and ./coast.js; src/stories.js imports this file in order.
import * as THREE from 'three';
import { G, V, fresh, ok, record, spawn, step, story } from './kit.js';
import { coast, stand } from './coast.js';
import { bus } from '../events.js';
import { Air } from '../coast-air.js';
import { makeCoast } from '../coast-land.js';
import { SOUNDS } from '../coast-sound.js';
import { Swell } from '../coast-swell.js';
import { Wind } from '../jungle-wind.js';

const r2 = (v) => +v.toFixed(2), air = () => coast().parts.find((p) => p.name === 'air'), gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const start = () => { const M = coast(); fresh({ bubbles: false, lash: false, elites: false }); stand(M.stage.start[0], M.stage.start[2], M.stage.face); air().sleep(); air().reset(G().player.position); return air(); };
// coast number `n`, its land, its wind and its air alone, with a jelly that is only a place and a camera that looks as the game's does: `pass(secs, each)`
function alone(n) {
  const M = coast(), land = makeCoast(n), noise = air().own.uNoise.value, wind = new Wind(noise, Math.atan2(land.wind.z, land.wind.x), 0), swell = new Swell(land), A = new Air({ root: new THREE.Group(), land, swell, weave: { fear: M.weave.fear, read: () => 0 }, uniforms: air().own, wind, seed: n });
  const P = V(land.home[0], 0, land.home[1]), cam = new THREE.PerspectiveCamera(60, 844 / 390, 0.01, 50), at = V(0, 0, 0), S = { A, P, land, cam, t: 0, yaw: Math.atan2(P.x, P.z) };
  S.look = () => { P.y = Math.max(0, land.at(P.x, P.z)); const o = 0.595 * Math.cos(1.05); cam.position.set(P.x + Math.sin(S.yaw) * o, P.y + 0.07 + 0.595 * Math.sin(1.05), P.z + Math.cos(S.yaw) * o); cam.lookAt(P.x, P.y + 0.07, P.z); cam.updateMatrixWorld(); };
  // how large a thing of `size` m is in a phone's picture (px of 390), 0 if it is out of it or behind the land
  S.seen = (x, y, z, size) => { at.set(x, y, z); const e = cam.position, d = at.distanceTo(e); at.project(cam); if (at.z > 1 || Math.abs(at.x) > 0.97 || Math.abs(at.y) > 0.97) return 0; for (let i = 1; i < 16; i++) { const u = i / 16; if (land.at(e.x + (x - e.x) * u, e.z + (z - e.z) * u) > e.y + (y - e.y) * u + 0.02) return 0; } return size * 390 / (2 * Math.tan(Math.PI / 6) * d); };
  S.frame = (bugs = []) => { S.t += 1 / 60; wind.set(S.t); swell.set(S.t, 0, 0); S.look(); A.update(1 / 60, { player: { position: P }, bugs, camera: cam }); };
  return S;
}

story('coast/the-air-is-never-empty', {
  about: 'On three coasts a jelly stands at its start for 15 seconds, then walks in to the Well and out along the trails to the foot of each high ground. In every ten seconds of its first two minutes something moves in the air in the game\'s own picture, something small goes on the ground near it, and something is heard; and not one of the three waits longer than eight seconds to begin.',
  coast: true,
  setup() { start(); },
  play() {
    const out = {}; let fine = true;
    for (const n of [3, 7, 12]) {
      const S = alone(n), { land, P } = S, heard = record('coast_sound'), first = {}, windows = [], near = (l) => (Math.hypot(...l[0]) > Math.hypot(...l.at(-1)) ? l : [...l].reverse()), way = near(land.wayIn ?? land.roads[3]).slice(); for (const i of [0, 1, 2]) { const o = [...near(land.roads[i])].reverse(); way.push(...o, ...[...o].reverse()); }
      let k = 0, now = null, h = 0;
      for (let i = 0; i < 120 * 60; i++) {
        if (i % 600 === 0) windows.push(now = { air: 0, ground: 0, sound: 0 });
        if (S.t > 15) { while (k < way.length - 1 && Math.hypot(way[k][0] - P.x, way[k][1] - P.z) < 0.1) k++; const x = way[k][0] - P.x, z = way[k][1] - P.z, d = Math.hypot(x, z) || 1; P.x += x / d * 0.42 / 60; P.z += z / d * 0.42 / 60; let q = Math.atan2(-x, -z) - S.yaw; q = Math.atan2(Math.sin(q), Math.cos(q)); S.yaw += q * 0.05; }
        S.frame(); if (i % 15 === 0) S.A.census((where, kind, x, y, z, size) => { if (S.seen(x, y, z, size) >= 5) { now[where]++; first[where] ??= S.t; } });
        for (; h < heard.length; h++) { const e = heard[h]; if (gap(e.pos, P) < SOUNDS[e.kind].reach * 0.75) { now.sound++; first.sound ??= S.t; } }
      }
      const least = ['air', 'ground', 'sound'].map((q) => Math.min(...windows.map((w) => w[q]))); fine &&= least.every((v) => v > 0) && Object.keys(first).length === 3 && Object.values(first).every((v) => v < 8); out[n] = { least: least.join(), first: Object.values(first).map(r2).join(), kinds: new Set(heard.map((e) => e.kind)).size };
    }
    return ok(fine, out);
  },
});

story('coast/the-air-costs-little', {
  about: 'All of the coast\'s air is four draws and under three thousand triangles with every bit of it there, and none of it casts a shadow; no bird of the flock is five centimetres from wing tip to wing tip, no light or hopper is as big as the smallest bug; and in two minutes there are never more than three of its sounds in one second.',
  coast: true,
  setup() { start(); },
  play() {
    const A = air(), of = Object.values(A.of), tris = of.reduce((n, o) => n + o.triangles * o.most, 0), heard = record('coast_sound'), at = [], S = alone(7); let big = 0, casts = 0; coast().root.traverse((o) => { if (/^coast (haar|lights|flock|hoppers)$/.test(o.name)) casts += o.castShadow ? 1 : 0; });
    for (let i = 0; i < 120 * 60; i++) { if (i > 600) { S.P.x -= Math.sin(S.yaw) * 0.42 / 60 * (Math.hypot(S.P.x, S.P.z) > 0.6 ? 1 : 0); S.P.z -= Math.cos(S.yaw) * 0.42 / 60 * (Math.hypot(S.P.x, S.P.z) > 0.6 ? 1 : 0); } S.frame(); while (at.length < heard.length) at.push(S.t); } S.A.census((w, kind, x, y, z, size) => { if (kind !== 'mist') big = Math.max(big, size); });
    const most = Math.max(...at.map((t) => at.filter((q) => q >= t && q < t + 1).length));
    return ok(of.length === 4 && tris < 3000 && !casts && big <= 0.05 && most <= 3, { draws: of.length, tris, casts, big: r2(big * 100), sounds: at.length, most });
  },
});

story('coast/the-air-makes-room', {
  about: 'The flock comes in across the strand without a bird of it touching the jelly, and never while a bug is near; a landing under it makes it spread and climb. A light that drifts at the jelly goes round it. A landing on dry sand sends hoppers up, on wet sand sparks, and on the bare black stone nothing.',
  coast: true,
  setup() { start(); },
  play() {
    const M = coast(), A = air(), { player } = G(), P = player.position, { land } = M, s = M.stage.start;
    // the flock: closest a bird comes, and that it does come
    A.lead.wait = 0; let close = 9, came = false; const went = step(60 * 25, () => { for (const b of A.birds) { const d = Math.hypot(b.x - P.x, b.y - P.y - 0.05, b.z - P.z); close = Math.min(close, d); } came ||= gap(A.lead, P) < 0.8; return came && A.lead.mode === 'sea'; });
    // a landing under it
    A.lead.wait = 0; step(60 * 25, () => gap(A.lead, P) < 0.7); const wide = () => { const n = A.birds.length, x = A.birds.reduce((q, b) => q + b.x, 0) / n, z = A.birds.reduce((q, b) => q + b.z, 0) / n; return A.birds.reduce((q, b) => q + Math.hypot(b.x - x, b.z - z) + b.y - b.ground, 0) / n; }, before = wide(); bus.emit('land', { pos: A.lead, drop: 0.2 }); const burst = A.lead.fright; step(25); const after = wide();
    // a bug: it does not come
    step(60 * 25, () => A.lead.mode === 'sea'); const e = spawn('roach', V(s[0] + 0.5, land.at(s[0] + 0.5, s[2]) + 0.02, s[2]), { still: true, hp: 1e5 }); step(30); A.lead.wait = 0; let crossed = 0; step(60 * 10, () => { crossed += A.lead.mode === 'over' ? 1 : 0; }); const calm = A.calm; G().enemies.clear(); step(30);
    // a light, on its way at the jelly's head
    const l = A.lights[0], w = M.wind; Object.assign(l, { x: P.x - w.x * 0.45, z: P.z - w.z * 0.45, over: 0.12, rise: 0, on: 1 }); let by = 9; step(60 * 14, () => { by = Math.min(by, gap(l, P)); });
    // what a landing sends up
    const send = (x, z) => { for (const b of A.bits) b.life = 0; const n = A.kick(x, land.at(x, z), z, 6); return [n, A.bits.filter((b) => b.life > 0 && b.spark).length]; }, dry = send(s[0], s[2]), rock = land.tops.find((t) => t.make === 'columns'), stone = send(rock.x, rock.z); let wet = null; for (let a = 0; a < 6.3 && !wet?.[1]; a += 0.1) wet = send(Math.cos(a) * 0.75, Math.sin(a) * 0.75);
    return ok(came && went < 60 * 25 && close > 0.05 && burst === 1 && after > before && !crossed && calm < 0.7 && by > 0.05 && dry[0] === 6 && dry[1] === 0 && wet[1] > 0 && stone[0] === 0 && !!e, { came, close: r2(close), burst: r2(burst), before: r2(before), after: r2(after), crossed, calm: r2(calm), by: r2(by), dry, wet, stone });
  },
});

story('coast/the-air-is-still-in-a-fight', {
  about: 'While an Elite is awake, or a Boss stands, the flock stays out over the sea and none of the coast\'s small voices is heard, however far off it is; an Elite asleep, or a beaten one, changes nothing.',
  coast: true,
  setup() { start(); },
  play() {
    const out = {}, time = (bugs) => { const S = alone(7), A = S.A, heard = record('coast_sound'); let over = 0; A.lead.wait = 0; for (let i = 0; i < 45 * 60; i++) { S.frame(bugs); if (A.lead.mode === 'over') over++; } return [over, heard.length]; }, pos = V(9, 0, 9);
    out.elite = time([{ proxy: { awake: true }, pos }]); out.boss = time([{ proxy: {}, boss: true, pos }]); out.asleep = time([{ proxy: { awake: false }, pos }]); out.beaten = time([{ proxy: { awake: true }, dead: true, pos }]);
    return ok([out.elite, out.boss].every(([over, heard]) => !over && !heard) && [out.asleep, out.beaten].every(([over, heard]) => over && heard > 5), out);
  },
});

story('coast/nothing-in-the-air-pops', {
  about: 'Through a minute and a half of walking and turning about, every light and every ribbon of mist that is put somewhere else is put where it can\'t be seen: outside the round of ground they are drawn in, or, one of the Well\'s, not yet lit. No bird ever leaps.',
  coast: true,
  setup() { start(); },
  play() {
    const S = alone(7), { A, P } = S, was = new Map(); let moved = 0, bad = 0, leap = 0, turn = 0, first = true;
    for (let i = 0; i < 90 * 60; i++) {
      if (i % 420 === 0) turn = (i / 420 % 2 ? 1 : -1) * 0.012; S.yaw += turn; const r = Math.hypot(P.x, P.z); if (r > 3) S.yaw = Math.atan2(P.x, P.z); P.x -= Math.sin(S.yaw) * 0.45 / 60; P.z -= Math.cos(S.yaw) * 0.45 / 60; S.frame();
      for (const l of A.lights) { const w = was.get(l); if (w && gap(w, l) > 0.1) { moved++; if (gap(l, A) < A.mid.z * 0.95 && l.on > 0.1) bad++; if (gap(w, A) < A.mid.z * 0.95 && w.on > 0.1) bad++; } was.set(l, { x: l.x, z: l.z, on: l.on }); }
      for (const h of A.haar) { const w = was.get(h); if (w && gap(w, h) > 0.1) { moved++; if (gap(h, A) < A.mid.z + h.long * 0.9 || gap(w, A) < A.mid.z + w.long * 0.9) bad++; } was.set(h, { x: h.x, z: h.z, long: h.long }); }
      for (const b of A.birds) { const w = was.get(b); if (w && !first) leap = Math.max(leap, Math.hypot(w.x - b.x, w.y - b.y, w.z - b.z)); was.set(b, { x: b.x, y: b.y, z: b.z }); } if (i > 5) first = false;
    }
    return ok(moved > 10 && !bad && leap < 0.045, { moved, bad, leap: +leap.toFixed(3) });
  },
});
