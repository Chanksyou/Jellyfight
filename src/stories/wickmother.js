// Stories: the Wickmother (src/wickmother.js, src/wickmother-model.js, src/wickmother-life.js), the Sourmere's second
// Elite, on bog number 7. Shared helpers are in ./kit.js; src/stories.js imports this file in order.

import { PLAYER } from '../events.js';
import { CONTENT } from '../content.js';
import { sfx, unlock as unlockAudio, loadPack, cueLog, freeVoices } from '../sfx.js';
import { EVERY_ATTACK, G, checkAttack, fresh, ok, record, shownWarnings, startWick, step, story, tp, wick, wickSpot, noChests, hurtCues, stayNight } from './kit.js';

const SK = () => CONTENT.elites.wickmother.skills;
const hits = (log) => log.filter((d) => d.source === 'wickmother' && d.targetId === PLAYER && !d.touch);
const say = (o) => JSON.parse(JSON.stringify(o, (_, v) => (typeof v === 'number' ? +v.toFixed(3) : v)));
const wmStory = (name, about, play, more = {}) => story('mire/wickmother-' + name, { about, mire: true, setup() { fresh({ bubbles: false, lash: false }); }, play, ...more });
// put the held jelly at (x, z) from her spot; or `d` m from her shoulders, `a` rad round from straight ahead of her
function put(e, x, z) { const P = G().player.position, B = e.brain; P.x = B.home.x + x; P.z = B.home.z + z; P.y = G().APT.jungle.land.at(P.x, P.z) + 0.001; }
function around(e, d, a = 0) { const B = e.brain, y = B.yaw + a; put(e, B.x + Math.sin(y) * d, B.z + Math.cos(y) * d); }
// play one attack to its end (being spent included); each(i) runs before every frame
function whole(e, each = () => {}, most = 900) {
  let began = false, n = 0;
  for (; n < most; n++) { each(n); step(1); began ||= e.state === 'windup'; if (began && e.state === 'idle' && e.brain.move !== 'spent') break; }
  e.cool = 1e9;
  return n;
}

wmStory('sleeps-on-her-own-high-ground', "She has a high ground of the bog to herself: curled up asleep on it, her flames low, until you come up onto it. Then her flames rise and she uncurls and lifts her head.", () => {
  fresh({ bubbles: false, lash: false });
  const { run } = G(), e = wick(), M = e.brain.model, C = M.chain, bend = () => Math.abs(C[19].a - C[0].a); step(30); const asleep = e.brain.move, curled = bend(), low = M.uniforms.uLit.value;
  const P = wickSpot(0, 0.35); tp(P.x, P.y, P.z); step(200);
  return ok(run.stage.elites.filter((o) => o.top === e.spec.top).length === 1 && asleep === 'asleep' && curled > 2 && bend() < curled * 0.7 && M.uniforms.uLit.value > low * 1.5 && e.brain.met, say({ asleep, curled, now: bend(), low, lit: M.uniforms.uLit.value }));
});

wmStory('every-attack-warns', "Each of her attacks shows a floor shape with a volume over it, the two filling together, builds no shader, and leaves no Warning behind.", () => {
  const out = {}, bad = [];
  for (const [name, a] of Object.entries(EVERY_ATTACK.mire.wickmother)) { const r = out[name] = checkAttack('wickmother', name, a); if (!(r.shown && r.filling && r.gone && r.newShaders === 0)) bad.push(name); }
  return ok(!bad.length, { bad, ...out });
});

wmStory('picks-by-where-you-are', 'Close in front she breathes fire; further off she tosses a flame; anywhere else she runs a line of gas past you, never the breath or the toss twice running; and every third attack is her vigil, wherever you are.', () => {
  const e = startWick(null), B = e.brain, out = [];
  for (const [d, a] of [[0.3, 0], [0.3, 0], [0.3, Math.PI], [0.7, 0], [0.7, 0], [0.48, 1.5]]) { around(e, d, a); step(1); B.count = 0; out.push(B.pick()); }
  around(e, 0.3); step(1); B.count = 2; out.push(B.pick());
  return ok(out.join() === 'breath,wick,wick,toss,wick,wick,vigil', { out });
});

wmStory('what-she-has-walked-burns', 'She runs past you laying a line of gas, licks a flame, and the line goes up. Stand still and it catches you; swim off and it does not. It burns just what its Warning covered: a jelly touching its edge or either end is caught, one just past the edge or 5 cm past an end is not.', () => {
  const S = SK().wick, still = startWick('wick', { at: [0, 0.35] }), a = record('damage_taken'); whole(still);
  const stood = hits(a).map((d) => d.amount), off = startWick('wick', { at: [0, 0.35] }), b = record('damage_taken'), left = {};
  whole(off, () => { const B = off.brain; if (B.move === 'wick' && B.t > B.when.w) put(off, -1.1, -1.1); });
  for (const [name, past] of [['edge', -0.012], ['past', 0.012]]) {   // beside the middle of the line, on the side away from her: its half width, the jelly's own, and a little
    const e = startWick('wick', { at: [0, 0.35] }), B = e.brain, log = record('damage_taken'), r = G().player.cfg?.radius ?? 0.0306; let at = null;
    whole(e, () => {
      if (B.move !== 'wick' || B.t < B.when.h - 0.05) return;
      if (!at) { const T = B.trail.map((t) => ({ x: t.mx, z: t.mz })), i = Math.floor(B.laid * 0.3), p = T[i], q = T[i + 1], d = Math.hypot(q.x - p.x, q.z - p.z), k = S.width / 2 + r + past; at = [1, -1].map((s) => [(p.x + q.x) / 2 - (q.z - p.z) / d * k * s, (p.z + q.z) / 2 + (q.x - p.x) / d * k * s]).sort((m, n) => Math.min(...T.slice(0, B.laid).map((t) => -Math.hypot(t.x - m[0], t.z - m[1]))) - Math.min(...T.slice(0, B.laid).map((t) => -Math.hypot(t.x - n[0], t.z - n[1]))))[0]; }
      put(e, ...at);
    });
    left[name] = hits(log).length;
  }
  for (const [name, last, gap] of [['startIn', 0, -0.012], ['startPast', 0, 0.05], ['endIn', 1, -0.012], ['endPast', 1, 0.05]]) {   // straight on from each of its two ends
    const e = startWick('wick', { at: [0, 0.35] }), B = e.brain, log = record('damage_taken'), r = G().player.cfg?.radius ?? 0.0306; let at = null;
    whole(e, () => {
      if (B.move !== 'wick' || B.t < B.when.h - 0.05) return;
      if (!at) { const p = B.trail[last ? B.laid - 1 : 0], q = B.trail[last ? B.laid - 5 : 4], d = Math.hypot(p.mx - q.mx, p.mz - q.mz); at = [p.mx + (p.mx - q.mx) / d * (r + gap), p.mz + (p.mz - q.mz) / d * (r + gap)]; }
      put(e, ...at);
    });
    left[name] = hits(log).length;
  }
  return ok(stood.length === 1 && stood[0] === S.dmg && !hits(b).length && left.edge === 1 && left.past === 0 && left.startIn === 1 && left.startPast === 0 && left.endIn === 1 && left.endPast === 0, say({ stood, swam: hits(b).length, ...left }));
});

wmStory('breath-burns-in-front-only', "Her breath burns the cone before her: in front of her it hits, and behind her it doesn't.", () => {
  const S = SK().breath, e = startWick('breath', { at: [0, 0.35] }), a = record('damage_taken'); whole(e);
  const f = startWick('breath', { at: [0, 0.35] }), b = record('damage_taken'); whole(f, () => { if (f.brain.move === 'breath' && f.brain.t > S.windup * S.lock) around(f, 0.3, 2.4); });
  return ok(hits(a).length === 1 && hits(a)[0].amount === S.dmg && !hits(b).length, say({ stood: hits(a).map((d) => d.amount), behind: hits(b).length }));
});

wmStory('toss-lands-where-you-were', 'Her tail takes a flame from an egg and flings it where you are while its circle follows you: stand still and it hits, keep swimming and it misses. The egg grows its flame back. Angry, she tosses three.', () => {
  const S = SK().toss, still = startWick('toss', { at: [0, 0.75] }), a = record('damage_taken'); let least = 9; whole(still, () => { least = Math.min(least, ...still.brain.model.eggs.map((g) => g.out)); });
  const stood = hits(a).length; step(200); const back = Math.min(...still.brain.model.eggs.map((g) => g.out)), e = startWick('toss', { at: [0, 0.75] }), b = record('damage_taken'); let way = 0;
  whole(e, () => { way += 0.4 / 60; put(e, way > 0.5 ? 1 - way : way, 0.72); });
  const g = startWick('toss', { at: [0, 0.75], angry: true }); let thrown = 0; whole(g, () => { thrown = Math.max(thrown, g.brain.marks.length); });
  return ok(stood === S.throws && least < 0.05 && back > 0.95 && !hits(b).length && thrown === S.angryThrows, say({ stood, least, back, swimming: hits(b).length, thrown }));
});

wmStory('vigil-leaves-her-spent', 'Every third attack she runs a whole ring round you, and all of the gas in it goes up at once: inside it hits, outside it does not. Either way her flames go out and she lies spent, nothing coming, and your hits do their normal damage.', () => {
  const S = SK().vigil, out = [];
  for (const dodge of [false, true]) {
    const e = startWick('vigil', { at: [0, 0.3] }), B = e.brain, log = record('damage_taken'); let n = 0, round = 0;
    for (let i = 0; i < 600 && B.move !== 'spent'; i++) { if (dodge && B.move === 'vigil' && B.t > B.when.g + 0.6) { const R = B.ring, a = 0.8; put(e, R.x + Math.sin(a) * (S.radius + 0.06), R.z + Math.cos(a) * (S.radius + 0.06)); } step(1); round = Math.max(round, B.swept); }
    step(50); const lit = B.model.uniforms.uLit.value, hp = e.hp; e.damage(10); const took = hp - e.hp; n = 50;
    for (; n < 400 && B.move === 'spent'; n++) { step(1); if (shownWarnings().floor.length) break; }
    out.push({ caught: hits(log).length, round, secs: n / 60, took, lit });
  }
  return ok(out[0].caught === 1 && !out[1].caught && out.every((o) => Math.abs(o.secs - S.spent) < 0.08 && o.took === 10 && o.round > 5.6 && o.lit < 0.4), say(out));
});

wmStory('angry-two-eggs-hatch', "Under 65% Health she rears up, every flame blazes, and two of her eggs hatch into Wisps that hurt nobody; then she is quicker to get her breath back.", () => {
  const S = SK(), e = startWick(null), B = e.brain, log = record('damage_taken'); e.hp = e.maxHp * 0.6; let saw = false, out = 9; step(60 * 4, () => { saw ||= B.move === 'frenzy'; out = Math.min(out, B.model.eggs.filter((g) => g.out > 0.5).length); return saw && B.move !== 'frenzy'; });
  const rage = B.model.rage, v = startWick('vigil', { angry: true, at: [0, 0.3] }); let n = 0, t = 0; for (; n < 600 && v.brain.move !== 'spent'; n++) step(1); for (; t < 400 && v.brain.move === 'spent'; t++) step(1);
  return ok(saw && out === 7 && rage > 0.5 && !hits(log).length && Math.abs(t / 60 - S.vigil.angrySpent) < 0.08, say({ saw, out, rage, spent: t / 60 }));
});

// beat her, and wait till she's well and walking about
function healed(at = [0, 0.35]) { const e = startWick(null, { at }); e.damage(1e6); step(60 * 12, () => e.brain.healed && e.brain.move !== 'heal'); noChests(); return e; }

wmStory('beaten-she-heals', "Beaten, she isn't broken: she lies down and her flames go out, the violet drains out of her, and they light again the colour they always were. She hurts nobody.", () => {
  const { run } = G(), e = startWick(null), B = e.brain, M = B.model, log = record('damage_taken');
  e.damage(1e6); step(150); const lying = B.move, sick = B.sick, dark = M.uniforms.uLit.value; step(60 * 9, () => B.move !== 'heal');
  return ok(lying === 'heal' && sick > 0.5 && dark < 0.05 && B.sick === 0 && M.rage === 0 && M.uCold.getHexString() === M.fireWell.getHexString() && M.uniforms.uLit.value > 0.8 && !hits(log).length && !run.elites.alive.includes(e), say({ lying, sick, dark, now: B.sick, lit: M.uniforms.uLit.value, move: B.move }));
});

wmStory('well-she-never-does-the-same-thing-on-the-same-spot', "Well again, she wanders her high ground and does something else wherever she stops: never either of the last two things, never two in one place. She keeps to her ground, out of the bog's bad places, and hurts nobody; and on some of her walks little cool flames come up behind her.", () => {
  const J = G().APT.jungle, e = healed(), B = e.brain, away = wickSpot(0, 1.6), log = record('damage_taken'), did = [], bad = []; tp(away.x, away.y, away.z); let was = B.move, out = 0, broken = 0, lights = 0;
  // 150 s of it, and on (to 450 s) until she has shown enough: she rolls what comes next, so now and then that takes longer
  const enough = () => new Set(did.filter((d) => d.m !== 'greet').map((d) => d.m)).size >= 4 && lights >= 3;
  for (let k = 0; k < 60 * 150 || k < 60 * 450 && !enough(); k++) {
    stayNight(); step(1); const m = B.move;
    if (m !== was && m !== 'stroll') did.push({ m, x: B.x, z: B.z }); was = m;
    if (Math.hypot(B.x, B.z) > 0.5 || Math.abs(J.land.at(B.home.x + B.x, B.home.z + B.z) - B.home.y) > 0.08) out++;
    const c = B.model.chest; if (!Number.isFinite(c.x + c.y + c.z)) broken++;
    lights = Math.max(lights, B.fires.filter((f) => f.t > 0 && f.t < f.secs).length);
  }
  const acts = did.filter((d) => d.m !== 'greet');
  acts.forEach((d, i) => { if (acts.slice(Math.max(0, i - 2), i).some((p) => p.m === d.m)) bad.push('again: ' + d.m); const p = acts[i - 1]; if (p && Math.hypot(d.x - p.x, d.z - p.z) < 0.08) bad.push('same spot: ' + d.m); });
  return ok(!bad.length && enough() && !out && !broken && !hits(log).length, say({ bad, did: did.map((d) => d.m + ' ' + d.x.toFixed(2) + ',' + d.z.toFixed(2)), out, broken, lights }));
});

wmStory('well-she-greets-you', "Come up to her after a while away and she stops what she's doing, turns her head to you and gives you a low word.", () => {
  const e = healed(), B = e.brain, P = G().player.position; around(e, 0.9); step(60 * 6); let met = null;
  for (let k = 0; k < 60 * 30 && met === null; k++) { const a = Math.atan2(P.x - B.home.x - B.x, P.z - B.home.z - B.z); put(e, B.x + Math.sin(a) * 0.3, B.z + Math.cos(a) * 0.3); step(1); if (B.move === 'greet') met = k / 60; }
  return ok(met !== null, { met });
});

wmStory('she-gives-up-when-you-leave', 'Swim off her high ground in the middle of an attack and she stops: her Warnings go, and she walks back to her spot and curls up asleep.', () => {
  const e = startWick('vigil', { at: [0, 0.3] }); step(80); const shown = shownWarnings().floor.length, P = wickSpot(0, 2.2); tp(P.x, P.y, P.z); step(60); const w = shownWarnings();
  step(60 * 14, () => e.brain.move === 'asleep'); const home = Math.hypot(e.brain.x, e.brain.z);
  return ok(shown === 1 && !w.floor.length && !w.volume.length && e.state === 'idle' && e.brain.move === 'asleep' && home < 0.05, say({ shown, left: w.floor.length, move: e.brain.move, home }));
});

wmStory('real-bubbles-reach-her', "The jelly's own Bubbles find her and take her Health, from as far as a new jelly can reach.", () => {
  const e = startWick(null, { at: [0, 0.3], bubbles: true }), hp = e.hp; step(60 * 4); const after = e.hp;
  return ok(after < hp, { hp, after });
});

wmStory('cries-out-when-hit', "She cries out when a hit lands, at 60 and at 30 frames a second and in a second fight, but under a hit every few frames at most about twice a second, never one long noise.", () => {
  const r = hurtCues(startWick, 'wickHurt'); return ok(r.good, r);
});

wmStory('her-sounds-are-recordings', 'Every sound role in her pack plays a real recording when its cue is called, and her fight plays its line, lick, run of fire, breath, whip, burst, vigil and guttering.', async () => {
  unlockAudio(); const loaded = await loadPack('elite-wickmother'), packs = await (await fetch('/assets/audio/packs.json')).json(), wait = (ms) => new Promise((r) => setTimeout(r, ms));
  await wait(1500); const missing = [];
  for (const [role, r] of Object.entries(packs['elite-wickmother'].roles)) { freeVoices(); const log = cueLog(() => 0); sfx[r.cue[0]](...r.cue.slice(1)); cueLog(null); if (!log.some((c) => c.cue === role && c.recorded)) missing.push(role); await wait(450); }
  const log = cueLog(() => 0);
  whole(startWick('wick', { at: [0, 0.35] })); whole(startWick('breath', { at: [0, 0.3] })); whole(startWick('toss', { at: [0, 0.75] })); whole(startWick('vigil', { at: [0, 0.3] }));
  cueLog(null); const seen = new Set(log.map((c) => c.cue)), want = ['wickInhale', 'wickSlick', 'wickLick', 'wickRun', 'wickBreath', 'wickWhip', 'wickBurst', 'wickVigil', 'wickGutter', 'wickStep'].filter((c) => !seen.has(c));
  return ok(loaded && !missing.length && !want.length, { loaded, missing, want, seen: [...seen] });
});

wmStory('she-stays-in-one-piece', 'A whole fight and her healing build no shader; whatever she does her body stays one connected animal, her planted feet stay where they were put and within her legs, and no part of her spine goes under the ground.', () => {
  const { APT } = G(), e = startWick(null, { at: [0, 0.3] }), B = e.brain, M = B.model; G().GAME.render(); const built = APT.renderer.info.programs.length, was = B.feet.map((f) => ({ x: f.x, z: f.z, t: f.t })); let far = 0, bad = 0, slid = 0, stretch = 0, under = 0;
  const look = () => {
    for (const p of [M.headAt, M.mouth, M.backAt, M.tailTip]) { const l = Math.hypot(p.x - M.chest.x, p.y - M.chest.y, p.z - M.chest.z); if (!Number.isFinite(l)) bad++; else far = Math.max(far, l); }
    B.feet.forEach((f, i) => { const w = was[i]; if (f.t >= 1 && w.t >= 1) slid = Math.max(slid, Math.hypot(f.x - w.x, f.z - w.z)); Object.assign(w, { x: f.x, z: f.z, t: f.t }); const c = M.chain[i < 2 ? 0 : 7]; stretch = Math.max(stretch, Math.hypot(f.x - c.ox, f.z - c.oz)); });
    for (const c of M.chain) if (c.y < c.g - 0.006) under++;
  };
  e.cool = 0;
  for (let k = 0; k < 60 * 20; k++) { step(1); look(); if (k % 240 === 0) G().GAME.render(); }
  e.damage(1e6); for (let k = 0; k < 60 * 12; k++) { step(1); look(); } G().GAME.render();
  return ok(!bad && far < 0.52 && !under && slid < 1e-6 && stretch < 0.17 && APT.renderer.info.programs.length === built, say({ bad, far, slid, stretch, under, built, now: APT.renderer.info.programs.length, parts: M.holder.children.length }));
});

wmStory('keeps-to-her-ground', "On one side of her high ground the bank drops away. Wherever you stand along the edge, calm or angry, her runs stay up on it: her body never dips over, no foot hangs in the air, she never runs on the spot, and her ring still comes round you.", () => {
  const out = [];
  for (const atk of ['wick', 'vigil']) for (const angry of [false, true]) for (const at of [[0.175, 0.41], [0.41, -0.175]]) {   // (the drop, and the open side)
    const e = startWick(atk, { at, angry }), B = e.brain, M = B.model; let low = 0, foot = 0, stuck = 0, x = B.x, z = B.z;
    whole(e, () => { low = Math.min(low, M.ground(B.x, B.z)); for (const f of B.feet) foot = Math.min(foot, M.ground(f.x, f.z)); if (B.move === atk && B.speed > 0.15 && Math.hypot(B.x - x, B.z - z) < 5e-4) stuck++; x = B.x; z = B.z; });
    out.push({ atk, angry, low, foot, stuck, off: atk === 'vigil' ? Math.hypot(B.ring.x - B.px, B.ring.z - B.pz) : 0 });
  }
  return ok(out.every((o) => o.low > -0.03 && o.foot > -0.08 && o.stuck < 10 && o.off < SK().vigil.radius), say(out));
});

wmStory('can-be-walked-out-of', 'A jelly swimming at four fifths of its ordinary speed, with no dash and a third of a second to react, gets clear of every one of her attacks, calm and angry.', () => {
  const v = G().player.cfg.walkSpeed * 0.8 / 60, bad = [];
  for (const atk of ['wick', 'breath', 'toss', 'vigil']) for (const angry of [false, true]) {
    const e = startWick(atk, { at: [0, atk === 'toss' ? 0.55 : 0.3], angry }), B = e.brain, log = record('damage_taken'); let n = 0, x = B.px, z = B.pz;
    whole(e, () => {
      if (B.move === 'spent') e.cool = 1e9;                                    // (this attack alone, not the one after her rest)
      if (B.move !== atk || ++n < 20) return;
      let dx = z - B.z, dz = B.x - x;                                       // round her; out of the ring; away from the line
      if (atk === 'vigil') { dx = x - B.ring.x; dz = z - B.ring.z; if (Math.hypot(dx, dz) > SK().vigil.radius + 0.06) return; if (Math.hypot(dx, dz) < 0.02) { dx = 0; dz = 1; } }
      if (atk === 'wick') { let near = 0.2; dx = dz = 0; for (const t of B.trail.slice(0, B.laid)) { const d = Math.hypot(x - t.x, z - t.z); if (d < near) { near = d; dx = x - t.x; dz = z - t.z; } } }
      const d = Math.hypot(dx, dz); if (d < 1e-6) return; x += dx / d * v; z += dz / d * v; tp(B.home.x + x, B.home.y + B.model.ground(x, z) + 0.002, B.home.z + z, 0);
    });
    if (hits(log).length) bad.push(atk + (angry ? ' angry' : ''));
  }
  return ok(!bad.length, { bad });
});
