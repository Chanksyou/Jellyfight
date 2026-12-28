// Stories: the dead jellies the Stillclaw wears (src/stillclaw-worn.js), on shore number 7. Shared helpers are in ./kit.js; src/stories.js imports this file in order.
import { PLAYER } from '../events.js';
import { CONTENT } from '../content.js';
import { PAN } from '../stillclaw-pan.js';
import { POOL } from '../stillclaw-worn.js';
import { builds, G, holdJelly, ok, record, shownWarnings, step, stillFight, stillHold, story, tp, withDead } from './kit.js';

const SK = () => CONTENT.bosses.stillclaw.skills, { sin, cos, hypot, abs, max, min, PI } = Math, r3 = (v) => +v.toFixed(3);
const wornStory = (name, about, play, more = {}) => story('shore/stillclaw-worn-' + name, { about, shore: true, setup() {}, play, ...more });
const hits = (log, what) => log.filter((d) => d.targetId === PLAYER && d.from === 'stillclaw-' + what);
// the fight, standing still, with these three on its back, lit; they cast only when told (W.wait)
function wear(three = ['fire', 'ice', 'poison']) { const B = stillFight(), W = B.worn; W.deal(three); W.light(); step(70); W.wait = 1e9; B.salt.clear(); return [B, W]; }
// one of them casts `name`, with the jelly held d m out, a rad round from straight ahead of the crab; every frame till it is over goes to `each`
function cast(B, W, name, d = 0.75, a = 0, each = () => {}, dt = 1 / 60) {
  if (!W.three.includes(name)) W.deal([name, ...W.three.slice(1)]); W.left.length = W.looks.lying.length = 0; if (d) stillHold(B, d, a); step(20); B.last = {}; W.bit = {}; const c = W.begin(name, W.jellies[W.three.indexOf(name)]);
  let n = 0; while (W.cast === c && n++ < 60 * 12) { each(c); G().GAME.step(dt); } return c;
}
const at = (B, d, a) => ({ x: B.at.x + sin(B.model.face + a) * d, z: B.at.z + cos(B.model.face + a) * d });

wornStory('three-of-six', 'Each fight the Stillclaw wears three different jellies of the six, dealt by chance: over many fights every one comes up, in many sets. All three hang on its back from the start, dim, and can not be hit until the second part.', () => {
  const B = stillFight(), W = B.worn, seen = {}, sets = new Set(), same = [], before = W.jellies.map((j) => [j.show > 0.9, j.lit < 0.25, j.immune]);
  for (let i = 0; i < 200; i++) { const l = W.draw(); if (new Set(l).size !== 3) same.push(l); for (const n of l) seen[n] = (seen[n] || 0) + 1; sets.add([...l].sort().join()); }
  W.light(); step(80); const after = W.jellies.map((j) => [j.lit > 0.8, j.immune]);
  return ok(!same.length && POOL.every((n) => seen[n] > 60) && sets.size === 20 && before.every((q) => q.every(Boolean)) && after.every(([l, im]) => l && !im), { seen, sets: sets.size, before, after });
});

wornStory('every-attack-warns', "Each of the six attacks shows a floor Warning with a volume over it, the two filling together to the moment it hits, builds no shader as it plays, and leaves no Warning behind.", () => {
  const out = {}, bad = [];
  for (const name of POOL) {
    const [B, W] = wear([name, ...POOL.filter((n) => n !== name).slice(0, 2)]); B.salt.put([{ x: 0.1, z: 0.5 }, { x: 0.2, z: 0.48 }]); B.salt.put([{ x: -0.6, z: 0.6 }]); B.salt.put([{ x: 0.7, z: 0.5 }]); step(20);
    const { APT } = G(), was = new Set(APT.renderer.info.programs); let most = 0, filled = 0, back = 0, apart = 0; const last = new Map();
    cast(B, W, name, 0.8, 0.1, (c) => { most = max(most, c.marks.length); for (const w of c.marks) { const k = w.floor.material.progress; filled = max(filled, k); if (k < (last.get(w) ?? 0) - 1e-6) back++; if (abs(k - w.vol.material.progress) > 1e-6) apart++; last.set(w, k); } }); G().GAME.compile();
    const left = shownWarnings(), r = out[name] = { most, filled: r3(filled), back, apart, left: left.floor.length + left.volume.length, shaders: APT.renderer.info.programs.filter((p) => !was.has(p)).length }; if (!most || filled < 0.95 || back || apart || r.left || r.shaders) bad.push(name);
  }
  return ok(!bad.length, { bad, ...out });
});

wornStory('wind-breaks-on-salt', 'The Wind jelly\'s gust shoves whoever stands in its fan to the rim, faster than they can swim; behind a standing piece of salt, or outside the fan, nothing moves. Break the piece and the gust comes through.', () => {
  const [B, W] = wear(['wind', 'fire', 'ice']), S = SK().wind, out = {}, { player } = G(), go = (a, salt, smash) => {
    B.salt.clear(); if (salt) { const p = [-0.2, 0, 0.2].map((s) => at(B, 0.62, a + s)); B.salt.put(p); } step(20); let most = 0, n = 0; const log = record('damage_taken');
    cast(B, W, 'wind', 0.8, a, (c) => { if (smash && c.t > S.windup * 0.8 && B.salt.standing.length) B.salt.crumble(B.salt.standing[0]); most = max(most, W.push.length()); if (W.push.length() > 0.1) n++; }); return { push: r3(most), secs: r3(n / 60), hits: hits(log, 'wind').length };
  };
  out.open = go(0, false); out.behind = go(0, true); out.broken = go(0, true, true);
  // outside the fan: it is aimed as it begins, and the jelly has gone round
  stillHold(B, 0.8, 0); step(5); let push = 0; const c = W.begin('wind', W.jellies[0]); stillHold(B, 0.8, S.half + 0.25); step(60 * 5, () => { push = max(push, W.push.length()); return W.cast !== c; }); out.beside = r3(push);
  return ok(out.open.push > player.cfg.walkSpeed * 1.4 && out.open.hits === 1 && out.open.secs > 1 && !out.behind.push && !out.behind.hits && out.broken.push > 0.6 && !out.beside, out);
});

wornStory('lightning-runs-between-salt', 'The Lightning jelly\'s bolt goes from piece to piece of the standing salt and strikes along the lanes between them; off the lanes nothing hits. A piece that breaks while it winds up is left out. With no salt standing it comes from the crab straight through where the jelly was.', () => {
  const [B, W] = wear(['lightning', 'fire', 'ice']), out = {}, put = () => { B.salt.clear(); for (const [d, a] of [[0.7, -0.7], [0.95, 0], [0.7, 0.7]]) { const p = at(B, d, a); B.salt.put([p]); } }, mid = (i, j) => { const a = B.salt.standing[i].mid, b = B.salt.standing[j].mid; return [(a.x + b.x) / 2, (a.z + b.z) / 2]; };
  const go = (place, smash) => { let lanes = 0; const log = record('damage_taken'); const [x, z] = place; tp(x, B.y0 + 0.005, z); holdJelly(); cast(B, W, 'lightning', 0, 0, (c) => { lanes = c.go?.length || lanes; if (smash && c.t > 0.8 && c.t < 0.9 && B.salt.standing.length === 3) B.salt.crumble(B.salt.standing[1]); }); return { hits: hits(log, 'lightning').length, lanes }; };
  put(); step(20); out.on = go(mid(0, 1)); const p = at(B, 0.62, 0); out.off = go([p.x, p.z]); out.smashed = go(mid(1, 2), true); const [a, b] = B.salt.standing; out.left = B.salt.standing.length;
  B.salt.clear(); const q = at(B, 0.8, 0.3); out.none = go([q.x, q.z]);
  return ok(a && b && out.on.hits === 1 && out.on.lanes === 2 && !out.off.hits && out.smashed.lanes === 1 && out.none.hits === 1 && out.none.lanes === 1, out);
});

wornStory('fire-lands-ahead', 'The Fire jelly throws five embers that land one after another along the way the jelly is swimming, all inside the pan, and burn for three seconds: swim on and you are in them, turn off and you are not. What burns bites, over and over.', () => {
  const [B, W] = wear(['fire', 'wind', 'ice']), S = SK().fire, out = {}, bad = [];
  for (const [way, turnOff] of [[1, false], [-1, false], [1, true]]) {
    const s = at(B, 0.75, -0.7 * way), e = at(B, 0.75, 0.7 * way), l = hypot(e.x - s.x, e.z - s.z), dx = (e.x - s.x) / l, dz = (e.z - s.z) / l; let x = s.x, z = s.z, begun = false, spots = null; const log = record('damage_taken'), v = 0.42 / 60;
    tp(x, B.y0 + 0.005, z); const P = holdJelly().position; B.last = {}; W.bit = {}; W.left.length = 0;
    step(60 * 4, () => { const off = begun && turnOff; x += off ? -dz * v * way : dx * v; z += off ? dx * v * way : dz * v; const d = hypot(x, z); if (d > PAN - 0.05) { x *= (PAN - 0.05) / d; z *= (PAN - 0.05) / d; } P.x = x; P.z = z; if (!begun && hypot(x - s.x, z - s.z) > 0.12) { begun = true; W.begin('fire', W.jellies[0]); } if (W.cast?.spots) spots = W.cast.spots; });
    const ahead = spots.map((q) => r3((q.x - s.x) * dx + (q.z - s.z) * dz)); out[(way > 0 ? 'left' : 'right') + (turnOff ? ' off' : '')] = { hits: hits(log, 'fire').length, spots: spots.length, rim: r3(max(...spots.map((q) => hypot(q.x, q.z)))), ahead }; if (turnOff ? hits(log, 'fire').length : !hits(log, 'fire').length || ahead[1] <= ahead[0]) bad.push(way);
  }
  const burns = W.left.map((l) => l.life); stillHold(B, 0.8, 0); W.left.length = 0; const F = W.leave(0, G().player.position.x, G().player.position.z, 0, S.radius, S.radius, S.burns, S, W.jellies[0]), log = record('damage_taken'); step(60 * 4); out.stood = hits(log, 'fire').length; out.over = !W.left.includes(F);
  return ok(!bad.length && Object.values(out).slice(0, 3).every((r) => r.spots === 5 && r.rim < PAN) && burns.length >= 3 && out.stood >= 3 && out.stood <= 5 && out.over, { bad, ...out });
});

wornStory('ice-leaves-gaps', 'The Ice jelly\'s fan of five lanes stops following before it runs out: a step to the side is in a gap, and safe. The lanes stay slick for four seconds, and only the lanes.', () => {
  const [B, W] = wear(['ice', 'fire', 'wind']), S = SK().ice, out = {}, log = record('damage_taken'), slip = record('status_applied');
  cast(B, W, 'ice', 0.8, 0); out.stood = hits(log, 'ice').length; log.length = 0;
  let moved = false; cast(B, W, 'ice', 0.8, 0, (c) => { if (!moved && c.t > S.windup - S.lock + 0.02) { moved = true; stillHold(B, 0.8, S.spread / 2); } }); out.gap = hits(log, 'ice').length; out.lanes = W.left.length;
  slip.length = 0; step(30); out.slipGap = slip.filter((q) => q.status === 'slip').length; stillHold(B, 0.8, 0); step(30); out.slipLane = slip.filter((q) => q.status === 'slip').length; step(60 * 4); slip.length = 0; step(20); out.after = slip.filter((q) => q.status === 'slip').length;
  return ok(out.stood === 1 && !out.gap && out.lanes === 5 && !out.slipGap && out.slipLane > 5 && !out.after && !W.left.length, out);
});

wornStory('poison-follows-then-stops', 'The Poison jelly\'s cloud comes after the jelly slower than it swims, stops, fills and bursts: swim out while it fills and it misses. What it leaves bites and slows whoever stands in it, and is gone in five seconds.', () => {
  const [B, W] = wear(['poison', 'fire', 'wind']), S = SK().poison, out = {}, log = record('damage_taken'), slow = record('status_applied'), stop = S.falls + S.follow; let far = 0, was = null, moved = 0;
  cast(B, W, 'poison', 0.8, 0, (c) => { if (!c.at) return; const p = { x: c.at.x, z: c.at.z }; if (was && c.t > S.falls + 0.05) { const v = hypot(p.x - was.x, p.z - was.z) * 60; far = max(far, v); if (c.t > stop + 0.05) moved = max(moved, v); } was = p; }); out.speed = r3(far); out.still = r3(moved); out.stood = hits(log, 'poison').length;
  step(60 * 3); out.bites = hits(log, 'poison').length - out.stood; out.slowed = slow.some((q) => q.status === 'slow'); step(60 * 3); out.left = W.left.length;
  log.length = 0; let gone = false; cast(B, W, 'poison', 0.8, 0, (c) => { if (!gone && c.t > stop + 0.8) { gone = true; stillHold(B, 0.8, 0.5); } }); out.out = hits(log, 'poison').length;
  return ok(out.speed <= S.speed + 0.01 && out.speed < 0.4 && !out.still && out.stood === 1 && out.bites >= 2 && out.slowed && !out.left && !out.out, out);
});

wornStory('prism-splits-on-salt', 'The Prism jelly\'s beam splits in two at each piece it meets, twice at most, and every stretch of it is marked before it burns. With no salt in the way it is one lane; what stands beside it is not hit.', () => {
  const [B, W] = wear(['prism', 'fire', 'wind']), out = {}, log = record('damage_taken'), go = (a) => { log.length = 0; let lanes = 0, early = 0, first = null; B.last = {}; cast(B, W, 'prism', 0.85, a, (c) => { lanes = c.go?.length || 0; first = c.go; if (hits(log, 'prism').length && c.t < SK().prism.windup) early++; }); return { lanes, early, hits: hits(log, 'prism').length, first }; };
  let r = go(0); out.bare = [r.lanes, r.hits];
  B.salt.put([at(B, 0.45, -0.08), at(B, 0.45, 0.08)]); step(20); r = go(0); out.one = [r.lanes, r.hits];                  // (right behind the piece: the beam goes to both sides of you)
  const g = r.first[1], mx = (g.ax + g.bx) / 2, mz = (g.az + g.bz) / 2; B.salt.put([{ x: g.ax * 0.4 + g.bx * 0.6, z: g.az * 0.4 + g.bz * 0.6 }]); step(20); r = go(0); out.two = [r.lanes, r.early]; out.g = [r3(mx), r3(mz)];
  return ok(out.bare[0] === 1 && out.bare[1] === 1 && out.one[0] === 3 && !out.one[1] && out.two[0] === 5 && !out.two[1], out);
});

wornStory('break-one', 'Stand to a side of the crab, or behind it, and the jelly on that side is what gets hit; stand in front and it is the crab. Break one and its attack stops at once, what it had left goes out, it never casts again, and the other two go on.', () => {
  const [B, W] = wear(['fire', 'ice', 'poison']), { enemies } = G(), out = {}, near = (d, a) => { const p = at(B, d, a); tp(p.x, B.y0 + 0.005, p.z); holdJelly(); step(2); const P = G().player.position.clone(); P.y += 0.05; return enemies.list.filter((e) => !e.dead && e.proxy && !e.proxy.immune).map((e) => [enemies.center(e).distanceTo(P) - e.r, e.proxy === B ? 'crab' : e.proxy.name]).sort((a, b) => a[0] - b[0])[0]; };
  out.front = near(0.75, 0); out.left = near(0.58, PI / 2); out.right = near(0.58, -PI / 2); out.back = near(0.46, PI);
  const j = W.jellies[0], hp = B.hp; cast(B, W, 'fire', 0.8, 0.6); out.fires = W.left.length; W.begin('fire', j); step(20); out.marks = B.warn.length; bossHit(j, 5); out.hurt = [j.hp, j.maxHp]; bossHit(j, 999); step(1); out.broken = [j.dead, W.alive, B.warn.length, W.cast === null, B.hp === hp]; step(60); out.burning = W.left.length; out.leftBare = near(0.58, PI / 2);
  const casts = {}; W.wait = 0; for (let i = 0; i < 6; i++) { step(60 * 8, () => W.cast); const n = W.cast.name; casts[n] = (casts[n] || 0) + 1; W.stop(); W.wait = 0; } out.casts = casts;
  return ok(out.front[1] === 'crab' && out.left[1] === 'fire' && out.right[1] === 'ice' && out.back[1] === 'poison' && out.fires >= 4 && out.marks && out.hurt[0] === out.hurt[1] - 5 && out.broken.join() === 'true,2,0,true,true' && !out.burning && out.leftBare[1] === 'crab' && casts.ice === 3 && casts.poison === 3 && !casts.fire, out);
});
const bossHit = (j, n) => G().enemies.applyDamage(j.entry, n, '#fff', undefined, { tick: true });

wornStory('floor-stays-open', 'Fire, Ice and Poison together, which use up the floor the most: whatever they have marked or left, more than half of the pan is clear at every moment, most of it in one piece, and from anywhere the clear floor is a short swim away.', () => {
  const [B, W] = wear(['fire', 'ice', 'poison']), P = G().player.position, N = 27, cell = 2 * PAN / N, cells = []; for (let i = 0; i < N * N; i++) { const x = (i % N + 0.5) * cell - PAN, z = ((i / N | 0) + 0.5) * cell - PAN; if (hypot(x, z) < PAN - 0.04 && hypot(x, z) > 0.4) cells.push([x, z, i]); }
  const inside = (w, x, z) => { const dx = x - w.x, dz = z - w.z; if (w.shape === 'disc') return hypot(dx, dz) < w.r + 0.03; const s = sin(w.yaw), c = cos(w.yaw), u = dx * s + dz * c; return u > -0.03 && u < w.len + 0.03 && abs(dx * c - dz * s) < w.width / 2 + 0.03; };
  let least = 1, one = 1, far = 0, casts = 0, was = null, n = 0; W.wait = 0; stillHold(B, 0.8, 0); B.part = 3;                      // (the quickest they ever come)
  step(60 * 40, () => {
    const a = B.t * 0.5; P.x = sin(a) * 0.8; P.z = cos(a) * 0.8; if (W.cast && W.cast !== was) casts++; was = W.cast; if (n++ % 12) return; const clear = new Set(), bad = []; for (const [x, z, i] of cells) if (B.warn.some((w) => inside(w, x, z)) || W.left.some((l) => W.on(l, { x, z }, 0.03))) bad.push([x, z]); else clear.add(i);
    least = min(least, clear.size / cells.length); let most = 0; const seen = new Set(); for (const i of clear) { if (seen.has(i)) continue; const l = [i]; seen.add(i); for (let q = 0; q < l.length; q++) for (const k of [l[q] - 1, l[q] + 1, l[q] - N, l[q] + N]) if (clear.has(k) && !seen.has(k)) { seen.add(k); l.push(k); } most = max(most, l.length); } one = min(one, most / cells.length);
    for (const [x, z] of bad) { let d = 9; for (const i of clear) d = min(d, hypot((i % N + 0.5) * cell - PAN - x, ((i / N | 0) + 0.5) * cell - PAN - z)); far = max(far, d); }
  });
  // (four cells of the grid at most: four is 0.4 m, give or take a rounding error)
  return ok(casts >= 8 && least > 0.5 && one > 0.35 && far < 0.401, { casts, least: r3(least), one: r3(one), far: r3(far) });
});

wornStory('at-any-frame-rate', 'At 24, 30 and 60 frames a second every one of the six hits a jelly that stands still, as often and for as much, and lasts as long.', () => {
  const out = {}, bad = [];
  for (const name of POOL) {
    const got = []; for (const fps of [24, 30, 60]) { const [B, W] = wear([name, ...POOL.filter((n) => n !== name).slice(0, 2)]); const log = record('damage_taken'); let secs = 0; stillHold(B, 0.8, 0); W.going.set(0, 0, 0); cast(B, W, name, 0.8, 0, () => { secs += 1 / fps; }, 1 / fps); got.push([hits(log, name).length, hits(log, name).reduce((a, d) => a + d.amount, 0), r3(secs)]); }
    out[name] = got; if (name !== 'fire' && !got.every(([n, d, s]) => n === got[0][0] && n > 0 && d === got[0][1] && abs(s - got[2][2]) < 0.12) || name === 'fire' && !got.every(([, , s]) => abs(s - got[2][2]) < 0.12)) bad.push(name);   // (it lands ahead of the jelly, never on one that stands)
  }
  return ok(!bad.length, { bad, ...out });
});

wornStory('hang-dead-and-wake', 'Until they wake they are dead weight: the crab starts off, and they lag behind it and swing after it has stopped, alike at 24, 30 and 60 frames a second. Then each jerks upright, one after another, turns to face the jelly, and clenches in time with the crab\'s heart; from then on they follow it without falling over.', () => {
  const out = {}, bad = [], slack = [];
  for (const fps of [24, 30, 60]) {
    const B = stillFight(), W = B.worn, M = B.model, x = B.at.x, seat = M.seats, home = seat.map((s) => s.at.x), P = G().player.position; stillHold(B, 0.8, 0); step(60); for (let i = 0; i < 900; i++) W.place(1 / 60);      // (till they hang still)
    // its back shoved 0.3 m to its left in a third of a second, and stopped (its shell alone: what the crab does with its feet is not this)
    const rest = W.jellies.map((j) => j.sways.x), mid = M.mid.x; let lag = 0, over = 0; for (let i = 0; i < Math.round(fps * 1.2); i++) { const t = (i + 1) / fps, k = min(1, t / (1 / 3)), by = 0.3 * k * k * (3 - 2 * k); M.mid.x = mid + by; seat.forEach((s, q) => { s.at.x = home[q] + by; }); W.place(1 / fps); const d = W.jellies[0].sways.x - rest[0]; if (t < 0.2) lag = min(lag, d); else over = max(over, d); }
    slack.push([r3(lag), r3(over)]); if (fps < 60) continue;
    B.part = 2; B.mood(2, 0.1); W.light(); const up = [0, 0, 0], beats = [], bend = []; let worst = 0, was = 0; step(60 * 4, () => { W.jellies.forEach((j, i) => { if (j.awake) up[i] ||= B.t; worst = max(worst, hypot(j.sways.x, j.sways.z)); }); beats.push(W.heart); bend.push(hypot(W.jellies[0].sways.vx, W.jellies[0].sways.vz)); });
    const turned = W.jellies.map((j) => abs(Math.atan2(sin(j.yaw - Math.atan2(P.x - j.at.x, P.z - j.at.z)), cos(j.yaw - Math.atan2(P.x - j.at.x, P.z - j.at.z))))); out.up = up.map((t) => r3(t - up[0])); out.turned = turned.map(r3); out.worst = r3(worst); out.heart = [r3(min(...beats.slice(120))), r3(max(...beats.slice(120)))]; out.lit = W.jellies.map((j) => r3(j.lit));
    if (!(up[0] && up[1] > up[0] && up[2] > up[1]) || turned.some((a) => a > 0.15) || worst > 1.11 || out.heart[1] < 0.4 || out.heart[0] > 0.2 || out.lit.some((l) => l < 0.9)) bad.push('awake');
  }
  out.slack = slack; if (slack.some(([l, o]) => l > -0.25 || o < 0.1 || abs(l - slack[2][0]) > 0.15 || abs(o - slack[2][1]) > 0.08)) bad.push('slack');
  return ok(!bad.length, { bad, ...out });
});

wornStory('lays-over-the-crab', 'Lit, the three keep casting over whatever the crab does, one at a time, and never while it is busy with something bigger; when the fight ends nothing of them is left behind in the room.', () => {
  const B = stillFight({ part: 2 }), W = B.worn, { scene } = W, out = {}, names = new Set(), P = G().player.position; stillHold(B, 0.9, 0); delete B.wait; B.goOn(); let both = 0, busy = 0, casts = 0, was = null;
  step(60 * 30, () => { const a = B.t * 0.4; P.x = sin(a) * 0.95; P.z = cos(a) * 0.95; if (W.cast && W.cast !== was) { casts++; names.add(W.cast.name); if (B.busy) busy++; } was = W.cast; if (W.cast && B.state !== 'rest' && !B.busy) both++; });      // (any attack of the crab's own)
  out.casts = casts; out.names = names.size; out.both = both; out.busy = busy; const mine = () => scene.children.filter((m) => /worn jellies|jellies the Stillclaw|stillclaw warning/.test(m.name)).length; out.there = mine() >= 3; const at = W.jellies.map((j) => j.entry); B.dispose(); out.after = mine(); out.listed = at.filter((e) => e && !e.dead).length;
  return ok(casts >= 4 && names.size === 3 && both > 30 && !busy && out.there && !out.after && !out.listed, out);
});

wornStory('ice-burns-while-it-cuts', 'The ice\'s edges and cracks burn in the crab\'s own colour for as long as a lane can cut you, while it runs out; then they go cold in half a second, and it is only slippery.', () => {
  const [B, W] = wear(['ice', 'fire', 'wind']), cooled = (l) => (W.looks.fKind.getX(W.looks.lying.indexOf(l)) - 1) / 0.4, out = { run: [] }; let lane = null;
  const cut = (name) => { stillHold(B, 0.8, 0); step(20); const c = W.begin(name, W.jellies[W.three.indexOf(name)]); step(60 * 4, () => c.lanes && c.lanes[0].ice.run > 0.3); return c.lanes[0].ice; };
  cast(B, W, 'ice', 0.8, 0, (c) => { if (c.lanes) { lane = c.lanes[0].ice; if (lane.run < 1 && lane.t > 0) out.run.push(cooled(lane)); } }); step(6); out.soon = cooled(lane); step(30); out.cold = cooled(lane); out.left = lane.life - lane.t;
  { const c = cut('ice'); step(1); W.stop(); step(40); out.stopped = cooled(c); }      // (it stops half way: what has run out goes cold too)
  G().GAME.render(); out.built = builds('what the worn jellies leave on the ground');
  return ok(out.built && out.run.length > 5 && out.run.every((k) => abs(k) < 1e-5) && out.soon > 0 && out.soon < 0.5 && out.cold > 0.999 && out.left > 2 && out.stopped > 0.999, out);
});

wornStory('are-your-last', "The three it wears are the player's own dead: the last to die, then those it killed, in their own colours. Each has the attack of the jelly it was; where the six have none like that, or an earlier one of the three has it already, it is dealt one, so no two are ever alike. The light it attacks with stays its attack's. With fewer deaths, or none, the rest are nobody's and all dealt.", () => {
  const F = ['fire', '#20ff20', '#ff20ff'], I = ['ice', '#ff2020', '#ffe020'], N = ['normal', '#2060ff', '#ffffff'], out = {}, bad = [];
  const one = (name, list, want) => withDead(list, () => {
    const B = stillFight(), W = B.worn, L = W.looks; step(2); let same = 0, off = 0; const hues = new Set();
    for (let i = 0; i < 60; i++) { const l = W.draw(); if (new Set(l).size !== 3 || l.some((n) => !POOL.includes(n))) same++; if (want.some((n, j) => n && l[j] !== n)) off++; want.forEach((n, j) => { if (!n) hues.add(l[j]); }); }
    const r = out[name] = { three: W.three.join(), mine: W.jellies.filter((j) => j.own).length, same, off, dealt: hues.size, own: [0, 1, 2].map((i) => +L.skin.getW(i).toFixed(2)), tints: W.jellies.every((j, i) => abs(L.tint.getX(i) - j.color.r) < 0.01), skins: W.jellies.map((j) => (j.own ? '#' + j.own.skin.clone().convertLinearToSRGB().getHexString() : '')).join(), leaves: B.leaves().join() };
    if (same || off || r.mine !== min(3, list.length) || !r.tints || r.own.some((w, i) => (w > 0) !== i < list.length) || want.some((n, j) => n && W.three[j] !== n) || r.leaves !== 'whole,whole,whole') bad.push(name); return r;
  });
  one('three', [F, I, N], ['fire', 'ice', null]); one('alike', [F, F, I], ['fire', null, 'ice']); one('one', [I], ['ice', null, null]); one('none', [], [null, null, null]);
  const its = one('its', [F, I, N, ['poison', '#aa4400', '#00aa44', { by: 'stillclaw' }]], ['fire', 'poison', 'ice']);
  return ok(!bad.length && its.skins === '#20ff20,#aa4400,#ff2020' && out.none.dealt === POOL.length && out.one.dealt === POOL.length - 1, { bad, ...out });
});

wornStory('leaves-them-as-you-did', 'What the run is told of the three as the crab dies: one you broke is broken, the ones you let be go free whole.', () => {
  const B = stillFight(), W = B.worn, { run } = G(), n = run.selves.length; W.light(); step(80); W.hurt(W.jellies[1], 1e6, '#fff'); step(30); const broke = B.leaves().join();
  B.thrown = true; B.part = 3; B.state = 'wait'; B.hp = 1; B.damage(99); step(60 * 2, () => run.selves.length > n); const told = run.selves.slice(n).join(); step(60 * 5);
  return ok(B.dead && broke === 'whole,broken,whole' && told === broke && B.leaves().join() === broke, { dead: B.dead, broke, told, after: B.leaves().join() });
});
