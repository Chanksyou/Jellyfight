// Stories: the Stillclaw's body (src/stillclaw-model.js) by itself, on shore number 7: that it moves alike at any frame rate, never jumps, and puts its feet down where they stay. src/stories.js imports this file in order.
import { G, fresh, ok, story } from './kit.js';

const bodyStory = (name, about, play) => story('shore/stillclaw-body-' + name, { about, shore: true, setup() { fresh({ bubbles: false, elites: false }); }, play() { const M = globalThis.APT.jungle.rise.crab; try { return play(M); } finally { M.sleep(); } } });
// it set down in the middle, and `secs` s of `act(t, dt)` played at `hz` steps a second; `each(dt)` after every one
function run(M, hz, secs, act, each = () => {}) {
  M.at.set(0, 0, 0); M.face = 0; M.t = 0; M.want.look = null; M.awake(); const dt = 1 / hz;
  for (let i = 0; i < Math.round(hz * secs); i++) { M.reset(); act(i * dt, dt); M.update(dt); each(dt); }
}
const raise = (M) => (t) => { const c = M.claws[0]; c.guard = false; if (t < 1) { c.to.set(0.15, 0.8, 0.25); c.way.set(0, 1, 0.1).normalize(); } else { c.to.set(0.15, 0.11, 0.88); c.way.set(0, -0.05, 1).normalize(); c.w = 40; } };
// the fastest that any of its pieces went from one frame to the next (m/s, at its joint and 15 cm along it), and if any was nowhere
function fastest(M) {
  const B = M.skin.bones, was = new Float32Array(B.length); let top = 0, lost = false, on = false;
  return { each(dt) { if (on) for (let o = 0; o < B.length; o += 16) { const v = (Math.hypot(B[o + 2] - was[o + 2], B[o + 6] - was[o + 6], B[o + 10] - was[o + 10]) * 0.15 + Math.hypot(B[o + 3] - was[o + 3], B[o + 7] - was[o + 7], B[o + 11] - was[o + 11])) / dt; top = Math.max(top, v); lost ||= v !== v; } was.set(B); on = true; }, get top() { return +top.toFixed(1); }, get lost() { return lost; } };
}

bodyStory('moves-alike-at-any-frame-rate', 'The Stillclaw raises its big claw and brings it down where it was told to, and it and its shell go the same way at 24, 30 and 60 frames a second.', (M) => {
  const got = [60, 30, 24].map((hz) => { const seen = []; let t = 0; run(M, hz, 2, raise(M), (dt) => { t += dt; for (const k of [0.5, 1, 1.5]) if (Math.abs(t - k) < dt / 2) seen.push(M.claws[0].tip.clone(), M.mid.clone()); }); return seen; });
  const apart = Math.max(...got.slice(1).flatMap((l) => l.map((p, i) => p.distanceTo(got[0][i])))), off = M.claws[0].tip.distanceTo(M.claws[0].to);
  return ok(got.every((l) => l.length === 6) && apart < 0.05 && off < 0.05, { apart: +apart.toFixed(3), off: +off.toFixed(3) });
});

bodyStory('never-jumps', 'Whatever the Stillclaw is told to do, no piece of it is anywhere else from one frame to the next than it could have swung to.', (M) => {
  const acts = {
    raise: [raise(M), 32], walk: [(t, dt) => { M.at.x += 0.5 * dt; M.face += 0.6 * dt; }, 9], charge: [(t, dt) => { M.at.x += 2.4 * dt * Math.min(1, t * 4); }, 18], hurt: [(t) => { if (t < 0.02) M.flash = 1; }, 6],
    growl: [() => { M.want.growl = 1; }, 6], tip: [(t) => { M.want.tipped = Math.min(1, t * 2) * Math.min(1, Math.max(0, 4 - t * 2)); }, 14], end: [(t) => { M.want.split = Math.min(1, t); M.want.lift = Math.min(1, Math.max(0, t - 0.6)); M.want.dim = 1; }, 8],
  }, got = {}; let good = true;
  for (const [name, [act, most]] of Object.entries(acts)) { const F = fastest(M); run(M, 60, 2.1, act, F.each); got[name] = F.top; good &&= !F.lost && F.top < most; }
  return ok(good, got);
});

bodyStory('feet-stay-where-they-are-put', 'The Stillclaw walks on its feet: a foot that is down stays where it was put, on the ground, till it is lifted; at least one on each side is always down; and none is ever further from it than its leg is long.', (M) => {
  const land = globalThis.APT.jungle.land, was = M.legs.map(() => null); let slid = 0, off = 0, steps = 0, up = 0, far = 0; M.onStep = () => { steps++; };
  run(M, 60, 3, (t, dt) => { M.at.x += 0.4 * Math.cos(t) * dt; M.at.z += 0.4 * Math.sin(t) * dt; M.face += 0.5 * dt; }, () => {
    M.legs.forEach((l, i) => { if (l.down) { if (was[i]) slid = Math.max(slid, was[i].distanceTo(l.foot)); off = Math.max(off, Math.abs(l.foot.y - land.at(l.foot.x, l.foot.z))); was[i] = l.foot.clone(); } else was[i] = null; far = Math.max(far, l.hip.distanceTo(l.ankle)); });
    if (!(M.legs[0].down || M.legs[1].down) || !(M.legs[2].down || M.legs[3].down)) up++;
  });
  M.onStep = null; return ok(slid < 1e-4 && off < 0.004 && steps > 8 && up === 0 && far < 0.52, { slid, off, steps, up, far: +far.toFixed(3) });
});

bodyStory('is-where-it-is-drawn', 'The lumps that shots and the jelly meet are where the Stillclaw is drawn: on its shell, its claws and its legs, whatever it is doing.', (M) => {
  run(M, 60, 1.2, raise(M)); const B = M.skin.bones, at = (row, z) => M.at.clone().set(B[row * 16 + 3] + B[row * 16 + 2] * z, B[row * 16 + 7] + B[row * 16 + 6] * z, B[row * 16 + 11] + B[row * 16 + 10] * z);
  // (its pieces lie out from their joints: the big hand is the 17th, the small one the 21st)
  const spine = [at(1, 0), at(1, 0.1), at(1, -0.1), at(14, 0.3), at(18, 0.3), ...[0.1, 0.25, 0.4].flatMap((z) => [at(16, z), at(20, z)]), ...[0, 1, 2, 3].flatMap((i) => [at(22 + i * 3 + 1, 0.13), at(22 + i * 3 + 2, 0.05), at(22 + i * 3 + 2, 0.12)])];
  const off = M.points.slice(5).map(({ p, r }) => Math.min(...spine.map((s) => s.distanceTo(p))) - r), worst = Math.max(...off); return ok(worst < 0.06 && G().run, { worst: +worst.toFixed(3) });
});
