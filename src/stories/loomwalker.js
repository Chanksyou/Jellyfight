// Stories: the Loomwalker (src/loomwalker.js, src/loomwalker-model.js), the test jungle's third Elite of its own, on jungle number 7.
// Shared helpers are in ./kit.js; src/stories.js imports this file in order.

import { PLAYER, bus } from '../events.js';
import { CONTENT } from '../content.js';
import { sfx, unlock as unlockAudio, loadPack, cueLog, freeVoices } from '../sfx.js';
import { EVERY_ATTACK, G, checkAttack, loom, loomSpot, fresh, ok, record, shownWarnings, startLoom, step, story, stub, tp, volumePairs, noChests } from './kit.js';

const SK = () => CONTENT.elites.loomwalker.skills;
const hits = (log) => log.filter((d) => d.source === 'loomwalker' && d.targetId === PLAYER && !d.touch);
const say = (o) => JSON.parse(JSON.stringify(o, (_, v) => (typeof v === 'number' ? +v.toFixed(3) : v)));
const lwStory = (name, about, play, more = {}) => story('loomwalker/' + name, { about, jungle: true, setup() { fresh({ bubbles: false, lash: false }); }, play, ...more });
// put the held jelly at (x, z) from its spot (its own frame: the world's)
function putAt(e, x, z) { const { player, APT } = G(), P = player.position, h = e.brain.home; P.x = h.x + x; P.z = h.z + z; P.y = APT.jungle.land.at(P.x, P.z) + 0.001; }
function keepAt(e, d, way) {
  const { player } = G(), P = player.position, a = way ?? Math.atan2(P.x - e.base.x, P.z - e.base.z);
  putAt(e, e.base.x - e.brain.home.x + Math.sin(a) * d, e.base.z - e.brain.home.z + Math.cos(a) * d);
}
// the brain's idea of where the jelly is, now (it reads it each frame; pick() is asked between)
function sync(e) { const B = e.brain, P = G().player.position; B.px = P.x - B.home.x; B.pz = P.z - B.home.z; B.far = Math.hypot(B.px - B.x, B.pz - B.z); }
// the middle of one of its threads (from its spot), and a point well off every thread
const onThread = (B, i, s = 0.5) => { const T = B.model.threads[i]; return [T.ax + (T.bx - T.ax) * s, T.az + (T.bz - T.az) * s]; };
// play one attack to its end; each(i) runs before every frame
function whole(e, each = () => {}, most = 900) {
  let began = false, n = 0;
  for (; n < most; n++) { each(n); step(1); began ||= e.state === 'windup'; if (began && e.state === 'idle') break; }
  e.cool = 1e9;
  return n;
}

lwStory('every-attack-warns', "Each of its attacks shows a floor shape with a volume over it, the two filling together, builds no shader, and leaves no Warning behind.", () => {
  const out = {}, bad = [];
  for (const [name, a] of Object.entries(EVERY_ATTACK.jungle.loomwalker)) { const r = out[name] = checkAttack('loomwalker', name, a); if (!(r.shown && r.filling && r.gone && r.newShaders === 0)) bad.push(name); }
  return ok(!bad.length, { bad, ...out });
});

lwStory('it-picks-by-where-you-are', "Far off it plays its Tune, and never twice running; on one of its threads it plucks it; close in front it snaps; otherwise it spears, and it never goes more than two attacks without a spear.", () => {
  const e = startLoom(null), B = e.brain, out = {}, S = SK();
  const at = (x, z) => { putAt(e, x, z); sync(e); };
  const off = (() => { for (let k = 0; k < 40; k++) { const a = k * 2.4, r = 0.25 + (k % 4) * 0.03, x = B.x + Math.sin(a) * r, z = B.z + Math.cos(a) * r; let near = 9; for (let i = 0; i < 5; i++) near = Math.min(near, B.across(i, x, z).d); if (near > S.pluck.width) return [x, z]; } return null; })();
  B.count = 0; B.since = 0; B.last = null; at(B.x + Math.sin(B.yaw) * 0.9, B.z + Math.cos(B.yaw) * 0.9); out.far = B.pick(); B.since = 0; out.twice = B.pick(); B.count = 2;
  B.since = 0; at(...onThread(B, 0, 0.45)); out.thread = B.far < S.tune.near ? B.pick() : 'too far';
  B.since = 0; at(B.x + Math.sin(B.yaw) * 0.12, B.z + Math.cos(B.yaw) * 0.12); out.close = B.onThread() < 0 ? B.pick() : 'snap';
  B.since = 0; B.last = null; if (off) at(...off); out.middle = off ? B.pick() : 'none';
  B.since = 2; at(B.x + Math.sin(B.yaw) * 0.9, B.z + Math.cos(B.yaw) * 0.9); out.third = B.pick();
  return ok(out.far === 'tune' && out.twice !== 'tune' && out.thread === 'pluck' && out.close === 'snap' && out.middle === 'spear' && out.third === 'spear', out);
});

lwStory('spear-legs-stick', "Spear: its two front legs come down in two circles where the jelly is and hit once; then they stay stuck in the ground for its whole opening, where hits do their normal damage and nothing threatens. Just past the circles it misses.", () => {
  const S = SK().spear, e = startLoom('spear', { at: [0, 0.3] }), a = record('damage_taken'); let high = 0;
  whole(e, () => { high = Math.max(high, e.brain.feet[0].up); });
  const stood = hits(a).map((d) => d.amount), B = e.brain, F = [0, 1].map((i) => ({ x: B.feet[i].x, z: B.feet[i].z }));
  let n = 0, moved = 0, busy = false; const hp = e.hp; e.damage(10); const took = hp - e.hp;
  for (; n < 400 && B.move === 'stuck'; n++) { step(1); if (B.move === 'stuck' && B.t < B.secs - 0.25) for (const i of [0, 1]) moved = Math.max(moved, Math.hypot(B.feet[i].x - F[i].x, B.feet[i].z - F[i].z)); busy ||= shownWarnings().floor.length > 0; }
  const f = startLoom('spear', { at: [0, 0.3] }); let way = null; const b = record('damage_taken');
  whole(f, () => { const m = f.brain.marks[0]; if (m && f.brain.t > m.lock + 0.02) { way ??= [m.x + Math.sin(m.y) * (S.radius * 2 + 0.06), m.z + Math.cos(m.y) * (S.radius * 2 + 0.06)]; putAt(f, ...way); } });
  return ok(stood.length === 1 && stood[0] === S.dmg && high > 0.2 && Math.abs(n / 60 - S.stuck) < 0.1 && moved < 1e-6 && took === 10 && !busy && !hits(b).length, say({ stood, high, stuck: n / 60, moved, took, busy, past: hits(b).length }));
});

lwStory('reaches-you-at-the-far-edge', "No safe spot: a jelly that stands still at the far edge of its ground, between two of its strings where no strip lights, is still hit within half a minute.", () => {
  const out = {};
  for (const i of [3, 5, 9]) {   // (the ground is level out to there on these sides)
    const e = startLoom(null), B = e.brain, at = B.model.threads, a = (i + 0.5) * Math.PI / at.length + 0.3, x = Math.sin(a) * 0.97, z = Math.cos(a) * 0.97, log = record('damage_taken');
    e.cool = 0; let n = 0; for (; n < 60 * 30 && !hits(log).length; n++) { putAt(e, x, z); step(1); }
    out[i] = { off: Math.min(...at.map((_, k) => B.model.off(k, x, z))), hits: hits(log).length, after: n / 60 };
  }
  return ok(Object.values(out).every((o) => o.hits && o.off > SK().tune.width / 2), say(out));
});

lwStory('snap-bites-in-front', "Snap: close in front it drops and snaps snaps= times over a wedge before it, hitting each time; beside its back legs it never touches you.", () => {
  const S = SK().snap, e = startLoom('snap', { at: [0, 0.16] }), a = record('damage_taken');
  whole(e, () => keepAt(e, 0.14, e.brain.yaw));
  const front = hits(a).length, f = startLoom('snap', { at: [0, 0.16] }), b = record('damage_taken');
  whole(f, () => keepAt(f, S.radius + 0.1, f.brain.yaw));
  return ok(front === S.snaps && !hits(b).length, { front, past: hits(b).length });
});

lwStory('snap-is-a-pounce', "Its Snap is its whole body: it folds down low with its front legs raised, springs with every foot off the ground, and lands nearer you with all of them planted, low, before it rises again. It stops short of you, and stays on its own ground.", () => {
  const S = SK().snap, e = startLoom('snap', { at: [0, 0.24] }), B = e.brain, M = B.model, W = [0, 1, 4, 5, 6, 7], home = [B.x, B.z], y0 = M.chest.y - e.base.y;
  const r = { stood: y0, low: 9, arms: 0, high: 0, fewest: 6, gone: [], land: [], near: 9 }; let done = 0, was = null, late = 0;
  whole(e, (n) => {
    if (B.move !== 'snap') return; const y = M.chest.y - e.base.y, on = W.filter((i) => B.feet[i].up < 0.004).length;
    if (!B.leap && !B.done) { r.low = Math.min(r.low, y); r.arms = Math.max(r.arms, Math.min(B.feet[0].up, B.feet[1].up)); }
    if (B.leap) { r.fewest = Math.min(r.fewest, on); r.high = Math.max(r.high, y); was ||= [B.x, B.z]; }
    if (B.done > done) { done = B.done; r.land.push(on); r.gone.push(Math.hypot(B.x - was[0], B.z - was[1])); was = null; late = n; }
    if (n === late + 5) r.sunk = y;
    r.near = Math.min(r.near, Math.hypot(B.px - B.x, B.pz - B.z)); r.out = Math.hypot(B.x - home[0], B.z - home[1]);
  });
  return ok(r.low < y0 * 0.62 && r.arms > 0.2 && r.fewest === 0 && r.high > r.low + 0.05 && r.land.length === S.snaps && r.land.every((n) => n === 6) && r.gone[0] > 0.08 && r.sunk < y0 * 0.7 && r.near > 0.08, say(r));
});

lwStory('snap-spares-you-outside-its-wedge', "Back out of the wedge before it lands and nothing of it hurts you, neither the bite nor a leg or feeler coming down past it.", () => {
  const out = [], S = SK().snap;
  for (const from of [0.14, 0.2, 0.26]) for (const way of [-0.4, -0.2, 0, 0.2, 0.4]) {
    const e = startLoom('snap', { at: [0, from] }), B = e.brain, log = record('damage_taken');
    // (it has stopped turning: you are a jelly's width past the end of the wedge, and stay there while its feet come down)
    for (let n = 0, after = 0; n < 200 && after < 14; n++) { step(1); if (B.done) after++; if (B.move === 'snap' && (B.leap || B.done)) putAt(e, B.apex[0] + Math.sin(B.yaw + way) * (S.radius + 0.06), B.apex[1] + Math.cos(B.yaw + way) * (S.radius + 0.06)); }
    out.push({ from, way, done: B.done, hurt: log.filter((h) => h.targetId === PLAYER).map((h) => (h.touch ? 'touch' : h.source)) });
  }
  return ok(out.every((o) => o.done === 1 && !o.hurt.length), say(out));
});

lwStory('all-of-it-is-on-the-screen', "Its fight view, on a phone: its body and all eight knees stay on the screen while it stands, spears, snaps and plays its Tune.", () => {
  const out = {}, cam = G().APT.camera;
  for (const [name, at] of [['spear', 0.32], ['snap', 0.2], ['tune', 0.5]]) {
    const e = startLoom(name, { at: [0, at] }), M = e.brain.model, v = M.chest.clone(); let far = 0, off = 0, n = 0;
    whole(e, () => { cam.updateMatrixWorld(); for (const p of [null, ...M.legs.map((l) => l.P[14])]) { if (p) M.world(p, v); else v.copy(M.chest); v.project(cam); const d = Math.max(Math.abs(v.x), Math.abs(v.y)); far = Math.max(far, d); n++; if (d > 1 || v.z > 1) off++; } });
    out[name] = { far, off: off / n };
  }
  return ok(Object.values(out).every((o) => o.off < 0.02), say(out));
});

lwStory('pluck-whips-the-thread-you-are-on', "Pluck: on one of its threads, it draws that thread up and lets it go: the whole thread becomes a wall that hits you anywhere along it. Off the thread, a jelly's width away, nothing touches you.", () => {
  const S = SK().pluck, out = {};
  for (const [name, side] of [['on', 0], ['off', S.width / 2 + 0.05]]) {
    const e = startLoom(null), B = e.brain;
    const T = B.model.threads[0], l = Math.hypot(T.bx - T.ax, T.bz - T.az), [x, z] = onThread(B, 0, 0.8); putAt(e, x + (T.bz - T.az) / l * side, z - (T.bx - T.ax) / l * side);
    const log = record('damage_taken'); B.force = 'pluck'; e.cool = 0; B.th = 0;
    let wall = 0, thread = -1; const keep = { ...G().player.position };
    whole(e, () => { const P = G().player.position; P.x = keep.x; P.z = keep.z; thread = B.move === 'pluck' ? B.th : thread; wall = Math.max(wall, B.model.threads[0].ring); });
    out[name] = { hits: hits(log).map((h) => h.amount), thread, wall };
  }
  return ok(out.on.hits.length === 1 && out.on.hits[0] === S.dmg && out.on.thread === 0 && out.on.wall > S.height * 0.5 && !out.off.hits.length, say(out));
});

lwStory('its-body-stays-with-it-on-a-slow-phone', "At 24, 30, 50 and 56.7 frames a second its body stays over its feet through every attack, calm and frenzied: it never flies off while its attacks go on.", () => {
  const out = {}, bad = [];
  for (const fps of [24, 30, 50, 56.7]) for (const angry of [false, true]) for (const [name, at] of [['spear', [0, 0.3]], ['snap', [0, 0.16]], ['pluck', [0, 0.3]], ['tune', [0, 0.4]]]) {
    const e = startLoom(name, { at }), B = e.brain, M = B.model; e.angry = angry; let off = 0, began = false;
    for (let i = 0; i < fps * 6; i++) {
      G().GAME.step(1 / fps); began ||= e.state === 'windup'; if (began && e.state === 'idle') e.cool = 1e9;
      const d = Math.hypot(M.chest.x - e.base.x, M.chest.y - e.base.y, M.chest.z - e.base.z); off = Number.isFinite(d) ? Math.max(off, d) : Infinity;
    }
    const k = `${name}${angry ? ' angry' : ''} ${fps}`; out[k] = +off.toPrecision(3); if (!began || !(off < 0.8)) bad.push(k);
  }
  return ok(!bad.length, { bad, ...out });
});

// from where it is, walk to the nearest ground off every strip it lit, `late` s after each Tune's last note, `up`: jumping all the while
function listen(e, { late = 0.35, go = true, up = 0, fast = 0.42 } = {}) {
  const B = e.brain, S = SK().tune, M = B.model, P = G().player.position, r = { silent: [], by: [], late: 0, warn: 9, far: 0 }, el = G().run.elites; let k = -1, to = null, heard = 0;
  const safe = (x, z, s) => Math.min(...M.threads.map((_, i) => (s.includes(i) ? 9 : M.off(i, x, z)))) - S.width / 2;
  whole(e, () => {
    const U = B.move === 'tune' && B.tunes[B.round]; let x = P.x - B.home.x, z = P.z - B.home.z;
    if (U && B.round !== k && U.silent) { k = B.round; to = null; r.silent.push(U.silent); r.by.push(M.threads.map((_, i) => M.off(i, x, z)).reduce((a, d, i, all) => (d < all[a] ? i : a), 0)); heard = U.at + 4 * U.gap + late; const b = el.beat + (U.hit - B.t) * el.bpm / 60; r.late = Math.max(r.late, Math.abs(b - Math.round(b))); }
    if (U) for (const q of U.w) r.warn = Math.min(r.warn, U.hit - q.from);
    if (go && U && B.t > heard) {
      if (!to) { let d = 9; for (let i = -40; i <= 40; i++) for (let j = -40; j <= 40; j++) { const a = i / 40 * 0.62, b = j / 40 * 0.62, h = Math.hypot(a - x, b - z); if (h < d && Math.hypot(a, b) < 0.62 && safe(a, b, U.silent) > 0.02) { d = h; to = [a, b]; } } r.far = Math.max(r.far, d); }
      const d = Math.hypot(to[0] - x, to[1] - z), s = Math.min(d, fast / 60) / (d || 1); x += (to[0] - x) * s; z += (to[1] - z) * s;
    }
    putAt(e, x, z); P.y += up;
  }, 1500);
  return r;
}
lwStory('tune-leaves-two-threads-silent', "Tune: it taps three of its five crossing threads, a note each, and leaves two out, never side by side, never the one you are by and never the same two twice running. On the beat those three swing, each over the strip along it, up past any jump. Stand still on one and it gets you, jump and it still does; walk off the strips at a new jelly's speed a third of a second late, and nothing touches you.", () => {
  const S = SK().tune, out = {}, on = onThread(startLoom(null).brain, 0, 0.8);
  for (const [name, at, how, angry] of [['stood', [0, 0.35], { on, go: false }], ['jumped', [0, 0.35], { on, go: false, up: 0.2 }], ['on', [0, 0.35], { on }], ['heard', [0, 0.35], {}], ['side', [0.3, 0.1], {}], ['back', [-0.1, -0.4], {}], ['angry', [0, 0.35], {}, true]]) {
    const e = startLoom('tune', { at, angry }), log = record('damage_taken'); if (how.on) putAt(e, ...how.on); const r = listen(e, how); out[name] = { hits: hits(log).length, ...r, hot: e.brain.model.threads.filter((T) => T.blur > 0.99).length };
  }
  const walked = [out.on, out.heard, out.side, out.back, out.angry];
  return ok(out.stood.hits >= 1 && out.jumped.hits >= 1 && walked.every((r) => !r.hits && r.late < 0.04 && r.warn > 1) && out.heard.silent.length === S.tunes && out.angry.silent.length === S.angryTunes && walked.every((r) => r.silent.every(([a, b], i) => [2, 3].includes(Math.abs(a - b)) && a !== r.by[i] && b !== r.by[i] && `${[a, b]}` !== `${r.silent[i - 1]}`)) && !shownWarnings().floor.length, say(out));
});

lwStory('tune-lights-only-its-strips', "Each thread it taps lights a strip along it in its own colour, light running out from the tap, and the two it leaves out light nothing. What is lit is what hurts: just inside a strip's edge it hits you, just outside it doesn't. Under half of its high ground is lit, and none of it builds a shader in play.", () => {
  const { GAME, APT } = G(), S = SK().tune, out = {}; let floor, own, lit, U, run, built, now, swung, share, wide;
  for (const [name, off] of [['inside', S.width / 2 - 0.008], ['outside', S.width / 2 + 0.008]]) {
    const e = startLoom('tune', { at: [0, 0.4] }), B = e.brain, M = B.model; stub(B, 'quietOnes', () => [1, 3]); GAME.render(); built = APT.renderer.info.programs.length;
    // beside thread 0, out where no other strip comes near
    const T = M.threads[0], put = (s, l) => [T.ax + T.dx * l + T.dz * off * s, T.az + T.dz * l - T.dx * off * s]; let at = null, best = -1;
    for (const s of [-1, 1]) for (let l = 0.15; l < T.long - 0.15; l += 0.02) { const p = put(s, l), d = Math.min(M.off(2, ...p), M.off(4, ...p)); if (d > best) { best = d; at = p; } }
    const log = record('damage_taken'); step(300, () => { putAt(e, ...at); return B.move === 'tune' && B.tunes[0].silent; }); U = B.tunes[0]; run = [];
    step(600, () => { putAt(e, ...at); if (U.w.length === 1) run.push(U.w[0].w[0].material.uniforms.uLine.value[0].w); return B.t > U.hit - 0.1; }); GAME.render();
    floor = shownWarnings().floor; own = floor.every((m) => m.material.uniforms.uLine && m.material.uniforms.uColor.value.equals(B.color)); lit = U.w.map((q) => q.i);
    wide = Math.max(...floor.map((m) => Math.abs(m.material.uniforms.uHalf.value - S.width / 2)));
    let on = 0, all = 0; for (let x = -0.7; x <= 0.7; x += 0.02) for (let z = -0.7; z <= 0.7; z += 0.02) if (Math.hypot(x, z) < 0.7) { all++; if (lit.some((i) => M.off(i, x, z) < S.width / 2)) on++; } share = on / all;
    step(120, () => { putAt(e, ...at); return B.round === 1; }); GAME.render(); swung = M.blurs.visible; now = APT.renderer.info.programs.length; out[name] = hits(log).length; out[name + 'Clear'] = best;
  }
  return ok(out.inside === 1 && out.outside === 0 && floor.length === 3 && own && `${lit}` === '0,2,4' && wide < 1e-6 && share < 0.45 && run.length > 5 && run[run.length - 1] > run[0] && swung && now === built, say({ ...out, floor: floor.length, own, lit, share, swung, built, now }));
});

lwStory('tune-stays-on-the-song-through-a-hit-stop', "A kill holds the fight for a moment but not the song. An attack that keeps the song's time hurries a little afterwards, and its next blow is on the beat again.", () => {
  const e = startLoom('tune', { at: [0, 0.35] }), B = e.brain, el = G().run.elites, run = G().run; step(60, () => B.move === 'tune'); step(20);
  run.beat += 0.15 * run.bpm / 60; const U = B.tunes[0]; let at = null; step(60 * 8, () => { if (B.round) at = el.beat; return at !== null; });
  return ok(at !== null && Math.abs(at - Math.round(at)) < 0.05 && U.hit > 0, say({ at }));
});

lwStory('it-walks-on-its-feet', "Walking and turning, every planted foot stays put until it lifts, its two sets of three legs take turns (never more than three up), both sets step about as often, and its feelers keep tapping the ground ahead.", () => {
  const e = startLoom(null, { at: [0, 0.3], hold: false }), B = e.brain, F = B.feet, P = G().player.position;
  let slid = 0, most = 0, mixed = 0, taps = 0; const per = [0, 0, 0, 0, 0, 0, 0, 0], was = F.map((f) => ({ x: f.x, z: f.z, t: f.t, up: f.up })), SET = [0, 1, -1, -1, 1, 0, 0, 1];
  for (let k = 0; k < 60 * 8; k++) {
    const a = k / 60 * 0.8, sp = loomSpot(Math.sin(a) * 0.55, 0.25 + Math.cos(a) * 0.3); P.x = sp.x; P.z = sp.z; P.y = sp.y; e.cool = 1;   // the jelly swims round it (no attacks): it turns, and walks after
    step(1);
    let up = 0; const sets = new Set();
    F.forEach((f, i) => { const p = was[i]; if (SET[i] < 0) { if (f.up < 0.008 && p.up >= 0.008) taps++; p.up = f.up; return; } if (f.t >= 1 && p.t >= 1 && !f.held) slid = Math.max(slid, Math.hypot(f.x - p.x, f.z - p.z)); if (f.t < 1 && p.t >= 1) per[i]++; if (f.t < 1) { up++; sets.add(SET[i]); } Object.assign(p, { x: f.x, z: f.z, t: f.t }); });
    most = Math.max(most, up); if (sets.size > 1) mixed++;
  }
  const a = per[0] + per[5] + per[6], b = per[1] + per[4] + per[7];
  return ok(slid < 1e-6 && most <= 3 && !mixed && a >= 12 && b >= 12 && Math.abs(a - b) < 0.35 * Math.max(a, b) && taps >= 6, say({ slid, most, mixed, per, taps }));
});

lwStory('it-rides-its-steps', "Walking, its body dips and rises and rocks from side to side with its steps, each set's back leg leaves the ground before its front one, and its feelers reach to new places instead of waving in one.", () => {
  const e = startLoom(null), B = e.brain, F = B.feet; e.damage(1e6); for (let k = 0; k < 60 * 12 && !B.life; k++) step(1);
  let n = 0, dips = 0, last = 0, dir = 0, side = [9, -9], back = 0, front = 0; const spots = new Set(), was = F.map((f) => f.t), left = F.map(() => 0);
  for (let k = 0; k < 60 * 40 && n < 60 * 6; k++) {
    step(1); const o = B.pose, a = (o.x - B.x) * Math.cos(B.yaw) - (o.z - B.z) * Math.sin(B.yaw);
    for (const q of B.probes) spots.add(Math.round(q.a * 12));
    F.forEach((f, i) => { if (f.t > 0 && was[i] <= 0) left[i] = k; was[i] = f.t; });
    if (B.vel < 0.08) continue;
    n++; const d = o.y - last; if (Math.abs(d) > 1e-4 && Math.sign(d) !== dir) { dir = Math.sign(d); dips++; } last = o.y;
    side = [Math.min(side[0], a), Math.max(side[1], a)];
    for (const [r, f] of [[6, 0], [7, 1]]) if (left[f] === k && k - left[r] < 20) { back++; if (left[r] < k) front++; }
  }
  return ok(n > 120 && dips / (n / 60) > 3 && side[1] - side[0] > 0.012 && back >= 4 && front === back && spots.size >= 6, say({ n, dips, side, back, front, spots: spots.size }));
});

lwStory('it-bobs-and-sways-when-still', "Standing, it is never quite still: its body sways and breathes on its legs and now and then one leg shifts; seeing the jelly first, it bobs fast up and down.", () => {
  const e = startLoom(null), B = e.brain; let lo = 9, hi = -9, sx = 9, SX = -9, shifts = 0; const was = B.feet.map((f) => f.t);
  for (let k = 0; k < 60 * 6; k++) { e.cool = 1e9; step(1); const o = B.pose; lo = Math.min(lo, o.y); hi = Math.max(hi, o.y); sx = Math.min(sx, o.x - B.x); SX = Math.max(SX, o.x - B.x); B.feet.forEach((f, i) => { if (i !== 2 && i !== 3 && f.t < 1 && was[i] >= 1) shifts++; was[i] = f.t; }); }
  fresh({ bubbles: false, lash: false }); const f = loom(), P = loomSpot(0, 0.3); tp(P.x, P.y, P.z); let bob = 0, last = null, turns = 0;
  for (let k = 0; k < 60; k++) { step(1); const y = f.brain.pose.y; if (last !== null && f.brain.move === 'startle') { const d = Math.sign(y - last); if (d && d !== bob) { turns++; bob = d; } } last = y; }
  return ok(hi - lo > 0.004 && SX - sx > 0.004 && shifts >= 1 && turns >= 8, say({ rise: hi - lo, sway: SX - sx, shifts, turns }));
});

lwStory('frenzied-it-strikes-again-and-again', "Under 65% Health it frenzies: it bobs and rasps, its spear strikes three times in a row and sticks for less time, and it snaps three times.", () => {
  const S = SK(), out = {};
  const s = startLoom('spear', { angry: true, at: [0, 0.3] }), log = cueLog(() => 0); whole(s); cueLog(null); out.strikes = log.filter((c) => c.cue === 'loomSpear').length;
  let n = 0; for (; n < 300 && s.brain.move === 'stuck'; n++) step(1); out.stuck = n / 60;
  const p = startLoom('snap', { angry: true, at: [0, 0.16] }), l2 = cueLog(() => 0); whole(p); cueLog(null); out.snaps = l2.filter((c) => c.cue === 'loomSnap').length;
  return ok(out.strikes === S.spear.angryStrikes && out.snaps === S.snap.angrySnaps && Math.abs(out.stuck - S.spear.angryStuck) < 0.1, say(out));
});

lwStory('beaten-it-heals-and-mends', "Beaten, it isn't broken: it sinks down as its colours come back, rises, and from then on walks its threads one by one, the light running back into each behind it, harmless. Its root is well again.", () => {
  const { APT, run } = G(), J = APT.jungle, e = startLoom(null), log = record('damage_taken'), i = J.stage.elites.findIndex((s) => s.kind === 'loomwalker'), sick = J.elder.heal[i];
  e.damage(1e6); step(60); const lying = e.brain.move; noChests(); step(60 * 40);   // (it may nudge you along as it walks, and onto its chest, which stops the game)
  const B = e.brain, mended = B.model.threads.slice(0, 5).filter((t) => t.well > 0.8).length, c = B.model.chest;
  return ok(lying === 'heal' && B.sick === 0 && mended >= 1 && Number.isFinite(c.x + c.y + c.z) && J.elder.heal[i] !== sick && !hits(log).length && !run.elites.alive.includes(e), say({ lying, move: B.move, sick: B.sick, mended, wells: B.model.threads.map((t) => t.well), heal: [sick, J.elder.heal[i]] }));
});

lwStory('real-bubbles-reach-it', "The jelly's own Bubbles find it, high on its legs as it is, and take its Health.", () => {
  const e = startLoom(null, { at: [0, 0.3], bubbles: true }), hp = e.hp; step(60 * 4); const after = e.hp;
  return ok(after < hp, { hp, after });
});

lwStory('a-stun-on-the-move-leaves-it-hittable', "Stun it again and again while it walks after you: its body stays where it can be hit, and the jelly's own Bubbles still take its Health.", () => {
  const e = startLoom(null, { at: [0, 0.3], bubbles: true }), B = e.brain, { enemies } = G(); let held = 0;
  step(60 * 5, (i) => { e.cool = 1e9; if (i % 4 === 0) keepAt(e, 0.5, i / 90); if (i % 30 === 0) bus.emit('status_applied', { targetId: e.entry.id, status: 'stun', duration: 1 }); if (B.going && B.move === 'stand' && enemies.timeScale(e) === 0) held++; });
  const c = e.center(), at = Number.isFinite(c.x + c.y + c.z + B.pose.y + B.vel); keepAt(e, 0.3); const hp = e.hp; step(60 * 4);
  return ok(held > 10 && at && e.hp < hp, { held, height: String(B.pose.y), hp, after: e.hp });
});

lwStory('it-gives-up-when-you-leave', 'Swim far off its high ground in the middle of an attack and it stops: its Warnings go, its threads lie still, and it walks back to its spot.', () => {
  const e = startLoom('tune', { at: [0, 0.4] }); step(150, () => shownWarnings().floor.length > 0); const shown = shownWarnings().floor.length, P = loomSpot(0, 2.4); tp(P.x, P.y, P.z); step(90); const w = shownWarnings();
  step(60 * 8); const home = Math.hypot(e.brain.x, e.brain.z), B = e.brain;
  return ok(shown === 1 && !w.floor.length && !w.volume.length && e.state === 'idle' && B.move === 'alone' && home < 0.02 && B.model.threads.every((T) => T.hot < 0.01 && !T.blur) && B.feet.every((f) => !f.held || f.i === 0), say({ shown, left: w.floor.length, move: B.move, home }));
});

lwStory('a-new-run-starts-it-afresh', 'Start a new run in the middle of any of its attacks: the next one shows its Warning like the first, and no leg is left held.', () => {
  const out = {};
  for (const name of ['spear', 'snap', 'pluck', 'tune']) { const at = name === 'tune' ? [0, 0.4] : name === 'snap' ? [0, 0.16] : [0, 0.3]; startLoom(name, { at }); step(60 * 3, () => shownWarnings().volume.length > 0); step(20); const e = startLoom(name, { at }); let shown = 0; whole(e, () => { shown = Math.max(shown, volumePairs().filter(([, f]) => f).length); }); out[name] = shown; }
  return ok(['spear', 'snap', 'pluck', 'tune'].every((n) => out[n] >= 1), out);
});

lwStory('it-is-cheap-to-draw', 'Four draws and nothing built for it in a whole fight, and it stays one connected animal whatever it does (no point of its body or legs further than its own legs reach from its chest).', () => {
  const { APT } = G(), e = startLoom(null), M = e.brain.model; G().GAME.render(); const built = APT.renderer.info.programs.length; let far = 0, bad = 0;
  const look = () => { const c = M.chest, d = M.skin.geometry.attributes.position.array; for (let i = 0; i < d.length; i += 3) { const l = Math.hypot(d[i] - c.x, d[i + 1] - c.y, d[i + 2] - c.z); if (!Number.isFinite(l)) bad++; else far = Math.max(far, l); } };
  e.cool = 0;
  for (let k = 0; k < 60 * 20; k++) { step(1); if (k % 5 === 0) look(); if (k % 240 === 0) G().GAME.render(); }
  e.damage(1e6); for (let k = 0; k < 60 * 8; k++) { step(1); if (k % 5 === 0) look(); } G().GAME.render();
  const draws = M.holder.children.length;
  return ok(draws === 4 && !bad && far < 0.62 && APT.renderer.info.programs.length === built, say({ draws, bad, far, built, now: APT.renderer.info.programs.length }));
});

lwStory('its-face-is-on-its-front', 'Its eyes sit in a mound on the front of its body, both looking ahead, and its fangs hang under the middle of its brow, in a fight and after it.', async () => {
  const e = startLoom(null), M = e.brain.model; let side = 0, n = 0, back = 0, blind = 0;
  const look = () => {
    const c = M.chest, y = M.pose.yaw, p = M.pose.pitch, fx = Math.sin(y), fz = Math.cos(y), m = M.mouth, h = M.headAt;
    side += (m.x - c.x) * fz - (m.z - c.z) * fx; n++;
    if (((h.x - c.x) * fx + (h.z - c.z) * fz) * Math.cos(p) + (h.y - c.y) * Math.sin(p) < 0.025) back++;
    for (const d of M.eyeDir) if ((d.x * fx + d.z * fz) * Math.cos(p) + d.y * Math.sin(p) < 0.4) blind++;
  };
  e.cool = 0; for (let k = 0; k < 60 * 16; k++) { step(1); if (k % 5 === 0) look(); }
  e.damage(1e6); for (let k = 0; k < 60 * 8; k++) { step(1); if (k % 5 === 0) look(); }
  side /= n;
  return ok(Math.abs(side) < 0.005 && !back && !blind, say({ side, back, blind, n }));
});

lwStory('its-sounds-are-recordings', 'Every sound role in its pack plays a real recording when its cue is called, and its attacks play their own.', async () => {
  unlockAudio(); const loaded = await loadPack('elite-loomwalker'), packs = await (await fetch('/assets/audio/packs.json')).json(), wait = (ms) => new Promise((r) => setTimeout(r, ms));
  await wait(1500); const missing = [];
  for (const [role, r] of Object.entries(packs['elite-loomwalker'].roles)) { freeVoices(); const log = cueLog(() => 0); sfx[r.cue[0]](...r.cue.slice(1)); cueLog(null); if (!log.some((c) => c.cue === role && c.recorded)) missing.push(role); await wait(350); }
  const log = cueLog(() => 0);
  for (const [name, at] of [['spear', [0, 0.3]], ['snap', [0, 0.16]], ['pluck', [0, 0.3]], ['tune', [0, 0.4]]]) { const e = startLoom(name, { at }); whole(e); for (let i = 0; i < 200 && e.brain.move === 'stuck'; i++) step(1); }
  cueLog(null); const seen = new Set(log.map((c) => c.cue)), want = ['loomRear', 'loomSpear', 'loomTug', 'loomFree', 'loomSnap', 'loomPluck', 'loomTwang', 'loomNote', 'loomClimb', 'loomDrop', 'loomLand'].filter((c) => !seen.has(c));
  return ok(loaded && !missing.length && !want.length, { loaded, missing, want, seen: [...seen] });
});

// ---- healed, it lives as a well harvestman does (src/loomwalker-life.js)
// beaten after a real fight (a Spear, its legs stuck, a hit or two), up again and off about its business
function healed(at = [0, 0.3]) {
  const e = startLoom('spear', { at }); whole(e); e.damage(30); step(60); e.damage(1e6);
  step(60 * 30, () => e.brain.life && e.brain.move !== 'mend' && e.brain.move !== 'heal'); noChests(); return e;
}
const tipTo = (B, i, p) => Math.hypot(B.model.tips[i].x - p.x, B.model.tips[i].z - p.z);

lwStory('well-it-lives-its-own-life', "Well again, it strolls about its high ground and does something else wherever it stops: grooms, taps about with its feelers, mends a thread, plucks one, rests. It never repeats either of the last two things, keeps to its level ground and hurts nobody.", () => {
  const J = G().APT.jungle, e = healed(), B = e.brain, away = loomSpot(0, 1.5), log = record('damage_taken'), did = [], bad = []; tp(away.x, away.y, away.z); let was = B.move, out = 0, far = 0, broken = 0, strolls = 0;
  // 140 s of it, and on (to 420 s) until it has done four kinds of thing: it rolls what comes next, so now and then it takes its time over the fourth
  const kinds = () => new Set(did.filter((d) => d.m !== 'greet').map((d) => d.m)).size;
  for (let k = 0; k < 60 * 140 || k < 60 * 420 && kinds() < 4; k++) {
    step(1); const m = B.move, x = B.x + B.home.x, z = B.z + B.home.z;
    if (m !== was) { if (m === 'stroll') strolls++; else did.push({ m, x: B.x, z: B.z }); } was = m;
    if (Math.abs(J.land.at(x, z) - B.home.y) > 0.06) out++;
    if (m !== 'mend') far = Math.max(far, Math.hypot(B.x, B.z));
    const c = B.model.chest; if (!Number.isFinite(c.x + c.y + c.z)) broken++;
  }
  const acts = did.filter((d) => d.m !== 'greet');
  acts.forEach((d, i) => { if (acts.slice(Math.max(0, i - 2), i).some((p) => p.m === d.m)) bad.push('again: ' + d.m); });
  return ok(!bad.length && kinds() >= 4 && strolls >= 4 && !out && !broken && !hits(log).length, say({ bad, did: did.map((d) => d.m + ' ' + d.x.toFixed(2) + ',' + d.z.toFixed(2)), strolls, out, far, broken, hits: hits(log).length }));
});

lwStory('well-it-grooms-its-legs-through-its-fangs', 'One of the things it does: it draws two or three of its legs up to its fangs in turn, the long feelers most often, and works at each.', () => {
  const e = healed(), B = e.brain, runs = [];
  for (let n = 0; n < 3; n++) {
    B.letAll(); B.life.begin('groom'); const legs = new Set(); let close = 9;
    for (let k = 0; k < 60 * 12 && B.move === 'groom'; k++) { step(1); for (const f of B.feet) if (f.held) { legs.add(f.i); close = Math.min(close, B.model.tips[f.i].distanceTo(B.model.mouth)); } }
    runs.push({ legs: [...legs], close });
  }
  return ok(runs.every((r) => r.legs.length >= 2 && r.close < 0.035), say({ runs }));
});

lwStory('well-it-reaches-out-and-touches-you', "Come up to it after a while away and it stops what it's doing, turns to you and reaches out a feeler to touch you, twice.", () => {
  const e = healed(), B = e.brain, P = G().player.position, away = loomSpot(0, 1.4); tp(away.x, away.y, away.z); step(60 * 6); let met = null, touch = 9;
  for (let k = 0; k < 60 * 30 && (met === null || k < met * 60 + 200); k++) {
    const a = Math.atan2(P.x - e.base.x - B.x, P.z - e.base.z - B.z), d = 0.26; P.x = e.base.x + B.x + Math.sin(a) * d; P.z = e.base.z + B.z + Math.cos(a) * d; P.y = G().APT.jungle.land.at(P.x, P.z) + 0.001;
    step(1); if (B.move === 'greet' && met === null) met = k / 60;
    if (B.move === 'greet') for (const i of [2, 3]) if (B.feet[i].held) touch = Math.min(touch, tipTo(B, i, P));
  }
  return ok(met !== null && touch < 0.06, say({ met, touch }));
});

lwStory('well-it-plucks-a-thread-to-hear-it-ring', 'One of the things it does: by one of its threads, it hooks it with a front leg, draws it up and lets go, and the thread rings; then it lays a feeler on it.', () => {
  const e = healed(), B = e.brain, T = B.model.threads[0]; B.letAll();
  B.x = (T.ax + T.bx) / 2 + 0.08 * Math.cos(Math.atan2(T.bx - T.ax, T.bz - T.az)); B.z = (T.az + T.bz) / 2 - 0.08 * Math.sin(Math.atan2(T.bx - T.ax, T.bz - T.az));
  step(40);
  const can = B.across(0, B.x, B.z).d < 0.26; B.life.shy = 99; B.life.begin('pluck'); let lift = 0, ring = 0, laid = 9;   // (shy: it doesn't leave the thread to greet you)
  for (let k = 0; k < 60 * 8 && B.move === 'pluck'; k++) { step(1); lift = Math.max(lift, ...B.model.threads.slice(0, 5).map((t) => t.lift)); ring = Math.max(ring, ...B.model.threads.slice(0, 5).map((t) => t.ring)); for (const i of [2, 3]) if (B.feet[i].held) laid = Math.min(laid, ...[0, 1, 2, 3, 4].map((n) => B.across(n, B.feet[i].x, B.feet[i].z).d)); }
  return ok(can && lift > 0.02 && ring > 0.008 && laid < 0.03 && !B.model.threads.some((t) => t.hot > 0.01), say({ can, lift, ring, laid }));
});
