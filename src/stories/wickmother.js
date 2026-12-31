// Stories: the Wickmother (src/wickmother.js, src/wickmother-model.js, src/wickmother-life.js), the Sourmere's second
// Elite, on bog number 7. Shared helpers are in ./kit.js; src/stories.js imports this file in order.

import { PLAYER } from '../events.js';
import { CONTENT } from '../content.js';
import { sfx, unlock as unlockAudio, loadPack, cueLog, freeVoices } from '../sfx.js';
import { SIZE } from '../wickmother-model.js';
import { EVERY_ATTACK, G, checkAttack, fresh, ok, record, shownWarnings, startWick, step, story, stub, tp, wick, wickSpot, noChests, hurtCues, stayNight } from './kit.js';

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

wmStory('picks-by-where-you-are', 'Close in front she breathes fire; further off she lights her squares; anywhere else she runs a line of gas past you, never the breath or the squares twice running; and every third attack is her vigil, wherever you are.', () => {
  const e = startWick(null), B = e.brain, out = [];
  for (const [d, a] of [[0.3, 0], [0.3, 0], [0.3, Math.PI], [0.7, 0], [0.7, 0], [0.48, 1.5]]) { around(e, d, a); step(1); B.count = 0; out.push(B.pick()); }
  around(e, 0.3); step(1); B.count = 2; out.push(B.pick());
  return ok(out.join() === 'breath,wick,wick,squares,wick,wick,vigil', { out });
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

wmStory('breath-comes-out-of-her-mouth', "Her breath is one stream of fire: it starts at her mouth wherever her head is, swings across the cone from one side to the other, the other way round the next time, and burns you once, as it passes over you, not before. A hop doesn't clear it.", () => {
  const S = SK().breath, out = [];
  for (const [side, up = 0] of [[-1], [1], [0], [0, 0.09]]) {                   // (stand on one side of the cone, on the other, in the middle; and there again 9 cm up)
    const e = startWick('breath', { at: [0, 0.35] }), B = e.brain, J = B.model.jet, log = record('damage_taken'), o = { side, up, gap: 0, shown: 0 }; let yaw = null;
    whole(e, () => {
      if (B.move !== 'breath') { if (J.mesh.visible) o.left = true; return; }
      if (hits(log).length && o.at === undefined) o.at = (B.t - B.when.w) / S.burn;
      if (J.mesh.visible) { o.shown++; o.gap = Math.max(o.gap, J.uniforms.uFrom.value.distanceTo(B.model.mouth)); const y = J.uniforms.uTo.value.x - B.yaw, a = Math.atan2(Math.sin(y), Math.cos(y)); o.from ??= a; o.to = a; }
      if (B.t > S.windup * S.lock + 0.05) { yaw ??= B.yaw; const a = yaw + side * S.half * 0.8; put(e, B.x + Math.sin(a) * 0.3, B.z + Math.cos(a) * 0.3); G().player.position.y += up; }
    });
    out.push({ ...o, n: hits(log).length });
  }
  const [l, r, m] = out, first = Math.sign(l.from);
  return ok(out.every((o, i) => o.n === 1 && o.gap < 0.03 && o.shown > 30 && !o.left && (!i || Math.sign(o.from) !== Math.sign(out[i - 1].from)) && o.from * o.to < 0 && Math.abs(o.to - o.from) > S.half) && m.at > 0.3 && m.at < 0.8 && [l, r].every((o) => (Math.sign(o.from) === o.side ? o.at < 0.35 : o.at > 0.6)), say({ first, out }));
});

// play her squares; go(B) runs before every frame of them. blows: each turn's colour, how far off a half beat of the song it went up, and what its Warning gave
function squares(opts, go = () => {}) {
  const e = startWick('squares', opts), B = e.brain, { run } = G(), log = record('damage_taken'), out = { blows: [], tall: 0 };
  if (run.song) stub(run.song, 'beat', () => null);   // (the page's sound may be on: its song keeps real time, a story doesn't)
  whole(e, () => {
    if (B.move !== 'squares') return;
    for (const m of B.marks) if (m.w && B.t >= m.at - 1e-6 && !out.blows.some((b) => b.at === m.at)) { const f = (run.elites.beat * 2) % 1; out.blows.push({ at: m.at, c: m.c, off: Math.min(f, 1 - f) / 2, warned: m.at - m.from }); const F = B.model.flames.at.array, n = B.model.flames.mesh.geometry.instanceCount; let t = 0; for (let i = 0; i < n; i++) if (F[i * 4 + 3] * 3.35 > 0.45) t++; out.tall = Math.max(out.tall, t); }
    go(B);
  }, 1200);
  out.took = hits(log).map((d) => d.amount); out.left = shownWarnings().floor.length + shownWarnings().volume.length; out.tune = out.blows.map((b) => b.c).join(''); return out;
}

wmStory('squares-go-up-in-turn', 'Further off she beats time with her tail and chequered squares of flame go up all over her ground on the beat of the song, one colour and then the other, but for once the same twice running. Stand still and yours burns you, at the top of a jump just the same: the flames stand 60 cm tall. Angry, the double comes sooner.', () => {
  const S = SK().squares, calm = squares({ at: [0, 0.48] }), jump = squares({ at: [0, 0.48] }, () => { put(wick(), wick().brain.px, wick().brain.pz); G().player.position.y += 0.2; }), angry = squares({ at: [0, 0.48], angry: true });
  const twice = (t) => [...t].findIndex((c, i) => i && c === t[i - 1]), once = (t) => [...t].filter((c, i) => i && c === t[i - 1]).length === 1, all = [calm, jump, angry];
  return ok(all.every((o) => o.blows.length === 8 && o.blows.every((b) => b.off < 0.04) && once(o.tune) && o.took.length >= 3 && o.took.length <= 5 && o.took.every((d) => d === S.dmg) && !o.left && o.tall > 5) && twice(calm.tune) === S.double && twice(angry.tune) === S.angryDouble, say(all.map((o) => ({ tune: o.tune, took: o.took, tall: o.tall, left: o.left, blows: o.blows.map((b) => [b.at, b.off, b.warned]) }))));
});

wmStory('squares-are-lit-round-you', 'Her squares cover her whole ground, but their Warning is bright and their flames stand only round you, and go where you go: the rest of the board stays dim, and she stays in sight. Every other Warning is as bright at one end as at the other.', () => {
  let off = 0, dim = 0, far = 0, tall = 0;
  squares({ at: [0, 0.48] }, (B) => {
    const m = B.marks.find((q) => q.w); if (B.t > 0.5) put(wick(), Math.sin((B.t - 0.5) * 0.6) * 0.3, 0.48);
    if (m && B.t > m.from + 0.05 && B.t < m.at) { const u = m.w[0].material.uniforms, s = u.uSpot.value, h = u.uHillsMap.value; off = Math.max(off, Math.hypot((s.x - h.y) / h.x - B.home.x - B.px, (s.y - h.y) / h.x - B.home.z - B.pz)); dim = Math.max(dim, s.w / h.x); }
    const f = B.model.flames, F = f.at.array, n = f.mesh.geometry.instanceCount; for (let i = 0; i < n; i++) if (F[i * 4 + 3] * 3.35 > 0.45) { tall++; far = Math.max(far, Math.hypot(F[i * 4] - B.home.x - B.px, F[i * 4 + 2] - B.home.z - B.pz)); }
  });
  const e = startWick('breath', { at: [0, 0.35] }); step(20); const others = shownWarnings().floor.map((f) => f.material.uniforms.uSpot.value.w); e.cool = 1e9;
  return ok(others.length > 0 && others.every((w) => w === 0) && off < 0.03 && dim > 0.4 && dim < 0.8 && tall > 20 && far < 0.75, say({ off, dim, far, tall, others }));
});

wmStory('squares-can-be-stepped', "A jelly that does nothing till 0.3 s after each Warning, then swims to the nearest unlit square at no more than 0.42 m/s, is never burnt, wherever on her ground she starts it, calm or angry. The squares reach as far as her level ground does, so there is no edge to wait behind.", () => {
  const S = SK().squares, out = [], dt = 1 / 60, r = G().player.cfg?.radius ?? 0.0306;
  for (const angry of [false, true]) for (const at of [[0, 0.48], [-0.45, 0.35], [0.3, -0.45], [0, 0.25], [0.25, 0.2], [-0.3, -0.3]]) {
    let me = null, most = 0, edge = null;
    const o = squares({ at, angry }, (B) => {
      const s = S.cell, D = B.board, flat = (x, z) => Math.abs(B.model.ground(x, z) - D.y) < 0.06; me ||= { x: B.px, z: B.pz, vx: 0, vz: 0 }; let gx = me.x, gz = me.z;
      if (edge === null) { edge = 9; for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2; let d = 0; while (d < 1.6 && flat(me.x + Math.sin(a) * d, me.z + Math.cos(a) * d)) d += 0.03; const x = me.x + Math.sin(a) * (d - 0.03), z = me.z + Math.cos(a) * (d - 0.03), px = B.px, pz = B.pz; if (Math.hypot(x - B.x, z - B.z) > 1.1) continue; B.px = x; B.pz = z; if (!B.over({ ...S, height: 9 }, 0) && !B.over({ ...S, height: 9 }, 1)) edge = Math.min(edge, d); B.px = px; B.pz = pz; } }
      const m = B.marks.find((q) => B.t < q.at + S.burn && B.t > q.from + 0.3);
      if (m && B.over(S, m.c)) {                                         // over what is coming: to the nearest square of the other colour, just inside it
        const dx = me.x - D.x, dz = me.z - D.z, p = (dx * D.c - dz * D.n) / s, q = (dx * D.n + dz * D.c) / s, k = 0.5 - (r + 0.015) / s; let best = 9;
        for (let i = Math.round(p) - 1; i <= Math.round(p) + 1; i++) for (let j = Math.round(q) - 1; j <= Math.round(q) + 1; j++) { if (((i + j) & 1) === m.c) continue; const u = Math.min(i + k, Math.max(i - k, p)) * s, v = Math.min(j + k, Math.max(j - k, q)) * s, x = D.x + u * D.c + v * D.n, z = D.z - u * D.n + v * D.c, d = Math.hypot(x - me.x, z - me.z); if (d < best && flat(x, z)) { best = d; gx = x; gz = z; } }
      }
      const dx = gx - me.x, dz = gz - me.z, d = Math.hypot(dx, dz) || 1, v = Math.min(0.42, d / 0.05), k = 1 - Math.exp(-15 * dt); me.vx += (dx / d * v - me.vx) * k; me.vz += (dz / d * v - me.vz) * k; me.x += me.vx * dt; me.z += me.vz * dt; most = Math.max(most, Math.hypot(me.vx, me.vz)); put(B.e, me.x, me.z);
    });
    out.push({ at: at.join(), angry, hits: o.took.length, most, edge });
  }
  return ok(out.every((o) => o.most > 0.3 && !o.hits && o.most <= 0.4201 && o.edge > 1), say(out));
});

wmStory('squares-go-out-when-you-leave', "Leave her ground, or beat her, with her squares alight and they all go out at once: no Warning, no flame but her own eggs', and nothing more burns you.", () => {
  const out = [];
  for (const how of ['left', 'beaten']) {
    const e = startWick('squares', { at: [0, 0.48] }), B = e.brain, eggs = B.model.eggs.length; step(400, () => B.move === 'squares' && B.t > B.marks[2].at + 0.05); const n = () => B.model.flames.mesh.geometry.instanceCount, was = [shownWarnings().floor.length, n()], log = record('damage_taken');
    if (how === 'left') { const P = wickSpot(0, 2.2); tp(P.x, P.y, P.z); step(2); tp(P.x, P.y, P.z); } else e.damage(1e6); step(30); const w = shownWarnings(); out.push({ how, was, left: w.floor.length + w.volume.length, fires: n() - eggs, hits: hits(log).length, marks: B.marks.length });
  }
  return ok(out.every((o) => o.was[0] > 0 && o.was[1] > 20 && !o.left && o.fires <= 2 && !o.hits && !o.marks), out);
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
  whole(startWick('wick', { at: [0, 0.35] })); whole(startWick('breath', { at: [0, 0.3] })); whole(startWick('squares', { at: [0, 0.48] })); whole(startWick('vigil', { at: [0, 0.3] }));
  cueLog(null); const seen = new Set(log.map((c) => c.cue)), want = ['wickInhale', 'wickSlick', 'wickLick', 'wickRun', 'wickBreath', 'wickWhip', 'wickBurst', 'wickVigil', 'wickGutter', 'wickStep'].filter((c) => !seen.has(c));
  return ok(loaded && !missing.length && !want.length, { loaded, missing, want, seen: [...seen] });
});

wmStory('she-stays-in-one-piece', 'A whole fight and her healing build no shader; whatever she does her body stays one connected animal, her planted feet stay where they were put and within her legs, and no part of her spine goes under the ground.', () => {
  const { APT } = G(), e = startWick(null, { at: [0, 0.3] }), B = e.brain, M = B.model; G().GAME.render(); const built = APT.renderer.info.programs.length, was = B.feet.map((f) => ({ x: f.x, z: f.z, t: f.t })); let far = 0, bad = 0, slid = 0, stretch = 0, under = 0;
  const look = () => {
    for (const p of [M.headAt, M.mouth, M.backAt, M.tailTip]) { const l = Math.hypot(p.x - M.chest.x, p.y - M.chest.y, p.z - M.chest.z); if (!Number.isFinite(l)) bad++; else far = Math.max(far, l); }
    B.feet.forEach((f, i) => { const w = was[i]; if (f.t >= 1 && w.t >= 1) slid = Math.max(slid, Math.hypot(f.x - w.x, f.z - w.z)); Object.assign(w, { x: f.x, z: f.z, t: f.t }); const c = M.chain[i < 2 ? 0 : 7]; stretch = Math.max(stretch, Math.hypot(f.x - c.ox * SIZE, f.z - c.oz * SIZE)); });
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

wmStory('can-be-walked-out-of', 'A jelly swimming at four fifths of its ordinary speed, with no dash and a third of a second to react, gets clear of her line, her breath and her ring, calm and angry. (Her squares: squares-can-be-stepped.)', () => {
  const v = G().player.cfg.walkSpeed * 0.8 / 60, bad = [];
  for (const atk of ['wick', 'breath', 'vigil']) for (const angry of [false, true]) {
    const e = startWick(atk, { at: [0, 0.3], angry }), B = e.brain, log = record('damage_taken'); let n = 0, x = B.px, z = B.pz;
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
