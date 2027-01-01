// Stories: the Broodkeeper's fight (src/broodkeeper.js), the Morrowstrand's sea dragon father, on coast number 7. Once he is well: ./broodkeeper-life.js.
// Shared helpers are in ./kit.js; src/stories.js imports this file in order.
import * as THREE from 'three';
import { Broodkeeper } from '../broodkeeper.js';
import { NEVER, along, inside } from '../broodkeeper-eight.js';
import { makeCoast } from '../coast-land.js';
import { buildRocks } from '../coast-rocks.js';
import { lightFrom } from '../coast-horizon.js';
import { CONTENT } from '../content.js';
import { PLAYER } from '../events.js';
import { EVERY_ATTACK, G, V, brood, broodSpot, checkAttack, fresh, holdJelly, ok, record, shownWarnings, startBrood, step, story, tp } from './kit.js';

const SK = () => CONTENT.elites.broodkeeper.skills, { sin, cos, hypot, abs, max, min, PI, atan2 } = Math, wrap = (a) => atan2(sin(a), cos(a));
const hits = (log) => log.filter((d) => d.source === 'broodkeeper' && d.targetId === PLAYER && !d.touch).map((d) => d.amount);
const say = (o) => JSON.parse(JSON.stringify(o, (_, v) => (typeof v === 'number' ? +v.toFixed(3) : v)));
const bkStory = (name, about, play, more = {}) => story('coast/broodkeeper-' + name, { about, coast: true, setup() { fresh({ bubbles: false, lash: false }); }, play, ...more });
// put the held jelly at (x, z) from the middle of his ground, `up` m over it
function put(e, x, z, up = 0) { const P = G().player.position, B = e.brain; P.x = B.home.x + x; P.z = B.home.z + z; P.y = B.jungle.land.at(P.x, P.z) + 0.001 + up; }
// play one attack to its end; each(i) runs before every frame
function whole(e, each = () => {}, most = 900, fps = 60) {
  let began = false, n = 0; for (; n < most; n++) { each(n); G().GAME.step(1 / fps); began ||= e.state === 'windup'; if (began && e.state === 'idle') break; }
  e.cool = 1e9; return n;
}
// where (x, z) is over a Warning that shows, or will be by the time its hit lands
function under(B, x, z, r) {
  const S = SK()[B.move], lane = (L, len, dx, dz) => { const s = (x - L.x) * dx + (z - L.z) * dz; return s > -r && s < len + r && abs((x - L.x) * dz - (z - L.z) * dx) < S.width / 2 + r; };
  if (B.move === 'sip') return !!B.lane?.warn && lane(B.lane, B.lane.len, B.lane.dx, B.lane.dz);
  if (B.move === 'whistle') return B.rows.some((R) => { if (!R.warn) return false; const h = B.wall.holes[R.i], dx = sin(B.aim), dz = cos(B.aim); return lane({ x: h.x + dx * 0.03, z: h.z + dz * 0.03 }, R.len, dx, dz); });
  if (B.move === 'drift') { if (!B.cone) return false; const d = hypot(x - B.x, z - B.z); return d < S.reach + r && abs(wrap(atan2(x - B.x, z - B.z) - B.aim)) < S.half + Math.asin(min(1, r / max(d, r))); }
  if (B.move === 'swing') return !!B.curve?.warn && B.curve.pts.some((p) => hypot(p.x - x, p.z - z) < S.width / 2 + r);
  if (B.move === 'curl') { const d = hypot(x - B.x, z - B.z), on = (R) => { const dx = sin(R.a), dz = cos(R.a), s = (x - B.x) * dx + (z - B.z) * dz; return s > 0 && s < R.len + r && abs((x - B.x) * dz - (z - B.z) * dx) < S.quillWidth / 2 + r; }; return B.ringed ? d < S.radius + r || B.rays.some(on) : B.quills.some((q) => on({ a: atan2(q.dx, q.dz), len: q.len })); }
  if (B.move === 'eight') return B.loops.some((L, k) => L && inside(B.figure, k % 2 ? -1 : 1, x, z, r)) || Array.from({ length: 48 }, (_, i) => along({ ...B.figure, mid: NEVER }, i / 24 * PI, {})).some((p) => hypot(p.x - x, p.z - z) < S.width / 2 + r);
  return false;
}
// A jelly that reads the floor and nothing else: it sees a Warning `late` s after it shows, swims at four fifths of a new jelly's speed, never dashes or jumps, and goes the shortest way out of it
function follower(e, late = 0.25) {
  const B = e.brain, p = G().player.cfg, v = p.walkSpeed * 0.8 / 60, r = (p.radius ?? 0.031) + 0.012; let x = B.px, z = B.pz, seen = 0;
  return () => {
    seen = under(B, x, z, r) ? seen + 1 / 60 : 0;
    if (seen > late) { let best = null, far = 9; for (let k = 0; k < 24; k++) for (let d = 0.04; d < min(far, 0.6); d += 0.04) { const gx = x + sin(k * PI / 12) * d, gz = z + cos(k * PI / 12) * d; if (!under(B, gx, gz, r) && B.level(gx, gz, 0.09)) { far = d; best = k * PI / 12; } } if (best !== null) { x += sin(best) * v; z += cos(best) * v; } }
    put(e, x, z);
  };
}

bkStory('keeps-his-eggs-by-the-arch', 'He has the Comb to himself: before he knows of you he hangs by the arch in the low wall, bent round his eggs, both eyes on them. Come up onto his ground and his head comes up, he calls out, all the weed bows, and he turns side on, one eye on you and one on his eggs.', () => {
  const e = brood(), B = e.brain, M = B.model; step(40); const A = B.arch, alone = B.move, by = hypot(B.x - A.x, B.z - A.z), low = B.pose.head, both = B.eyes.join(), P = broodSpot(0, 0.35); tp(P.x, P.y, P.z); holdJelly(); e.cool = 1e9;
  let high = -9, bow = 0; for (let k = 0; k < 150; k++) { step(1); high = max(high, B.pose.head); bow = max(bow, hypot(M.clumps[0].sway.x, M.clumps[0].sway.z)); } step(60); const side = abs(wrap(B.yaw - B.toward));
  return ok(G().run.stage.elites.filter((o) => o.top === e.spec.top).length === 1 && alone === 'alone' && by < 0.35 && both === '1,1' && high > low + 0.6 && bow > 0.05 && B.met && B.move === 'stand' && B.eyes.join() !== both && side > 0.7 && side < 1.7 && B.far < 0.8, say({ alone, by, low, high, bow, move: B.move, eyes: B.eyes, side, far: B.far }));
});

bkStory('every-attack-warns', 'Each of his attacks shows a floor shape with a volume over it, the two filling together, builds no shader, and leaves no Warning behind.', () => {
  const out = {}, bad = [];
  for (const [name, a] of Object.entries(EVERY_ATTACK.coast.broodkeeper)) { const r = out[name] = checkAttack('broodkeeper', name, a); if (!(r.shown && r.filling && r.gone && r.newShaders === 0)) bad.push(name); }
  return ok(!bad.length, { bad, ...out });
});

bkStory('picks-by-where-you-are', 'Every third attack is the whistle. Come within a stride of him and he curls up; else it is one of the other four, never the same twice running, and all of them come round.', () => {
  const e = startBrood(null), B = e.brain, out = []; B.count = 0; for (let i = 0; i < 24; i++) { B.clock += 0.77; B.far = i < 18 ? 0.5 : 0.2; out.push(B.pick()); }
  const third = out.every((a, i) => (a === 'whistle') === (i % 3 === 2)), twice = out.some((a, i) => i && a === out[i - 1]), all = new Set(out.slice(0, 18)).size === 5, near = out.slice(18).filter((a) => a === 'curl').length;
  return ok(third && !twice && all && near >= 2, { out });
});

bkStory('can-be-read', 'A jelly that only reads the floor, swims at four fifths of its speed, reacts a quarter of a second late and never dashes or jumps is hit by none of his attacks, calm or angry, from any side; one that stands still is hit by each.', () => {
  const out = {}, bad = [];
  for (const name of ['sip', 'whistle', 'drift', 'swing', 'curl', 'eight']) for (const angry of [false, true]) for (const at of name === 'curl' ? [[0.1, 0.1], [-0.2, 0.3]] : [[0, 0.35], [0.35, 0.1], [-0.4, 0.5]]) {
    const run = (reads) => { const e = startBrood(null, { at, angry }), B = e.brain; if (name === 'curl') { put(e, B.x + sin(B.toward) * 0.2, B.z + cos(B.toward) * 0.2); step(1); } B.force = name; e.cool = 0; step(1); const log = record('damage_taken'); whole(e, reads ? follower(e) : () => {}); return hits(log); };
    const k = `${name}${angry ? ' angry' : ''} ${at}`, still = run(false), read = run(true); out[k] = [still.join(), read.join()]; if (!still.length || still.some((h) => h !== SK()[name].dmg && h !== SK()[name].quillDmg) || read.length) bad.push(k);
  }
  return ok(!bad.length, say({ bad, ...out }));
});

bkStory('sip-draws-you-in', 'Sip: his head tips back and every leaf lies flat along him; then whatever is in the lane is dragged to his mouth, faster than you swim, and it snaps shut on you. Out of the lane nothing pulls. A jelly in the air over it is not taken, nor one on his side of where it begins.', () => {
  const S = SK().sip, run = (off, up, on = 0.35) => { const e = startBrood('sip', { at: [0, 0.5], hold: false }), B = e.brain, p = G().player.position, log = record('damage_taken'); let flat = 0, tip = -9, drawn = 0, from = null;
    whole(e, () => { flat = max(flat, B.pose.flat); if (B.move !== 'sip') return; const { w, h } = B.when; tip = max(tip, B.t < w ? B.pose.head : -9); if (B.t < w - 1 / 60 && (off || up || on < 0)) { if (B.lane && B.t > w * S.lock) put(e, B.lane.x + B.lane.dx * on + B.lane.dz * off, B.lane.z + B.lane.dz * on - B.lane.dx * off, up); } else if (up && B.t < h + 0.02) put(e, B.lane.x + B.lane.dx * 0.35, B.lane.z + B.lane.dz * 0.35, up); from ??= B.t >= w ? B.far : null; if (from !== null && B.t < h - 0.12) drawn = from - B.far; });
    return { hits: hits(log), flat, tip, drawn, y: p.y }; };
  const mid = run(0, 0), side = run(S.width, 0), over = run(0, 0.16), behind = run(0, 0, -0.09);
  return ok(mid.hits.join() === String(S.dmg) && mid.flat > 0.8 && mid.tip > -0.6 && mid.drawn > 0.15 && S.pull > G().player.cfg.walkSpeed * 1.5 && !side.hits.length && abs(side.drawn) < 0.08 && !over.hits.length && !behind.hits.length, say({ mid, side, over, behind }));
});

bkStory('whistle-leaves-him-counting', "Whistle: he puts his mouth to the wall and one hole of it after another shows its lane and lets the wind go. Stand before the hole that has just blown and none of it touches you. Then he turns his back to you and counts his eggs for the whole of his opening: nothing comes, and your hits do their normal damage.", () => {
  const S = SK().whistle, out = {};
  for (const angry of [false, true]) {
    const e = startBrood(null, { angry }), B = e.brain, log = record('damage_taken'), H = B.wall.holes; B.force = 'whistle'; e.cool = 0; const rang = []; let first = null, reach = 0;
    whole(e, () => { if (B.move !== 'whistle') return; const dx = sin(B.aim), dz = cos(B.aim), rows = B.rows; first ??= rows[1].i; reach = max(reach, B.pose.breath); const gone = rows.filter((R) => B.t > R.at + 0.02), h = H[gone.length ? gone.at(-1).i : rows.at(-1).i === rows[0].i ? 3 - rows[0].i : rows.at(-1).i]; for (const R of gone) if (!rang.includes(R)) rang.push(R); put(e, h.x + dx * 0.4, h.z + dz * 0.4); });
    const missed = !hits(log).length, order = rang.map((R) => R.i).join(''), move = B.move; let back = 0, busy = 0, n = 0; step(40); const hp = e.hp; e.damage(10); const took = hp - e.hp; e.cool = 1e9;
    for (n = 40; n < 300 && B.move === 'count'; n++) { step(1); back = max(back, B.move === 'count' && B.t > 0.7 ? 3.2 - abs(wrap(B.yaw - B.toward)) : 0); busy += shownWarnings().floor.length; }
    out[angry ? 'angry' : 'calm'] = { missed, order, move, secs: n / 60, took, back, busy, reach };
  }
  const { calm: c, angry: a } = out, good = (q, secs) => q.missed && q.move === 'count' && abs(q.secs - secs) < 0.1 && q.took === 10 && !q.busy && q.back < 1.4 && q.reach > 1;
  return ok(good(c, S.count) && good(a, S.angryCount) && ['0123', '3210'].includes(c.order) && a.order.length === 7 && a.order === [...a.order].reverse().join(''), say(out));
});

bkStory('drift-hides-him-in-the-weed', "Drift: he goes out, and there is one clump of weed more. While he is in it nothing finds him and his Health bar is gone, unless you come close. When the wind comes over all the weed bows together, and he bows late. Hit him then and he is Stunned; leave him and his eggs light up and he strikes.", () => {
  const S = SK().drift, e = startBrood('drift', { at: [0, 0.4] }), B = e.brain, M = B.model, log = record('damage_taken'); let bar = true, hidden = 0, glow = 0, weed = 0, real = 0, tr = 0, tw = 0, blew = -9;
  whole(e, () => {
    if (B.move !== 'drift') return; const { out, w } = B.when; if (B.t > out + 0.05 && B.t < w) { hidden += B.hidden && e.immune ? 1 / 60 : 0; bar &&= !e.bar.visible; }
    if (B.t >= w) glow = max(glow, B.pose.glow); if (B.bowed !== blew && B.t > out + S.come + 0.1 && B.t < w - 0.5) { blew = B.bowed; weed = real = 0; tr = tw = 0; }
    if (blew > 0 && B.t < w) { const a = hypot(M.clumps[0].sway.x, M.clumps[0].sway.z) / M.clumps[0].tall, b = hypot(M.self.sway.x, M.self.sway.z) / M.self.tall, s = B.clock - B.bowed; if (a > weed) { weed = a; tw = s; } if (b > real) { real = b; tr = s; } }
  });
  const struck = hits(log), f = startBrood('drift', { at: [0, 0.4] }), F = f.brain, hp = f.hp, quiet = record('damage_taken'); let safe = 0, near = false;
  for (let i = 0; i < 400 && F.move !== 'stun'; i++) { step(1); if (F.move === 'drift' && F.t > F.when.out + S.come + 0.2 && F.t < F.when.w) { if (!near) { f.damage(10); safe = hp - f.hp; near = true; put(f, F.x + sin(F.toward) * 0.3, F.z + cos(F.toward) * 0.3); step(2); } f.damage(10); } }
  const took = hp - f.hp, stun = F.move; let n = 0; for (; n < 200 && F.move === 'stun'; n++) step(1); const g = startBrood('drift', { angry: true }), places = new Set(); whole(g, () => { if (g.brain.move === 'drift' && g.brain.t > g.brain.when.out + 0.1) places.add(g.brain.round); });
  return ok(bar === true && hidden > 1.5 && glow > 0.7 && struck.join() === String(S.dmg) && abs(real - weed) < 0.08 && tr - tw > 0.25 && safe === 0 && took === 10 && stun === 'stun' && abs(n / 60 - S.stun) < 0.1 && !hits(quiet).length && places.size === S.angryTimes, say({ bar, hidden, glow, struck, weed: [weed, tw], him: [real, tr], safe, took, stun, secs: n / 60, places: places.size }));
});

bkStory('swing-goes-out-and-back', 'Swing: his tail takes hold of the arch and he leans out over the sea behind it; then he comes over the curved strip through you, turns, and goes back the same way. Stand there and he hits you both ways; jump him each time and neither does; he never leaves the strip he showed.', () => {
  const S = SK().swing, run = (hop) => { const e = startBrood('swing', { at: [0, 0.35] }), B = e.brain, log = record('damage_taken'), x = B.px, z = B.pz; let off = 0, held = 9, far = 0;
    whole(e, () => { if (B.move !== 'swing') return; const { g, w, h, b, e: home } = B.when, d = hypot(B.x - x, B.z - z); if (B.t > g + 0.5 && B.t < w - 0.05) held = min(held, B.model.tailAt.distanceTo(V(B.home.x + B.arch.x, B.home.y + B.arch.y, B.home.z + B.arch.z))); if (B.t > w + 0.2 && B.t < home) { off = max(off, min(...B.curve.pts.map((p) => hypot(p.x - B.x, p.z - B.z)))); far = max(far, d); } put(e, x, z, hop && B.t > w && d < 0.55 ? 0.15 : 0); });
    return { hits: hits(log), off, held, far, home: hypot(B.x - B.arch.x, B.z - B.arch.z) }; };
  const stood = run(false), hopped = run(true); return ok(stood.hits.join() === `${S.dmg},${S.dmg}` && !hopped.hits.length && stood.off < 0.05 && stood.held < 0.2 && stood.home < 0.4, say({ stood, hopped }));
});

bkStory('curl-is-a-ball-of-spines', 'Curl: he draws a breath and rolls up, then every spine stands out: a Blast that hits inside its circle, over a small jump too, and not just outside it.', () => {
  const S = SK().curl, r = G().player.cfg.radius ?? 0.031, out = {}; let ruff = 0, breath = 0;
  for (const [name, d, up] of [['in', S.radius + r - 0.02, 0], ['up', 0.12, 0.09], ['out', S.radius + r + 0.02, 0]]) { const e = startBrood('curl', { at: [0, 0.3] }), B = e.brain, log = record('damage_taken'), a = B.toward; whole(e, () => { if (B.move !== 'curl') return; if (B.t < B.when.w + 0.02) put(e, B.x + sin(a) * d, B.z + cos(a) * d, up); breath = max(breath, B.t < B.when.w ? B.pose.breath : 0); ruff = max(ruff, B.pose.ruff); }); out[name] = hits(log).join(); }
  return ok(out.in === String(S.dmg) && out.up === String(S.dmg) && out.out === '' && breath > 1.5 && ruff > 3, say({ ...out, breath, ruff }));
});

bkStory('tears-his-leaves-off', 'Under 65% Health his leaves tear off and take root: three false clumps that keep time with the rest, and he is thinner. He is not hurt by it and hurts nobody, and it happens once.', () => {
  const e = startBrood(null), B = e.brain, M = B.model, log = record('damage_taken'), had = M.clumps.filter((c) => c.grown > 0.9).length; e.hp = e.maxHp * 0.6; let tore = 0, was = B.move; for (let i = 0; i < 60 * 8; i++) { step(1); if (B.move !== was) { was = B.move; tore += was === 'tear'; } }
  return ok(had === 5 && tore === 1 && M.torn === 1 && M.clumps.filter((c) => c.grown > 0.9).length === 8 && M.fat < 0.9 && e.angry && !hits(log).length && e.hp === e.maxHp * 0.6, say({ had, tore, torn: M.torn, now: M.clumps.filter((c) => c.grown > 0.9).length, fat: M.fat }));
});

bkStory('real-bubbles-reach-him', "The jelly's own Bubbles find him and take his Health from as far as a new jelly can reach, as he sways and as he counts.", () => {
  const e = startBrood(null, { at: [0, 0.2], bubbles: true }), hp = e.hp; step(60 * 5); const sways = hp - e.hp, f = startBrood('whistle', { at: [0, 0.2], bubbles: true }), F = f.brain; whole(f, () => { if (F.move === 'whistle') put(f, F.x + sin(F.toward) * 0.26, F.z + cos(F.toward) * 0.26); }); const was = f.hp; step(100);
  return ok(sways > 0 && f.hp < was, { sways, counts: was - f.hp });
});

bkStory('keeps-to-his-own-ground', 'Through a minute of his fight, wherever you go on his ground, he stays over it: never past its edge but for his swing and his arch, never through his wall, and nothing of him leaps between two frames.', () => {
  const e = startBrood(null, { at: [0.3, 0.4] }), B = e.brain, did = new Set(); let out = 0, wall = 9, leap = 0, x = B.x, z = B.z, yaw = B.yaw, spun = 0; e.cool = 0.5; e.hp = e.maxHp * 0.7;
  for (let i = 0; i < 60 * 60; i++) {
    if (i === 1500) e.hp = e.maxHp * 0.6; const a = i * 0.004; put(e, sin(a) * 0.45, cos(a) * 0.45); if (!B.level(B.px, B.pz)) put(e, 0, 0); step(1); did.add(B.move); const swing = B.move === 'swing', gone = B.pose.hide > 0.5;
    if (!swing) { out = max(out, hypot(B.x, B.z)); wall = min(wall, B.ahead(B.x, B.z)); } if (!gone) { leap = max(leap, hypot(B.x - x, B.z - z) * 60); spun = max(spun, abs(wrap(B.yaw - yaw)) * 60); } x = B.x; z = B.z; yaw = B.yaw;
  }
  return ok(['sip', 'whistle', 'drift', 'swing', 'count', 'tear'].every((q) => did.has(q)) && out < 1.35 && wall > 0.02 && leap < 4.6 && spun < 40, say({ did: [...did], out, wall, leap, spun }));
});

bkStory('blows-you-off-his-wall', 'His wall is no place to beat him from: up on it, by the arch or at the other end, the weed bows and a breath later the wind has you down on his ground again. Jump up as often as you like, and it is quicker each time.', () => {
  const e = startBrood(null, { hold: false }), B = e.brain, W = B.jungle.rocks.pipes, P = G().player.position, out = [];
  for (const t of [-0.25, 0.1, 0.45].map((q) => q * W.side)) {
    const at = W.along(t); let most = 0, stay = 0, bowed = 0, first = null; put(e, 0, 0); step(60); step(180, () => !B.gust); B.perch = 0;      // (down on his ground until the last gust is over)
    for (let i = 0, down = 99; i < 60 * 12; i++) { if (down > 20) { tp(at.x, B.home.y + 0.42, at.z); down = 0; } step(1); const up = P.y > B.home.y + 0.12; if (up) { stay++; bowed = max(bowed, B.gust); down = 0; } else { first ??= stay; most = max(most, stay); stay = 0; down++; } }
    out.push({ t, first: first / 60, most: most / 60, bowed, inland: B.ahead(P.x - B.home.x, P.z - B.home.z) });
  }
  return ok(out.every((o) => o.first > 0.6 && o.most < 1.8 && o.bowed > 1), say({ out }));
});

bkStory('strikes-only-over-ground', 'Stand near the brink and what he strikes with ends where the ground does: no Warning of the drift, the sip, the whistle or the curl hangs down the cliff.', () => {
  const e = startBrood(null), B = e.brain, out = [], v = V(); let worst = 0;
  const edge = Array.from({ length: 8 }, (_, i) => { const a = i * PI / 4; let d = 0; while (B.firm(sin(a) * (d + 0.02), cos(a) * (d + 0.02), 0.05)) d += 0.02; return [sin(a) * d, cos(a) * d]; });
  for (const name of ['drift', 'sip', 'whistle', 'curl']) for (const [x, z] of edge) {
    put(e, x, z); step(30); if (name === 'curl') { B.x = x * 0.95; B.z = z * 0.95; } B.force = name; e.cool = 0; let low = 0;
    whole(e, () => { put(e, x, z); const w = B.move === 'sip' ? B.lane?.warn : B.move === 'whistle' ? B.rows.find((R) => R.warn)?.warn : B.move === 'curl' ? B.ringed : B.cone; if (!w) return; const m = w[0], a = m.geometry.attributes.position; m.updateMatrixWorld(); for (let i = 0; i < a.count; i += 3) { v.fromBufferAttribute(a, i).applyMatrix4(m.matrixWorld); low = max(low, B.home.y - B.jungle.land.at(v.x, v.z)); } }, 420);
    worst = max(worst, low); if (low > 0.14) out.push({ name, x, z, low });
  }
  return ok(!out.length, say({ worst, out }));
});

bkStory('a-burn-does-not-find-him', 'A Burn or a Poison on him goes on while he hides, and does not give him away: he still strikes out of the weed. A real hit once he shows still Stuns him.', () => {
  const go = (feedback) => { const e = startBrood('drift'), B = e.brain; put(e, 0, 0); step(2); let glow = 0, stun = false; for (let i = 0; i < 420; i++) { if (i % 15 === 0) e.damage(0.5, '#fff', feedback); step(1); glow = max(glow, B.pose.glow); stun ||= B.move === 'stun'; if (e.state === 'idle') break; } e.cool = 1e9; return { glow, stun }; };
  const burn = go({ dot: true }), tick = go({ tick: true }), hit = go({}); return ok(!burn.stun && burn.glow > 0.8 && !tick.stun && hit.stun, say({ burn, tick, hit }));
});

bkStory('his-tail-stays-out-of-the-ground', 'Whatever he does, his tail and his snout may skim the ground, and never go into it: there is air under every point of him. Nor does his head snap round where he bends off it.', () => {
  const out = {}; for (const name of ['sip', 'whistle', 'drift', 'swing', 'curl', 'eight']) { const e = startBrood(name), B = e.brain, M = B.model; let low = 9, snap = 0, was = null; whole(e, () => { const t = M.nodes[1].t.clone(); if (B.pose.hide > 0.3) was = null; else { if (was) snap = max(snap, t.angleTo(was)); was = t; } if (B.pose.up < 0.5) for (const q of M.nodes) if (B.level(q.p.x - B.home.x, q.p.z - B.home.z)) low = min(low, q.p.y - B.jungle.land.at(q.p.x, q.p.z)); }); out[name] = [low, snap]; }
  return ok(Object.values(out).every(([low, snap]) => low > 0.004 && snap < 0.8), say(out));
});

bkStory('same-on-a-slow-phone', 'At 24, 30 and 60 frames a second each attack takes as long, hits as often and leaves him in the same place.', () => {
  const out = {}, bad = [];
  for (const name of ['sip', 'whistle', 'drift', 'swing', 'curl', 'eight']) {
    const rows = [24, 30, 60].map((fps) => { const e = startBrood(null), B = e.brain, log = record('damage_taken'); if (name === 'curl') { put(e, B.x + sin(B.toward) * 0.2, B.z + cos(B.toward) * 0.2); step(1); } B.force = name; e.cool = 0; const P = G().player.position, p = P.clone(), n = whole(e, name === 'eight' ? () => { P.x = p.x; P.z = p.z; } : () => {}, fps * 12, fps);      // (his eight knocks you from loop to loop: held where it was, or it is where you land that is counted)
      return { hits: hits(log).join(), secs: n / fps, x: B.x, z: B.z }; });
    out[name] = rows; const [a, b, c] = rows; if (new Set(rows.map((r) => r.hits)).size > 1 || !a.hits || max(a.secs, b.secs, c.secs) - min(a.secs, b.secs, c.secs) > 0.12 || max(hypot(a.x - c.x, a.z - c.z), hypot(b.x - c.x, b.z - c.z)) > 0.12) bad.push(name);
  }
  return ok(!bad.length, say({ bad, ...out }));
});

bkStory('has-room-on-every-coast', 'On eight coasts his wall and its arch stand level on the Comb, its four holes open inland onto ground you can stand on, and there is room for him, for his five clumps of weed and three more.', () => {
  const maps = [1, 2, 3, 6, 7, 12, 42, 4711].map((seed) => {
    const land = makeCoast(seed), start = { x: land.home.sx * 2.78, z: land.home.sz * 2.78 }, rocks = buildRocks({ land, ways: [...land.roads, land.wayIn], start, seed, root: new THREE.Group(), rooted: land.sinks.map((p) => ({ x: p.x, z: p.z, r: p.r * 1.2 })), perches: [], uniforms: { ...G().APT.jungle.uniforms }, from: lightFrom(land) }), W = rocks.pipes;
    const top = land.tops.find((t) => t.make === 'comb'), B = Object.assign(Object.create(Broodkeeper.prototype), { jungle: { land, rocks }, home: V(top.x, land.at(top.x, top.z), top.z), model: {} }); if (W) B.survey(); for (const m of [...rocks.seen, ...rocks.solids]) { m.geometry.dispose(); m.material.dispose(); } if (!W) return { seed };
    const holes = B.wall.holes.filter((h) => [0.12, 0.3].every((d) => B.level(h.x - W.ox * d, h.z - W.oz * d, 0.09))).length, lanes = B.wall.holes.map((h) => B.runway(h.x - W.ox * 0.08, h.z - W.oz * 0.08, -W.ox, -W.oz, 2.2));
    return { seed, posts: B.posts.length, holes, lane: min(...lanes), weed: B.model.clumps.length, arch: land.at(W.eye.x, W.eye.z) - land.at(top.x, top.z), tris: rocks.seen.reduce((n, m) => n + m.geometry.index.count / 3, 0) };
  });
  return ok(maps.every((m) => m.posts > 60 && m.holes === 4 && m.lane > 0.2 && m.weed === 8 && abs(m.arch) < 0.08 && m.tris < 30000), say({ maps }));
});

bkStory('drags-up-water-and-weed', "While he swims his eight, torn water stands over the way he has come, as high as he hits, and ribbons of weed in his leaves' own colours stream after him in it, at his own height; neither he nor any of it dips off the edge of his rock, wherever you stand; a loop that pulls tight is walls of the same water. All one draw, under 4,000 triangles, and gone when he stops.", () => {
  const S = SK().eight, e = startBrood('eight'), B = e.brain, m = B.eightFx.mesh, sheets = new Set(), P = m.geometry.attributes.position, before = m.visible; for (let i = 0; i < P.count; i++) sheets.add(P.getZ(i)); step(200, () => B.move === 'eight' && B.t > B.when.w - 0.1);
  const U = B.eightFx.uniforms, his = B.model.leaves, weeds = [...sheets].filter((k) => k > 9.5).length, same = ['uLeafA', 'uLeafB'].every((k) => U[k] && U[k].value.equals(his[k].value)), tall = U.uTall.value, swimming = m.visible, tris = m.geometry.index.count / 3; G().GAME.render(); step(900, () => B.move !== 'eight'); const after = m.visible;
  let high = 0, low = 0, dips = 0, n = 0; for (const at of [[0.2, 0.6], [0.35, 0.1], [-0.4, 0.5]]) { const q = startBrood('eight', { at }).brain, V = q.eightFx.uniforms; step(900, () => { if (q.move !== 'eight') return n > 0 && !q.eightFx.mesh.visible; if (q.eightFx.mesh.visible && q.t > q.when.Q) { n++; high = Math.max(high, abs(V.uBody.value - q.model.chest.y)); low = Math.max(low, q.home.y - V.uLow.value); dips = Math.max(dips, q.h - q.model.chest.y + q.home.y); } return false; }); }
  return ok(!before && swimming && !after && n > 500 && high < 0.05 && low < 0.1 && dips < 0.08 && weeds >= 12 && same && abs(tall - S.height) < 1e-6 && tris < 4000, say({ before, swimming, after, n, high, low, dips, weeds, same, tall, tris }));
});

bkStory('light-to-draw', 'He, his leaves and all the weed are three draws (what stands over his figure of eight is one more, while he swims it): 45,000 triangles or fewer in a fight, 15,000 from far off; his body has nothing in it that is not a number.', () => {
  // counted: what each of his meshes draws of its index (near: `full`; from over --broodkeeper-detail away: `far`), times how many of it there are. The other Elites are 33,000 to 146,000
  const e = startBrood(null), M = e.brain.model, of = (set) => M.meshes.reduce((n, m) => n + (m.geometry.userData[set] / 3) * (m.geometry.isInstancedBufferGeometry ? m.geometry.instanceCount : 1), 0), near = of('full'), far = of('far'), bad = M.uniforms.uP.value.some((v) => !Number.isFinite(v.x + v.y + v.z));
  return ok(M.meshes.length === 3 && near > 20000 && near < 45000 && far < 15000 && !bad, { draws: M.meshes.length, near, far, bad });
});

bkStory('swims-an-eight-round-you', "Eight: he swims a figure of eight laid round you, all of it on his ground, and each loop in turn pulls tight, on the act's beat, half a beat after he has come out of it through the middle. Stand still, or be at the top of your highest jump, and it hits you each time it is yours; change loops at a new jelly's pace, setting off 0.4 s after one has pulled tight, and nothing does. His body hits you too, in the air as well. For 2 beats and more between his tail and his snout the middle is free. Angry, he turns back half way round the second loop.", () => {
  const S = SK().eight, { player, run } = G(), { gravity: fall, jumpHeight } = player.cfg, v = Math.sqrt(2 * fall * jumpHeight), out = { off: 0, free: 99, stray: 0 };
  const go = (how, angry = false, at = [0, 0.35], wait = 0) => {
    const e = startBrood(null, { at, angry }), B = e.brain, log = record('damage_taken'); step(wait); B.force = 'eight'; e.cool = 0; step(1); let x = B.px, z = B.pz, n = 0, clear = 0, back_ = 0, was = null; const F = B.figure, { w, gap, Q } = B.when, body = { x: 0, z: 0 }, fits = F.fits;
    whole(e, () => {
      if (B.move !== 'eight') return; const t = B.t + 1 / 60, k = max(0, Math.ceil((t - w - (how === 'walk' ? 0.4 : 0)) / gap)), side = k % 2 ? 1 : -1;
      if (how === 'walk' && t > 0.35) { const X = F.x + F.ax * 0.17 * F.size * side, Z = F.z + F.az * 0.17 * F.size * side, d = hypot(X - x, Z - z), go_ = min(d, player.cfg.walkSpeed / 60); if (d > 1e-5) { x += (X - x) / d * go_; z += (Z - z) / d * go_; } } if (how === 'path') { x = B.x; z = B.z; if (k !== 1) { x = F.x + F.ax * 0.8; z = F.z + F.az * 0.8; } }
      let up = 0; if (how === 'jump') { const s = t - (w + Math.round((t - w) / gap) * gap - v / fall); up = max(0, v * s - fall / 2 * s * s); } if (how === 'path') up = jumpHeight; put(e, x, z, up);
      if (how === 'stay' && !angry) { const raw = PI * (1 + (B.t - w + 0.5 * Q) / gap), px = B.px, pz = B.pz; B.px = F.x; B.pz = F.z; if (B.t > w && B.brushed(F, raw, S)) { if (clear > 0.5) out.free = min(out.free, clear); clear = 0; } else if (B.t > w) clear += 1 / 60 / Q; B.px = px; B.pz = pz; for (let i = 5; i < 21; i++) { const q = B.model.nodes[i].p; if (B.t > 2 * Q) { let d = 9; for (let j = 0; j < 96; j++) { along(F, raw + 0.6 - j * 0.03, body); d = min(d, hypot(q.x - B.home.x - body.x, q.z - B.home.z - body.z)); } out.stray = max(out.stray, d); } } }
      if (B.t > w && B.t < w + gap) { const u = (B.x - F.x) * F.az - (B.z - F.z) * F.ax; if (was !== null && u * was < 0) back_++; was = u; }
      if (hits(log).length > n) { n = hits(log).length; if (how === 'stay') { const b = run.elites.beat % 1; out.off = max(out.off, min(b, 1 - b) * Q); } }
    }); return { hits: hits(log), fits, turns: back_, over: shownWarnings().floor.length + (B.eightFx.mesh.visible ? 1 : 0), w: w / Q };
  };
  out.stay = [0, 8, 17].map((q) => go('stay', false, [0, 0.35], q)); out.angry = go('stay', true); out.jump = go('jump'); out.path = go('path'); out.walk = [[0, 0.35], [0.35, 0.3], [-0.3, 0.45], [0.1, 0.5]].flatMap((at, i) => [false, true].map((angry) => go('walk', angry, at, i * 7)));
  const e = startBrood('eight'), B = e.brain, log = record('damage_taken'); step(200, () => B.move === 'eight' && B.t > B.when.w - 0.1); const drawn = B.eightFx.mesh.visible; log.length = 0; /* (what comes after it is broken off: swimming in, he may have nudged the jelly into his own way) */ e.clearTele(); e.state = 'idle'; e.cool = 1e9; B.cancel(); step(1); const left = shownWarnings().floor.length + shownWarnings().volume.length + (B.eightFx.mesh.visible ? 1 : 0); step(200);
  const twice = (r) => r.hits.join() === Array(S.times / 2).fill(S.dmg).join(); return ok([...out.stay, out.angry, out.jump].every(twice) && out.path.hits.length && out.walk.every((r) => r.fits && !r.hits.length && !r.over) && out.off < 1 / 60 && out.free > 2 && out.stray < 0.14 && drawn && !left && !hits(log).length && out.angry.turns !== out.stay[0].turns, say({ ...out, drawn, left, after: hits(log) }));
});

bkStory('angry-he-does-not-stop', 'Under 65% Health he bites twice, strikes from three places, swings out twice, and hardly rests; calm he does each once.', () => {
  const out = {}; for (const angry of [false, true]) for (const [name, count] of [['sip', (B) => B.lane], ['drift', (B) => B.cone], ['swing', (B) => B.curve?.warn]]) { const e = startBrood(name, { at: [0, 0.4], angry }), B = e.brain, seen = new Set(); let cool = 0, n = 0; for (; n < 1500; n++) { step(1); const q = count(B); if (q) seen.add(q); if (e.state === 'idle') { cool = e.cool; break; } } e.cool = 1e9; out[name + (angry ? ' angry' : '')] = [seen.size, cool]; }
  const S = SK(); return ok(out.sip[0] === 1 && out['sip angry'][0] === S.sip.angryTimes && out.drift[0] === 1 && out['drift angry'][0] === S.drift.angryTimes && out.swing[0] === 1 && out['swing angry'][0] === 2 && out['sip angry'][1] < out.sip[1] * 0.7, say(out));
});

bkStory('angry-his-spines-fly', 'Angry, his curl shows a thin lane for each spine as well as its circle; then they fly down them. Stand on a lane and one hits you, once; stand between two and none does; calm there are none. No lane of theirs runs into his wall.', () => {
  const S = SK().curl, run = (angry, turn) => { const e = startBrood('curl', { at: [0, 0.3], angry }), B = e.brain, log = record('damage_taken'); let rays = 0, most = 0, frames = 0, wall = 9; whole(e, () => { if (B.move !== 'curl') return; rays = B.rays.length; for (const R of B.rays) if (R.warn?.length) wall = min(wall, B.ahead(B.x + sin(R.a) * R.len, B.z + cos(R.a) * R.len)); most = max(most, B.quills.length); if (B.rays[0]) { const a = B.rays[0].a + turn * TAU_ / rays; put(e, B.x + sin(a) * 0.6, B.z + cos(a) * 0.6); } }); for (; B.quills.length && frames < 200; frames++) step(1); return { hits: hits(log), rays, most, wall, left: B.quills.length }; }, TAU_ = PI * 2;
  const on = run(true, 0), off = run(true, 0.5), calm = run(false, 0); return ok(on.hits.join() === String(S.quillDmg) && !off.hits.length && on.rays === S.quills && on.most > 4 && on.wall > -0.02 && !on.left && !calm.rays && !calm.most, say({ on, off, calm }));
});

bkStory('threatens-without-touching', 'Between attacks he does not wait: he circles you with his face to you, darts his jaws at you, rears and rattles, and none of that hurts.', () => {
  const e = startBrood(null, { at: [0, 0.3] }), B = e.brain, log = record('damage_taken'), seen = new Set(); let gone = 0, facing = 0, n = 0, x = B.x, z = B.z; for (let i = 0; i < 60 * 12; i++) { e.cool = 5; step(1); if (B.move === 'threat') seen.add(B.keys); gone += hypot(B.x - x, B.z - z); x = B.x; z = B.z; const E = B.model.nodes[0].p, H = B.model.nodes[5].p, a = atan2(E.x - H.x, E.z - H.z); n++; facing += abs(wrap(a - atan2(B.px + B.home.x - H.x, B.pz + B.home.z - H.z))) < 1; }
  return ok(!hits(log).length && seen.size >= 2 && gone > 1.2 && facing / n > 0.7, say({ seen: seen.size, gone, facing: facing / n }));
});

bkStory('moves-as-one-ribbon', 'No part of him is ever still, nothing of him jumps (in free air; where the ground bends his tail it may flick, though not far), and his tail does what his chest did a moment ago: when he turns, the turn is at his chest first, then half way down him, then at the tip.', () => {
  const e = startBrood(null, { at: [0, 0.35] }), B = e.brain, M = B.model; e.cool = 0.4; let still = 0, frames = 0, jerk = 0, bent = 0, held = 0, free = 0, was = null; const last = V();      // bent: the same while his tail is bent along the ground, which stops it short
 
  for (let i = 0; i < 60 * 25; i++) { step(1); held = M.fold.some((F, k) => k > 10 && k < 24 && abs(F.ox) + abs(F.oy) + abs(F.oz) > 1e-3) ? 2 : held - 1; const q = M.nodes[23].p; if (B.pose.hide > 0.3) { was = null; last.set(0, 0, 0); continue; } if (was) { const v = V().subVectors(q, was).multiplyScalar(60); frames++; still += v.length() < 0.004; if (last.lengthSq()) { const j = v.distanceTo(last); if (held > 0) bent = max(bent, j); else { free++; jerk = max(jerk, j); } } last.copy(v); } was = q.clone(); }
  // a bare turn of his chest, and when each part of him is half way through it
  const own = M.pose, o = { ...B.pose, swim: 0, yaw: 0, y: 0.6 }, half = [10, 17, 23].map(() => null); M.pose = o; M.trail.forEach((q) => { q.x = q.v = 0; }); for (let i = 0; i < 90; i++) M.update(1 / 60); const from = [10, 17, 23].map((k) => atan2(M.nodes[k].t.x, M.nodes[k].t.z)); const all = [];
  for (let i = 0; i < 90; i++) { o.yaw = min(1, i / 8); M.update(1 / 60); all.push([10, 17, 23].map((k, j) => wrap(atan2(M.nodes[k].t.x, M.nodes[k].t.z) - from[j]))); } half.forEach((_, j) => { half[j] = all.findIndex((q) => abs(q[j]) > 0.5) / 60; }); M.pose = own;
  return ok(still / frames < 0.03 && free > 300 && jerk < 4.5 && bent < 10 && half[0] < half[1] && half[1] < half[2] && half[2] - half[0] > 0.1, say({ still: still / frames, jerk, bent, free, half }));
});
