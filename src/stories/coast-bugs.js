// Stories: the Morrowstrand's own bugs (src/coast-bugs.js, content/worlds/wild.kdl bug … in="coast"), played on coast number 7. Shared helpers are in ./kit.js. After the other coast stories
// in src/stories.js: coast/the-scenery-sits-back-from-a-fight compares pictures, and passes only while no fight has been stepped on its page before it.
import { G, V, fresh, ok, record, step, story, stub, tp } from './kit.js';
import { PLAYER } from '../events.js';
import { compileEnemies } from '../content.js';
import { parse } from '../kdl.js';
import { LOOK } from '../look.js';

const coast = () => G().APT.jungle;
// a dry, nearly level spot with nothing standing near, the same every time
let spot = null;
function dry() {
  if (spot) return spot;
  const L = coast().land, { world } = G(), all = [];
  for (let x = -2.4; x <= 2.4; x += 0.15) for (let z = -2.4; z <= 2.4; z += 0.15) {
    let lo = 9, hi = -9;
    for (let i = 0; i < 25; i++) { const y = L.at(x + (i % 5 - 2) * 0.17, z + (Math.floor(i / 5) - 2) * 0.17); lo = Math.min(lo, y); hi = Math.max(hi, y); }
    if (lo > 0.05) all.push({ x, z, rough: hi - lo });
  }
  const open = (s) => { const y = L.at(s.x, s.z); world.focus(V(s.x, y, s.z), 1); for (let i = 0; i < 48; i++) { const a = i / 24 * Math.PI, up = i < 24 ? 0.05 : 0.2; if (world.cast(V(s.x, y + up + s.rough, s.z), V(Math.cos(a), 0, Math.sin(a)), 0.5)) return false; } return true; };
  return (spot = all.sort((a, b) => a.rough - b.rough).find(open));
}
// you on that spot, one of the bugs beside you a moment from its attack, and the song keeping plain time
function meet(id, dx, dz, up, over = {}) {
  fresh({ hurt: true, elites: false, bubbles: false, lash: false });
  const L = coast().land, d = dry(), { run } = G(); stub(run, 'song', null); run.beat = 1.3;
  tp(d.x, L.at(d.x, d.z) + 0.01, d.z, 0); step(2);
  const e = G().enemies.spawn(id, V(d.x + dx, L.at(d.x + dx, d.z + dz) + up, d.z + dz)); step(1);
  return Object.assign(e, over);
}
const stand = (x, z, up = 0) => { tp(x, coast().land.at(x, z) + 0.01, z); G().player.position.y += up; };   // (tp sets you on the ground)
const took = (log, id) => log.filter((d) => d.targetId === PLAYER && d.source === id && !d.drain).map((d) => d.amount);
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

const NATIVE = { firefly: ['Sea firefly', 'seafirefly'], butterfly: ['Ribbon-winged lacewing', 'lacewing'], cicada: ['Mantis shrimp', 'mantisshrimp'] };
story('coast/its-own-bugs', {
  about: "The Morrowstrand has its own bugs: a Sea firefly, a Ribbon-winged lacewing and a Mantis shrimp. Each has its own body and name, and the Health, size, touch damage and XP of the apartment's bug whose place it takes.",
  coast: true,
  setup() { meet('firefly', 0.3, 0.3, 0.1); },
  async play() {
    const { enemies, GAME, run } = G(), bad = [], file = compileEnemies(parse(await (await fetch('/content/enemies.kdl')).text(), 'content/enemies.kdl'));
    for (const [id, [name, model]] of Object.entries(NATIVE)) {
      const T = meet(id, 0.5, 0.5, 0.05).T, was = file[id];
      if (T.name !== name || T.model !== model || enemies.looks[model] === enemies.looks[id]) bad.push(`${id}: ${T.name}, ${T.model}`);
      for (const k of ['hp', 'dmg', 'xp', 'fly']) if (T[k] !== was[k]) bad.push(`${id} ${k}: ${T[k]}, was ${was[k]}`);
      if (Math.abs(T.r / was.r - LOOK.num('coast-corrupt-size', 1)) > 0.001) bad.push(`${id} r: ${T.r}`);
      if (run.sourceName(id) !== name) bad.push(`${id}: named ${run.sourceName(id)}`);
    }
    step(30); enemies.clear(); GAME.render();   // (rendered, so no later story counts these bugs in its draws)
    return ok(!bad.length, { bad });
  },
});

// a sea firefly spits at you standing still; act(s since the spit) may move you
function row(act = null) {
  const e = meet('firefly', 0.42, 0, 0.12, { lobCd: 0.3 }), { enemies, player } = G(), K = enemies.glowPools, log = record('damage_taken'), at = player.position.clone();
  const seen = { marks: 0, spots: [], face: 0, order: true, flew: 0, downs: [] }; let was = 0;
  step(60 * 9, () => {
    if (e.state === 'windup') seen.face = Math.cos(e.root.rotation.y - Math.atan2(player.position.x - e.pos.x, player.position.z - e.pos.z));
    const n = K.lobs.length;
    if (n) { e.lobCd = 99; act?.(seen.flew, at); seen.flew += 1 / 60; if (!seen.marks) { seen.marks = K.marks.filter((m) => m.busy).length; seen.spots = K.lobs.map((l) => +flat(l.to, at).toFixed(3)); } const p = K.lobs.map((l) => l.mark.floor.material.progress); seen.order &&= p.every((x, i) => !i || x < p[i - 1]); }
    if (n < was) seen.downs.push(+seen.flew.toFixed(2)); was = n;
    return seen.flew > 0 && !n;
  });
  step(3);
  return { ...seen, hits: took(log, 'firefly'), pools: K.pools.length, busy: K.marks.filter((m) => m.busy).length };
}
story('coast/a-sea-firefly-spits-a-row', {
  about: 'A Sea firefly turns to you and spits three glowing puffs in a row, the middle one where you are. Each has its circle, and they burst one after another, each leaving a burning pool. Stand there and it hurts you once, for 3; swim across the row and it misses.',
  coast: true,
  setup() { meet('firefly', 0.42, 0, 0.12); },
  play() {
    const hit = row(), miss = row((s, at) => stand(at.x, at.z + Math.min(0.4, s * 0.35)));
    return ok(hit.hits.join() === '3' && !miss.hits.length && [hit, miss].every((x) => x.face > 0.9 && x.marks === 3 && x.spots[1] < 0.03 && x.order && x.downs.length === 3 && x.pools === 3 && !x.busy), { hit, miss });
  },
});

// a lacewing whips up a sand devil; act(devil) may move you each frame
function devil(act = null, prep = null) {
  const e = meet('butterfly', 0.5, 0, 0.16, { prismCd: 0.3 }), { enemies, player } = G(), D = enemies.sandDevils, B = enemies.prismBalls, log = record('damage_taken');
  const seen = { walked: 0, far: 0, rings: 0, near: 9, stood: 0, off: 0, filled: 0, life: 0, level: 0 }; let from = null, was = null, last = 0, live = null;
  prep?.(e);
  step(60 * 9, () => {
    const d = D.list[0];
    if (d) {
      e.prismCd = 99; live = d; from ||= d.at.clone(); if (was) { const s = flat(d.at, was); seen.walked += s; if (d.mark.floor.material.progress > 0.78) seen.stood = Math.max(seen.stood, s); }
      was = d.at.clone(); seen.life += 1 / 60; seen.near = Math.min(seen.near, flat(d.at, player.position)); seen.filled = Math.max(seen.filled, d.mark.floor.material.progress);
      seen.off = Math.max(seen.off, flat(d.mark.floor.position, d.at), Math.abs(d.at.y - coast().land.at(d.at.x, d.at.z)));
      if (d.ring > last) { last = d.ring; seen.rings++; for (const b of B.bolts) seen.level = Math.max(seen.level, Math.abs(b.v.y) / b.v.length()); }
      act?.(d, seen);
    }
    return seen.life > 0 && !d;
  });
  if (from && was) seen.far = flat(from, was); const grit = B.bolts.length; const hits = took(log, 'butterfly'); step(60 * 3);
  return { ...seen, grit, hits, left: B.bolts.length, busy: B.marks.filter((m) => m.busy).length, spare: D.spare.length, pace: seen.walked / Math.max(0.01, seen.life) };
}
story('coast/a-lacewings-sand-devil', {
  about: "A Ribbon-winged lacewing whips up a sand devil. It wanders toward you over the ground with its circle under it, throws a turn of nearly level grit on every beat, 1 damage a chip, stands still, and goes in a Blast for 3 as wide as its circle. Be away from it and the Blast misses.",
  coast: true,
  setup() { meet('butterfly', 0.5, 0, 0.16); },
  play() {
    let put = false;
    const caught = devil((d, seen) => { if (!put && seen.filled > 0.985) { put = true; G().enemies.prismBalls.bolts.forEach((b) => (b.t = 0)); stand(d.at.x + 0.05, d.at.z); G().player.invuln = 0; } });
    const away = devil((d) => stand(d.at.x - 0.55, d.at.z));
    return ok(caught.hits.includes(3) && caught.hits.every((h) => h === 1 || h === 3) && !away.hits.includes(3) && [caught, away].every((x) => x.rings >= 5 && x.walked > 0.12 && x.pace < 0.2 && x.stood < 0.0008 && x.off < 0.02 && x.level < 0.4 && x.grit >= 12 && !x.left && !x.busy), { caught, away });
  },
});

// a mantis shrimp beside you digs in; act(phase, e, s in that phase) may move you: 'locked', then 'bubble'
function punch(act = null) {
  const e = meet('cicada', 0.3, 0, 0.02, { burrowCd: 0 }), { enemies } = G(), K = enemies.snapBubbles, log = record('damage_taken'), seen = { early: 0, wide: 0, inner: 0, ends: 0, stands: 0, dazed: 0, back: 9 }; let ph = '', t = 0;
  step(60 * 14, () => {
    const now = e.under && e.burrowLocked ? 'locked' : K.list.length ? 'bubble' : ph ? 'after' : '';
    if (now !== ph) { ph = now; t = 0; } else t += 1 / 60;
    if (ph === 'locked') { const M = e.snapMark, I = enemies.burrowMarks.find((m) => m.floor.visible); if (M && I) { seen.early += 1 / 60; seen.wide = M.floor.scale.x; seen.inner = I.floor.scale.x; seen.back = Math.min(seen.back, I.floor.material.progress - M.floor.material.progress + 0.001); } }
    if (ph === 'bubble') { seen.stands += 1 / 60; seen.ends = K.list[0].mark.floor.material.progress; }
    if (e.state === 'dazed') { seen.dazed += 1 / 60; e.burrowCd = 99; }
    if (ph) act?.(ph, e, t);
    return ph === 'after' && e.state === 'approach';
  });
  return { ...seen, hits: took(log, 'cicada').filter((d) => d > 1), left: K.list.length, busy: K.marks.filter((m) => m.busy).length };
}
story('coast/a-mantis-shrimp-punches-twice', {
  about: 'A Mantis shrimp digs in and comes after you under the sand, then locks: a small circle and a big one round it fill. It bursts out punching for 3 in the small one, and a beat later the bubble it leaves pops for 2 on the ground in the big one. Jump and the wave goes under you; outside both, nothing hits. Then it is dazed.',
  coast: true,
  setup() { meet('cicada', 0.3, 0, 0.02); },
  play() {
    const at = (dx, up = 0) => (ph, e) => stand(e.burrowAt.x + dx, e.burrowAt.z, up);
    const both = punch((ph, e, s) => { if (ph === 'locked' || ph === 'bubble' && s > 0.3) { at(ph === 'locked' ? 0.05 : 0.2)(ph, e); G().player.invuln = 0; } });
    const second = punch((ph, e) => ph !== 'after' && at(0.22)(ph, e)), jumped = punch((ph, e) => ph !== 'after' && at(0.22, ph === 'bubble' ? 0.1 : 0)(ph, e)), clear = punch((ph, e) => ph !== 'after' && at(0.42)(ph, e));
    return ok(both.hits.join() === '3,2' && second.hits.join() === '2' && !jumped.hits.length && !clear.hits.length
      && [both, second, jumped, clear].every((x) => x.early > 0.7 && x.wide > x.inner + 0.08 && x.back > 0 && x.stands > 0.35 && x.ends > 0.9 && x.dazed > 1.4 && !x.left && !x.busy), { both, second, jumped, clear });
  },
});
story('coast/a-warning-goes-with-the-bug', {
  about: "Clear the coast while a Mantis shrimp is locked in the sand, a sand devil is walking and puffs are in the air, and none of their Warnings, nor the devil or the bubble, is left behind.",
  coast: true,
  setup() { meet('cicada', 0.3, 0, 0.02); },
  play() {
    const { enemies } = G(), out = {};
    const busy = () => enemies.snapBubbles.marks.concat(enemies.prismBalls.marks, enemies.glowPools.marks).filter((m) => m.busy).length;
    for (const [id, up, cd, when] of [['cicada', 0.02, 'burrowCd', () => enemies.snapBubbles.marks.some((m) => m.busy)], ['cicada', 0.02, 'burrowCd', () => enemies.snapBubbles.list.length], ['butterfly', 0.16, 'prismCd', () => enemies.sandDevils.list.length], ['firefly', 0.12, 'lobCd', () => enemies.glowPools.lobs.length]]) {
      meet(id, 0.35, 0, up, { [cd]: 0 }); step(60 * 12, () => !!when()); const was = busy(); enemies.clear(); step(2);
      out[id + (out[id] ? '2' : '')] = { was, now: busy(), left: enemies.snapBubbles.list.length + enemies.sandDevils.list.length + enemies.glowPools.lobs.length };
    }
    return ok(Object.values(out).every((x) => x.was > 0 && !x.now && !x.left), out);
  },
});

story('coast/its-bugs-build-no-shaders', {
  about: 'The first attack of each of the coast\'s bugs builds no shader: everything it draws was made ready while the game loaded.',
  coast: true,
  setup() { meet('cicada', 0.3, 0, 0.02); },
  play() {
    const { APT, GAME, enemies } = G(), P = APT.renderer.info.programs, out = {}, seen = {};
    const looks = { firefly: [0.12, 'lobCd', () => enemies.glowPools.pools.length], butterfly: [0.16, 'prismCd', () => enemies.prismBalls.bolts.length], cicada: [0.02, 'burrowCd', () => enemies.snapBubbles.list.length] };
    for (const [id, [up, cd, done]] of Object.entries(looks)) {
      meet(id, 0.42, 0, up, { [cd]: 0.1 }); GAME.render(); const had = new Set(P);
      seen[id] = false; for (let i = 0; i < 90 && !seen[id]; i++) { step(8); GAME.render(); seen[id] = !!done(); }
      out[id] = P.filter((p) => !had.has(p)).map((p) => p.name);
    }
    enemies.clear(); GAME.render();
    return ok(Object.values(seen).every(Boolean) && Object.values(out).every((x) => !x.length), { seen, out });
  },
});
story('coast/a-bubble-hits-where-its-circle-lies', {
  about: 'On a steep dune a Mantis shrimp\'s wave ends where its circle does: ground more than 10 cm above or below its middle has neither.',
  coast: true,
  setup() { meet('cicada', 0.3, 0, 0.02); },
  play() {
    meet('cicada', 0.5, 0.5, 0.02); const K = G().enemies.snapBubbles, L = coast().land, P = G().player, p = { wide: 0.26, low: 0.06 }, n = { in: 0, out: 0 }, bad = [], M = K.mark(), cut = M.floor.material.uniforms.uCut.value; K.unmark(M);
    for (let x = -2.4; x <= 2.4; x += 0.2) for (let z = -2.4; z <= 2.4; z += 0.2) for (let a = 0; a < 6; a++) {
      if (!a) G().world.focus(V(x, L.at(x, z), z), 0.6);
      const at = V(x, L.at(x, z), z), q = V(x + Math.cos(a) * 0.2, 0, z + Math.sin(a) * 0.2), y = L.at(q.x, q.z), off = Math.abs(y - at.y); if (Math.abs(off - cut) < 0.01) continue;
      P.position.set(q.x, y + 0.002, q.z); if (Math.abs(K.ground(P.position, y) - y) > 0.004) continue;   // (on a rock)
      const hit = K.caught(at, p, { position: P.position, radius: P.cfg.radius }); n[off < cut ? 'in' : 'out']++; if (hit !== off < cut) bad.push([x, z, a, off]);
    }
    return ok(!bad.length && n.in > 200 && n.out > 20, { n, cut, bad: bad.slice(0, 5) });
  },
});
