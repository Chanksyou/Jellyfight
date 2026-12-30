// Stories: the Stillclaw's body (src/stillclaw-model.js) by itself, on shore number 7: that it moves alike at any frame rate, never jumps, puts its feet down where they stay, lands a blow when and where it was told to, holds dead still, and leaps. src/stories.js imports this file in order.
import { G, fresh, ok, story } from './kit.js';
import { SIZE } from '../stillclaw-model.js';

const bodyStory = (name, about, play) => story('shore/stillclaw-body-' + name, { about, shore: true, body: play, setup() { fresh({ bubbles: false, elites: false }); }, play() { const M = globalThis.APT.jungle.rise.crab; try { return play(M); } finally { M.sleep(); } } });
// it set down in the middle, and `secs` s of `act(t, dt)` played at `hz` steps a second; `each(dt)` after every one
function run(M, hz, secs, act, each = () => {}) {
  M.at.set(0, 0, 0); M.face = 0; M.t = 0; M.want.look = null; M.awake(); const dt = 1 / hz;
  for (let i = 0; i < Math.round(hz * secs); i++) { M.reset(); act(i * dt, dt); M.update(dt); each(dt); }
}
const raise = (M) => (t) => { const c = M.claws[0]; c.guard = false; if (t < 1) { c.to.set(0.21, 1.12, 0.35); c.way.set(0, 1, 0.1).normalize(); } else { c.to.set(0.21, 0.15, 1.23); c.way.set(0, -0.05, 1).normalize(); c.w = 40; } };
// the fastest that any of its pieces went from one frame to the next (m/s, at its joint and 15 cm along it), and if any was nowhere;
// its eyes and their lids by themselves (`eyes`): one jerks off to the side now and then, when depends on how long it has been drawn before
function fastest(M) {
  const B = M.skin.bones, was = new Float32Array(B.length); let top = 0, eyes = 0, lost = false, on = false;
  return { each(dt) { if (on) for (let o = 0; o < B.length; o += 16) { const v = (Math.hypot(B[o + 2] - was[o + 2], B[o + 6] - was[o + 6], B[o + 10] - was[o + 10]) * 0.15 + Math.hypot(B[o + 3] - was[o + 3], B[o + 7] - was[o + 7], B[o + 11] - was[o + 11])) / dt, e = o / 16 >= 10 && o / 16 < 14; if (e) eyes = Math.max(eyes, v); else top = Math.max(top, v); lost ||= v !== v; } was.set(B); on = true; }, get top() { return +top.toFixed(1); }, get eyes() { return +eyes.toFixed(1); }, get lost() { return lost; } };
}

bodyStory('moves-alike-at-any-frame-rate', 'The Stillclaw raises its big claw and brings it down where it was told to, and it and its shell go the same way at 24, 30 and 60 frames a second.', (M) => {
  const got = [60, 30, 24].map((hz) => { const seen = []; let t = 0; run(M, hz, 2, raise(M), (dt) => { t += dt; for (const k of [0.5, 1, 1.5]) if (Math.abs(t - k) < dt / 2) seen.push(M.claws[0].tip.clone(), M.mid.clone()); }); return seen; });
  const apart = Math.max(...got.slice(1).flatMap((l) => l.map((p, i) => p.distanceTo(got[0][i])))), off = M.claws[0].tip.distanceTo(M.claws[0].to);
  return ok(got.every((l) => l.length === 6) && apart < 0.05 && off < 0.05, { apart: +apart.toFixed(3), off: +off.toFixed(3) });
});

bodyStory('never-jumps', 'Whatever the Stillclaw is told to do, no piece of it is anywhere else from one frame to the next than it could have swung to.', (M) => {
  const EYES = 20, acts = {      // (an eye's jerk is 18 at its fastest, whenever it comes)
    raise: [raise(M), 32], walk: [(t, dt) => { M.at.x += 0.5 * dt; M.face += 0.6 * dt; }, 13], charge: [(t, dt) => { M.at.x += 2.4 * dt * Math.min(1, t * 4); }, 25], hurt: [(t) => { if (t < 0.02) M.flash = 1; }, 11],
    growl: [() => { M.want.growl = 1; }, 10], tip: [(t) => { M.want.tipped = Math.min(1, t * 2) * Math.min(1, Math.max(0, 4 - t * 2)); }, 20], end: [(t) => { M.want.split = Math.min(1, t); M.want.lift = Math.min(1, Math.max(0, t - 0.6)); M.want.dim = 1; }, 8],
  }, got = {}; let good = true;
  for (const [name, [act, most]] of Object.entries(acts)) { const F = fastest(M); run(M, 60, 2.1, act, F.each); got[name] = [F.top, F.eyes]; good &&= !F.lost && F.top < most && F.eyes < EYES; }
  return ok(good, got);
});

bodyStory('feet-stay-where-they-are-put', 'The Stillclaw walks on its feet: a foot that is down stays where it was put, on the ground, till it is lifted; at least one on each side is always down; and none is ever further from it than its leg is long.', (M) => {
  const land = globalThis.APT.jungle.land, was = M.legs.map(() => null); let slid = 0, off = 0, steps = 0, up = 0, far = 0; M.onStep = () => { steps++; };
  run(M, 60, 3, (t, dt) => { M.at.x += 0.4 * Math.cos(t) * dt; M.at.z += 0.4 * Math.sin(t) * dt; M.face += 0.5 * dt; }, () => {
    M.legs.forEach((l, i) => { if (l.down) { if (was[i]) slid = Math.max(slid, was[i].distanceTo(l.foot)); off = Math.max(off, Math.abs(l.foot.y - land.at(l.foot.x, l.foot.z))); was[i] = l.foot.clone(); } else was[i] = null; far = Math.max(far, l.hip.distanceTo(l.ankle)); });
    if (!(M.legs[0].down || M.legs[1].down) || !(M.legs[2].down || M.legs[3].down)) up++;
  });
  M.onStep = null; return ok(slid < 1e-4 && off < 0.004 && steps > 8 && up === 0 && far < 0.52 * SIZE, { slid, off, steps, up, far: +far.toFixed(3) });
});

// --- a claw's blow (`claws[i].blow`)
const lift = (M, i) => { const c = M.claws[i]; c.guard = false; c.w = 9; c.to.set(c.side * 0.4, 1.15, 0.2); c.way.set(0, 1, -0.2).normalize(); };
bodyStory('blow-lands-when-it-should', 'A blow gets faster all the way: its tip is where it was sent exactly when it was told to be, at 24, 30 and 60 frames a second, going at its fastest; it sticks there, and lets go when it is told to.', (M) => {
  const got = {}; let good = true; const V = M.at.constructor, to = new V(0.05, 0.06, 1.15), way = new V(0, -0.1, 1).normalize();
  for (const hz of [60, 30, 24]) for (const [i, secs] of [[0, 1 / 3], [1, 1 / 6], [0, 0.5]]) {
    const c = M.claws[i], n = Math.round(secs * hz), start = hz, seen = [], was = new V(); let k = 0, sent = 0, stuck = false, stays = 0, gone = 0;
    run(M, hz, 2.5, () => { if (k < start) lift(M, i); else if (k === start) { was.copy(c.tip); sent = was.distanceTo(to); c.blow(to, way, secs, { lift: 0.2, past: 0.04 }); } else if (k >= start + hz * 1.0) c.guard = true; k++; }, () => { const j = k - start; if (j > 0 && j <= n) seen.push(c.tip.distanceTo(was)); if (j === n) { stuck = c.stuck; got.off = c.tip.distanceTo(to); } if (j > n && j < hz * 1.0) stays = Math.max(stays, c.tip.distanceTo(to)); if (j === Math.round(hz * 1.5)) gone = c.tip.distanceTo(to); was.copy(c.tip); });
    const last = seen.at(-1), rises = seen.every((v, q) => !q || v > seen[q - 1] - 0.012), early = seen.slice(0, Math.ceil(n / 2)).reduce((a, b) => a + b, 0) / seen.reduce((a, b) => a + b, 0), all = got.off < 0.012 && stuck && rises && last === Math.max(...seen) && early < 0.45 && stays < 0.06 && gone > 0.12 && sent > 0.6; good &&= all;
    got[hz + ' ' + i + ' ' + secs.toFixed(2)] = [all, +got.off.toFixed(3), +(last * hz).toFixed(1), rises, +early.toFixed(2), +stays.toFixed(3), +gone.toFixed(2)].join(' ');
  }
  return ok(good, got);
});

bodyStory('holds-dead-still', 'Told to be still, the Stillclaw is: not a feeler moves, only its eyes, and they are on the jelly. Left to itself it is never still for long.', (M) => {
  const B = M.skin.bones, was = new Float32Array(B.length), look = M.at.clone().set(0.6, 0.1, 1); const moves = (still) => { let most = 0, eyes = 0, k = 0, dead = 0; run(M, 60, 6, (t) => { M.want.still = still; look.x = 0.6 * Math.cos(t); M.want.look = look; k++; }, (dt) => { if (k > 150) { let top = 0; for (let o = 0; o < B.length; o += 16) { const v = Math.hypot(B[o + 3] - was[o + 3], B[o + 7] - was[o + 7], B[o + 11] - was[o + 11], B[o + 2] - was[o + 2], B[o + 6] - was[o + 6], B[o + 10] - was[o + 10]) / dt, e = o / 16 >= 10 && o / 16 < 14; if (e) eyes = Math.max(eyes, v); else top = Math.max(top, v); } most = Math.max(most, top); if (top < 0.02) dead++; } was.set(B); }); return { most: +most.toFixed(3), eyes: +eyes.toFixed(2), dead: dead / (k - 150) }; };
  const still = moves(1), left = moves(0); return ok(still.most < 0.02 && still.eyes > 0.1 && left.most > 0.5 && left.dead < 0.05, { still, left });
});

bodyStory('leaps', 'Lifted off the ground the Stillclaw draws its legs in under it, reaches for the ground again as it falls, and drives down into them as it lands, alike at any frame rate.', (M) => {
  const land = globalThis.APT.jungle.land, y0 = land.at(0, 0), got = [60, 30, 24].map((hz) => { let high = 9, near = 9, dip = 9, off = 0, down = false; run(M, hz, 2.6, (t) => { const u = (t - 1) / 0.7; M.at.y = y0; if (t < 1) M.want.crouch = 1; else if (u < 1) M.at.y = y0 + 3 * u * (1 - u); else if (!down) { down = true; M.land(1); } }, () => { const up = M.at.y - y0, foot = Math.min(...M.legs.map((l) => l.foot.y)) - y0; if (up > 0.7) { high = Math.min(high, foot); near = Math.min(near, ...M.legs.map((l) => 1.4 - Math.hypot(l.foot.x - M.at.x, l.foot.z - M.at.z))); } if (down) dip = Math.min(dip, M.mid.y - y0); }); off = Math.max(...M.legs.map((l) => l.down ? Math.abs(l.foot.y - land.at(l.foot.x, l.foot.z)) : 9)); return { high: +high.toFixed(2), near: +near.toFixed(2), dip: +dip.toFixed(3), off: +off.toFixed(3) }; });
  return ok(got.every((g) => g.high > 0.4 && g.near > 0.6 && g.dip < 0.30 && g.off < 0.004 && Math.abs(g.dip - got[0].dip) < 0.03), got);
});

bodyStory('threatens', 'Threatening, the Stillclaw stands far taller and wider than it does at rest, its face to the jelly and its mouth open; it comes out of it again, and nothing of it jumps.', (M) => {
  const size = () => [Math.max(...M.claws.map((c) => c.tip.y)), M.claws[0].tip.distanceTo(M.claws[1].tip), M.skin.uniforms.uMaw.value]; let rest, up; const F = fastest(M); run(M, 60, 3.5, (t) => { M.want.threat = t > 0.5 && t < 2 ? 1 : 0; if (t > 0.49 && t < 0.51) rest = size(); if (t > 1.8 && t < 1.82) up = size(); }, F.each);
  const back = size(); return ok(up[0] > rest[0] * 2 && up[1] > rest[1] * 1.6 && up[2] > 0.5 && Math.abs(back[0] - rest[0]) < 0.12 && back[2] < 0.3 && !F.lost && F.top < 22 && F.eyes < 22, { rest: rest.map((v) => +v.toFixed(2)), up: up.map((v) => +v.toFixed(2)), back: back.map((v) => +v.toFixed(2)), top: F.top, eyes: F.eyes });
});

bodyStory('is-where-it-is-drawn', 'The lumps that shots and the jelly meet are where the Stillclaw is drawn: on its shell, its claws and its legs, whatever it is doing.', (M) => {
  run(M, 60, 1.2, raise(M)); const B = M.skin.bones, at = (row, z) => M.at.clone().set(B[row * 16 + 3] + B[row * 16 + 2] * z, B[row * 16 + 7] + B[row * 16 + 6] * z, B[row * 16 + 11] + B[row * 16 + 10] * z);
  // (its pieces lie out from their joints: the big hand is the 17th, the small one the 21st)
  const spine = [at(1, 0), at(1, 0.1), at(1, -0.1), at(14, 0.3), at(18, 0.3), ...[0.1, 0.25, 0.4].flatMap((z) => [at(16, z), at(20, z)]), ...[0, 1, 2, 3].flatMap((i) => [at(22 + i * 3 + 1, 0.13), at(22 + i * 3 + 2, 0.05), at(22 + i * 3 + 2, 0.12)])];
  const off = M.points.slice(5).map(({ p, r }) => Math.min(...spine.map((s) => s.distanceTo(p))) - r), worst = Math.max(...off); return ok(worst < 0.06 && G().run, { worst: +worst.toFixed(3) });
});
