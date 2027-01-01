// Stories: the Stillclaw's fight (src/stillclaw.js), the Paleshore's Boss, on shore number 7. Shared helpers are in ./kit.js; src/stories.js imports this file in order.
import { PLAYER } from '../events.js';
import { CONTENT } from '../content.js';
import { GRADE } from '../graphics.js';
import { juice } from '../juice.js';
import { LOOK } from '../look.js';
import { Vector3 } from 'three';
import { EVERY_ATTACK, G, NIGHT_ATTACKS, checkAttack, holdJelly, hop, ok, record, startStill, step, stillFight, stillHold, story, stub, swim, tp } from './kit.js';

const SK = () => CONTENT.bosses.stillclaw.skills, r3 = (v) => +v.toFixed(3), { sin, cos, hypot, abs, max, min, atan2, PI } = Math;
const hits = (log, what) => log.filter((d) => d.targetId === PLAYER && d.source === 'boss' && (!what || d.from === 'stillclaw-' + what));
const scStory = (name, about, play, more = {}) => story('shore/stillclaw-' + name, { about, shore: true, setup() {}, play, ...more });
const through = (B, most = 60 * 14, each = () => {}) => { const name = B.state; return step(most, () => { each(); return B.state !== name; }); };
const wall = (B, x, z, more) => B.salt.put([{ x: x - 0.1, z }, { x: x + 0.1, z }], more);
// is (x, z) inside what warning w marks (`by` m further out)?
const marked = (w, x, z, by = 0) => {
  const f = w.floor, dx = x - f.position.x, dz = z - f.position.z, s = sin(w.yaw), c = cos(w.yaw), r = hypot(dx, dz), shape = f.material.shape;
  if (shape === 'strip') { const u = dx * s + dz * c; return u > -by && u < w.len + by && abs(dx * c - dz * s) < w.width / 2 + by; }
  if (shape === 'wedge') return r < w.r + by && abs(atan2(sin(atan2(dx, dz) - w.yaw), cos(atan2(dx, dz) - w.yaw))) * r < w.half * r + by;
  return r < w.r + by && r > w.inner - by;
};

scStory('arrives', 'At the end of the night the hill in the middle stands up, and the fight with it begins in the pan where it lay.', () => {
  const B = stillFight(), P = G().player.position; return ok(B.kind === 'stillclaw' && hypot(P.x, P.z) < 1.35 && G().run.phase === 'boss', { at: P.toArray() });
});

scStory('every-attack-warns', 'Each of its attacks shows a floor shape with a volume over it, the two filling together, builds no shader, and leaves no Warning behind.', () => {
  const out = {}, bad = [];
  for (const [name, a] of Object.entries(EVERY_ATTACK.shore.stillclaw)) { const r = out[name] = checkAttack('stillclaw', name, a); if (!(r.shown && r.filling && r.gone && r.newShaders === 0)) bad.push(name); }
  return ok(!bad.length, { bad, ...out });
});

scStory('hits-where-it-marks', 'Wherever the jelly stands, what comes down on it was marked there and full when it hit; and where nothing is marked, and no wave is passing, nothing hits. A jelly that stays where a mark fills is hit.', () => {
  const out = {}, bad = [];
  for (const [name, places] of Object.entries({ set: [0.6, 1.2], set3: [0.7, 1.1], flick: [0.6, 1.1], sidle: [0.5, 1.25], sidle3: [0.9], growl: [0.6, 1.0], gate: [0.6, 1.1], over: [0.1, 0.6, 1.0], leap: [0.5, 1.1], offer: [0.1, 0.6, 1.1], throwing: [0.7, 1.2] })) {
    const last = name.at(-1) === '3', what = last ? name.slice(0, -1) : name, r = out[name] = { hits: 0, unmarked: 0, spared: 0, early: 0 };
    for (const d of places) for (const a of [0.3, -1.4]) {
      const B = startStill(what, { d: 0.6, a, ...(last && { part: 3, extra: 2 }) }), log = record('damage_taken'), wave = () => B.waves.all.some((w) => abs(hypot(P.x - w.x, P.z - w.z) - w.r) < R + 0.08); B.at.x = B.at.z = 0; const P = stillHold(B, d, a).position; if (name === 'growl') wall(B, P.x + 0.05, P.z + 0.16); let was = [], due = 0, struck = -9, waved = false; const R = G().player.cfg.radius;
      step(60 * 12, () => {
        const { x, z } = P, n = hits(log).length, now = B.warn.map((w) => ({ w, k: w.floor.material.progress, on: marked(w, x, z, R + 0.03), deep: marked(w, x, z, -0.02) }));
        if (n) { r.hits += n; if (waved || wave()) { struck = B.t; } else if (!was.some((q) => q.on)) r.unmarked++; else if (what !== 'sidle' && what !== 'flick' && max(...was.filter((q) => q.on).map((q) => q.k)) < 0.78) r.early++; struck = B.t; due = 0; }
        else if (due > 0 && !--due && B.t - struck > 0.75) r.spared++;
        if (!n && what !== 'sidle' && what !== 'flick') for (const q of was) if (q.deep && q.k > 0.95 && !B.warn.includes(q.w)) due = 3;
        was = now; waved = wave(); log.length = 0; return B.state !== what;
      });
    }
    if (r.unmarked || r.spared || r.early || !r.hits) bad.push(name);
  }
  return ok(!bad.length, { bad, ...out });
});

scStory('salt-stays', 'What it puts down, stays: a wall where its claw lay, a bent one where the two shut. At most six pieces stand: the seventh, and the oldest crumbles. The jelly cannot swim or jump through one, nor can a bug, and a piece that comes up under the jelly shoves it out without a jump.', () => {
  let B = startStill('set'); const { player, enemies, input } = G(), P = player.position, out = {}; through(B); out.set = B.salt.standing.length; step(60 * 8); out.stays = B.salt.standing.length; const tall = B.salt.list[0]?.h;
  B = startStill('gate'); through(B); out.gate = B.salt.standing.map((q) => q.pts.length);
  B.salt.clear(); const all = []; for (let i = 0; i < 8; i++) all.push(wall(B, sin(i) * 0.9, cos(i) * 0.9)); step(5); out.most = B.salt.standing.length; out.oldest = !all[0].on && !all[1].on && all[2].on;
  // swim at one, jumping
  B = stillFight(); B.square = B.stalk = () => {}; B.at.x = 0; B.at.z = -0.7; delete player.update; const q = B.salt.put([{ x: -0.5, z: 0.9 }, { x: 0.5, z: 0.9 }]); step(30); tp(0, B.y0 + 0.01, 0.6, 0); let most = 0, deep = 0;
  for (const yaw of [0, PI]) { G().tpc.yaw = yaw; input.keys = new Set(['KeyW']); step(150, () => { input.jumpQueued = G().run.t * 60 % 40 < 1; most = max(most, P.z); deep = max(deep, q.r + player.cfg.radius - B.salt.from(q, P.x, P.z).d); return false; }); } input.keys = new Set(); out.passed = r3(most); out.deep = r3(deep);
  const e = enemies.spawn('roach', P.clone().set(0, B.y0 + 0.01, 1.15)); let bug = 0; tp(0, B.y0 + 0.01, 0.5); holdJelly(); step(60 * 2, () => { bug = max(bug, q.r - B.salt.from(q, e.pos.x, e.pos.z).d); return e.dead; }); out.bug = r3(bug);
  // one that comes up under the jelly
  B.salt.clear(); tp(0.2, B.y0 + 0.01, 0.7); const was = P.clone(); let jump = 0; const u = wall(B, 0.22, 0.7); step(40, () => { jump = max(jump, hypot(P.x - was.x, P.z - was.z)); was.copy(P); return false; }); out.jump = r3(jump); out.clear = r3(B.salt.from(u, P.x, P.z).d - u.r - player.cfg.radius);
  return ok(out.set === 1 && out.stays === 1 && tall > 0.2 && out.gate.join() === '5' && out.most === 6 && out.oldest && out.passed < 0.85 && out.deep < 0.002 && bug < 0.01 && jump < 0.045 && out.clear > -0.002, out);
});

scStory('flick-shoots-a-wall', 'Flick turns a standing piece to point at the jelly, shoots it down a lane and leaves it standing where it stops: inside the pan, or against the next piece. It never picks a piece it stands before.', () => {
  const B = startStill('flick', { d: 0.9, a: 0.1 }), q = B.salt.list[0], from = { ...q.mid }, P = G().player.position; let lane = null; step(60 * 2, () => { if (B.warn[0]) lane = { yaw: B.warn[0].yaw, way: B.salt.way(q) }; return q.fast; }); const quick = q.fast; through(B);
  const went = hypot(q.mid.x - from.x, q.mid.z - from.z), edge = max(...q.pts.map((p) => hypot(p.x, p.z))), turned = abs(sin(lane.yaw - lane.way));
  B.salt.clear(); const M = B.at, a = atan2(P.x - M.x, P.z - M.z); wall(B, M.x - sin(a) * 0.5, M.z - cos(a) * 0.5); step(30); const behind = B.flickable(P);
  return ok(quick && went > 0.4 && edge < 1.36 && turned < 0.25 && q.on && !behind, { went: r3(went), edge: r3(edge), turned: r3(turned), stands: q.on, behind: !!behind });
});

scStory('trips-on-its-own-walls', 'Sidle runs across the pan and through every wall on its way. If it broke one it lies on its back for a second and a half and more, and takes more from a hit; with nothing to break it is only out of breath. It runs over the bugs of its own swarm, too.', () => {
  const run = (walls) => { const B = startStill('sidle', { d: 0.8 }), { enemies } = G(), P = G().player.position; let open = 0, tipped = 0, soft = 1, far = 0; const a = atan2(P.x - B.at.x, P.z - B.at.z); if (walls) wall(B, B.at.x + sin(a) * 0.45, B.at.z + cos(a) * 0.45); const e = enemies.spawn('roach', P.clone().set(B.at.x + sin(a) * 0.6, B.y0 + 0.01, B.at.z + cos(a) * 0.6)); e.stunT = 9;
    through(B, 60 * 9, () => { far = max(far, hypot(B.at.x, B.at.z)); if (B.open) { open += 1 / 60; soft = max(soft, B.soft); } tipped = max(tipped, B.model.want.tipped || 0); }); return { open: r3(open), tipped: r3(tipped), soft, far: r3(far), left: B.salt.standing.length, bug: e.dead }; };
  const broke = run(true), none = run(false); return ok(broke.open > 1.7 && broke.tipped > 0.9 && broke.soft > 1.2 && !broke.left && broke.bug && none.open < 1.1 && !none.tipped && none.far < 0.95 && none.far > 0.6, { broke, none });
});

scStory('growl-bursts-them-all', 'Growl marks every standing piece, cracks it, and bursts it: none is left standing.', () => {
  const B = startStill('growl'); let marks = 0, crack = 0; const n = B.salt.standing.length; through(B, 60 * 9, () => { marks = max(marks, B.warn.length); for (const q of B.salt.list) crack = max(crack, q.crack); }); return ok(n === 3 && marks === 3 && crack > 0.9 && !B.salt.list.length, { n, marks, crack });
});

scStory('walks-over-you', 'Walk Over puts its feet down one at a time where the jelly is, and every other one leaves a stump. Right under its middle no foot lands, and its belly takes more from a hit.', () => {
  let B = startStill('over', { d: 0.7 }); let feet = new Set(), stumps = 0; const put = B.salt.put; B.salt.put = function (...a) { stumps++; return put.apply(this, a); }; through(B, 60 * 9, () => { for (const F of B.A.feet || []) if (F?.down) feet.add(F); }); delete B.salt.put;
  B = startStill('over', { d: 0.7 }); const log = record('damage_taken'), P = G().player.position; let soft = 1; through(B, 60 * 9, () => { P.x = B.at.x; P.z = B.at.z; soft = max(soft, B.soft); });
  return ok(feet.size === SK().over.steps && stumps === SK().over.steps / 2 && !hits(log).length && soft > 1.2, { feet: feet.size, stumps, under: hits(log).length, soft });
});

scStory('the-offer', 'The Offer marks the whole floor but a circle between its claws. In the circle the floor does nothing and its face takes more from a hit; a jelly that stands still there grows salt, is slowed, and the claws hurt it more, but no salted hit does over the most one may; a jump shakes the salt off, and one that leaves before they shut is not hurt at all.', () => {
  const S = SK(), { player } = G(), P = player.position, go = (each) => { const B = startStill('offer'), log = record('damage_taken'), o = { soft: 1, slow: 0 }; tp(0, B.y0 + 0.01, 0); holdJelly(); through(B, 60 * 9, () => { o.soft = max(o.soft, B.soft); o.slow = max(o.slow, B.crust.whole ? G().run.slowK : 0); each?.(B, o); }); o.hits = hits(log).map((h) => r3(h.amount)); return o; };
  const stays = go(), out = go((B) => { if (B.st > S.offer.windup + 0.6) P.z = 0.5; }), shaken = go((B, o) => { if (B.crust.whole && !o.up) { o.up = 1; player.grounded = false; player.velocity.y = 1; } else if (o.up === 1) { o.up = 2; o.left = B.crust.t; player.grounded = true; player.velocity.y = 0; } });
  const B = startStill('offer', { d: 0.6 }), log = record('damage_taken'); tp(0.7, B.y0 + 0.01, 0.5); holdJelly(); through(B); const outside = hits(log).length;
  const C = startStill('offer'), top = record('damage_taken'); step(1); C.crust.whole = true; C.crust.t = S.crust.whole; C.struck(S.leap.dmg, P.clone(), 0, 'leap'); const most = hits(top)[0]?.amount;
  return ok(stays.hits.length === 1 && stays.hits[0] === S.offer.shutDmg * (1 + S.crust.more) && stays.soft > 1.4 && stays.slow >= S.crust.slower && !out.hits.length && shaken.left === 0 && shaken.hits.length === 1 && outside === 1 && most === S.crust.most && S.leap.dmg * (1 + S.crust.more) > most, { stays, out, shaken, outside, most });
});

scStory('throws-everything-once', 'At a tenth of its Health, once, it tears up five pieces and throws them one after another, then lies spent. No one blow can end it before that.', () => {
  const B = stillFight({ part: 3 }); stillHold(B, 0.7); B.goOn(); B.damage(B.maxHp * 2); const hp = B.hp; let thrown = 0, times = 0, was = '', spent = 0, marks = new Set(); step(60 * 40, () => { if (B.state !== was) { was = B.state; if (was === 'throwing') times++; } if (B.state === 'throwing') { for (const w of B.warn) marks.add(w); thrown = marks.size; if (B.open) spent += 1 / 60; } return times && B.state !== 'throwing' && B.st > 0.2; }); step(60 * 5);
  const more = times; step(60 * 20, () => !B.immune); B.damage(99);      // (nothing hurts it while it is away in a leap)
  return ok(hp >= 1 && thrown === SK().throwing.count && more === 1 && spent > 2 && B.dead, { hp, thrown, times: more, spent: r3(spent), dead: B.dead });
});

scStory('swarm-in-shells', 'At 75, 45 and 20% of its Health eight bugs climb in over the edge from all sides, each in a shell of salt: the first hit breaks the shell and does nothing else, the next one hurts.', () => {
  const B = stillFight(), { enemies } = G(), S = SK().swarm, out = { waves: [] }; tp(0, B.y0 + 0.01, 0.7); holdJelly(); const mine = () => enemies.list.filter((e) => !e.proxy && !e.dead);
  for (const at of [S.first, S.second, S.third]) { for (const e of mine()) enemies.kill(e, true); step(30); B.hp = B.maxHp * at - 1; let seen = new Set(), dirs = []; step(90, () => { for (const e of mine()) if (!seen.has(e)) { seen.add(e); dirs.push(atan2(e.pos.x, e.pos.z)); } return false; }); dirs.sort((a, b) => a - b); const gap = max(...dirs.map((d, i) => (i ? d - dirs[i - 1] : d + 2 * PI - dirs.at(-1)))); out.waves.push([seen.size, r3(gap), mine().filter((e) => e.guards === 1).length]); }
  const e = mine()[0], hp = e.hp; enemies.applyDamage(e, 5); out.first = hp - e.hp; const shells = B.crust.bugs.length; step(2); out.broke = shells - B.crust.bugs.length; enemies.applyDamage(e, 5); out.second = hp - e.hp;
  return ok(out.waves.every(([n, gap, shell]) => n === 8 && gap < 1.4 && shell === 8) && out.first === 0 && out.broke === 1 && out.second > 0, out);
});

scStory('a-worm-out-of-its-swarm-comes-warm', 'A mantis of its swarm dies and the worm in it comes out: all of it was built as the game loaded, so no shader is built in the middle of the fight.', () => {
  const B = stillFight(), { enemies, batcher, GAME, APT } = G(), programs = () => APT.renderer.info.programs; const at = new Vector3(0.4, B.y0 + 0.003, 0.4), mantis = enemies.spawn('mantis', at); step(5); batcher.sync(); GAME.compile(); const built = new Set(programs());
  enemies.kill(mantis); let worm = null, out = 0; for (; out < 300; out++) { step(1); worm ||= enemies.list.find((e) => e.type === 'worm'); let seen = 0; worm?.mesh.traverse((o) => { if (o.isMesh && o.visible && o.scale.x > 0.01) seen++; }); if (seen > 30) break; }
  batcher.sync(); GAME.compile(); const more = programs().filter((p) => !built.has(p)).length; return ok(worm && out < 300 && !more, { worm: !!worm, out, more });
});

scStory('never-the-same-twice', 'It never does the same thing twice running, uses all it has in each part, never bursts the salt the Offer has just shut round the jelly, and is likelier to run when the floor is full of walls: over twice as likely as when it is bare.', () => {
  const B = stillFight(), P = G().player.position, seen = [new Set(), new Set(), new Set()]; const run = { bare: [], full: [] }; let twice = 0, unfair = 0; B.at.x = B.at.z = 0; stillHold(B, 0.9);
  for (const part of [1, 2, 3]) { B.part = part; for (let i = 0; i < 480; i++) { B.salt.clear(); for (let k = 0; k < i % 6; k++) wall(B, B.at.x + sin(k * 1.1 + 1) * 0.6, B.at.z + cos(k * 1.1 + 1) * 0.6); const last = B.lately[0], C = B.chances(P); if (last !== 'sidle' && i % 6 % 5 === 0) run[i % 6 ? 'full' : 'bare'].push(C.sidle / Object.values(C).reduce((a, v) => a + v, 0)); const w = B.pick(P); seen[part - 1].add(w); if (w === last) twice++; if (w === 'growl' && last === 'offer') unfair++; } }
  // (its chances themselves, not how the dice fell)
  const n = seen.map((s) => [...s].sort().join(' ')), [bare, full] = [run.bare, run.full].map((l) => l.reduce((a, v) => a + v, 0) / l.length); return ok(!twice && !unfair && seen[0].size === 4 && seen[1].size === 7 && seen[2].size === 8 && full > 2 * bare, { n, twice, unfair, bare: r3(bare), full: r3(full) });
});

scStory('never-pins-the-jelly', 'A jelly caught between its body and a wall is let go: the wall gives way within half a second.', () => {
  const B = stillFight(), P = G().player.position; B.square = B.stalk = () => {}; const c = B.model.points.find(({ p, r }) => p.y - r < B.y0 + 0.09 && hypot(p.x, p.z) > 0.4).p, a = atan2(c.x, c.z); let on = 0; tp(c.x, B.y0 + 0.01, c.z); delete G().player.update; const q = B.salt.put([-0.15, 0.15].map((u) => ({ x: c.x + sin(a) * 0.07 + cos(a) * u, z: c.z + cos(a) * 0.07 - sin(a) * u }))); step(90, () => { if (!q.on) return true; on++; P.x = c.x + sin(a) * 0.02; P.z = c.z + cos(a) * 0.02; return false; });
  return ok(!q.on && on < 45, { frames: on });
});

// a jelly that only walks (0.42 m/s) and hops: it stands where it is till a mark over it has stopped following it, and then goes the shortest way out of it. It hops a wave
const walks = (B, dt, until, most = 14) => {
  const { GAME, player } = G(), P = player.position, R = player.cfg.radius, log = record('damage_taken'), seen = new Map(), out = { marks: 0 }; let hop = 9;
  for (let t = 0; t < most && !until(); t += dt) {
    GAME.step(dt); const key = (w) => [w.x, w.z, w.yaw, w.r, w.len].map((v) => (v ?? 0).toFixed(4)).join(), over = [], set = []; for (const w of B.warn) { const o = seen.get(w) || { at: B.t, key: '' }; if (!seen.has(w)) { seen.set(w, o); out.marks++; } if (key(w) !== o.key) { o.key = key(w); o.since = B.t; } if (B.t - o.since > 0.07) { set.push(w); if (marked(w, P.x, P.z, R + 0.006)) over.push(w); } }
    if (over.length) { let far = 9, way = 0; for (let i = 0; i < 24; i++) { const a = i / 24 * 2 * PI; for (let d = 0.02; d < min(far, 1.4); d += 0.02) { const x = P.x + sin(a) * d, z = P.z + cos(a) * d; if (hypot(x, z) > 1.35 - R || B.salt.near(x, z)[1] < R + 0.005) break; if (!set.some((w) => marked(w, x, z, R + 0.006))) { far = d; way = a; break; } } } if (far < 9) { P.x += sin(way) * 0.42 * dt; P.z += cos(way) * 0.42 * dt; } }
    if (hop > 1 && B.waves.all.some((w) => { const d = hypot(P.x - w.x, P.z - w.z) - w.r; return d > 0 && d / w.speed < 0.22; })) hop = 0; hop += dt; P.y = B.y0 + 0.01 + max(0, 0.632 * hop - 0.5 * hop * hop);
  }
  out.hits = hits(log).map((h) => h.from.slice(10)); return out;
};
scStory('can-be-walked-out-of', 'A jelly that stands in the middle of every mark till it stops following, and then only walks, gets out of each blow of each attack, in every part of the fight, at 24, 30 and 60 frames a second (of a Bad Night\'s seven thrown pieces, one may catch it). A wave it hops.', () => {
  const out = {}, bad = [];      // (as many blows as it ever strikes)
  for (const [name, part, night = ''] of [['set', 1], ['set', 2], ['set', 3], ['sidle', 1], ['sidle', 3], ['growl', 3], ['gate', 3], ['flick', 3], ['leap', 2], ['leap', 3], ['over', 2], ['throwing', 3], ['throwing', 3, ' on a Bad Night']]) for (const fps of [24, 30, 60]) { const B = startStill(name, { d: 0.95, a: 0.2, part, night, extra: 2 }), r = out[name + part + night + '/' + fps] = walks(B, 1 / fps, () => B.state !== name); if (r.hits.length > (night ? 1 : 0) || !r.marks) bad.push(name + part + night + '/' + fps); }
  return ok(!bad.length, { bad, ...out });
});

// On a Bad Night only: Dead Still (src/stillclaw-stare.js)
scStory('dead-still-warns', 'Dead Still, the attack it has on a Bad Night only, shows its Warnings the same way.', () => { const r = checkAttack('stillclaw', 'stare', NIGHT_ATTACKS.stillclaw.stare); return ok(r.shown && r.filling && r.gone && r.newShaders === 0, r); });

scStory('goes-dead-still', 'Dead Still (a Bad Night only): all its salt crumbles and it shuts its eyes; then it looks and blinks, seven times. While it looks it does not stir, the night is black and its eyes are wide; while it blinks they are shut and the night is pale, and its claw comes down on a beat or half beat, in the middle of its mark, on the frame that is full. Then it lies open for two seconds, the night is as it was, and it comes to it again by the clock.', () => {
  const out = {}, bad = [];
  for (const part of [1, 2, 3]) {
    const B = startStill('stare', { d: 0.9, part, salt: 3, night: true }), S = B.skill('stare'), M = B.model, { run } = G(), r = out[part] = { salt: 9, looks: 0, lands: 0, stir: 0, tip: 0, off: 0, full: 1, dark: 1, pale: 0, lids: 9, shut: 0, open: 0 }; let was = { x: 0, z: 0 }, A = B.A, w = null, n = 0, seen = false; stub(run, 'song', null);
    step(60 * 40, () => {
      if (B.state !== 'stare') return true; const looks = A.shut && B.st < A.shut && B.st > A.from + 0.15, blinks = A.shut && B.st > A.shut + 0.25 && B.st < A.hit; if (A.n && !n) r.salt = B.salt.standing.length; if (A.n !== n) { n = A.n; r.looks++; seen = false; }
      if (looks) { if (seen) r.stir = max(r.stir, hypot(B.at.x - was.x, B.at.z - was.z)); seen = true; was = { x: B.at.x, z: B.at.z }; r.dark = min(r.dark, B.dread.on.dark.k); r.lids = min(r.lids, M.now.lids); } if (blinks) { r.shut = max(r.shut, M.now.lids); r.pale = max(r.pale, B.dread.on.dark.k); }
      if (A.mark) { w = A.mark; w.was = w.floor.material.progress; } else if (w) { r.lands++; r.full = min(r.full, w.was); r.tip = max(r.tip, hypot(M.claws[0].tip.x - w.x, M.claws[0].tip.z - w.z)); const at = run.beat * 2; r.off = max(r.off, abs(at - Math.round(at)) / 2 * 60 / B.enemies.bpm); w = null; }
      if (B.open) r.open += 1 / 60;
    });
    for (const k in r) r[k] = r3(r[k]); r.next = r3(B.nextStare); const nights = B.dread.on.dark.to;
    if (!(r.salt === 0 && r.looks === S.times && r.lands === S.times && r.stir < 0.002 && r.tip < 0.06 && r.off < 0.035 && r.full > 0.95 && r.dark > 0.9 && r.pale < 0.4 && r.lids > 1.2 && r.shut < 0.2 && r.open > 2 && nights === [0.35, 0.6, 0.85][part - 1] && r.next > S.every - 25)) bad.push(part);
  }
  return ok(!bad.length, { bad, ...out });
});

scStory('dead-still-sees-every-move', 'While it looks, a jelly that swims or hops is struck, once a look, at any Move speed and in the air as well; one that only slides, or is thrown, is not. A jelly that never moves is under the claw every time. One with +30% Move speed that stands while it looks, and hops away a quarter of a second after it blinks, is never hit, in any part, wherever in the pan it stands.', () => {
  const S = CONTENT.bosses.stillclaw.badNight.stare, { player } = G(), out = {}, bad = [];
  const fight = (how, { part = 1, d = 0.9, a = 0, fast = 1.3 } = {}) => {
    const B = startStill('stare', { d, a, part, night: true }), P = player.position, log = record('damage_taken'); delete player.update; stub(player.cfg, 'walkSpeed', player.cfg.walkSpeed * fast); B.last = {};
    step(60 * 30, (f) => {
      const A = B.A, m = A.mark, looks = A.shut && B.st < A.shut; if (B.state !== 'stare' || A.end) return true; const l = hypot(P.x, P.z) || 1;
      if (how === 'swims') return void swim(P.z / l - P.x / l * 0.3, -P.x / l - P.z / l * 0.3); if (how === 'hops') { if (looks && f % 20 === 0) hop(); return void swim(0, 0); } if (how === 'thrown') { if (looks && f % 20 === 0) player.velocity.x = P.x > 0 ? -0.5 : 0.5; return void swim(0, 0); }
      if (how === 'still' || !m || looks || B.st < A.shut + 0.25) return void swim(0, 0); const x = P.x - m.x, z = P.z - m.z, by = hypot(x, z); if (by > S.radius + player.cfg.radius + 0.03) return void swim(0, 0);      // (knows: with a hop, out by the way that leads back to the middle, or round it)
      const room = (u, v) => min(1.25 - hypot(P.x + u * 0.25, P.z + v * 0.25), hypot(P.x + u * 0.25 - B.at.x, P.z + v * 0.25 - B.at.z) - 0.45, ...B.salt.standing.flatMap((q) => [0.08, 0.16, 0.25].map((k) => hypot(q.mid.x - P.x - u * k, q.mid.z - P.z - v * k) - 0.1)), 0.1);
      if (B.went !== A.shut) { B.went = A.shut; let most = -9; for (let i = 0; i < 16; i++) { const u = sin(i * PI / 8), v = cos(i * PI / 8), k = room(u, v); if (k > most + 1e-6) { most = k; B.way = [u, v]; } } hop(); } swim(...B.way);
    }); swim(0, 0); return hits(log).map((h) => h.amount).join(' ');
  };
  for (const [name, want, got] of [['swims', 'seen', fight('swims')], ['swims three times as fast', 'seen', fight('swims', { fast: 3 })], ['hops', 'seen', fight('hops')], ['still', 'claw', fight('still')]]) { out[name] = got; const n = got.split(' ').filter((h) => +h === (want === 'seen' ? S.seen : S.dmg)).length; if (n < S.times - 1) bad.push(name); }
  out.thrown = fight('thrown'); if (out.thrown.split(' ').includes(String(S.seen))) bad.push('thrown');
  for (const part of [1, 2, 3]) for (const [d, a] of [[0.9, 0], [0.5, 1.2], [1, 2.6]]) { const got = fight('knows', { part, d, a }); out['knows ' + part + ' ' + d] = got; if (got) bad.push('knows ' + part + ' ' + d); }
  return ok(!bad.length, { bad, ...out });
});

scStory('dead-still-comes-alone', 'Dead Still comes alone: what the worn jellies had begun or left lying is gone before it first looks, and its swarm waits till it is over. Brought down to its last throw in the middle of it, it looks no more, and throws.', () => {
  const S = CONTENT.bosses.stillclaw.badNight.stare, { player, enemies } = G(), out = {}, bad = [], mine = () => enemies.list.filter((e) => !e.proxy && !e.dead).length;
  for (const [kind, early] of [['poison', 0.1], ['poison', 1], ['poison', 3.8], ['prism', 0.1], ['prism', 1], ['wind', 0.1], ['wind', 1]]) {      // (at 3.8 s its pool lies there)
    const B = startStill('stare', { d: 0.9, part: 2, night: true }); B.go('rest'); B.idle = 0; B.worn.begin(kind); step(60 * early); const lay = B.worn.left.length; B.go('stare'); const log = record('damage_taken'); let n = 0; step(60 * 4, () => { n = B.A.n; return n > 0 && B.st > B.A.shut - 0.05; }); const h = hits(log).length; out[kind + early] = { h, lay, left: B.worn.left.length }; if (h || B.worn.left.length || B.worn.cast || n !== 1 || early > 3 && !lay) bad.push(kind + early);
  }
  { const B = startStill('stare', { d: 0.9, part: 2, night: true }); const before = mine(), at = CONTENT.bosses.stillclaw.skills.swarm; step(60 * 2); B.swarms = 0; B.hp = B.maxHp * at.first - 1; let during = 0, after = 0; step(60 * 40, () => { if (B.state === 'stare') during = max(during, mine() + B.queue.length - before); else after = max(after, B.queue.length); return after > 0; }); out.swarm = { during, after }; if (during || !after) bad.push('swarm'); }
  { const B = startStill('stare', { d: 0.9, part: 3, night: true }); B.goOn(); B.go('stare'); step(60 * 2); const n = B.A.n, t = B.t; B.damage(B.maxHp * 2); let looks = n; step(60 * 30, () => { if (B.state === 'stare') looks = B.A.n; return B.state === 'throwing'; }); out.last = { n, looks, secs: r3(B.t - t), state: B.state }; if (n !== 1 || looks !== 1 || B.state !== 'throwing' || B.t - t > 7) bad.push('last'); }
  return ok(!bad.length, { bad, ...out });
});

scStory('strikes-on', 'Set Down is one blow or two in the first part, two in the second (the small claw after the big one) and three in the third, the last with both claws at once, wide; the Sidle comes back at most once in the first and second part, once or twice in the third. Every blow has a Warning of its own for 0.8 s or more, and after a run of them it is stuck, or tired, for longer than after one.', () => {
  const run = (name, part, extra) => { const B = startStill(name, { part, extra }), log = [], seen = new Map(); let end = 0; stillHold(B, 0.95); const P = G().player.position, end_ = () => B.state !== name; let ran = 0; step(60 * 14, () => { if (name === 'sidle' && B.A.gone > 0.9 * B.A.run && ran !== B.A.lane) { ran = B.A.lane; P.x = -B.at.x * 0.8; P.z = -B.at.z * 0.8; } for (const w of B.warn) if (!seen.has(w)) seen.set(w, B.t); for (const [w, at] of seen) if (at && !B.warn.includes(w)) { log.push({ secs: r3(B.t - at), wide: w.width }); seen.set(w, 0); end = B.t; } return end_(); }); return { n: log.length, least: min(...log.map((l) => l.secs)), wide: max(...log.map((l) => l.wide)), after: r3(B.t - end) }; };
  const set = [1, 2, 3].map((p) => run('set', p)), once = run('sidle', 1); const more = [run('set', 1, 2).n, run('sidle', 1, 2).n, run('sidle', 2, 2).n], S = SK().set, two = new Set(), three = new Set(); let least = 9; for (let i = 0; i < 6; i++) { const b = run('sidle', 2, 0.25), c = run('sidle', 3, 0.25); two.add(b.n); three.add(c.n); least = min(least, b.least, c.least); }
  return ok(set.map((s) => s.n).join() === '1,2,3' && set[0].wide === S.width && set[2].wide === S.wide && min(...set.map((s) => s.least), least) >= 0.8 && set[1].after > set[0].after && set[2].after > set[1].after && once.n === 1 && more.join() === '2,2,2' && [...two].every((n) => n <= 2) && [...three].every((n) => n === 2 || n === 3), { set, once, more, two: [...two], three: [...three], least });
});

scStory('drops-in', 'Drop In: it sinks, dead still, and is up out of the picture, where nothing hurts it; its shadow and the Warning come after the jelly, tighten and stop, and it lands there, on the very frame the mark is full, at 24, 30 and 60 frames a second. Just inside the mark it hits, just outside it does not; the salt under it bursts; the wave that runs out from under it hits a jelly on the floor and not one in the air; and it is stuck for a second and more.', () => {
  const out = {}, bad = [], S = SK().leap, { GAME, player } = G(), P = player.position, R = player.cfg.radius;
  for (const fps of [24, 30, 60]) for (const [who, by, up] of [['in', -0.02, 0], ['out', 0.02, 0], ['air', 0.02, 0.12]]) {
    const B = startStill('leap', { d: 0.9 }), log = record('damage_taken'), y = B.y0, under = []; let high = 0, still = 0, open = 0, at = null, w = null, full = 0, shadow = 0, hurt = 0, first = 0, put = false, ring = 0, land = 0;
    for (let t = 0; t < 9 && B.state === 'leap'; t += 1 / fps) {
      GAME.step(1 / fps); const M = B.model; high = max(high, M.at.y - y); if (M.want.still && M.at.y === y) still += 1 / fps; if (B.open) open += 1 / fps; if (M.at.y - y > 1) { const hp = B.hp; B.damage(50); hurt += hp - B.hp; } const n = B.warn[0]; if (n) { w = n; full = n.floor.material.progress; at = { x: n.x, z: n.z }; if (M.at.y - y > 0.5) shadow = max(shadow, hypot(M.at.x - n.x, M.at.z - n.z)); }
      if (n && !put && B.st > 1 + S.rises + S.hunts + 0.1) { put = true; const k = -1 / (hypot(n.x, n.z) || 1); under.push(wall(B, n.x + 0.1, n.z + 0.1)); P.set(n.x + n.x * k * (S.radius + R + by), y + 0.01 + up, n.z + n.z * k * (S.radius + R + by)); P.x = n.x + n.x * k * (S.radius + R + by); }
      if (!n && w && !land) { land = B.st; first = hits(log).length; } if (land && B.st > land + 0.1 && !ring) { ring = 1; if (under[0].on) bad.push('salt'); }
    }
    const r = out[who + fps] = { high: r3(high), still: r3(still), open: r3(open), full: r3(full), shadow: r3(shadow), hurt, first, all: hits(log).length };
    if (!(high > 2 && still > 0.3 && open > 1.2 && full > 0.95 && shadow < 1e-6 && !hurt && first === (who === 'in' ? 1 : 0) && r.all === (who === 'air' ? 0 : 1))) bad.push(who + fps);
  }
  return ok(!bad.length, { bad, ...out });
});

scStory('drops-in-again', 'Now and then in the second part, and mostly in the third, it goes straight up again from where it landed and comes down a second time: each time under a Warning of its own that stands still for over a second, and it is open only after the last. With its last throw due it does not go up again.', () => {
  const S = SK().leap, out = {}, bad = [];
  for (const part of [2, 3]) { const B = startStill('leap', { d: 0.9, part, extra: 2 }), log = [], seen = new Map(); let open = 0; through(B, 60 * 14, () => { for (const w of B.warn) { const o = seen.get(w) || { x: 9, z: 9 }; if (hypot(w.x - o.x, w.z - o.z) > 1e-4) { o.x = w.x; o.z = w.z; o.at = B.t; } seen.set(w, o); } for (const [w, o] of seen) if (o.at && !B.warn.includes(w)) { log.push(r3(B.t - o.at)); o.at = 0; } if (B.open && log.length) open = open || log.length; });
    out[part] = { log, open }; if (!(log.length === 2 && min(...log) > 1 && open === 2)) bad.push(part); }
  const B = startStill('leap', { d: 0.9, part: 3 }); let lands = 0; const real = B.model.land; stub(B.model, 'land', function (...a) { lands++; return real.apply(this, a); }); through(B); const D = startStill('leap', { d: 0.9, part: 3, extra: 2 }); let due = 0; const land = D.model.land; stub(D.model, 'land', function (...a) { due++; return land.apply(this, a); }); D.hp = D.maxHp * SK().throwing.at; through(D);
  return ok(!bad.length && lands === 1 && due === 1 && S.again >= S.after, { bad, ...out, lands, due });
});

scStory('keeps-at-it', 'It hardly lets up: with a jelly swimming round it, it strikes at least 25 times a minute in the first part and 22 in each of the others (where a blow takes longer, and the dice pick more), counting nothing that the jellies on its back do, and it is never longer than 3.3 s, its openings and all, without a Warning of its own.', () => {
  const out = {}, bad = [];
  for (const part of [1, 2, 3]) {
    const B = stillFight({ part }), P = G().player.position, was = new Map(); tp(0, B.y0 + 0.01, 0.8); holdJelly(); B.goOn(); let blows = 0, last = -9, quiet = 0, longest = 0, secs = 90;
    for (let i = 0; i < secs * 30; i++) {
      const a = i * 0.42 / 0.8 / 30; P.x = sin(a) * 0.8; P.z = cos(a) * 0.8; G().GAME.step(1 / 30); let hit = false; for (const [w, k] of was) if (!B.signs.includes(w)) { hit ||= k > 0.9; was.delete(w); } for (const w of B.signs) was.set(w, w.floor.material.progress); if (hit && B.t - last > 0.2) { last = B.t; blows++; }
      quiet = B.signs.length ? 0 : quiet + 1 / 30; longest = max(longest, quiet);
    }
    const r = out[part] = { aMinute: r3(blows / secs * 60), longest: r3(longest) }; if (r.aMinute < [25, 22, 22][part - 1] || longest > 3.3) bad.push(part);
  }
  return ok(!bad.length, { bad, ...out });
});

scStory('bursts-and-freezes', 'Between its attacks it stands dead still, then runs sideways round the jelly far too fast, then is still again; now and then it makes as if to strike. It marks nothing then, because nothing hits: it never touches the jelly, let alone shoves it, wherever the jelly stands.', () => {
  const out = {}, bad = [];
  for (const [part, d, a] of [[1, 0.98, 0], [2, 0.5, 1], [3, 1.1, 2.5]]) {
    const B = stillFight({ part }), log = record('damage_taken'), P = tp(sin(a) * d, B.y0 + 0.01, cos(a) * d) || holdJelly().position, carry = B.carry; let shove = 0, top = 0, marks = 0, feints = 0, bursts = 0, still = 0, near = 9, on = false, quick = false, x = B.at.x, z = B.at.z, n = 0; B.worn.wait = 1e9; B.worn.stop();
    B.carry = function (...q) { const p = carry.apply(this, q); shove = max(shove, p.length()); return p; }; B.pick = () => 'rest'; B.go('rest'); step(60 * 2); shove = 0; x = B.at.x; z = B.at.z;
    step(60 * 25, () => { const v = hypot(B.at.x - x, B.at.z - z) * 60; x = B.at.x; z = B.at.z; top = max(top, v); n++; if (v < 0.02) still++; const go = v > 1; if (go && !quick) bursts++; quick = go; const f = B.A.beats?.[0]?.[0] === 'feint'; if (f && !on) feints++; on = f; marks += B.warn.length; near = min(near, hypot(B.at.x - P.x, B.at.z - P.z)); return false; });
    // (it is more restless in its last part: still 15 to 20% of the time over a few rolls, 27 to 36% before)
    const r = out[part] = { shove: r3(shove), top: r3(top), bursts, feints, still: r3(still / n), near: r3(near), marks, hits: hits(log).length }; if (!(shove === 0 && top > 2.5 && top < 5.5 && bursts > 5 && feints > 0 && still / n > [0.2, 0.2, 0.1][part - 1] && !marks && !r.hits)) bad.push(part);
  }
  return ok(!bad.length, { bad, ...out });
});

scStory('moves-alike-at-any-frame-rate', 'Its weight is the same at 24, 30 and 60 frames a second: walking, turning, bursting and running across the pan it is in the same place at the same time.', () => {
  const go = (fps) => { const B = startStill('sidle', { d: 0.9, a: 0.5 }), dt = 1 / fps, at = [], see = () => at.push(B.at.x, B.at.z, B.model.face), { GAME } = G(), P = G().player.position; for (let i = 0; i < Math.round(2 * fps); i++) GAME.step(dt); see();
    B.go('wait'); B.wait = (h) => { if (B.st < 1.001) { B.drive(h, 0.1, -0.4); B.turnTo(h, 1.2); } else { const x = B.at.x - P.x, z = B.at.z - P.z; B.A.arc ||= { a: atan2(x, z), d: hypot(x, z), to: atan2(x, z) + 0.5, off: 0.9, x: P.x, z: P.z, secs: 0.35 }; B.A.from = 1; B.scuttle(h, P, B.st - 1); } }; for (let i = 0; i < fps; i++) GAME.step(dt); see(); for (let i = 0; i < fps; i++) GAME.step(dt); see(); B.wait = () => {}; return at; };
  const [a, b, c] = [60, 30, 24].map(go), apart = max(...a.map((v, i) => max(abs(v - b[i]), abs(v - c[i])))); return ok(apart < 0.03, { apart: r3(apart), a: a.map(r3), b: b.map(r3), c: c.map(r3) });
});

scStory('shuts-you-in-with-it', 'After the Gate a Growl or a Set Down may come at once, in the second and third part: a jelly caught between its claws and the wall they left can walk out of either.', () => {
  const out = {}, bad = []; for (const then of ['growl', 'set']) { const B = startStill('gate', { d: 0.9 }), P = G().player.position; through(B); const said = B.then; stillHold(B, 0.95); B.go(then); const r = out[then] = { said, ...walks(B, 1 / 60, () => B.state !== then) }; if (r.hits.length || !r.marks) bad.push(then); }
  const B = stillFight({ part: 3 }), all = new Set(); for (let i = 0; i < 24; i++) { stillHold(B, 0.9); B.then = null; B.go('gate'); step(60 * 5, () => B.state !== 'gate'); all.add(B.then); B.salt.clear(); } return ok(!bad.length && all.has('growl') && all.has('set'), { bad, ...out, all: [...all] });
});

scStory('changes-of-part', 'Each part begins with a moment of its own, none longer than 2.6 s, in which nothing can hurt it: it shows itself, the jellies on it wake, it tears at its shell. The night is darker each time, and after the last it drops in at once.', () => {
  const B = stillFight(), S = SK(), dark = [], D = B.dread, real = D.dark; D.dark = function (k, ...a) { dark.push(k); return real.call(this, k, ...a); }; stillHold(B, 0.9); const out = {}; let next = '';
  B.go('first'); out.first = r3(through(B) / 60); for (const [name, lit] of [['wear', true], ['grip', true]]) { B.go(name); const hp = B.hp; B.damage(100); if (B.hp !== hp) out.hurt = name; out[name] = r3(through(B) / 60); if (B.worn.lit !== lit) out.dark = name; } next = B.then; B.goOn(); const did = B.state;
  return ok(!out.hurt && !out.dark && max(out.first, out.wear, out.grip) <= 2.6 && dark.join() === '0.35,0.6,0.85' && next === 'leap' && did === 'leap' && S.grip.time <= 2.6, { ...out, dark, next, did });
});

scStory('feels-a-blow', 'A big hit throws it back and it snarls, at most every 0.7 s; when it hits the jelly the jelly is thrown and the eye is knocked with it.', () => {
  const B = stillFight(), M = B.model, D = B.dread, jolt = M.jolt, kick = D.kick; let jolts = 0, kicks = 0, away = 0, mouth = 0; stillHold(B, 0.9); const P = G().player.position; M.jolt = function (dir, k) { jolts++; away = dir.x * (B.at.x - P.x) + dir.z * (B.at.z - P.z); return jolt.call(this, dir, k); }; D.kick = function (...a) { kicks++; return kick.apply(this, a); };
  for (let i = 0; i < 30; i++) { B.damage(12); step(1); mouth = max(mouth, M.want.mouth); } const n = jolts; step(60); const small = jolts; B.damage(3); const quiet = jolts === small, log = record('knockback'); B.struck(9, B.at.clone(), 1.4, 'set'); delete M.jolt; delete D.kick; return ok(n === 1 && quiet && away > 0 && mouth > 0.8 && kicks === 1 && log.some((k) => k.targetId === PLAYER && k.force === 1.4), { n, quiet, away: r3(away), mouth, kicks });
});

scStory('corner-of-salt', 'Where two pieces of salt meet, both hold the jelly: swimming into the corner at 24 frames a second, from any side, it is never left deep in either.', () => {
  const { GAME, input, player } = G(), B = stillFight(), P = player.position, deep = {}; B.square = B.stalk = B.rest = () => {}; B.at.x = 0; B.at.z = -0.75; delete player.update;
  const V = [B.salt.put([{ x: 0, z: 0.75 }, { x: -0.17, z: 0.4 }]), B.salt.put([{ x: 0, z: 0.75 }, { x: 0.17, z: 0.4 }])]; step(40);
  for (const k of [['KeyW'], ['KeyS'], ['KeyA'], ['KeyD'], ['KeyW', 'KeyA'], ['KeyW', 'KeyD'], ['KeyS', 'KeyA'], ['KeyS', 'KeyD']]) {
    tp(0, B.y0 + 0.005, 0.47); input.keys = new Set(k); let most = 0; for (let i = 0; i < 30; i++) { GAME.step(1 / 24); for (const q of V) if (q.on) most = max(most, q.r + player.cfg.radius - B.salt.from(q, P.x, P.z).d); } deep[k.join('+')] = r3(most);
  }
  input.keys = new Set(); return ok(V.every((q) => q.on) && max(...Object.values(deep)) < 0.016, deep);
});

const whole = (dt) => () => {
  const { GAME, APT, batcher, input, player, run } = G(), B = stillFight(), P = player.position; batcher.sync(); GAME.compile(); const built = new Set(APT.renderer.info.programs), parts = [], states = new Set(); let t = 0, far = 0, dead = 0, wrong = 0, jump = 0, most = 0, at = 0, stuck = 0, inside = 0, hx = P.x, hz = P.z; delete player.update; B.goOn();
  for (let i = 0; t < 150 && dead < 1.5; t += dt, i++) {
    if (i % Math.round(0.5 / dt) === 0) { const k = Math.floor(Math.random() * 5); input.keys = new Set([['KeyW'], ['KeyA'], ['KeyS'], ['KeyD'], []][k]); if (Math.random() < 0.35) input.jumpQueued = true; if (!B.dead) B.damage(B.maxHp * 9 / 1400); }
    GAME.step(dt); jump = max(jump, hypot(P.x - hx, P.z - hz)); hx = P.x; hz = P.z; states.add(B.state); if (parts.at(-1) !== B.part && !B.dead) parts.push(B.part); if (B.dead) { dead += dt; continue; }
    far = max(far, hypot(P.x, P.z)); at = max(at, hypot(B.at.x, B.at.z)); most = max(most, B.salt.standing.length); if (![P.x, P.y, P.z, B.at.x, B.at.z, B.model.face].every(isFinite)) wrong++; let held = false; for (const q of B.salt.list) if (q.on && q.k >= 1 && !q.fast && P.y < B.y0 + q.h && B.salt.from(q, P.x, P.z).d < q.r + player.cfg.radius - 0.02) { held = true; break; } stuck = held ? stuck + dt : 0; inside = max(inside, stuck);
  }
  input.keys = new Set(); batcher.sync(); GAME.compile(); const more = APT.renderer.info.programs.filter((p) => !built.has(p)), r = { secs: r3(t), parts, states: [...states].join(' '), dead: B.dead, far: r3(far), at: r3(at), most, jump: r3(jump), inside: r3(inside), wrong, marks: B.warn.length, built: more.map((p) => p.name) };
  return ok(B.dead && parts.join() === '1,2,3' && ['set', 'flick', 'sidle', 'growl', 'gate', 'over', 'leap', 'offer', 'throwing'].filter((s) => states.has(s)).length >= 6 && states.has('throwing') && states.has('leap') && far < 1.46 && at < 0.98 && most <= 6 && jump < SK().flick.speed * dt + 0.08 && inside < 0.45 && !wrong && !B.warn.length && !more.length, r);
};
for (const fps of [24, 30, 60]) scStory(`whole-fight-at-${fps}`, `Played from the first blow to the last at ${fps} steps a second by a jelly that swims anywhere and hops: all three parts, no blow carries it past one, the jelly is never lost, stuck in salt or moved in a jump (further in a step than a flicked wall carries it), no more than six pieces stand, nothing is left behind, and no shader is built on the way.`, whole(1 / fps));

scStory('starts-an-attack-once', 'However uneven the frames, each attack starts once: with a second frame longer than the first it makes the same marks and leaves the same salt as with even ones.', () => {
  const { GAME } = G(), bad = {};
  for (const name of ['set', 'flick', 'sidle', 'growl', 'gate', 'over', 'leap', 'offer', 'throwing']) {
    const seen = [1 / 60, 1 / 50].map((second) => { const B = startStill(name), real = B.sign, put = B.salt.put; let n = 0, salt = 0; B.sign = function (...a) { n++; return real.apply(this, a); }; B.salt.put = function (...a) { salt++; return put.apply(this, a); }; GAME.step(1 / 60); GAME.step(second); for (let i = 0; i < 60 * 9 && B.state === name; i++) GAME.step(1 / 60); return name === 'flick' ? salt : [n, salt].join('/'); });
    if (seen[0] !== seen[1]) bad[name] = seen;
  }
  return ok(!Object.keys(bad).length, bad);
});

scStory('eye-comes-round', 'With the crab behind the view, the view comes round by itself till it stands beyond the jelly, no faster than its limit and without a jerk. Turned by the player it is theirs for a second; with Reduce effects it never turns by itself; after the fight it is left alone.', () => {
  const B = stillFight(), turned = (a, b) => Math.atan2(sin(a - b), cos(a - b)), P = G().player.position, off = () => abs(turned(Math.atan2(P.x - B.at.x, P.z - B.at.z), tpc.yaw)), most = LOOK.num('stillclaw-camera-turn', 0) / 60;
  const back = () => { step(30); tp(B.at.x + sin(tpc.yaw + PI * 0.9) * 0.7, B.y0 + 0.01, B.at.z + cos(tpc.yaw + PI * 0.9) * 0.7); holdJelly(); tpc.snapTo(P); };
  back(); const from = off(); let was = tpc.yaw, go = 0, top = 0, jerk = 0; step(240, () => { const v = turned(tpc.yaw, was); was = tpc.yaw; jerk = max(jerk, abs(v - go)); go = v; top = max(top, abs(v)); return false; }); const to = off();
  back(); tpc._hands = 0; let yaw = tpc.yaw; step(60, () => { tpc._hands = 0; return false; }); const hands = abs(turned(tpc.yaw, yaw)); juice.calm = true; step(5); yaw = tpc.yaw; step(60); const calm = abs(turned(tpc.yaw, yaw)); juice.calm = false;
  return ok(from > 2 && to < 0.7 && top <= most + 1e-6 && jerk < most * 0.15 && hands < 1e-6 && calm < 1e-6, { from: r3(from), to: r3(to), top: r3(top * 60), jerk: r3(jerk * 60), hands: r3(hands), calm: r3(calm) });
});

scStory('eye-goes-over-it', 'When it stands between the eye and the jelly the eye goes up and out to look over it, and comes back down once it is out of the way.', () => {
  const B = stillFight(), low = B.view.pitch, yaw = B.shore.yaw || 0, at = (d) => { tp(B.at.x + sin(yaw) * d, B.y0 + 0.01, B.at.z + cos(yaw) * d); holdJelly(); step(180, () => { tpc._hands = 0; return false; }); return r3(B.camera.pitch); };      // (a hand on the view, so that it does not come round by itself)
  const front = at(0.6), behind = at(-0.6), again = at(0.6); return ok(abs(front - low) < 0.02 && behind > low + 0.08 && abs(again - low) < 0.05, { low, front, behind, again });
});

scStory('light-in-the-floor-is-not-softened', 'The scenery of the shore is softened (look.css --shore-calm, --shore-soft), but not the pink light the Stillclaw\'s own weight puts in the cracks of its floor: it adds nearly as much red as if nothing were softened.', () => {
  startStill('sidle', { d: 0.8 }); step(45); stub(GRADE, 'grain', 0);
  const { APT, gfx, batcher } = G(), gl = APT.renderer.getContext(), w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, U = APT.jungle.root.getObjectByName('jungle ground').material.uniforms, heart = U.uHeart.value.clone(), beat = U.uBeat.value.clone(), was = [U.uCalm.value.w, U.uGentle.value], shots = [];
  const shot = () => { batcher.sync(); gfx.render(); const px = new Uint8Array(w * h * 4); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px); return px; };
  U.uBeat.value.set(0, 0.4, 1, 0);      // (its heart held at one beat, by the jelly, and no plates heaving: how strong the light is and where changes from one moment to the next)
  for (const dial of [was, [0, 0]]) { [U.uCalm.value.w, U.uGentle.value] = dial; U.uHeart.value.copy(heart); const on = shot(); U.uHeart.value.setRGB(0, 0, 0); shots.push([on, shot()]); }
  [U.uCalm.value.w, U.uGentle.value] = was; U.uHeart.value.copy(heart); U.uBeat.value.copy(beat);
  let many = 0; const red = [0, 0];
  for (let k = 0; k < w * h * 4; k += 4) if (shots[1][0][k] - shots[1][1][k] > 15) { many++; shots.forEach(([on, off], i) => { red[i] += on[k] - off[k]; }); }
  return ok(many > 2000 && red[0] > red[1] * 0.75, { many, soft: r3(red[0] / many), full: r3(red[1] / many), kept: r3(red[0] / red[1]) });
}, { readback: true });
