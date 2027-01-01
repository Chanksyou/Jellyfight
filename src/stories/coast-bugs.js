// Stories: the Morrowstrand's own bugs (src/coast-bugs.js, content/worlds/wild.kdl bug … in="coast"), played on coast number 7. Shared helpers are in ./kit.js. After the other coast stories
// in src/stories.js: coast/the-scenery-sits-back-from-a-fight compares pictures, and passes only while no fight has been stepped on its page before it.
import { G, V, fresh, ok, record, spy, step, story, stub, tp } from './kit.js';
import { PLAYER } from '../events.js';
import { compileEnemies } from '../content.js';
import { parse } from '../kdl.js';
import { LOOK } from '../look.js';
import { sfx } from '../sfx.js';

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
  about: "The Morrowstrand has its own bugs: a Sea firefly, a Ribbon-winged lacewing and a Mantis shrimp. Each has its own body and name, and the Health, size and XP of the apartment's bug whose place it takes, and 1 less touch damage (never under 1).",
  coast: true,
  setup() { meet('firefly', 0.3, 0.3, 0.1); },
  async play() {
    const { enemies, GAME, run } = G(), bad = [], file = compileEnemies(parse(await (await fetch('/content/enemies.kdl')).text(), 'content/enemies.kdl'));
    for (const [id, [name, model]] of Object.entries(NATIVE)) {
      const T = meet(id, 0.5, 0.5, 0.05).T, was = file[id];
      if (T.name !== name || T.model !== model || enemies.looks[model] === enemies.looks[id]) bad.push(`${id}: ${T.name}, ${T.model}`);
      if (T.dmg !== Math.max(1, was.dmg - 1)) bad.push(`${id} dmg: ${T.dmg}, was ${was.dmg}`);
      for (const k of ['hp', 'xp', 'fly']) if (T[k] !== was[k]) bad.push(`${id} ${k}: ${T[k]}, was ${was[k]}`);
      if (Math.abs(T.r / was.r - LOOK.num('coast-corrupt-size', 1)) > 0.001) bad.push(`${id} r: ${T.r}`);
      if (run.sourceName(id) !== name) bad.push(`${id}: named ${run.sourceName(id)}`);
    }
    step(30); enemies.clear(); GAME.render();   // (rendered, so no later story counts these bugs in its draws)
    return ok(!bad.length, { bad });
  },
});

// every Warning there is that these three could show, on the ground or in the air
const warnings = () => { let n = 0; G().APT.scene.traverseVisible((o) => { if (/^(TeleMaterial|VolumeMaterial)$/.test(o.material?.constructor.name)) n++; }); return n; };

// the top of a tall rock to stand on, near (x, z): the highest spot over the ground beside it
function rockTop(x, z) {
  const L = coast().land, { world } = G(); let best = null;
  for (let i = 0; i < 49; i++) {
    const p = V(x + (i % 7 - 3) * 0.04, 0, z + (Math.floor(i / 7) - 3) * 0.04), g = p.y = L.at(p.x, p.z); world.focus(p, 1);
    const y = world.groundBelow(V(p.x, g + 0.6, p.z)); if (y !== null && (!best || y - g > best.over)) best = { x: p.x, y, z: p.z, over: y - g };
  }
  return best;
}
// a sea firefly strings its lights through you (standing on `on`, or on the sand); act(s since the first hung, where you were) may move you
function strung(act = null, on = null) {
  const e = meet('firefly', 0.42, 0, 0.12, { stringCd: 0.3 }); if (on) { tp(on.x, on.y + 0.01, on.z, 0); step(20); e.pos.set(on.x + 0.42, on.y + 0.12, on.z); }
  const { enemies, player } = G(), K = enemies.lightStrings, log = record('damage_taken'), at = player.position.clone();
  const seen = { lights: 0, near: 9, pops: [], order: true, warned: 0 }; let t = -1, down = 0;
  step(60 * 9, () => {
    const s = K.list[0]; if (!s?.lights.length) return t >= 0;
    if (t < 0) t = 0; else t += 1 / 60;
    e.stringCd = 99; act?.(t, at); seen.lights = Math.max(seen.lights, s.lights.length); seen.warned = Math.max(seen.warned, warnings());
    seen.near = Math.min(seen.near, ...s.lights.map((l) => Math.hypot(l.at.x - at.x, l.at.z - at.z)));
    const n = s.lights.filter((l) => l.done).length; if (n > down) {   // (the last goes, and the string with it)
      seen.pops.push(+t.toFixed(2)); seen.order &&= s.lights.every((l, i) => l.done === i < n); down = n;
    }
  });
  step(3);
  return { ...seen, hits: took(log, 'firefly'), pools: enemies.glowPools.pools.length, left: G().run.fx.orbs.filter((o) => o.alive).length };
}
story('words/light-string', {
  about: 'A Sea firefly flies straight through where you are, hanging eight lights in the air behind it, then a spark runs down them and each bursts in turn. Stand there and one hurts you, once, for 2; swim off the line and none does. The first bursts over a second after it is hung, no Warning is drawn, and nothing stays behind. Up on a rock the string hangs level with its top, so you are no safer there.',
  coast: true,
  setup() { meet('firefly', 0.42, 0, 0.12); },
  play() {
    const hit = strung(), miss = strung((t, at) => stand(at.x, at.z + Math.min(0.3, t * 0.42))), top = rockTop(-2.82, -1.32), up = strung(null, top);
    return ok(hit.hits.join() === '2' && top.over > 0.3 && up.hits.includes(2) && !miss.hits.length && [hit, miss].every((x) => x.lights === 8 && x.pops.length === 7 && x.pops[0] > 1 && x.order && x.near < 0.07 && !x.warned && !x.pools && !x.left), { hit, miss, top, up });
  },
});

// a lacewing sends its sand devil out; act(devil, e) may move you each frame
function devil(act = null) {
  const e = meet('butterfly', 0.45, 0, 0.16, { devilCd: 0.3 }), { enemies, player } = G(), K = enemies.sandDevils, log = record('damage_taken');
  const seen = { ways: [], lean: 9, told: [], off: 0, home: 9, warned: 0, tall: 0 }; let was = '', up = 0, last = null;
  step(60 * 12, () => {
    const d = K.list[0]; if (!d) return !!was;
    e.devilCd = 99; last = d; act?.(d, e); seen.warned = Math.max(seen.warned, warnings()); seen.tall = Math.max(seen.tall, d.tall);
    seen.off = Math.max(seen.off, Math.abs(d.at.y - coast().land.at(d.at.x, d.at.z)));
    if (d.st !== was) { was = d.st; seen.ways.push(was); if (was === 'out' || was === 'back') { seen.told.push(+up.toFixed(2)); seen.lean = Math.min(seen.lean, d.lean.x * d.dir.x + d.lean.y * d.dir.z); } up = 0; } else up += 1 / 60;
  });
  if (last && !e.dead) seen.home = flat(last.at, e.pos);
  const r = { ...seen, hits: took(log, 'butterfly') }; step(60 * 2); return { ...r, state: e.state, spare: K.spare.length };
}
story('words/sand-devil', {
  about: "A Ribbon-winged lacewing whips up a sand devil that leans the way it will go, runs out through where you were, leans back toward its owner and runs home to it. It hurts for 2 each way if you are in it. Stand beside its line both times and it misses. No Warning is drawn. Kill the lacewing and its devil falls apart at the turn.",
  coast: true,
  setup() { meet('butterfly', 0.45, 0, 0.16); },
  play() {
    const { enemies, player } = G(), caught = devil((d) => { player.invuln = 0; });
    const aside = (d) => { const l = d.st === 'up' ? d.t > 0.65 : true; if (!l) return; const P = player.position, off = (P.x - d.at.x) * -d.dir.z + (P.z - d.at.z) * d.dir.x; if (Math.abs(off) < 0.16) stand(P.x - d.dir.z * 0.007 * (off < 0 ? -1 : 1), P.z + d.dir.x * 0.007 * (off < 0 ? -1 : 1)); };   // (0.42 m/s: a new jelly's swim)
    const away = devil(aside), orphan = devil((d, e) => { if (d.st === 'out' && !e.dead) enemies.kill(e); });
    return ok(caught.hits.join() === '2,2' && !away.hits.length && orphan.ways.join() === 'up,out,turn' && [caught, away].every((x) => x.ways.join() === 'up,out,turn,back' && x.told[0] > 0.8 && x.told[1] > 0.5 && x.lean > 0.4 && x.home < 0.2 && x.off < 0.02 && x.tall === 1 && !x.warned && x.state === 'approach'), { caught, away, orphan });
  },
});

// a mantis shrimp beside you digs in; act(phase, e, s in that phase) may move you: 'locked', then 'bubble'
function punch(act = null) {
  const e = meet('cicada', 0.3, 0, 0.02, { burrowCd: 0 }), { enemies } = G(), K = enemies.snapBubbles, log = record('damage_taken'), thumps = spy(sfx, 'shrimpHeave'), seen = { locked: 0, tops: [], stands: 0, wide: 0, warned: 0, dazed: 0 }; let ph = '', t = 0, top = 0, n = 0;
  const mound = e.root.getObjectByName('mound');
  step(60 * 14, () => {
    const now = e.under && e.burrowLocked ? 'locked' : K.list.length ? 'bubble' : ph ? 'after' : '';
    if (now !== ph) { ph = now; t = 0; } else t += 1 / 60;
    if (ph) seen.warned = Math.max(seen.warned, warnings());
    if (ph === 'locked') { seen.locked += 1 / 60; if (thumps.length !== n) { n = thumps.length; top = 0; seen.tops.push(0); } top = Math.max(top, mound.scale.y); if (n) seen.tops[n - 1] = +top.toFixed(2); }
    if (ph === 'bubble') { seen.stands += 1 / 60; seen.wide = Math.max(seen.wide, K.list[0].m.scale.x); }
    if (e.state === 'dazed') { seen.dazed += 1 / 60; e.burrowCd = 99; }
    if (ph) act?.(ph, e, t);
    return ph === 'after' && e.state === 'approach';
  });
  return { ...seen, hits: took(log.filter((d) => !d.contact), 'cicada'), left: K.list.length };
}
story('coast/a-mantis-shrimp-counts-to-four', {
  about: 'A Mantis shrimp digs in and comes after you under the sand, then stops: its heap heaves three times, each higher, and on the fourth beat it bursts out punching for 2. The bubble it leaves swells until it is as wide as it hurts, and two beats after the punch it snaps for 1. Out of both, nothing hits. No Warning is drawn. Then it is dazed.',
  coast: true,
  setup() { meet('cicada', 0.3, 0, 0.02); },
  play() {
    const at = (dx) => (ph, e) => { if (ph !== 'after') { stand(e.burrowAt.x + dx, e.burrowAt.z); G().player.invuln = 0; } };
    const both = punch(at(0.08)), second = punch(at(0.2)), clear = punch(at(0.27));
    return ok(both.hits.join() === '2,1' && second.hits.join() === '1' && !clear.hits.length
      && [both, second, clear].every((x) => x.locked > 1.2 && x.tops.length === 3 && x.tops[1] > x.tops[0] * 1.2 && x.tops[2] > x.tops[1] * 1.2 && x.stands > 0.85 && Math.abs(x.wide - 0.2) < 0.005 && x.dazed > 1.4 && !x.warned && !x.left), { both, second, clear });
  },
});
story('coast/an-attack-goes-with-the-bugs', {
  about: "Clear the coast while a Mantis shrimp's bubble stands, a sand devil runs and a string of lights hangs, and none of them is left behind.",
  coast: true,
  setup() { meet('cicada', 0.3, 0, 0.02); },
  play() {
    const { enemies, run } = G(), out = {}, K = { cicada: enemies.snapBubbles, butterfly: enemies.sandDevils, firefly: enemies.lightStrings };
    for (const [id, up, cd] of [['cicada', 0.02, 'burrowCd'], ['butterfly', 0.16, 'devilCd'], ['firefly', 0.12, 'stringCd']]) {
      meet(id, 0.35, 0, up, { [cd]: 0 }); step(60 * 12, () => K[id].list.length && (id !== 'firefly' || K[id].list[0].lights.length > 3)); const was = K[id].list.length; enemies.clear(); step(2);
      out[id] = { was, left: K[id].list.length + run.fx.orbs.filter((o) => o.alive).length };
    }
    return ok(Object.values(out).every((x) => x.was > 0 && !x.left), out);
  },
});

story('coast/its-bugs-build-no-shaders', {
  about: 'The first attack of each of the coast\'s bugs builds no shader: everything it draws was made ready while the game loaded.',
  coast: true,
  setup() { meet('cicada', 0.3, 0, 0.02); },
  play() {
    const { APT, GAME, enemies } = G(), P = APT.renderer.info.programs, out = {}, seen = {};
    const looks = { firefly: [0.12, 'stringCd', () => enemies.lightStrings.list[0]?.fuse > 0.8], butterfly: [0.16, 'devilCd', () => enemies.sandDevils.list[0]?.st === 'back'], cicada: [0.02, 'burrowCd', () => enemies.snapBubbles.list.length] };
    for (const [id, [up, cd, done]] of Object.entries(looks)) {
      meet(id, 0.42, 0, up, { [cd]: 0.1 }); GAME.render(); const had = new Set(P);
      seen[id] = false; for (let i = 0; i < 90 && !seen[id]; i++) { step(8); GAME.render(); seen[id] = !!done(); }
      out[id] = P.filter((p) => !had.has(p)).map((p) => p.name);
    }
    enemies.clear(); GAME.render();
    return ok(Object.values(seen).every(Boolean) && Object.values(out).every((x) => !x.length), { seen, out });
  },
});
