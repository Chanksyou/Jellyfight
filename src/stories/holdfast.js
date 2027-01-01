// Stories: the Holdfast (src/holdfast.js, src/holdfast-model.js, src/holdfast-stone.js, src/holdfast-life.js), the Morrowstrand's Elite on the Black Stair, on coast number 7. Shared helpers are in
// ./kit.js; src/stories.js imports this file in order.

import { PLAYER } from '../events.js';
import { CONFIG } from '../config.js';
import { CONTENT } from '../content.js';
import { juice } from '../juice.js';
import { SIZE } from '../holdfast-model.js';
import { SPINES } from '../holdfast-sculpt.js';
import { EVERY_ATTACK, G, V, checkAttack, fillCrest, fresh, holdJelly, holdSpot, holdfast, ok, record, shownWarnings, startHoldfast, step, story, tp } from './kit.js';

const WALK = CONFIG.player.walkSpeed, coast = () => G().APT.jungle, SK = () => CONTENT.elites.holdfast.skills, { sin, cos, hypot, abs, max, min, PI } = Math;
const hits = (log) => log.filter((d) => d.source === 'holdfast' && d.targetId === PLAYER && !d.touch), say = (o) => JSON.parse(JSON.stringify(o, (_, v) => (typeof v === 'number' ? +v.toFixed(3) : v)));
const hold = (name, about, play, more = {}) => story('coast/holdfast-' + name, { about, coast: true, setup() { fresh({ bubbles: false, lash: false }); }, play, ...more });
// put the held jelly at (x, z) m from its spot, standing, or `up` over the rock
function put(e, x, z, up = 0) { const P = G().player.position, B = e.brain; P.x = B.home.x + x; P.z = B.home.z + z; P.y = coast().land.at(P.x, P.z) + 0.001 + up; }
// play one attack to its end; each(i) before every frame, `fps` of them a second
function whole(e, each = () => {}, fps = 60, most = 12) { let began = false, n = 0; for (; n < most * fps; n++) { each(n); if (fps === 60) step(1); else G().GAME.step(1 / fps); began ||= e.state === 'windup'; if (began && e.state === 'idle') break; } e.cool = 1e9; return n / fps; }
// only the first round of whatever it does next (it stays so till `more` gives the rest back)
const once = (B) => { B.roundsOf = () => 1; }, more = (B) => { delete B.roundsOf; };
// level places on its ground, all round it
const around = (B, d, n = 12) => Array.from({ length: n }, (_, i) => [sin(i / n * 2 * PI) * d, cos(i / n * 2 * PI) * d]).filter(([x, z]) => B.open(x, z));

hold('waits-on-the-black-stair', 'It lies on the high ground of black columns like one more rock, down flat, its eyes shut, and nothing you do from below hurts it. Come up, and the eye on your side opens; then it is on its feet, its crest up.', () => {
  const e = holdfast(), B = e.brain, T = coast().land.tops[e.spec.top]; step(30); const asleep = B.move, low = B.model.chest.y - e.base.y, hp = e.hp; e.damage(9); const immune = e.hp === hp, P = holdSpot(0, 0.5); tp(P.x, P.y, P.z); holdJelly(); let high = 0, eye = 0, up = 0; e.cool = 1e9;
  for (let i = 1; i <= 120; i++) { step(1); high = max(high, B.model.chest.y - e.base.y); if (!eye && B.model.pose.lids > 0.8) eye = i; if (!up && B.model.chest.y - e.base.y > 0.05 * SIZE) up = i; }
  return ok(T.make === 'columns' && asleep === 'alone' && immune && low < 0.042 * SIZE && high > 0.05 * SIZE && B.met && eye && up && eye < up, say({ make: T.make, asleep, immune, low, high, eye, up }));
});

hold('every-attack-warns', 'Each of its attacks shows a floor shape with a volume over it, the two filling together, builds no shader, and leaves no Warning behind.', () => {
  const out = {}, bad = []; for (const [name, a] of Object.entries(EVERY_ATTACK.coast.holdfast)) { const r = out[name] = checkAttack('holdfast', name, a); if (!(r.shown && r.filling && r.gone && r.newShaders === 0)) bad.push(name); } return ok(!bad.length, { bad, ...out });
});

hold('never-does-the-same-twice', 'Fought for three quarters of a minute, standing about or swimming round it, calm or angry, it never does the same thing twice running, and you see at least four different attacks.', () => {
  const out = {}; for (const [name, angry, turn] of [['still', false, 0], ['round', false, 1], ['angry', true, 1]]) {
    const e = startHoldfast(null, { at: [0, 0.45], angry }), B = e.brain, did = []; let a = 0; e.cool = 0; const pick = B.pick; B.pick = function () { const n = pick.call(this); did.push(n); return n; };
    for (let i = 0; i < 60 * 45; i++) { if (turn) { a += WALK / 60 / 0.5; put(e, sin(a) * 0.5, cos(a) * 0.5); } else if (i % 300 === 0) { const p = around(B, 0.5)[(i / 300 * 5) % around(B, 0.5).length]; put(e, ...p); } if (i % 24 === 0) e.damage(0.001); step(1); } delete B.pick; out[name] = did;
  }
  return ok(Object.values(out).every((d) => d.length > 9 && d.every((n, i) => !i || n !== d[i - 1]) && new Set(d).size >= 4) && Object.values(out).every((d) => d.includes('hold')) && out.angry.includes('climb') && !out.round.includes('climb'), Object.fromEntries(Object.entries(out).map(([k, d]) => [k, d.join()])));
});

// one frame of a new jelly's walk from [x, z], out of the circle it sees (its middle: `aim`), the way there is rock for it that takes it furthest out. It waits till `now`
function stroll(B, [x, z], now) {
  if (!now) { stroll.a = undefined; return [x, z]; } const go = (a, d) => [x + sin(a) * d, z + cos(a) * d], A = B.aim, L = coast().land, at = (p, q) => L.at(B.home.x + p, B.home.z + q), y = at(x, z), flat = (p, q) => abs(at(p, q) - y) < 0.05 && !B.tall.some((c) => hypot(c.x - B.home.x - p, c.z - B.home.z - q) < 0.12);
  if (stroll.a === undefined) { let far = -1; for (let k = 0; k < 24; k++) { const a = k / 24 * 2 * PI, [ex, ez] = go(a, 0.26), d = hypot(ex - A.cx, ez - A.cz); if (d > far + 1e-6 && [0.06, 0.13, 0.2, 0.26].every((e) => flat(...go(a, e)))) { far = d; stroll.a = a; } } stroll.a ??= 0; } return go(stroll.a, WALK / 60);
}
// deal it `n` hits from (x, z), far enough apart in time to count
function deal(e, x, z, n) { const S = SK().hold; put(e, x, z); step(2); for (let i = 0; i < n; i++) { e.damage(0.01); step(Math.ceil(S.gap * 60) + 1); } }

hold('gives-every-hit-back', 'Every hit you land lights a spine, from its tail on. When its crest is full it digs in and hits every spot you attacked from, the oldest first, a quarter of a second apart; hits from one spot come up as one circle, wider and harder. It reaches the spot however far off that is. Stand on one and it hits you; anywhere else it does not.', () => {
  const S = SK().hold, out = []; let lit = null, last = 0; for (const where of ['first', 'second', 'away']) {
    const e = startHoldfast(null, { at: [0, 0.45] }), B = e.brain, spots = around(B, 0.55).slice(0, 5), A = spots[0], C = spots[Math.floor(spots.length / 2)], D = spots[spots.length - 1], many = S.crest - 5; B.turnAt = 1e9;
    deal(e, ...A, many); if (!lit) lit = [...B.model.lit]; deal(e, ...C, 4); deal(e, ...D, 1); const full = B.full, log = record('damage_taken'), at = []; e.cool = 0; step(60, () => B.move === 'hold'); const P = B.pays.map((p) => ({ n: p.n, r: p.r, at: p.at, d: min(...[A, C, D].map(([x, z]) => hypot(p.x - x, p.z - z))) })); put(e, ...(where === 'first' ? A : where === 'second' ? C : [A[0] * -0.4, A[1] * -0.4]));
    let paid = B.paid; whole(e, () => { if (B.paid !== paid) { paid = B.paid; at.push(B.t); } last = max(last, B.model.lit.reduce((s, v) => s + v, 0)); }); out.push({ where, full, P, hits: hits(log).map((d) => d.amount), at });
  }
  const [a, b, c] = out, on = lit.reduce((s, v) => s + v, 0), P = a.P; return ok(a.full === S.crest && on === Math.floor((S.crest - 5) / S.crest * SPINES) && lit[SPINES - 1] === 1 && lit[0] === 0 && P.length === 3 && P.map((p) => p.n).join() === `${S.crest - 5},4,1` && P[0].r > P[1].r && P[1].r > P[2].r && P.every((p, i) => p.d < 0.05 && abs(p.at - S.windup - i * S.every) < 1e-6)
    && a.hits.join() === `${min(S.most, S.dmg + S.more * (S.crest - 6))}` && b.hits.join() === `${S.dmg + S.more * 3}` && !c.hits.length && a.at.length === 3, say({ on, out }));
});

hold('its-crest-dark-is-your-moment', 'Paid out, it lies there for two seconds with its crest dark and its eyes half shut. Nothing you land then is kept, and all of it hurts.', () => {
  const S = SK().hold, e = startHoldfast('hold', { at: [0, 0.6] }), B = e.brain; whole(e, () => put(e, 0, -0.5)); const move = B.move; let kept = 0, lids = 1, lit = 1, n = 0; const hp = e.hp; for (; n < 400 && B.move === 'spent'; n++) { if (n % 20 === 0) e.damage(5); kept = max(kept, B.full); step(1); if (n === 60) { lids = B.model.pose.lids; lit = max(...B.model.shown); } }
  const took = hp - e.hp; e.damage(1); return ok(move === 'spent' && abs(n / 60 - S.open) < 0.1 && kept === 0 && B.full === 1 && took === Math.ceil(n / 20) * 5 && lids < 0.6 && lit < 0.1, say({ move, secs: n / 60, kept, after: B.full, took, lids, lit }));
});

hold('leaps-where-you-were', "It leaps onto where you were as its circle locked: stand still and it lands on you; walk on at a new jelly's own pace and it doesn't. The column it comes down on is broken for a while. It leaps again from there, and once more when it is angry; walk on and none of them lands on you.", () => {
  const S = SK().leap, out = {}; for (const how of ['stay', 'walk', 'angry']) {
    const e = startHoldfast('leap', { at: [0, 0.6], angry: how === 'angry' }), B = e.brain, log = record('damage_taken'), way = around(B, 0.6)[0]; let spot = null, cracks = 0, high = 0, d = 0, lands = []; const crack = B.stone.crack; B.stone.crack = function (...a) { cracks++; lands.push([B.x, B.z]); return crack.apply(this, a); };
    put(e, way[0], way[1]); whole(e, () => { high = max(high, B.hopY); if (how === 'walk' && B.move === 'leap') { spot ||= way; const go = stroll(B, spot, B.t > B.locks(S, B.when.w)); spot = go; put(e, ...spot); } });
    out[how] = { hits: hits(log).map((q) => q.amount), cracks, high, off: hypot(lands[0][0] - way[0], lands[0][1] - way[1]), broken: B.stone.mesh.visible }; delete B.stone.crack;
  }
  return ok(out.stay.hits.join() === Array(S.times).fill(S.dmg).join() && !out.walk.hits.length && out.angry.hits.length >= 1 && out.stay.cracks === S.times && out.walk.cracks === S.times && out.angry.cracks === S.angryTimes && out.stay.high > 0.12 && out.stay.off < 0.12 && out.stay.broken, say(out));
});

hold('bites-what-stays-close', "Stay close ahead of it and its head goes back, its mouth opens and it bites: a short wedge. It hits what is still there; walk out to its side or back out of its reach and it snaps shut on nothing. It bites whoever is still under its nose when it has come down from a leap, and twice when it is angry.", () => {
  const S = SK().bite, S0 = SK().leap, out = {}; for (const how of ['stay', 'side', 'back', 'angry']) {
    const e = startHoldfast(null, { at: [0, 0.6], angry: how === 'angry' }), B = e.brain, log = record('damage_taken'); B.x = B.z = 0; const a = B.edges.length ? Array.from({ length: 24 }, (_, i) => i / 24 * 2 * PI).find((q) => [0.3, 0.45, 0.6].every((d) => B.open(sin(q) * d, cos(q) * d)) && [-1, 1].every((s) => B.open(sin(q) * 0.3 + cos(q) * 0.25 * s, cos(q) * 0.3 - sin(q) * 0.25 * s))) : 0; const d0 = how === 'back' ? 0.4 : 0.27; let x = sin(a) * d0, z = cos(a) * d0, jaw = 0, bites = 0; B.yaw = a; put(e, x, z); step(1); B.last = {}; B.did = null; const picks = B.pick(); B.force = 'bite'; e.cool = 0;
    const struck = B.sound; B.sound = function (k, ...r) { if (k === 'holdfast-bites') bites++; return struck.call(this, k, ...r); }; whole(e, () => { if (B.move !== 'bite') return; jaw = max(jaw, B.model.pose.jaw); if (B.t > B.locks(S, B.w)) { const v = WALK / 60; if (how === 'side') { x += cos(a) * v; z -= sin(a) * v; } if (how === 'back') { x += sin(a) * v; z += cos(a) * v; } } put(e, x, z); }); delete B.sound; out[how] = { picks, bites, hits: hits(log).map((q) => q.amount).join(), jaw };
  }
  const e = startHoldfast('leap', { at: [0, 0.5] }), B = e.brain; let after = null, n = 0; step(1); for (; n < 300 && after === null; n++) { if (B.move === 'leap' && B.round === S0.times - 1 && B.t > B.when.w + 0.02) put(e, B.x + sin(B.yaw) * 0.28, B.z + cos(B.yaw) * 0.28); step(1); if (B.move === 'bite') after = 'bite'; }
  return ok(out.stay.picks === 'bite' && out.stay.hits === `${S.dmg}` && out.stay.bites === S.times && !out.side.hits && !out.back.hits && out.angry.bites === S.angryTimes && out.angry.hits === Array(S.angryTimes).fill(S.dmg).join() && out.stay.jaw > 0.9 && after === 'bite', say({ ...out, after }));
});

hold('goes-on', "It doesn't stop at one: it leaps, charges and whips its tail twice, bites once, and does one more of each when it is angry. Every round after the first comes quicker, and yet stops following you as long before the blow. Only a taller column ends its charges early.", () => {
  const out = {}, bad = []; for (const name of ['leap', 'bite', 'butt', 'tail']) for (const angry of [false, true]) {
    const S = SK()[name], e = startHoldfast(name, { at: [0, 0.45], angry }), B = e.brain, came = [], left = []; let r = -1, dazed = false; const tall = B.tall; if (name === 'butt') B.tall = [];      // (nothing in its way)
    whole(e, () => { if (e.state === 'windup' && B.move === name && B.round !== r) { r = B.round; const w = B.move === 'leap' ? B.when.w : B.w; came.push(w); left.push(w - B.locks(S, w)); } dazed ||= B.move === 'dazed'; }); B.tall = tall; const n = angry ? S.angryTimes : S.times; out[name + (angry ? ' angry' : '')] = { came, left };
    if (came.length !== n || dazed || came[0] !== S.windup || came.slice(1).some((w) => w !== S.again || w >= S.windup) || left.some((l) => abs(l - min(S.again, S.windup * (1 - S.lock))) > 0.02 && abs(l - S.windup * (1 - S.lock)) > 1e-6) || shownWarnings().floor.length) bad.push([name, angry]);
  }
  return ok(!bad.length && ['leap', 'butt', 'tail'].every((q) => SK()[q].times === 2) && ['leap', 'bite', 'butt', 'tail'].every((q) => SK()[q].angryTimes === SK()[q].times + 1), say({ bad, ...out }));
});

hold('every-round-can-be-walked-out-of', "Stand still until a quarter of a second after a Warning shows, then set off at a new jelly's own pace: out of every leap, bite and charge you still get away, the quicker rounds after the first too, and from as close as it ever starts one.", () => {
  const e = startHoldfast(null, { at: [0, 0.5], angry: true }), B = e.brain, L = coast().land, tall = B.tall, out = {}, bad = [], a = Array.from({ length: 24 }, (_, i) => i / 24 * 2 * PI).find((q) => [0.3, 0.5, 0.7, 0.9].every((d) => abs(L.at(B.home.x + sin(q) * d, B.home.z + cos(q) * d) - e.base.y) < 0.03)) ?? 0; B.tall = [];      // (nothing in its way)
  for (const [name, from, ways] of [['leap', [0.35, 0.45], [0, PI]], ['butt', [0.3, 0.6], [PI / 2, -PI / 2]], ['bite', [0.2, 0.27, 0.4], [0, PI * 0.75, -PI * 0.75]]]) for (const d of from) for (const round of [0, 1]) {
    let free = false; for (const way of ways) { if (free) break; const log = record('damage_taken'); let x = sin(a) * d, z = cos(a) * d, v = 0, t = null, n = 0; e.cool = 1e9; B.stand(); B.turnAt = 1e9; put(e, x, z); step(3); B.x = B.z = 0; B.yaw = a; B.run.on = false; B.roundsOf = () => round + 1; B.force = name; e.cool = 0;
      for (; n < 200; n++) { if (t === null && e.state === 'windup') { t = 0; if (round) { for (const w of B.marks) B.drop(w); B.marks = []; B.round = 1; B[name + 'Start'](SK()[name]); } } if (t !== null && (t += 1 / 60) > 0.25) { v = min(WALK, v + WALK / 5); x += sin(a + way) * v / 60; z += cos(a + way) * v / 60; } put(e, x, z); step(1); if (t !== null && e.state === 'idle') break; } more(B); free = t !== null && !hits(log).length; }
    out[`${name} ${d} ${round + 1}`] = free; if (!free) bad.push([name, d, round + 1]);
  } B.tall = tall; return ok(!bad.length, say({ bad, out }));
});

hold('is-never-still', "Between its attacks it is never still. It prowls round you at its own slant, its nose never in you, its back swinging over its steps; stop it where it stands and it still breathes, sways, shivers its crest and lashes its tail. It never stops for as long as a fifth of a second.", () => {
  const e = startHoldfast(null, { at: [0, 0.6] }), B = e.brain, M = B.model, P = G().player.position, bones = ['headAt', 'chest', 'hipsAt', 'tip'], out = {}; for (const how of ['free', 'held']) {
    if (how === 'held') B.prowl = () => {}; B.turnAt = B.clock + 0.3; let was = null, frozen = 0, run = 0, went = 0, near = 9, far = 0, back = [9, -9], tail = [9, -9], crest = [9, -9]; const range = (r, v) => { r[0] = min(r[0], v); r[1] = max(r[1], v); };
    for (let i = 0; i < 60 * 12; i++) { if (how === 'held') B.turnAt = B.clock + 9; step(1); const now = bones.map((q) => M[q].clone()); if (was) { const d = max(...now.map((p, k) => p.distanceTo(was[k]))); went += now[1].distanceTo(was[1]); if (d < 0.00015) { run++; frozen = max(frozen, run); } else run = 0; } was = now; const q = hypot(P.x - B.home.x - B.x, P.z - B.home.z - B.z); near = min(near, q); far = max(far, q); range(back, M.pose.sway + M.pose.bend); range(tail, M.pose.tail); range(crest, M.pose.crest); }
    out[how] = { frozen: frozen / 60, went, near, far, back: back[1] - back[0], tail: tail[1] - tail[0], crest: crest[1] - crest[0], move: B.move }; } delete B.prowl;
  return ok(out.free.move === 'stand' && out.free.went > 0.7 && out.free.near > 0.115 * SIZE + CONFIG.player.radius && out.free.far < 1.1 && out.free.back > 0.6 && Object.values(out).every((o) => o.frozen < 0.2 && o.tail > 0.8 && o.crest > 0.08), say(out));
});

hold('a-taller-column-stops-it', "It nods three times and charges down a lane as wide as it is long to its shoulders: step out, or jump over it, and it goes by, and stops itself before the rock ends. Have one of the taller columns in its way and it runs into that instead, and is Stunned for a second.", () => {
  const S = SK().butt, out = {}, L = coast().land;
  for (const how of ['stay', 'aside', 'jump']) { const e = startHoldfast('butt', { at: [0, 0.6] }), B = e.brain, way = around(B, 0.5).find(([x, z]) => { const l = hypot(x, z), r = B.runway(x / l, z / l, S.length); return !r.stop && r.d > 0.7; }), log = record('damage_taken'); let d = 0, up = 0, edge = 0; put(e, ...way); once(B); const l = hypot(...way), n = [way[1] / l, -way[0] / l];
    whole(e, () => { if (B.move !== 'butt') return; if (how === 'aside' && B.t > B.locks(S, S.windup)) { d += WALK / 60; put(e, way[0] + n[0] * d, way[1] + n[1] * d); } if (how === 'jump') { up = B.t > S.windup - 0.05 && B.t < S.windup + 0.6 ? S.height + 0.08 : 0; put(e, way[0], way[1], up); } edge = max(edge, abs(L.at(B.home.x + B.x, B.home.z + B.z) - B.home.y)); }); out[how] = { hits: hits(log).map((q) => q.amount), dazed: B.move === 'dazed', edge, went: hypot(B.x, B.z) }; more(B); }
  const e = startHoldfast('butt', { at: [0, 0.6] }), B = e.brain, q = B.tall.map((t) => [t.x - B.home.x, t.z - B.home.z]).find(([x, z]) => B.runway(x / hypot(x, z), z / hypot(x, z), S.length).stop), l = hypot(...q); put(e, q[0] * (l - 0.32) / l, q[1] * (l - 0.32) / l); whole(e); const move = B.move; e.cool = 1e9; let n = 0; for (; n < 200 && B.move === 'dazed'; n++) step(1); const gap = hypot(B.x - q[0], B.z - q[1]);
  return ok(out.stay.hits.join() === `${S.dmg}` && !out.aside.hits.length && !out.jump.hits.length && Object.values(out).every((o) => !o.dazed && o.edge < 0.06 && o.went > 0.5) && move === 'dazed' && abs(n / 60 - S.stun) < 0.08 && gap > 0.15 && gap < 0.46, say({ ...out, move, secs: n / 60, gap }));
});

// a new jelly in its Brine: 0.35 s after a breath's white strips show it walks, at its own pace, into the nearest, and stays there; for a second breath behind the same column it goes on round it
function hider(e) {
  const B = e.brain; let [x, z] = [B.px, B.pz], breath = -1, since = 0; return () => {
    const S = SK().brine; if (B.move === 'brine' && B.breath !== breath) { breath = B.breath; since = 0; } since += 1 / 60; let best = null, d0 = 9;
    if (B.move === 'brine' && since > 0.35) for (const s of B.strips) { const on = min(S.shade - 0.06, max(0.12, (x - s.x) * s.dx + (z - s.z) * s.dz)), X = s.x + s.dx * on, Z = s.z + s.dz * on, d = hypot(X - x, Z - z); if (d < d0) { d0 = d; best = [X, Z]; } }
    if (best && d0 > 1e-4) { const v = min(d0, WALK / 60); x += (best[0] - x) / d0 * v; z += (best[1] - z) / d0 * v; } put(e, x, z);
  };
}
hold('sprays-all-but-behind-a-column', "Brine: it slams the rock and columns stand up; then it breathes in and sprays its whole ground, on the act's beat, three times, from another side each time (angry: from two sides in a row, twice). Stand still, or be at the top of your highest jump, and every breath hits you. Walk to a white strip behind a column at a new jelly's pace and none does, wherever you began; the column you hid behind breaks, but angry it holds for the second breath. The spray is seen as high as it hits.", () => {
  const S = SK().brine, { player, run } = G(), { gravity: fall, jumpHeight } = player.cfg, v = Math.sqrt(2 * fall * jumpHeight), out = { off: 0, white: true, tall: 9 };
  const go = (how, angry, at = [0, 0.45]) => { const e = startHoldfast(null, { at: [0, 0.45], angry }), B = e.brain, log = record('damage_taken'), left = [], sides = []; put(e, ...at); step(10); B.force = 'brine'; e.cool = 0; step(1); const hide = hider(e); let n = 0, breath = -1;
    whole(e, () => { if (how === 'walk') hide(); if (how === 'jump') { const b = B.breaths?.[B.breath], t = b ? B.t + 1 / 60 - (b.at - v / fall) : -1; put(e, ...at, B.move === 'brine' ? max(0, v * t - fall / 2 * t * t) : 0); }
      if (B.move === 'brine' && B.breath !== breath) { breath = B.breath; left.push(B.cover.length); if (B.aim) sides.push(B.aim.yaw); } for (const s of B.strips) out.white &&= s.m.material.progress === 1; if (B.spray.mesh.visible) out.tall = min(out.tall, B.spray.uniforms.uTall.value);
      if (hits(log).length > n) { n = hits(log).length; if (how === 'stay') { const b = run.elites.beat * 2 % 1; out.off = max(out.off, min(b, 1 - b) * B.when.Q / 2); } } }, 60, 16);
    return { hits: hits(log).map((h) => h.amount), left, sides, over: B.cover.length + B.strips.length + shownWarnings().floor.length + (B.spray.mesh.visible ? 1 : 0) }; };
  out.stay = go('stay', false); out.angry = go('stay', true); out.jump = go('jump', false); out.walk = go('walk', false); out.pair = go('walk', true); const e0 = startHoldfast(null), from = [0.3, 0.5, 0.7].flatMap((d) => around(e0.brain, d, 5)).filter(([x, z]) => e0.brain.clear(x, z)); out.from = from.length; out.caught = from.filter((at, i) => go('walk', i % 2 > 0, at).hits.length);
  const e = startHoldfast('brine', { at: [0, 0.45] }), B = e.brain, log = record('damage_taken'); step(60 * 6, () => B.spray.mesh.visible); const drawn = B.spray.mesh.visible && B.cover.length === 3, was = hits(log).length; e.clearTele(); e.state = 'idle'; e.cool = 1e9; B.cancel(); step(1); const left = shownWarnings().floor.length + shownWarnings().volume.length + B.cover.length + (B.spray.mesh.visible ? 1 : 0); step(120);
  const all = (r, n) => r.hits.length === n && r.hits.every((h) => h === S.dmg), turns = (r) => r.sides.every((a, i) => !i || abs(Math.atan2(sin(a - r.sides[i - 1]), cos(a - r.sides[i - 1]))) > 0.5);
  return ok(all(out.stay, S.times) && all(out.angry, 2 * S.angryTimes) && all(out.jump, S.times) && !out.walk.hits.length && !out.pair.hits.length && out.walk.left.join() === '3,2,1' && out.pair.left[0] === out.pair.left[1] && turns(out.walk) && turns(out.pair) && !out.walk.over && !out.pair.over && from.length >= 6 && !out.caught.length && out.white && out.tall >= S.height && out.off < 1 / 60 && drawn && !left && hits(log).length === was, say({ ...out, drawn, left }));
});

hold('its-brine-leaves-its-nose', "Its Brine comes out of its nostrils as its head whips round: its head goes from one side of its ground to the other, the other way with the next breath, and every plume leaves the way its nose points just then. The one that goes to you is out over you on the beat. It hurts only where it has got to: out at either side it hits within 0.1 s of the beat and never before it is there; and everywhere it still hurts until it has breathed out, and is still drawn till then.", () => {
  const e = startHoldfast('brine', { at: [0, 0.45] }), B = e.brain, turn = (a) => Math.atan2(sin(a), cos(a)), seen = []; let breath = -1; whole(e, () => {
    const b = B.breaths?.[B.breath], A = B.aim; if (B.move !== 'brine' || !b || !A || !B.spray.mesh.visible) return; const U = B.spray.uniforms, t = U.uWhen.value.x, u = min(1, t / U.uWhen.value.y), N = B.model.noseWay, nose = turn(Math.atan2(N.x, N.z) - A.yaw); if (B.breath !== breath) { breath = B.breath; seen.push({ way: U.uFan.value.w, from: nose, to: 0, off: 0, over: 9 }); }
    const s = seen.at(-1); if (u < 1) { s.off = max(s.off, abs(nose - U.uFan.value.w * SK().brine.half * (u * u * (3 - 2 * u) * 2 - 1))); s.to = nose; } if (U.uFan.value.w && t >= U.uWhen.value.y / 2 && s.over === 9) s.over = B.t - b.at; }, 60, 16);
  const sides = [-1, -0.5, 0, 0.5, 1].flatMap((u) => [0.45, 1.3].flatMap((d) => [0, 0.26].map((late) => { const e = startHoldfast('brine', { at: [0, 0.45] }), B = e.brain, S = SK().brine, log = record('damage_taken'); let hit = null, drawn = true; whole(e, () => {
    const b = B.breaths?.[0], A = B.aim; if (B.move !== 'brine' || B.breath !== 0 || !b || !A) return; const t = B.t + 1 / 60 - b.at, n = hits(log).length; if (hit === null && n) { const U = B.spray.uniforms, N = U.uFrom.value, P = G().player.position, W = U.uWhen.value; hit = B.t - b.at; drawn = B.spray.mesh.visible && B.spray.over(P.x, P.z) && W.x <= W.z + 0.02 && N.w > 0.9; }
    if (t < -0.3) return; B.strips.length = 0; log.length = 0; const q = A.yaw + (t < late - 0.01 ? PI : u * S.half * 0.94); put(e, A.mx + sin(q) * d, A.mz + cos(q) * d); }, 60, 3); return { u, d, late, hit, drawn }; })));
  const honest = sides.every((q) => q.hit === null || q.drawn && q.hit > -0.02 && q.hit < q.late + 0.1), met = sides.filter((q) => q.hit !== null && q.d < 1).length;
  return ok(honest && met === 10 && seen.length === SK().brine.times && seen.every((s, i) => s.from * s.way < -0.8 && s.to * s.way > 0.8 && s.off < 0.45 && s.over > -0.12 && s.over < 0 && (!i || s.way === -seen[i - 1].way)), say({ honest, met, sides, seen }));
});
hold('pays-in-its-own-rock', "What stands up where it pays a hit back is the cliff's own rock, columns snapped off aslant: they stand all over the circle and none out of it, however wide, and none so tall that it hides you for long. The first of a full round is still up when the last comes.", () => {
  const e = startHoldfast(null, { at: [0, 0.45] }), M = e.brain.stone, W = M.at.array, H = M.when.array, out = [], rock = M.mesh.material.fragmentShader.includes('basaltAt(vOn'); let most = 0;
  for (const r of [0.11, 0.2, SK().hold.widest]) { M.clear(); M.spike(0, 0, 0, r); let n = 0, far = 0, tall = 0, holes = 0; const at = []; for (let i = 0; i < H.length / 4; i++) if (H[i * 4 + 1] > 0) { n++; const d = hypot(W[i * 4], W[i * 4 + 2]), w = W[i * 4 + 3]; far = max(far, d + w); tall = max(tall, w * 2.6 * 1.5); at.push([W[i * 4], W[i * 4 + 2], w]); }
    for (let k = 0; k < 200; k++) { const a = k * 2.4, q = r * 0.9 * Math.sqrt(k / 200); if (!at.some(([x, z, w]) => hypot(x - sin(a) * q, z - cos(a) * q) < w + 0.09)) holes++; } most = max(most, n); out.push({ r, n, far, tall, holes }); }
  M.clear(); return ok(rock && out.every((o) => o.far <= o.r * 1.02 && o.tall < 0.205 && !o.holes) && most * Math.floor(SK().hold.crest / 3) <= H.length / 4, say({ rock, most, out }));
});
hold('jump-its-tail', "Come up behind it and it drags its tail to one side and whips it low through the half circle behind it. It hits you on the rock there; it passes under you in the air, and never reaches in front of it.", () => {
  const S = SK().tail, out = {}; for (const how of ['behind', 'air', 'ahead']) { const e = startHoldfast(null, { at: [0, 0.4] }), B = e.brain, log = record('damage_taken'); B.x = B.z = 0; once(B); const yaw = B.yaw = B.face, s = how === 'ahead' ? 1 : -1; put(e, sin(yaw) * 0.4 * s, cos(yaw) * 0.4 * s); step(1); const picks = how === 'behind' ? (B.last = {}, B.pick()) : null; B.yaw = yaw; B.force = 'tail'; e.cool = 0; let tip = [], most = 0; whole(e, () => { if (B.move !== 'tail') return; if (how === 'air') put(e, -sin(yaw) * 0.4, -cos(yaw) * 0.4, abs(B.t - S.windup - S.whip / 2) < 0.3 ? S.height + 0.02 : 0); if (B.t > S.windup * 0.8) { const M = B.model, a = Math.atan2(M.tip.x - M.chest.x, M.tip.z - M.chest.z) - yaw - PI; tip.push(Math.atan2(sin(a), cos(a))); most = max(most, hypot(M.tip.x - M.chest.x, M.tip.z - M.chest.z)); } }); out[how] = { hits: hits(log).map((q) => q.amount).join(), picks, swept: max(...tip) - min(...tip), most }; more(B); }
  return ok(out.behind.picks === 'tail' && out.behind.hits === `${S.dmg}` && !out.air.hits && !out.ahead.hits && out.behind.swept > 2, say(out));
});

hold('angry-its-old-skin-goes', 'Under 65% Health it drags itself along the rock and its old skin tears off in strips, and what is under that is bright. From then on half a crest is enough for it.', () => {
  const S = SK().hold, e = startHoldfast(null, { at: [0, 0.5] }), B = e.brain, M = B.model, was = [B.old, B.rage, B.need(S)]; e.hp = e.maxHp * 0.6; e.cool = 1e9; let strips = 0, move = null; for (let i = 0; i < 60 * 4; i++) { step(1); if (B.move === 'show') move = 'show'; strips = max(strips, B.peel); }
  fillCrest(e); const full = B.full; e.cool = 0; step(30, () => B.move === 'hold'); return ok(move === 'show' && e.angry && was.join() === `1,0,${S.crest}` && B.old === 0 && B.rage === 1 && strips > 1.7 && full === S.angryCrest && B.move === 'hold' && M.uniforms.uRage.value === 1, say({ move, was, old: B.old, rage: B.rage, strips, full, next: B.move }));
});

hold('climbs-over-any-edge', 'Angry it goes over the edge of the rock, out of sight, and comes up over the one nearest you, claws first, with its circle on you filling all the while; and leaps from there. Stay and it lands on you, walk on and it does not.', () => {
  const S = SK().climb, out = {}; for (const how of ['stay', 'walk']) { const e = startHoldfast('climb', { at: [0, 0.5], angry: true }), B = e.brain, log = record('damage_taken'), way = around(B, 0.4)[2]; let gone = 0, shown = 0, d = 0, jump = 0, was = null, from = null; put(e, ...way); whole(e, () => { if (B.away) gone++; if (B.over && !B.away && B.when && B.t > B.when.up) { shown++; if (how === 'walk' && B.t > B.when.up + S.windup * S.lock) d += WALK / 60; } else if (how === 'walk' && d) d += WALK / 60; if (d) { const P = G().player.position; from ||= [P.x - B.home.x, P.z - B.home.z]; put(e, from[0] + d * way[1] / 0.4, from[1] - d * way[0] / 0.4); }      // (from where it is: standing, it drifts a little)
    const H = B.model.chest; if (was && !B.away && !was.away) jump = max(jump, H.distanceTo(was.at)); was = { at: H.clone(), away: B.away }; }); out[how] = { hits: hits(log).map((q) => q.amount).join(), gone: gone / 60, shown: shown / 60, near: hypot(B.B.x - way[0], B.B.z - way[1]), jump, edges: B.edges.length }; }
  return ok(out.stay.hits === `${S.dmg}` && !out.walk.hits && out.stay.gone > 0.3 && out.stay.gone < 1 && out.stay.shown > 0.45 && out.stay.edges > 5 && out.stay.jump < 0.1 && out.walk.jump < 0.1, say(out));
});

hold('the-long-wave-knocks-it-over', 'Hanging from the edge when the long wave comes round the foot of the rock, it is knocked back up onto it and off its feet for a second, and its leap comes to nothing.', () => {
  const S = SK().climb, e = startHoldfast('climb', { at: [0, 0.5], angry: true }), B = e.brain, log = record('damage_taken'), U = coast().swell.uniforms.uLong.value, was = U.clone(); step(60 * 5, () => B.over === 1 && !B.away && B.t > B.when.up + 0.1); let t = null; for (let k = -2; k < 24 && t === null; k += 0.1) { U.set(k, 1); if (B.washed()) t = k; } step(3); const move = B.move, on = B.open(B.x, B.z, 0.06); let n = 3; for (; n < 200 && B.move === 'dazed'; n++) step(1); U.copy(was); return ok(t !== null && move === 'dazed' && on && abs(n / 60 - S.stun) < 0.12 && !hits(log).length && !shownWarnings().floor.length, say({ t, move, on, secs: n / 60, hits: hits(log).length }));
});

hold('no-spot-is-safe', 'Attack it from wherever you like and never move, on its rock, at the rim of it, or up on one of the taller columns: it gets you there. Go down the steps, off its rock, and it lies down again and nothing you do hurts it.', () => {
  const out = {}; for (const where of ['near', 'rim', 'column', 'steps']) {
    const e = startHoldfast(null, { at: [0, 0.45] }), B = e.brain, L = coast().land, P = G().player.position, log = record('damage_taken'); if (where === 'rim') { const E = B.edges[0]; put(e, E.x - E.nx * 0.05, E.z - E.nz * 0.05); } if (where === 'column') { const q = B.tall[0]; P.set(q.x, q.y + 0.001, q.z); } if (where === 'steps') { const E = B.edges[Math.floor(B.edges.length / 2)]; put(e, E.x + E.nx * 0.2, E.z + E.nz * 0.2); }
    const at = P.clone(); e.cool = 0; let n = 0; for (; n < 60 * 16 && !hits(log).length; n++) { P.copy(at); if (n % 25 === 0) e.damage(0.01); step(1); } const hp = e.hp; e.damage(5); out[where] = { secs: n / 60, hit: hits(log)[0]?.amount ?? 0, by: B.move, safe: e.hp < hp };
  }
  return ok(Object.entries(out).every(([w, o]) => (w === 'steps' ? !o.safe || o.hit : o.hit > 0)), say(out));
});

hold('never-leaves-its-rock', 'Whatever it does and wherever you stand, calm or angry, it keeps the top of its rock under it, but for when it means to go over the edge; and it is never put anywhere in one frame.', () => {
  let drop = 0, jump = 0, odd = 0, when = '', seen = new Set(); for (const angry of [false, true]) { const e = startHoldfast(null, { at: [0, 0.5], angry }), B = e.brain, L = coast().land; e.cool = 0; if (angry) B.force = 'climb';      // (left to its turn, its first climb comes 32 to 39 s into these 40)
    let a = 0, was = null; for (let i = 0; i < 60 * 40; i++) { a += 0.011; const r = 0.35 + 0.3 * sin(i * 0.004); put(e, sin(a) * r, cos(a) * r); if (i % 30 === 0) e.damage(0.001); step(1); seen.add(B.move); const M = B.model, c = M.chest; for (const p of [c, M.headAt, M.tip, M.hipsAt]) if (!Number.isFinite(p.x + p.y + p.z) || p.distanceTo(c) > 0.66 * SIZE) odd++; if (!B.over && !B.away) drop = max(drop, abs(L.at(B.home.x + B.x, B.home.z + B.z) - B.home.y)); const now = { at: c.clone(), away: B.away }; if (was && !was.away && !now.away) { const d = c.distanceTo(was.at); if (d > jump) { jump = d; when = `${B.move} ${B.t.toFixed(2)} ${(c.y - was.at.y).toFixed(3)}`; } } was = now; } }
  return ok(drop < 0.06 && jump < 0.13 && !odd && ['leap', 'bite', 'butt', 'brine', 'hold', 'climb', 'spent'].every((m) => seen.has(m)), say({ drop, jump, when, odd, seen: [...seen] }));
});

hold('holds-at-any-frame-rate', 'At 24, 30 and 50 frames a second it fights as it does at 60: the same hits, in the same time, and it never comes apart.', () => {
  const run = (fps) => { const got = []; let far = 0, secs = 0; for (const [name, angry] of [['leap', true], ['butt', false], ['brine', false], ['bite', true], ['tail', true], ['hold', false], ['climb', true]]) { const e = startHoldfast(name, { at: [0, 0.45], angry }), B = e.brain, M = B.model, log = record('damage_taken'); if (name === 'butt') once(B); secs += whole(e, () => { for (const p of [M.headAt, M.hipsAt, M.tip]) { const d = p.distanceTo(M.chest); far = Number.isFinite(d) ? max(far, d) : 9; } }, fps); more(B); got.push(hits(log).length); } return { got: got.join(), far, secs }; };
  const at = Object.fromEntries([60, 50, 30, 24].map((f) => [f, run(f)])); return ok(Object.values(at).every((r) => r.got === at[60].got && r.far < 0.66 * SIZE && abs(r.secs - at[60].secs) < 0.35), say(at));
});

hold('the-view-looks-over-the-columns', "Its fight is seen from low, so that it stands over you. With one of the taller columns right behind you the view tilts up and looks over it; what little it still comes closer, you stay in the picture and nothing stands before you, and it never jumps.", () => {
  const e = startHoldfast(null, { at: [0, 0.5] }), B = e.brain, { tpc, player } = G(), P = player.position, V = B.camera, got = []; e.cool = 1e9;
  for (const q of B.tall) { const x = q.x - B.home.x, z = q.z - B.home.z, l = hypot(x, z) || 1, X = x * (l - 0.15) / l, Z = z * (l - 0.15) / l; if (!B.open(X, Z, 0.03)) continue; put(e, X, Z); tpc.yaw = Math.atan2(x, z); let near = 9, low = 1; step(90, (i) => { put(e, X, Z); if (i > 45) { near = min(near, tpc.camera.position.distanceTo(P)); tpc.camera.updateMatrixWorld(); low = min(low, P.clone().project(tpc.camera).y); } }); got.push([near, tpc.viewPitch, low]); }
  // round the rock's far side, where one stands close behind you: the view may come in fast, never in one frame
  let jump = 0, was = null; for (let i = 0; i < 100; i++) { const a = -4.15 - i * WALK / 60 / 0.8; put(e, sin(a) * 0.8, cos(a) * 0.8); tpc.yaw = a; step(1); if (was && i > 20) jump = max(jump, tpc.camera.position.distanceTo(was)); was = tpc.camera.position.clone(); }
  return ok(got.length && got.every(([d, , y]) => d > 0.3 && y > -0.95) && got.some(([, p]) => p > V.pitch + 0.04) && jump < 0.25, say({ got, jump }));
});

// is there room for the jelly at (x, z) on the top of its rock, nothing standing in it?
const free = (B, x, z) => { const at = (p, q) => B.ground(B.home.x + p, B.home.z + q), y = at(x, z); return abs(y - B.home.y) < 0.06 && Array.from({ length: 8 }, (_, i) => i * PI / 4).every((a) => at(x + sin(a) * 0.05, z + cos(a) * 0.05) - y < 0.06); };
hold('the-view-gets-out-from-under-the-high-rock', 'The high rock beside its ground leans out over whoever stands close under it. Stand there with your back to it and the view goes overhead and out over the open ground: it never sits right on you, and you stay in the picture.', () => {
  const e = startHoldfast(null, { at: [0, 0.5] }), B = e.brain, { tpc, player } = G(), P = player.position, near = []; let views = 0, out = 0; e.cool = 1e9;
  for (let z = -0.8; z < 0.91; z += 0.085) { let x = 1; while (x > 0.4 && !free(B, x, z)) x -= 0.02; if (x <= 0.4) continue; for (const yaw of [0.3, 0.5, 0.7]) { tpc.yaw = yaw * PI; put(e, x, z); tpc.snapTo(P); for (let i = 0; i < 2; i++) { step(1); put(e, x, z); } views++; near.push(tpc.camera.position.distanceTo(P)); tpc.camera.updateMatrixWorld(); const at = P.clone().project(tpc.camera); if (max(abs(at.x), abs(at.y)) > 0.95) out++; } }
  return ok(views > 20 && min(...near) > 0.5 && !out, say({ views, near: min(...near), bad: near.filter((d) => d < 0.5).length, out }));
});

hold('the-view-eases-back-under-the-high-rock', 'When the fight ends with you under the leaning high rock, the view eases back to your own without a jump.', () => {
  const out = []; for (const z of [-0.45, 0.05, 0.25, 0.5]) {
    const e = startHoldfast(null, { at: [0, 0.5] }), B = e.brain, { tpc, player } = G(), P = player.position; e.cool = 1e9; let x = 1; while (x > 0.4 && !free(B, x, z)) x -= 0.02; tpc.yaw = PI / 2; for (let i = 0; i < 90; i++) { put(e, x, z); step(1); } const slid = tpc.slide, k = tpc.fightK; Object.defineProperty(B, 'camera', { value: null, configurable: true }); let jump = 0, was = null, n = 0;
    for (; n < 300 && tpc.fightK; n++) { put(e, x, z); step(1); if (was) jump = max(jump, tpc.camera.position.distanceTo(was)); was = tpc.camera.position.clone(); } for (let i = 0; i < 3; i++) { put(e, x, z); step(1); jump = max(jump, tpc.camera.position.distanceTo(was)); was = tpc.camera.position.clone(); } out.push({ x, z, slid, k, n, jump, still: !!tpc.fight }); delete B.camera; }
  return ok(out.some((o) => o.slid > 0.1) && out.every((o) => o.k > 0.8 && o.jump < 0.22 && !o.still), say(out));
});

hold('moves-like-one-body', 'Its hips come round after its shoulders and its tail after those, it looks at you with one eye and then the other, it blinks, a hit goes through it, and on Reduce effects a hit does not rock it.', () => {
  const e = startHoldfast(null, { at: [0, 0.6] }), B = e.brain, M = B.model; let sides = new Set(), shut = 0, late = 0, whip = 0; B.turnAt = 0; for (let i = 0; i < 60 * 14; i++) { const a = i / 60 * 0.8; put(e, sin(a) * 0.6, cos(a) * 0.6); step(1); if (abs(M.pose.hyaw) > 0.25) sides.add(Math.sign(M.pose.hyaw)); if (M.pose.lids < 0.3) shut++; late = max(late, abs(Math.atan2(sin(M.hips.yaw - B.yaw), cos(M.hips.yaw - B.yaw)))); whip = max(whip, abs(M.links[7].av)); }
  const rock = (calm) => { const f = startHoldfast(null, { at: [0, 0.6] }), q = f.brain; step(60); const was = juice.calm; juice.calm = calm; let most = 0; f.damage(20); for (let i = 0; i < 20; i++) { step(1); most = max(most, abs(q.tip.x) + abs(q.lean.x), abs(q.model.pose.roll)); } const roll = abs(q.model.pose.roll); juice.calm = was; return [most, roll, f.brain.model.pose.pitch]; };
  const [hard] = rock(false); return ok(sides.size === 2 && shut > 4 && late > 0.25 && whip > 1 && hard > 0.05, say({ sides: [...sides], shut, late, whip, hard }));
});

hold('lets-you-go', 'Leave its rock in the middle of any attack, even while it is over the edge: its Warnings go, it is seen again, whole and on its rock, and it goes back to its spot and lies down. Come back and it fights on.', () => {
  const out = {}; for (const [name, at] of [['leap', 0.8], ['bite', 0.5], ['butt', 0.95], ['brine', 1], ['brine', 3], ['hold', 1.3], ['climb', 0.9], ['climb', 1.6]]) {
    const e = startHoldfast(name, { at: [0, 0.5], angry: name === 'climb' }), B = e.brain, L = coast().land, T = L.tops[e.spec.top], P = G().player.position; step(60 * 4, () => B.move === name && B.t >= at); const from = [B.move, B.away]; P.x = T.x - 2.6 * T.sx; P.z = T.z - 2.6 * T.sz; P.y = L.at(P.x, P.z) + 0.001; step(60 * 5); const left = shownWarnings().floor.length;
    step(60 * 12); const M = B.model, home = hypot(B.x, B.z), whole_ = M.hipsAt.distanceTo(M.chest) < 0.25 * SIZE && M.skin.visible; put(e, 0, 0.5); e.cool = 1e9; step(90); e.cool = 0; step(60 * 2, () => e.state === 'windup'); out[`${name} ${at}`] = { from, left, home, whole: whole_, fell: abs(M.chest.y - B.home.y) < 0.2, again: e.state };
  }
  return ok(Object.values(out).every((o) => o.from[0] !== 'stand' && !o.left && o.home < 0.05 && o.whole && o.fell && o.again === 'windup') && out['climb 0.9'].from[1], say(out));
});

hold('ends-where-its-rock-does', "What it throws along the rock ends at the rock's edge: its Brine and its tail draw nothing further than 15 cm above or below the ground it stands on, and hurt nothing there.", () => {
  const out = {}, L = coast().land; for (const name of ['brine', 'tail']) {
    const e = startHoldfast(null, { at: [0, 0.45] }), B = e.brain, E = B.edges[Math.floor(B.edges.length / 2)], x = E.x + E.nx * 0.15, z = E.z + E.nz * 0.15; B.x = E.x - E.nx * 0.27; B.z = E.z - E.nz * 0.27; B.yaw = Math.atan2(E.nx, E.nz) + (name === 'tail' ? PI : 0); if (name === 'tail') put(e, x, z); else put(e, B.x + E.nx * 0.2, B.z + E.nz * 0.2); const low = B.home.y - L.at(B.home.x + x, B.home.z + z); B.sense(0, G().player.position, true); const log = record('damage_taken'); B.begin(name); e.state = 'windup'; let cut = [];
    // held level with it, out over the drop: only that there is no rock there keeps it off you
    for (let i = 0; i < 60 * 10 && e.state === 'windup'; i++) { if (name === 'tail' || B.breath >= 0) put(e, x, z, low); step(1); for (const w of e.tele) if (w.material.uniforms.uCut) cut.push(w.material.uniforms.uCut.value); } out[name] = { low, hits: hits(log).length, cut: min(...cut), breath: B.breath };
  }
  return ok(out.brine.breath >= 0 && Object.values(out).every((o) => o.low > 0.16 && !o.hits && o.cut === 0.15), say(out));
});

hold('keeps-what-you-land', "A Burn or a Poison lights no spine: only hits that land do. Over the edge, out of sight, nothing hurts it or is kept. What it kept of you up on a taller column it gives back up there, even for a single hit.", () => {
  const S = SK().hold, e = startHoldfast(null, { at: [0, 0.5] }), B = e.brain; e.cool = 1e9; for (let i = 0; i < 5; i++) { e.damage(1, '#fff', { tick: true }); e.damage(1, '#fff', { dot: true }); step(20); } const ticks = B.full; e.damage(1); const landed = B.full;
  const f = startHoldfast('climb', { at: [0, 0.5], angry: true }), C = f.brain; step(60 * 5, () => C.away); const hp = f.hp, full = C.full; f.damage(5); const hidden = f.hp === hp && C.full === full;
  const out = B.tall.map((q) => { const g = startHoldfast(null, { at: [0, 0.45] }), D = g.brain, P = G().player.position, log = record('damage_taken'); P.set(q.x, q.y + 0.001, q.z); step(2); g.damage(0.01); D.force = 'hold'; g.cool = 0; whole(g, () => P.set(q.x, q.y + 0.001, q.z)); return hits(log).map((h) => h.amount).join(); });
  return ok(!ticks && landed === 1 && hidden && out.length && out.every((h) => h === `${S.dmg}`), say({ ticks, landed, hidden, out }));
});

hold('is-cheap-to-draw', 'It is two draws, its body and the dark under it, what it breaks is one more, there only while something is broken, and what it sprays one more, there only while it does. Its body is under 36,000 triangles up close, under 10,000 from where you play it and under 3,000 from far off, all out of one index. Nothing is built again when it changes or heals.', () => {
  const e = startHoldfast(null, { at: [0, 0.5] }), B = e.brain, tris = (m) => m.geometry.index.count / 3 * (m.geometry.instanceCount && m.geometry.instanceCount !== Infinity ? m.geometry.instanceCount : 1), all = [], draws = () => B.model.holder.children.filter((m) => m.visible).length; const calm = draws(); B.model.holder.traverse((m) => m.isMesh && all.push([m.name, tris(m)])); const geos = B.model.holder.children.map((m) => m.geometry.uuid).join(); B.force = 'leap'; e.cool = 0; whole(e); const broken = draws(); step(60 * 7); const mended = draws();
  const skin = B.model.skin, cuts = skin.geometry.userData.cuts.map((n) => n / 3), drawn = {}, eye = G().APT.camera.clone(), look = (d, high) => { const c = skin.boundingSphere.center, fake = { domElement: { height: high } }; eye.position.set(c.x, c.y, c.z + d); eye.updateMatrixWorld(); skin.onBeforeRender(fake, null, eye); return skin.geometry.drawRange.count / 3; }; drawn.close = look(0.35, 1080); drawn.play = look(1.1, 585); drawn.far = look(6, 585); look(1, 1080);
  return ok(calm === 2 && broken === 3 && mended === 2 && cuts[0] < 36000 && cuts[1] < 10000 && cuts[2] < 3000 && drawn.close === cuts[0] && drawn.play === cuts[1] && drawn.far === cuts[2] && geos === B.model.holder.children.map((m) => m.geometry.uuid).join(), { calm, broken, mended, cuts, drawn, all });
});

hold('lets-go', 'Beaten, everything it still held goes up out of its crest, and it is well from its nose to its tail. Its high ground wakes. It hurts nobody again: it goes over the edge into the sea, comes back up, and lies on the highest column facing the dawn, small crabs on its back; it nods when you come up to it.', () => {
  const e = startHoldfast('brine', { at: [0, 0.5] }), B = e.brain, J = coast(), top = e.spec.top, log = record('damage_taken'), did = new Set(), q = B.tall.reduce((a, b) => (b.y > a.y ? b : a)); step(40); e.damage(9999); step(1); const left = shownWarnings().floor.length, waking = J.freeing[top]; let sick = 1, wet = 0, away = 0, bask = 0, crabs = 0, nods = 0, bad = 0, on = 9, faces = 9, t = 0;
  for (; t < 60 * 70; t++) { step(1); did.add(B.move); sick = B.sick; wet = max(wet, B.wet); if (B.away) away++; if (B.move === 'greet') nods++; for (const p of [B.model.chest, B.model.tip]) if (!Number.isFinite(p.x + p.y + p.z)) bad++; if (B.move === 'bask' && ++bask > 420) { crabs = B.life.crabs.filter((c) => c.on === 1).length; on = hypot(B.home.x + B.x - q.x, B.home.z + B.z - q.z); faces = abs(Math.atan2(sin(B.life.dawn - B.yaw), cos(B.life.dawn - B.yaw))); if (crabs === 4) break; } }
  put(e, B.x - 0.3, B.z); step(30); B.life.met = 0; B.life.day = B.life.wait(9); B.play('amble', 9e9, {}); for (let i = 0; i < 60 * 9 && !nods; i++) { put(e, B.x + 0.3, B.z); step(1); if (B.move === 'greet') nods++; }
  return ok(left === 0 && waking && sick === 0 && away > 60 && wet > 0.9 && bask > 60 && crabs === 4 && on < 0.06 && faces < 0.15 && nods && !bad && !hits(log).length && did.has('over'), say({ left, waking, sick, away: away / 60, wet, secs: t / 60, crabs, on, faces, nods, bad, did: [...did] }));
});

story('coast/some-columns-stand-taller', {
  about: "On the Black Stair's top a few columns never broke off level with the rest: in clumps wide apart, off the trail and the river, solid to the jelly, with room to walk all round the middle.",
  coast: true, setup() { fresh({ bubbles: false, elites: false }); },
  play() { const J = coast(), T = J.land.tops.find((t) => t.make === 'columns'), all = J.rocks.tall, { player } = G(), up = all.map((q) => q.y - T.y), mid = min(...all.map((q) => hypot(q.x - T.x, q.z - T.z))), q = all.reduce((a, b) => (b.y > a.y ? b : a)); tp(q.x, q.y + 0.04, q.z); step(40); const P = player.position, on = abs(P.y - q.y) < 0.02; const apart = max(...all.map((a) => max(...all.map((b) => hypot(a.x - b.x, a.z - b.z)))));
    return ok(all.length >= 4 && up.every((h) => h > 0.07 && h < 0.2) && mid > 0.45 && apart > 0.8 && on, say({ n: all.length, up, mid, apart, on, at: P.y - q.y })); },
});
