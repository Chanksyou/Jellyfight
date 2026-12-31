// Stories: the Nightmantle (src/nightmantle.js, src/nightmantle-model.js, src/nightmantle-sand.js, src/nightmantle-life.js), the Morrowstrand's manta ray, on coast
// number 7. Shared helpers are in ./kit.js; src/stories.js imports this file in order.

import { PLAYER, bus } from '../events.js';
import { SOUNDS } from '../coast-sound.js';
import { CONTENT } from '../content.js';
import { PLAY } from '../jungle-land.js';
import { ACTS } from '../nightmantle-life.js';
import { EVERY_ATTACK, G, checkAttack, fresh, manta, mantaSpot, ok, record, shownWarnings, startManta, step, story, tp, noChests, stayNight } from './kit.js';

const SK = () => CONTENT.elites.nightmantle.skills, { sin, cos, hypot, atan2, PI, min, max, abs } = Math;
const hits = (log) => log.filter((d) => d.source === 'nightmantle' && d.targetId === PLAYER && !d.touch);
const say = (o) => JSON.parse(JSON.stringify(o, (_, v) => (typeof v === 'number' ? +v.toFixed(3) : v)));
const nmStory = (name, about, play, more = {}) => story('coast/nightmantle-' + name, { about, coast: true, setup() { fresh({ bubbles: false, lash: false }); }, play, ...more });
const body = () => G().player.cfg?.radius ?? 0.02, pace = () => (G().player.cfg?.walkSpeed ?? 0.42) * 1.3;      // (with two or three Move speed cards: no fight is made easy enough for a jelly without: the owner's rule)
// put the held jelly at (x, z) from the middle of the high ground, on the sand
function put(e, x, z, up = 0) { const { player, APT } = G(), P = player.position; P.x = e.brain.home.x + x; P.z = e.brain.home.z + z; P.y = APT.jungle.land.at(P.x, P.z) + 0.001 + up; }
// `d` m from it, `a` rad round from straight ahead of it
const around = (e, d, a = 0) => { const B = e.brain, y = B.yaw + a; put(e, B.x + sin(y) * d, B.z + cos(y) * d); };
// play one attack to its end; each(i) runs before every frame
function whole(e, each = () => {}, most = 900) { let was = null, n = 0; for (; n < most; n++) { each(n); step(1); was ||= e.state === 'windup' ? e.brain.move : null; if (was && (e.state === 'idle' || e.brain.move !== was)) break; } return n; }
// walk out of one attack: from when its Warning stops following you, a moment later, the way way(B, S) says
const LOCKS = { fold: (B) => B.when.lock, furrow: (B) => B.when.lock, breach: (B) => B.when.lock, constellation: () => 0.35 - 0.08, daybreak: (B) => B.when.lock };
const OUT = {
  fold: (B) => B.at.yaw, furrow: (B) => atan2(B.px - B.x, B.pz - B.z) - 0 + (B.side_ > 0 ? -1 : 1) * PI / 2, breach: (B) => (hypot(B.px - B.mid.x, B.pz - B.mid.z) > 0.05 ? atan2(B.mid.x - B.px, B.mid.z - B.pz) : 1), constellation: (B) => B.sign.yaw, daybreak: (B) => B.aim - B.first * PI / 2,      // (away from the side it begins on)
};
function walkOut(e, atk) {
  const B = e.brain, log = record('damage_taken'); let from = null, n = 0, round = 0;
  const secs = whole(e, () => { if (B.move !== atk || !B.when) return; if (B.round !== round) { round = B.round; from = null; n = 0; } if (B.t <= LOCKS[atk](B) || B.t > (B.when.h ?? B.when.w) + 0.05) return; from ||= { x: B.px, z: B.pz, a: OUT[atk](B) }; n++; const d = max(0, n / 60 - 0.08) * pace(); put(e, from.x + sin(from.a) * d, from.z + cos(from.a) * d); }) / 60;
  return { hit: hits(log).filter((h) => h.amount === SK()[atk].dmg).length, secs, rounds: round + 1 };      // (its wave is another story's)
}
function healed(at = [0, 0.7]) { const e = startManta(null, { at }); e.damage(1e6); step(60 * 12, () => e.brain.healed && e.brain.move !== 'heal'); noChests(); return e; }

nmStory('sleeps-in-its-dune', 'It sleeps in the top of the great dune with sand drawn over it, until you come up: one eye opens, then the other, it lifts its wings out of the sand and is in the air.', () => {
  const e = manta(), B = e.brain; step(30); const asleep = B.move, heap = B.sand.uniforms.uHeap.value.z, top = G().APT.jungle.land.tops[e.spec.top].make, P = mantaSpot(0, 0.5); tp(P.x, P.y, P.z); e.cool = 1e9; const eyes = [9, 9];
  for (let i = 0; i < 200; i++) { step(1); if (B.move === 'wake') { if (B.pose.right > 0.5) eyes[0] = min(eyes[0], B.t); if (B.pose.left > 0.5) eyes[1] = min(eyes[1], B.t); } }
  return ok(top === 'dune' && asleep === 'sleep' && heap > 0.015 && eyes[0] < eyes[1] && eyes[1] < 1 && B.move === 'hover' && B.pose.y > 0.1 && B.sand.uniforms.uHeap.value.z < 0.001, say({ top, asleep, heap, eyes, now: B.move, y: B.pose.y }));
});

nmStory('every-attack-warns', "Each of its attacks shows a floor shape with a volume over it, the two filling together (its stars are Shots), builds no shader, and leaves no Warning behind.", () => {
  const out = {}, bad = [];
  for (const [name, a] of Object.entries(EVERY_ATTACK.coast.nightmantle)) { const r = out[name] = checkAttack('nightmantle', name, a); if (!(r.shown && (a.is === 'shot' || r.filling) && r.gone && r.newShaders === 0)) bad.push(name); }
  return ok(!bad.length, { bad, ...out });
});

nmStory('a-missed-breach-strands-it', "It leaps and falls on the circle. Stand still and it hits you, and flies on; walk out of the circle and it lies stranded on the sand for 2 s: hits on it then do their normal damage.", () => {
  const S = SK().breach, out = [];
  for (const dodge of [false, true]) {
    const e = startManta('breach', { at: [0, 0.35] }), B = e.brain, log = record('damage_taken'), slip = G().APT.jungle.hazards.slip; const shed = slip.shed; slip.shed = () => false; let high = 0, from = null;      // (its slide is the next story)
    whole(e, () => { high = max(high, B.model.chest.y - B.floor); if (dodge && B.t > B.when?.lock) { from ||= { x: B.px, z: B.pz }; if (B.t < B.when.w + 0.02) put(e, B.aim.x + S.radius + body() + 0.03, B.aim.z); } }); slip.shed = shed;
    const after = B.move, hp = e.hp; e.cool = 1e9; put(e, B.aim.x - 0.5, B.aim.z); step(20); const low = B.model.chest.y - B.floor; e.damage(10); const took = hp - e.hp; let n = 20; for (; n < 400 && B.move === after; n++) step(1);
    out.push({ caught: hits(log).map((d) => d.amount).filter((q) => q !== S.waveDmg), high, after, low, took, secs: n / 60, left: shownWarnings().floor.length });
  }
  return ok(out[0].caught[0] === S.dmg && out[0].after !== 'strand' && !out[1].caught.length && out[1].after === 'strand' && abs(out[1].secs - S.strand) < 0.1 && out[1].low < 0.05 && out.every((o) => o.high > 0.4 && o.took === 10 && !o.left), say(out));
});

nmStory('its-own-slide-buries-it', 'Led to the crest of its dune, it brings the slope down with itself on it, and lies buried a second longer. In the middle of the dune it does not, and the crest never runs where the road climbs.', () => {
  const S = SK().breach, J = G().APT.jungle, slip = J.hazards.slip, faces = slip.brow, out = {}; const ways = J.stand?.ways || [];
  for (const where of ['crest', 'middle']) {
    const e = startManta(null, { at: [0, 0.35] }), B = e.brain, l = faces.flat().map((q) => ({ ...q, d: hypot(q.x - B.home.x, q.z - B.home.z) })).sort((a, b) => a.d - b.d)[0], at = where === 'crest' ? [(l.x - B.home.x) * 0.8, (l.z - B.home.z) * 0.8] : [B.mid.x - (l.x - B.home.x) * 0.55, B.mid.z - (l.z - B.home.z) * 0.55];
    put(e, ...at); step(30); put(e, ...at); B.force = 'breach'; e.cool = 0; let moved = false; whole(e, () => { if (B.move === 'breach' && B.t > B.when.lock + 0.05 && B.t < B.when.w + 0.1) { moved = true; put(e, B.aim.x - Math.sign(at[0] || 1) * 0.55, B.aim.z - Math.sign(at[1] || 1) * 0.55); } });
    const after = B.move, buried = B.buried, sliding = slip.slots.some((s) => s.own && s.t >= 0); let n = 0; for (; n < 400 && B.move === 'strand'; n++) step(1); out[where] = { after, buried, sliding, secs: n / 60, moved };
  }
  return ok(faces.length && out.crest.after === 'strand' && out.crest.buried && out.crest.sliding && abs(out.crest.secs - S.buried) < 0.1 && out.middle.after === 'strand' && !out.middle.buried && abs(out.middle.secs - S.strand) < 0.1, say(out));
});

nmStory('you-can-walk-out-of-it', "A jelly with 30% more Move speed that sets off a moment after each Warning stops following it gets out of every one: hurt or not.", () => {
  const out = {};
  for (const angry of [false, true]) for (const atk of ['furrow', 'fold', 'breach', 'constellation', ...(angry ? ['daybreak'] : [])]) {
    const e = startManta(atk, { at: [0, 0.35], angry });
    out[atk + (angry ? ' hurt' : '')] = walkOut(e, atk);
  }
  return ok(Object.values(out).every((o) => !o.hit), say({ pace: pace(), body: body(), ...out }));
});

nmStory('stand-still-and-each-one-hits', 'Stand still and the furrow, the fold, the breach, the undertow, the constellation and the stars all hit you; stand between the two furrows and neither does.', () => {
  const out = {};
  for (const atk of ['furrow', 'fold', 'breach', 'undertow', 'constellation', 'nightfall']) { const e = startManta(atk, { at: [0, 0.35] }), log = record('damage_taken'); whole(e); step(60); out[atk] = hits(log).length; }
  const e = startManta('furrow', { at: [0, 0.35] }), B = e.brain, log = record('damage_taken'); whole(e, () => { if (B.line_ && B.t > B.when.lock) put(e, B.line_.x + sin(B.line_.yaw) * 0.4, B.line_.z + cos(B.line_.yaw) * 0.4); }); out.between = hits(log).length;
  return ok(['furrow', 'fold', 'breach', 'undertow', 'constellation', 'nightfall'].every((q) => out[q] >= 1) && !out.between, out);
});

nmStory('jump-its-wave', 'Where it falls, one low wave of sand runs out. On the ground it hits you once; in the air over it, it does not; and it stops short of the far side.', () => {
  const S = SK().breach, out = {};
  for (const [name, d, up] of [['ground', 0.6, 0], ['jump', 0.6, 0.12], ['far', S.reach + 0.15, 0]]) {
    const e = startManta('breach', { at: [0, 0.35] }), B = e.brain, log = record('damage_taken'); let at = null; const stand = () => { at ||= { x: B.aim.x, z: B.aim.z, a: atan2(B.mid.x - B.aim.x, B.mid.z - B.aim.z) }; put(e, at.x + sin(at.a) * d, at.z + cos(at.a) * d, up); };
    whole(e, () => { if (B.move === 'breach' && B.t > B.when.lock) stand(); }); for (let i = 0; i < 90; i++) { stand(); step(1); } out[name] = hits(log).map((h) => h.amount);
  }
  return ok(out.ground.join() === String(S.waveDmg) && !out.jump.length && !out.far.length, out);
});

// one undertow against a held jelly: each frame `way(q)` says how fast it swims (m/s: out from the middle, and round with the wall) from q = { d, off: how far round the gap's middle is ahead of it, R, turn, B }; the pull and the whirl are added, and its body counts too
function shut(way, { angry = false, up = 0 } = {}) {
  const e = startManta('undertow', { at: [0, 0.35], angry }), B = e.brain, S = SK().undertow, log = record('damage_taken'), out = { secs: 0, walled: 0 }; let d = 0, a = 0;
  whole(e, () => {
    if (B.move !== 'undertow') return; out.secs = B.t; const A = B.pitAt; if (B.t < B.when.w) return; if (B.sand.walls.visible) out.walled += 1 / 60;
    const F = B.fell, gap = F ? F.gap : B.th, R = F ? F.R : S.radius, [go, round] = way({ d, R, B, turn: B.turn, off: Math.atan2(sin(gap - a), cos(gap - a)) }), pull = d < R && B.t < B.when.b ? S.pull * min(1, d / 0.12) : 0;
    d = max(0, d + (go - pull) / 60); a += (round + (pull ? B.turn * S.whirl : 0)) / max(d, 0.05) / 60; put(e, A.x + sin(a) * d, A.z + cos(a) * d, up);
  });
  const got = hits(log).map((h) => h.amount); return { ...out, d, touch: log.filter((h) => h.targetId === PLAYER && h.touch).length, wall: got.filter((h) => h === S.dmg).length, burst: got.filter((h) => h === S.burstDmg).length, left: B.sand.walls.visible ? 1 : 0 };
}
nmStory('the-way-out-is-ahead-of-its-jaws', 'It swims round you and a wall of sand stands up behind it. Swim into the wall and it hits you, at the top of a high jump too; swim from the middle to where its jaws are heading, and nothing does, its body neither, soon or late, hurt or not, and after it has turned about too; and once you are out it stops (the last of these is out as the wall falls by itself).', () => {
  const S = SK().undertow, full = S.windup + S.hold + S.burstWarn, slip = (late) => ({ d, R, off, turn, B }) => {
    if (d > 0.005 || B.t < late) return [d > 0.005 ? pace() : 0, 0];
    let secs = 0, q = d, r = R, then = off; const v = B.e.angry ? S.angrySpeed : S.speed; while (q < r && secs < 2) { secs += 1 / 60; q += (pace() - S.pull * min(1, q / 0.12)) / 60; r -= (S.radius - S.small) / S.hold / 60; then += turn * (v / r - S.whirl / max(q, 0.05)) / 60; }      // where the gap will be as it gets to the wall
    then = Math.atan2(sin(then), cos(then)); return abs(then) < 0.1 ? [pace(), 0] : [0, max(-pace(), min(pace(), then * 3))];
  };
  const out = { into: shut(({ d, off }) => (abs(off) > 2.8 || d > 0.01 ? [pace(), 0] : [0, 0])), over: shut(({ d, off }) => (abs(off) > 2.8 || d > 0.01 ? [pace(), 0] : [0, 0]), { up: 0.3 }) }; for (const [name, late, angry] of [['calm', 1.2], ['calm later', 2], ['calm late', 3], ['hurt', 1.2, true], ['hurt turned', S.windup + S.hold / 2 + 0.55, true]]) out['slip ' + name] = shut(slip(late), { angry });
  return ok(out.into.wall >= 1 && out.over.wall >= 1 && Object.entries(out).every(([n, o]) => !/slip/.test(n) || (!o.wall && !o.burst && !o.touch && o.d > S.small + 0.1 && (/turned/.test(n) || o.secs < full - 0.5))), say(out));
});

nmStory('its-wall-closes-in', 'Its wall draws in as it swims: where you were clear of it at first, it gets to you. In the very middle it never does, but then it falls, the pit opens its jaws under you, and up it comes; swim off as the wall falls, and you are clear of that too. Its body costs you nothing in all this, only its wall and its leap do.', () => {
  const S = SK().undertow, hold = (at) => ({ d }) => [d < at ? 0.5 : S.pull, 0], out = { near: shut(hold(0.33)), middle: shut(() => [0, 0]), leaves: shut(({ B }) => [B.t > B.when.b + 0.08 ? pace() : 0, 0]) };
  const e = startManta('undertow', { at: [0, 0.35] }), B = e.brain, log = record('damage_taken'); let rode = 0; whole(e, () => { if (B.move === 'undertow' && B.t > B.when.w && B.t < B.when.b) { put(e, B.x, B.z); rode++; } }); out.rode = { touch: log.filter((h) => h.targetId === PLAYER && h.touch).length, rode };
  return ok(out.near.wall >= 1 && !out.middle.wall && out.middle.burst === 1 && !out.leaves.wall && !out.leaves.burst && out.middle.walled > S.hold * 0.95 && rode > 10 && !out.rode.touch, say(out));
});

nmStory('running-in-a-circle-is-no-way-out', 'It aims where you are going: run round it without a stop, at twice the pace of a new jelly, and its furrow, its fold, its breach, its undertow, its constellation and its daybreak all find you. Stop dead as the mark stops following you, and the fold and the breach come down ahead of you.', () => {
  const out = {}, run = (atk, angry, stops, from = 0) => { const e = startManta(null, { at: [0, 0.4], angry }), B = e.brain, log = record('damage_taken'); let a = from, on = false, first = 0; const S = SK()[atk], go = () => { if (!(stops && on && B.t > B.when.lock)) a += 0.84 / 0.4 / 60; put(e, B.mid.x + sin(a) * 0.4, B.mid.z + cos(a) * 0.4); };
    for (let i = 0; i < 30; i++) { go(); step(1); } B.force = atk; e.cool = 0; for (let n = 0; n < 600; n++) { go(); step(1); if (B.move === atk) { on = true; if (B.round === 0) first = hits(log).filter((h) => h.amount === S.dmg).length; } else if (on) break; } return stops ? first : hits(log).filter((h) => h.amount === S.dmg || h.amount === S.burstDmg).length; };
  for (const angry of [false, true]) for (const atk of ['furrow', 'fold', 'breach', 'undertow', 'constellation', ...(angry ? ['daybreak'] : [])]) out[atk + (angry ? ' hurt' : '')] = run(atk, angry, false) + run(atk, angry, false, 2) + run(atk, angry, false, 4); const stops = { fold: run('fold', false, true), breach: run('breach', false, true) };
  return ok(Object.values(out).every((n) => n >= 1) && !stops.fold && !stops.breach, { ...out, stops });
});

nmStory('come-at-it-and-it-backs-off', 'Walk straight at it as it lines up its furrow or its daybreak, and it backs off from you: it never comes through you, and its Warning stays on your side of it.', () => {
  const out = {};
  for (const atk of ['furrow', 'daybreak']) {
    const e = startManta(atk, { at: [0, 0.45], angry: true }), B = e.brain, o = out[atk] = { near: 9, swing: 0 }; let was = null; const at = { x: B.px, z: B.pz };
    whole(e, () => { if (B.move !== atk || B.round || B.t > B.when.lock) return; const a = atan2(B.x - at.x, B.z - at.z); at.x += sin(a) * pace() / 60; at.z += cos(a) * pace() / 60; put(e, at.x, at.z); const d = hypot(B.x - at.x, B.z - at.z); o.near = min(o.near, d); const yaw = atk === 'furrow' ? B.line_?.yaw : B.aim; if (yaw != null && B.t > 0.3) { if (was !== null) o.swing += abs(atan2(sin(yaw - was), cos(yaw - was))); was = yaw; } }, 150);
  }
  return ok(Object.values(out).every((o) => o.near > 0.15 && o.swing < 1), say(out));
});

nmStory('claps-twice', 'It shuts its wings on you twice, three times hurt, and stand still and each one hits you.', () => {
  const S = SK().fold, out = {}; for (const angry of [false, true]) { const e = startManta('fold', { at: [0, 0.35], angry }), log = record('damage_taken'); whole(e); out[angry ? 'hurt' : 'calm'] = hits(log).filter((h) => h.amount === S.dmg).length; }
  return ok(out.calm === 2 && out.hurt === 3, out);
});

nmStory('daybreak-sweeps-over-you', 'Hurt, it pours the dawn over the sand from one side of you to the other and back. Stand still and it hits you both times; one jump of a new jelly, begun as it starts to turn to you, clears both; just off its Warning, on either side, you are safe.', () => {
  const S = SK().daybreak, out = {}, { gravity: fall, jumpHeight } = G().player.cfg, v = Math.sqrt(2 * fall * jumpHeight);
  for (const way of ['stand', 'jump', 'beside', 'other side', 'beside its mouth']) {
    const e = startManta('daybreak', { at: [0, 0.35], angry: true }), B = e.brain, log = record('damage_taken'); let from = null, warned = 0, lit = 0; whole(e, () => { if (B.move !== 'daybreak') return; if (B.t < B.when.w) warned = max(warned, shownWarnings().floor.length); else if (B.sand.beam.visible) lit++;
      if (B.t < B.when.lock) return; from ||= { x: B.px, z: B.pz }; if (way === 'jump') { const u = max(0, B.t - (B.when.w + S.sweep / 2 - 0.35)); put(e, from.x, from.z, max(0, v * u - fall / 2 * u * u)); } if (/side/.test(way)) { const d = /mouth/.test(way) ? 0.15 : 0.5, a = B.aim + (way === 'other side' ? -1 : 1) * (S.half + Math.asin((G().player.cfg.radius + 0.005) / d)); put(e, B.root.x + sin(a) * d, B.root.z + cos(a) * d); } }); step(5);
    out[way] = { hits: hits(log).map((h) => h.amount), warned, lit: lit / 60, left: B.sand.beam.visible };
  }
  return ok(out.stand.hits.length === S.sweeps && out.stand.hits.every((h) => h === S.dmg) && ['jump', 'beside', 'other side', 'beside its mouth'].every((w) => !out[w].hits.length) && Object.values(out).every((o) => o.warned === 1 && o.lit > S.sweep && !o.left), say(out));
});

nmStory('hurt-a-second-wave-follows', 'Hurt, a second wave runs out behind the first of its last leap (the leaps before are left out here). A new jelly clears them both with one jump, begun as the first comes up to it.', () => {
  const S = SK().breach, out = {};
  for (const jump of [false, true]) {
    const e = startManta('breach', { at: [0, 0.35], angry: true, hold: false }), B = e.brain, log = record('damage_taken'), { player } = G(); let at = null, up = null, air = 0, jumps = 0; const { gravity: fall, jumpHeight } = player.cfg, v = Math.sqrt(2 * fall * jumpHeight);
    const stand = () => { at ||= { x: B.aim.x, z: B.aim.z, a: atan2(B.mid.x - B.aim.x, B.mid.z - B.aim.z) }; const d = 0.62, near = B.wave.all.some((w) => w.r < d && d - w.r < S.speed * 0.25); if (jump && up === null && near) { up = 0; jumps++; } let h = 0; if (up !== null) { up += 1 / 60; h = v * up - fall / 2 * up * up; if (h <= 0) { h = 0; up = null; } air = max(air, h); } put(e, at.x + sin(at.a) * d, at.z + cos(at.a) * d, h); player.velocity?.set(0, 0, 0); };
    whole(e, () => { if (at || (B.move === 'breach' && B.t > B.when.lock)) stand(); if (B.move === 'breach' && B.t > B.when.lock) B.round = S.angryLeaps - 1; }); for (let i = 0; i < 120; i++) { stand(); step(1); } out[jump ? 'jumps' : 'stands'] = { hits: hits(log).filter((h) => h.amount === S.waveDmg).length, jumps, air };
  }
  return ok(out.stands.hits >= 2 && !out.jumps.hits && out.jumps.jumps === 1, say(out));
});

nmStory('nothing-of-it-goes-into-the-sand', "Unless it is digging, no part of it goes into the ground: its wingtips, its tail and its head slide over the sand, calm or hurt, on the level and at the brink.", () => {
  const L = G().APT.jungle.land, out = [];
  for (const [angry, at] of [[false, [0, 0.4]], [true, [0, 0.4]], [true, [0.55, 0.3]]]) {
    const e = startManta(null, { at, angry }), B = e.brain, M = B.model, U = M.uniforms; e.cool = 0; let low = 9, tail = 9, dug = 0, n = 0; for (let k = 0; k < 60 * 15; k++) { step(1); if (B.digs || B.firm < 0.95) { dug++; continue; } n++; for (const p of [M.mouth, ...M.eyes, M.chest]) low = min(low, p.y - L.at(p.x, p.z)); for (const p of U.uTail.value) tail = min(tail, p.y - L.at(p.x, p.z)); }
    out.push({ angry, low, tail, firm: U.uMore.value.y, dug: dug / 60, secs: n / 60 });      // (its skin is laid over the ground by the shader wherever `firm` is 1: these are what it hangs from)
  }
  return ok(out.every((o) => o.low > -0.01 && o.tail > 0.004 && o.secs > 1.5), say(out));
});

nmStory('its-head-turns-to-you', 'It flies on round you while its head turns on its neck to keep you in sight, down to you, and either way about.', () => {
  const out = []; for (const a of [PI / 3, -PI / 3]) { const e = startManta(null, { at: [0, 0.4] }), B = e.brain; for (let i = 0; i < 40; i++) { around(e, 0.4, a); step(1); } out.push({ side: a > 0 ? 'right' : 'left', bend: B.model.pose.bend, nod: B.model.pose.nod, pitch: B.model.pose.pitch }); }
  return ok(out[0].bend > 0.25 && out[1].bend < -0.25, say(out));
});

nmStory('its-slide-spares-you', 'The slide it brings down buries it, not you: walk out of the circle over the crest and it goes by without hurting you.', () => {
  const S = SK().breach, e = startManta(null, { at: [0, 0.35] }), B = e.brain, slip = G().APT.jungle.hazards.slip, log = record('damage_taken'), q = slip.brow.flat().sort((a, b) => hypot(a.x - B.home.x, a.z - B.home.z) - hypot(b.x - B.home.x, b.z - B.home.z))[0], at = [q.x - B.home.x, q.z - B.home.z], l = hypot(...at);
  put(e, at[0] * 0.8, at[1] * 0.8); B.force = 'breach'; e.cool = 0; let slid = 0; whole(e, () => { if (B.move === 'breach' && B.t > B.when.lock) put(e, B.aim.x + at[0] / l * 0.42, B.aim.z + at[1] / l * 0.42); }); for (let i = 0; i < 90; i++) { put(e, B.aim.x + at[0] / l * 0.42, B.aim.z + at[1] / l * 0.42); step(1); if (slip.slots.some((s) => s.own && s.t > 0)) slid++; }
  const took = log.filter((d) => d.targetId === PLAYER).map((d) => [d.source, d.amount]); return ok(slid > 30 && B.buried && took.every(([who, n]) => who === 'nightmantle' && n === S.waveDmg), say({ slid, buried: B.buried, took }));
});

nmStory('a-new-run-starts-clean', 'End a run as its tail cracks over a constellation, late in a fight: in the next one its tail is its own length, it turns back at the end of its ground as ever, and a hit does just what it says.', () => {
  const e = startManta('constellation', { at: [0, 0.35] }), B = e.brain; B.clock = 80; B.turnedAt = 80; step(60 * 3, () => B.stretch > 1.2); const was = B.stretch, f = startManta(null, { at: [0, 0.6] }), C = f.brain, tail = C.stretch, drawn = C.sand.signs.visible; let still = 0;
  for (const at of [[0.6, 0], [-0.4, 0.6]]) { put(f, ...at); for (let i = 0; i < 60 * 12; i++) { const x = C.x, z = C.z; step(1); if (hypot(C.x - x, C.z - z) * 60 < 0.03) still++; } } const hp = f.hp; f.damage(1.4); const took = hp - f.hp;
  return ok(was > 1.2 && tail === 1 && !drawn && still < 60 && abs(took - 1.4) < 1e-6, say({ was, tail, still: still / 60, took }));
});

nmStory('never-the-same-twice-running', 'Left to choose, it opens by shutting you in and comes back to that within twelve (the sixth after it, where there is ground enough round you), never does the same thing twice running, every third is the breach, and in a few minutes it shows five of its six; hurt, it pours the dawn over the sand too.', () => {
  const run = (angry, shown) => { const e = startManta(null, { at: [0, 0.4], angry }), B = e.brain, did = []; let was = 0; e.cool = 0; B.count = 0; for (let k = 0; k < 60 * 75 || k < 60 * 300 && !shown(did); k++) { if (k % 90 === 0) around(e, 0.35, k % 540 === 0 ? PI : k / 200); step(1); if (B.count !== was) { was = B.count; did.push(B.did); } } return did; };      // (it picks by chance: a minute and a quarter, and on till it has shown what it should)
  const calm = run(false, (d) => new Set(d).size >= 5), hurt = run(true, (d) => d.includes('daybreak')), twice = (d) => d.filter((q, i) => q === d[i - 1]).length, third = (d) => d.every((q, i) => i % 3 !== 2 || q === 'breach');
  return ok(!twice(calm) && !twice(hurt) && third(calm) && third(hurt) && new Set(calm).size >= 5 && calm[0] === 'undertow' && hurt[0] === 'undertow' && hurt.includes('daybreak') && !calm.includes('daybreak') && calm.length >= 12 && calm.indexOf('undertow', 1) > 0 && calm.indexOf('undertow', 1) < 13, { calm, hurt });
});

nmStory('constellation-goes-up-on-the-beat', "Five stars come down round you and the shape between them goes up: whenever it begins, within 2.3 s and on the act's beat, twice, three times hurt. Stand still, or be at the top of your highest jump, and each one hits you; a jelly with 30% more Move speed that starts 0.35 s after the first of it is out of it whichever way it walks. Called off half way, nothing of it is left.", () => {
  const S = SK().constellation, { player, run } = G(), out = { stand: [], hurt: [], jump: [], walk: 0, off: 0, longest: 0 }, { gravity: fall, jumpHeight } = player.cfg, v = Math.sqrt(2 * fall * jumpHeight);
  const go = (how, wait, angry = false, way = 0) => {
    const e = startManta(null, { at: [0, 0.35], angry }), B = e.brain, log = record('damage_taken'); step(wait); B.force = 'constellation'; e.cool = 0; let from = null, round = -1, t = 0, up = null;
    whole(e, () => {
      if (B.move !== 'constellation') return; const w = B.when.w; if (B.up !== up) { up = B.up; if (up) { const beat = run.elites.beat % 1; out.off = max(out.off, min(beat, 1 - beat) * B.when.Q); } } if (B.round !== round) { round = B.round; from = { x: B.px, z: B.pz }; out.longest = max(out.longest, w); }
      if (how === 'walk') { const d = max(0, B.t + 1 / 60 - 0.35) * pace(), a = B.sign.way + way; if (B.t < w) put(e, from.x + sin(a) * d, from.z + cos(a) * d); } if (how === 'jump') { t = B.t + 1 / 60 - (w - v / fall); put(e, from.x, from.z, max(0, v * t - fall / 2 * t * t)); }
    }); return hits(log).map((h) => h.amount);
  };
  for (const wait of [0, 7, 16]) out.stand.push(go('stand', wait)); out.hurt = go('stand', 0, true); out.jump = go('jump', 3); for (let k = 0; k < 8; k++) out.walk += go('walk', k * 5, k % 2 > 0, k * PI / 4).length;
  const e = startManta('constellation', { at: [0, 0.35] }), B = e.brain, log = record('damage_taken'); step(300, () => B.move === 'constellation' && B.t > B.when.L + 0.2); const drawn = B.sand.signs.visible; e.clearTele(); e.state = 'idle'; e.cool = 1e9; B.cancel(); step(1); const left = shownWarnings().floor.length + shownWarnings().volume.length + (B.sand.signs.visible ? 1 : 0); step(150);
  return ok([...out.stand, out.jump].every((h) => h.length === S.times && h.every((q) => q === S.dmg)) && out.hurt.length === S.angryTimes && !out.walk && out.off < 1 / 60 && out.longest < 2.3 && drawn && !left && !hits(log).length, say({ ...out, drawn, left }));
});

nmStory('hurt-it-stays-up', "Under 65% Health the light bursts out of it; from then on it doesn't dive for these, cuts its furrows three times, folds three times, draws three constellations, and leaps three times while it misses.", () => {
  const e = startManta(null, { at: [0, 0.35] }), B = e.brain; e.hp = e.maxHp * 0.6; let torn = 0; step(60 * 5, () => { if (B.move === 'torn') torn++; return torn && B.move !== 'torn'; }); step(120); const leak = B.leak, out = {};
  for (const atk of ['furrow', 'fold', 'breach', 'constellation']) { const f = startManta(atk, { at: [0, 0.35], angry: true }), C = f.brain; let low = 9, rounds = 0, from = null; whole(f, () => { if (C.move !== atk) return; low = min(low, C.pose.y); rounds = max(rounds, C.round + 1); if (atk === 'breach' && C.t > C.when.lock) { from = C.aim; put(f, from.x + 0.5, from.z); } }); out[atk] = { low, rounds }; }
  return ok(torn > 60 && leak > 0.4 && Object.values(out).every((o) => o.low > -0.03) && out.furrow.rounds === SK().furrow.angryPasses && out.breach.rounds === SK().breach.angryLeaps && out.fold.rounds === SK().fold.angryClaps && out.constellation.rounds === SK().constellation.angryTimes, say({ torn: torn / 60, leak, ...out }));
});

nmStory('its-light-goes-out-before-it-strikes', 'Just before the furrow, the fold, the breach and the stars, the light in its gills goes out, and it comes back after.', () => {
  const out = {};
  for (const atk of ['furrow', 'fold', 'breach', 'nightfall']) { const e = startManta(atk, { at: [0, 0.35] }), B = e.brain; let before = 0, dark = 9, after = 0; whole(e, () => { if (B.move !== atk) return; const d = B.pose.dawn, { w } = B.when; if (B.t < w * 0.55) before = max(before, d); else if (B.t < w + 0.1) dark = min(dark, d); }); step(60, () => { after = max(after, B.pose.dawn); }); out[atk] = { before, dark, after }; }
  return ok(Object.values(out).every((o) => o.before > 0.4 && o.dark < 0.2 && o.after > 0.4), say(out));
});

nmStory('its-ground-has-an-edge', "At the brink of its dune no Warning hangs down the side, it never leaves its ground, and you, standing there, are still hit.", () => {
  const L = G().APT.jungle.land, out = [], e0 = startManta(null), H = e0.brain.home, gy = (x, z) => L.at(H.x + x, H.z + z) - H.y, brinks = [];
  for (let i = 0; i < 48; i++) { const a = i / 48 * PI * 2, s = sin(a), c = cos(a); for (let r = 0.4; r < 0.95; r += 0.01) if (gy(s * (r + 0.05), c * (r + 0.05)) < gy(s * r, c * r) - 0.06) { brinks.push([s * (r - 0.02), c * (r - 0.02)]); break; } }
  const drop = (w) => { const p = w.position, ps = []; if (w.scale.x === w.scale.z) for (let i = 0; i < 16; i++) { const a = i / 16 * PI * 2; ps.push([p.x + sin(a) * w.scale.x, p.z + cos(a) * w.scale.x]); } else for (let i = 0; i <= 12; i++) ps.push([p.x + sin(w.rotation.y) * w.scale.z * i / 12, p.z + cos(w.rotation.y) * w.scale.z * i / 12]); const h = ps.map(([x, z]) => L.at(x, z)); return max(...h) - min(...h); };
  for (const b of [brinks[0], brinks[brinks.length >> 1], brinks.at(-1)]) for (const atk of ['breach', 'furrow']) {
    const e = startManta(null, { at: b.map((q) => q * 0.6) }), B = e.brain, log = record('damage_taken'); put(e, ...b); step(60); B.force = atk; e.cool = 0; let worst = 0, out_ = 0; whole(e, () => { for (const w of shownWarnings().floor) worst = max(worst, drop(w)); out_ = max(out_, hypot(B.x - B.mid.x, B.z - B.mid.z)); }); out.push({ atk, worst, out: out_, hit: hits(log).length });
  }
  return ok(brinks.length > 0 && out.every((o) => o.worst < 0.24 && o.out < 1.3 && o.hit >= 1), say({ brinks: brinks.length, out }));
});

nmStory('not-safe-from-far-off', "At the far ends of where it still fights you, on the dune's top or down its side where no Warning can lie, its stars find you.", () => {
  const e0 = startManta(null), { home: H, mid, land: L } = e0.brain, out = [], low = e0.spec.wake.min[1] + 0.02, all = [];
  for (let a = 0; a < 24; a++) for (let r = 1; r > 0.5; r -= 0.05) { const x = mid.x + sin(a * PI / 12) * r, z = mid.z + cos(a * PI / 12) * r; if (max(abs(x + H.x), abs(z + H.z)) < PLAY - 0.12 && L.at(x + H.x, z + H.z) > low) { all.push([x, z, r]); break; } }
  all.sort((p, q) => q[2] - p[2]); const spots = [all[0], all.find((p) => hypot(p[0] - all[0][0], p[1] - all[0][1]) > 0.7), all.at(-1)].filter(Boolean);
  for (const at of spots) { const e = startManta(null, { at: [0, 0.5] }), B = e.brain, log = record('damage_taken'); for (let k = 1; k <= 150; k++) { put(e, at[0] * k / 150, 0.5 + (at[1] - 0.5) * k / 150); step(1); } B.count = 0; e.cool = 0; const did = []; for (let k = 0; k < 60 * 20; k++) { step(1); if (B.did && did.at(-1) !== B.did) did.push(B.did); } out.push({ at, hits: hits(log).length, did: did.join(' ') }); }
  return ok(out.length >= 2 && out.every((o) => o.hits >= 4) && out[0].did.includes('nightfall'), say(out));
});

// the shortest Range a jelly starts with, in m (content/jellies.kdl): what it must always come back into
nmStory('every-jelly-can-reach-it', "Between its attacks it flies where even a jelly with a 30 cm Range can hit it, and so does it lie stranded.", () => {
  const e = startManta(null), B = e.brain, r = e.model.r ?? 0.13; let near = 0, all = 0; for (let n = 0; n < 60 * 8; n++) { step(1); const h = e.base.y + e.model.hitAt.y - G().player.position.y - 0.03; all++; if (hypot(B.far, h) - r < 0.3) near++; }
  return ok(near / all > 0.9, say({ share: near / all }));
});

nmStory('real-bubbles-reach-it', "A new jelly's own Bubbles hit it as it flies round.", () => {
  const e = startManta(null, { at: [0, 0.4], bubbles: true }), hp = e.hp; step(60 * 5); const took = hp - e.hp, each = G().run.stats.bubbleDamage; return ok(took >= each * 4, { took, each });
});

nmStory('beaten-it-heals', "Beaten, it isn't broken: it settles, opens its mouth and lets the morning out, the night runs off its back, and it goes up a plain grey manta, its thorns and its teeth gone, and hurts nobody. The dune wakes with it.", () => {
  const { run, APT } = G(), e = startManta(null, { angry: true }), B = e.brain, log = record('damage_taken'); e.damage(1e6); step(150); const at = { move: B.move, sick: B.sick, mouth: B.pose.mouth, motes: B.sand.grains?.next ?? 1 }; step(60 * 9, () => B.move !== 'heal'); step(60); const freed = APT.jungle.freed?.[e.spec.top];
  return ok(at.move === 'heal' && at.sick === 1 && at.mouth > 0.9 && B.sick === 0 && B.leak === 0 && B.model.pose.bristle < 0.01 && B.healed && !hits(log).length && !run.elites.alive.includes(e) && freed > 0, say({ at, now: B.sick, move: B.move, freed }));
});

nmStory('well-it-never-does-the-same-thing-twice', 'Well again, it glides about its dune and out over the water, turns over, lies in the sun, goes under and shades the hatchlings: never either of the last two things. It stays out of the ground, and hurts nobody.', () => {
  const L = G().APT.jungle.land, e = healed(), B = e.brain, life = B.life, away = mantaSpot(0, 2.2), log = record('damage_taken'), did = [], bad = []; tp(away.x, away.y, away.z); let act = null, out = 0, broken = 0, wet = 0, where = null; const all = Object.keys(ACTS).filter((k) => ACTS[k].odds);
  for (let k = 0; k < 60 * 100 || (k < 60 * 400 && new Set(did).size < 5); k++) { stayNight(); step(1); if (life.act !== act) { act = life.act; if (act?.name !== 'greet') did.push(act.name); } const c = B.model.chest; out = max(out, hypot(B.x, B.z)); if (L.level(c.x, c.z) < 0.001 && L.at(c.x, c.z) < -0.03) wet++; if (!Number.isFinite(c.x + c.y + c.z) || (B.pose.y > 0.1 && c.y < L.at(c.x, c.z) + 0.01)) { broken++; where ||= [life.name, B.t, B.pose.y, c.y - L.at(c.x, c.z)]; } }
  did.forEach((d, i) => { if (did.slice(max(0, i - 2), i).includes(d)) bad.push('again: ' + d); });
  // (its furthest sea turn is 3 m out plus `off`'s 0.45, and it swings about 0.15 wide coming round)
  return ok(!bad.length && new Set(did).size >= 5 && out < 3.6 && !broken && !hits(log).length, say({ bad, did, all, out, broken, where, wet: wet / 60 }));
});

nmStory('well-it-goes-over-the-sea-and-back', 'Out over the breakers and home again, turning on the way, with no jolt and its wings clear of the banks.', () => {
  const L = G().APT.jungle.land, e = healed(), B = e.brain, away = mantaSpot(0, 2.2); tp(away.x, away.y, away.z); B.life.wander('sea'); let wet = 0, y0 = null, v0 = null, jolt = 0, deep = 9, n = 0; const act = B.life.act;
  for (; n < 60 * 60 && B.life.act === act; n++) { step(1); const c = B.model.chest, y = B.floor + B.pose.y, v = y0 === null ? null : (y - y0) * 60; if (v0 !== null) jolt = max(jolt, abs(v - v0) * 60); y0 = y; v0 = v; if (L.level(c.x, c.z) < 0.001 && L.at(c.x, c.z) < -0.03) wet++; deep = min(deep, c.y - L.at(c.x, c.z), B.model.root.y - L.at(B.model.root.x, B.model.root.z)); }
  const home = hypot(B.x - B.mid.x, B.z - B.mid.z); return ok(act?.name === 'sea' && wet > 60 && home < 0.9 && jolt < 25 && deep > 0, say({ wet: wet / 60, home, jolt, deep, secs: n / 60 }));
});

nmStory('well-it-shades-the-hatchlings', 'When it goes over the hatchlings, turtles come up out of the sand below it and it stays over them.', () => {
  const e = healed(), B = e.brain, away = mantaSpot(0, 2.4); tp(away.x, away.y, away.z); B.life.wander('shade'); const A = B.life.act, H = A.brood, n = H.all.length; let over = 0, all = 0;
  for (let k = 0; k < 60 * 16 && B.life.act === A; k++) { step(1); if (k < 60 * 8) continue; const up = H.all.filter((a) => !a.gone); let x = 0, z = 0; for (const a of up) { x += a.x / up.length; z += a.z / up.length; } all++; if (hypot(B.home.x + B.x - x, B.home.z + B.z - z) < 0.5) over++; }
  return ok(n >= 5 && all > 200 && over / all > 0.8, say({ n, over: over / all, all }));
});

nmStory('well-it-goes-round-you-once', 'Come up to it after a while away and it flies once round you, looking at you, without coming through you, wherever on its ground you stand; then it goes on.', () => {
  const out = [];
  for (const [a, r] of [[0, 0.3], [PI * 0.5, 0.6], [PI, 0.75], [PI * 1.5, 0.75]]) { const e = healed(), B = e.brain; const x = sin(a) * r, z = cos(a) * r; put(e, x, z); step(1); B.x = x * 0.4; B.z = z * 0.4; B.life.wander('loops'); B.life.shy = 0; B.life.apart = true; let met = false, near = 9, n = 0; for (let k = 0; k < 60 * 9; k++) { step(1); if (B.move === 'greet') { met = true; n++; if (B.t > 0.8) near = min(near, B.far); } else if (met) break; } out.push({ met, near, secs: n / 60 }); }
  return ok(out.every((o) => o.met && o.near > 0.15 && o.secs < 7), say(out));
});

nmStory('it-gives-up-when-you-leave', 'Walk off its high ground in the middle of an attack and it stops: its Warnings go, and it swims back to the middle of its dune and lets the sand cover it.', () => {
  const e = startManta('breach'), B = e.brain; step(30); const shown = shownWarnings().floor.length, P = mantaSpot(0, 2.6); tp(P.x, P.y, P.z); step(60); const w = shownWarnings(); step(60 * 12);
  return ok(shown >= 1 && !w.floor.length && !w.volume.length && e.state === 'idle' && B.move === 'sleep' && B.sand.uniforms.uHeap.value.z > 0.01, say({ shown, left: w.floor.length, move: B.move, heap: B.sand.uniforms.uHeap.value.z }));
});

nmStory('cries-out-when-hit', "It cries out when a hit lands, at 60 and at 30 frames a second and in a second fight, but under a hit every few frames at most about twice a second, never one long noise.", () => {
  const out = {};
  for (const fps of [60, 30, 'again']) {
    const e = startManta(null); if (fps === 'again') { e.brain.hurtAt = 1e3; e.brain.reset(); step(200); } e.cool = 1e9; e.hp = e.maxHp = 1e9; const log = record('coast_sound'), hz = fps === 30 ? 30 : 60;
    const run = (secs, every) => { const n = log.length; for (let i = 0; i < secs * hz; i++) { if (every && i % every === 0) e.damage(1); G().GAME.step(1 / hz); } return log.slice(n).filter((c) => c.kind === 'mantle-hurt').length; }; out[fps] = [run(2, 0), run(1, 1e9), run(5, 4)];
  }
  return ok(Object.values(out).every(([none, one, many]) => none === 0 && one === 1 && many >= 7 && many <= 10), out);
});

nmStory('it-can-be-heard', 'Its fight, its slide and its healing play their own sounds: diving, cutting, folding, leaping, landing, the drain, the bite, the stars, the tail, waking and letting go.', () => {
  const log = [], seen = new Set(), off = bus.on('coast_sound', (c) => log.push(c));      // (its own ear: each fight begun afresh clears the stories')
  for (const atk of ['furrow', 'fold', 'breach', 'undertow', 'nightfall', 'constellation', 'daybreak']) { const e = startManta(atk, { at: [0, 0.35] }); whole(e); step(30); } const e = startManta(null); step(60 * 6); e.damage(1e6); step(60 * 9); off();
  for (const c of log) seen.add(c.kind); const want = ['wake', 'under', 'runs', 'cuts', 'sinks', 'folds', 'leaps', 'falls', 'lands', 'drains', 'bites', 'lights', 'star', 'tail', 'lash', 'out', 'dawns', 'daybreak', 'snap', 'heals'].map((q) => 'mantle-' + q).filter((q) => !seen.has(q) || !SOUNDS[q]);
  return ok(!want.length, { want, seen: [...seen].filter((q) => q.startsWith('mantle')) });
});

nmStory('it-is-cheap-to-draw', 'A whole fight and its healing build no shader, it takes under 26,000 triangles close up, 10,000 from the play camera on a phone and 3,500 from far off, and its wingtips and horns stay on its body whatever it does.', () => {
  const { APT } = G(), e = startManta(null, { at: [0, 0.4] }), B = e.brain, M = B.model; G().GAME.render(); const built = APT.renderer.info.programs.length; /* (tris: all it does to the sand, though its wall, its beam and its stars are never drawn together) */ const cuts = M.skin.geometry.userData.cuts.map((c) => c / 3); let far = 0, bad = 0, tris = 0;
  const look = () => { for (const p of [M.mouth, M.root, ...M.tips, ...M.eyes]) { const l = hypot(p.x - M.chest.x, p.y - M.chest.y, p.z - M.chest.z); if (!Number.isFinite(l)) bad++; else far = max(far, l); } };
  e.cool = 0; for (let k = 0; k < 60 * 20; k++) { step(1); if (k % 5 === 0) look(); if (k % 240 === 0) G().GAME.render(); } e.damage(1e6); for (let k = 0; k < 60 * 12; k++) { step(1); if (k % 5 === 0) look(); } G().GAME.render(); M.holder.traverse((m) => { if (m.isMesh && m !== M.skin && m.name !== 'nightmantle wave') tris += (m.geometry.index?.count ?? 0) / 3 * (m.isInstancedMesh || m.geometry.isInstancedBufferGeometry ? 0 : 1); });
  return ok(!bad && far < 0.55 && APT.renderer.info.programs.length === built && cuts[0] < 26000 && cuts[1] < 10000 && cuts[2] < 3500 && tris < 7600, say({ cuts, bad, far, built, now: APT.renderer.info.programs.length, tris }));
});
