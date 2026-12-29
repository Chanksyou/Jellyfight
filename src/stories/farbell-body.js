// Stories: the first soldier's body and the past selves (src/farbell-model.js) by themselves, on coast number 7: what they cost, that they move alike at any frame rate, stand on feet that stay, and what gives a pale one away. src/stories.js imports this file in order.
import { G, V, fresh, ok, step, story, tp } from './kit.js';
import { Selves, Soldier } from '../farbell-model.js';

const ARM = 10, bodyStory = (name, about, play, more = {}) => story('coast/farbell-' + name, {
  about, coast: true, body: play, ...more, setup() { fresh({ waves: false, bubbles: false, lash: false, elites: false }); },
  async play() { const M = G().APT.jungle, had = M.selves, S = new Soldier(M), L = new Selves(M); try { return await play(S, L, M); } finally { S.dispose(); L.dispose(); M.selves = had; } },
});
// it set down in the middle, and `secs` s of `act(t, dt)` played at `hz` steps a second; `each(dt)` after every one
function run(S, L, hz, secs, act, each = () => {}) {
  S.settle(); S.at.set(0, S.floor, 0); S.face = 0; S.t = 0; S.blink = 3; S.phase = 0; S.awake(); S.want.look = V(0, 0.1, 1); const dt = 1 / hz;
  for (let i = 0; i < Math.round(hz * secs); i++) { act(i * dt, dt); S.update(dt); L.update(dt); each(dt); }
}
const LEAP = (S) => (t) => { S.want.low = S.want.gather = t < 0.4 ? 1 : 0; const u = (t - 0.4) / 0.9; S.air = u > 0 && u < 1; S.at.y = S.floor + (S.air ? 2.4 * u * (1 - u) : 0); };
const LASH = (S) => (t) => { S.want.spread = t < 0.4 ? 1 : 0; if (t >= 0.4 && t < 1.3) S.lash(Math.min(2, Math.floor((t - 0.4) / 0.3)), (t - 0.4) / 0.3 % 1); };
const SKIP = (S) => (t) => { S.want.lean = t < 0.4 ? -1 : 0; S.at.z = 1.8 * Math.min(1, Math.max(0, (t - 0.4) / 0.4)); };
const tip = (S, i) => { const o = (i * 2 * ARM + ARM - 1) * 4; return V(S.joints[o], S.joints[o + 1], S.joints[o + 2]); };

bodyStory('costs-little', 'The first soldier and what the floor shows of it are at most 4 draws and 11,500 triangles at once, whichever likeness it has (its own or the great one, never both); the 14 past selves and theirs are 2 draws, and 1,100 triangles for each with its own; and all of their shaders build.', (S, L) => {
  const { gfx, APT } = G(), tris = (m) => m.geometry.index.count / 3 * (m.geometry.instanceCount ?? 1), n = APT.renderer.info.programs.length; run(S, L, 60, 0.1, () => {}); L.list.forEach((s, i) => { s.at.set((i % 7 - 3) * 0.2, S.floor, -0.3); s.show = s.down = 1; }); L.update(1 / 60);
  const parts = [...S.holder.children, ...L.holder.children]; for (const m of parts) APT.renderer.compile(m, APT.camera, APT.scene); gfx.render();
  const bad = APT.renderer.info.programs.filter((p) => p.diagnostics && !p.diagnostics.runnable).map((p) => p.name), own = {}, most = {}, each = L.holder.children.map((m) => tris(m) / m.geometry.instanceCount);
  for (const size of [1, 1.6, 2, 2.6, 8]) { S.likeness.size = size; S.update(1 / 60); const on = S.holder.children.filter((m) => m.visible); own[size] = on.reduce((a, m) => a + tris(m), 0); most[size] = on.length; }
  return ok(!bad.length && Object.values(most).every((k) => k <= 4) && Object.values(own).every((k) => k <= 11500) && L.holder.children.length === 2 && each[0] + each[1] <= 1100, { draws: most, own, each, bad, built: APT.renderer.info.programs.length - n });
});

bodyStory('moves-alike-at-any-frame-rate', 'It leaps, lashes and skips the same way at 24, 30 and 60 frames a second: its bell and the ends of its arms are where they would be.', (S, L) => {
  const got = {}; let good = true;
  for (const [name, act] of Object.entries({ leap: LEAP(S), lash: LASH(S), skip: SKIP(S) })) {
    const seen = [60, 30, 24].map((hz) => { const l = []; let t = 0; run(S, L, hz, 2, act, (dt) => { t += dt; for (const k of [0.25, 1, 1.75]) if (Math.abs(t - k) < dt / 2) l.push(S.mid.clone(), tip(S, 1), tip(S, 7)); }); return l; });
    const apart = Math.max(...seen.slice(1).flatMap((l) => l.map((p, i) => p.distanceTo(seen[0][i])))); got[name] = +apart.toFixed(3); good &&= seen.every((l) => l.length === 9) && apart < 0.09;
  }
  return ok(good, got);
});

bodyStory('never-jumps', 'Whatever it is told to do, no point of its arms or bell is anywhere else from one frame to the next than it could have swung to.', (S, L) => {
  const acts = { walk: [(t, dt) => { S.at.x += 0.5 * dt; }, 5], leap: [LEAP(S), 14], lash: [LASH(S), 32], stun: [(t) => { S.want.stun = t < 1.2 ? 1 : 0; }, 6], throw: [(t) => { if (t < 0.35) S.throwing(t / 0.35); }, 4], hit: [(t) => { if (t < 0.02) S.wince(null); }, 6], end: [(t) => { S.want.dim = S.want.low = 1; S.want.big = Math.max(0.05, 1 - t); }, 5] }, got = {}; let good = true;
  for (const [name, [act, most]] of Object.entries(acts)) {
    const was = new Float32Array(S.joints.length); let top = 0, lost = false, on = false;
    run(S, L, 60, 2, act, (dt) => { const J = S.joints; if (on) for (let i = 0; i < 9; i++) for (let j = 0; j < ARM; j++) { const o = (i * 2 * ARM + j) * 4, v = Math.hypot(J[o] - was[o], J[o + 1] - was[o + 1], J[o + 2] - was[o + 2]) / dt; top = Math.max(top, v); lost ||= v !== v; } was.set(J); on = true; });
    got[name] = +top.toFixed(1); good &&= !lost && top < most;
  }
  return ok(good, got);
});

bodyStory('feet-stay-where-they-are-put', 'Walking sideways, forward and back it steps: an arm that is down stays where it was put till it is lifted, some are always down, and standing still it moves none of them.', (S, L) => {
  const was = S.arms.map(() => null); let slid = 0, least = 9, steps = 0, idle = 0;
  run(S, L, 60, 4, (t, dt) => { if (t < 3) { S.at.x += 0.4 * Math.cos(t * 1.5) * dt; S.at.z += 0.4 * Math.sin(t * 1.5) * dt; } }, () => { let down = 0; S.arms.forEach((l, i) => { if (l.down) { down++; if (was[i]) slid = Math.max(slid, was[i].distanceTo(l.foot)); else if (S.t > 0.1) steps++; was[i] = l.foot.clone(); } else { was[i] = null; if (S.t > 3.6) idle++; } }); least = Math.min(least, down); });
  return ok(slid < 1e-4 && least >= 3 && steps > 20 && idle === 0, { slid, least, steps, idle });
});

bodyStory('is-hit-where-it-is-drawn', 'The points it is hit at go where its bell goes: on the ground, up in the air, and lying stunned.', (S, L) => {
  const got = {}; let good = true; for (const [name, act, high] of [['walk', (t, dt) => { S.at.x += 0.5 * dt; }, [0.05, 0.13]], ['air', () => { S.air = true; S.at.y = S.floor + 0.5; }, [0.52, 0.66]], ['stun', () => { S.want.stun = 1; }, [0.01, 0.07]]]) {
    run(S, L, 60, 1.2, act); const p = S.points[0], up = p.p.y - S.floor, off = p.p.distanceTo(S.mid), away = Math.hypot(p.p.x - S.at.x, p.p.z - S.at.z); got[name] = { up: +up.toFixed(3), off: +off.toFixed(3), away: +away.toFixed(3) }; good &&= up > high[0] && up < high[1] && off < 0.04 && away < 0.07;
  }
  return ok(good, got);
});

bodyStory('lash-reaches-65-cm', 'Its arms sweep almost half a circle, low, 65 cm out: left to right, then right to left, then both at once.', (S, L) => {
  let far = 0, high = 0; const ends = [[9, -9], [9, -9], [9, -9]];
  run(S, L, 60, 1.6, LASH(S), () => { const s = S.stroke; if (s.on < 1 || s.k < 0.12 || s.k > 0.88) return; for (const i of [0, 1, 2, 4, 6, 7, 8]) { const p = tip(S, i), r = Math.hypot(p.x - S.at.x, p.z - S.at.z); far = Math.max(far, r); if (r > 0.5) { const a = Math.atan2(p.x - S.at.x, p.z - S.at.z), e = ends[s.beat]; e[0] = Math.min(e[0], a); e[1] = Math.max(e[1], a); high = Math.max(high, p.y - S.floor); } } });
  const wide = ends.map(([a, b]) => +(b - a).toFixed(2)); return ok(far > 0.58 && far < 0.72 && high < 0.10 && wide.every((w) => w > 2.2), { far: +far.toFixed(2), high: +high.toFixed(3), wide });
});

bodyStory('past-selves-are-whole-bells', 'A past self is a jelly: its bell is a dome no wider than the jelly\'s own, closed at the crown, and it has arms that reach the sand. What is broken off it is taken from that, and the Farbell among them is broken another way each time.', (S, L) => {
  const got = L.holder.children.map((m) => { const { position: p, aPart: k, normal: n } = m.geometry.attributes, used = new Set(m.geometry.index.array), arms = new Set(); let wide = 0, crown = 0, top = 0; for (const i of used) { if (k.getX(i) === 4) arms.add(k.getW(i)); if (k.getX(i) !== 1) continue; const r = Math.hypot(p.getX(i), p.getZ(i)); wide = Math.max(wide, r); top = Math.max(top, p.getY(i)); if (k.getZ(i) === 0) crown = Math.max(crown, r); } return { wide: +wide.toFixed(3), crown: +crown.toFixed(3), top: +top.toFixed(3), arms: arms.size, n: n.count }; });
  const its = new Set(); for (let i = 0; i < 6; i++) { L.guest(S); its.add(L.moving[14].own.toFixed(3)); L.guest(S); L.guest(null); }
  return ok(its.size === 6 && got.length === 2 && got.every((g) => g.wide > 0.2 && g.wide < 0.34 && g.crown < 0.04 && g.top > 0.35 && g.top < 0.45 && g.arms === 7), got);
});

bodyStory('great-one-stays-under-the-floor', 'With a likeness of 8 the great one is under the floor and its own small one is gone: its arms keep moving when nothing else does, none of it comes up through the floor, not at a Tell and not in a rage, and with a likeness of 1 it is not there.', (S, L) => {
  const got = {}, great = (i, j) => ((16 + i) * 2 * ARM + j) * 4; let good = true;
  for (const [name, act] of [['rest', () => {}], ['tell', (t) => { S.ribs = Math.min(1, t); }], ['rage', (t) => { S.want.rage = 1; S.ribs = t % 1; }]]) {
    let high = -9, moved = 0, was = null; run(S, L, 60, 3, (t, dt) => { S.likeness.size = 8; act(t, dt); }, () => { const J = S.joints; let sum = 0; for (let i = 0; i < 9; i++) for (let j = 0; j < ARM; j++) high = Math.max(high, J[great(i, j) + 1] - S.floor); for (let i = 0; i < 9; i++) sum += J[great(i, 8)] + J[great(i, 8) + 2]; if (was !== null) moved += Math.abs(sum - was); was = sum; });
    got[name] = { high: +high.toFixed(3), moved: +moved.toFixed(2) }; good &&= S.meshes.great.visible && !S.meshes.likeness.visible && high < 0.005 && moved > 0.1;
  }
  S.likeness.size = 1; S.update(1 / 60); return ok(good && !S.meshes.great.visible && S.meshes.likeness.visible, got);
});

bodyStory('a-pale-one-is-known-only-by-the-floor', 'Among the past selves it is one of them: drawn with the same size of likeness the picture is the same as with a Self in its place, and with its own likeness only the floor differs.', async (S, L, M) => {
  const { gfx, APT, tpc } = G(), gl = APT.renderer.getContext(), W = gl.drawingBufferWidth, H = gl.drawingBufferHeight, y = S.floor, at = V(0, y, 0), cam = APT.camera, up = tpc.update; tp(0.9, M.land.at(0.9, 1.4) + 0.02, 1.4, 0); step(2);
  const { Mesh, CircleGeometry, MeshBasicMaterial } = await import('three'), floor = new Mesh(new CircleGeometry(3, 48).rotateX(-Math.PI / 2), new MeshBasicMaterial({ color: 0x05060a })); floor.position.y = y + 0.03; floor.renderOrder = -2; M.root.add(floor); const tide = M.tide, before = L.moving[14].own; M.tide = { y: y + 0.03 }; at.y = y + 0.03; tpc.update = () => {};
  const shot = (who) => {
    S.settle(); S.at.copy(at); S.face = 0; S.awake(); S.want.pale = who.pale; S.stand(); S.likeness.size = who.size; for (const s of L.list) s.show = 0; const s = L.list[4]; s.at.copy(at); s.face = 0; s.down = 1; s.side = -1; s.wrong = 0; s.show = who.pale ? 0 : 1; if (!who.pale) S.sleep();
    for (const m of [L.moving[4], L.moving[14]]) { m.fresh = true; m.own = before; m.blink = 3; m.phase = 0; for (const q of ['gx', 'gy', 'roll', 'pitch', 'low', 'fx', 'fy', 'fz']) m[q].set(0); }
    L.host = who.pale ? S : null; L.eye.set(0, y + 0.3, 1.1); L.update(0); L.update(1 / 60); if (who.pale) for (const k in S.meshes) if (k !== 'great') S.meshes[k].visible = false;
    cam.position.set(0, y + 0.35, 1.0); cam.lookAt(0, y + 0.06, 0); cam.updateMatrixWorld(); gfx.render(); gl.bindFramebuffer(gl.FRAMEBUFFER, null); const px = new Uint8Array(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, px); return px;
  };
  let self, same, wrong; try { self = shot({ pale: 0, size: 1 }); same = shot({ pale: 1, size: 1 }); wrong = shot({ pale: 1, size: 6 }); } finally { tpc.update = up; floor.removeFromParent(); M.tide = tide; }
  cam.position.set(0, y + 0.35, 1.0); cam.lookAt(0, y + 0.06, 0); cam.updateMatrixWorld(); const feet = (V(0, at.y + 0.055, 0).project(cam).y + 1) / 2 * H, differ = (a, b) => { let above = 0, below = 0; for (let k = 0; k < a.length; k += 4) if (Math.abs(a[k] - b[k]) + Math.abs(a[k + 1] - b[k + 1]) + Math.abs(a[k + 2] - b[k + 2]) > 24) { if ((k / 4 / W | 0) > feet) above++; else below++; } return { above, below }; };
  const none = differ(self, same), floorOnly = differ(self, wrong); return ok(none.above + none.below < W * H * 0.0002 && floorOnly.below > W * H * 0.0012 && floorOnly.above < floorOnly.below * 0.02, { none, floorOnly, size: [W, H] });
}, { readback: true });
