// Stories: the Veilcrane (src/veilcrane.js, src/veilcrane-model.js), the test jungle's own Elite, on jungle number 7.
// Shared helpers are in ./kit.js; src/stories.js imports this file in order.

import * as THREE from 'three';
import { PLAYER } from '../events.js';
import { CONTENT } from '../content.js';
import { sfx, unlock as unlockAudio, loadPack, cueLog, freeVoices } from '../sfx.js';
import { BEAT } from '../jungle-elder.js';
import { EVERY_ATTACK, G, checkAttack, hopper, offBeat, crane, craneSpot, fresh, ok, record, shownWarnings, startCrane, step, story, tp, volumePairs, noChests } from './kit.js';

const SK = () => CONTENT.elites.veilcrane.skills;
const hits = (log) => log.filter((d) => d.source === 'veilcrane' && d.targetId === PLAYER && !d.touch);
const say = (o) => JSON.parse(JSON.stringify(o, (_, v) => (typeof v === 'number' ? +v.toFixed(3) : v)));
const crStory = (name, about, play, more = {}) => story('veilcrane/' + name, { about, jungle: true, setup() { fresh({ bubbles: false, lash: false }); }, play, ...more });
// put the held jelly `d` m from the crane's feet, in the direction it's in now (or at `way`)
function keepAway(e, d, way) {
  const { player, APT } = G(), P = player.position, a = way ?? Math.atan2(P.x - e.base.x, P.z - e.base.z);
  P.x = e.base.x + Math.sin(a) * d; P.z = e.base.z + Math.cos(a) * d; P.y = APT.jungle.land.at(P.x, P.z) + 0.001;
}
// play one attack to its end; each(i) runs before every frame
function whole(e, each = () => {}, most = 600) {
  let began = false, n = 0;
  for (; n < most; n++) { each(n); step(1); began ||= e.state === 'windup'; if (began && e.state === 'idle') break; }
  e.cool = 1e9;
  return n;
}

crStory('every-attack-warns', "Each of its attacks shows a floor shape with a volume over it, the two filling together, builds no shader, and leaves no Warning behind.", () => {
  const out = {}, bad = [];
  for (const [name, a] of Object.entries(EVERY_ATTACK.jungle.veilcrane)) { const r = out[name] = checkAttack('veilcrane', name, a); if (!(r.shown && r.filling && r.gone && r.newShaders === 0)) bad.push(name); }
  return ok(!bad.length, { bad, ...out });
});

// (a hop that touches its body counts as hit) its Waltz steps danced by a free jelly that stays where it is and presses jump `lead` s before each bar's first ring is due, held for `hold` s (null: never)
function waltz(at, lead, hold, angry = false) {
  const e = startCrane('steps', { at, angry, hold: false }), B = e.brain, log = record('damage_taken'), own = B.stamp, late = []; step(200, () => B.move === 'steps'); const x = B.px, z = B.pz;
  B.stamp = function (...a) { late.push(offBeat()); return own.apply(this, a); };
  const hop = lead === null ? () => {} : hopper(B.marks.filter((m) => !m.pair).map((m) => m.at + B.Q - lead), hold);
  whole(e, () => { if (B.move === 'steps') hop(B.t); }); B.stamp = own; G().input.keys = new Set(); return { took: hits(log).map((d) => d.amount), hits: hits(log).length + (lead === null ? 0 : log.filter((d) => d.touch).length), moved: Math.hypot(B.px - x, B.pz - z), stamps: late.length, late: Math.max(...late) };
}
crStory('waltz-steps-are-jumped-and-stood-still', "Waltz steps: every bar a ring runs out of the first stamp, and both feet land either side of you two beats later. Stand still and each ring catches you for its own `ringDmg`, the feet never do. Hop each ring, a tap or a long jump, and nothing does. Every foot lands on a beat of the song, and standing between them it never shoulders you aside.", () => {
  const S = SK().steps, out = {}, stood = [waltz([0, 0.34], null), waltz([0.2, 0.34], null)]; let moved = 0; out.stood = stood;
  for (const [lead, hold] of [[0.14, 0.05], [0.2, 0.05], [0.2, 0.15], [0.3, 0.15], [0.16, 0.4], [0.4, 0.4]]) { const r = waltz([0, 0.34], lead, hold); out[`${lead} ${hold}`] = r.hits; moved = Math.max(moved, r.moved); }
  out.aside = waltz([0.2, 0.34], 0.2, 0.1).hits; step(60 * 5); out.left = crane().brain.prints.length;
  return ok(moved < 0.03 && stood.every((r) => r.hits === S.strides && r.took.every((n) => n === S.ringDmg) && r.stamps === S.strides * 3 && r.late < 2) && Object.entries(out).every(([k, v]) => k === 'stood' || v === 0), say({ ...out, moved }));
});

crStory('heartbroken-it-stamps-twice', 'Under 65% Health the Waltz steps ring on ONE and on TWO, a beat apart. One long jump clears both; standing still, they catch you.', () => {
  const S = SK().steps, out = { stood: waltz([0, 0.34], null, 0, true).hits };
  for (const [lead, hold] of [[0.12, 0.5], [0.2, 0.6], [0.3, 0.8]]) out[`${lead} ${hold}`] = waltz([0, 0.34], lead, hold, true).hits;
  return ok(out.stood >= S.angryStrides && Object.entries(out).every(([k, v]) => k === 'stood' || v === 0), say(out));
});

crStory('its-prints-are-footprints', "What a step leaves is a pressed footprint, pointing the way the foot did, as wide as it stings and never a Warning's circle. It dries out and is gone by itself.", () => {
  const S = SK().steps, out = {};
  for (const angry of [false, true]) {
    const e = startCrane('steps', { at: [0, 0.4], angry }), B = e.brain, r = out[angry ? 'angry' : 'calm'] = { lies: 0, wide: true };
    whole(e, () => { for (const p of B.prints) { r.lies++; r.wide &&= Math.abs(p.mud.scale.x - S.radius * 0.8) < 1e-6 && !!p.mud.parent; } });
    step(60 * 5); r.left = B.prints.length;
  }
  const broken = G().APT.renderer.info.programs.filter((p) => p.diagnostics && !p.diagnostics.runnable).length;
  return ok(Object.values(out).every((r) => r.lies > 30 && r.wide && !r.left) && !broken, say({ ...out, broken }));
});

crStory('reach-strikes-down-its-lane', "Reach: the neck comes down the lane in under a second, and hits what's still in it. The aim is locked before the strike, so a side step is enough; the beak then sticks in the ground.", () => {
  const S = SK().reach, e = startCrane('reach'), a = record('damage_taken'); let low = 9, stuck = 0, first = 0; const track = [];
  whole(e, (i) => { const b = e.brain.model.beak, h = b.y - G().APT.jungle.land.at(b.x, b.z); low = Math.min(low, h); if (e.brain.move === 'reach' && i % 4 === 0) track.push(h); if (h < 0.03) { stuck++; first ||= i; } });
  const stood = hits(a).length, f = startCrane('reach'), b = record('damage_taken'); let from = null;
  whole(f, () => { if (f.brain.aim && !from) from = f.brain.yaw; if (from !== null) { const P = G().player.position; P.x += Math.cos(from) * 0.4 / 60 * (Math.abs(P.x - f.base.x) < 1 ? 1 : 0); P.z -= Math.sin(from) * 0.4 / 60; } });
  return ok(stood === 1 && !hits(b).length && low < 0.02 && stuck / 60 > S.stuck * 0.7 && first / 60 < 0.85, say({ stood, stepped: hits(b).length, low, stuck: stuck / 60, first: first / 60, track }));
});

crStory('turn-is-safe-close-in-and-far-out', "Turn: the veil's edge sweeps a wide ring round it, twice. In the ring it hits; right at its feet, or well away, it never does. A jump doesn't clear it.", () => {
  const S = SK().turn, out = {};
  for (const [name, d, up] of [['ring', 0.34, 0], ['jumping', 0.34, 0.1], ['close', 0.1, 0], ['away', 0.6, 0]]) {
    const e = startCrane('turn', { at: [0, 0.34] }), log = record('damage_taken'); let most = 0, last = e.brain.yaw, gone = 0;
    whole(e, () => { keepAway(e, d); G().player.position.y += up; gone += Math.abs(e.brain.yaw - last); last = e.brain.yaw; most = Math.max(most, shownWarnings().floor.length); });
    out[name] = { hits: hits(log).length, most, turns: gone / (Math.PI * 2) };
  }
  return ok(out.ring.hits >= 1 && out.jumping.hits >= 1 && !out.close.hits && !out.away.hits && out.ring.most === 1 && out.ring.turns >= S.turns, say(out));
});

crStory('leap-shows-one-circle', 'Leap: one circle and one dome, however long it hangs in the air. They follow the jelly, stop, and that is where it lands: stay and it hits, swim out and it misses.', () => {
  const S = SK().leap, e = startCrane('leap'), a = record('damage_taken'); let floor = 0, volume = 0, high = 0, off = 9;
  whole(e, () => { const w = shownWarnings(); floor = Math.max(floor, w.floor.length); volume = Math.max(volume, w.volume.length); high = Math.max(high, e.brain.model.chest.y - e.base.y); if (w.floor[0]) off = Math.hypot(w.floor[0].position.x - e.base.x, w.floor[0].position.z - e.base.z); });
  const stood = hits(a).map((d) => d.amount), f = startCrane('leap'), b = record('damage_taken');
  whole(f, () => { if (f.brain.sink) keepAway(f, Math.hypot(G().player.position.x - f.base.x, G().player.position.z - f.base.z) + 0.42 / 60); });
  return ok(floor === 1 && volume === 1 && stood.length === 1 && stood[0] === S.dmg && !hits(b).length && high > 0.5 && off < 0.03, say({ floor, volume, stood, swam: hits(b).length, high, off }));
});

crStory('its-bow-is-an-opening', 'After the Leap it bows for the same time whether or not it was hit or hit you, and does nothing meanwhile. Hits on it then do their normal damage. The next dance starts after.', () => {
  const S = SK().leap, out = [];
  for (const dodge of [false, true]) {
    const e = startCrane('leap'), log = record('damage_taken');
    for (let i = 0; i < 400 && e.brain.move !== 'bow'; i++) { if (dodge && e.brain.sink) keepAway(e, Math.hypot(e.base.x - G().player.position.x, e.base.z - G().player.position.z) + 0.42 / 60); step(1); }
    let n = 0, busy = false; const hp = e.hp;
    step(30); e.damage(10); const took = hp - e.hp;
    for (; n < 400 && e.state === 'idle'; n++) { step(1); busy ||= shownWarnings().floor.length > 0 && e.state === 'idle'; }
    out.push({ caught: hits(log).length > 0, secs: (n + 30) / 60, took, busy, next: e.brain.move });
  }
  return ok(out.every((o) => Math.abs(o.secs - S.bow) < 0.06 && o.took === 10 && !o.busy && o.next === 'steps') && out[0].caught && !out[1].caught, say(out));
});

crStory('heartbroken-it-dances-harder', 'Under 65% Health it stops and cries out, then dances harder: a bar more of its Waltz steps, Reach twice, the Turn comes back round, and it stumbles where the bow was.', () => {
  const S = SK(), out = {}, count = (move) => { let n = 0, was = 0; const e = crane(); whole(e, () => { if (e.brain.t < was - 0.3 && e.brain.move === move) n++; was = e.brain.t; }); return n; };
  fresh({ bubbles: false, lash: false }); const e = startCrane(null); e.hp = e.maxHp * 0.6; step(60 * 4, () => e.brain.move === 'break'); out.cry = e.brain.move;
  startCrane('steps', { angry: true }); out.strides = 0; whole(crane(), () => { out.strides = Math.max(out.strides, (crane().brain.marks?.length || 0) / 2); });
  startCrane('reach', { angry: true }); out.reaches = count('reach');
  const t = startCrane('turn', { angry: true }); let left = 0, right = 0, last = t.brain.yaw; whole(t, () => { const d = t.brain.yaw - last; last = t.brain.yaw; if (t.brain.t > S.turn.windup) { if (d > 0) right += d; else left -= d; } }); out.turn = [left, right];
  const l = startCrane('leap', { angry: true }); whole(l); out.rest = l.brain.move;
  return ok(out.cry === 'break' && out.strides === S.steps.angryStrides && S.steps.angryStrides > S.steps.strides && out.reaches === 2 && Math.min(left, right) > 4 && out.rest === 'stumble', say(out));
});

// how far its dance is from the Elderbell's beat (s)
const offDance = (B) => { const d = Math.abs(B.t - G().APT.jungle.elder.beat); return Math.min(d, Math.abs(BEAT - d)); };
// beat it, and wait till it's well and has danced its first dance
function healed(at = [0, 0.32]) { const e = startCrane(null, { at }); e.damage(1e6); step(60 * 30, () => e.brain.healed && e.brain.move === 'stroll'); noChests(); return e; }

crStory('beaten-it-heals-and-dances', "Beaten, it isn't broken: it lies down, its colours come back, it gets up and dances once round on the Elderbell's beat, harmless. Its root is well again.", () => {
  const { APT, run } = G(), J = APT.jungle, e = startCrane(null), B = e.brain, log = record('damage_taken'), i = J.stage.elites.findIndex((s) => s.kind === 'veilcrane'), sick = J.elder.heal[i];
  e.damage(1e6); step(60); const lying = B.move; step(60 * 20, () => B.move === 'dance');
  let whirl = 0, last = B.yaw, off = 0, danced = 0;
  while (B.move === 'dance' && danced < 900) { step(1); danced++; whirl += Math.abs(B.yaw - last); last = B.yaw; if (B.move === 'dance') off = Math.max(off, offDance(B)); }
  return ok(lying === 'heal' && B.sick === 0 && danced > 60 && off < 0.02 && whirl > Math.PI && J.elder.heal[i] !== sick && !hits(log).length && !run.elites.alive.includes(e), say({ lying, sick: B.sick, danced: danced / 60, off, whirl, heal: [sick, J.elder.heal[i]], hits: hits(log).length }));
});

crStory('well-it-never-does-the-same-thing-on-the-same-spot', "Well again, it strolls about its high ground and does something else wherever it stops: it never repeats either of the last two things, never does two in one place, and dances now and then, on the beat, somewhere new. It keeps to its level ground and hurts nobody.", () => {
  const J = G().APT.jungle, e = healed(), B = e.brain, W = e.spec.wake, away = craneSpot(0, 1.6), log = record('damage_taken'), did = [], bad = []; tp(away.x, away.y, away.z); let was = 'stroll', off = 0, out = 0, broken = 0;
  for (let k = 0; k < 60 * 130; k++) {
    step(1); const m = B.move, x = B.x + B.home.x, z = B.z + B.home.z;
    if (m !== was && m !== 'stroll' && !(m === 'dance' && was === 'prance') && !(m === 'prance' && was === 'dance')) did.push({ m, x: B.x, z: B.z, after: was, waits: B.life.wait }); was = m;
    if (m === 'dance' || m === 'prance') off = Math.max(off, offDance(B));
    if (x < W.min[0] || x > W.max[0] || z < W.min[2] || z > W.max[2] || Math.abs(J.land.at(x, z) - B.home.y) > 0.08) out++;
    const c = B.model.chest; if (!Number.isFinite(c.x + c.y + c.z)) broken++;
  }
  const dances = did.filter((d) => d.m === 'dance' || d.m === 'prance'), acts = did.filter((d) => !dances.includes(d) && !d.waits && d.m !== 'greet');
  acts.forEach((d, i) => { if (acts.slice(Math.max(0, i - 2), i).some((p) => p.m === d.m)) bad.push('again: ' + d.m); });
  did.forEach((d, i) => { const p = did[i - 1]; if (p && !dances.includes(d) && d.m !== 'greet' && p.m !== 'greet' && Math.hypot(d.x - p.x, d.z - p.z) < 0.2) bad.push('same spot: ' + d.m); });
  dances.forEach((d, i) => { const p = dances[i - 1]; if (p && Math.hypot(d.x - p.x, d.z - p.z) < 0.25) bad.push('danced there: ' + d.m); });
  return ok(!bad.length && new Set(acts.map((d) => d.m)).size >= 3 && dances.length > 1 && off < 0.02 && !out && !broken && !hits(log).length, say({ bad, did: did.map((d) => d.m + ' ' + d.x.toFixed(2) + ',' + d.z.toFixed(2)), off, out, broken, hits: hits(log).length }));
});

crStory('well-it-pokes-its-beak-in-the-moss', 'One of the things it does: two to five pokes, its beak right down in the moss each time and up again between them, its feet still.', () => {
  const J = G().APT.jungle, e = healed([0, 0.6]), B = e.brain, runs = [];
  for (let n = 0; n < 4; n++) {
    B.life.begin('poke'); let pokes = 0, down = false, low = 9; const feet = B.feet.map((f) => [f.x, f.z]);
    for (let k = 0; k < 60 * 12 && B.move === 'poke'; k++) { step(1); const b = B.model.beak, h = b.y - J.land.at(b.x, b.z); if (B.t > 0.8) low = Math.min(low, h); if (!down && h < 0.012) { down = true; pokes++; } else if (down && h > 0.025) down = false; }
    runs.push({ pokes, low, slid: Math.max(...B.feet.map((f, i) => Math.hypot(f.x - feet[i][0], f.z - feet[i][1]))) });
  }
  return ok(runs.every((r) => r.pokes >= 2 && r.pokes <= 5 && r.low > -0.02 && r.slid < 0.12), say({ runs }));
});

crStory('well-it-greets-you-and-goes-round-you', "Come up to it after a while away and it stops what it's doing to look at you, cock its head and bob. It doesn't walk through you: where you stand it goes round.", () => {
  const e = healed(), B = e.brain, P = G().player.position; keepAway(e, 0.9); step(60 * 6); let met = null, near = 9;
  for (let k = 0; k < 60 * 25 && !met; k++) { const a = Math.atan2(P.x - e.base.x - B.x, P.z - e.base.z - B.z), d = 0.3; P.x = e.base.x + B.x + Math.sin(a) * d; P.z = e.base.z + B.z + Math.cos(a) * d; P.y = G().APT.jungle.land.at(P.x, P.z) + 0.001; step(1); if (B.move === 'greet') met = k / 60; }
  step(60); const turned = Math.abs(Math.atan2(Math.sin(B.yaw - Math.atan2(P.x - e.base.x - B.x, P.z - e.base.z - B.z)), Math.cos(B.yaw - Math.atan2(P.x - e.base.x - B.x, P.z - e.base.z - B.z))));
  // now you're away, it's off from the middle of its ground (at the edge it can have nowhere to turn) to a spot well over half a metre off, and you turn up in its way
  const away = craneSpot(0, 1.6); tp(away.x, away.y, away.z); step(1); B.x = B.z = 0; for (let i = 0; i < 200; i++) { B.life.stroll(); if (B.move === 'stroll' && Math.hypot(B.life.to.x - B.x, B.life.to.z - B.z) > 0.55) break; }
  const to = B.life.to, long = Math.hypot(to.x - B.x, to.z - B.z); P.x = e.base.x + (B.x + to.x) / 2; P.z = e.base.z + (B.z + to.z) / 2; P.y = G().APT.jungle.land.at(P.x, P.z) + 0.001;
  let aside = null, walked = 0, x = B.x, z = B.z;
  for (let k = 0; k < 60 * 60 && walked < 0.3; k++) { step(1); near = Math.min(near, Math.hypot(P.x - e.base.x - B.x, P.z - e.base.z - B.z)); if (B.life.to !== to) { aside ??= k / 60; walked += Math.hypot(B.x - x, B.z - z); } x = B.x; z = B.z; }
  return ok(met !== null && turned < 0.5 && long > 0.55 && aside !== null && near > 0.19 && near < 0.3 && walked >= 0.3, say({ met, turned, long, near, aside, walked }));
});

crStory('it-is-seen-head-to-feet', "A bird this tall would fight with its head above the screen, so the view flattens and backs off while it's awake, and comes back to the player's own when you leave.", () => {
  const { tpc } = G(), tilt = tpc.pitch, e = startCrane(null, { at: [0, 0.4] }), v = new THREE.Vector3(); step(120);
  const at = (p) => v.copy(p).project(tpc.camera).toArray(), eyes = at(e.brain.model.eyes), feet = at(e.base), jelly = at(G().player.position), view = tpc.viewPitch;
  const far = craneSpot(0, 1.9); tp(far.x, far.y, far.z); step(240);
  return ok([eyes, feet, jelly].every(([x, y]) => Math.abs(x) < 0.95 && Math.abs(y) < 0.97) && view < tilt - 0.2 && Math.abs(tpc.viewPitch - tilt) < 0.05, say({ eyes, feet, jelly, view, tilt, after: tpc.viewPitch }));
});

crStory('well-it-is-seen-head-to-feet-while-you-visit', "Healed, it's as tall as ever, so the view stays its own for as long as you keep it company on its ground, and is yours again once you leave.", () => {
  const { tpc } = G(), P = G().player.position, tilt = tpc.pitch, e = healed(), B = e.brain, v = new THREE.Vector3(); let seen = 0, n = 0;
  for (let k = 0; k < 60 * 30; k++) { const dx = e.base.x + B.x - P.x, dz = e.base.z + B.z - P.z; tpc.yaw = Math.atan2(-dx, -dz); step(1); if (k % 10 || Math.hypot(dx, dz) > 1) continue; n++; const [x, y] = v.copy(B.model.eyes).project(tpc.camera).toArray(); if (Math.abs(x) < 1 && Math.abs(y) < 1) seen++; }
  const view = tpc.viewPitch, far = craneSpot(0, 1.9); tp(far.x, far.y, far.z); tpc.yaw = Math.PI; step(300);   // (looking with open ground behind: where the bird stopped could leave a bank there, and the view tilts over one)
  return ok(n > 20 && seen / n > 0.9 && view < tilt - 0.2 && Math.abs(tpc.viewPitch - tilt) < 0.05, say({ seen: seen / n, n, view, tilt, after: tpc.viewPitch }));
});

crStory('its-head-stays-in-view-with-your-back-to-the-wall', "Its ground is in a corner of the map: with the jelly's back to the wall there the view is squeezed in close, so it gets wider and aims higher, and the bird's head is still on the screen with the jelly.", () => {
  const { tpc } = G(), P = G().player.position, e = startCrane(), v = new THREE.Vector3(), x = Math.sign(e.base.x) * 3.42; tp(x, G().APT.jungle.land.at(x, e.base.z) + 0.01, e.base.z);
  for (let i = 0; i < 150; i++) { tpc.yaw = Math.atan2(P.x - e.base.x, P.z - e.base.z); step(1); }
  const at = (p) => v.copy(p).project(tpc.camera).toArray(), eyes = at(e.brain.model.eyes), jelly = at(new THREE.Vector3(P.x, P.y + 0.04, P.z));
  return ok(tpc.pull > 0.5 && [eyes, jelly].every(([x, y]) => Math.abs(x) < 0.95 && Math.abs(y) < 0.97), say({ pull: tpc.pull, eyes, jelly }));
});

crStory('real-bubbles-reach-it', "The jelly's own Bubbles find it and take its Health, standing and in its bow.", () => {
  const e = startCrane(null, { at: [0, 0.4], bubbles: true }), hp = e.hp; step(60 * 4); const after = e.hp;
  return ok(after < hp, { hp, after });
});

crStory('it-gives-up-when-you-leave', 'Swim off its high ground in the middle of an attack and it stops: its Warnings go, and it walks back to its spot to stamp on the root again.', () => {
  const e = startCrane('turn'); step(40); const shown = shownWarnings().floor.length, P = craneSpot(0, 2.2); tp(P.x, P.y, P.z); step(60); const w = shownWarnings();
  step(60 * 6); const home = Math.hypot(e.brain.x, e.brain.z);
  return ok(shown === 1 && !w.floor.length && !w.volume.length && e.state === 'idle' && e.brain.move === 'alone' && home < 0.02, say({ shown, left: w.floor.length, move: e.brain.move, home }));
});

crStory('a-step-you-left-never-lands', "Swim off its ground while its foot is in the air and that stamp comes to nothing: no hit without its circle, and no ring left running.", () => {
  const e = startCrane('steps', { at: [0, 0.3] }), log = record('damage_taken'), B = e.brain; step(60 * 5, () => B.rings.all.length && B.marks.some((m) => m.up && !m.done)); const up = B.rings.all.length;
  log.length = 0; e.cancelAttack(); e.cool = 1e9; const left = B.rings.all.length; step(60); return ok(up > 0 && !left && !hits(log).length && !B.prints.length, { up, left, hits: hits(log).length, prints: B.prints.length });
});

crStory('a-stamp-it-owes-dies-with-the-run', 'A run that ends between the two stamps of a heartbroken bar leaves nothing behind: in the next run every foot comes down on a circle of its own.', () => {
  const B = startCrane('steps', { at: [0, 0.34], angry: true }).brain; step(60 * 5, () => !!B.twice); const owed = !!B.twice, next = waltz([0, 0.34], null);
  return ok(owed && next.stamps === SK().steps.strides * 3, say({ owed, stamps: next.stamps }));
});

crStory('a-new-run-starts-it-afresh', 'Start a new run in the middle of any of its attacks: the next one shows its Warning like the first.', () => {
  const out = {};
  for (const name of ['steps', 'reach', 'turn', 'leap']) { startCrane(name); step(60 * 3, () => shownWarnings().volume.length > 0); step(5); const e = startCrane(name); let shown = 0; whole(e, () => { shown = Math.max(shown, volumePairs().filter(([, f]) => f).length); }); out[name] = shown; }
  return ok(out.steps >= 1 && out.reach === 1 && out.turn === 1 && out.leap === 1 && !shownWarnings().volume.length && !crane().brain.rings.all.length, out);
});

crStory('it-is-cheap-to-draw', 'Three draws and nothing built for it in a whole fight, and its feathers, neck and legs stay one connected animal whatever it does (no point of it further than its own length away).', () => {
  const { APT } = G(), e = startCrane(null), M = e.brain.model; G().GAME.render(); const built = APT.renderer.info.programs.length; let far = 0, bad = 0;
  const look = () => { const d = M.data, c = M.chest; for (let i = 0; i < d.length; i += 12) { if (d[i] === 0 && d[i + 1] === 0 && d[i + 2] === 0) continue; const l = Math.hypot(d[i] - c.x, d[i + 1] - c.y, d[i + 2] - c.z); if (!Number.isFinite(l)) bad++; else far = Math.max(far, l); } };
  e.cool = 0; e.next = 0;
  for (let k = 0; k < 60 * 16; k++) { step(1); if (k % 5 === 0) look(); if (k % 240 === 0) G().GAME.render(); }
  e.damage(1e6); for (let k = 0; k < 60 * 16; k++) { step(1); if (k % 5 === 0) look(); } G().GAME.render();
  const draws = M.holder.children.length;
  return ok(draws === 3 && !bad && far < 0.62 && APT.renderer.info.programs.length === built, say({ draws, bad, far, built, now: APT.renderer.info.programs.length }));
});


crStory('its-sounds-are-recordings', 'Every sound role in its pack plays a real recording when its cue is called, and a whole dance plays its steps, strike, tug, turn, leap, landing and bow.', async () => {
  unlockAudio(); const loaded = await loadPack('elite-veilcrane'), packs = await (await fetch('/assets/audio/packs.json')).json(), wait = (ms) => new Promise((r) => setTimeout(r, ms));
  await wait(1500); const missing = [];
  for (const [role, r] of Object.entries(packs['elite-veilcrane'].roles)) { freeVoices(); const log = cueLog(() => 0); sfx[r.cue[0]](...r.cue.slice(1)); cueLog(null); if (!log.some((c) => c.cue === role && c.recorded)) missing.push(role); await wait(350); }
  const log = cueLog(() => 0), e = startCrane('steps'); let bowed = false;
  for (let i = 0; i < 60 * 20 && !bowed; i++) { step(1); bowed = e.brain.move === 'bow'; }
  cueLog(null); const seen = new Set(log.map((c) => c.cue)), want = ['craneStep', 'craneCoil', 'craneStrike', 'craneTug', 'craneFree', 'craneSpin', 'craneLeap', 'craneFloat', 'craneLand', 'craneBow'].filter((c) => !seen.has(c));
  return ok(loaded && !missing.length && bowed && !want.length, { loaded, missing, bowed, want, seen: [...seen] });
});

crStory('it-finishes-a-dance-you-only-stepped-back-from', 'Step back off the edge of its ground in the middle of its Turn, still close by, and the Turn goes on to its end instead of blinking out. Drop down the cliff there and it stops.', () => {
  const P = G().player.position, J = G().APT.jungle;
  const off = () => {   // mid-Turn, the crane a little nearer the middle, the jelly just off the edge of its ground
    const e = startCrane('turn'), W = e.spec.wake, s = Math.sign(e.base.x); e.brain.x = -0.2 * s; step(70);
    P.x = (s > 0 ? W.min : W.max)[0] - 0.02 * s; P.z = e.base.z; P.y = Math.max(J.land.at(P.x, P.z), W.min[1]) + 0.01; return e;
  };
  let e = off(), n = 0; while (n < 400 && e.state === 'windup') { step(1); n++; }
  const secs = n / 60, move = e.brain.move, awake = e.awake;
  e = off(); const was = e.state; P.y = e.spec.wake.min[1] - 0.02; step(2);
  return ok(secs > 1.5 && move !== 'turn' && awake && was === 'windup' && e.state === 'idle' && !e.awake, { secs, move, awake, was, below: e.state });
});
