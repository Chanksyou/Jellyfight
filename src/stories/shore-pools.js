// Stories for the Paleshore: what runs, drips and lives on the stacked pools, and in the springs (src/shore-pools.js). Shared helpers are in ./kit.js; src/stories.js imports this file in order.
import * as THREE from 'three';
import { G, V, fresh, ok, spawn, step, story, tp } from './kit.js';
import { N } from '../jungle-land.js';
import { makeShore, outOf } from '../shore-land.js';
import { bus } from '../events.js';
import { walker } from './shore-alive.js';

const shore = () => G().APT.jungle, part = () => shore().parts.find((p) => p.basins && p.life), r3 = (v) => +v.toFixed(3), setup = () => fresh({ elites: false, bubbles: false, lash: false });
const stand = (x, z) => tp(x, shore().land.at(x, z) + 0.006, z, 0), place = () => shore().land.places.find((p) => p.kind === 'pools');
// the jelly walked (not put: that starts everything afresh) along a line, a stretch a frame
const walk = (x, z, frames, each) => { const P = G().player, X = P.position.x, Z = P.position.z; for (let k = 1; k <= frames; k++) { const u = k / frames, a = X + (x - X) * u, b = Z + (z - Z) * u; P.position.set(a, shore().land.at(a, b) + 0.004, b); P.velocity.set(0, 0, 0); step(1); each?.(k); } };

story('shore/the-pools-run-from-the-first-second', {
  about: 'The stacked pools are awake before any river is: every basin stands full to its lip, each at a height of its own, water goes over the lips into the ones below and out over the foot in rills, and every living spring has its light, bubbles and mist.',
  shore: true, setup,
  play() {
    const M = shore(), p = place(), Q = part(), L = M.land; stand(p.x + 1.3, p.z); step(5);
    const full = Q.basins.filter((b) => { for (let a = 0; a < 6.3; a += 0.5) for (const d of [0, 0.4, 0.7]) { const x = b.x + Math.cos(a) * b.r * d, z = b.z + Math.sin(a) * b.r * d; if (Q.basins.find((c) => outOf(c, x, z) < 0) === b && L.level(x, z) > b.y - 0.01) return true; } return false; }).length;
    const into = Q.falls.filter((f) => f.into >= 0), down = into.every((f) => Q.basins[f.into].y < Q.basins[f.i].y - 0.01), fed = new Set([0]); for (let n = 0; n < 9; n++) for (const i of fed) for (const c of Q.flow[i]) fed.add(c);
    const heights = Q.basins.map((b) => b.y).sort((a, b) => a - b), awake = M.awake.x + M.awake.y + M.awake.z, lit = L.springs.filter((s) => s.eye && Math.abs(L.level(s.eye.x, s.eye.z) - s.eye.y) < 1e-6).length;
    return ok(awake === 0 && Q.basins.length >= 12 && full >= Q.basins.length - 1 && into.length >= 12 && down && Q.rills.length >= 1 && Q.water.visible && fed.size >= 6 && heights[heights.length - 1] - heights[0] > 0.2 && lit === L.springs.length && Q.springs.visible,
      { awake, basins: Q.basins.length, full, falls: Q.falls.length, into: into.length, down, rills: Q.rills.length, fed: fed.size, from: r3(heights[0]), to: r3(heights[heights.length - 1]), lit, springs: L.springs.length });
  },
});

story('shore/the-falls-run-one-way', {
  about: 'What runs over the lips of the stacked pools runs down at one steady speed. As a basin somebody has waded in settles again its falls narrow, and never slow down, jump or run backward, however long the night has been.',
  shore: true, setup, readback: true,
  play() {
    const Q = part(), M = shore(), p = place(), R = G().APT.renderer, U = M.uniforms.uT, was = U.value, n = 256, T = new THREE.WebGLRenderTarget(n, n), cam = new THREE.PerspectiveCamera(40, 1, 0.05, 20); stand(p.x + 1.3, p.z); step(5);
    cam.position.set(p.x + 1.3, M.land.at(p.x, p.z) + 0.25, p.z); cam.lookAt(p.x, M.land.at(p.x, p.z), p.z); cam.updateMatrixWorld(); const held = Q.pool.map((q) => q.x);
    const shot = (t, more) => { const px = new Uint8Array(n * n * 4); U.value = t; for (const q of Q.pool) q.x = more; R.setRenderTarget(T); R.setClearColor(0, 0); R.clear(); R.render(Q.water, cam); R.readRenderTargetPixels(T, 0, 0, n, n, px); return px; };
    const apart = (a, b) => a.reduce((sum, v, i) => sum + Math.abs(v - b[i]), 0), from = shot(900, 0.3), frame = apart(from, shot(900 + 1 / 60, 0.3)), settling = apart(from, shot(900 + 1 / 60, 0.28)), later = apart(from, shot(900.5, 0.3));
    R.setRenderTarget(null); T.dispose(); U.value = was; Q.pool.forEach((q, i) => { q.x = held[i]; });
    return ok(frame > 0 && later > frame * 2 && settling < frame * 1.6, { frame, settling, later });
  },
});

story('shore/the-stacked-pools-hold-water-on-every-shore', {
  about: 'On shores whose mound once stood dry (numbers 12, 32, 34 and 306) at least a third of what lies round the spring is water, and no pool touches another at a different height.',
  shore: true, setup,
  play() {
    const seen = [12, 32, 34, 306].map((seed) => {
      const L = makeShore(seed), p = L.places.find((q) => q.kind === 'pools'); let all = 0, wet = 0, touch = 0;
      for (let x = -0.4; x <= 0.4; x += 0.05) for (let z = -0.4; z <= 0.4; z += 0.05) if (Math.hypot(x, z) < 0.4) { all++; wet += L.water(p.x + x, p.z + z) > 0; }
      for (let k = N; k < N * (N - 1); k++) if (L.W[k] > -1) for (const d of [1, N, N + 1, N - 1]) touch += L.W[k + d] > -1 && Math.abs(L.W[k + d] - L.W[k]) > 1e-5;
      return { seed, basins: p.basins.length, wet: r3(wet / all), touch };
    });
    return ok(seen.every((m) => m.basins >= 12 && m.wet > 0.33 && m.touch === 0), { seen });
  },
});

story('shore/a-basin-waded-in-spills-on-to-the-next', {
  about: "The jelly wading in a basin sends more water over its lip for a moment, that sets off the basins it runs into, and so on down, each after the one above; and it all settles again.",
  shore: true, setup,
  play() {
    // (it comes from a dry spot beside that basin, in none of the others)
    const Q = part(), dry = (b) => Array.from({ length: 24 }, (_, k) => ({ x: b.x + Math.cos(k * 0.262) * (b.r + 0.12), z: b.z + Math.sin(k * 0.262) * (b.r + 0.12) })).find((q) => Q.basins.every((c) => outOf(c, q.x, q.z) > 0.02));
    const i = Q.flow.findIndex((f, k) => k && f.some((c) => Q.flow[c].length) && dry(Q.basins[k])), b = Q.basins[i], from = dry(b), next = Q.flow[i].find((c) => Q.flow[c].length), last = Q.flow[next][0], when = {};
    stand(from.x, from.z); step(30); part().reset(); const before = Math.max(...Q.pool.map((p) => p.x));
    // (watched from its first step: it is over the lip well before it is in the middle)
    let n = 0, most = 0; const look = () => { n++; most = Math.max(most, Q.pool[i].x); for (const k of [i, next, last]) if (Q.pool[k].x > 0.3) when[k] ??= n; };
    walk(b.x, b.z, 30, look); for (let k = 0; k < 90; k++) { step(1); look(); } step(360); const after = Q.pool[i].x;
    return ok(before < 0.35 && when[i] < when[next] && when[next] < when[last] && after < 0.05, { basins: [i, next, last], before: r3(before), when, most: r3(most), after: r3(after) });
  },
});

story('shore/the-fry-slip-away-and-come-back', {
  about: 'Glass fry leave a basin the jelly wades into, over the lip and down with the water; when it has gone they climb back up. While a jelly keeps still in their basin they come back, and keep together on the far side of it.',
  shore: true, setup,
  play() {
    const Q = part(), { fry } = Q.life, i = fry[0].home, b = Q.basins[i], own = fry.filter((f) => f.home === i && !f.out), here = () => own.filter((f) => f.b === i && !f.mode).length;
    stand(b.x + 0.7, b.z); step(30); const before = here(); let climbing = 0, apart = 0;
    walk(b.x, b.z, 40); for (let n = 0; n < 12; n++) { walk(b.x + 0.05 * Math.cos(n), b.z + 0.05 * Math.sin(n), 10); } const gone = own.length - here(), lower = own.every((f) => f.b === i || Q.basins[f.b].y < b.y);
    walk(b.x + 0.75, b.z + 0.2, 60); for (let n = 0; n < 200; n++) { step(6); const up = own.filter((f) => f.mode === 2).length; climbing = Math.max(climbing, up); apart += up > 0; if (here() === own.length) break; } const back = here();
    let near = 0;
    // how much of ten seconds they spend by a jelly that has kept still in their basin (one look would hang on where each is in its round); then the same in it made as small as the smallest.
    // (not the ones out in the brine: put away, those lie unseen wherever an earlier story left them)
    const beside = () => { walk(b.x + 0.4 * b.r, b.z, 40); step(60 * 24); const P = G().player.position; let by = 0, all = 0; for (let n = 0; n < 40; n++) { step(15); const now = fry.filter((f) => f.b === i && !f.mode && !f.out); near = now.length; all += now.length; by += now.filter((f) => Math.hypot(f.x - P.x, f.z - P.z) < 0.07).length; } return r3(by / Math.max(1, all)); };
    const wide = beside(), { r, edge } = b, less = Math.min(1, 0.144 / r); b.r *= less; b.edge = (a) => edge.call(b, a) * less; const small = beside(); b.r = r; b.edge = edge;
    return ok(before === own.length && gone === own.length && lower && back === own.length && apart > 3 && near >= 2 && wide < 0.05 && small < 0.05, { shoal: own.length, before, gone, lower, back, climbing, apart, with: near, r: r3(r), wide, small });
  },
});

story('shore/what-sits-on-the-lips-minds-the-jelly', {
  about: 'Limpets clamp down when the jelly lands near them and open again after a few seconds; the skippers of the stacked pools hop off to other lips before it and one at a time come home.',
  shore: true, setup,
  play() {
    // (from out on the pan, where none of them minds it, and back there. It waits for those the story before it has shut)
    const Q = part(), { rimlings } = Q.life, skips = Q.life.skips.filter((q) => !q.out), s = skips[0], p = place(), to = 1 - 1.75 / Math.hypot(p.x, p.z);
    stand(p.x * to, p.z * to); step(60 * 8); const P = G().player; let open = 0; step(60 * 8, () => (open = rimlings.filter((r) => r.k > 0.9).length) === rimlings.length);      // (a skipper that lands by one shuts it for a moment)
    walk(s.home.x, s.home.z, 160); step(40); const off = r3(Math.hypot(s.x - P.position.x, s.z - P.position.z));
    bus.emit('land', { pos: P.position, drop: 0.2 }); step(20); const near = rimlings.filter((r) => Math.hypot(r.x - P.position.x, r.z - P.position.z) < 0.85), shut = near.filter((r) => r.k < 0.1).length;
    walk(p.x * to, p.z * to, 160); const up = new Set(); for (let i = 0; i < 52 && (i < 12 || skips.some((q) => q.seat !== q.home)); i++) { step(60); for (const r of near) if (r.k > 0.9) up.add(r); } const home = skips.filter((q) => q.seat === q.home).length, again = up.size;
    return ok(open === rimlings.length && off > 0.12 && near.length > 0 && shut === near.length && home >= skips.length - 1 && again === near.length, { open, off, near: near.length, shut, home, of: skips.length, again });
  },
});

story('shore/fry-and-skippers-live-in-the-brine-too', {
  about: 'Half of the glass fry and half of the skippers live out in the brine, by whatever pool the player is near: the fry one shoal in water, the skippers on its edge, and they jump clear over a corner of it when the jelly comes. In the first minute of a run some are in the picture, and none is set down, or taken away, where it is seen.',
  shore: true, setup() { fresh({ waves: true, bubbles: true }); G().tpc.pitch = 1.05; shore().sleep(); },
  play() {
    const M = shore(), L = M.land, { life } = part(), P = G().player.position, all = [...life.fry, ...life.skips].filter((q) => q.out), was = all.map((q) => [q.x, q.z, false]), go = walker(); let jumps = 0, seen = 0, dry = 0, wide = 0, hops = 0, n = 0, close = 0;
    for (let i = 0; i < 60 * 60; i++) {
      go(); const see = M.view.sees; all.forEach((q, k) => { const w = was[k], here = see(q.x, q.y, q.z); if (i && Math.hypot(q.x - w[0], q.z - w[1]) > 0.06 && (here || w[2] && see(w[0], q.y, w[1]))) jumps++;      // (one that is moved as its place leaves the picture is not seen to go; and in the first frame they are set down for a new run, before any picture)
      w[0] = q.x; w[1] = q.z; w[2] = here; });
      if (i % 15) continue; n++; if (was.some((w) => w[2])) seen++; hops += life.skips.some((s) => s.out && s.t < 1) ? 1 : 0; for (const s of life.skips) if (s.out && s.t >= 1 && Math.hypot(s.x - P.x, s.z - P.z) < 0.05) close++; if (life.shoal.on) for (const f of life.fry) if (f.out) { if (L.water(f.x, f.z) < 0.004) dry++; wide = Math.max(wide, Math.hypot(f.x - life.shoal.x, f.z - life.shoal.z)); }
    }
    return ok(all.length >= 8 && life.moved > 1 && seen > 0.08 * n && hops > 0 && jumps === 0 && dry < 0.02 * n * all.length && wide < 0.4, { all: all.length, moved: life.moved, seen: r3(seen / n), hops, jumps, dry, wide: r3(wide), close });
  },
});

story('shore/a-bug-in-a-pool-dulls-it-for-a-while', {
  about: 'A corrupted bug standing in a basin leaves its water dull, and that of the basins it runs into a little; the fry leave it; and it clears by itself once the bug is gone.',
  shore: true, setup,
  play() {
    const Q = part(), i = Q.life.fry[0].home, b = Q.basins[i], c = Q.flow[i][0]; stand(b.x + 0.7, b.z); step(20);
    const e = spawn('roach', V(b.x, b.y, b.z), { still: true }); for (let n = 0; n < 90; n++) { e.pos.x = b.x; e.pos.z = b.z; step(1); }
    const dull = Q.pool[i].y, below = Q.pool[c].y, left = Q.life.fry.filter((f) => f.home === i && f.b === i && !f.mode && !f.out).length; G().enemies.clear(); step(60 * 17);
    return ok(dull > 0.9 && below > 0.05 && below < dull && left === 0 && Q.pool[i].y < 0.01, { dull: r3(dull), below: r3(below), left, later: r3(Q.pool[i].y) });
  },
});

story('shore/the-pools-keep-to-their-budget', {
  about: 'Beside the stacked pools all that is on them takes at most 7 draws and 32,000 triangles; further off they are drawn half as finely, and from the far side of the shore nothing but the few fry and skippers that are out in the brine.',
  shore: true, setup,
  play() {
    const Q = part(), p = place(), l = Math.hypot(p.x, p.z), all = [Q.stone, Q.water, Q.springs, ...Object.values(Q.life.M).map((m) => m.mesh)];
    const cost = () => { const on = all.filter((m) => m.visible); return { draws: on.length, triangles: on.reduce((n, { geometry: g }) => n + Math.min(g.drawRange.count, g.index.count) / 3 * (g.isInstancedBufferGeometry ? g.instanceCount : 1), 0) }; };
    const at = (d) => { const k = 1 - d / l; stand(p.x * k, p.z * k); step(20); return cost(); }, close = at(1), far = at(2.9), gone = at(l + 2.4);
    return ok(close.draws <= 7 && close.triangles <= 32000 && far.triangles < close.triangles * 0.65 && gone.draws <= 3 && gone.triangles < 1500, { close, far, gone });
  },
});
