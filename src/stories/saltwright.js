// Stories: the Saltwright (src/saltwright.js, src/saltwright-model.js, src/saltwright-plates.js, src/saltwright-life.js), the
// Paleshore's own Elite, on shore number 7. Shared helpers are in ./kit.js; src/stories.js imports this file in order.

import { PLAYER } from '../events.js';
import { CONFIG } from '../config.js';
import { CONTENT } from '../content.js';
import { juice } from '../juice.js';
import { CHIP } from '../spray.js';
import { sfx, unlock as unlockAudio, loadPack, cueLog, freeVoices } from '../sfx.js';
import { ACTS } from '../saltwright-life.js';
import { TRACKS } from '../song-track.js';
import { builds, flung, reach, EVERY_ATTACK, G, V, checkAttack, fresh, hopper, jumps, offBeat, ok, record, salty, saltSpot, shownWarnings, spare, startSalty, step, story, stub, tp, noChests } from './kit.js';

const WALK = CONFIG.player.walkSpeed;   // m/s: a new jelly's own pace
const SK = () => CONTENT.elites.saltwright.skills;
const hits = (log) => log.filter((d) => d.source === 'saltwright' && d.targetId === PLAYER && !d.touch);
const say = (o) => JSON.parse(JSON.stringify(o, (_, v) => (typeof v === 'number' ? +v.toFixed(3) : v)));
const swStory = (name, about, play, more = {}) => story('shore/saltwright-' + name, { about, shore: true, setup() { fresh({ bubbles: false, lash: false }); }, play, ...more });
// put the held jelly `d` m from its middle, `a` rad round from straight ahead of it
function around(e, d, a = 0) {
  const { player, APT } = G(), P = player.position, B = e.brain, y = B.yaw + a;
  P.x = B.home.x + B.x + Math.sin(y) * d; P.z = B.home.z + B.z + Math.cos(y) * d; P.y = APT.jungle.land.at(P.x, P.z) + 0.001;
}

// play one attack to its end (its hammer's stuck time included); each(i) runs before every frame, `fps` of them a second
function whole(e, each = () => {}, fps = 60, most = 16) {
  let began = false, n = 0;
  for (; n < most * fps; n++) { each(n); if (fps === 60) step(1); else G().GAME.step(1 / fps); began ||= e.state === 'windup'; if (began && e.state === 'idle' && e.brain.move !== 'stuck') break; }
  e.cool = 1e9;
  return n / fps;
}
// put the held jelly at (x, z) from its spot, standing
function put(e, x, z, up = 0) { const P = G().player.position, B = e.brain; P.x = B.home.x + x; P.z = B.home.z + z; P.y = G().APT.jungle.land.at(P.x, P.z) + 0.001 + up; }

swStory('waits-among-its-plates', "It's on the high ground of loose dry plates, low on the salt and knocking at its cracks until you come up onto it; then it rears, both eyes on you.", () => {
  fresh({ bubbles: false, lash: false });
  const e = salty(), B = e.brain, T = G().APT.jungle.land.tops; step(30); const asleep = B.move, low = B.model.headAt.y - e.base.y, P = saltSpot(0, 0.4); tp(P.x, P.y, P.z); let high = 0; step(130, () => { high = Math.max(high, B.model.headAt.y - e.base.y); return false; });
  return ok(T[e.spec.top].make === 'towers' && asleep === 'alone' && high > low + 0.05 && B.met && B.model.pose.scan < 0.9, say({ make: T[e.spec.top].make, asleep, low, high }));
});

swStory('every-attack-warns', 'Each of its attacks shows a floor shape with a volume over it, the two filling together, builds no shader, and leaves no Warning behind.', () => {
  const out = {}, bad = [];
  for (const [name, a] of Object.entries(EVERY_ATTACK.shore.saltwright)) { const r = out[name] = checkAttack('saltwright', name, a); if (!(r.shown && r.filling && r.gone && r.newShaders === 0)) bad.push(name); }
  return ok(!bad.length, { bad, ...out });
});

swStory('picks-by-where-you-stand', 'Close it knocks for you to answer, but never twice running; further off it lifts the salt under you; and every third attack is its double strike, wherever you are.', () => {
  const e = startSalty(null), B = e.brain, row = (d) => { around(e, d); step(1); B.count = 0; B.did = null; return Array.from({ length: 6 }, () => B.pick()).join(); };
  const near = row(0.35), far = row(1);
  return ok(near === 'answer,lift,twice,answer,lift,twice' && far === 'lift,lift,twice,lift,lift,twice', { near, far });
});

swStory('knocks-and-the-salt-answers', "It knocks a rhythm on the salt, on the song's beat, and nothing comes of it: no Warning, no hurt. Then every crack round it lights and the ground answers in the same rhythm: stand still, near it or well off, and each one hits you once, on its beat. Angry it knocks once more.", () => {
  const S = SK().answer, out = {}, bad = [];
  for (const [d, angry] of [[0.4, false], [0.4, true], [0.62, false]]) {
    const e = startSalty('answer', { at: [0, d], angry }), B = e.brain, a = record('damage_taken'), at = [], log = cueLog(() => 0), n = angry ? S.angryKnocks : S.knocks; let M = null, Q = 0, early = 0, off = 0, taps = 0, cracks = 0;
    const secs = whole(e, () => {
      if (hits(a).length > at.length) { at.push(B.t); off = Math.max(off, offBeat()); }
      if (B.move !== 'answer') return; M = B.marks.slice(); ({ Q } = B.when); if (B.t < M.find((m) => m.crack).h - S.tell * Q - 0.02) early = Math.max(early, shownWarnings().floor.length);
    });
    cueLog(null); for (const c of log) { if (c.cue === 'saltTap') taps++; if (c.cue === 'saltCrack') cracks++; }
    const K = M.filter((m) => !m.crack).map((m) => m.h), C = M.filter((m) => m.crack).map((m) => m.h), same = C.every((h, i) => Math.abs(h - K[i] - S.after * Q) < 1e-6), late = Math.max(...at.map((t, i) => Math.abs(t - C[i]) * 60));
    const k = `${d}${angry ? ' angry' : ''}`; out[k] = { at, C, late, off, early, taps, cracks, secs };
    if (K.length !== n || C.length !== n || !same || at.length !== n || late > 1.05 || off > 1.5 || early || taps !== n || cracks !== n || !hits(a).every((h) => h.amount === S.dmg)) bad.push(k);
  }
  return ok(!bad.length, say({ bad, ...out }));
});

swStory('every-jump-lands-in-time', "However late you jump one of its cracks, and however long you hold it, the real jump has you back on the ground with a quarter of a second and more before you must jump the next, at the song's own tempo.", () => {
  const S = SK().answer, Q = 60 / TRACKS.act3.bpm; startSalty(null, { at: [0, 0.42], hold: false }); const rows = jumps(S.height), gaps = {};
  for (const angry of [false, true]) { const B = startSalty('answer', { at: [0, 0.42], angry }).brain; step(200, () => B.move === 'answer'); const C = B.marks.filter((m) => m.crack).map((m) => m.h / B.when.Q); gaps[angry] = Math.min(...C.slice(1).map((h, i) => h - C[i])); }
  const left = spare(rows, Math.min(gaps.false, gaps.true) * Q);
  return ok(rows.every((r) => r.up > 0 && r.top > S.height + 0.015) && left >= 0.25 && gaps.false >= 4 - 1e-6 && gaps.true >= 4 - 1e-6, say({ left, gaps, rows }));
});

swStory('hop-it-back', 'Hop the rhythm back with the real jump, a tap or held all the way up, early or at the last moment, and no crack touches you, calm and angry.', () => {
  const out = {}, bad = [];
  for (const [lead, hold, angry] of [[0.12, 0.02, false], [0.3, 0.02, true], [0.12, 2, false], [0.12, 2, true], [0.5, 0.3, true], [1.1, 2, false]]) {
    const e = startSalty('answer', { at: [0, 0.42], hold: false, angry }), B = e.brain, log = record('damage_taken'); step(200, () => B.move === 'answer'); const hop = hopper(B.marks.filter((m) => m.crack).map((m) => m.h - lead), hold); whole(e, () => { if (B.move === 'answer') hop(B.t); }); G().input.keys = new Set();
    const k = `${lead} ${hold}${angry ? ' angry' : ''}`; out[k] = hits(log).length; if (out[k]) bad.push(k);
  }
  return ok(!bad.length, { bad, ...out });
});

swStory('the-cracks-go-when-it-stops', 'Leave its ground, beat it, or start a new run as the cracks light: the light, the Warning and its volume go at once.', () => {
  const out = [];
  for (const how of ['leave', 'beat', 'again']) {
    let e = startSalty('answer', { at: [0, 0.4] }), B = e.brain; step(900, () => { const m = B.marks.find((q) => q.w); return m && B.t > m.h - 0.3; }); const shown = [shownWarnings().floor.length, B.plates.seam.visible];
    if (how === 'leave') { const P = saltSpot(0, 2.6); tp(P.x, P.y, P.z); step(60); } else if (how === 'beat') { e.damage(1e6); step(2); } else { fresh({ bubbles: false, lash: false }); step(2); ({ brain: B } = e = salty()); }
    const w = shownWarnings(); out.push({ how, shown, left: w.floor.length + w.volume.length, seam: B.plates.seam.visible, marks: B.marks.length });
  }
  return ok(out.every((o) => o.shown[0] === 1 && o.shown[1] && !o.left && !o.seam && !o.marks), { out });
});

swStory('the-warning-is-the-plate', "It pounds the ground, and the plate of salt you stand on is the Warning: its own shape, crack to crack. Then that plate is kicked up. On it you're hit and thrown up; step over the crack, or be in the air over it, and you aren't.", () => {
  const S = SK().lift, L = G().APT.jungle.land, out = {}; let match = 0, all = 0, up = 0, flew = 0;
  for (const how of ['on', 'off', 'over']) {
    const e = startSalty('lift', { at: [0, 0.55] }), B = e.brain, log = record('damage_taken'), thrown = record('knockback'), P = G().player.position; let seen = null;
    whole(e, () => {
      const m = B.marks.find((q) => q.plates?.length && !q.down); if (!m || seen === m) { if (how === 'over' && m && Math.abs(B.t - m.at) < 0.08) put(e, P.x - B.home.x, P.z - B.home.z, S.height + 0.02); return; }
      seen = m; const q = m.plates[0].q;
      if (how === 'on') { put(e, q.x - B.home.x, q.z - B.home.z); for (let i = 0; i < 300; i++) { const a = i * 2.4, r = q.r * Math.sqrt(i / 300), x = q.x + Math.sin(a) * r, z = q.z + Math.cos(a) * r, is = B.plates.hits(m.plates[0].o, V(x, L.at(x, z), z), B.jelly, S.height); all++; if (is === (B.plates.under(x, z) === m.plates[0].o)) match++; } }
      if (how === 'off') { const a = Math.atan2(q.x - B.home.x - B.x, q.z - B.home.z - B.z) + 1.57; put(e, q.x - B.home.x + Math.sin(a) * (q.r + 0.03), q.z - B.home.z + Math.cos(a) * (q.r + 0.03)); }
    });
    out[how] = hits(log).length; if (how === 'on') { flew = Math.max(0, ...thrown.filter((k) => k.targetId === PLAYER).map((k) => k.launch || 0)); }
  }
  const e = startSalty('lift', { at: [0, 0.55] }); whole(e, () => { for (const v of e.brain.plates.own.uLift.value) up = Math.max(up, v.x); });
  return ok(out.on >= 2 && !out.off && !out.over && match / all > 0.93 && up > S.up * 0.8 && flew === S.launch, say({ ...out, shape: match / all, up, flew }));
});

swStory('never-the-same-plate-while-it-flies', "Stand where you are and the next plate it marks is another one beside you: one that's on its way up or down is never marked again. Angry it kicks up two at a time.", () => {
  const S = SK().lift, rows = [false, true].map((angry) => { const e = startSalty('lift', { at: [0, 0.55], angry }), B = e.brain; let got = []; whole(e, () => { if (B.marks.length && B.move === 'lift') got = B.marks.map((m) => m.plates.map((p) => p.o)); }); return got; });
  const one = rows.every((r) => new Set(r.flat()).size === r.flat().length);
  return ok(one && rows[0].length === S.lifts && rows[0].every((r) => r.length === 1) && rows[1].filter((r) => r.length === 2).length >= S.lifts - 1, { rows });
});

swStory('the-second-hit-sticks', "The double strike: it darts to you and hits one circle, and hits the same spot again, harder. Stand in it and both hit; swim out at a new jelly's own pace once the circle locks and neither does; step back in after the first and the second does. Then its hammer is stuck, and hits on it do their normal damage.", () => {
  const S = SK().twice, out = [];
  for (const how of ['stay', 'leave', 'return']) {
    const e = startSalty('twice', { at: [0, 0.55] }), B = e.brain, log = record('damage_taken'); let n = 0, spot = null, ring = 0;
    for (; n < 600 && B.move !== 'stuck'; n++) {
      if (B.aim) { spot ||= { ...B.aim }; ring = Math.max(ring, B.marks[1]?.w?.[0].scale.x || 0); const inside = how === 'stay' || (how === 'return' && B.t > B.when.h + 0.05), d = inside ? 0.05 : how === 'leave' ? WALK * (B.t - S.windup * S.lock) : S.radius * S.grow + 0.12; put(e, spot.x + Math.sin(spot.a + 1.57) * d, spot.z + Math.cos(spot.a + 1.57) * d); }
      step(1);
    }
    const H = B.model.fists[B.hammer], at = Math.hypot(H.x - B.home.x - spot.x, H.z - B.home.z - spot.z), hp = e.hp; let held = 0, shift = 0; step(6); e.damage(10); const took = hp - e.hp, x = B.x, z = B.z;
    for (n = 6; n < 400 && B.move === 'stuck'; n++) { step(1); if (B.move !== 'stuck') break; if (n < 80) held = Math.max(held, Math.hypot(H.x - B.home.x - spot.x, H.z - B.home.z - spot.z)); shift = Math.max(shift, Math.hypot(B.x - x, B.z - z)); if (shownWarnings().floor.length) break; }
    out.push({ how, hits: hits(log).map((d) => d.amount).join(), at, held, shift, ring, secs: n / 60, took });
  }
  return ok(out[0].hits === `${S.dmg},${S.dmg2}` && out[1].hits === '' && out[2].hits === `${S.dmg2}` && out.every((o) => o.at < 0.03 && o.held < 0.04 && o.shift < 1e-6 && Math.abs(o.ring - S.radius * S.grow) < 1e-3 && Math.abs(o.secs - S.stuck) < 0.08 && o.took === 10), say(out));
});

swStory('angry-it-strikes-two-places', "Under 65% Health it rears up with its arms thrown wide, the painted eyes on you, and the salt breaks off its back. Then its double strike goes for two places before a hammer sticks.", () => {
  const S = SK().twice, e = startSalty(null), B = e.brain, M = B.model; e.hp = e.maxHp * 0.6; let wide = 0, high = 0; const salt0 = B.salt; step(60 * 4, () => { wide = Math.max(wide, M.pose.wide); high = Math.max(high, M.headAt.y - e.base.y); return B.move === 'stand' && B.t > 0.2 && e.angry; });
  const salt = B.salt, rage = M.rage, f = startSalty('twice', { at: [0, 0.5], angry: true }); let spots = 0, was = null, stuck = 0; whole(f, () => { if (f.brain.aim && f.brain.aim !== was) spots++; was = f.brain.aim; if (f.brain.move === 'stuck' && !stuck) stuck = spots; });
  // hurt that much while its hammer is stuck, it changes as soon as the hammer is free, before any other attack
  const h = startSalty('twice', { at: [0, 0.5] }); step(60 * 6, () => h.brain.move === 'stuck'); h.hp = h.maxHp * 0.6; let next = 'stuck'; step(60 * 4, () => { next = h.brain.move; return next !== 'stuck' && next !== 'stand'; });
  return ok(next === 'show' && wide > 0.95 && high > 0.17 && salt0 === 1 && salt === 0 && rage === 1 && spots === S.angryDoubles && stuck === S.angryDoubles, say({ next, wide, high, salt0, salt, rage, spots, stuck }));
});

swStory('never-goes-over-the-edge', 'Its high ground ends in drops. Whichever way it darts, calm or angry, and wherever you stand, it keeps ground under all six feet, and it never jumps: outside a dart it moves no more than a step a frame.', () => {
  let drop = 0, out = 0, darted = 0, jump = 0;
  for (let i = 0; i < 10; i++) {
    const a = i / 10 * Math.PI * 2, e = startSalty('twice', { at: [Math.sin(a) * 0.62, Math.cos(a) * 0.62], angry: i % 2 === 1 }), B = e.brain, L = B.jungle.land; let far = 0, x = B.x, z = B.z;
    whole(e, () => {
      const X = B.home.x + B.x, Z = B.home.z + B.z, y = L.at(X, Z); far = Math.max(far, Math.hypot(B.x, B.z)); if (B.move !== 'twice') jump = Math.max(jump, Math.hypot(B.x - x, B.z - z)); x = B.x; z = B.z; if (B.aim && i % 2) put(e, -Math.sin(a) * 0.62, -Math.cos(a) * 0.62);
      for (let k = 0; k < 8; k++) drop = Math.max(drop, Math.abs(L.at(X + Math.sin(k * Math.PI / 4) * 0.14, Z + Math.cos(k * Math.PI / 4) * 0.14) - y));
    });
    if (far > 0.1) darted++; out = Math.max(out, far);
  }
  return ok(drop < 0.085 && out < 0.66 && darted >= 8 && jump < 0.012, say({ drop, out, darted, jump }));
});

swStory('holds-at-any-frame-rate', 'At 24, 30 and 50 frames a second it fights as it does at 60: the same hits, its hammers on their mark, and it never comes apart.', () => {
  const run = (fps) => { const got = []; let far = 0; for (const [name, angry] of [['answer', false], ['lift', true], ['twice', true]]) { const e = startSalty(name, { at: [0, 0.45], angry }), B = e.brain, M = B.model, log = record('damage_taken'); whole(e, () => { for (const p of [M.headAt, M.backAt, ...M.fists]) { const d = Math.hypot(p.x - M.chest.x, p.y - M.chest.y, p.z - M.chest.z); far = Number.isFinite(d) ? Math.max(far, d) : 9; } }, fps); got.push(hits(log).length); } return { got: got.join(), far }; };
  const at = Object.fromEntries([60, 50, 30, 24].map((f) => [f, run(f)]));
  return ok(Object.values(at).every((r) => r.got === at[60].got && r.far < 0.45), say(at));
});

// where the middle of its back and the end of its tail are, over the ground it stands on
const spine = (B) => { const M = B.model; return [6, 10].map((i) => M.F[i].p.y); };

swStory('moves-with-its-whole-body', "Its body moves as one: a blow of its fists sends a hump down its back that is at its tail after its middle; its back swings aside with its steps; a hit throws its head back; and none of it is a jolt where one move takes over from another. On Reduce effects its steps and hits don't rock it.", () => {
  const out = {};
  // the hump: from when its fists land and its back is pressed down, when its middle and then its tail come up again by a centimetre (before its next wind-up throws the tail up)
  let e = startSalty('lift', { at: [0, 0.55] }), B = e.brain; const S = SK().lift, high = [[9, 0], [9, 0]]; step(300, () => B.move === 'lift' && B.t >= S.windup);
  for (let i = 1; i < 20; i++) { step(1); spine(B).forEach((y, k) => { if (high[k][1]) return; if (y < high[k][0]) high[k][0] = y; else if (y > high[k][0] + 0.01) high[k][1] = i / 60; }); } out.hump = high;
  // round it: its back swings from one side to the other, and it is never put anywhere: the most it speeds up in a frame, between two moves and in them
  const jolt = (at, was) => { let most = 0; at.forEach((p, i) => { const w = was[i]; if (w.n > 1) most = Math.max(most, Math.hypot(p.x - 2 * w.x + w.a, p.y - 2 * w.y + w.b, p.z - 2 * w.z + w.c) * 60); w.a = w.x; w.b = w.y; w.c = w.z; w.x = p.x; w.y = p.y; w.z = p.z; w.n++; }); return most; };
  const fresh0 = () => [0, 1].map(() => ({ n: 0 }));
  e = startSalty(null, { at: [0, 0.4] }); B = e.brain; let was = fresh0(), left = 9, right = -9; out.walk = 0;
  for (let i = 0; i < 240; i++) { around(e, 0.62, 0.02); step(1); out.walk = Math.max(out.walk, jolt([B.model.headAt, B.model.backAt], was)); left = Math.min(left, B.pose.sway); right = Math.max(right, B.pose.sway); } out.sway = [left, right];
  out.over = 0; for (const name of ['answer', 'lift', 'twice']) { const f = startSalty(name, { at: [0, 0.45] }), b = f.brain; let m = b.move, n = 9; was = fresh0(); whole(f, () => { const j = jolt([b.model.headAt], was); if (b.move !== m) { m = b.move; n = 0; } if (n++ < 3) out.over = Math.max(out.over, j); }); }
  // hit: how far its front is thrown up, without and with Reduce effects
  const calm = juice.calm; out.hit = [false, true].map((quiet) => { juice.calm = quiet; const f = startSalty(null, { at: [0, 0.36] }), M = f.brain.model; step(60); const y0 = M.pose.rear; let most = 0; f.damage(5); step(20, () => { most = Math.max(most, Math.abs(M.pose.rear - y0)); return false; }); return most; }); juice.calm = calm;
  return ok(high[0][1] > 0 && high[1][1] > high[0][1] + 0.03 && left < -0.12 && right > 0.12 && out.walk < 0.6 && out.over < 0.55 && out.hit[0] > 0.12 && out.hit[1] < 0.05, say(out));
});

swStory('its-whole-body-is-behind-a-blow', "A blow comes from its tail: the tail goes up over its back with its arms, stamps down behind it just before its fists land, its rings bunch up from its tail to its shoulders, and its feet skid back in the salt. In all three attacks, at 24 and at 60 frames a second.", () => {
  const out = {}, bad = [];
  for (const [name, at] of [['answer', 0.4], ['lift', 0.8], ['twice', 0.6]]) for (const fps of [60, 24]) {
    const e = startSalty(name, { at: [0, at] }), B = e.brain, M = B.model, S = SK()[name], tail = () => spine(B)[1], y0 = tail(); let h = 0, up = 0, down = 9, skid = 0, first = null, last = null, was = null;
    whole(e, () => {
      if (B.move !== name) return; h ||= name === 'answer' ? B.marks.find((m) => m.crack).h : name === 'lift' ? B.marks[0].h : B.when.h; const t = B.t - h;
      if (t > -0.6 && t < -0.12) up = Math.max(up, tail() - y0); if (t > -0.12 && t < 0) down = Math.min(down, tail() - y0);
      if (t > -0.6 && M.pose.surge > 0.3) { first ??= [t, M.pose.gather]; if (t < 0.12) last = [t, M.pose.gather]; }
      const z = M.feet.map((f) => f.x * Math.sin(B.yaw) + f.z * Math.cos(B.yaw)); if (t < 0) was = z; else if (was && t < 0.2) skid = Math.max(skid, ...z.map((q, i) => was[i] - q));
    }, fps);
    const k = `${name} ${fps}`; out[k] = { up, down, first, last, skid };
    if (!(up > 0.05 && down < up * 0.4 && first && first[0] < 0 && first[1] < 0.5 && last[1] > 0.95 && skid > 0.02)) bad.push(k);
  }
  return ok(!bad.length, say({ bad, ...out }));
});

swStory('its-cracks-light-from-its-fists', "As its ground is about to answer, the light runs out through the cracks from under its fists, not from under its belly, and the Warning on the floor fills round the same spot.", () => {
  const e = startSalty('answer', { at: [0, 0.4] }), B = e.brain, out = [], seams = B.plates.seams, home = B.home; let from = null; B.plates.seams = function (x, z, ...more) { if (x !== undefined && B.marks.some((m) => m.w)) from = [x - home.x, z - home.z]; return seams.call(this, x, z, ...more); };
  try { whole(e, () => { const m = B.marks.find((q) => q.w); if (!m || !from) return; const f = [m.w[0].position.x - home.x, m.w[0].position.z - home.z], a = (p) => (p[0] - B.x) * Math.sin(B.yaw) + (p[1] - B.z) * Math.cos(B.yaw); out.push([a(from), a(f)]); }); } finally { delete B.plates.seams; }
  return ok(out.length > 60 && out.every(([a, b]) => a > 0.1 && a < 0.3 && Math.abs(a - b) < 0.02), say({ n: out.length, first: out[0], last: out.at(-1) }));
});

swStory('a-hit-after-a-restart-only-rocks-it', 'Hit late in one run and then early in the next, it is rocked the same small way: nothing it remembers from the last run throws it about.', () => {
  const hit = (late) => { const e = startSalty(null, { at: [0, 0.4] }), B = e.brain; B.clock += late; step(60); const O = B.pose, x = B.x, z = B.z; let far = 0, most = 0; e.damage(5); step(30, () => { far = Math.max(far, Math.hypot(B.x - x, B.z - z)); most = Math.max(most, Math.abs(O.roll), Math.abs(O.rear), Math.abs(O.perk)); return false; }); return [most, far]; };
  const out = { late: hit(90), next: hit(0) };
  return ok(out.next[0] < 1.5 && out.next[1] < 0.15 && Math.abs(out.next[0] - out.late[0]) < 0.4, say(out));
});

swStory('its-warnings-lie-on-the-ground', 'Every Warning it makes (the cracks all round it, both circles, the plate) follows the bumps of the salt, so no part of it is hidden under the ground.', () => {
  const sunk = {}, look = (B, key, w) => {
    const m = w[0], p = m.geometry.attributes.position, ix = m.geometry.index.array, land = B.jungle.land, v = m.position.clone(), c = v.clone(); let worst = 0; m.updateMatrixWorld();
    for (let t = 0; t < ix.length; t += 3) { let y = 0; c.set(0, 0, 0); for (let k = 0; k < 3; k++) { v.fromBufferAttribute(p, ix[t + k]).applyMatrix4(m.matrixWorld); y += land.at(v.x, v.z) / 3; c.addScaledVector(v, 1 / 3); } worst = Math.max(worst, land.at(c.x, c.z) - y); }
    sunk[key] = worst;
  };
  let B = startSalty('answer', { at: [0, 0.4] }).brain; step(900, () => B.marks.find((m) => m.w)); look(B, 'cracks', B.marks.find((m) => m.w).w);
  B = startSalty('twice', { at: [0, 0.4] }).brain; step(300, () => B.aim); look(B, 'circle', B.marks[0].w); step(300, () => B.marks[1]?.w); look(B, 'wider', B.marks[1].w);
  B = startSalty('lift', { at: [0, 0.5] }).brain; step(300, () => B.marks[0]?.plates?.[0]?.w); look(B, 'plate', B.marks[0].plates[0].w);
  return ok(Object.entries(sunk).every(([k, s]) => s < (k === 'cracks' ? 0.02 : 0.012)), say(sunk));   // (that one lies over every crack of its level ground)
});

// beat it, and wait till it's well and walking about
function healed(at = [0, 0.35]) { const e = startSalty(null, { at }); e.damage(1e6); step(60 * 14, () => e.brain.healed && e.brain.move !== 'heal'); noChests(); return e; }

swStory('beaten-it-heals', "Beaten, it isn't broken: the corruption drains out of it from its tail to its nose, its own colours come up, it looks at you, and hurts nobody.", () => {
  const { run } = G(), e = startSalty(null), B = e.brain, log = record('damage_taken');
  e.damage(1e6); step(60); const lying = B.move, sick = B.model.sick; step(60 * 12, () => B.move !== 'heal');
  return ok(lying === 'heal' && sick > 0.5 && B.model.sick === 0 && B.model.rage === 0 && !hits(log).length && !run.elites.alive.includes(e), say({ lying, sick, now: B.model.sick, move: B.move }));
});

swStory('well-it-never-does-the-same-thing-on-the-same-spot', 'Well again, it wanders its high ground in little runs and does something else wherever it stops: never either of the last two things, never two in one place. It keeps to its ground and hurts nobody.', () => {
  const J = G().APT.jungle, e = healed(), B = e.brain, away = saltSpot(0, 1.6), log = record('damage_taken'), did = [], bad = []; tp(away.x, away.y, away.z); let was = B.move, out = 0, broken = 0, fastest = 0, x = B.x, z = B.z;
  for (let k = 0; k < 60 * 150; k++) {
    step(1); const m = B.move;
    if (m !== was && m !== 'stroll') did.push({ m, x: B.x, z: B.z }); was = m;
    if (Math.hypot(B.x, B.z) > 0.5 || Math.abs(J.land.at(B.home.x + B.x, B.home.z + B.z) - B.home.y) > 0.08) out++;
    fastest = Math.max(fastest, Math.hypot(B.x - x, B.z - z) * 60); x = B.x; z = B.z;
    const c = B.model.chest; if (!Number.isFinite(c.x + c.y + c.z)) broken++;
  }
  const acts = did.filter((d) => d.m !== 'greet');
  acts.forEach((d, i) => { const before = acts.slice(Math.max(0, i - 2), i); if (before.some((p) => p.m === d.m)) bad.push('again: ' + d.m); if (before.some((p) => Math.hypot(d.x - p.x, d.z - p.z) < 0.1)) bad.push('same spot: ' + d.m); });
  return ok(!bad.length && new Set(acts.map((d) => d.m)).size >= 4 && !out && !broken && fastest < 0.2 && !hits(log).length, say({ bad, did: did.map((d) => d.m + ' ' + d.x.toFixed(2) + ',' + d.z.toFixed(2)), out, broken, fastest }));
});

swStory('well-it-turns-at-the-edge', 'Well again and at the edge of its ground with its nose out over it, it turns round and goes where it meant to: it does not think again every frame, till it finds nowhere and does something where it stands.', () => {
  const e = healed(), B = e.brain, L = B.life, away = saltSpot(0, 1.6); tp(away.x, away.y, away.z); step(60); let thought = 0, stood = 0, n = 0; const walk = L.stroll; L.stroll = function () { thought++; return walk.call(this); };
  for (let i = 0; i < 16; i++) { const a = i * Math.PI / 8, x = Math.sin(a) * 0.452, z = Math.cos(a) * 0.452; B.x = x; B.z = z; B.yaw = a; L.places = []; walk.call(L); if (B.move !== 'stroll') continue; n++; L.pace = 0.1; L.turnsAt = 9; step(60 * 5); if (Math.hypot(B.x - x, B.z - z) < 0.04) stood++; }
  L.stroll = walk; return ok(n >= 8 && thought <= 2 && !stood, { n, thought, stood });
});

swStory('well-its-knocks-let-the-light-out', 'It knocks along a crack it once sealed, listens, and knocks again: at each knock its hammer is down on the salt, and at the last one light runs out along the cracks, a hand and more from where it knocked.', () => {
  const J = G().APT.jungle, W = J.weave, e = healed(), B = e.brain, M = B.model, away = saltSpot(0, 1.4); tp(away.x, away.y, away.z); step(120); B.life.begin('open');
  const knocks = []; stub(W, 'pulse', function (X, Z, k) { const off = Math.min(...M.fists.map((f) => Math.hypot(f.x - X, f.z - Z))); if (off < 0.4) knocks.push({ t: B.t, X, Z, k, off, high: Math.min(...M.fists.map((f) => f.y - J.land.at(f.x, f.z))) }); return W.constructor.prototype.pulse.call(this, X, Z, k); });      // (its own knocks: a dead tree coming down by its river sends a pulse too)
  let far = 0;
  for (let k = 0; k < 60 * 20 && B.move === 'open'; k++) {
    step(1); const l = knocks.find((q) => q.k > 1); if (!l) continue;
    for (let a = 0; a < 24; a++) for (const d of [0.25, 0.4]) if (W.read(W.glow, l.X + Math.sin(a * Math.PI / 12) * d, l.Z + Math.cos(a * Math.PI / 12) * d) > 0.15) far = Math.max(far, d);
  }
  const last = knocks.findIndex((q) => q.k > 1), own = knocks.slice(0, last + 1);
  return ok(own.length >= 2 && own[last].t - own[0].t > 1.2 && own.every((q) => q.off < 0.05 && q.high < 0.05) && far >= 0.25, say({ own: own.map((q) => [q.t, q.k, q.off, q.high]), far }));
});

swStory('well-nothing-it-does-hurts-you', "Stand right beside it through every single thing it does once it's well, at 24 frames a second: no Warning is shown, nothing hits you, and it never comes apart.", () => {
  const e = healed(), B = e.brain, log = record('damage_taken'), warned = [], bad = []; B.life.shy = 1e9;
  for (const name of Object.keys(ACTS)) {
    B.life.begin(name); let far = 0;
    for (let k = 0; k < 24 * 22 && B.move === name; k++) { around(e, 0.24, k % 48 < 24 ? 0.5 : -0.5); G().GAME.step(1 / 24); for (const p of [B.model.headAt, ...B.model.fists]) { const l = Math.hypot(p.x - B.model.chest.x, p.y - B.model.chest.y, p.z - B.model.chest.z); far = Number.isFinite(l) ? Math.max(far, l) : 9; } }
    const w = shownWarnings(); if (w.floor.length || w.volume.length) warned.push(name); if (far > 0.4 || B.move === name) bad.push([name, far, B.move]);
  }
  return ok(!hits(log).length && !warned.length && !bad.length, say({ hits: hits(log).length, warned, bad }));
});

swStory('well-it-greets-you', "Come up to it after a while away and it stops what it's doing: both its eyes stop on you, its feelers come out to you, and it knocks on the salt, once.", () => {
  const J = G().APT.jungle, e = healed(), B = e.brain, P = G().player.position; around(e, 0.95); step(60 * 6); let met = null, knocks = 0, stare = 1, feel = 0;
  for (let k = 0; k < 60 * 40 && met === null; k++) { const a = Math.atan2(P.x - B.home.x - B.x, P.z - B.home.z - B.z); P.x = B.home.x + B.x + Math.sin(a) * 0.36; P.z = B.home.z + B.z + Math.cos(a) * 0.36; P.y = J.land.at(P.x, P.z) + 0.001; step(1); if (B.move === 'greet') met = k / 60; }
  const W = J.weave; stub(W, 'pulse', function (X, Z, k) { if (Math.hypot(X - B.home.x - B.x, Z - B.home.z - B.z) < 0.25) knocks++; return W.constructor.prototype.pulse.call(this, X, Z, k); });
  for (let k = 0; k < 60 * 8 && B.move === 'greet'; k++) { step(1); stare = Math.min(stare, B.model.pose.scan); feel = Math.max(feel, B.model.pose.feel); }
  const off = Math.abs(Math.atan2(Math.sin(Math.atan2(P.x - B.home.x - B.x, P.z - B.home.z - B.z) - B.yaw), Math.cos(Math.atan2(P.x - B.home.x - B.x, P.z - B.home.z - B.z) - B.yaw)));
  return ok(met !== null && knocks === 1 && stare < 0.05 && feel > 0.9 && off < 0.5, say({ met, knocks, stare, feel, off }));
});

swStory('beaten-its-river-comes', 'Beat it and the water comes down the channel it kept shut; the other two stay dry.', () => {
  const M = G().APT.jungle, e = startSalty(null), top = e.spec.top, line = M.land.channels.map((c) => c.line[4]), awake = () => line.map((p) => +M.awakeAt(p.x, p.z).toFixed(2)), before = awake(); e.damage(1e6); step(60 * 8); const after = awake();
  return ok(before.every((k) => k === 0) && after.every((k, i) => (i === top ? k > 0.9 : k < 0.1)), { top, before, after });
});

swStory('it-gives-up-when-you-leave', 'Swim off its high ground in the middle of an attack and it stops: its Warnings go, and it walks back to its spot and settles down to its cracks again.', () => {
  const e = startSalty('lift', { at: [0, 0.5] }), B = e.brain; step(300, () => shownWarnings().floor.length); const shown = shownWarnings().floor.length, P = saltSpot(0, 2.2); tp(P.x, P.y, P.z); step(60); const w = shownWarnings(); step(60 * 9);
  const home = Math.hypot(B.x, B.z);
  return ok(shown === 1 && !w.floor.length && !w.volume.length && e.state === 'idle' && B.move === 'alone' && home < 0.02, say({ shown, left: w.floor.length, move: B.move, home }));
});

swStory('real-bubbles-reach-it', "The jelly's own Bubbles find it and take its Health.", () => {
  const e = startSalty(null, { at: [0, 0.4], bubbles: true }), hp = e.hp; step(60 * 4); const after = e.hp;
  return ok(after < hp, { hp, after });
});

swStory('its-sounds-are-recordings', 'Every sound role in its pack plays a real recording when its cue is called, and its fight plays its cocked arm, knock, crack, pound, run, lift, fall, stuck hammer, its coming free, and its cry when it is hit.', async () => {
  unlockAudio(); const loaded = await loadPack('elite-saltwright'), packs = await (await fetch('/assets/audio/packs.json')).json(), wait = (ms) => new Promise((r) => setTimeout(r, ms));
  await wait(1500); const missing = [];
  for (const [role, r] of Object.entries(packs['elite-saltwright'].roles)) { freeVoices(); const log = cueLog(() => 0); sfx[r.cue[0]](...r.cue.slice(1)); cueLog(null); if (!log.some((c) => c.cue === role && c.recorded)) missing.push(role); await wait(350); }
  const log = cueLog(() => 0);
  // (the steps run far faster than the audio clock, so no take would ever end: each step's voices are let go, else they fill up and the plate's fall goes unheard)
  whole(startSalty('answer', { at: [0, 0.4] }), freeVoices); whole(startSalty('lift', { at: [0, 0.5] }), freeVoices); whole(startSalty('twice', { at: [0, 0.5] }), freeVoices);
  const hit = startSalty(null, { at: [0, 0.4] }); freeVoices(); hit.damage(5); step(5);
  cueLog(null); const seen = new Set(log.map((c) => c.cue)), want = ['salt-cock', 'salt-jab', 'salt-tap', 'salt-crack', 'salt-pound', 'salt-run', 'salt-lift', 'salt-fall', 'salt-stuck', 'salt-free', 'salt-step', 'salt-hurt'].filter((c) => !seen.has(c));
  return ok(loaded && !missing.length && !want.length, { loaded, missing, want, seen: [...seen] });
});

swStory('fewer-triangles-the-smaller-it-is', 'Its body is drawn in fewer triangles the smaller it is in the picture: under half of them on a phone in its fight, under 8,000 from across the shore, and none with the camera turned away.', () => {
  const { GAME, tpc } = G(), e = startSalty(null, { at: [0, 0.4] }), M = e.brain.model, g = M.body.geometry, D = g.userData.detail, cam = tpc.camera, c = g.boundingSphere.center, full = D[0].count / 3;
  const put = (d, to) => { cam.position.set(c.x + d * 0.6, c.y + d * 0.45, c.z + d * 0.66); cam.lookAt(to); cam.updateMatrixWorld(true); }, tris = () => g.drawRange.count / 3;
  // how many from `d` metres off in a picture as tall as a phone's
  const seen = [0.2, 0.6, 0.76, 1.2, 3].map((d) => { put(d, c); M.body.onBeforeRender({ getRenderTarget: () => ({ height: 585 }) }, null, cam, g); return tris(); });
  // really drawn, then with the camera turned from it: its draw sets how many, so none set is no draw
  const drawn = (d, to) => { put(d, to); g.setDrawRange(0, 0); GAME.render(); return tris(); }, there = drawn(2, c), behind = drawn(2, V(c.x + 4, c.y + 2, c.z + 4.4));
  const points = g.attributes.position.count, whole = D.every(({ from, count }) => count % 3 === 0 && g.index.array.subarray(from, from + count).every((i) => i < points));
  return ok(whole && seen[0] === full && seen.every((n, i) => !i || n <= seen[i - 1]) && seen[2] < full / 2 && seen[4] < 8000 && there > 0 && behind === 0, { full, seen, there, behind, whole });
});

swStory('it-is-cheap-to-draw', 'A whole fight, its change and its healing build no shader, and its head, back and hammers stay one connected animal whatever it does.', () => {
  const { APT } = G(), e = startSalty(null, { at: [0, 0.4] }), B = e.brain, M = B.model; G().GAME.render(); const built = APT.renderer.info.programs.length; let far = 0, bad = 0; const moves = new Set();
  const look = () => { moves.add(B.move); for (const p of [M.headAt, M.backAt, ...M.fists]) { const l = Math.hypot(p.x - M.chest.x, p.y - M.chest.y, p.z - M.chest.z); if (!Number.isFinite(l)) bad++; else far = Math.max(far, l); } };
  e.cool = 0; for (let k = 0; k < 60 * 14; k++) { step(1); look(); if (k % 240 === 0) G().GAME.render(); }
  e.hp = e.maxHp * 0.5; for (let k = 0; k < 60 * 14; k++) { step(1); look(); if (k % 240 === 0) G().GAME.render(); }
  e.damage(1e6); for (let k = 0; k < 60 * 12; k++) { step(1); look(); if (k % 240 === 0) G().GAME.render(); }
  return ok(!bad && far < 0.45 && APT.renderer.info.programs.length === built && ['answer', 'lift', 'twice', 'stuck', 'show', 'heal', 'stroll'].every((m) => moves.has(m)), say({ far, bad, built, now: APT.renderer.info.programs.length, moves: [...moves] }));
});

swStory('second-hit-throws-more', 'The second hit on the same spot is the heavier one, and looks it: it throws several times the salt of the first, in bigger pieces, out to its own wider edge and no further.', () => {
  const S = SK().twice, e = startSalty('twice'), B = e.brain, J = G().APT.jungle, R = [S.radius, S.radius * S.grow]; let n = 0; const got = [];
  step(900, () => { if (B.move !== 'twice' || !B.when) return false; const now = J.spray.thrown; for (const [i, at] of [B.when.h, B.when.g].entries()) if (!got[i]) { if (B.t < at - 1e-6) { if (i === got.length) n = now; } else got[i] = { at: B.aim, list: flung(n) }; } return got.length > 1; }); e.cool = 1e9;
  const o = got.map((g, i) => { const chips = g.list.filter((p) => p.kind === CHIP), far = Math.max(...g.list.map((p) => reach(p, B.home.x + g.at.x, B.home.z + g.at.z))); return { chips: chips.length, big: Math.max(...chips.map((p) => p.size)), salt: chips.reduce((s, p) => s + p.size ** 2, 0), far: far / R[i] }; });
  G().GAME.render(); const built = builds('spray');
  return ok(built && o[1].chips > 2.5 * o[0].chips && o[1].salt > 5 * o[0].salt && o[1].big > 1.4 * o[0].big && o.every((q) => q.far > 0.85 && q.far <= 1.0001), say({ built, o }));
});
