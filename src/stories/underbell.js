// Stories: the Underbell's fight (src/underbell.js), the Sourmere's Boss, on bog number 7. How the night comes to it is in ./mire-hush.js. Shared helpers are in ./kit.js; src/stories.js imports this file in order.
import { PLAYER, bus } from '../events.js';
import { CONTENT, withBadNight } from '../content.js';
import { sfx } from '../sfx.js';
import * as THREE from 'three';
import { LOOK } from '../look.js';
import { EVERY_ATTACK, G, NIGHT_ATTACKS, checkAttack, fresh, holdJelly, hop, ok, record, shownWarnings, startBack, startUnder, step, story, stub, swim, tp, underFight, underHold, withDead } from './kit.js';

const SK = () => CONTENT.bosses.underbell.skills, r3 = (v) => +v.toFixed(3), { sin, cos, hypot, abs, max, min, PI } = Math;
const hits = (log, what) => log.filter((d) => d.targetId === PLAYER && d.source === 'boss' && (!what || d.from === 'underbell-' + what));
const ubStory = (name, about, play, more = {}) => story('mire/underbell-' + name, { about, mire: true, setup() {}, play, ...more });
const through = (B, most = 60 * 14, each = () => {}) => { const name = B.state; return step(most, () => { each(); return B.state !== name; }); };
// how far from her middle the jelly can be (m), `on` s after she has turned over (0 till then): on her, 0.92 m. While she rolls nothing holds it: it slides off her to 1.13 m, then swims free for the
// last 88% of the roll (Underbell.tear). From then on her edge comes in at 0.5 m/s, no further than `bank`, and in part 3 it is at `inside`. An edge gives by 0.07 m, and by what a hit or an arm of hers can add in one step at 30 a second (0.1 m: Underbell.carry)
const reachOut = (B, on) => { if (B.part === 1 && !B.off) return 0.92 + 0.17; const S = SK(); if (B.part === 3) return S.current.inside + 0.17; const swum = 1.13 + G().player.cfg.walkSpeed * S.turnover.roll * 0.88; return max(S.current.bank, swum - 0.5 * on) + 0.17; };
// is (x, z) inside what warning w marks (`by` m further out)?
const marked = (w, x, z, by = 0) => {
  const f = w.floor, dx = x - f.position.x, dz = z - f.position.z, s = sin(w.yaw), c = cos(w.yaw), r = hypot(dx, dz), shape = f.material.shape;
  if (shape === 'strip') { const u = dx * s + dz * c; return u > -by && u < w.len + by && abs(dx * c - dz * s) < w.width / 2 + by; }
  if (shape === 'wedge') { const a = Math.atan2(sin(Math.atan2(dx, dz) - w.yaw), cos(Math.atan2(dx, dz) - w.yaw)); return r < w.r + by && abs(a) * r < SK().fall.sweep / 2 * r + by; }
  return r < w.r + by && r > w.inner - by;
};

ubStory('every-attack-warns', "Each of her attacks shows a floor shape with a volume over it, the two filling together (Sting's seeds are Shots), builds no shader, and leaves no Warning behind.", () => {
  const out = {}, bad = [];
  for (const [name, a] of Object.entries(EVERY_ATTACK.mire.underbell)) { if (!a.start) continue; const r = out[name] = checkAttack('underbell', name, a); if (!(r.shown && (a.is === 'shot' || r.filling) && r.gone && r.newShaders === 0)) bad.push(name); }
  return ok(!bad.length, { bad, ...out });
});

ubStory('hits-where-it-marks', 'Wherever the jelly stands, what comes down on it was marked there and full when it hit; and where nothing is marked, nothing hits. A jelly that stays where a mark fills is hit.', () => {
  const out = {}, bad = [];
  for (const [name, places] of Object.entries({ fall: [0.3, 0.6, 0.85], close: [0.3, 0.6, 0.85], spokes: [0.5, 0.9], drop: [0.15, 0.5, 0.8, 1.15], reach: [0.5, 1.0], hold: [0.12, 0.6] })) {
    const r = out[name] = { hits: 0, unmarked: 0, spared: 0, early: 0 }, part = name === 'hold' ? 3 : name === 'fall' || name === 'close' ? 1 : 2, B = underFight({ part }), log = record('damage_taken');
    for (const d of places) for (const a of [0.4, 2.7]) {
      const P = underHold(B, d, a).position, x = P.x, z = P.z, R = G().player.cfg.radius; B.last = {}; B.go(name); let was = [], due = 0, struck = -9;
      step(60 * 9, () => {
        const n = hits(log).filter((h) => !/toll|sting|kept/.test(h.from)).length, now = B.warn.map((w) => ({ w, k: w.floor.material.progress, on: marked(w, x, z, R + 0.02), deep: marked(w, x, z, -0.02) }));
        if (n) { r.hits += n; if (!was.some((q) => q.on)) r.unmarked++; else if (name !== 'fall' && name !== 'spokes' && max(...was.filter((q) => q.on).map((q) => q.k)) < 0.9) r.early++; struck = B.t; due = 0; }
        else if (due > 0 && !--due && B.t - struck > 0.45) r.spared++;                 // (a mark it stood well inside filled, went, and nothing came; two at once hurt once)
        if (!n && name !== 'spokes') for (const q of was) if (q.deep && q.k > 0.95 && !B.warn.includes(q.w) && !(name === 'fall' && q.w.floor.material.shape === 'wedge')) due = 3;
        was = now; log.length = 0; return B.state !== name;
      });
      step(60 * 4, () => B.state === 'wait');
    }
    if (r.unmarked || r.spared || r.early || !r.hits) bad.push(name);
  }
  return ok(!bad.length, { bad, ...out });
});

ubStory('takes-it-all-back', 'Everything she lets out, she takes back: the water carries the jelly out on her breath out and home on her breath in, at about a third of its own speed; the wave she rings rolls out and back; the seeds go out, hang, and come home. When the breath is over nothing of it is left. A jump clears the wave both ways.', () => {
  const B = underFight(), { player } = G(), P = player.position, log = record('damage_taken'), out = {};
  // the water, a jelly that does nothing, off every living root
  tp(sin(0.9) * 0.5, B.floorAt(0.4, 0.3) + 0.01, cos(0.9) * 0.5); B.go('sting'); let far = 0, end = 0, quick = 0, was = hypot(P.x, P.z); B.scatter = () => {};
  through(B, 60 * 8, () => { const d = hypot(P.x, P.z); far = max(far, d); quick = max(quick, abs(d - was) * 60); was = d; }); end = hypot(P.x, P.z); delete B.scatter;
  out.water = { from: 0.5, out: r3(far), home: r3(end), speed: r3(quick) };
  // the wave, out and home; hopped, and not
  const ring = (hop) => { underHold(B, 0.6, 0.4); const y = P.y; log.length = 0; B.last = {}; B.go('toll'); let most = 0, ways = new Set(); through(B, 60 * 9, () => { const on = B.waves.filter((q) => q.on); for (const w of on) { most = max(most, w.r); ways.add(w.dir); } P.y = y + (hop && on.some((w) => abs(w.r - 0.6) < 0.12) ? 0.15 : 0); }); return { hits: hits(log, 'toll').length, most: r3(most), ways: [...ways], left: B.waves.filter((q) => q.on).length }; };
  out.wave = ring(false); out.hopped = ring(true);
  // the seeds
  underHold(B, 0.05, 0); B.go('sting'); let most = 0, edge = 0, back = 0; through(B, 60 * 9, () => { most = max(most, B.seeds.length); const rs = B.seeds.map((s) => s.r); if (rs.length) { edge = max(edge, min(...rs)); if (B.seeds[0].home) back++; } }); step(60 * 2);
  out.seeds = { most, edge: r3(edge), back, left: B.seeds.length };
  return ok(far > 0.62 && end < far - 0.12 && quick > 0.1 && quick < 0.2 && out.wave.hits === 2 * SK().toll.times && out.wave.most > 0.9 && out.wave.ways.length === 2 && !out.wave.left && out.hopped.hits === 0 && most === SK().sting.count && edge > 0.7 && back > 60 && !B.seeds.length, out);
});

ubStory('a-living-root-holds', 'On a living root the water she breathes does not move the jelly; beside it, it does. The great root lives from the start, and each Elite whose moss was freed in the night gives back one more.', () => {
  const { player } = G(), out = {}; let B = underFight(); out.lives = B.model.roots.map((A) => !!A.lives);
  const drift = (x, z) => { tp(x, B.floorAt(x, z) + 0.01, z); const P = player.position; step(30); B.flow = 0; const at = P.clone(); B.wait = () => { B.air = -1; }; step(70); B.wait = () => {}; step(60); return r3(hypot(P.x - at.x, P.z - at.z)); };
  const A = B.model.roots[3], on = A.point(11, at_()), a = Math.atan2(on.x, on.z) + 0.6, d = hypot(on.x, on.z); out.on = drift(on.x, on.z); out.beside = drift(sin(a) * d, cos(a) * d);
  const M = G().APT.jungle, was = M.freed; M.freed = 2; B = underFight(); step(5); out.freed = B.model.roots.map((A) => !!A.lives); M.freed = was;
  return ok(out.lives.filter(Boolean).length === 1 && out.lives[3] && out.on < 0.03 && out.beside > 0.08 && out.freed.filter(Boolean).length === 3, out);
});

ubStory('turns-over', 'At 65% of her Health, however hard the blow, she cannot be hurt; her four roots tear one after another, she tips the jelly off onto the mud, rolls over in the air and hangs the right way up. She never goes through the ground, nor the jelly through her or it, and nothing jumps.', () => {
  const B = underFight(), { player } = G(), P = player.position, M = B.model, S = SK().turnover, log = record('damage_taken'); underHold(B, 0.6, 0.4); delete player.update;
  B.go('fall'); step(40); B.damage(B.maxHp); const hp = B.hp, state = B.state, marks = B.warn.length; let under = 0, jelly = 0, hop = 0, jump = 0, tore = [], was = P.clone(), arms = M.arms.map((A) => A.x.slice()), hurt = 0;
  const v = at_(); let n = 0;
  step(60 * 9, () => {
    n++; if (B.immune) { const h = B.hp; B.damage(50); hurt += h - B.hp; }
    M.roots.forEach((A, i) => { if (A.going && !tore.includes(i)) tore.push(i); });
    for (let i = 0; i < 24; i++) { M.floorOn(i / 24 * 2 * PI, M.skin.wide - 0.01, v); under = max(under, B.mire.land.at(v.x, v.z) - v.y); }
    jelly = max(jelly, B.mire.land.at(P.x, P.z) - P.y); hop = max(hop, P.distanceTo(was)); was.copy(P);
    M.arms.forEach((A, i) => { for (let k = 0; k < A.x.length; k++) jump = max(jump, abs(A.x[k] - arms[i][k])); arms[i].set(A.x); });
    return B.part === 2 && B.state === 'wait';
  });
  const up = v.set(0, 1, 0).applyQuaternion(M.q).y;
  return ok(state === 'tear' && hp > 0 && !marks && hurt === 0 && tore.length === 4 && under < 0.02 && jelly < 0.01 && hop < 0.06 && jump < 0.2 && up < -0.99 && M.skin.dome > 0.95 && hypot(P.x, P.z) > 0.95 && !hits(log).length && n < 60 * (S.tears + S.tip + S.roll + 2),
    { state, hp: r3(hp), marks, hurt, tore, under: r3(under), jelly: r3(jelly), hop: r3(hop), jump: r3(jump), up: r3(up), dome: r3(M.skin.dome), at: r3(hypot(P.x, P.z)), secs: r3(n / 60) });
});

ubStory('brings-the-jelly-back', 'A jelly that swims straight away from her all the while she turns over gets no further than it can swim in that time, at 60 steps a second and at 30; then her edge brings it back in without a jump, though it still swims out.', () => {
  const out = {};
  for (const dt of [1 / 60, 1 / 30]) {
    const { GAME, input, player, tpc } = G(), B = underFight(), P = player.position; underHold(B, 0.6, 0.4); delete player.update; B.go('tear'); let far = 0, on = 0, over = -9, jump = 0, was = P.clone(); input.keys = new Set(['KeyW']);
    for (let t = 0; t < 9; t += dt) { tpc.yaw = Math.atan2(-P.x, -P.z); GAME.step(dt); if (B.part === 2) on += dt; jump = max(jump, hypot(P.x - was.x, P.z - was.z)); was.copy(P); const d = hypot(P.x, P.z); far = max(far, d); over = max(over, d - reachOut(B, on)); }
    input.keys = new Set(); out[Math.round(1 / dt)] = { far: r3(far), over: r3(over), jump: r3(jump), end: r3(hypot(P.x, P.z)) };
  }
  return ok(Object.values(out).every((r) => r.far + G().player.cfg.radius > 1.83 && r.over < 0 && r.jump < 0.1 && r.end < SK().current.bank + 0.1), out);
});

ubStory('draws-the-jelly-in-under-her', 'As she comes down over it for the last part, a jelly at the far edge that swims straight out all the while is under her by the time it begins, at 60 steps a second and at 30, drawn in no faster than it swims.', () => {
  const out = {};
  for (const dt of [1 / 60, 1 / 30]) {
    const { GAME, input, player, tpc } = G(), B = underFight({ part: 2 }), P = player.position; underHold(B, 1.24, 0.4); delete player.update; B.go('settle'); let quick = 0, was = hypot(P.x, P.z), from = was; input.keys = new Set(['KeyW']);
    for (let t = 0; t < 6 && B.part === 2; t += dt) { tpc.yaw = Math.atan2(-P.x, -P.z); GAME.step(dt); const d = hypot(P.x, P.z); quick = max(quick, (was - d) / dt); was = d; }
    input.keys = new Set(); out[Math.round(1 / dt)] = { from: r3(from), to: r3(was), quick: r3(quick), part: B.part };
  }
  return ok(Object.values(out).every((r) => r.from > 1.2 && r.part === 3 && r.to < SK().current.inside + 0.07 && r.quick < G().player.cfg.walkSpeed), out);
});

ubStory('the-sleepers-heal-her', 'When she has turned over, bugs come walking to her asleep, slowly, and pay the jelly no mind. Each that gets to her heals her by 1%; one that is killed on the way does not.', () => {
  const S = SK().sleepers, B = underFight(); underHold(B, 1.15, 0.4); stub(B.mire.hazards, 'tick', () => {});   // (what grows in the bog would burst under one on its way, or hold it)
  B.go('tear'); step(60 * 9, () => B.part === 2 && B.state === 'wait'); step(90); const came = B.walkers.length, from = r3(min(...B.walkers.map((e) => hypot(e.pos.x, e.pos.z))));
  B.hp = B.maxHp * 0.5; for (const e of B.walkers.slice(0, 3)) bus.emit('damage_taken', { targetId: e.id, amount: 1e4 }); step(5); const hp = B.hp, left = B.walkers.length, ends = record('enemy_killed'); step(60 * 30, () => !B.walkers.length);
  const healed = (B.hp - hp) / B.maxHp, there = ends.filter((d) => hypot(d.pos.x, d.pos.z) < S.near + 0.01).length;
  return ok(came === S.count && from > 1.2 && left === came - 3 && !B.walkers.length && there === left && abs(healed - there * S.heal) < 1e-6, { came, from, left, there, healed: r3(healed) });
});

ubStory('kept-swim-your-way', 'The ones she kept swim the very way the jelly has just come, marked on the ground before they do, and then back again: standing on it hurts, both times; stepping off it does not.', () => {
  const B = underFight({ part: 3 }), { player } = G(), P = player.position, log = record('damage_taken'), S = SK().kept, path = [];
  const go = (leave) => {
    holdJelly(); path.length = 0; log.length = 0; B.last = {}; let shown = 0, first = 0, off = 0, back = 0, most = 0;
    const put = (x, z) => { P.set(x, B.floorAt(x, z) + 0.005, z); };
    for (let i = 0; i <= 200; i++) { const a = 0.3 + i * 0.008, d = 0.62 - 0.15 * sin(i * 0.03); put(sin(a) * d, cos(a) * d); path.push([P.x, P.z]); step(1); }
    B.breaths = 1; B.go('keep'); let n = 0; step(3); const mid = path[130]; if (leave) put(-0.05, -0.3); else put(...mid);
    through(B, 60 * 12, () => { n++; const K = B.kept.list.filter((k) => k.on && k.show > 0.5); most = max(most, K.length); if (!shown && B.kept.uWay.some((w) => w.x > 0.05)) shown = n; for (const k of K) if (/go|back|swim/.test(k.state)) off = max(off, min(...path.map(([x, z]) => hypot(x - k.at.x, z - k.at.z)))); if (!first && hits(log, 'kept').length) first = n; });
    return { shown, first, most, off: r3(off), hits: hits(log, 'kept').length, states: [...new Set(B.kept.list.map((k) => k.state))] };
  };
  const on = go(false), gone = go(true);
  return ok(on.shown > 0 && on.first - on.shown > S.warn * 60 * 0.6 && on.hits >= 1 && on.off < 0.06 && gone.hits === 0, { on, gone });
});

ubStory('holds-her-breath', 'At 10% of her Health nothing moves for more than two seconds: no water, no wave, her lamps going out one by one, and she cannot be hurt. Then all of it comes in at once. By a living root there is a gap in the seeds. After it she lies open.', () => {
  const B = underFight({ part: 3 }), S = SK().held, M = B.model, log = record('damage_taken'); underHold(B, 0.12, 0.4); B.hp = B.maxHp * 0.12; B.damage(B.maxHp);
  const out = { state: B.state, hp: r3(B.hp / B.maxHp), immune: B.immune }; let flow = 0; step(Math.round((S.hush - 0.4) * 60), () => { flow = B.st > 0.8 ? max(flow, abs(B.flow)) : 0; }); out.flow = r3(flow); out.dark = M.arms.filter((A) => A.light < 0.25).length; out.quiet = hits(log).length;
  const on = M.roots[3].point(11, at_()), a = Math.atan2(on.z, on.x); out.seeds = B.seeds.length; out.gap = r3(min(...B.seeds.map((s) => abs(Math.atan2(sin(s.a - a), cos(s.a - a)))))); let pull = 0; step(60 * 4, () => { pull = min(pull, B.flow * B.gust); return B.state !== 'hold'; }); out.pull = r3(pull); out.hits = hits(log, 'held').length; out.after = B.state; step(5); out.open = B.open; step(60 * 3, () => B.state === 'wait'); out.once = B.heldOnce; const hp = B.hp; B.damage(20); out.hurts = hp - B.hp;
  return ok(out.state === 'hold' && out.hp >= 0.06 && out.immune && out.flow < 0.05 && out.dark >= 5 && !out.quiet && out.gap > 0.14 && out.pull < -1.5 && out.hits === 1 && out.after === 'limp' && out.open && out.once && out.hurts === 20, out);
});

ubStory('comes-back', 'Beaten, she stops; then the beat of the Elderbell comes down the great root, she rolls onto her back and opens, rose instead of violet; the water comes back clean and the lights of the ones she kept go home. Nothing of hers hurts any more, and only then does the jelly leave the bog (land-links/the-jelly-leaves-the-bog-by-the-root) and grow for act 3.', () => {
  const B = underFight({ part: 3, hurt: true }), { run, player } = G(), M = B.model, P = player.position, log = record('damage_taken'); underHold(B, 0.5, 0.4); delete player.update; let won = null, ms = 0; const later = run.later; run.later = (f, t) => { won ||= f; ms ||= t; };      // (the win waits in real time)
  B.heldOnce = true; B.go('keep'); step(50); B.hp = 5; B.damage(50); log.length = 0;
  const out = { dead: B.dead, warnings: shownWarnings().floor.length, state: B.state }; let souls = 0, wait = 0; step(60 * 9, () => { souls = max(souls, B.souls || 0); if (run.phase !== 'boss') return true; wait++; });
  const U = M.uniforms.uState.value, up = at_().set(0, 1, 0).applyQuaternion(M.q).y, s = B.mire.land.sours[0];
  Object.assign(out, { secs: r3(wait / 60), rose: r3(U.x), sick: r3(U.w), up: r3(up), dome: r3(M.skin.dome), souls, wet: B.mire.deep(s.x, s.z) > 0, sour: r3(B.mire.sour(s.x, s.z)), hits: hits(log).length, jelly: r3(P.y - B.mire.land.at(P.x, P.z)), at: r3(hypot(P.x, P.z)) });
  run.later = later; delete run.later; out.waits = ms; out.grows = 0; run.metamorph = () => { out.grows++; }; run.leavesLand = (way, on) => { out.leaves = way === B.mire.stage.leaving; on(); }; won?.(); delete run.metamorph; delete run.leavesLand;
  return ok(out.dead && !out.warnings && out.state === 'home' && out.rose > 1 && out.sick < 0.05 && out.up > 0.99 && out.dome < 0.05 && souls > 10 && out.wet && out.sour < 0.1 && !out.hits && out.jelly > -0.01 && ms > 8000 && out.leaves && out.grows === 1, out);
});

ubStory('whole-fight-at-any-frame-rate', 'Played from the first breath to the last at 60 and at 30 steps a second by a jelly that swims anywhere and hops, no blow carries her past a part, no arm of hers goes far from her or under the mud, the jelly is never lost or moved in a jump, nothing is left behind, and no shader is built on the way.', () => {
  const out = {}, bad = [];
  for (const dt of [1 / 60, 1 / 30]) {
    const { GAME, APT, batcher, input, player, run } = G(), B = underFight(), M = B.model, P = player.position; batcher.sync(); GAME.compile(); const built = new Set(APT.renderer.info.programs), parts = [], states = new Set(); let t = 0, far = 0, over = -9, on = 0, arm = 0, low = 9, lost = 0, dead = 0, wrong = 0, jump = 0, hx = P.x, hz = P.z; delete player.update; B.goOn();
    for (let i = 0; t < 150 && dead < 6; t += dt, i++) {
      if (i % Math.round(0.5 / dt) === 0) { const k = Math.floor(Math.random() * 5); input.keys = new Set([['KeyW'], ['KeyA'], ['KeyS'], ['KeyD'], []][k]); if (Math.random() < 0.35) input.jumpQueued = true; if (!B.dead) B.damage(B.maxHp * 11 / 1400); }
      GAME.step(dt); jump = max(jump, hypot(P.x - hx, P.z - hz)); hx = P.x; hz = P.z; states.add(B.state); if (parts.at(-1) !== B.part && !B.dead) parts.push(B.part); if (B.dead) dead += dt; if (B.part > 1) on += dt; if (i % 6) continue;
      const d = hypot(P.x, P.z); if (!B.dead) { far = max(far, d); over = max(over, d - reachOut(B, on)); } lost = max(lost, (B.part === 1 && !B.off && d < 0.9 ? B.floorAt(P.x, P.z) - 0.06 : B.mire.land.at(P.x, P.z)) - P.y);
      for (const A of M.arms) for (let n = 0; n < A.x.length; n += 3) { if (!isFinite(A.x[n] + A.x[n + 1])) wrong++; arm = max(arm, hypot(A.x[n], A.x[n + 2])); low = min(low, A.x[n + 1] - B.mire.land.at(A.x[n], A.x[n + 2])); }
    }
    input.keys = new Set(); batcher.sync(); GAME.compile(); const more = APT.renderer.info.programs.filter((p) => !built.has(p)), r = out[Math.round(1 / dt)] = { secs: r3(t), parts, states: [...states].join(' '), dead: B.dead, far: r3(far), over: r3(over), arm: r3(arm), low: r3(low), lost: r3(lost), jump: r3(jump), wrong, left: [B.warn.length, B.seeds.length, B.walkers.length], built: more.map((p) => p.name) };
    if (!(B.dead && parts.join() === '1,2,3' && over < 0 && arm < 1.5 && low > -0.12 && lost < 0.03 && jump < 0.1 && !wrong && !B.warn.length && !B.seeds.length && !more.length && states.has('hold'))) bad.push(r);
    step(60 * 6, () => run.phase !== 'boss');
  }
  return ok(!bad.length, { bad: bad.length, ...out });
});

ubStory('presses-the-jelly', 'She keeps coming: over the first breaths of each part, the times she lies open among them, she strikes at the jelly at least so many times a minute, a wave or a pale jelly once each way and a cloud of seeds once; and in the first two parts whatever she let go of in a combo is over by the time she lies open.', () => {
  // the first part is counted over more breaths: its attacks differ most in blows, and twenty still left it to the dice (30.4 to 35.5 a minute). Since she was eased a little (Jan 2 2027) she strikes about 53, 172 and 171 times a minute
  const least = { 1: 45, 2: 147, 3: 140 }, out = {}, S = SK();
  for (const part of [1, 2, 3]) {
    const B = underFight({ part }), { mark, wave, recall, go } = B, call = B.kept.call; let blows = 0, breaths = 0, left = 0; underHold(B, [0.62, 0.9, 0.5][part - 1], 0.4); B.heldOnce = false;
    B.mark = function (shape, x, z, o) { if (o.r !== S.toll.from) blows++; return mark.call(this, shape, x, z, o); }; B.wave = function (...a) { blows += 2; return wave.apply(this, a); }; B.recall = function (...a) { blows++; return recall.apply(this, a); }; B.kept.call = function (n, k) { blows += 2 * n; return call.call(this, n, k); };
    B.go = function (s) { if (s !== 'limp') breaths++; else if (part < 3) left += this.seeds.length + this.waves.filter((w) => w.on).length; return go.call(this, s); };
    B.goOn(); const n = step(60 * 400, () => breaths > (part === 1 ? 60 : 9)); out[part] = { blows: r3(blows / (n / 3600)), secs: r3(n / 60), left };
  }
  return ok([1, 2, 3].every((p) => out[p].blows >= least[p] && !out[p].left), out);
});

// hops each wave of hers as it comes in
const waves = (B, P) => { const d = hypot(P.x, P.z), T = B.skill('toll'), due = (w) => (d - w.r) * w.dir / (w.speed * (w.back ? T.faster : 1)); if (B.waves.some((w) => w.on && !w.hit && due(w) > 0 && due(w) < 0.25)) hop(); };
// what a jelly that knows each attack does, frame by frame: to a distance from her middle, and off a lane that has stopped turning
export const KNOWS = (() => {
  const to = (P, d, near = 0.012) => { const l = hypot(P.x, P.z) || 1, by = d - l; swim(...(abs(by) < near ? [0, 0] : [P.x / l * Math.sign(by), P.z / l * Math.sign(by)])); }, round = (P, s) => { const l = hypot(P.x, P.z) || 1; swim(P.z / l * s, -P.x / l * s); };
  const all = {
    // stands till a lane stops turning, then steps off it by the nearer side; once clear of it, minds the next. Hops the last one's drag home
    fall: (B, P, S) => { const off = (F) => { const a = Math.atan2(P.x, P.z) - F.a; return Math.atan2(sin(a), cos(a)) * hypot(P.x, P.z); }, i = B.at_.findIndex((t, k) => t > B.st && t - B.st < S.lock && B.falls[k] && abs(off(B.falls[k])) < S.width / 2 + 0.06); if (i >= 0) round(P, off(B.falls[i]) < 0 ? -1 : 1); else swim(0, 0); if (B.wide && B.at_.at(-1) + S.rest - B.st < 0.15 && !B.hopped) { B.hopped = true; hop(); } },
    // out of her middle, off her rim, and back, on the beat
    drum: (B, P, S) => { const b = B.blows?.find((q) => q.at > B.st); if (b) to(P, S.split + (b.rim ? -0.045 : 0.045)); else swim(0, 0); },
    // (sees the ring, and a quarter of a second later goes in)
    close: (B, P, S) => { if (B.st > B.on - S.windup - S.early + 0.25) to(P, 0.3); else swim(0, 0); },
    // swims with the gap it will be in next; stands for the long swing back and hops the arm that comes, holding the hop
    spokes: (B, P, S) => {
      const L = B.lurches?.find((l) => l.at + l.time > B.st); if (!L || !B.set) return swim(0, 0); const a = Math.atan2(P.x, P.z), off = (x) => Math.atan2(sin(x), cos(x)), long = abs(L.by) > 1, near = L.at - B.st;
      const comes = B.set.map((s) => off(a - s.a - L.from) * Math.sign(L.by)).filter((x) => x > -0.12 && x < abs(L.by) + 0.12)[0];
      if (long && near < 0.3) { swim(0, 0); if (comes !== undefined && near + L.time * (0.2 + 0.6 * comes / abs(L.by)) < 0.4 && !B.up) { B.up = B.st + 0.4; hop(); } if (B.st < B.up) G().input.keys.add('Space'); return; }
      const gap = B.set.map((s) => off(s.a + L.from + L.by + PI / S.arms - a)).sort((p, q) => abs(p) - abs(q))[0]; if (abs(gap) > 0.2) round(P, Math.sign(gap)); else swim(0, 0);
    },
    drop: (B, P, S) => { if (B.st < B.on) to(P, 1.08); else to(P, 0.6); },
    // away from each circle that has stopped, and after the last from the holes
    reach: (B, P, S) => { const at = B.stabs?.map((s, i) => ({ s, left: B.at_[i] - B.st })) ?? [], n = at.find((q) => q.left > 0 && q.left < S.lock)?.s; if (n) { const x = P.x - n.p.x, z = P.z - n.p.z, l = hypot(x, z); if (l > 0.02) swim(x, z); else round(P, 1); } else if (at.length && at.at(-1).left < 0) { const h = at.filter((q) => !q.s.gone).map((q) => q.s.p).sort((p, q) => hypot(P.x - p.x, P.z - p.z) - hypot(P.x - q.x, P.z - q.z))[0]; if (h && hypot(P.x - h.x, P.z - h.z) < S.burst + 0.06) swim(P.x - h.x, P.z - h.z); else swim(0, 0); } else swim(0, 0); },
    // stands where the two waves meet, and hops them there
    pulse: (B, P, S) => { const i = B.pairs?.findIndex((p) => p.at > B.st); if (i < 0) return swim(0, 0); to(P, S.meet[i]); const near = B.pairs[i].at - B.st; if (near < 0.45 && near > 0.3) hop(); },
    toll: (B, P) => { swim(0, 0); waves(B, P); },
  };
  return { ...all, 'fall+toll': (B, P, S) => { all.fall(B, P, S); waves(B, P); } };
})();
ubStory('can-be-dodged', 'Fall, Drum, Toll, Close, Turn, Drop, Reach, Pulse and a Fall with a Toll over it can each be dodged by a jelly with +30% Move speed that knows them, with the real controls: it stands till a lane stops turning and steps off it, steps in and out on the beat of Drum, keeps to the gaps of Turn, stops short of every other stab, starts in from Close a quarter of a second after its ring shows, and hops each wave of Toll and where the two waves of Pulse meet. The same jelly swimming steadily round her is hit.', () => {
  const out = {}, bad = [], SECS = 60 * 12;
  for (const [key, knows] of Object.entries(KNOWS)) {
    const [name, over] = key.split('+');
    const part = ['spokes', 'drop', 'reach'].includes(name) ? 2 : name === 'pulse' ? 3 : 1, r = out[key] = {};
    for (const how of ['knows', 'round']) {
      let n = 0; const by = []; for (const a of [0.4, 2.7]) {
        const B = underFight({ part }), { player, run } = G(), P = player.position; stub(run, 'song', null); const d = { drum: 0.45, close: 0.7, drop: 0.95, spokes: 0.7, reach: 0.8, pulse: 0.5, toll: 0.8 }[over || name] ?? 0.62; tp(sin(a) * d, B.floorAt(sin(a) * d, cos(a) * d) + 0.01, cos(a) * d); delete player.update; stub(player.cfg, 'walkSpeed', player.cfg.walkSpeed * 1.3); const log = record('damage_taken'); B.last = {}; B.hopped = false; B.go(name); if (over) { B.over = over; const w = B.skill(over).windup; B.late = B.beat(0.3 + w) - w; }      // (as `next` lays it over)
       
        step(SECS, () => { if (B.state === name) { if (how === 'knows') knows(B, P, B.skill(name)); else { const l = hypot(P.x, P.z) || 1, k = (d - l) * 2; swim(P.z / l + P.x / l * k, -P.x / l + P.z / l * k); } } else swim(0, 0); return B.state === 'wait' || B.state === 'limp'; });
        const h = hits(log).map((x) => x.from.slice(10)); n += h.length; by.push(...h);
      }
      swim(0, 0); r[how] = n; if (n) r['by_' + how] = by.join(' ');
    }
    if (r.knows || !r.round) bad.push(key);
  }
  return ok(!bad.length, { bad, ...out });
});

// On a Bad Night only: Taken Back (src/underbell-back.js)
ubStory('taken-back-warns', 'Taken Back, the attack she has on a Bad Night only, shows its Warnings the same way.', () => { const r = checkAttack('underbell', 'takeback', NIGHT_ATTACKS.underbell.takeback); return ok(r.shown && r.filling && r.gone && r.newShaders === 0, r); });

ubStory('takes-a-combo-back', "Taken Back (a Bad Night only): at the end of a part's first combo she goes still, with no Warning and no water moving, while the places she struck light up one by one, the last first; then every one of those blows comes again in that order, each on a half beat, and she lies open. Once she hangs, waves roll in from the edge meanwhile. Stunned over and over she finds the beat again. So does every other combo after it, and no other.", () => {
  const out = {}, bad = [], S = CONTENT.bosses.underbell.badNight.takeback;
  for (const how of [1, 2, 3, 'stunned']) {
    const stuns = how === 'stunned', part = stuns ? 2 : how, B = underFight({ part }), { run, enemies } = G(), id = enemies.list.find((e) => e.proxy === B).id, threw = [], lit = [], came = [], ends = [], r = out[how] = { off: 0, mean: 0, marks: 0, flow: 0 }; stub(run, 'song', null); B.def = withBadNight({ ...B.def, badNight: CONTENT.bosses.underbell.badNight }); underHold(B, [0.62, 0.9, 0.5][part - 1], 0.4);
    const { threw: keep, scar, lands, go } = B, as = (b) => [b.kind, ...['a', 'x', 'z'].filter((k) => k in b).map((k) => r3(b[k]))].join(' ');
    B.threw = function (kind, at) { if (!ends.length) threw.push(as({ kind, ...at })); return keep.call(this, kind, at); }; B.scar = function (b) { if (ends.length === 1) { lit.push(as(b)); r.marks = max(r.marks, B.warn.length); r.flow = max(r.flow, abs(B.air)); } return scar.call(this, b); };
    B.lands = function (b, ...a) { if (ends.length === 1 && !b.roll) { came.push(as(b)); const at = run.beat * 2; const o = abs(at - Math.round(at)) / 2 * B.Q; r.off = max(r.off, o); r.mean += o; } return lands.call(this, b, ...a); }; let combos = 0;
    B.go = function (s) { if (s === 'takeback') ends.push('back'); else if (s === 'limp') { ends.push(ends.at(-1) === 'back' && B.state === 'takeback' ? 'open' : 'limp'); combos++; } return go.call(this, s); };
    B.goOn(); step(60 * 90, (f) => { if (stuns && B.state === 'takeback' && f % 80 === 0) bus.emit('status_applied', { targetId: id, status: 'stun', duration: 1 }); return combos === 3; }); r.mean = r3(r.mean / came.length); r.off = r3(r.off); const want = threw.slice(-S.most).reverse().join();
    Object.assign(r, { blows: came.length, kinds: [...new Set(came.map((c) => c.split(' ')[0]))].join(' '), ends: ends.join(' ') }); if (lit.join() !== want || came.join() !== want || came.length < S.least || r.marks || r.flow || (stuns ? r.mean > 0.06 : r.off > 0.035) || r.ends !== 'back open limp back open') bad.push(how);
  }
  return ok(!bad.length, { bad, ...out });
});

// what a jelly that remembers her blows does: of all the ways through what is still to come (a step to each blow, 12 ways and how far), the one that is clear of every one of them as it lands; and hops the waves.
// The stab that seeks it, it knows only 0.15 s after that shows, and it keeps `wide` m clear of it
export function backKnows(B, P, wide = 0.04) {
  const S = B.skill('takeback'), F = B.skill('fall'), D = B.skill('drum'), T = B.skill('spokes'), { player } = G(), R = player.cfg.radius + 0.02, room = [0.84, 1.2, 0.76][B.part - 1], t = B.st; if (!B.home_) return swim(0, 0);
  const off = (a, x, z, from, w) => x * sin(a) + z * cos(a) < from - R || abs(x * cos(a) - z * sin(a)) > w / 2 + R;
  const clear = (b, x, z) => { const d = hypot(x, z); return b.kind === 'lane' ? off(b.a, x, z, 0, F.width) : b.kind === 'mid' ? d > D.split + 0.02 : b.kind === 'rim' ? d < D.split - 0.02 : b.kind === 'disc' ? hypot(x - b.x, z - b.z) > S.radius + R + wide : [0, 1, 2, 3].every((k) => off(b.a + k * PI / 2, x, z, T.from * 0.8, T.width)); };
  const all = [...B.home_, ...B.rolls.filter((b) => b.x !== undefined && b.at - t < b.shown - 0.15)].filter((b) => b.kind !== 'wave' && !b.down && b.at > t).sort((a, b) => a.at - b.at), key = all.map((b) => b.at.toFixed(2)).join();
  if (B.knew !== key) {      // (thought out anew as a blow lands or one more shows)
    B.knew = key; for (const v of [0.72, 0.85, 1].map((k) => k * player.cfg.walkSpeed)) {      // (in no hurry, if it can)
    let ways = [{ x: P.x, z: P.z, at: t + 0.08, cost: 0 }], best = ways[0], stuck = false;
    for (const b of all) {
      const by = min(0.5, max(0.01, b.at - best.at) * v), next = new Map(), now = all.filter((q) => abs(q.at - b.at) < 0.02); if (b !== now[0]) continue;
      for (const w of ways) for (const k of [0, 0.15, 0.3, 0.5, 0.75, 1]) for (let n = 0; n < (k ? 12 : 1); n++) { const g = k * by, a = Math.atan2(w.x, w.z) + n * PI / 6, x = w.x + sin(a) * g, z = w.z + cos(a) * g; if (hypot(x, z) > room || !now.every((q) => clear(q, x, z))) continue; const q = Math.round(x * 25) * 1000 + Math.round(z * 25), cost = w.cost + (g / max(0.01, b.at - best.at)) ** 2 * (b === all[0] ? 0.5 : 1); if (!(next.get(q)?.cost <= cost)) next.set(q, { x, z, at: b.at, cost, after: w }); }
      if (!next.size) { stuck = true; break; } ways = [...next.values()].sort((a, b) => a.cost - b.cost).slice(0, 250); best = ways[0];
    }
    if (stuck && B.goes) continue; B.goes = []; for (let w = best; w.after; w = w.after) B.goes.unshift(w); if (!stuck) break; }      // (no way: on as it was going)
  }
  // where a wave meets it on its way; a hop is over them from 0.2 s to 0.89 s after it starts and down by 1.16 s: the latest one with enough to spare for this wave and the next ones
  const far = (s) => { let a = { x: P.x, z: P.z, at: t }; for (const b of B.goes) if (b.at > t) { if (b.at >= s) { const k = (s - a.at) / (b.at - a.at); return hypot(a.x + (b.x - a.x) * k, a.z + (b.z - a.z) * k); } a = b; } return hypot(a.x, a.z); };
  const W = B.skill('toll').speed * S.faster, meets = (r, from) => { for (let s = from; s < from + 1.5; s += 0.02) if (r - (s - from) * W <= far(s)) return s - t; return 9; };
  const due = [...B.waves.filter((w) => w.on && !w.hit && w.r > hypot(P.x, P.z) - 0.05).map((w) => meets(w.r, t)), ...[...B.home_, ...B.rolls].filter((b) => b.kind === 'wave' && !b.down && b.at > t && b.at < t + 2.5).map((b) => meets(B.edgeOut(), b.at))].sort((a, b) => a - b);
  const over = (from, i = 0, deep = 3) => { let best = [9, i < due.length ? -9 : 9]; if (i < due.length && deep) for (let h = due[i] - 0.21; h >= max(from, due[i] - 0.87); h -= 0.04) { let n = i; while (due[n] < h + 0.89) n++; const room = min(0.06, due[i] - h - 0.2, h + 0.89 - due[n - 1], over(h + 1.16, n, deep - 1)[1]); if (room > best[1]) best = [h, room]; } return deep ? best : [9, 9]; };
  const here = hypot(P.x, P.z), near = B.waves.some((w) => w.on && !w.hit && w.r > here && w.r - here < 0.25 * W); if (player.grounded && (near || over(0)[0] < 0.02)) hop();
  const g = B.goes.find((b) => b.at > t) || B.goes.at(-1), V = player.velocity, x = g ? g.x - P.x - V.x * 0.1 : 0, z = g ? g.z - P.z - V.z * 0.1 : 0;      // (it takes a moment to stop)
  if (hypot(x, z) > 0.008) swim(x, z); else swim(0, 0);
}
ubStory('taken-back-can-be-dodged', 'There is a way through all of Taken Back, after every combo of every part, for a jelly with +30% Move speed that remembers what she threw: clear of each blow before it lands, over each wave (the best of up to ten tries, each a little nearer or further from the stabs that seek it). Nothing less will do: one that stands still, one that stands still and hops the waves, one that keeps to the edge and hops them, and one at twice the Move speed that swims round her are all hit by it.', () => {
  const out = {}, bad = [];
  const play = (part, n, how, wide) => {
    const B = startBack(part, n), { player } = G(), P = player.position, log = record('damage_taken'); delete player.update; stub(player.cfg, 'walkSpeed', player.cfg.walkSpeed * (how === 'fast' ? 2 : 1.3)); B.last = {}; const d = [0.62, 0.9, 0.5][part - 1];
    step(60 * 20, () => { const l = hypot(P.x, P.z) || 1; if (how === 'knows') { backKnows(B, P, wide); if (hits(log).length) return true; } else if (how === 'fast') { const k = (d - l) * 2; swim(P.z / l + P.x / l * k, -P.x / l + P.z / l * k); } else { if (how !== 'still') waves(B, P); swim(...(how === 'edge' ? [P.x / l, P.z / l] : [0, 0])); } return B.state !== 'takeback'; }); swim(0, 0);
    return hits(log).map((q) => q.from.slice(10)).join(' ');
  };
  for (const part of [1, 2, 3]) {
    for (const how of ['still', 'hops', 'edge', 'fast']) { const h = out[part + how] = play(part, 0, how); if (h.split(' ').filter(Boolean).length < (how === 'hops' || how === 'edge' ? 2 : 1)) bad.push(part + how); }
    for (const n of Object.values(CONTENT.bosses.underbell.combos)[part - 1].keys()) { const tries = [0.1, 0.05, 0.07, 0.08, 0.04, 0.09, 0.12, 0.06, 0.03, 0.02].findIndex((wide) => !play(part, n, 'knows', wide)); out[part + 'knows' + n] = tries; if (tries < 0) bad.push(part + 'knows' + n); }
  }
  return ok(!bad.length, { bad, ...out });
});

ubStory('fights-in-combos-on-the-beat', "In each part she plays her combos in the order they are written, each attack running straight on into the next, and lies open after the last; every blow of Fall, Drum, Turn and Reach lands on a beat or half beat of the fight's own song, and Drum never lights her middle and her rim at once.", () => {
  const out = {}, bad = [], { run } = G(), PARTS = Object.values(CONTENT.bosses.underbell.combos);
  for (const part of [1, 2, 3]) {
    const B = underFight({ part }); stub(run, 'song', null);      // (the beats counted in the fight's own time: a song another story left playing runs in real time)
    const go = B.go, seen = [], want = PARTS[part - 1].flatMap((c) => c.map(([what]) => (what === 'kept' ? 'keep' : what)).concat(c.at(-1)[0] === 'limp' ? [] : ['limp'])); underHold(B, [0.62, 0.9, 0.5][part - 1], 0.4); B.go = function (s) { seen.push(s); return go.call(this, s); }; B.goOn();
    let was = 0, off = 0, blows = 0, idle = 0, still = 0, lit = 0; const down = () => (B.state === 'fall' ? (B.falls || []).filter((F) => F?.down).length : B.state === 'drum' ? (B.blows || []).filter((b) => b.done).length : B.state === 'reach' ? (B.stabs || []).filter((s) => s.down).length : B.state === 'spokes' && B.lurches ? B.lurches.filter((l) => l.at <= B.st).length : 0);
    step(60 * 90, () => { if (B.state === 'drum') lit = max(lit, B.blows?.filter((b) => b.m).length ?? 0); const n = B.st < 0.3 ? 0 : down(); if (n > was) { const by = abs(run.beat * 2 - Math.round(run.beat * 2)) / 2 * 60 / run.enemies.bpm; blows++; off = max(off, by); } was = n; still = B.open || B.warn.length || B.waves.some((w) => w.on) || B.seeds.length || B.kept.busy ? 0 : still + 1; idle = max(idle, still); return seen.length > want.length; });
    const r = out[part] = { played: seen.slice(0, want.length).join(' '), blows, off: r3(off), idle: r3(idle / 60), lit, bpm: run.enemies.bpm }; if (lit > 1 || r.played !== want.join(' ') || off > 0.035 || part < 3 && !blows || idle > 60 * 1.8) bad.push(part);
  }
  return ok(!bad.length, { bad, ...out });
});

ubStory('a-stun-breaks-nothing', 'Stunned over and over while the jelly stands still, she goes on: her arms stay whole through Fall, Drum, Turn, Reach and Pulse. Chill slows an attack of hers by a tenth.', () => {
  const bad = [], secs = {};
  for (const [name, part] of [['fall', 1], ['drum', 1], ['spokes', 2], ['reach', 2], ['pulse', 3]]) {
    const B = underFight({ part }), { enemies } = G(), id = enemies.list.find((e) => e.proxy === B).id; holdJelly(); B.go(name);
    through(B, 60 * 12, () => { if (Math.floor(B.t) % 2 === 0) bus.emit('status_applied', { targetId: id, status: 'stun', duration: 1 }); if (!B.model.arms.every((A) => A.x.every(Number.isFinite))) bad.push(name); });
  }
  for (const cold of [false, true]) { const B = underFight(), { enemies } = G(), id = enemies.list.find((e) => e.proxy === B).id; holdJelly(); B.go('drum'); let n = 0; through(B, 60 * 12, () => { n++; if (cold) bus.emit('status_applied', { targetId: id, status: 'chill', duration: 1 }); }); secs[cold ? 'chilled' : 'plain'] = r3(n / 60); }
  return ok(!bad.length && secs.chilled > secs.plain * 1.05, { bad: [...new Set(bad)], ...secs });
});

ubStory('starts-an-attack-once', 'However uneven the frames, each attack and change of hers starts once: with a second frame longer than the first she makes the same marks and sounds as with even ones.', () => {
  const { GAME, run } = G(), bad = {}, starts = ['underRise', 'underOut', 'underIn', 'underKept', 'underHold'];
  for (const [name, part] of [['fall', 1], ['toll', 1], ['close', 1], ['tear', 1], ['spokes', 2], ['drop', 2], ['reach', 2], ['settle', 2], ['keep', 3], ['hold', 3]]) {
    const seen = [1 / 60, 1 / 50].map((second) => {
      const B = underFight({ part }), real = starts.map((f) => sfx[f]); let heard = 0, most = 0; underHold(B, [0.62, 0.9, 0.5][part - 1], 0.4);
      starts.forEach((f, i) => { sfx[f] = (...a) => { heard++; return real[i].apply(sfx, a); }; });
      try { stub(run, 'song', null); run.beat = 0.1; B.go(name);      // (both from the same moment of the song, and none of another story's left playing, which runs in real time and takes the beat back: her blows wait for its beat, and near a half beat a mark comes a frame sooner or later)
        for (const dt of [1 / 60, second, 1 / 60, 1 / 45, 1 / 60, 1 / 60]) { GAME.step(dt); most = max(most, B.warn.length); } } finally { starts.forEach((f, i) => { sfx[f] = real[i]; }); }
      return [most, heard].join();
    });
    if (seen[0] !== seen[1]) bad[name] = seen;
  }
  return ok(!Object.keys(bad).length, { bad });
});

ubStory('comes-down-from-drop', 'Beaten to 30% Health at any moment of Drop, in the middle of her fall too, she goes on to the last part without a jump.', () => {
  const S = SK().drop, out = {}; let most = 0;
  for (const at of [S.windup * 0.5, S.windup - 0.1, S.windup - 0.03, S.windup + 0.03]) {
    const B = startUnder('drop'), M = B.model; step(600, () => B.st >= at); const from = B.state; let jump = 0, y = M.at.y; B.damage(B.maxHp); const to = B.state;
    step(60 * 3, () => { jump = max(jump, abs(M.at.y - y)); y = M.at.y; return false; }); out[r3(at)] = [from, to, r3(jump)]; most = max(most, from === 'drop' && to === 'settle' ? jump : 9);
  }
  return ok(most < 0.06, { most: r3(most), ...out });
});

ubStory('fits-a-phone', 'On a phone she never fills the screen: through each part, wherever round her the jelly is, it stays on it and clear of the edges and the thumbs, nothing tall stands between, and some of her is in view.', () => {
  const out = {}, bad = [], { APT, player } = G(), v = at_();
  for (const part of [1, 2, 3]) {
    const B = underFight({ part }), r = out[part] = { x: [1, 0], y: [1, 0], her: 1 };
    for (let k = 0; k < 6; k++) {
      const a = k * 1.05, d = [0.75, 1.05, 0.6][part - 1]; underHold(B, d, a); G().tpc.yaw = a; step(100); APT.camera.updateMatrixWorld();
      const p = v.copy(player.position).project(APT.camera), x = (p.x + 1) / 2, y = (1 - p.y) / 2; r.x = [min(r.x[0], r3(x)), max(r.x[1], r3(x))]; r.y = [min(r.y[0], r3(y)), max(r.y[1], r3(y))];
      let seen = 0, all = 0; for (let i = 0; i < 24; i++) { B.model.floorOn(i / 24 * 2 * PI, B.model.skin.wide - 0.01, v); v.project(APT.camera); all++; if (v.z < 1 && abs(v.x) < 1 && abs(v.y) < 1) seen++; } r.her = min(r.her, r3(seen / all));
    }
    if (!(r.x[0] > 0.3 && r.x[1] < 0.7 && r.y[0] > 0.3 && r.y[1] < 0.85 && (part === 3 || r.her > 0.3))) bad.push(part);
  }
  return ok(!bad.length, { bad, ...out });
});

ubStory('keeps-your-dead', "The jellies she keeps are the player's own dead, those she killed first: as many as there are, in their own colours, each let down from the arm whose lamp has its colour, and the light that goes home is that colour too. The ways they burn stay hers. The rest, and all of them for someone who never died, are nobody's, as they always were. She lets all four go: whole.", () => {
  const all = [['fire', '#ff2020', '#ffe020'], ['ice', '#20ff20', '#2020ff'], ['normal', '#2060ff', '#ff20ff'], ['wind', '#ffffff', '#202020'], ['poison', '#aa4400', '#00aa44', { by: 'underbell' }]], pale = new THREE.Color(LOOK.color('underbell-kept', '#c9d6f2'));
  const near = (a, b) => abs(a.r - b.r) + abs(a.g - b.g) + abs(a.b - b.b) < 0.01, one = (list) => withDead(list, () => {
    const B = underFight(), K = B.kept, g = K.body.geometry.attributes, L = B.model.meshes.arms.geometry.attributes.aLight, own = LOOK.num('underbell-kept-own', 0.9), c = new THREE.Color(), rows = [], M = B.model;
    for (let i = 0; i < 4; i++) { const d = i < K.dead.length ? K.list[i].lit : null; rows.push([['iSkin', 'skin'], ['iRim', 'rim']].every(([n, k]) => near(c.fromBufferAttribute(g[n], i), d ? pale.clone().lerp(d[k], own) : pale))); }
    const lamps = Array.from({ length: L.count }, (_, i) => L.getW(i)), lit = K.dead.every((d, i) => near(c.fromBufferAttribute(L, i * 3 % 8), d.skin));
    underHold(B, 0.6, 0.4); K.call(4, SK().kept); const from = K.list.map((k) => { let b = 0, at = 9; M.arms.forEach((A, j) => { const d = A.point(15, new THREE.Vector3()).distanceTo(k.from); if (d < at) { at = d; b = j; } }); return b; });
    K.away(); K.soul(1); const soul = K.stream.at(-1).c, hot = K.body.material.uniforms.uHot.value.getHexString();
    return { mine: K.dead.length, skins: K.dead.map((d) => '#' + d.skin.getHexString()), fits: rows.every(Boolean), lamps: lamps.join(''), lit, from: from.join(''), soul: soul ? '#' + soul.getHexString() : null, hot, leaves: B.leaves().join() };
  });
  const five = one(all), two = one(all.slice(0, 2)), none = one([]), out = { five, two, none }, whole = 'whole,whole,whole,whole';
  return ok([five, two, none].every((r) => r.fits && r.lit && r.hot === none.hot && r.leaves === whole) && five.skins.join() === '#aa4400,#ff2020,#20ff20,#2060ff' && five.lamps === '11010010' && two.lamps === '10010000' && !none.mine && none.lamps === '00000000' && five.from === '0361' && two.from === '0361' && five.soul === '#aa4400' && none.soul === null, out);
});

ubStory('in-the-boss-picker', 'The dev tools\' Fight boss list offers her once, beside the apartment\'s Bosses, and picking her starts a fresh run at her arrival, with no wait for the night\'s end.', () => {
  fresh(); const { run } = G(), picks = run.bossChoices(), hers = picks.filter((p) => p.world === 'mire'); run.startBossFight(hers[0]); const intro = run.phase === 'intro', secs = step(60 * 12, () => run.phase === 'boss') / 60;
  return ok(hers.length === 1 && hers[0].name.startsWith(run.stage.boss.name) && picks.some((p) => p.name === 'The Vacuum (boss, act 1)') && intro && run.phase === 'boss' && !!run.boss, { hers: hers.map((p) => p.name), intro, phase: run.phase, secs });
});

function at_() { return G().player.position.clone(); }
