// Stories: the Barrowback (src/barrowback.js, src/barrowback-model.js, src/barrowback-life.js), the Sourmere's own
// Elite, on bog number 7. Shared helpers are in ./kit.js; src/stories.js imports this file in order.

import { PLAYER } from '../events.js';
import { CONTENT } from '../content.js';
import { juice } from '../juice.js';
import { CLOD } from '../spray.js';
import { PRINT } from '../barrowback.js';
import { sfx, unlock as unlockAudio, loadPack, cueLog, freeVoices } from '../sfx.js';
import { builds, flung, reach, EVERY_ATTACK, G, barrow, barrowSpot, checkAttack, fresh, ok, record, shownWarnings, startBarrow, step, story, tp, noChests, hurtCues, stayNight } from './kit.js';

const SK = () => CONTENT.elites.barrowback.skills;
const hits = (log) => log.filter((d) => d.source === 'barrowback' && d.targetId === PLAYER && !d.touch);
const say = (o) => JSON.parse(JSON.stringify(o, (_, v) => (typeof v === 'number' ? +v.toFixed(3) : v)));
const bbStory = (name, about, play, more = {}) => story('mire/barrowback-' + name, { about, mire: true, setup() { fresh({ bubbles: false, lash: false }); }, play, ...more });
// put the held jelly `d` m from its middle, `a` rad round from straight ahead of it
function around(e, d, a = 0) {
  const { player, APT } = G(), P = player.position, B = e.brain, y = B.yaw + a;
  P.x = B.home.x + B.x + Math.sin(y) * d; P.z = B.home.z + B.z + Math.cos(y) * d; P.y = APT.jungle.land.at(P.x, P.z) + 0.001;
}
// play one attack to its end (the lure's stuck time included); each(i) runs before every frame
function whole(e, each = () => {}, most = 900) {
  let began = false, n = 0;
  for (; n < most; n++) { each(n); step(1); began ||= e.state === 'windup'; if (began && e.state === 'idle' && e.brain.move !== 'stuck') break; }
  e.cool = 1e9;
  return n;
}

bbStory('lies-on-the-steepest-mound', "It's on the high ground that falls away fastest, lying low as part of the mound until you come up onto it; then it rises.", () => {
  fresh({ bubbles: false, lash: false });
  const { run, APT } = G(), e = barrow(), J = APT.jungle, T = J.land.tops, drop = (t) => { let d = 0; for (let i = 0; i < 12; i++) d += t.y - J.land.at(t.x + Math.cos(i * Math.PI / 6) * 0.7, t.z + Math.sin(i * Math.PI / 6) * 0.7); return d; };
  const steepest = T.indexOf([...T].sort((a, b) => drop(b) - drop(a))[0]); step(30); const asleep = e.brain.move, low = e.brain.model.chest.y - e.base.y;
  const P = barrowSpot(0, 0.35); tp(P.x, P.y, P.z); step(200); const up = e.brain.model.chest.y - e.base.y;
  return ok(e.spec.top === steepest && asleep === 'alone' && up > low + 0.02 && e.brain.met, say({ top: e.spec.top, steepest, asleep, low, up }));
});

bbStory('every-attack-warns', "Each of its attacks shows a floor shape with a volume over it, the two filling together, builds no shader, and leaves no Warning behind.", () => {
  const out = {}, bad = [];
  for (const [name, a] of Object.entries(EVERY_ATTACK.mire.barrowback)) { const r = out[name] = checkAttack('barrowback', name, a); if (!(r.shown && r.filling && r.gone && r.newShaders === 0)) bad.push(name); }
  return ok(!bad.length, { bad, ...out });
});

bbStory('picks-by-where-you-stand', 'Close in front it snaps; on it or beside it it heaves; further off it spits; and every third attack is its lure, wherever you are.', () => {
  const e = startBarrow(null), B = e.brain, out = [];
  for (const [d, a] of [[0.28, 0], [0.2, Math.PI / 2], [0.25, Math.PI], [0.8, 0], [0.8, 1.2]]) { around(e, d, a); step(1); B.count = 0; out.push(B.pick()); }
  around(e, 0.28, -0.2); step(1); B.count = 2; out.push(B.pick());
  return ok(out.join() === 'snap,heave,heave,spit,spit,lure', { out });
});

bbStory('snap-hits-in-front-and-misses-beside', "The snap is the fastest strike of any Elite, but narrow: in front of it, it hits; a step to the side once its aim locks, and it misses. Then it snaps again at where you went.", () => {
  const S = SK().snap, e = startBarrow('snap', { at: [0, 0.28] }), a = record('damage_taken'); const n = whole(e);
  const stood = hits(a).map((d) => d.amount), f = startBarrow('snap', { at: [0, 0.28] }), b = record('damage_taken'); let side = 0;
  let at = null; whole(f, () => { if (f.brain.move === 'snap' && side === f.brain.round && f.brain.t > f.brain.when.w * S.lock + 0.02) { side++; around(f, 0.3, 0.75); at = { t: f.brain.t, yaw: f.brain.yaw, move: f.brain.move }; } });
  return ok(stood.length >= 1 && stood[0] === S.dmg && !hits(b).length && side === S.snaps && n / 60 < 1.9, say({ stood, side: hits(b).map((d) => d.amount), at, secs: n / 60 }));
});

bbStory('snap-comes-from-its-whole-body', "Behind each snap goes its whole weight: it rocks back on its hind legs, front up, then they shove, their feet skidding back in the mud, and the shell is thrown forward and down over its front feet, and settles.", () => {
  const S = SK().snap, e = startBarrow('snap', { at: [0, 0.28] }), B = e.brain, M = B.model, out = []; let r = null, end = null;
  whole(e, () => {
    if (B.move !== 'snap' || !B.when) return; const { w, h } = B.when, t = B.t, o = M.pose;
    if (r?.round !== B.round) out.push(r = { round: B.round, back: 0, nose: 0, fore: 0, dip: 0, skid: 0, caught: 0 });
    if (t < w) { r.back = Math.min(r.back, B.base.ahead); r.nose = Math.max(r.nose, o.pitch); r.z = B.feet[2].x * Math.sin(B.yaw) + B.feet[2].z * Math.cos(B.yaw); }
    if (t >= w && t < h + 0.14) { r.fore = Math.max(r.fore, B.base.ahead); r.dip = Math.min(r.dip, o.pitch); r.skid = Math.max(r.skid, r.z - B.feet[2].x * Math.sin(B.yaw) - B.feet[2].z * Math.cos(B.yaw)); r.caught = Math.max(r.caught, Math.min(B.feet[0].up, B.feet[1].up)); }
  });
  step(30); end = Math.abs(B.base.ahead) + Math.abs(B.base.pitch);
  return ok(out.length === S.snaps && out.every((q) => q.back < -0.04 && q.nose > 0.12 && q.fore > 0.045 && q.dip < -0.05 && q.skid > 0.015 && q.caught > 0.01) && end < 0.01, say({ out, end }));
});

bbStory('spit-heaves-up-through-its-shell', "Each gob comes from deep: a swelling runs up under its shell from tail to neck and out along its neck, its front rearing with it, before its head throws the gob.", () => {
  const S = SK().spit, e = startBarrow('spit', { at: [0, 0.6] }), B = e.brain, g = B.model.uniforms.uGob.value, runs = []; let r = null, up = -9, down = 9;
  whole(e, () => {
    if (B.move !== 'spit') return; up = Math.max(up, B.model.pose.pitch); down = Math.min(down, B.model.pose.pitch);
    if (B.base.gob > 0.02) { if (!r) runs.push(r = { from: g.y, to: g.y, big: 0, neck: 0, back: 0, last: B.base.gob }); if (B.base.gob < r.last - 1e-6 && r.last < 0.9) r.back++; r.last = B.base.gob; r.big = Math.max(r.big, g.x); if (g.x > 0.05) r.to = g.y; r.neck = Math.max(r.neck, B.base.gob); } else r = null;
  });
  return ok(runs.length === S.spits && runs.every((q) => q.from < -0.1 && q.to > 0.05 && q.big > 0.25 && q.neck > 0.9 && !q.back) && up > 0.12 && down < -0.05, say({ runs, up, down }));
});

bbStory('is-never-still-between-attacks', "Between attacks it rocks from foot to foot, weaves its head at you and rakes the mud with one front foot, then the other. None of it hurts you, and it stays where it is.", () => {
  const e = startBarrow(null, { at: [0, 0.36] }), B = e.brain, log = record('damage_taken'), x = B.x, z = B.z, rakes = [0, 0]; step(90); let lo = 9, hi = -9, was = [1, 1];
  for (let n = 0; n < 360; n++) { step(1); const q = B.model.pose.roll; lo = Math.min(lo, q); hi = Math.max(hi, q); for (const i of [0, 1]) { if (B.feet[i].t < 1 && was[i] >= 1 && B.feet[i].high > 0.03) rakes[i]++; was[i] = B.feet[i].t; } }
  return ok(hi - lo > 0.07 && rakes.every((n) => n >= 2) && !hits(log).length && Math.hypot(B.x - x, B.z - z) < 0.03, say({ sway: hi - lo, rakes, moved: Math.hypot(B.x - x, B.z - z) }));
});

bbStory('is-all-on-the-screen', "Its fight view: its head, its back and all four feet stay on the screen while it snaps, and while it spits from further off.", () => {
  const out = {}, cam = G().APT.camera;
  for (const [name, at] of [['snap', 0.28], ['spit', 0.6]]) {
    const e = startBarrow(name, { at: [0, at] }), B = e.brain, M = B.model, v = M.headAt.clone(), r = out[name] = { far: 0 };
    whole(e, () => { cam.updateMatrixWorld(); for (const p of [M.headAt, M.backAt, ...B.feet.map((f) => B.spot(f.x, f.z))]) { v.copy(p).project(cam); r.far = Math.max(r.far, Math.abs(v.x), Math.abs(v.y)); } });
  }
  return ok(Object.values(out).every((o) => o.far < 0.95), say(out));
});

bbStory('heave-can-be-jumped', "The heave's circle is a low wall: stand in it as it lands and it hits each time, jump as it lands and it doesn't, stand out of the widest and it doesn't.", () => {
  const S = SK().heave, out = {};
  for (const [name, d, up] of [['in', 0.22, 0], ['jumping', 0.22, 0.09], ['out', S.radius * S.grow ** (S.slams - 1) + 0.1, 0]]) {
    const e = startBarrow('heave', { at: [0.22, 0] }), log = record('damage_taken');
    whole(e, () => { around(e, d, Math.PI / 2); if (e.brain.when && Math.abs(e.brain.t - e.brain.when.h) < 0.1) G().player.position.y += up; });
    out[name] = hits(log).length;
  }
  return ok(out.in === S.slams && !out.jumping && !out.out, out);
});

bbStory('heave-comes-again-wider', 'It crashes down more than once in a row, each circle wider than the last, and one longer in a row when angry.', () => {
  const S = SK().heave, rows = [false, true].map((angry) => { const e = startBarrow('heave', { at: [0.22, 0], angry }), B = e.brain, r = []; let was = null; whole(e, () => { if (B.ring && B.ring !== was) r.push(B.ring[0].scale.x); was = B.ring; }); return r; });
  return ok(rows[0].length === S.slams && rows[1].length === S.angrySlams && rows.every((r) => r.every((x, i) => !i || x > r[i - 1] * 1.2)), say(rows));
});

bbStory('spit-leads-you', "Every other gob is aimed at where you're going: stand still and they all hit, swim straight on and the led one does, change course as it locks and none does. Angry, it spits more.", () => {
  const S = SK().spit, still = startBarrow('spit', { at: [0, 0.6] }), a = record('damage_taken'); let most = 0; whole(still, () => { most = Math.max(most, shownWarnings().floor.length); });
  const stood = hits(a).length, swim = (turns) => {
    const { player, APT } = G(), P = player.position, e = startBarrow('spit', { at: [0.39, 0.46] }), b = record('damage_taken'), Q = e.brain; let way = 0.7, r = 0.6, off = false;   // (along the flat east of its ground, away from the drops)
    whole(e, () => { off ||= turns && Q.marks.some((m) => m.lead && Q.t >= m.lock); if (off) r = Math.max(0.2, r - 0.45 / 60); else way += 0.45 / 60 / r; P.x = Q.home.x + Math.sin(way) * r; P.z = Q.home.z + Math.cos(way) * r; P.y = APT.jungle.land.at(P.x, P.z) + 0.001; });
    return hits(b).length;
  };
  const on = swim(false), turned = swim(true), g = startBarrow('spit', { at: [0, 0.6], angry: true }); let gobs = 0; whole(g, () => { gobs = Math.max(gobs, g.brain.marks.length); });
  return ok(stood >= 2 && most >= 1 && on >= 1 && !turned && gobs === S.angrySpits, say({ stood, most, on, turned, gobs }));
});

bbStory('lure-sticks-its-jaws', "The lure: it goes still with its mouth open while a lane fills, then throws its whole body down the lane. In the lane it hits; out of it it doesn't; either way its jaws stick in the mud for the opening, and hits on it then do their normal damage.", () => {
  const S = SK().lure, out = [];
  for (const dodge of [false, true]) {
    const e = startBarrow('lure', { at: [0, 0.5] }), B = e.brain, log = record('damage_taken'), x0 = B.x, z0 = B.z; let moved = false, n = 0;
    for (let i = 0; i < 600 && B.move !== 'stuck'; i++) { if (dodge && B.aim && !moved) { moved = true; around(e, 0.5, 0.9); } step(1); }
    const went = Math.hypot(B.x - x0, B.z - z0), hp = e.hp, swept = B.swept, end = B.aim.len + 0.1; step(10);   // (swept: how far its mouth and body reached, never past the Warning's end)
    e.damage(10); const took = hp - e.hp;
    for (; n < 400 && B.move === 'stuck'; n++) { step(1); if (shownWarnings().floor.length) break; }
    out.push({ caught: hits(log).length, went, swept, end, secs: (n + 10) / 60, took, after: B.move });
  }
  return ok(out[0].caught === 1 && !out[1].caught && out.every((o) => Math.abs(o.secs - S.stuck) < 0.08 && o.took === 10 && o.went > 0.2 && o.swept <= o.end + 1e-6), say(out));
});

bbStory('its-jaws-stay-in-the-mud', 'While its jaws are stuck after the lure, its head stays down in the mud, also where the ground rises in front of it; it only carries its chin clear of the ground the rest of the time.', () => {
  const out = [];
  for (const at of [[0.3, 0], [0, -0.3]]) {
    const B = startBarrow('lure', { at }).brain; for (let i = 0; i < 600 && B.move !== 'stuck'; i++) step(1);
    let up = 0, n = 0; for (; n < 400 && B.move === 'stuck'; n++) { step(1); if (n >= 30 && B.move === 'stuck') up = Math.max(up, B.model.lift); }
    out.push({ n, up });
  }
  return ok(out.every((o) => o.n > 60 && o.up < 0.01), say(out));
});

bbStory('walks-home-after-a-lunge', "A lunge can leave it further out than it ever walks. It backs home on its feet, still facing you: outside the lunge itself its body never moves more than a step's worth in one frame.", () => {
  let jump = 0, out = 0, home = 0;
  for (const angry of [false, true]) for (const a of [0, 1.5, 3, 4.5]) {
    const e = startBarrow('lure', { at: [Math.sin(a) * 0.6, Math.cos(a) * 0.6], angry }), B = e.brain; let x = B.x, z = B.z, was = B.move;
    const watch = () => { if (B.move !== 'lure' && was !== 'lure') jump = Math.max(jump, Math.hypot(B.x - x, B.z - z)); x = B.x; z = B.z; was = B.move; return false; };
    whole(e, watch, 500); out = Math.max(out, Math.hypot(B.x, B.z)); e.cool = 1e9; step(540, watch); home = Math.max(home, Math.hypot(B.x, B.z));
  }
  return ok(out > 0.4 && jump < 0.01 && home < 0.34, say({ jump, out, home }));
});

bbStory('never-goes-over-the-edge', "Its high ground ends in drops. Whichever way it lunges, calm or angry, and wherever you stand, it stops at the brink: all of its shell keeps ground under it, and it never stands up on end.", () => {
  const out = []; let drop = 0, lean = 0, lunged = 0;
  for (let i = 0; i < 10; i++) {
    const a = i / 10 * Math.PI * 2, e = startBarrow('lure', { at: [Math.sin(a) * 0.62, Math.cos(a) * 0.62], angry: i % 2 === 1 }), B = e.brain, M = B.model, L = B.jungle.land; let far = 0;
    whole(e, () => {
      const X = B.home.x + B.x, Z = B.home.z + B.z, y = L.at(X, Z); far = Math.max(far, Math.hypot(B.x, B.z)); lean = Math.max(lean, Math.hypot(M.gx, M.gz));
      for (let k = 0; k < 8; k++) drop = Math.max(drop, Math.abs(L.at(X + Math.sin(k * Math.PI / 4) * 0.14, Z + Math.cos(k * Math.PI / 4) * 0.14) - y));
    }, 500);
    if (far > 0.1) lunged++; out.push(far);
  }
  return ok(drop < 0.09 && lean <= 0.5 && lunged >= 8, say({ drop, lean, lunged, out }));
});

bbStory('angry-it-lunges-twice', 'Angry, the first lunge does not stick: it whips round to you and lunges again, and only then are its jaws stuck.', () => {
  const S = SK().lure, e = startBarrow('lure', { at: [0, 0.5], angry: true }), B = e.brain; let lunges = 0, stuckAfter = 0, was = null;
  whole(e, () => { if (B.lane && !was) lunges++; was = B.lane; if (B.move === 'stuck' && !stuckAfter) stuckAfter = lunges; });
  return ok(lunges === S.angryLunges && stuckAfter === S.angryLunges, { lunges, stuckAfter });
});

bbStory('its-warnings-lie-on-the-ground', "Every Warning it makes on the mound (the snap's wedge, both of the heave's circles, the lure's lane) follows the bumps, so no part of it is hidden under the ground.", () => {
  const sunk = {}, look = (B, key, w) => {
    const m = w[0], p = m.geometry.attributes.position, ix = m.geometry.index.array, land = B.jungle.land, v = m.position.clone(), c = v.clone(); let worst = 0; m.updateMatrixWorld();
    for (let t = 0; t < ix.length; t += 3) { let y = 0; c.set(0, 0, 0); for (let k = 0; k < 3; k++) { v.fromBufferAttribute(p, ix[t + k]).applyMatrix4(m.matrixWorld); y += land.at(v.x, v.z) / 3; c.addScaledVector(v, 1 / 3); } if (Math.hypot(c.x - B.home.x, c.z - B.home.z) < 0.38) worst = Math.max(worst, land.at(c.x, c.z) - y); }   // (past that lie the drops, which a Warning hangs down)
    sunk[key] = worst;
  };
  let B = startBarrow('lure', { at: [0, 0.5] }).brain; step(300, () => B.lane && B.t > 0.8); look(B, 'lane', B.lane);
  B = startBarrow('snap', { at: [0, 0.28] }).brain; step(300, () => B.cone && B.t > 0.3); look(B, 'snap', B.cone);
  B = startBarrow('heave', { at: [0.22, 0] }).brain; step(300, () => B.ring && B.t > 0.3); look(B, 'heave', B.ring); step(300, () => B.round === 1 && B.ring && B.t > 0.3); look(B, 'wider', B.ring);
  return ok(Object.values(sunk).every((s) => s < 0.015), say(sunk));
});

bbStory('angry-it-tears-off-the-bog', "Under 65% Health it shakes the bog off its back and its ridges glow; then it snaps once more in a row, and its lure hardly waits.", () => {
  const S = SK(), e = startBarrow(null), B = e.brain; e.hp = e.maxHp * 0.6; let ripped = false; step(60 * 4, () => (ripped ||= B.move === 'rip') && B.move !== 'rip');
  const moss = B.moss, rage = B.model.rage;
  const s = startBarrow('snap', { angry: true, at: [0, 0.28] }); let snaps = 0, was = 9; whole(s, () => { if (s.brain.move === 'snap' && s.brain.t < was) snaps++; was = s.brain.t; });
  const l = startBarrow('lure', { angry: true, at: [0, 0.5] }); let n = 0; for (; n < 300 && !l.brain.aim; n++) step(1);
  return ok(ripped && moss < 0.5 && rage > 0.5 && snaps === S.snap.angrySnaps && n / 60 < S.lure.angryStill + S.lure.tell + 0.2, say({ ripped, moss, rage, snaps, aim: n / 60 }));
});

// beat it, and wait till it's well and walking about
function healed(at = [0, 0.35]) { const e = startBarrow(null, { at }); e.damage(1e6); step(60 * 12, () => e.brain.healed && e.brain.move !== 'heal'); noChests(); return e; }

bbStory('beaten-it-heals', "Beaten, it isn't broken: it sinks down, the sour light drains out of it, it rises, looks at you, and hurts nobody.", () => {
  const { run } = G(), e = startBarrow(null), B = e.brain, log = record('damage_taken');
  e.damage(1e6); step(60); const lying = B.move, sick = B.sick; step(60 * 9, () => B.move !== 'heal');
  return ok(lying === 'heal' && sick > 0.5 && B.sick === 0 && B.model.rage === 0 && !hits(log).length && !run.elites.alive.includes(e), say({ lying, sick, now: B.sick, move: B.move }));
});

bbStory('well-it-never-does-the-same-thing-on-the-same-spot', "Well again, it plods about its high ground and does something else wherever it stops: never either of the last two things, never two in one place. It keeps to its ground, out of the bog's bad places, and hurts nobody.", () => {
  const J = G().APT.jungle, e = healed(), B = e.brain, away = barrowSpot(0, 1.6), log = record('damage_taken'), did = [], bad = []; tp(away.x, away.y, away.z); let was = B.move, out = 0, broken = 0;
  // 150 s of it, and on (to 450 s) until it has shown enough: it rolls what comes next, so now and then that takes longer
  const enough = () => new Set(did.filter((d) => d.m !== 'greet').map((d) => d.m)).size >= 4;
  for (let k = 0; k < 60 * 150 || k < 60 * 450 && !enough(); k++) {
    stayNight(); step(1); const m = B.move;
    if (m !== was && m !== 'stroll') did.push({ m, x: B.x, z: B.z }); was = m;
    if (Math.hypot(B.x, B.z) > 0.36 || Math.abs(J.land.at(B.home.x + B.x, B.home.z + B.z) - B.home.y) > 0.07) out++;
    const c = B.model.chest; if (!Number.isFinite(c.x + c.y + c.z)) broken++;
  }
  const acts = did.filter((d) => d.m !== 'greet');
  acts.forEach((d, i) => { if (acts.slice(Math.max(0, i - 2), i).some((p) => p.m === d.m)) bad.push('again: ' + d.m); const p = acts[i - 1]; if (p && Math.hypot(d.x - p.x, d.z - p.z) < 0.1) bad.push('same spot: ' + d.m); });
  return ok(!bad.length && enough() && !out && !broken && !hits(log).length, say({ bad, did: did.map((d) => d.m + ' ' + d.x.toFixed(2) + ',' + d.z.toFixed(2)), out, broken }));
});

bbStory('well-the-lights-come-to-its-lure', "Lying as a mound again once it's well, its lure glows teal and the bog's little lights come and turn round it, and are not eaten.", () => {
  const e = healed(), B = e.brain, M = B.model; B.life.begin('mound'); let lit = 0, near = 9, n = 0;
  for (let k = 0; k < 60 * 6 && B.move === 'mound'; k++) { step(1); n++; const m = M.motes.filter((q) => q.on); lit = Math.max(lit, m.length); if (B.t > 5) for (const q of m) near = Math.min(near, Math.hypot(q.x - M.lureAt.x, q.z - M.lureAt.z)); }
  const teal = M.uniforms.uLure.value.getHexString();
  return ok(lit >= 3 && near < 0.1 && teal === M.lureWell.getHexString(), say({ lit, near, teal }));
});

bbStory('well-it-greets-you', "Come up to it after a while away and it stops what it's doing, turns its head to you and gives you a low word.", () => {
  const e = healed(), B = e.brain, P = G().player.position; around(e, 0.9); step(60 * 6); let met = null;
  for (let k = 0; k < 60 * 30 && met === null; k++) { const a = Math.atan2(P.x - B.home.x - B.x, P.z - B.home.z - B.z); P.x = B.home.x + B.x + Math.sin(a) * 0.3; P.z = B.home.z + B.z + Math.cos(a) * 0.3; P.y = G().APT.jungle.land.at(P.x, P.z) + 0.001; step(1); if (B.move === 'greet') met = k / 60; }
  return ok(met !== null, { met });
});

bbStory('it-gives-up-when-you-leave', 'Swim off its high ground in the middle of an attack and it stops: its Warnings go, and it walks back to its spot and lies down as the mound again.', () => {
  const e = startBarrow('heave', { at: [0.22, 0] }); step(40); const shown = shownWarnings().floor.length, P = barrowSpot(0, 2.2); tp(P.x, P.y, P.z); step(60); const w = shownWarnings();
  step(60 * 12); const home = Math.hypot(e.brain.x, e.brain.z);
  return ok(shown === 1 && !w.floor.length && !w.volume.length && e.state === 'idle' && e.brain.move === 'alone' && home < 0.02, say({ shown, left: w.floor.length, move: e.brain.move, home }));
});

bbStory('real-bubbles-reach-it', "The jelly's own Bubbles find it and take its Health.", () => {
  const e = startBarrow(null, { at: [0, 0.4], bubbles: true }), hp = e.hp; step(60 * 4); const after = e.hp;
  return ok(after < hp, { hp, after });
});

bbStory('cries-out-when-hit', "It cries out when a hit lands, at 60 and at 30 frames a second and in a second fight, but under a hit every few frames at most about twice a second, never one long noise.", () => {
  const r = hurtCues(startBarrow, 'barrowHurt'); return ok(r.good, r);
});

bbStory('crash-leaves-its-shell-in-the-mud', 'Where it crashes down, its shell stays pressed in the mud, well inside the hit, turned as it lay. The second crash presses the same place, not another print over it. It stays once the hit is over, hurts nobody, dries out and is gone.', () => {
  const warm = builds('barrowback print');   // (built as the game loads, not at the first crash)
  const S = SK().heave, e = startBarrow('heave', { at: [0, 0.6] }), B = e.brain, before = B.prints.length; let most = 0, slams = 0;
  whole(e, () => { most = Math.max(most, B.prints.length); if (B.prints[0]?.t < 0.02) slams++; }); e.cool = 1e9;
  const [p] = B.prints, m = p?.m, X = B.home.x + (p?.x ?? 9), Z = B.home.z + (p?.z ?? 9), lies = !!m && Math.hypot(m.position.x - X, m.position.z - Z) < 1e-4 && m.scale.x < S.radius * 0.8 && Math.abs(m.rotation.y - B.yaw) < 0.4, there = m?.userData.opacity;
  G().GAME.render(); const built = builds('barrowback print');
  tp(X, G().APT.jungle.land.at(X, Z), Z, 0); const log = record('damage_taken'); step(60); const hurt = hits(log).length;
  step(60 * PRINT.secs);
  return ok(!before && most === 1 && slams === S.slams && lies && there === 1 && warm && built && !hurt && !B.prints.length && !m.parent, say({ warm, before, most, slams, lies, there, built, hurt, left: B.prints.length }));
});

bbStory('its-sounds-are-recordings', 'Every sound role in its pack plays a real recording when its cue is called, and its fight plays its snap, heave, landing, gulp, spit, splat, lunge, bite and tug.', async () => {
  unlockAudio(); const loaded = await loadPack('elite-barrowback'), packs = await (await fetch('/assets/audio/packs.json')).json(), wait = (ms) => new Promise((r) => setTimeout(r, ms));
  await wait(1500); const missing = [];
  for (const [role, r] of Object.entries(packs['elite-barrowback'].roles)) { freeVoices(); const log = cueLog(() => 0); sfx[r.cue[0]](...r.cue.slice(1)); cueLog(null); if (!log.some((c) => c.cue === role && c.recorded)) missing.push(role); await wait(350); }
  const log = cueLog(() => 0);
  whole(startBarrow('snap', { at: [0, 0.28] })); whole(startBarrow('heave', { at: [0.22, 0] })); whole(startBarrow('spit', { at: [0, 0.6] })); whole(startBarrow('lure', { at: [0, 0.5] }));
  cueLog(null); const seen = new Set(log.map((c) => c.cue)), want = ['barrowSnap', 'barrowHeave', 'barrowLand', 'barrowGulp', 'barrowSpit', 'barrowSplat', 'barrowLunge', 'barrowBite', 'barrowTug'].filter((c) => !seen.has(c));
  return ok(loaded && !missing.length && !want.length, { loaded, missing, want, seen: [...seen] });
});

bbStory('it-is-cheap-to-draw', 'A whole fight and its healing build no shader, and its shell, neck and legs stay one connected animal whatever it does.', () => {
  const { APT } = G(), e = startBarrow(null, { at: [0, 0.3] }), M = e.brain.model; G().GAME.render(); const built = APT.renderer.info.programs.length; let far = 0, bad = 0;
  const look = () => { for (const p of [M.headAt, M.mouth, M.lureAt, M.backAt]) { const l = Math.hypot(p.x - M.chest.x, p.y - M.chest.y, p.z - M.chest.z); if (!Number.isFinite(l)) bad++; else far = Math.max(far, l); } };
  e.cool = 0;
  for (let k = 0; k < 60 * 16; k++) { step(1); if (k % 5 === 0) look(); if (k % 240 === 0) G().GAME.render(); }
  e.damage(1e6); for (let k = 0; k < 60 * 12; k++) { step(1); if (k % 5 === 0) look(); } G().GAME.render();
  return ok(!bad && far < 0.45 && APT.renderer.info.programs.length === built, say({ bad, far, built, now: APT.renderer.info.programs.length, parts: M.holder.children.length }));
});

bbStory('heave-throws-mud-to-its-edge', 'As it crashes down it throws a ring of bog mud that comes down all round, out to the very edge of the hit and never past it. With Reduce effects on, the mud is simply there.', () => {
  const S = SK().heave, { APT } = G(), out = [];
  for (const calm of [false, true]) {
    const e = startBarrow('heave'), B = e.brain; juice.calm = calm; let had = -1, pieces = null;
    step(600, () => { if (B.move === 'heave' && B.when && B.t < B.when.h - 1e-6) had = APT.jungle.spray.thrown; else if (had >= 0 && !pieces) pieces = flung(had); return pieces; }); juice.calm = false;
    const X = B.home.x + B.x, Z = B.home.z + B.z, mud = pieces.filter((p) => p.kind === CLOD), far = pieces.map((p) => reach(p, X, Z)), round = new Set(mud.filter((p) => Math.hypot(p.x - X, p.z - Z) > S.radius * 0.85).map((p) => Math.floor((Math.atan2(p.x - X, p.z - Z) + Math.PI) / Math.PI * 6)));
    out.push({ mud: mud.length, far: Math.max(...far) / S.radius, round: round.size, still: pieces.every((p) => p.secs < 0.01 && p.x === p.x0 && p.z === p.z0), low: mud.every((p) => Math.abs(p.y - APT.jungle.land.at(p.x, p.z)) < 0.004) }); e.cool = 1e9;
  }
  G().GAME.render(); const built = builds('spray');
  return ok(built && out.every((o) => o.mud > 60 && o.far > 0.95 && o.far <= 1.0001 && o.round >= 12 && o.low) && !out[0].still && out[1].still, say({ built, out }));
});
