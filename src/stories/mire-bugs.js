// Stories: the Sourmere's own bugs (src/mire-bugs.js, content/worlds/wild.kdl bug … in="mire"), played on bog number 7. Shared helpers are in ./kit.js; src/stories.js imports this file in order.
import { G, V, fresh, ok, record, step, story, stub, tp } from './kit.js';
import { PLAYER } from '../events.js';
import { compileEnemies } from '../content.js';
import { parse } from '../kdl.js';
import { LOOK } from '../look.js';

const mire = () => G().APT.jungle;
// a dry, nearly level spot with nothing standing within half a metre, the same every time
let spot = null;
function dry() {
  if (spot) return spot;
  const L = mire().land, { world } = G(), all = [];
  for (let x = -2.4; x <= 2.4; x += 0.15) for (let z = -2.4; z <= 2.4; z += 0.15) {
    let lo = 9, hi = -9;
    for (let i = 0; i < 25; i++) { const y = L.at(x + (i % 5 - 2) * 0.17, z + (Math.floor(i / 5) - 2) * 0.17); lo = Math.min(lo, y); hi = Math.max(hi, y); }
    if (lo > 0.01) all.push({ x, z, rough: hi - lo });
  }
  const open = (s) => { world.focus(V(s.x, L.at(s.x, s.z), s.z), 1); for (let i = 0; i < 48; i++) { const a = i / 24 * Math.PI, d = 0.5, up = i < 24 ? 0.05 : 0.2; if (world.cast(V(s.x, L.at(s.x, s.z) + up + s.rough, s.z), V(Math.cos(a), 0, Math.sin(a)), d)) return false; } return true; };
  return (spot = all.sort((a, b) => a.rough - b.rough).find(open));
}
// you on that spot and one of the bugs beside you, a moment from its attack
function meet(id, dx, dz, up, over = {}) {
  fresh({ hurt: true, elites: false, bubbles: false, lash: false });
  const L = mire().land, d = dry(); tp(d.x, L.at(d.x, d.z) + 0.01, d.z, 0); step(2);
  const e = G().enemies.spawn(id, V(d.x + dx, L.at(d.x + dx, d.z + dz) + up, d.z + dz)); step(1);
  return Object.assign(e, over);
}
// how far the ground rises through a strip Warning between the points that lie on it (vfx.js puts each of its vertices on the land)
function under(M) {
  const L = mire().land, P = M.geometry.attributes.position, zs = [...new Set(Array.from({ length: P.count }, (_, i) => +P.getZ(i).toFixed(4)))].sort((a, b) => a - b), on = (z) => { const v = M.localToWorld(V(0, 0, z)); return L.at(v.x, v.z); };
  let deep = 0; M.updateMatrixWorld();
  for (let i = 1; i < zs.length; i++) for (let k = 1; k < 8; k++) { const f = k / 8, a = zs[i - 1], b = zs[i]; deep = Math.max(deep, on(a + (b - a) * f) - (on(a) * (1 - f) + on(b) * f)); }
  return deep;
}
// the most of that anywhere about the jelly, whichever way the lane runs
function roughest(M) {
  const P = G().player.position, at = M.position.clone(), turn = M.rotation.y; let most = 0;
  for (let i = 0; i < 12; i++) for (const r of [0, 0.4, 0.8, 1.2]) { M.position.set(P.x + Math.sin(i) * r, at.y, P.z + Math.cos(i) * r); M.rotation.y = i * 0.52; most = Math.max(most, under(M)); }
  M.position.copy(at); M.rotation.y = turn; M.updateMatrixWorld();
  return most;
}
const aside = (dx, dz) => { const P = G().player.position, x = P.x + dx, z = P.z + dz; tp(x, mire().land.at(x, z) + 0.01, z); };
const took = (log, id) => log.filter((d) => d.targetId === PLAYER && d.source === id).map((d) => d.amount);

const NATIVE = { housefly: ['Scorpionfly', 'scorpionfly'], spider: ['Diving bell spider', 'bellspider'], millipede: ['Mole cricket', 'molecricket'], ladybug: ['Phantom crane fly', 'phantom'] };
story('mire/its-own-bugs', {
  about: "The bog has its own four bugs: a Scorpionfly, a Diving bell spider, a Mole cricket and a Phantom crane fly, each with its own body, name, death tip and attack, and the Health, size and XP of the apartment's bug whose place it takes, and 1 less touch damage (never under 1). Each wears the bog's corruption.",
  mire: true,
  setup() { meet('housefly', 0.6, 0.6, 0.1); },
  async play() {
    const { enemies, GAME, run } = G(), bad = [], says = {};
    const file = compileEnemies(parse(await (await fetch('/content/enemies.kdl')).text(), 'content/enemies.kdl'));
    enemies.clear();
    for (const [id, [name, model]] of Object.entries(NATIVE)) {
      const e = meet(id, 0.5, 0.5, 0.05), T = e.T, was = file[id];
      if (T.name !== name || T.model !== model || enemies.looks[model] === enemies.looks[id]) bad.push(`${id}: ${T.name}, ${T.model}`);
      if (T.dmg !== Math.max(1, was.dmg - 1)) bad.push(`${id} dmg: ${T.dmg}, was ${was.dmg}`);
      for (const k of ['hp', 'xp', 'fly']) if (T[k] !== was[k]) bad.push(`${id} ${k}: ${T[k]}, was ${was[k]}`);
      if (Math.abs(T.r / was.r - LOOK.num('mire-corrupt-size', LOOK.num('jungle-corrupt-size', 1))) > 0.001) bad.push(`${id} r: ${T.r}`);
      if (T.vocabulary.join() === was.vocabulary.join() && id !== 'housefly' && id !== 'millipede') bad.push(`${id}: the same words`);
      if (!T.tip || T.tip === was.tip) bad.push(`${id}: tip "${T.tip}"`);
      if (run.sourceName(id) !== name) bad.push(`${id}: named ${run.sourceName(id)}`);
      if (![...e.model.value.batches || []].length && !e.root) bad.push(`${id}: no body`);
      says[id] = T.vocabulary.at(-1);
    }
    step(30); enemies.clear(); GAME.render();   // (rendered, so no later story counts these bugs in its draws)
    return ok(!bad.length, { bad, says });
  },
});

story('mire/a-scorpionfly-darts-in-tail-first', {
  about: "A Scorpionfly winds its tail up over its head while a line fills on the ground, then darts down that line itself and the sting at the end of its tail lands where you were: 3 damage, and it stops short of you. Step off the line once it has locked and it misses, and so does one that something stops on its way. On a slope the line starts from the ground under it, so it lies on the hill.",
  mire: true,
  setup() { meet('housefly', 0.2, 0, 0.09, { pokeCd: 0.5 }); },
  play() {
    const go = (dodge, wall) => {
      const e = meet('housefly', 0.2, 0, 0.09, { pokeCd: 0.5 }), { enemies } = G(); if (wall) stub(enemies, 'moveTo', () => {});
      const log = record('damage_taken'); let warned = false, moved = false, flew = 0, tip = null, near = 9, was = null;
      step(60 * 6, () => {
        if (e.state === 'windup') { warned ||= enemies.pokeMarks.some((m) => m.visible); if (dodge && e.faceLock && !moved) { moved = true; aside(0, 0.16); } was = e.pos.clone(); }
        if (e.state === 'poke') { flew = Math.max(flew, e.pos.distanceTo(was)); near = Math.min(near, e.pos.distanceTo(e.pokeAt)); if (e.pokeK >= 1 && !tip) { e.root.updateMatrixWorld(true); tip = e.root.getObjectByName('tip').getWorldPosition(V(0, 0, 0)).distanceTo(e.pokeAt); } }
        return e.state === 'rest';
      });
      return { warned, moved, flew, tip, near, hits: took(log, 'housefly') };
    };
    const hit = go(false), miss = go(true); const stopped = go(false, true);
    const slope = (() => {   // its line drawn from every side of a jelly out on the slopes
      const { enemies } = G(), L = mire().land, P = G().player.position.clone(), e = meet('housefly', 0.2, 0, 0.09); let steep = 0, off = 0, sunk = 0;
      for (let i = 0; i < 40; i++) {
        const x = P.x + Math.sin(i) * i * 0.03, z = P.z + Math.cos(i) * i * 0.03, fx = x + Math.sin(i * 2) * 0.28, fz = z + Math.cos(i * 2) * 0.28, y = L.at(x, z);
        e.state = 'windup'; e.pokeAt = V(x, y + 0.05, z); e.pokeFloor = y; e.pos.set(fx, L.at(fx, fz) + 0.1, fz); enemies.drawPokes(0);
        const M = enemies.pokeMarks.find((m) => m.visible); steep = Math.max(steep, Math.abs(L.at(fx, fz) - y)); off = Math.max(off, Math.abs(M.position.y - L.at(fx, fz))); sunk = Math.max(sunk, under(M));
      }
      enemies.clear(); return { steep, off, sunk };
    })();
    return ok(slope.steep > 0.1 && slope.off < 0.05 && slope.sunk < 0.05 && stopped.warned && !stopped.hits.length && hit.warned && hit.hits.join() === '3' && hit.flew > 0.02 && hit.near > 0.1 && hit.tip !== null && hit.tip < 0.035 && miss.moved && !miss.hits.length, { hit, miss, stopped, slope });
  },
});

// a spider throws one bell at you; dodge: you leave the circle while it is in the air
function bell(dodge) {
  const e = meet('spider', 0, -0.5, 0.04, { shootT: 0.4 }), { enemies } = G(), B = enemies.gasBells, log = record('damage_taken'), slowed = record('status_applied');
  let still = 0, top = 0, filled = 0, flew = 0, moved = false, burst = false, r = 0;
  step(60 * 6, () => {
    if (e.aimT > 0) still = Math.max(still, e.vel.length());
    const b = B.bells[0];
    if (b) { flew += 1 / 60; top = Math.max(top, b.m.position.y - b.to.y); filled = b.mark.floor.material.progress; r = b.r; e.shootT = 99; if (dodge && !moved && flew > 0.2) { moved = true; aside(0.2, 0); } }
    burst ||= flew > 0 && !b;
    return burst;
  });
  step(3);
  return { still, top, filled, flew, r, hits: took(log, 'spider'), slow: slowed.filter((s) => s.targetId === PLAYER && s.status === 'slow').length, left: B.bells.length, marks: B.marks.filter((m) => m.busy).length };
}
story('words/bell', {
  about: 'bell: a Diving bell spider stands still while a bell of dark gas swells on its back, then throws it in a high arc. A circle fills on the ground until it comes down and bursts there: 2 damage and a slow to anyone inside, nothing to anyone who has left. The Warning goes with it.',
  mire: true,
  setup() { meet('spider', 0, -0.5, 0.04); },
  play() {
    const hit = bell(false), miss = bell(true);
    return ok(hit.hits.join() === '2' && hit.slow === 1 && !miss.hits.length && !miss.slow && [hit, miss].every((b) => b.top > 0.2 && b.filled > 0.9 && b.flew > 0.8 && b.still < 0.2 && !b.left && !b.marks), { hit, miss });
  },
});
story('mire/a-diving-bell-spider-throws-its-bell', {
  about: 'Swimming at your ordinary speed the moment a Diving bell spider throws gets you out of the circle before the bell comes down.',
  mire: true,
  setup() { meet('spider', 0, -0.5, 0.04); },
  play() {
    const e = meet('spider', 0, -0.5, 0.04, { shootT: 0.4 }), { enemies } = G(), log = record('damage_taken'), speed = 0.42; let thrown = false, done = false;
    step(60 * 6, () => { const b = enemies.gasBells.bells[0]; if (b) { thrown = true; e.shootT = 99; aside(speed / 60, 0); } done = thrown && !b; return done; });
    return ok(done && !took(log, 'spider').length, { thrown, done, hits: took(log, 'spider') });
  },
});

story('mire/a-mole-cricket-ploughs', {
  about: "A Mole cricket digs in and lights its lane, then charges down it as the Giant millipede does (the same speed and reach, for 4 damage), throwing up mud and leaving a furrow. It stops nose down in its heap, stuck for longer than the millipede with its armour off. Out of the lane, it goes by. The lane is cut across often enough to lie on the hills it crosses: at no spot near you do they rise 8 cm through it.",
  mire: true,
  setup() { meet('millipede', 0, -0.24, 0.03); },
  play() {
    const go = (dodge) => {
      const e = meet('millipede', 0, -0.24, 0.03, { ballCd: 0.3 }), { enemies } = G(), log = record('damage_taken'); let moved = false, lane = false, sunk = 0, stuck = 0, furrow = 0, dash = 0, armoured = false;
      const real = enemies.plough; enemies.plough = function (x) { const was = x.ploughAt?.x; real.call(this, x); if (x.ploughAt.x !== was) furrow++; };
      try {
        step(60 * 8, () => {
          if (e.state === 'spin') { const M = enemies.chargeMarks.find((m) => m.visible); if (M && !lane) { lane = true; sunk = roughest(M); } if (dodge && !moved && e.stateT < 0.4) { moved = true; aside(-e.dashDir.z * 0.16, e.dashDir.x * 0.16); } }
          if (e.state === 'dash') dash += 1 / 60;
          if (e.state === 'uncurl') { armoured ||= e.armor > 0; stuck += 1 / 60; e.ballCd = 99; }
          return e.state === 'rest';
        });
      } finally { delete enemies.plough; }
      return { moved, lane, sunk, stuck, furrow, dash, armoured, hits: took(log, 'millipede') };
    };
    const hit = go(false), miss = go(true);
    return ok(hit.lane && hit.sunk < 0.08 && hit.hits.includes(5) && miss.moved && !miss.hits.includes(5) && miss.furrow >= 5 && miss.stuck > 0.9 && !miss.armoured && miss.dash > 0.5, { hit, miss });
  },
});

function cage(dodge) {
  const e = meet('ladybug', 0.25, 0, 0.18, { cageCd: 0.3 }), { enemies, player } = G(), log = record('damage_taken');
  let over = 9, warned = false, moved = false, stuck = 0, low = 9, feet = null;
  step(60 * 8, () => {
    if (e.state === 'loom') { warned ||= enemies.cageMarks.some((m) => m.floor.visible); over = Math.hypot(e.pos.x - player.position.x, e.pos.z - player.position.z); if (dodge && e.faceLock && !moved) { moved = true; aside(0.2, 0); } }
    if (e.state === 'stuck') { stuck += 1 / 60; low = Math.min(low, e.pos.y - e.cageAt.y); feet ||= [...e.cageFeet].map((y) => +(y - e.cageAt.y).toFixed(3)); }
    return stuck > 0 && e.state === 'approach';
  });
  return { over, warned, moved, stuck, low, feet, hits: took(log, 'ladybug'), marks: enemies.cageMarks.filter((m) => m.floor.visible).length, free: !e.flyHeld };
}
story('words/cage', {
  about: 'cage: a Phantom crane fly drifts in over your head with its legs opening round you while a ring fills on the ground, then drops and stabs all six feet down round it: 4 damage inside, and it lets go in half a second. Lured away by a Jelly Mould, it catches only who stands in its ring.',
  mire: true,
  setup() { meet('ladybug', 0.25, 0, 0.18); },
  play() {
    const c = cage(false), e = G().enemies.list[0], P = G().player.position, far = V(P.x + 1, P.y, P.z), lured = G().enemies.cage(e, { foot: P, realFoot: far }, { radius: 0.13, dmg: 4 });
    return ok(!lured && c.warned && c.over < 0.06 && c.hits.join() === '4' && c.stuck < 0.6 && !c.marks && c.free, { ...c, lured });
  },
});
story('mire/a-crane-fly-cages-you', {
  about: "Swim out once a Phantom crane fly's ring has locked and it stabs only mud: no damage, and it is stuck there low and still for over a second.",
  mire: true,
  setup() { meet('ladybug', 0.25, 0, 0.18); },
  play() { const c = cage(true); return ok(c.moved && !c.hits.length && c.stuck > 1.2 && c.low < 0.12 && !c.marks && c.free, c); },
});
story('mire/a-crane-fly-is-off-the-ground-until-its-feet-stick', {
  about: "Drumcap's shockwave misses a Phantom crane fly in the air and hits it while its feet are stuck in the mud, and a Mole cricket walking the bog always counts as on the ground.",
  mire: true,
  setup() { meet('ladybug', 0.25, 0, 0.18); },
  play() {
    const e = meet('ladybug', 0.25, 0, 0.18), { enemies, run, player } = G(), log = record('damage_taken');
    const wave = () => { const n = log.length; run.shockwave(player.position.clone(), 1, 0.01, 0xffffff); return log.slice(n).some((d) => d.source === 'shockwave' && d.targetId === e.id); };
    const flying = wave(); let stuck = false;
    step(60 * 6, () => { if (e.state !== 'stuck') return false; stuck = true; return true; });
    const down = stuck && wave();
    const w = meet('millipede', 0.4, 0.2, 0); let air = 0;
    step(30); step(180, () => { if (!w.airborne && enemies.inAir(w)) air++; });
    return ok(!flying && down && air === 0, { flying, stuck, down, air });
  },
});
story('mire/a-crane-fly-fades-but-never-its-streaks', {
  about: "A drifting Phantom crane fly's own colours darken and come back, the mark that says which corruption it wears stays in them, and it is whole when it means to stab you.",
  mire: true,
  setup() { meet('ladybug', 0.4, 0.4, 0.2, { cageCd: 99 }); },
  play() {
    const e = meet('ladybug', 0.4, 0.4, 0.2, { cageCd: 99 }), tint = e.model.value.tint, frac = () => (tint.r * 256) % 1, first = frac(), look = []; let kept = true;
    step(60 * 9, () => { look.push(tint.g); if (Math.abs(frac() - first) > 0.01) kept = false; return false; });
    const lo = Math.min(...look), hi = Math.max(...look);
    e.cageCd = 0; const P = G().player.position; e.pos.set(P.x + 0.1, P.y + 0.2, P.z); let full = 0;
    step(60 * 3, () => { if (e.state === 'loom' && e.loomK > 0.6) full = tint.g; return e.state === 'stab'; });
    return ok(kept && lo < hi * 0.45 && full > hi * 0.95, { kept, first, lo, hi, full });
  },
});
