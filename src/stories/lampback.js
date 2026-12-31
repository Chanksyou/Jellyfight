// Stories: the Lampback (src/lampback.js, src/lampback-model.js), the test jungle's second Elite of its own, on jungle number 7.
// Shared helpers are in ./kit.js; src/stories.js imports this file in order.

import { PLAYER } from '../events.js';
import { CONTENT } from '../content.js';
import { sfx, unlock as unlockAudio, loadPack, cueLog, freeVoices } from '../sfx.js';
import { EVERY_ATTACK, G, checkAttack, lamp, lampSpot, fresh, ok, record, shownWarnings, startLamp, step, story, tp, volumePairs, noChests, stayNight } from './kit.js';

const SK = () => CONTENT.elites.lampback.skills;
const hits = (log) => log.filter((d) => d.source === 'lampback' && d.targetId === PLAYER && !d.touch);
const say = (o) => JSON.parse(JSON.stringify(o, (_, v) => (typeof v === 'number' ? +v.toFixed(3) : v)));
const lbStory = (name, about, play, more = {}) => story('lampback/' + name, { about, jungle: true, setup() { fresh({ bubbles: false, lash: false }); }, play, ...more });
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
// put the held jelly `d` m from its middle, at bearing `way` (or where it is now)
function keepAt(e, d, way) {
  const { player, APT } = G(), P = player.position, a = way ?? Math.atan2(P.x - e.base.x, P.z - e.base.z);
  P.x = e.base.x + Math.sin(a) * d; P.z = e.base.z + Math.cos(a) * d; P.y = APT.jungle.land.at(P.x, P.z) + 0.001;
}
// the jelly at (x, z) from its spot's middle, on the ground or `up` over it
function put(e, x, z, up = 0) { const { player, APT } = G(), P = player.position; P.x = e.brain.home.x + x; P.z = e.brain.home.z + z; P.y = APT.jungle.land.at(P.x, P.z) + 0.001 + up; }
// play one attack to its end; each(i) runs before every frame
function whole(e, each = () => {}, most = 900) {
  let began = false, n = 0;
  for (; n < most; n++) { each(n); step(1); began ||= e.state === 'windup'; if (began && e.state === 'idle') break; }
  e.cool = 1e9;
  return n;
}

lbStory('every-attack-warns', "Each of its attacks shows a floor shape with a volume over it, the two filling together, builds no shader, and leaves no Warning behind.", () => {
  const out = {}, bad = [];
  for (const [name, a] of Object.entries(EVERY_ATTACK.jungle.lampback)) { const r = out[name] = checkAttack('lampback', name, a); if (!(r.shown && r.filling && r.gone && r.newShaders === 0)) bad.push(name); }
  return ok(!bad.length, { bad, ...out });
});

lbStory('it-picks-by-where-you-are', 'Close it dances, but never twice running; further off it makes a row, never twice running either; close behind it whips its tail; every third attack is its roll wherever you are, never two running.', () => {
  const e = startLamp(null), B = e.brain, out = {};
  const at = (d, back) => { keepAt(e, d, B.yaw + (back ? Math.PI : 0)); B.px = G().player.position.x - B.home.x; B.pz = G().player.position.z - B.home.z; B.far = Math.hypot(B.px - B.x, B.pz - B.z); };
  const pick = (count, did, d, back) => { B.count = count; B.did = did; at(d, back); return B.pick(); };
  out.close = pick(0, null, 0.2); out.closeAgain = pick(0, 'stomp', 0.2); out.far = pick(0, null, 0.6); out.farAgain = pick(0, 'row', 0.6); out.behind = pick(0, null, 0.2, true); out.third = pick(2, null, 0.2); out.rolled = pick(2, 'roll', 0.6);
  return ok(out.close === 'stomp' && out.closeAgain === 'row' && out.far === 'row' && out.farAgain === 'roll' && out.behind === 'tail' && out.third === 'roll' && out.rolled === 'row', out);
});

// its dance, the jelly doing: 'sway' (over the line to the side that is dark, at `fast` m/s, and off its landing), or nothing
function dance(e, how, fast = 0.42) {
  const B = e.brain, P = G().player.position, r = { feet: [], beats: [], high: 0, sides: [] }, el = G().run.elites;
  whole(e, () => {
    if (B.move !== 'stomp') return; for (const b of B.blows) if (b.w && !b.seen) { b.seen = true; const on = el.beat + (b.at - B.t) * el.bpm / 60; r.beats.push(Math.abs(on - Math.round(on))); r.sides.push(b.side); }
    r.high = Math.max(r.high, B.pose.y); if (how !== 'sway') return;
    const b = B.blows.find((q) => q.w && !q.done), L = B.flop; let gx = P.x, gz = P.z; const X = P.x - B.home.x, Z = P.z - B.home.z;
    if (b) { const far = 0.26, side = -b.side, y = B.aim.yaw, tx = B.x + Math.sin(y) * far + side * 0.075 * Math.cos(y), tz = B.z + Math.cos(y) * far - side * 0.075 * Math.sin(y); gx += tx - X; gz += tz - Z; } else if (L.w) { const a = Math.atan2(X - L.x, Z - L.z); gx += Math.sin(a); gz += Math.cos(a); if (Math.hypot(X - L.x, Z - L.z) > 0.3) return; }
    const dx = gx - P.x, dz = gz - P.z, d = Math.hypot(dx, dz) || 1, k = Math.min(d, fast / 60) / d; put(e, X + dx * k, Z + dz * k);
  }, 1500);
  return r;
}
lbStory('stomp-is-swayed-with', "Stomp: a foot on every beat, one half of the ground round it and then the other, and at the end it leaps up and flops on its belly. Stand still and it hits you; sway across with it, at a new jelly's speed, and it never does; hurt it dances on after that, and still can be.", () => {
  const S = SK().stomp, out = {}, bad = [];
  for (const angry of [false, true]) {
    let e = startLamp('stomp', { at: [0, 0.26], angry }), log = record('damage_taken'); keepAt(e, 0.26); const still = dance(e), n = S.beats + (angry ? S.more : 0), key = angry ? 'hurt' : 'calm';
    out[key] = { stood: hits(log).map((h) => h.amount), blows: still.sides.length, off: Math.max(...still.beats), high: still.high };
    e = startLamp('stomp', { at: [0, 0.26], angry }); log = record('damage_taken'); keepAt(e, 0.26); dance(e, 'sway'); out[key].swayed = hits(log).length; const o = out[key];
    const turns = still.sides.slice(1, S.beats).every((q, i) => q === -still.sides[i]); if (!(o.stood.length >= 2 && o.stood.length <= 4 && o.stood.every((d) => d === S.dmg) && o.blows === n && o.off < 0.04 && turns && o.high > 0.15 && !o.swayed)) bad.push(key);
  }
  return ok(!bad.length, say({ bad, ...out }));
});

// round it at a walk: always a little ahead of the row's next bud, on a circle about the middle of its ground; each(): before every frame
function lead(e, late = 0.35, fast = 0.42) {
  const B = e.brain, { player } = G(), P = player.position, J = G().APT.jungle, c = [B.home.x + 0.1, B.home.z]; let t = 0, side = 0; const r = { most: 0, moved: 0 };
  whole(e, () => {
    if (B.move !== 'row' || !B.made) return; if ((t += 1 / 60) < late) return;
    const x = P.x - c[0], z = P.z - c[1], a = Math.atan2(x, z), h = B.heads[0]; side ||= Math.sin(a - Math.atan2(h.x + B.home.x - c[0], h.z + B.home.z - c[1])) >= 0 ? 1 : -1;
    const b = a + side * 0.4, gx = c[0] + Math.sin(b) * 0.42 - P.x, gz = c[1] + Math.cos(b) * 0.42 - P.z, d = Math.hypot(gx, gz) || 1, k = Math.min(d, fast / 60) / d;
    P.x += gx * k; P.z += gz * k; P.y = J.land.at(P.x, P.z) + 0.001; r.moved = Math.max(r.moved, Math.hypot(gx * k, gz * k) * 60);
  }, 1200);
  return r;
}
lbStory('row-creeps-after-you-and-is-led-round', 'Row: a sick bud comes up every half beat, each a step on from the last toward you, and bursts on the beat. Stand still and it finds you; walk round it at a new jelly\'s speed, a third of a second late, and it never does. Hurt, it splits in two and still can be led.', () => {
  const S = SK().row, out = {};
  for (const angry of [false, true]) for (const at of [[0, 0.5], [0.3, 0.4]]) {
    const key = (angry ? 'angry' : 'calm') + at[0]; let e = startLamp('row', { at, angry }), log = record('damage_taken'); const el = G().run.elites; let late = 0, buds = 0;
    const cues = []; whole(e, () => { for (const m of e.brain.marks) if (!m.seen) { m.seen = true; buds++; m.due = el.beat + (m.at - e.brain.t) * el.bpm / 60; late = Math.max(late, Math.abs(m.due * 2 - Math.round(m.due * 2)) / 2); cues.push(m.at - m.from); } }, 1200);
    out[key + 'Stood'] = hits(log).length; out[key + 'Buds'] = buds; out[key + 'Late'] = late; out[key + 'Warn'] = Math.min(...cues) * el.bpm / 60;
    e = startLamp('row', { at, angry }); log = record('damage_taken'); const r = lead(e); out[key + 'Led'] = hits(log).length; out[key + 'Speed'] = r.moved; out[key + 'Left'] = e.brain.model.plants.filter((p) => p.on).length;
  }
  const bad = Object.entries(out).filter(([k, v]) => /Stood/.test(k) ? !(v >= 1 && v <= 5) : /Led|Left/.test(k) ? v : /Late/.test(k) ? v > 0.04 : /Warn/.test(k) ? v < S.warn - 0.05 : /Speed/.test(k) ? v > 0.43 : /calm.*Buds/.test(k) ? v < S.buds * 0.8 : v < S.buds).map(([k]) => k);
  return ok(!bad.length, say({ bad, ...out }));
});

lbStory('tail-is-jumped', "Tail: it cracks round the half circle behind it, low, and two beats later comes down over its back on the lane where you were. Standing there it hits hard, once; jump the first and step off the lane, and neither does; jumping doesn't clear the second; and in front of it nothing comes.", () => {
  const S = SK().tail, out = {};
  for (const [name, back, up, off] of [['behind', true, 0, 0], ['jumped', true, 0.07, 0], ['cleared', true, 0.07, 0.16], ['front', false, 0, 0]]) {
    const e = startLamp('tail', { at: [0, 0.2] }), log = record('damage_taken'), B = e.brain; keepAt(e, 0.2, B.yaw + (back ? Math.PI + 0.4 : 0)); const x = G().player.position.x - B.home.x, z = G().player.position.z - B.home.z;
    whole(e, () => { const w = B.when, k = w && B.t > w.h ? Math.min(off, (B.t - w.h) * 0.42) : 0, a = Math.atan2(x - B.x, z - B.z); put(e, x + Math.cos(a) * k, z - Math.sin(a) * k, up); });
    out[name] = hits(log).map((h) => h.amount);
  }
  const one = (h) => h.length === 1 && h[0] === S.dmg;
  return ok(one(out.behind) && one(out.jumped) && !out.cleared.length && !out.front.length, out);
});

lbStory('its-tail-cracks-fast', 'The tail whip is quick and goes far: the tip crosses the whole half circle in about a fifth of a second, and overshoots.', () => {
  const S = SK().tail, e = startLamp('tail', { at: [0, 0.3] }), M = e.brain.model, w = () => e.brain.when?.w ?? 9; let a0 = null, a1 = null, most = 0, last = null;
  whole(e, () => { const t = e.brain.t, c = e.base; if (t > w() + 0.5) return; const a = Math.atan2(M.tip.x - c.x, M.tip.z - c.z); if (e.brain.move === 'tail') { if (t > w() - 0.02 && a0 === null) a0 = a; if (t > w() + S.whip + 0.08 && a1 === null) a1 = a; if (last !== null) most = Math.max(most, Math.abs(Math.atan2(Math.sin(a - last), Math.cos(a - last))) * 60); last = a; } });
  const swept = Math.abs(Math.atan2(Math.sin(a1 - a0), Math.cos(a1 - a0)));
  return ok(swept > 2.2 && most > 12, say({ swept, fastest: most }));
});

lbStory('roll-is-a-star-then-comes-at-you', "Roll: five buds in a ring round you, and it is knocked from one to the next on the beat, its next ways lit two beats before. The middle of the star is safe all through it, and what's in its way is hit; last it comes straight at where you are, and step off that and it goes by. It ends on its side, kicking, for its whole opening, where hits do their normal damage.", () => {
  const S = SK().roll, out = {}, el = G().run.elites;
  for (const where of ['middle', 'way', 'walks']) {
    const e = startLamp('roll', { at: [0, 0.2] }), log = record('damage_taken'), B = e.brain, r = out[where] = { warn: 9, off: 0, buds: 0, dark: true }; let c = null, hitAt = [];
    whole(e, () => {
      const A = B.star; if (!A) return; const V = A.V; c ||= { x: V.reduce((s, v) => s + v.x, 0) / 5, z: V.reduce((s, v) => s + v.z, 0) / 5 }; r.buds = Math.max(r.buds, B.marks.filter((m) => m.bud?.on).length);
      for (const l of A.legs) if (l.w && !l.seen) { l.seen = true; r.warn = Math.min(r.warn, l.from - B.t); const on = el.beat + (l.from - B.t) * el.bpm / 60; r.off = Math.max(r.off, Math.abs(on - Math.round(on))); }
      const l = A.legs[A.at]; if (where === 'way' && A.at < 5) put(e, (V[0].x + V[1].x) / 2, (V[0].z + V[1].z) / 2);
      else if (where === 'walks' && l && A.at > 4) { const k = Math.min(0.16, Math.max(0, B.t - l.show) * 0.42); put(e, c.x + Math.cos(l.yaw) * k, c.z - Math.sin(l.yaw) * k); } else put(e, c.x, c.z);
      if (hits(log).length > hitAt.length) hitAt.push(A.at);
    }, 1500);
    r.hits = hitAt; r.dmg = hits(log).map((h) => h.amount); r.end = B.move;
    if (where === 'walks') { const hp = e.hp; e.damage(10); r.took = hp - e.hp; let n = 0, lit = false; for (; n < 400 && B.move === 'tip'; n++) { step(1); lit ||= shownWarnings().floor.length > 0; } r.tipped = n / 60; r.lit = lit; r.left = B.model.plants.filter((p) => p.on).length; }
  }
  const m = out.middle, w = out.way, k = out.walks;
  return ok(m.hits.length === 1 && m.hits[0] === 5 && w.hits[0] === 0 && k.hits.length === 0 && m.dmg[0] === S.dmg && k.buds === 5 && k.warn > 1 && k.off < 0.04 && k.end === 'tip' && Math.abs(k.tipped - S.tip) < 0.1 && k.took === 10 && !k.lit && !k.left, say(out));
});

// the jelly round it for `secs`, never close enough to fight: what its feet and its body do
function watch(e, secs) {
  const B = e.brain, F = B.feet, r = { slid: 0, steps: 0, up: 0, apart: 0, went: 0, tall: 1, low: 0, sway: 0, hands: 0 }, was = F.map((f) => ({ x: f.x, z: f.z, t: f.t })), from = B.yaw;
  for (let k = 0; k < 60 * secs; k++) {
    const t = k / 60; put(e, Math.sin(from + t * 0.8) * 0.85, Math.cos(from + t * 0.8) * 0.85); e.cool = 1; const x = B.x, z = B.z; step(1); if (k < 60) { F.forEach((f, i) => Object.assign(was[i], { x: f.x, z: f.z, t: f.t })); continue; }
    const legs = B.tall > 0.5 ? [2, 3] : [0, 1, 2, 3]; r.went += Math.hypot(B.x - x, B.z - z); r.tall = Math.min(r.tall, B.tall); r.low = Math.max(r.low, B.tall); r.sway = Math.max(r.sway, Math.abs(B.over)); r.up = Math.max(r.up, legs.filter((i) => F[i].t < 1).length);
    for (const i of legs) { const f = F[i], p = was[i]; if (f.t >= 1 && p.t >= 1) r.slid = Math.max(r.slid, Math.hypot(f.x - p.x, f.z - p.z)); if (f.t < 1 && (p.t >= 1 || f.t < p.t)) r.steps++; r.apart = Math.max(r.apart, Math.hypot(f.x - B.x, f.z - B.z)); }
    F.forEach((f, i) => Object.assign(was[i], { x: f.x, z: f.z, t: f.t }));
  }
  return r;
}
lbStory('it-walks-upright-and-gallops-when-hurt', "It walks upright on its back legs, one foot at a time, leaning over the one it stands on; hurt, it drops to all fours and gallops after you, twice as fast. Either way a foot that is down stays exactly where it is until it lifts, and its body never leaves its feet behind.", () => {
  const a = watch(startLamp(null, { at: [0, 0.3] }), 7), b = watch(startLamp(null, { at: [0, 0.3], angry: true }), 6);
  return ok(a.slid < 1e-6 && a.steps >= 14 && a.up === 1 && a.apart < 0.13 && a.tall > 0.9 && a.sway > 0.4 && b.slid < 1e-6 && b.steps >= 30 && b.up >= 2 && b.apart < 0.19 && b.low < 0.1 && b.went / 5 > a.went / 6 * 1.6, say({ upright: a, gallop: b }));
});

lbStory('it-walks-back-from-its-roll', "Its roll ends well out from its spot, on its level ground still: it gets up there and walks back, never jumping across the ground between one frame and the next, calm or hurt, wherever you went; with no room left to roll at you, it tips over there and then.", () => {
  const out = [];
  for (const [angry, d, a] of [[false, 0.35, 0], [false, 0.7, 2.1], [true, 0.7, -2], [true, 0.85, 0]]) {
    const e = startLamp('roll', { at: [0, 0.35], angry }), B = e.brain; let short = 9, jump = 0, far = 0, up = 0, x = B.x, z = B.z;
    for (let k = 0; k < 1500 && up < 150; k++) {
      if (k === 200) put(e, d * Math.sin(a), d * Math.cos(a)); const on = B.move === 'tip' || B.move === 'stand'; step(1);
      for (const l of B.star?.legs || []) short = Math.min(short, l.long); if (on && B.move !== 'roll') jump = Math.max(jump, Math.hypot(B.x - x, B.z - z)); if (B.move === 'stand' && e.state === 'idle') { e.cool = 9; up++; } far = Math.max(far, Math.hypot(B.x, B.z)); x = B.x; z = B.z;
    }
    out.push({ short, jump, far, up, left: Math.hypot(B.x, B.z) });
  }
  return ok(out.every((o) => o.up === 150 && o.jump < 0.012 && o.short >= 0.2 && o.far < 0.8 && o.left < o.far), say(out));
});

lbStory('its-face-is-seen-while-it-dances', "Up on its back legs its face stood behind the health bar in the player's own view, so while it's awake the view flattens and looks ahead: its eyes and the jelly both stay in it, and the view is yours again once you leave.", () => {
  const { tpc } = G(), tilt = tpc.pitch, e = startLamp('stomp', { at: [0, 0.3] }), P = G().player.position, at = (p) => p.clone().project(tpc.camera).toArray(); let top = -9, low = 9, tall = 0, n = 0;
  for (let k = 0; k < 150; k++) { tpc.yaw = Math.atan2(P.x - e.base.x - e.brain.x, P.z - e.base.z - e.brain.z); step(1); if (k < 60) continue; n++; tall = Math.max(tall, e.brain.tall); top = Math.max(top, at(e.brain.model.headAt)[1]); low = Math.min(low, at(P)[1]); }
  const view = tpc.viewPitch, far = lampSpot(0, 2.4); tp(far.x, far.y, far.z); step(240);
  return ok(tall > 0.9 && top < 0.72 && low > -0.95 && view < tilt - 0.2 && Math.abs(tpc.viewPitch - tilt) < 0.05, say({ n, tall, top, low, view, tilt, after: tpc.viewPitch }));
});

lbStory('its-feet-keep-up-while-it-aims', "While it turns to aim its dance or its roll at a jelly circling close, its feet step under it: none falls far behind, and none jumps across the ground in one frame.", () => {
  const out = {};
  for (const atk of ['stomp', 'roll']) {
    const e = startLamp(atk, { at: [0, 0.2] }), B = e.brain, F = B.feet, was = F.map((f) => ({ x: f.x, z: f.z })); let jump = 0, apart = 0, way = 0;
    whole(e, () => { way += 2.2 / 60; keepAt(e, 0.2, way); F.forEach((f, i) => { jump = Math.max(jump, Math.hypot(f.x - was[i].x, f.z - was[i].z)); if (B.pose.curl < 0.3) apart = Math.max(apart, Math.hypot(f.x - B.x, f.z - B.z)); Object.assign(was[i], { x: f.x, z: f.z }); }); }, 60 * 2);
    out[atk] = { jump: +jump.toFixed(3), apart: +apart.toFixed(3) };
  }
  return ok(Object.values(out).every((o) => o.jump < 0.035 && o.apart < 0.16), say(out));
});

lbStory('frightened-it-panics', "Under 65% Health a bud on its back opens and its Glimmers fly to the jelly; then it panics: it dances on, its row splits, it rolls at you twice, and is up again sooner.", () => {
  const S = SK(), out = {}, e = startLamp(null); e.hp = e.maxHp * 0.6; let glim = 0;
  step(60 * 3, () => { glim = Math.max(glim, e.brain.model.motes.filter((m) => m.on).length); return false; }); out.open = e.brain.model.open; out.glimmers = glim;
  const s = startLamp('stomp', { angry: true, at: [0, 0.18] }), slams = cueLog(() => 0); whole(s, () => {}, 1500); cueLog(null); const crashes = slams.filter((c) => c.cue === 'lampSlam').length; out.slams = crashes;
  const l = startLamp('row', { angry: true, at: [0, 0.6] }); let rows = 0; whole(l, () => { rows = Math.max(rows, l.brain.heads?.length || 0); }, 1200); out.rows = rows;
  const r = startLamp('roll', { angry: true, at: [0, 0.35] }); let legs = 0; whole(r, () => { legs = Math.max(legs, r.brain.star?.legs.length || 0); }, 1500); let n = 0; for (; n < 300 && r.brain.move === 'tip'; n++) step(1); out.back = legs; out.tip = n / 60;
  return ok(out.open >= 0 && glim >= 8 && crashes === S.stomp.beats + S.stomp.more + 1 && rows === 2 && legs === 7 && Math.abs(out.tip - S.roll.angryTip) < 0.1, say(out));
});

lbStory('beaten-it-heals', "Beaten, it isn't broken: it lies on its side as its colours come back, gets up, and goes off about its own business, harmless. Its root is well again.", () => {
  const { APT, run } = G(), J = APT.jungle, e = startLamp(null), log = record('damage_taken'), i = J.stage.elites.findIndex((s) => s.kind === 'lampback'), sick = J.elder.heal[i];
  e.damage(1e6); step(60); const lying = e.brain.move; step(60 * 12);
  const B = e.brain, c = B.model.chest;
  return ok(lying === 'heal' && B.sick === 0 && B.life && B.move !== 'heal' && Number.isFinite(c.x + c.y + c.z) && J.elder.heal[i] !== sick && !hits(log).length && !run.elites.alive.includes(e), say({ lying, move: B.move, sick: B.sick, heal: [sick, J.elder.heal[i]] }));
});

// beaten, up again, and walking off somewhere; the jelly `at` (m in front of its spot)
function healed(at = [0, 0.32]) { const e = startLamp(null, { at }); e.damage(1e6); step(60 * 12, () => e.brain.life && e.brain.move === 'stroll'); noChests(); return e; }
function stand(e, x, z) { const { player, APT } = G(), P = player.position; P.x = e.base.x + x; P.z = e.base.z + z; P.y = APT.jungle.land.at(P.x, P.z) + 0.001; }

lbStory('well-it-never-does-the-same-thing-on-the-same-spot', "Well again, it potters about its high ground and does something else wherever it stops: it never repeats either of the last two things, never does two in one place, and plants new Lantern boughs now and then. It keeps to its level ground and hurts nobody.", () => {
  const J = G().APT.jungle, e = healed(), B = e.brain, W = e.spec.wake, away = lampSpot(0, 1.6), log = record('damage_taken'), did = [], bad = []; tp(away.x, away.y, away.z); let was = 'stroll', out = 0, broken = 0;
  // 150 s of it, and on (to 450 s) until it has shown enough: it rolls what comes next, so now and then that takes longer
  const enough = () => new Set(did.filter((d) => d.m !== 'greet').map((d) => d.m)).size >= 4 && B.model.plants.some((p) => p.on);
  for (let k = 0; k < 60 * 150 || k < 60 * 450 && !enough(); k++) {
    stayNight(); step(1); const m = B.move, x = B.x + B.home.x, z = B.z + B.home.z;
    if (m !== was && m !== 'stroll') did.push({ m, x: B.x, z: B.z }); was = m;
    if (x < W.min[0] || x > W.max[0] || z < W.min[2] || z > W.max[2] || Math.abs(J.land.at(x, z) - B.home.y) > 0.08) out++;
    const c = B.model.chest; if (!Number.isFinite(c.x + c.y + c.z)) broken++;
  }
  const acts = did.filter((d) => d.m !== 'greet'), planted = B.model.plants.filter((p) => p.on).length;
  acts.forEach((d, i) => { if (acts.slice(Math.max(0, i - 2), i).some((p) => p.m === d.m)) bad.push('again: ' + d.m); });
  did.forEach((d, i) => { const p = did[i - 1]; if (p && d.m !== 'greet' && p.m !== 'greet' && Math.hypot(d.x - p.x, d.z - p.z) < 0.15) bad.push('same spot: ' + d.m); });
  return ok(!bad.length && enough() && !out && !broken && !hits(log).length, say({ bad, did: did.map((d) => d.m + ' ' + d.x.toFixed(2) + ',' + d.z.toFixed(2)), planted, out, broken, hits: hits(log).length }));
});

lbStory('well-it-never-cuts-across-a-dip', "Standing a hair off its level ground (it stops a little short of where it was going), it still only picks ways that keep to it: none runs down through a dip and up again.", () => {
  const e = healed(), B = e.brain, L = G().APT.jungle.land, high = (x, z) => Math.abs(L.at(B.home.x + x, B.home.z + z) - B.home.y); let from = { x: -0.28, z: -0.82 }, ways = 0, worst = 0; tp(...lampSpot(0, 1.6).toArray());
  if (!(high(from.x, from.z) > 0.06)) for (let r = 0.75; r <= 1.45 && !(high(from.x, from.z) > 0.06); r += 0.05) for (let a = 0; a < 32; a++) { const x = Math.cos(a * Math.PI / 16) * r, z = Math.sin(a * Math.PI / 16) * r, h = high(x, z); if (h > 0.06 && h < 0.08) { from = { x, z }; break; } }
  for (let k = 0; k < 400; k++) { Object.assign(B, from); B.life.to = null; B.life.stroll(); const to = B.life.to; if (!to) continue; ways++; for (let i = 0; i <= 60; i++) worst = Math.max(worst, high(from.x + (to.x - from.x) * i / 60, from.z + (to.z - from.z) * i / 60)); }
  return ok(high(from.x, from.z) > 0.06 && ways > 300 && worst < 0.085, say({ off: high(from.x, from.z), ways, worst }));
});
lbStory('well-it-digs-and-plants', 'One of the things it does: three to five scratches with its front claws, one then the other, and a Lantern bough comes up in the hole before it. Its back feet stay put.', () => {
  const e = healed([0, 0.7]), B = e.brain, runs = [];
  for (let n = 0; n < 3; n++) {
    B.life.begin('dig'); const had = B.planted, back = [2, 3].map((i) => [B.feet[i].x, B.feet[i].z]); let scratches = 0;
    for (let k = 0; k < 60 * 8 && B.move === 'dig'; k++) { const was = B.feet[0].t + B.feet[1].t; step(1); if (B.feet[0].t + B.feet[1].t < was - 0.5) scratches++; }
    const p = B.model.plants[had % B.model.plants.length], ahead = Math.hypot(p.x - (B.home.x + B.x), p.z - (B.home.z + B.z));
    runs.push({ scratches, planted: B.planted - had, ahead, slid: Math.max(...[2, 3].map((i, j) => Math.hypot(B.feet[i].x - back[j][0], B.feet[i].z - back[j][1]))) });
  }
  return ok(runs.every((r) => r.scratches >= 3 && r.scratches <= 5 && r.planted === 1 && r.ahead < 0.15 && r.slid < 0.01), say({ runs }));
});

lbStory('well-it-chases-its-tail', 'One of the things it does: it goes round after the leaf on the tip of its tail, once or twice, on its own feet, and stays where it was.', () => {
  const e = healed([0, 0.7]), B = e.brain, runs = [];
  for (let n = 0; n < 3; n++) {
    B.life.begin('chase'); const x = B.x, z = B.z; let whirl = 0, last = B.yaw, slid = 0;
    for (let k = 0; k < 60 * 8 && B.move === 'chase'; k++) { step(1); whirl += B.yaw - last; last = B.yaw; slid = Math.max(slid, ...B.feet.map((f) => Math.hypot(f.x - B.x, f.z - B.z))); }
    runs.push({ turns: whirl / (Math.PI * 2), moved: Math.hypot(B.x - x, B.z - z), slid });
  }
  return ok(runs.every((r) => Math.abs(Math.abs(r.turns) - Math.round(Math.abs(r.turns))) < 0.05 && Math.abs(r.turns) >= 0.95 && r.moved < 0.001 && r.slid < 0.16), say({ runs }));
});

lbStory('well-it-greets-you-and-goes-round-you', "Come up to it after a while away and it stops what it's doing, turns to you, hops and chirps. It doesn't walk through you: where you stand it goes round.", () => {
  const e = healed(), B = e.brain, P = G().player.position; stand(e, 0, 1.2); step(60 * 6); let met = null, near = 9;
  for (let k = 0; k < 60 * 25 && met === null; k++) { const a = Math.atan2(P.x - e.base.x - B.x, P.z - e.base.z - B.z); stand(e, B.x + Math.sin(a) * 0.25, B.z + Math.cos(a) * 0.25); step(1); if (B.move === 'greet') met = k / 60; }
  const off = () => { const to = Math.atan2(P.x - e.base.x - B.x, P.z - e.base.z - B.z); return Math.abs(Math.atan2(Math.sin(B.yaw - to), Math.cos(B.yaw - to))); };
  step(90); step(60 * 2, () => B.move !== 'greet' || off() < 0.5); const turned = off();   // (it may have had its back to you)
  // it rolls what it does next and where: wait for a stroll long enough to stand in the way of, then for it to set off again
  let went = 0; const long = () => B.move === 'stroll' && Math.hypot(B.life.to.x - B.x, B.life.to.z - B.z) > 0.4; step(60 * 300, long); const strolled = long();
  const x = B.x, z = B.z; stand(e, (x + B.life.to.x) / 2, (z + B.life.to.z) / 2);
  for (let k = 0; k < 60 * 20 || k < 60 * 120 && went <= 0.15; k++) { step(1); near = Math.min(near, Math.hypot(P.x - e.base.x - B.x, P.z - e.base.z - B.z)); went = Math.max(went, Math.hypot(B.x - x, B.z - z)); }
  return ok(met !== null && turned < 0.5 && strolled && near > 0.15 && went > 0.15, say({ met, turned, strolled, near, went }));
});

lbStory('real-bubbles-reach-it', "The jelly's own Bubbles find it, low as it is, and take its Health.", () => {
  const e = startLamp(null, { at: [0, 0.35], bubbles: true }), hp = e.hp; step(60 * 4); const after = e.hp;
  return ok(after < hp, { hp, after });
});

lbStory('it-gives-up-when-you-leave', 'Swim far off its high ground in the middle of an attack and it stops: its Warnings go, and it walks back to its spot and curls up.', () => {
  const e = startLamp('roll'); step(150, () => shownWarnings().floor.length > 0); const shown = shownWarnings().floor.length, P = lampSpot(0, 2.4); tp(P.x, P.y, P.z); step(90); const w = shownWarnings();
  step(60 * 8); const home = Math.hypot(e.brain.x, e.brain.z);
  return ok(shown === 1 && !w.floor.length && !w.volume.length && e.state === 'idle' && e.brain.move === 'alone' && home < 0.02, say({ shown, left: w.floor.length, move: e.brain.move, home }));
});

lbStory('a-new-run-starts-it-afresh', 'Start a new run in the middle of any of its attacks: the next one shows its Warning like the first, and no bud is left in the ground.', () => {
  const out = {};
  for (const name of ['stomp', 'row', 'tail', 'roll']) { startLamp(name); step(60 * 3, () => shownWarnings().volume.length > 0); step(20); const e = startLamp(name); let shown = 0; whole(e, () => { shown = Math.max(shown, volumePairs().filter(([, f]) => f).length); }); out[name] = shown; out[name + 'Buds'] = e.brain.marks.length + e.brain.model.plants.filter((p) => p.on).length; }
  return ok(['stomp', 'row', 'tail', 'roll'].every((n) => out[n] >= 1 && !out[n + 'Buds']), out);
});

lbStory('it-is-cheap-to-draw', 'Four draws and nothing built for it in a whole fight, and it stays one connected animal whatever it does (no point of it further than its own length from its chest; what it plants, last in its leaves, stays in the ground).', () => {
  const { APT } = G(), e = startLamp(null), M = e.brain.model; G().GAME.render(); const built = APT.renderer.info.programs.length; let far = 0, bad = 0;
  const look = () => { const c = M.chest; for (const m of [M.skin, M.leaves]) { const d = m.geometry.attributes.position.array, n = d.length - (m === M.leaves ? M.plants.length * 2 * 72 * 3 : 0); for (let i = 0; i < n; i += 3) { if (d[i + 1] < -0.5 + M.home.y) continue; const l = Math.hypot(d[i] - c.x, d[i + 1] - c.y, d[i + 2] - c.z); if (!Number.isFinite(l)) bad++; else far = Math.max(far, l); } } };
  e.cool = 0;
  for (let k = 0; k < 60 * 20; k++) { step(1); if (k % 5 === 0) look(); if (k % 240 === 0) G().GAME.render(); }
  e.damage(1e6); for (let k = 0; k < 60 * 8; k++) { step(1); if (k % 5 === 0) look(); } G().GAME.render();
  const draws = M.holder.children.length;
  return ok(draws === 4 && !bad && far < 0.4 && APT.renderer.info.programs.length === built, say({ draws, bad, far, built, now: APT.renderer.info.programs.length }));
});

lbStory('its-sounds-are-recordings', 'Every sound role in its pack plays a real recording when its cue is called, and its attacks play their own.', async () => {
  unlockAudio(); const loaded = await loadPack('elite-lampback'), packs = await (await fetch('/assets/audio/packs.json')).json(), wait = (ms) => new Promise((r) => setTimeout(r, ms));
  await wait(1500); const missing = [];
  for (const [role, r] of Object.entries(packs['elite-lampback'].roles)) { freeVoices(); const log = cueLog(() => 0); sfx[r.cue[0]](...r.cue.slice(1)); cueLog(null); if (!log.some((c) => c.cue === role && c.recorded)) missing.push(role); await wait(350); }
  const log = cueLog(() => 0);
  for (const [name, at] of [['stomp', [0, 0.18]], ['row', [0, 0.6]], ['tail', [0, 0.2]], ['roll', [0, 0.35]]]) { const e = startLamp(name, { at }); whole(e, () => {}, 1500); for (let i = 0; i < 200 && e.brain.move === 'tip'; i++) step(1); }
  cueLog(null); const seen = new Set(log.map((c) => c.cue)), want = ['lampRear', 'lampSlam', 'lampLob', 'lampBud', 'lampWind', 'lampWhip', 'lampRoll', 'lampBump', 'lampTip', 'lampKick', 'lampRattle'].filter((c) => !seen.has(c));
  return ok(loaded && !missing.length && !want.length, { loaded, missing, want, seen: [...seen] });
});
