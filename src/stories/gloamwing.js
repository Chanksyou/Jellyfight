// Stories: the Gloamwing (src/gloamwing.js, src/gloamwing-model.js, src/gloamwing-life.js), the Sourmere's moth, on bog
// number 7. Shared helpers are in ./kit.js; src/stories.js imports this file in order.

import { PLAYER } from '../events.js';
import { sfx, unlock as unlockAudio, loadPack, cueLog, freeVoices } from '../sfx.js';
import { CONTENT } from '../content.js';
import { FLAKE, PUFF } from '../spray.js';
import { builds, flung, reach, EVERY_ATTACK, G, checkAttack, fresh, gloam, gloamSpot, ok, record, shownWarnings, startGloam, step, story, tp, noChests, hurtCues, stayNight } from './kit.js';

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

gwStory('circles-then-dives', 'It circles you, closer each time round, and goes straight into its dive. Close in front of it, it claps instead, never twice running.', () => {
  const S = SK().circle, e = startGloam('circle'), B = e.brain; let first = 0, last = 9, round = 0, was = null, n = 0;
  whole(e, () => { if (B.move !== 'circle') return; const a = Math.atan2(B.x - B.px, B.z - B.pz); if (was !== null) round += Math.abs(Math.atan2(Math.sin(a - was), Math.cos(a - was))); was = a; if (B.t > 0.6 && B.t < 1.2) first = Math.max(first, B.far); last = B.far; });
  for (; n < 60 && B.move !== 'dive'; n++) step(1); const after = B.move, gap = n / 60;
  const f = startGloam(null), C = f.brain, near = (did) => { around(f, 0.25); step(1); around(f, 0.25); C.sense(0, G().player.position); C.did = did; C.flow = false; return C.pick(); };
  const picks = [near(null), near('clap')]; around(f, 0.7); C.sense(0, G().player.position); picks.push(C.pick());
  return ok(round > Math.PI * 1.5 && first > last + 0.08 && Math.abs(last - S.to) < 0.08 && after === 'dive' && gap < 0.2 && picks.join() === 'clap,circle,circle', say({ round, first, last, after, gap, picks }));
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

gwStory('clap-hits-the-half-in-front', "Close in front it rears up and claps a gust over the half circle before it: in it, it hits; behind the moth, or just past its edge, it doesn't.", () => {
  const S = SK().clap, out = {}, body = G().player.cfg?.radius ?? 0.02;
  for (const [name, d, a] of [['front', 0.24, 0], ['side', 0.24, 1.2], ['behind', 0.15, Math.PI], ['past', S.radius + body + 0.015, 0]]) {
    const e = startGloam('clap', { at: [0, 0.3] }), log = record('damage_taken');
    whole(e, () => { if (e.brain.move === 'clap' && e.brain.t > S.windup * S.lock + 0.02) around(e, d, a); }); out[name] = hits(log).length;
  }
  return ok(out.front === 1 && out.side === 1 && !out.behind && !out.past, out);
});

gwStory('you-can-swim-out-of-it', "A new jelly, swimming at its own pace a moment after each Warning stops following it, gets out of the dive, torn or not, and out of the clap.", () => {
  const S = SK(), pace = G().player.cfg?.walkSpeed ?? 0.42, out = {}, body = G().player.cfg?.radius ?? 0.02;
  for (const angry of [false, true]) for (const atk of ['dive', 'clap']) {
    const e = startGloam(atk, { at: [0, 0.3], angry }), B = e.brain, log = record('damage_taken'); let from = null, n = 0;
    whole(e, () => { if (B.move !== atk) return; const go = atk === 'dive' ? !!B.aim : B.t > 0.12; if (!go) { from = null; n = 0; return; } from ||= { x: B.px, z: B.pz, a: atk === 'dive' ? 1.2 : Math.atan2(B.px - B.x, B.pz - B.z) }; if (B.when && B.t < B.when.h + 0.03) { n++; const d = Math.max(0, n / 60 - 0.08) * pace; put(e, from.x + Math.sin(from.a) * d, from.z + Math.cos(from.a) * d); } });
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
gwStory('every-jelly-can-reach-it', "It hangs, circles and lies where even a jelly with a 30 cm Range can hit it: all but the top of its dive.", () => {
  const e = startGloam(null), B = e.brain, body = e.model.r ?? 0.13, seen = {}; let n = 0;
  const look = () => { const P = G().player.position, h = e.base.y + e.model.hitAt.y - P.y - 0.03, d = Math.hypot(B.far, h) - body, s = seen[B.move] ||= { in: 0, all: 0 }; s.all++; if (d < 0.3) s.in++; };
  for (; n < 90; n++) { step(1); look(); } B.force = 'circle'; e.cool = 0; for (n = 0; n < 60 * 14; n++) { step(1); look(); if (n > 300 && B.aim) around(e, 0.3, 1.5); }
  const share = Object.fromEntries(Object.entries(seen).map(([k, s]) => [k, s.in / s.all]));
  return ok(share.hover > 0.9 && share.circle > 0.7, say(share));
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

gwStory('its-sounds-are-recordings', 'Every sound role in its pack plays a real recording when its cue is called, and its fight plays its flap, open, dust, puff, rise, dive, landing and clap.', async () => {
  unlockAudio(); const loaded = await loadPack('elite-gloamwing'), packs = await (await fetch('/assets/audio/packs.json')).json(), wait = (ms) => new Promise((r) => setTimeout(r, ms));
  await wait(1500); const missing = [];
  for (const [role, r] of Object.entries(packs['elite-gloamwing'].roles)) { freeVoices(); const log = cueLog(() => 0); sfx[r.cue[0]](...r.cue.slice(1)); cueLog(null); if (!log.some((c) => c.cue === role && c.recorded)) missing.push(role); await wait(350); }
  const log = cueLog(() => 0);
  whole(startGloam('circle', { at: [0, 0.4] })); whole(startGloam('dive', { at: [0, 0.4] })); whole(startGloam('clap', { at: [0, 0.28] }));
  cueLog(null); const seen = new Set(log.map((c) => c.cue)), want = ['gloamFlap', 'gloamOpen', 'gloamDust', 'gloamPuff', 'gloamRise', 'gloamDive', 'gloamLand', 'gloamClap'].filter((c) => !seen.has(c));
  return ok(loaded && !missing.length && !want.length, { loaded, missing, want, seen: [...seen] });
});

gwStory('it-is-cheap-to-draw', 'A whole fight and its healing build no shader, it is three draws, and its wings, tails and head stay on its body whatever it does.', () => {
  const { APT } = G(), e = startGloam(null, { at: [0, 0.4] }), M = e.brain.model; G().GAME.render(); const built = APT.renderer.info.programs.length; let far = 0, bad = 0;
  const look = () => { for (const p of [M.eyes, ...M.tips, ...M.tails]) { const l = Math.hypot(p.x - M.chest.x, p.y - M.chest.y, p.z - M.chest.z); if (!Number.isFinite(l)) bad++; else far = Math.max(far, l); } };
  e.cool = 0; for (let k = 0; k < 60 * 16; k++) { step(1); if (k % 5 === 0) look(); if (k % 240 === 0) G().GAME.render(); }
  e.damage(1e6); for (let k = 0; k < 60 * 12; k++) { step(1); if (k % 5 === 0) look(); } G().GAME.render(); let tris = 0; for (const m of M.holder.children) tris += m.geometry.index.count / 3;
  return ok(!bad && far < 0.42 && APT.renderer.info.programs.length === built && M.holder.children.length === 3 && tris < 9500, say({ bad, far, built, now: APT.renderer.info.programs.length, tris }));
});

gwStory('dust-is-thick-while-it-hurts', "Scales drift down onto a patch of its dust all the while it fills. It bursts in a cloud over the whole patch, not past it, that is gone in under a second; the scales come down slower.", () => {
  const S = SK().circle, e = startGloam('circle'), B = e.brain, J = G().APT.jungle; let p = null, n = 0, falling = 0, got = null;
  step(900, () => { p ||= B.puffs[0]; if (!p) return false; if (B.puffs.includes(p)) { falling = flung(n0(p)).filter((q) => q.kind === FLAKE && Math.hypot(q.x - B.home.x - p.x, q.z - B.home.z - p.z) < S.radius).length; n = J.spray.thrown; return false; } got = flung(n).filter((q) => Math.hypot(q.x - B.home.x - p.x, q.z - B.home.z - p.z) < S.radius * 1.0001 && Math.hypot(q.x0 - q.x, q.z0 - q.z) > 1e-4); return true; });
  function n0(q) { return q.from ??= J.spray.thrown; }
  const cloud = got.filter((q) => q.kind === PUFF), flakes = got.filter((q) => q.kind === FLAKE), far = Math.max(...cloud.map((q) => reach(q, B.home.x + p.x, B.home.z + p.z))) / S.radius; G().GAME.render(); const built = builds('spray');
  return ok(built && falling > 20 && cloud.length >= 8 && flakes.length >= 30 && far > 0.7 && far <= 1.0001, say({ built, falling, cloud: cloud.length, flakes: flakes.length, far }));
});
