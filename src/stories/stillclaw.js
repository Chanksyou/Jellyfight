// Stories: the Stillclaw's fight (src/stillclaw.js), the Paleshore's Boss, on shore number 7. Shared helpers are in ./kit.js; src/stories.js imports this file in order.
import { PLAYER } from '../events.js';
import { CONTENT } from '../content.js';
import { EVERY_ATTACK, G, checkAttack, holdJelly, ok, record, startStill, step, stillFight, stillHold, story, tp } from './kit.js';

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

scStory('hits-where-it-marks', 'Wherever the jelly stands, what comes down on it was marked there and full when it hit; and where nothing is marked, nothing hits. A jelly that stays where a mark fills is hit.', () => {
  const out = {}, bad = [];
  for (const [name, places] of Object.entries({ set: [0.45, 0.8, 1.2], flick: [0.6, 1.1], sidle: [0.5, 0.9, 1.25], growl: [0.6, 1.0], gate: [0.5, 0.8, 1.2], over: [0.1, 0.6, 1.0], offer: [0.1, 0.6, 1.1], throwing: [0.7, 1.2] })) {
    const r = out[name] = { hits: 0, unmarked: 0, spared: 0, early: 0 };
    for (const d of places) for (const a of [0.3, -1.4]) {
      const B = startStill(name, { d: 0.6, a }), log = record('damage_taken'); B.at.x = B.at.z = 0; const P = stillHold(B, d, a).position; if (name === 'growl') wall(B, P.x + 0.05, P.z + 0.16); let was = [], due = 0, struck = -9; const R = G().player.cfg.radius;
      step(60 * 12, () => {
        const { x, z } = P, n = hits(log).length, now = B.warn.map((w) => ({ w, k: w.floor.material.progress, on: marked(w, x, z, R + 0.03), deep: marked(w, x, z, -0.02) }));
        if (n) { r.hits += n; if (!was.some((q) => q.on)) r.unmarked++; else if (name !== 'sidle' && name !== 'flick' && max(...was.filter((q) => q.on).map((q) => q.k)) < 0.78) r.early++; struck = B.t; due = 0; }
        else if (due > 0 && !--due && B.t - struck > 0.75) r.spared++;
        if (!n && name !== 'sidle' && name !== 'flick') for (const q of was) if (q.deep && q.k > 0.95 && !B.warn.includes(q.w)) due = 3;
        was = now; log.length = 0; return B.state !== name;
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

scStory('trips-on-its-own-walls', 'Sidle runs across the pan and through every wall on its way. If it broke one it lies on its back for over 2 s and takes more from a hit; with nothing to break it is only out of breath. It runs over the bugs of its own swarm, too.', () => {
  const run = (walls) => { const B = startStill('sidle', { d: 0.8 }), { enemies } = G(), P = G().player.position; let open = 0, tipped = 0, soft = 1, far = 0; const a = atan2(P.x - B.at.x, P.z - B.at.z); if (walls) wall(B, B.at.x + sin(a) * 0.45, B.at.z + cos(a) * 0.45); const e = enemies.spawn('roach', P.clone().set(B.at.x + sin(a) * 0.6, B.y0 + 0.01, B.at.z + cos(a) * 0.6)); e.stunT = 9;
    through(B, 60 * 9, () => { far = max(far, hypot(B.at.x, B.at.z)); if (B.open) { open += 1 / 60; soft = max(soft, B.soft); } tipped = max(tipped, B.model.want.tipped || 0); }); return { open: r3(open), tipped: r3(tipped), soft, far: r3(far), left: B.salt.standing.length, bug: e.dead }; };
  const broke = run(true), none = run(false); return ok(broke.open > 2 && broke.tipped > 0.9 && broke.soft > 1.2 && !broke.left && broke.bug && none.open < 1.1 && !none.tipped && none.far < 0.95 && none.far > 0.6, { broke, none });
});

scStory('growl-bursts-them-all', 'Growl marks every standing piece, cracks it, and bursts it: none is left standing.', () => {
  const B = startStill('growl'); let marks = 0, crack = 0; const n = B.salt.standing.length; through(B, 60 * 9, () => { marks = max(marks, B.warn.length); for (const q of B.salt.list) crack = max(crack, q.crack); }); return ok(n === 3 && marks === 3 && crack > 0.9 && !B.salt.list.length, { n, marks, crack });
});

scStory('walks-over-you', 'Walk Over puts its feet down one at a time where the jelly is, and every other one leaves a stump. Right under its middle no foot lands, and its belly takes more from a hit.', () => {
  let B = startStill('over', { d: 0.7 }); let feet = new Set(); through(B, 60 * 9, () => { for (const F of B.A.feet || []) if (F?.down) feet.add(F); }); const stumps = B.salt.standing.length;
  B = startStill('over', { d: 0.7 }); const log = record('damage_taken'), P = G().player.position; let soft = 1; through(B, 60 * 9, () => { P.x = B.at.x; P.z = B.at.z; soft = max(soft, B.soft); });
  return ok(feet.size === SK().over.steps && stumps >= 3 && !hits(log).length && soft > 1.2, { feet: feet.size, stumps, under: hits(log).length, soft });
});

scStory('the-offer', 'The Offer marks the whole floor but a circle between its claws. In the circle the floor does nothing and its face takes more from a hit; a jelly that stands still there grows salt, is slowed, and the claws hurt it more; a jump shakes the salt off, and one that leaves before they shut is not hurt at all.', () => {
  const S = SK(), { player } = G(), P = player.position, go = (each) => { const B = startStill('offer'), log = record('damage_taken'), o = { soft: 1, slow: 0 }; tp(0, B.y0 + 0.01, 0); holdJelly(); through(B, 60 * 9, () => { o.soft = max(o.soft, B.soft); o.slow = max(o.slow, B.crust.whole ? G().run.slowK : 0); each?.(B, o); }); o.hits = hits(log).map((h) => r3(h.amount)); return o; };
  const stays = go(), out = go((B) => { if (B.st > S.offer.windup + 0.6) P.z = 0.5; }), shaken = go((B, o) => { if (B.crust.whole && !o.up) { o.up = 1; player.grounded = false; player.velocity.y = 1; } else if (o.up === 1) { o.up = 2; o.left = B.crust.t; player.grounded = true; player.velocity.y = 0; } });
  const B = startStill('offer', { d: 0.6 }), log = record('damage_taken'); tp(0.7, B.y0 + 0.01, 0.5); holdJelly(); through(B); const outside = hits(log).length;
  return ok(stays.hits.length === 1 && stays.hits[0] === S.offer.shutDmg * (1 + S.crust.more) && stays.soft > 1.4 && stays.slow >= S.crust.slower && !out.hits.length && shaken.left === 0 && shaken.hits.length === 1 && outside === 1, { stays, out, shaken, outside });
});

scStory('throws-everything-once', 'At a tenth of its Health, once, it tears up five pieces and throws them one after another, then lies spent. No one blow can end it before that.', () => {
  const B = stillFight({ part: 3 }); stillHold(B, 0.7); B.goOn(); B.damage(B.maxHp * 2); const hp = B.hp; let thrown = 0, times = 0, was = '', spent = 0, marks = new Set(); step(60 * 40, () => { if (B.state !== was) { was = B.state; if (was === 'throwing') times++; } if (B.state === 'throwing') { for (const w of B.warn) marks.add(w); thrown = marks.size; if (B.open) spent += 1 / 60; } return times && B.state !== 'throwing' && B.st > 0.2; }); step(60 * 5);
  const more = times; B.damage(99); return ok(hp >= 1 && thrown === SK().throwing.count && more === 1 && spent > 2 && B.dead, { hp, thrown, times: more, spent: r3(spent), dead: B.dead });
});

scStory('swarm-in-shells', 'At 75, 45 and 20% of its Health eight bugs climb in over the edge from all sides, each in a shell of salt: the first hit breaks the shell and does nothing else, the next one hurts.', () => {
  const B = stillFight(), { enemies } = G(), S = SK().swarm, out = { waves: [] }; tp(0, B.y0 + 0.01, 0.7); holdJelly(); const mine = () => enemies.list.filter((e) => !e.proxy && !e.dead);
  for (const at of [S.first, S.second, S.third]) { for (const e of mine()) enemies.kill(e, true); step(30); B.hp = B.maxHp * at - 1; let seen = new Set(), dirs = []; step(90, () => { for (const e of mine()) if (!seen.has(e)) { seen.add(e); dirs.push(atan2(e.pos.x, e.pos.z)); } return false; }); dirs.sort((a, b) => a - b); const gap = max(...dirs.map((d, i) => (i ? d - dirs[i - 1] : d + 2 * PI - dirs.at(-1)))); out.waves.push([seen.size, r3(gap), mine().filter((e) => e.guards === 1).length]); }
  const e = mine()[0], hp = e.hp; enemies.applyDamage(e, 5); out.first = hp - e.hp; const shells = B.crust.bugs.length; step(2); out.broke = shells - B.crust.bugs.length; enemies.applyDamage(e, 5); out.second = hp - e.hp;
  return ok(out.waves.every(([n, gap, shell]) => n === 8 && gap < 1.4 && shell === 8) && out.first === 0 && out.broke === 1 && out.second > 0, out);
});

scStory('never-the-same-twice', 'It never does the same thing twice running, uses all it has in each part, never bursts the salt it has just shut round the jelly, and runs sooner when the floor is full of walls.', () => {
  const B = stillFight(), P = G().player.position, seen = [new Set(), new Set(), new Set()]; let twice = 0, unfair = 0, full = 0; B.at.x = B.at.z = 0; stillHold(B, 0.9);
  for (const part of [1, 2, 3]) { B.part = part; for (let i = 0; i < 160; i++) { B.salt.clear(); for (let k = 0; k < i % 6; k++) wall(B, B.at.x + sin(k * 1.1 + 1) * 0.6, B.at.z + cos(k * 1.1 + 1) * 0.6); const last = B.lately[0], w = B.pick(P); seen[part - 1].add(w); if (w === last) twice++; if (w === 'growl' && (last === 'gate' || last === 'offer')) unfair++; if (i % 6 === 5 && last !== 'sidle' && w === 'sidle') full++; } }
  const n = seen.map((s) => [...s].sort().join(' ')); return ok(!twice && !unfair && seen[0].size === 4 && seen[1].size === 6 && seen[2].size === 7 && full > 25, { n, twice, unfair, full });
});

scStory('never-pins-the-jelly', 'A jelly caught between its body and a wall is let go: the wall gives way within half a second.', () => {
  const B = stillFight(), P = G().player.position; B.square = B.stalk = () => {}; const c = B.model.points.find(({ p, r }) => p.y - r < B.y0 + 0.05 && hypot(p.x, p.z) > 0.4).p, a = atan2(c.x, c.z); let on = 0; tp(c.x, B.y0 + 0.01, c.z); delete G().player.update; const q = B.salt.put([-0.15, 0.15].map((u) => ({ x: c.x + sin(a) * 0.07 + cos(a) * u, z: c.z + cos(a) * 0.07 - sin(a) * u }))); step(90, () => { if (!q.on) return true; on++; P.x = c.x + sin(a) * 0.02; P.z = c.z + cos(a) * 0.02; return false; });
  return ok(!q.on && on < 45, { frames: on });
});

const whole = (dt) => () => {
  const { GAME, APT, batcher, input, player, run } = G(), B = stillFight(), P = player.position; batcher.sync(); GAME.compile(); const built = new Set(APT.renderer.info.programs), parts = [], states = new Set(); let t = 0, far = 0, dead = 0, wrong = 0, jump = 0, most = 0, at = 0, stuck = 0, inside = 0, hx = P.x, hz = P.z; delete player.update; B.goOn();
  for (let i = 0; t < 150 && dead < 1.5; t += dt, i++) {
    if (i % Math.round(0.5 / dt) === 0) { const k = Math.floor(Math.random() * 5); input.keys = new Set([['KeyW'], ['KeyA'], ['KeyS'], ['KeyD'], []][k]); if (Math.random() < 0.35) input.jumpQueued = true; if (!B.dead) B.damage(9); }
    GAME.step(dt); jump = max(jump, hypot(P.x - hx, P.z - hz)); hx = P.x; hz = P.z; states.add(B.state); if (parts.at(-1) !== B.part && !B.dead) parts.push(B.part); if (B.dead) { dead += dt; continue; }
    far = max(far, hypot(P.x, P.z)); at = max(at, hypot(B.at.x, B.at.z)); most = max(most, B.salt.standing.length); if (![P.x, P.y, P.z, B.at.x, B.at.z, B.model.face].every(isFinite)) wrong++; let held = false; for (const q of B.salt.list) if (q.on && q.k >= 1 && !q.fast && P.y < B.y0 + q.h && B.salt.from(q, P.x, P.z).d < q.r + player.cfg.radius - 0.02) { held = true; break; } stuck = held ? stuck + dt : 0; inside = max(inside, stuck);
  }
  input.keys = new Set(); batcher.sync(); GAME.compile(); const more = APT.renderer.info.programs.filter((p) => !built.has(p)), r = { secs: r3(t), parts, states: [...states].join(' '), dead: B.dead, far: r3(far), at: r3(at), most, jump: r3(jump), inside: r3(inside), wrong, marks: B.warn.length, built: more.map((p) => p.name) };
  // (a short fight's dice may leave two of the eight out: every-attack-warns plays each one)
  return ok(B.dead && parts.join() === '1,2,3' && ['set', 'flick', 'sidle', 'growl', 'gate', 'over', 'offer', 'throwing'].filter((s) => states.has(s)).length >= 6 && states.has('throwing') && far < 1.46 && at < 0.98 && most <= 6 && jump < 0.15 && inside < 0.45 && !wrong && !B.warn.length && !more.length, r);
};
for (const fps of [24, 30, 60]) scStory(`whole-fight-at-${fps}`, `Played from the first blow to the last at ${fps} steps a second by a jelly that swims anywhere and hops: all three parts, no blow carries it past one, the jelly is never lost, stuck in salt or moved in a jump, no more than six pieces stand, nothing is left behind, and no shader is built on the way.`, whole(1 / fps));

scStory('starts-an-attack-once', 'However uneven the frames, each attack starts once: with a second frame longer than the first it makes the same marks and leaves the same salt as with even ones.', () => {
  const { GAME } = G(), bad = {};
  for (const name of ['set', 'flick', 'sidle', 'growl', 'gate', 'over', 'offer', 'throwing']) {
    const seen = [1 / 60, 1 / 50].map((second) => { const B = startStill(name), real = B.sign, put = B.salt.put; let n = 0, salt = 0; B.sign = function (...a) { n++; return real.apply(this, a); }; B.salt.put = function (...a) { salt++; return put.apply(this, a); }; GAME.step(1 / 60); GAME.step(second); for (let i = 0; i < 60 * 9 && B.state === name; i++) GAME.step(1 / 60); return name === 'flick' ? salt : [n, salt].join('/'); });
    if (seen[0] !== seen[1]) bad[name] = seen;
  }
  return ok(!Object.keys(bad).length, bad);
});

scStory('eye-goes-over-it', 'When it stands between the eye and the jelly the eye goes up and out to look over it, and comes back down once it is out of the way.', () => {
  const B = stillFight(), low = B.view.pitch, yaw = B.shore.yaw || 0, at = (d) => { tp(B.at.x + sin(yaw) * d, B.y0 + 0.01, B.at.z + cos(yaw) * d); holdJelly(); step(180); return r3(B.camera.pitch); };
  const front = at(0.6), behind = at(-0.6), again = at(0.6); return ok(abs(front - low) < 0.02 && behind > low + 0.08 && abs(again - low) < 0.05, { low, front, behind, again });
});
