// Stories: the Lampback (src/lampback.js, src/lampback-model.js), the test jungle's second Elite of its own, on jungle number 7.
// Shared helpers are in ./kit.js; src/stories.js imports this file in order.

import { PLAYER } from '../events.js';
import { CONTENT } from '../content.js';
import { sfx, unlock as unlockAudio, loadPack, cueLog, freeVoices } from '../sfx.js';
import { EVERY_ATTACK, G, checkAttack, lamp, lampSpot, fresh, ok, record, shownWarnings, startLamp, step, story, tp, volumePairs } from './kit.js';

const SK = () => CONTENT.elites.lampback.skills;
const hits = (log) => log.filter((d) => d.source === 'lampback' && d.targetId === PLAYER);
const say = (o) => JSON.parse(JSON.stringify(o, (_, v) => (typeof v === 'number' ? +v.toFixed(3) : v)));
const lbStory = (name, about, play, more = {}) => story('lampback/' + name, { about, jungle: true, setup() { fresh({ bubbles: false, lash: false }); }, play, ...more });
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
// put the held jelly `d` m from its middle, at bearing `way` (or where it is now)
function keepAt(e, d, way) {
  const { player, APT } = G(), P = player.position, a = way ?? Math.atan2(P.x - e.base.x, P.z - e.base.z);
  P.x = e.base.x + Math.sin(a) * d; P.z = e.base.z + Math.cos(a) * d; P.y = APT.jungle.land.at(P.x, P.z) + 0.001;
}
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

lbStory('it-picks-by-where-you-are', 'Close in front it slams, further off it lobs, close behind it whips its tail, and every third attack is its roll wherever you are.', () => {
  const e = startLamp(null), B = e.brain, out = {};
  const at = (d, back) => { keepAt(e, d, B.yaw + (back ? Math.PI : 0)); B.px = G().player.position.x - B.home.x; B.pz = G().player.position.z - B.home.z; B.far = Math.hypot(B.px - B.x, B.pz - B.z); };
  B.count = 0; at(0.2); out.close = B.pick(); at(0.6); out.far = B.pick(); at(0.2, true); out.behind = B.pick(); at(0.2); out.fourth = B.pick();
  return ok(out.close === 'slam' && out.far === 'lob' && out.behind === 'roll' && out.fourth === 'slam' && (B.count = 1, at(0.2, true), B.pick()) === 'tail', out);
});

lbStory('slam-crashes-down-in-front', 'Slam: it rears up and crashes its front down on a wedge before it. In the wedge it hits once; just past its edge it misses.', () => {
  const S = SK().slam, e = startLamp('slam', { at: [0, 0.18] }), a = record('damage_taken'); let high = 0;
  whole(e, () => { high = Math.max(high, e.brain.pose.pitch); });
  const stood = hits(a).map((d) => d.amount), f = startLamp('slam', { at: [0, S.radius + 0.1] }), b = record('damage_taken'); whole(f);
  return ok(stood.length === 1 && stood[0] === S.dmg && !hits(b).length && high > 0.8, say({ stood, past: hits(b).length, high }));
});

lbStory('lob-comes-down-where-you-were', 'Lob: each bud is aimed at where the jelly is, one dome each. Stand still and they hit; swim on once the dome stops and they all miss.', () => {
  const S = SK().lob, e = startLamp('lob', { at: [0, 0.6] }), a = record('damage_taken'); let most = 0;
  whole(e, () => { most = Math.max(most, shownWarnings().volume.length); });
  const stood = hits(a).length, f = startLamp('lob', { at: [0, 0.6] }), b = record('damage_taken'); let way = Math.atan2(G().player.position.x - f.base.x, G().player.position.z - f.base.z);
  whole(f, () => { way += 0.4 / 60 / 0.6; keepAt(f, 0.6, way); });
  return ok(stood === S.throws && most <= 2 && !hits(b).length, { stood, most, swimming: hits(b).length });
});

lbStory('tail-is-jumped', "Tail: the tail cracks round the half circle behind it, low. Standing there it hits hard; in the air over it, it misses; and in front of it nothing comes.", () => {
  const S = SK().tail, out = {};
  for (const [name, d, up, back] of [['behind', 0.2, 0, true], ['jumping', 0.2, 0.07, true], ['front', 0.2, 0, false]]) {
    const e = startLamp('tail', { at: [0, 0.2] }), log = record('damage_taken'); keepAt(e, d, e.brain.yaw + (back ? Math.PI + 0.4 : 0));
    const keep = { ...G().player.position }; whole(e, () => { const P = G().player.position; P.x = keep.x; P.z = keep.z; P.y = G().APT.jungle.land.at(P.x, P.z) + up; });
    out[name] = hits(log).map((h) => h.amount);
  }
  return ok(out.behind.length === 1 && out.behind[0] === S.dmg && !out.jumping.length && !out.front.length, out);
});

lbStory('its-tail-cracks-fast', 'The tail whip is quick and goes far: the tip crosses the whole half circle in about a fifth of a second, and overshoots.', () => {
  const S = SK().tail, e = startLamp('tail', { at: [0, 0.3] }), M = e.brain.model, w = S.windup; let a0 = null, a1 = null, most = 0, last = null;
  whole(e, () => { const t = e.brain.t, c = e.base, a = Math.atan2(M.tip.x - c.x, M.tip.z - c.z); if (e.brain.move === 'tail') { if (t > w - 0.02 && a0 === null) a0 = a; if (t > w + S.whip + 0.08 && a1 === null) a1 = a; if (last !== null) most = Math.max(most, Math.abs(Math.atan2(Math.sin(a - last), Math.cos(a - last))) * 60); last = a; } });
  const swept = Math.abs(Math.atan2(Math.sin(a1 - a0), Math.cos(a1 - a0)));
  return ok(swept > 2.2 && most > 12, say({ swept, fastest: most }));
});

lbStory('roll-ends-on-its-side', "Roll: a lane, then it rolls down it and can't stop. What's in the lane is hit; at its end it lies on its side, kicking, for its whole opening, where hits do their normal damage.", () => {
  const S = SK().roll, e = startLamp('roll', { at: [0, 0.35] }), a = record('damage_taken'); let n = 0, tipped = 0, busy = false, rolled = 0; const from = { ...e.base };
  whole(e, () => { rolled = Math.max(rolled, flat(e.base, from)); });
  const hp = e.hp; e.damage(10); const took = hp - e.hp;
  for (; n < 400 && e.brain.move === 'tip'; n++) { step(1); tipped++; busy ||= shownWarnings().floor.length > 0; }
  return ok(hits(a).length === 1 && hits(a)[0].amount === S.dmg && Math.abs(tipped / 60 - S.tip) < 0.1 && took === 10 && !busy && rolled > 0.3, say({ hits: hits(a).length, tipped: tipped / 60, took, rolled }));
});

lbStory('it-walks-on-its-feet', "Walking and turning, every foot stays put on the ground until it is lifted, they go two at a time across from each other, and the body never leaves them behind.", () => {
  const e = startLamp(null, { at: [0, 0.3], hold: false }), B = e.brain, F = B.feet; let slid = 0, steps = 0, odd = 0, apart = 0; const was = F.map((f) => ({ x: f.x, z: f.z, t: f.t }));
  for (let k = 0; k < 60 * 8; k++) {
    keepAt(e, 0.6, k / 60 * 0.9); e.cool = 1;                           // the jelly swims round it (no attacks): it turns, and walks after
    step(1);
    F.forEach((f, i) => { const p = was[i]; if (f.t >= 1 && p.t >= 1) slid = Math.max(slid, Math.hypot(f.x - p.x, f.z - p.z)); if (f.t < 1 && p.t >= 1) { steps++; const pair = i === 0 || i === 3 ? [0, 3] : [1, 2]; if (F[pair[0]].t >= 1 || F[pair[1]].t >= 1) odd++; } apart = Math.max(apart, Math.hypot(f.x - B.x, f.z - B.z)); Object.assign(p, { x: f.x, z: f.z, t: f.t }); });
  }
  return ok(slid < 1e-6 && steps >= 16 && !odd && apart < 0.16, say({ slid, steps, odd, apart }));
});

lbStory('its-feet-keep-up-while-it-aims', "While it turns to aim a slam or a roll at a jelly circling close, its feet step under it: none falls far behind, and none jumps across the ground in one frame.", () => {
  const out = {};
  for (const atk of ['slam', 'roll']) {
    const e = startLamp(atk, { at: [0, 0.2] }), B = e.brain, F = B.feet, was = F.map((f) => ({ x: f.x, z: f.z })); let jump = 0, apart = 0, way = 0;
    whole(e, () => { way += 2.2 / 60; keepAt(e, 0.2, way); F.forEach((f, i) => { jump = Math.max(jump, Math.hypot(f.x - was[i].x, f.z - was[i].z)); if (B.pose.curl < 0.3) apart = Math.max(apart, Math.hypot(f.x - B.x, f.z - B.z)); Object.assign(was[i], { x: f.x, z: f.z }); }); }, 60 * 2);
    out[atk] = { jump: +jump.toFixed(3), apart: +apart.toFixed(3) };
  }
  return ok(Object.values(out).every((o) => o.jump < 0.035 && o.apart < 0.16), say(out));
});

lbStory('frightened-it-panics', "Under 65% Health a bud on its back opens and its Glimmers fly to the jelly; then it panics: it slams twice, throws three, rolls back along its lane, and is up again sooner.", () => {
  const S = SK(), out = {}, e = startLamp(null); e.hp = e.maxHp * 0.6; let glim = 0;
  step(60 * 3, () => { glim = Math.max(glim, e.brain.model.motes.filter((m) => m.on).length); return false; }); out.open = e.brain.model.open; out.glimmers = glim;
  const s = startLamp('slam', { angry: true, at: [0, 0.18] }), slams = cueLog(() => 0); whole(s); cueLog(null); const crashes = slams.filter((c) => c.cue === 'lampSlam').length; out.slams = crashes;
  const l = startLamp('lob', { angry: true, at: [0, 0.6] }); let domes = 0; whole(l, () => { domes = Math.max(domes, l.brain.marks.length); }); out.throws = domes;
  const r = startLamp('roll', { angry: true, at: [0, 0.35] }); let legs = 0; whole(r, () => { legs = Math.max(legs, r.brain.leg || 0); }); let n = 0; for (; n < 300 && r.brain.move === 'tip'; n++) step(1); out.back = legs; out.tip = n / 60;
  return ok(out.open >= 0 && glim >= 8 && crashes === 2 && domes === S.lob.angryThrows && legs === 1 && Math.abs(out.tip - S.roll.angryTip) < 0.1, say(out));
});

lbStory('beaten-it-heals-and-plants', "Beaten, it isn't broken: it lies on its side as its colours come back, gets up, and from then on walks its high ground planting new Lantern boughs, harmless. Its root is well again.", () => {
  const { APT, run } = G(), J = APT.jungle, e = startLamp(null), log = record('damage_taken'), i = J.stage.elites.findIndex((s) => s.kind === 'lampback'), sick = J.elder.heal[i];
  e.damage(1e6); step(60); const lying = e.brain.move; step(60 * 30);
  const B = e.brain, planted = B.model.plants.filter((p) => p.on).length, c = B.model.chest;
  return ok(lying === 'heal' && B.sick === 0 && planted >= 2 && Number.isFinite(c.x + c.y + c.z) && J.elder.heal[i] !== sick && !hits(log).length && !run.elites.alive.includes(e), say({ lying, move: B.move, sick: B.sick, planted, heal: [sick, J.elder.heal[i]] }));
});

lbStory('real-bubbles-reach-it', "The jelly's own Bubbles find it, low as it is, and take its Health.", () => {
  const e = startLamp(null, { at: [0, 0.35], bubbles: true }), hp = e.hp; step(60 * 4); const after = e.hp;
  return ok(after < hp, { hp, after });
});

lbStory('it-gives-up-when-you-leave', 'Swim far off its high ground in the middle of an attack and it stops: its Warnings go, and it walks back to its spot and curls up.', () => {
  const e = startLamp('roll'); step(60, () => shownWarnings().floor.length > 0); const shown = shownWarnings().floor.length, P = lampSpot(0, 2.4); tp(P.x, P.y, P.z); step(90); const w = shownWarnings();
  step(60 * 8); const home = Math.hypot(e.brain.x, e.brain.z);
  return ok(shown === 1 && !w.floor.length && !w.volume.length && e.state === 'idle' && e.brain.move === 'alone' && home < 0.02, say({ shown, left: w.floor.length, move: e.brain.move, home }));
});

lbStory('a-new-run-starts-it-afresh', 'Start a new run in the middle of any of its attacks: the next one shows its Warning like the first, and no bud is left in the air.', () => {
  const out = {};
  for (const name of ['slam', 'lob', 'tail', 'roll']) { startLamp(name); step(60 * 3, () => shownWarnings().volume.length > 0); step(20); const e = startLamp(name); let shown = 0; whole(e, () => { shown = Math.max(shown, volumePairs().filter(([, f]) => f).length); }); out[name] = shown; out[name + 'Buds'] = e.brain.shots.length; }
  return ok(['slam', 'lob', 'tail', 'roll'].every((n) => out[n] >= 1 && !out[n + 'Buds']), out);
});

lbStory('it-is-cheap-to-draw', 'Four draws and nothing built for it in a whole fight, and it stays one connected animal whatever it does (no point of it further than its own length from its chest).', () => {
  const { APT } = G(), e = startLamp(null), M = e.brain.model; G().GAME.render(); const built = APT.renderer.info.programs.length; let far = 0, bad = 0;
  const look = () => { const c = M.chest; for (const m of [M.skin, M.leaves]) { const d = m.geometry.attributes.position.array; for (let i = 0; i < d.length; i += 3) { if (d[i + 1] < -0.5 + M.home.y) continue; const l = Math.hypot(d[i] - c.x, d[i + 1] - c.y, d[i + 2] - c.z); if (!Number.isFinite(l)) bad++; else far = Math.max(far, l); } } };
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
  for (const [name, at] of [['slam', [0, 0.18]], ['lob', [0, 0.6]], ['tail', [0, 0.2]], ['roll', [0, 0.35]]]) { const e = startLamp(name, { at }); whole(e); for (let i = 0; i < 200 && e.brain.move === 'tip'; i++) step(1); }
  cueLog(null); const seen = new Set(log.map((c) => c.cue)), want = ['lampRear', 'lampSlam', 'lampLob', 'lampBud', 'lampWind', 'lampWhip', 'lampRoll', 'lampBump', 'lampTip', 'lampKick', 'lampRattle'].filter((c) => !seen.has(c));
  return ok(loaded && !missing.length && !want.length, { loaded, missing, want, seen: [...seen] });
});
