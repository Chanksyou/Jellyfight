// Stories: the Gloamwing (src/gloamwing.js, src/gloamwing-model.js, src/gloamwing-life.js), the Sourmere's moth, on bog
// number 7. Shared helpers are in ./kit.js; src/stories.js imports this file in order.

import { PLAYER } from '../events.js';
import { sfx, unlock as unlockAudio, loadPack, cueLog, freeVoices } from '../sfx.js';
import { CONTENT } from '../content.js';
import { FLAKE, PUFF } from '../spray.js';
import { builds, flung, reach, EVERY_ATTACK, G, checkAttack, fresh, gloam, gloamSpot, ok, record, shownWarnings, startGloam, step, story, stub, tp, noChests, hurtCues, stayNight } from './kit.js';

const SK = () => CONTENT.elites.gloamwing.skills;
const hits = (log) => log.filter((d) => d.source === 'gloamwing' && d.targetId === PLAYER && !d.touch);
const say = (o) => JSON.parse(JSON.stringify(o, (_, v) => (typeof v === 'number' ? +v.toFixed(3) : v)));
const gwStory = (name, about, play, more = {}) => story('mire/gloamwing-' + name, { about, mire: true, setup() { fresh({ bubbles: false, lash: false }); }, play, ...more });
// put the held jelly at (x, z) from the moth's spot, on the ground
function put(e, x, z) { const { player, APT } = G(), P = player.position; P.x = e.brain.home.x + x; P.z = e.brain.home.z + z; P.y = APT.jungle.land.at(P.x, P.z) + 0.001; }
// `d` m from it, `a` rad round from straight ahead of it
const around = (e, d, a = 0) => { const B = e.brain, y = B.yaw + a; put(e, B.x + Math.sin(y) * d, B.z + Math.cos(y) * d); };
// play one attack to its end; each(i) runs before every frame. (A circle ends where its dive would begin)
function whole(e, each = () => {}, most = 900) {
  let was = null, n = 0;
  for (; n < most; n++) { each(n); step(1); was ||= e.state === 'windup' ? e.brain.move : null; if (was && (e.state === 'idle' || e.brain.move !== was)) break; }
  return n;
}

gwStory('sleeps-on-its-reeds', 'It sits asleep on its reeds, on the wider of the two high grounds the Barrowback left, wings shut, until you come near; then it opens them wide at you and lifts off.', () => {
  const { run } = G(), e = gloam(), T = G().APT.jungle.land.tops, turtle = run.stage.elites.find((s) => s.kind === 'barrowback').top, wide = T.every((t, i) => i === turtle || i === e.spec.top || t.wide <= T[e.spec.top].wide);
  step(30); const asleep = e.brain.move, grip = e.brain.model.pose.grip, P = gloamSpot(0, 0.5); tp(P.x, P.y, P.z); e.cool = 1e9; let open = 9; for (let i = 0; i < 180; i++) { step(1); if (e.brain.move === 'wake' && e.brain.t < 1.1) open = Math.min(open, e.brain.model.pose.flap); }
  return ok(wide && e.spec.top !== turtle && asleep === 'perch' && grip > 0.9 && open < 0.4 && e.brain.move === 'hover' && e.brain.model.pose.grip < 0.1, say({ wide, asleep, grip, open, now: e.brain.move }));
});

gwStory('every-attack-warns', "Each of its attacks shows a floor shape with a volume over it, the two filling together, builds no shader, and leaves no Warning behind.", () => {
  const out = {}, bad = [];
  for (const [name, a] of Object.entries(EVERY_ATTACK.mire.gloamwing)) { const r = out[name] = checkAttack('gloamwing', name, a); if (!(r.shown && r.filling && r.gone && r.newShaders === 0)) bad.push(name); }
  return ok(!bad.length, { bad, ...out });
});

gwStory('circles-then-dives', 'It circles you, closer each time round, and goes straight into its dive. Close in front of it, it flies its star instead, never twice running.', () => {
  const S = SK().circle, e = startGloam('circle'), B = e.brain; let first = 0, last = 9, round = 0, was = null, n = 0;
  whole(e, () => { if (B.move !== 'circle') return; const a = Math.atan2(B.x - B.px, B.z - B.pz); if (was !== null) round += Math.abs(Math.atan2(Math.sin(a - was), Math.cos(a - was))); was = a; if (B.t > 0.6 && B.t < 1.2) first = Math.max(first, B.far); last = B.far; });
  for (; n < 60 && B.move !== 'dive'; n++) step(1); const after = B.move, gap = n / 60;
  const f = startGloam(null), C = f.brain, near = (did) => { around(f, 0.25); step(1); around(f, 0.25); C.sense(0, G().player.position); C.did = did; C.flow = false; return C.pick(); };
  const picks = [near(null), near('shade')]; around(f, 0.7); C.sense(0, G().player.position); picks.push(C.pick());
  return ok(round > Math.PI * 1.5 && first > last + 0.08 && Math.abs(last - S.to) < 0.08 && after === 'dive' && gap < 0.2 && picks.join() === 'shade,circle,circle', say({ round, first, last, after, gap, picks }));
});

gwStory('dust-bursts-where-it-fell', "The dust it shakes off fills on the ground behind it and bursts once: on a patch it hits, just past its edge it doesn't, and inside its circle, standing still, you're safe.", () => {
  const S = SK().circle, out = {}, body = G().player.cfg?.radius ?? 0.02;
  for (const [name, d] of [['on', 0], ['past', S.radius + body + 0.015]]) {
    const e = startGloam('circle'), B = e.brain, log = record('damage_taken'); let p = null, most = 0;
    for (let i = 0; i < 200; i++) { step(1); most = Math.max(most, B.puffs.length); p ||= B.puffs[0]; if (p) { const out2 = Math.hypot(p.x, p.z) || 1; put(e, p.x + p.x / out2 * d, p.z + p.z / out2 * d); if (!B.puffs.includes(p)) break; } }
    out[name] = hits(log).length; out.most = most;
  }
  const e = startGloam('circle'), log = record('damage_taken'); whole(e); out.still = hits(log).length;
  return ok(out.on === 1 && out.past === 0 && out.still === 0 && out.most >= 1, say(out));
});

gwStory('a-missed-dive-dazes-it', "It dives on the spot you were on when it folded its wings. Stand still and it hits you and only tumbles; leave the circle and it hits nothing and lies dazed on the ground: hits on it then do their normal damage.", () => {
  const S = SK().dive, out = [];
  for (const dodge of [false, true]) {
    const e = startGloam('dive'), B = e.brain, log = record('damage_taken'), body = G().player.cfg?.radius ?? 0.02; let moved = false, high = 0;
    const secs = whole(e, () => { high = Math.max(high, B.model.chest.y - e.base.y); if (dodge && B.aim && !moved) { moved = true; put(e, B.aim.x + S.radius + body + 0.015, B.aim.z); } }) / 60;
    const after = B.move, hp = e.hp; step(30); const low = B.model.chest.y - e.base.y; e.damage(10); const took = hp - e.hp; let n = 30; for (; n < 400 && B.move === after; n++) step(1);
    out.push({ caught: hits(log).map((d) => d.amount), secs, high, after, low, took, down: n / 60, warnings: shownWarnings().floor.length });
  }
  return ok(out[0].caught.join() === String(S.dmg) && out[0].after === 'tumble' && !out[1].caught.length && out[1].after === 'daze' && Math.abs(out[1].down - S.daze) < 0.1 && out.every((o) => o.took === 10 && o.high > 0.28 && !o.warnings) && out[1].low < 0.05, say(out));
});

// play one shade; go(B, n) runs before every frame of it. Its burnt hits: { b: how far off a whole beat of the song, at: s into it }
function shade(opts, go = () => {}) {
  const e = startGloam('shade', opts), B = e.brain, { run } = G(), log = record('damage_taken'), out = { burns: [], fast: 0, pts: [] }; let had = 0, x = 0, z = 0;
  if (run.song) stub(run.song, 'beat', () => null);   // (the page's sound may be on: its song keeps real time, a story doesn't)
  out.secs = whole(e, () => {
    if (B.move !== 'shade') return;
    if (hits(log).length > had) { had = hits(log).length; const f = run.elites.beat % 1; out.burns.push(Math.min(f, 1 - f)); }
    if (B.t > B.when.w && B.t < B.when.end) { out.fast = Math.max(out.fast, Math.hypot(B.x - x, B.z - z) * 60); const S = SK().shade, k = Math.round((B.t - B.when.w) / B.Q / S.leg); if (!out.pts[k] && Math.abs((B.t - B.when.w) / B.Q - k * S.leg) < 0.2) out.pts[k] = [B.x - B.cx, B.z - B.cz]; }
    x = B.x; z = B.z; go(B);
  }, 1200) / 60;
  out.took = hits(log).map((d) => d.amount); out.touched = log.filter((d) => d.touch).length; out.left = shownWarnings().floor.length + shownWarnings().volume.length; return out;
}

gwStory('burns-all-but-its-shade', "Close in front, it flies its star over its ground and its dust burns on the beat of the song everywhere but in the white circle under it. Stand out in the open and it burns you, on the beat, a few times and not every beat; at the top of a jump just the same. Stand in its shade and nothing does, its own body coming down or going up over you included.", () => {
  const S = SK().shade, far = (up) => shade({ at: [0, 0.35] }, (B) => { put(B.e, B.cx * 2 - B.x, B.cz * 2 - B.z); const P = G().player.position; if (Math.hypot(B.px - B.x, B.pz - B.z) < S.radius + 0.05) put(B.e, B.x + S.radius + 0.1, B.z); P.y += up; });
  const open = far(0), jump = far(0.2), under = shade({ at: [0, 0.35] }, (B) => put(B.e, B.x, B.z)), still = shade({ at: [0, 0.35] });
  const most = Math.ceil(S.points * S.leg / S.again);
  return ok(open.took.length === most && open.took.every((d) => d === S.dmg) && jump.took.length === most && !under.took.length && !under.touched && still.took.length >= 1 && still.took.length <= most && [open, jump, still].every((o) => o.burns.every((b) => b < 0.05) && !o.left), say({ open, jump: jump.took, under: under.took, touched: under.touched, still: still.took }));
});

gwStory('a-late-jelly-keeps-to-its-shade', "Its shade is wide, slower than a new jelly swims, and waits at every point, its body turned to the way it goes next before it goes. A jelly that sees everything 0.35 s late and never does more than 0.42 m/s is never burnt, from close by, from further off or from the brink of its ground, whichever way round it flies.", () => {
  const S = SK().shade, out = [], dt = 1 / 60, late = 21;
  for (const angry of [false, true]) for (const at of [[0, 0.12], [-0.4, 0.2], [0, 0.6], [0, -0.7]]) {
    const seen = []; let me = null, most = 0, hint = 9, to = null, turned = null;
    const r = shade({ at, angry }, (B) => {
      me ||= { x: B.px, z: B.pz, vx: 0, vz: 0 }; if (B.lee) seen.push([B.x, B.z]);
      const g = seen[seen.length - 1 - late] || [me.x, me.z], dx = g[0] - me.x, dz = g[1] - me.z, d = Math.hypot(dx, dz) || 1, v = Math.min(0.42, d / 0.07), k = 1 - Math.exp(-15 * dt);
      me.vx += (dx / d * v - me.vx) * k; me.vz += (dz / d * v - me.vz) * k; me.x += me.vx * dt; me.z += me.vz * dt; most = Math.max(most, Math.hypot(me.vx, me.vz)); put(B.e, me.x, me.z);
      // how long before each leg sets off its body points along it
      const b = (B.t - B.when.w) / B.Q, n = Math.floor((b + S.lean - S.hang) / S.leg); if (n < 1 || n >= S.points) return;
      if (to !== n) { to = n; turned = null; const p = { ...B.point(S, n) }, q = B.point(S, n + 1); to = n; me.way = Math.atan2(q.x - p.x, q.z - p.z); }
      const off = Math.abs(Math.atan2(Math.sin(B.yaw - me.way), Math.cos(B.yaw - me.way))); if (off < 0.5 && turned === null) { turned = b; hint = Math.min(hint, (n * S.leg + S.hang - b) * B.Q); }
    });
    out.push({ at: at.join(), angry, hits: r.took.length + r.touched, fast: r.fast, most, hint, pts: r.pts });
  }
  const way = (o) => Math.sign(o.pts[0][0] * o.pts[1][1] - o.pts[0][1] * o.pts[1][0]);
  return ok(out.every((o) => o.pts.length > 5 && !o.hits && o.most <= 0.4201 && o.fast < 0.36 && o.hint > 0.25) && out.every((o) => way(o) === (o.angry ? -1 : 1) * way(out[0])), say(out.map(({ pts, ...o }) => ({ ...o, way: pts.length && way({ pts }) }))));
});

gwStory('its-shade-goes-when-you-leave', "Leave its ground, or beat it, in the middle of its shade and the burning stops: no Warning, no white circle, and nothing more burns you.", () => {
  const out = [];
  for (const how of ['left', 'beaten']) {
    const e = startGloam('shade', { at: [0, 0.35] }), B = e.brain; step(300, () => B.move === 'shade' && B.t > B.when.w + 1); const was = shownWarnings().floor.length, log = record('damage_taken');
    if (how === 'left') { const P = gloamSpot(0, 2.4); tp(P.x, P.y, P.z); } else e.damage(1e6); step(90); const w = shownWarnings(); out.push({ how, was, left: w.floor.length + w.volume.length, hits: hits(log).length, move: B.move, held: !!(B.pall || B.lee) });
  }
  return ok(out.every((o) => o.was === 2 && !o.left && !o.hits && !o.held && o.move !== 'shade'), out);
});

gwStory('you-can-swim-out-of-it', "A new jelly, swimming at its own pace a moment after each Warning stops following it, gets out of the dive, torn or not.", () => {
  const S = SK(), pace = G().player.cfg?.walkSpeed ?? 0.42, out = {}, body = G().player.cfg?.radius ?? 0.02;
  for (const angry of [false, true]) { const atk = 'dive';
    const e = startGloam(atk, { at: [0, 0.3], angry }), B = e.brain, log = record('damage_taken'); let from = null, n = 0;
    whole(e, () => { if (B.move !== atk) return; const go = !!B.aim; if (!go) { from = null; n = 0; return; } from ||= { x: B.px, z: B.pz, a: 1.2 }; if (B.when && B.t < B.when.h + 0.03) { n++; const d = Math.max(0, n / 60 - 0.08) * pace; put(e, from.x + Math.sin(from.a) * d, from.z + Math.cos(from.a) * d); } });
    out[atk + (angry ? ' torn' : '')] = hits(log).length;
  }
  return ok(Object.values(out).every((h) => h === 0), { pace, body, ...out });
});

gwStory('angry-its-wings-tear', 'Under 65% Health its wings tear along their edges; it circles faster and closer, and dives three times before it rests.', () => {
  const S = SK(), e = startGloam(null), B = e.brain; e.hp = e.maxHp * 0.6; let torn = false; step(60 * 4, () => (torn ||= B.move === 'torn') && B.move !== 'torn'); const fray = B.fray;
  const f = startGloam('circle', { angry: true }), secs = whole(f) / 60; const g = startGloam('dive', { angry: true }); let dives = 0, was = 9; whole(g, () => { if (g.brain.move === 'dive' && g.brain.t < was) dives++; was = g.brain.t; });
  return ok(torn && fray > 0.9 && Math.abs(secs - S.circle.angrySecs) < 0.1 && dives === S.dive.angryDives, say({ torn, fray, secs, dives }));
});

gwStory('its-ground-has-an-edge', "At the brink of its high ground no Warning hangs down the side, it flies on level, and it comes down on top: and you, standing there, are still hit.", () => {
  const J = G().APT.jungle, L = J.land, out = [], e0 = startGloam(null), H = e0.brain.home, gy = (x, z) => L.at(H.x + x, H.z + z) - H.y, brinks = [];
  for (let i = 0; i < 48; i++) { const a = i / 48 * Math.PI * 2, s = Math.sin(a), c = Math.cos(a); for (let r = 0.4; r < 0.95; r += 0.01) if (gy(s * (r + 0.05), c * (r + 0.05)) < gy(s * r, c * r) - 0.06) { brinks.push([s * (r - 0.02), c * (r - 0.02), Math.hypot(s, c) * r]); break; } }
  const drop = (w) => { const p = w.position, r = w.scale.x; let lo = 9, hi = -9; for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2, y = L.at(p.x + Math.sin(a) * r, p.z + Math.cos(a) * r); lo = Math.min(lo, y); hi = Math.max(hi, y); } return hi - lo; };
  for (const b of [brinks[0], brinks[brinks.length >> 1], brinks[brinks.length - 1]]) for (const atk of ['circle', 'dive']) {
    const e = startGloam(null), B = e.brain, log = record('damage_taken'); put(e, b[0], b[1]); step(60); put(e, b[0], b[1]); B.force = atk; e.cool = 0; let worst = 0, low = 9, wait = 0; for (; wait < 60 && e.state === 'idle'; wait++) step(1);
    whole(e, () => { for (const w of shownWarnings().floor) worst = Math.max(worst, drop(w)); low = Math.min(low, B.model.chest.y - H.y); }); step(20); for (const w of shownWarnings().floor) worst = Math.max(worst, drop(w));
    out.push({ atk, wait, worst, low, hit: hits(log).length, warned: worst > 0 });
  }
  return ok(brinks.length > 0 && out.every((o) => o.worst < 0.12 && o.low > -0.08 && o.wait < 5 && (o.atk === 'circle' || o.hit === 1)), say({ brinks: brinks.length, out }));
});

// the shortest Range a jelly starts with, in m (content/jellies.kdl): what it must always come back into
gwStory('every-jelly-can-reach-it', "It hangs, circles and lies where even a jelly with a 30 cm Range can hit it, and over a jelly in its shade: all but the top of its dive.", () => {
  const e = startGloam(null), B = e.brain, body = e.model.r ?? 0.13, seen = {}; let n = 0;
  const look = () => { const P = G().player.position, h = e.base.y + e.model.hitAt.y - P.y - 0.03, d = Math.hypot(B.far, h) - body, s = seen[B.move] ||= { in: 0, all: 0 }; s.all++; if (d < 0.3) s.in++; };
  for (; n < 90; n++) { step(1); look(); } B.force = 'circle'; e.cool = 0; for (n = 0; n < 60 * 14; n++) { step(1); look(); if (n > 300 && B.aim) around(e, 0.3, 1.5); }
  const f = startGloam('shade'); seen.shade = { in: 0, all: 0 }; whole(f, () => { const C = f.brain; if (C.move !== 'shade' || C.t < C.when.w) return; put(f, C.x + 0.15, C.z); const h = f.base.y + f.model.hitAt.y - G().player.position.y - 0.03; seen.shade.all++; if (Math.hypot(0.15, h) - body < 0.3) seen.shade.in++; });
  const share = Object.fromEntries(Object.entries(seen).map(([k, s]) => [k, s.in / s.all]));
  return ok(share.hover > 0.9 && share.circle > 0.7 && share.shade > 0.99, say(share));
});

gwStory('real-bubbles-reach-it', "A new jelly's own Bubbles hit it as it hangs in the air, and as it flies round, though it's quicker than they are.", () => {
  const e = startGloam(null, { at: [0, 0.4], bubbles: true }), hp = e.hp; step(60 * 4); const hanging = hp - e.hp;
  const f = startGloam('circle', { at: [0, 0.4], bubbles: true }), was = f.hp; whole(f); const circling = was - f.hp, each = G().run.stats.bubbleDamage;
  return ok(hanging >= each * 4 && circling >= each * 2, { hanging, circling, each });
});

function healed(at = [0, 0.5]) { const e = startGloam(null, { at }); e.damage(1e6); step(60 * 12, () => e.brain.healed && e.brain.move !== 'heal'); noChests(); return e; }

gwStory('beaten-it-heals', "Beaten, it isn't broken: it flutters down, the violet drains out of its wings and their tears close, it shakes itself clean, flies up again and hurts nobody.", () => {
  const { run } = G(), e = startGloam(null, { angry: true }), B = e.brain, log = record('damage_taken');
  e.damage(1e6); step(90); const lying = B.move, sick = B.sick, low = B.model.chest.y - e.base.y; step(60 * 9, () => B.move !== 'heal');
  return ok(lying === 'heal' && sick > 0.5 && low < 0.06 && B.sick === 0 && B.fray === 0 && B.model.rage === 0 && !hits(log).length && !run.elites.alive.includes(e), say({ lying, sick, low, now: B.sick, fray: B.fray, move: B.move }));
});

gwStory('well-it-never-does-the-same-thing-twice', 'Well again, it flies about its high ground and does something else wherever it comes down: never either of the last two things. It keeps to its ground, never goes into it, and hurts nobody.', () => {
  const J = G().APT.jungle, e = healed(), B = e.brain, away = gloamSpot(0, 1.7), log = record('damage_taken'), did = [], bad = []; tp(away.x, away.y, away.z); let was = B.move, out = 0, broken = 0;
  // 150 s of it, and on (to 450 s) until it has shown enough: it rolls what comes next, so now and then that takes longer
  const enough = () => new Set(did.filter((d) => d !== 'greet')).size >= 5;
  for (let k = 0; k < 60 * 150 || k < 60 * 450 && !enough(); k++) {
    stayNight(); step(1); const m = B.move; if (m !== was && !['wander', 'home', 'alight'].includes(m)) did.push(m); was = m;
    if (Math.hypot(B.x, B.z) > 1.15) out++; const c = B.model.chest; if (!Number.isFinite(c.x + c.y + c.z) || c.y < J.land.at(c.x, c.z) + 0.015) broken++;
  }
  const acts = did.filter((d) => d !== 'greet'); acts.forEach((d, i) => { if (acts.slice(Math.max(0, i - 2), i).includes(d)) bad.push('again: ' + d); });
  return ok(!bad.length && enough() && !out && !broken && !hits(log).length, say({ bad, did, out, broken }));
});

gwStory('well-it-goes-round-you-once', "Come up to it after a while away and it flies once round you, looking at you, without coming through you.", () => {
  const e = healed(), B = e.brain; let met = null, near = 9; const far = gloamSpot(0, 1.7); tp(far.x, far.y, far.z); step(60 * 6);
  for (let k = 0; k < 60 * 40 && met === null; k++) { const a = Math.atan2(B.px - B.x, B.pz - B.z); put(e, B.x + Math.sin(a) * 0.35, B.z + Math.cos(a) * 0.35); step(1); if (B.move === 'greet') met = k / 60; }
  for (let k = 0; k < 260 && B.move === 'greet'; k++) { step(1); if (B.t > 0.8) near = Math.min(near, B.far); }
  return ok(met !== null && near > 0.15, say({ met, near }));
});

gwStory('well-it-turns-back-at-the-rim', 'Greet it from the rim of its high ground, on any side: where the way round you would leave its ground it turns back, a few times at most, or hangs facing you for a second if no way is open and flies on, and never slides through you.', () => {
  const out = [], turns = []; let secs = 0;
  for (const [a, r] of [[0, 0.75], [Math.PI / 4, 0.75], [Math.PI / 2, 0.75], [Math.PI * 0.75, 0.45], [Math.PI * 1.25, 0.45], [Math.PI * 1.75, 0.45], [0, 0.95]]) {   // (the last boxes it in)
    const e = healed(), B = e.brain, x = Math.sin(a) * r, z = Math.cos(a) * r; put(e, x + Math.sin(a) * 0.35, z + Math.cos(a) * 0.35); step(1);
    B.x = x; B.z = z; B.vx = B.vz = 0; B.life.begin('greet'); let near = 9, n = 0, way = B.life.act.round; secs = 0; for (let k = 0; k < 260 && B.move === 'greet'; k++) { step(1); secs += 1 / 60; if (B.move === 'greet' && B.life.act.round !== way) { way = -way; n++; } if (B.t > 0.8) near = Math.min(near, B.far); } out.push(+near.toFixed(3)); turns.push(n);
  }
  return ok(out.every((n) => n > 0.15 && n < 9) && turns.every((n) => n < 11) && secs > 0.9 && secs < 1.3, say({ near: out, turns, boxedIn: secs }));
});

gwStory('it-gives-up-when-you-leave', 'Swim off its high ground in the middle of an attack and it stops: its Warnings go, and it flies back to its reeds and folds up on them.', () => {
  const e = startGloam('circle'); step(60); const shown = shownWarnings().floor.length, P = gloamSpot(0, 2.4); tp(P.x, P.y, P.z); step(60); const w = shownWarnings(); step(60 * 10); const H = e.brain.model.perches[0];
  return ok(shown >= 1 && !w.floor.length && !w.volume.length && e.state === 'idle' && e.brain.move === 'perch' && Math.hypot(e.brain.x - H.x, e.brain.z - H.z) < 0.01, say({ shown, left: w.floor.length, move: e.brain.move }));
});

gwStory('cries-out-when-hit', "It cries out when a hit lands, at 60 and at 30 frames a second and in a second fight, but under a hit every few frames at most about twice a second, never one long noise.", () => {
  const r = hurtCues(startGloam, 'gloamHurt'); return ok(r.good, r);
});

gwStory('its-sounds-are-recordings', 'Every sound role in its pack plays a real recording when its cue is called, and its fight plays its flap, open, dust, puff, rise, dive and landing, and its wings coming down as its dust catches.', async () => {
  unlockAudio(); const loaded = await loadPack('elite-gloamwing'), packs = await (await fetch('/assets/audio/packs.json')).json(), wait = (ms) => new Promise((r) => setTimeout(r, ms));
  await wait(1500); const missing = [];
  for (const [role, r] of Object.entries(packs['elite-gloamwing'].roles)) { freeVoices(); const log = cueLog(() => 0); sfx[r.cue[0]](...r.cue.slice(1)); cueLog(null); if (!log.some((c) => c.cue === role && c.recorded)) missing.push(role); await wait(350); }
  const log = cueLog(() => 0);
  whole(startGloam('circle', { at: [0, 0.4] })); whole(startGloam('dive', { at: [0, 0.4] })); whole(startGloam('shade', { at: [0, 0.28] }));
  cueLog(null); const seen = new Set(log.map((c) => c.cue)), want = ['gloamFlap', 'gloamOpen', 'gloamDust', 'gloamPuff', 'gloamRise', 'gloamDive', 'gloamLand', 'gloamClap'].filter((c) => !seen.has(c));
  return ok(loaded && !missing.length && !want.length, { loaded, missing, want, seen: [...seen] });
});

gwStory('its-shadow-is-a-moths', "While it flies its star the floor is not painted over: its Warnings are little more than outlines, and on the clear ground under it lies its own shadow, going where it goes, turned as it is turned, its wings opening and closing as its wings beat. The dust round it catches by degrees until all of it burns, flares on every beat, and burns no further down than it can hurt you. All of it goes with the white circle.", () => {
  const e = startGloam('shade', { at: [0, 0.35] }), B = e.brain, F = B.shadeFx, before = F.mesh.visible; let off = 0, turned = 0, seen = 0, fill = 0, lit = 0, flares = 0, was = 0, cut = true; const wide = [];
  whole(e, () => { if (B.move !== 'shade' || !B.lee || B.t > B.when.end) return; const U = F.uniforms, m = U.uMoth.value, l = U.uLit.value; seen += F.mesh.visible ? 1 : -1e9; off = Math.max(off, Math.hypot(m.x - B.home.x - B.x, m.y - B.home.z - B.z)); turned = Math.max(turned, Math.abs(Math.sin(B.yaw) - l.x)); if (B.t > B.when.w) { wide.push(m.w); lit = Math.max(lit, 1 - l.z); } flares += l.w > 0.8 && was <= 0.8; was = l.w; cut &&= U.uCut.value === SK().shade.cut; for (const q of [B.pall[0], B.lee[0]]) { const v = q.material.uniforms.uPlain.value; fill = Math.max(fill, v.y + v.z); } });
  return ok(!before && seen > 60 && !F.mesh.visible && off < 0.02 && turned < 0.1 && Math.max(...wide) - Math.min(...wide) > 0.1 && fill < 0.03 && lit < 0.01 && flares > 10 && cut, say({ lit, flares, cut, before, seen, after: F.mesh.visible, off, turned, wide: [Math.min(...wide), Math.max(...wide)], fill }));
});

gwStory('lands-hard', "When a dive misses, its body hits first, then its wings: still up as it lands, they slap down flat on the ground an eighth of a second later, bounce, and lie still on top of the moss, never under it. Its body throws up a ring of dust, and so does each wing.", () => {
  const e = startGloam('dive'), B = e.brain, tips = [], look = () => tips.push([B.t, Math.max(...B.model.tips.map((T) => T.y - B.jungle.land.at(T.x, T.z)))]); whole(e, () => { if (B.aim) put(e, B.aim.x + SK().dive.radius + 0.06, B.aim.z); }); const after = B.move, thrown = G().APT.jungle.spray.thrown; look(); let under = 1, dust = 0;
  step(36, () => { look(); const p = B.model.wings.geometry.attributes.position.array; if (B.t > 0.05 && B.t < 0.3) for (let i = 0; i < p.length; i += 3) under = Math.min(under, p[i + 1] - B.jungle.land.at(p[i], p[i + 2])); if (!dust && B.t > 0.2) dust = B.model.tips.map((T) => flung(thrown).filter((q) => q.kind === PUFF && Math.hypot(q.x0 - T.x, q.z0 - T.z) < 0.12).length); return false; });
  const at = (a, b, f) => f(...tips.filter(([t]) => t >= a && t <= b).map(([, y]) => y)), up = at(0, 0.04, Math.max), slap = at(0.05, 0.14, Math.min), bounce = at(0.14, 0.28, Math.max), still = at(0.45, 0.6, Math.max);
  return ok(after === 'daze' && up > 0.1 && slap < 0.045 && bounce > slap + 0.03 && still < 0.07 && under > 0.01 && dust.every((n) => n >= 5), say({ under, dust, after, up, slap, bounce, still }));
});

gwStory('it-is-cheap-to-draw', 'A whole fight and its healing build no shader, it is three draws and one more while it flies its star, and its wings, tails and head stay on its body whatever it does.', () => {
  const { APT } = G(), e = startGloam(null, { at: [0, 0.4] }), M = e.brain.model; G().GAME.render(); const built = APT.renderer.info.programs.length; let far = 0, bad = 0;
  const look = () => { for (const p of [M.eyes, ...M.tips, ...M.tails]) { const l = Math.hypot(p.x - M.chest.x, p.y - M.chest.y, p.z - M.chest.z); if (!Number.isFinite(l)) bad++; else far = Math.max(far, l); } };
  e.cool = 0; for (let k = 0; k < 60 * 16; k++) { step(1); if (k % 5 === 0) look(); if (k % 240 === 0) G().GAME.render(); }
  e.damage(1e6); for (let k = 0; k < 60 * 12; k++) { step(1); if (k % 5 === 0) look(); } G().GAME.render(); let tris = 0; for (const m of M.holder.children) tris += m.geometry.index.count / 3;
  return ok(!bad && far < 0.42 && APT.renderer.info.programs.length === built && M.holder.children.length === 4 && !e.brain.shadeFx.mesh.visible && tris < 12500, say({ bad, far, built, now: APT.renderer.info.programs.length, tris }));
});

gwStory('dust-is-thick-while-it-hurts', "Scales drift down onto a patch of its dust all the while it fills. It bursts in a cloud over the whole patch, not past it, that is gone in under a second; the scales come down slower.", () => {
  const S = SK().circle, e = startGloam('circle'), B = e.brain, J = G().APT.jungle; let p = null, n = 0, falling = 0, got = null;
  step(900, () => { p ||= B.puffs[0]; if (!p) return false; if (B.puffs.includes(p)) { falling = flung(n0(p)).filter((q) => q.kind === FLAKE && Math.hypot(q.x - B.home.x - p.x, q.z - B.home.z - p.z) < S.radius).length; n = J.spray.thrown; return false; } got = flung(n).filter((q) => Math.hypot(q.x - B.home.x - p.x, q.z - B.home.z - p.z) < S.radius * 1.0001 && Math.hypot(q.x0 - q.x, q.z0 - q.z) > 1e-4); return true; });
  function n0(q) { return q.from ??= J.spray.thrown; }
  const cloud = got.filter((q) => q.kind === PUFF), flakes = got.filter((q) => q.kind === FLAKE), far = Math.max(...cloud.map((q) => reach(q, B.home.x + p.x, B.home.z + p.z))) / S.radius; G().GAME.render(); const built = builds('spray');
  return ok(built && falling > 20 && cloud.length >= 8 && flakes.length >= 30 && far > 0.7 && far <= 1.0001, say({ built, falling, cloud: cloud.length, flakes: flakes.length, far }));
});
