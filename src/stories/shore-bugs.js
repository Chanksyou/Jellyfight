// Stories: the Paleshore's own bugs (src/shore-bugs.js, content/worlds/wild.kdl bug … in="shore"), played on shore number 7. Shared helpers are in ./kit.js; src/stories.js imports this file in order.
import { G, V, fresh, ok, record, step, story, tp } from './kit.js';
import { PLAYER } from '../events.js';
import { compileEnemies } from '../content.js';
import { parse } from '../kdl.js';
import { LOOK } from '../look.js';
import { NEST } from '../critters.js';

const shore = () => G().APT.jungle;
// a dry, nearly level spot with nothing standing within half a metre, the same every time
let spot = null;
function dry() {
  if (spot) return spot;
  const L = shore().land, { world } = G(), all = [];
  for (let x = -2.4; x <= 2.4; x += 0.15) for (let z = -2.4; z <= 2.4; z += 0.15) {
    let lo = 9, hi = -9, wet = false;
    for (let i = 0; i < 25; i++) { const a = x + (i % 5 - 2) * 0.17, b = z + (Math.floor(i / 5) - 2) * 0.17, y = L.at(a, b); lo = Math.min(lo, y); hi = Math.max(hi, y); wet ||= L.water(a, b) > 0; }
    if (!wet) all.push({ x, z, rough: hi - lo });
  }
  const open = (s) => { world.focus(V(s.x, L.at(s.x, s.z), s.z), 1); for (let i = 0; i < 48; i++) { const a = i / 24 * Math.PI, up = i < 24 ? 0.05 : 0.2; if (world.cast(V(s.x, L.at(s.x, s.z) + up + s.rough, s.z), V(Math.cos(a), 0, Math.sin(a)), 0.5)) return false; } return true; };
  return (spot = all.sort((a, b) => a.rough - b.rough).find(open));
}
// you on that spot and one of the bugs beside you, a moment from its attack
function meet(id, dx, dz, up, over = {}) {
  fresh({ hurt: true, elites: false, bubbles: false, lash: false });
  const L = shore().land, d = dry(); tp(d.x, L.at(d.x, d.z) + 0.01, d.z, 0); step(2);
  const e = G().enemies.spawn(id, V(d.x + dx, L.at(d.x + dx, d.z + dz) + up, d.z + dz)); step(1);
  return Object.assign(e, over);
}
const aside = (dx, dz) => { const P = G().player.position, x = P.x + dx, z = P.z + dz; tp(x, shore().land.at(x, z) + 0.01, z); };
const took = (log, id) => log.filter((d) => d.targetId === PLAYER && d.source === id).map((d) => d.amount);

const NATIVE = { dragonfly: ['Bee fly', 'beefly'], mantis: ['Camel spider', 'camelspider'], worm: ['Salt worm', 'saltworm'], beetle: ['Bombardier beetle', 'bombardier'], nest: ["Potter wasps' pots", 'pots'], wasp: ['Potter wasp', 'potterwasp'], roach: ['Shore earwig', 'earwig'] };
story('shore/its-own-bugs', {
  about: "The Paleshore has its own bugs: a Bee fly, a Camel spider and the Salt worm in it, a Bombardier beetle, Potter wasps and their pots, and in the Stillclaw's swarm a Shore earwig. Each has its own body and name, and the Health, size, touch damage and XP of the apartment's bug whose place it takes. The pots are no bigger than the nest they stand in for, so they hang where it did.",
  shore: true,
  setup() { meet('dragonfly', 0.6, 0.6, 0.1); },
  async play() {
    const { enemies, GAME, run } = G(), bad = [], says = {};
    const file = compileEnemies(parse(await (await fetch('/content/enemies.kdl')).text(), 'content/enemies.kdl'));
    enemies.clear();
    for (const [id, [name, model]] of Object.entries(NATIVE)) {
      const e = meet(id, 0.5, 0.5, 0.05), T = e.T, was = file[id];
      if (T.name !== name || T.model !== model || enemies.looks[model] === enemies.looks[id]) bad.push(`${id}: ${T.name}, ${T.model}`);
      for (const k of ['hp', 'dmg', 'xp', 'fly']) if (T[k] !== was[k]) bad.push(`${id} ${k}: ${T[k]}, was ${was[k]}`);
      if (Math.abs(T.r / was.r - LOOK.num('jungle-corrupt-size', 1)) > 0.001) bad.push(`${id} r: ${T.r}`);
      if (run.sourceName(id) !== name) bad.push(`${id}: named ${run.sourceName(id)}`);
      says[id] = T.vocabulary.at(-1);
    }
    const lo = V(9, 9, 9), hi = V(-9, -9, -9), at = V(0, 0, 0), pots = enemies.looks.pots().body; pots.updateMatrixWorld(true);
    pots.traverse((o) => { const p = o.geometry?.attributes.position; if (p) for (let i = 0; i < p.count; i++) { at.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld); lo.min(at); hi.max(at); } });
    const tall = Math.max(hi.y, -lo.y) / (NEST.height / 2), back = -lo.z / NEST.width; if (tall > 1.12 || back > 1.25) bad.push(`pots: ${tall} tall, ${back} back`);
    step(30); enemies.clear(); GAME.render();   // (rendered, so no later story counts these bugs in its draws)
    return ok(!bad.length, { bad, says, tall, back });
  },
});

// a bee fly throws one egg at you standing still; act(egg, s since the throw) may move you
function egg(act = null) {
  const e = meet('dragonfly', 0.45, 0, 0.12, { skipCd: 0.3 }), { enemies, player } = G(), K = enemies.skipEggs, log = record('damage_taken');
  const seen = { held: 0, marks: 0, order: true, top: 0, spots: [], legs: 0, flew: 0 }; let done = false, was = null;
  step(60 * 8, () => {
    if (e.state === 'wind') { was ||= e.pos.clone(); seen.held = Math.max(seen.held, e.pos.distanceTo(was)); }
    const E = K.eggs[0];
    if (E) {
      e.skipCd = 99; seen.flew += 1 / 60; seen.legs = Math.max(seen.legs, E.leg + 1);
      if (!seen.spots.length) { seen.spots = E.at.slice(1).map((s) => +Math.hypot(s.x - player.position.x, s.z - player.position.z).toFixed(3)); seen.marks = E.mark.spots.filter((s) => s.floor.visible && s.floor.parent).length; }
      const p = E.mark.spots.map((s) => s.floor.material.progress); seen.order &&= p[0] >= p[1] && p[1] >= p[2];
      if (E.leg) seen.top = Math.max(seen.top, E.m.position.y - Math.min(E.at[E.leg].y, E.at[E.leg + 1].y));
      act?.(E, seen.flew);
    }
    done = seen.flew > 0 && !E; return done;
  });
  step(3);
  return { ...seen, done, hits: took(log, 'dragonfly'), left: K.eggs.length, busy: K.marks.filter((m) => m.busy).length };
}
story('words/skip', {
  about: 'skip: a Bee fly hangs still while an egg swells at the end of its tail, then flicks it at the ground. It comes down three times in a line, the middle one where you were, each place marked from the throw on and filling in turn. Stand there and it hurts you once, for 3; step to the side and it skips past. The Warnings go with it.',
  shore: true,
  setup() { meet('dragonfly', 0.45, 0, 0.12); },
  play() {
    const hit = egg(), miss = egg((E, s) => { if (s < 0.02) aside(0, 0.16); });
    return ok(hit.hits.join() === '3' && !miss.hits.length && miss.legs === 3 && [hit, miss].every((x) => x.done && x.held < 0.05 && x.marks === 3 && x.order && x.spots[1] < 0.06 && x.top < 0.1 && !x.left && !x.busy), { hit, miss });
  },
});
story('shore/a-bee-flys-egg-is-outswum', {
  about: "Swimming across its line at your ordinary speed from the moment a Bee fly throws gets you clear of its egg, wherever it is thrown from.",
  shore: true,
  setup() { meet('dragonfly', 0.45, 0, 0.12); },
  play() {
    const out = egg((E) => { const a = E.at[0], b = E.at[3], n = Math.hypot(b.x - a.x, b.z - a.z), s = 0.42 / 60; aside(-(b.z - a.z) / n * s, (b.x - a.x) / n * s); });
    return ok(out.done && !out.hits.length, out);
  },
});

function boil(dodge) {
  const e = meet('beetle', 0, -0.42, 0.02, { shotCd: 0.2 }), { enemies, player } = G(), B = enemies.boilShots, log = record('damage_taken'), shoved = record('knockback');
  let back = 9, warned = 0, moved = false, flew = 0, balls = 0, gap = 9, lock = 0, face = 9, done = false, heard = 0;
  const from = V(0, 0, 0), real = enemies.boilTail;
  step(60 * 9, () => {
    const to = player.position;
    if (e.state === 'charge') {
      warned = Math.max(warned, e.boilMark?.floor.material.progress || 0); balls = Math.max(balls, enemies.heldOrbs.length);
      if (e.aimLocked) { lock += 1 / 60; if (dodge && !moved) { moved = true; aside(0.4, 0); } else if (!dodge) back = Math.cos(e.root.rotation.y - Math.atan2(to.x - e.pos.x, to.z - e.pos.z)); }
    }
    const S = B.shots[0]; if (S) { e.shotCd = 99; if (!flew) gap = real(e, from).distanceTo(S.from); flew += 1 / 60; }
    if (flew && !S) { heard++; if (e.state === 'approach') face = Math.cos(e.root.rotation.y - Math.atan2(to.x - e.pos.x, to.z - e.pos.z)); done = e.state === 'approach'; }
    return done;
  });
  return { back, warned, moved, flew, balls, gap, lock, face, done, hits: took(log, 'beetle'), shoved: shoved.filter((k) => k.targetId === PLAYER).length, left: B.shots.length, busy: B.marks.filter((m) => m.busy).length };
}
story('shore/a-bombardier-turns-its-back', {
  about: "A Bombardier beetle turns its back on you and heats a shot in its tail while a line and a circle fill on the ground, then fires it down that line: 5 damage and a shove where it bursts. Leave the circle once it has locked and it misses. Then it comes round to look at you again.",
  shore: true,
  setup() { meet('beetle', 0, -0.42, 0.02); },
  play() {
    const hit = boil(false), miss = boil(true);
    return ok(hit.back < -0.95 && hit.hits.join() === '5' && hit.shoved && miss.moved && !miss.hits.length && [hit, miss].every((b) => b.done && b.warned > 0.95 && b.lock > 0.9 && b.flew > 0.1 && !b.balls && b.gap < 0.03 && !b.left && !b.busy) && hit.face > 0.9, { hit, miss });
  },
});
story('shore/a-bombardier-stopped-takes-its-warning-with-it', {
  about: 'Freeze or kill a Bombardier beetle while its shot heats and nothing is fired, and its Warning is gone.',
  shore: true,
  setup() { meet('beetle', 0, -0.42, 0.02); },
  play() {
    const go = (how) => { const e = meet('beetle', 0, -0.42, 0.02, { shotCd: 0.2 }), B = G().enemies.boilShots; step(60 * 4, () => e.state === 'charge' && e.ballK > 0.4); const was = B.marks.filter((m) => m.busy).length; how(e); step(5); return { was, now: B.marks.filter((m) => m.busy).length, shots: B.shots.length }; };
    const frozen = go((e) => { e.freezeT = 2; }), killed = go((e) => G().enemies.kill(e));
    return ok([frozen, killed].every((x) => x.was === 1 && !x.now && !x.shots), { frozen, killed });
  },
});

story('shore/a-camel-spider-bites', {
  about: "A Camel spider rears with its jaws wide while the wedge it will bite fills on the ground, then lunges: 4 damage inside the wedge, nothing outside it. Killed, it lies on its back and a Salt worm comes out of it.",
  shore: true,
  setup() { meet('mantis', 0, -0.2, 0.02); },
  play() {
    const go = (dodge) => {
      const e = meet('mantis', 0, -0.2, 0.02, { swatCd: 0.2 }), { enemies } = G(), log = record('damage_taken'); let mark = 0, moved = false, wide = 0;
      const jaw = e.root.getObjectByName('jaw');
      step(60 * 6, () => { if (e.state === 'windup') { const M = enemies.swatMarks.find((m) => m.floor.visible); mark = Math.max(mark, M ? M.floor.material.progress : 0); wide = Math.max(wide, jaw.rotation.x); if (dodge && !moved && e.stateT < 0.2) { moved = true; aside(0, 0.2); } } return e.state === 'rest'; });
      const hits = took(log, 'mantis').filter((d) => d === 4).length, shut = jaw.rotation.x; step(2);
      return { e, mark, moved, wide, shut, hits, left: enemies.swatMarks.filter((m) => m.floor.visible).length };
    };
    const { e: _, ...miss } = go(true), { e, ...hit } = go(false); G().enemies.kill(e); step(4); const worm = G().enemies.list.find((x) => x.type === 'worm' && !x.dead);
    return ok(hit.hits === 1 && miss.moved && !miss.hits && [hit, miss].every((x) => x.mark > 0.85 && x.wide > 0.7 && x.shut < 0.2 && !x.left) && worm?.T.name === 'Salt worm', { hit, miss, worm: worm?.T.name });
  },
});

story('shore/an-earwig-throws-its-tongs-over', {
  about: "Close to you a Shore earwig's tail comes up over its back with the tongs open; its touch landing throws them down past its head, and they are back behind it once it is off you.",
  shore: true,
  setup() { meet('roach', 0, -0.3, 0.02); },
  play() {
    const e = meet('roach', 0, -0.3, 0.02), log = record('damage_taken'), at = V(0, 0, 0), tip = () => { e.root.updateMatrixWorld(true); const a = e.root.rotation.y; e.root.getObjectByName('tongs').getWorldPosition(at).sub(e.pos); return (at.x * Math.sin(a) + at.z * Math.cos(a)) / e.r; };
    let far = 0, near = -9, up = -9; step(60 * 6, () => { const k = tip(); far = Math.min(far, k); if (e.atk.phase === 'build') up = Math.max(up, k); if (e.atk.phase === 'swing') near = Math.max(near, k); return took(log, 'roach').length > 0 && e.atk.phase === 'recoil'; });
    return ok(far < -1 && up > far + 0.6 && near > 0 && took(log, 'roach')[0] === 1, { far, up, near, hits: took(log, 'roach') });
  },
});

story('shore/an-egg-or-a-boiling-shot-stopped-short-is-marked-there', {
  about: "On broken ground, with crests and crystals between you and them, a Bee fly's egg and a Bombardier beetle's shot go off only where a circle was drawn.",
  shore: true,
  setup() { meet('beetle', 0, -0.42, 0.02); },
  play() {
    fresh({ hurt: true, elites: false, bubbles: false, lash: false });
    const L = shore().land, { enemies, player, world } = G(), K = enemies.skipEggs, B = enemies.boilShots, touch = K.touch, burst = B.burst;
    const n = { eggs: 0, short: 0, boils: 0, cut: 0, off: 0 };
    K.touch = function (E, at, ...r) { if (!E.mark.spots.some((s) => s.floor.visible && Math.hypot(s.floor.position.x - at.x, s.floor.position.y - 0.003 - at.y, s.floor.position.z - at.z) < 0.003)) n.off++; return touch.call(this, E, at, ...r); };
    B.burst = function (S, at, direct, ...r) { const m = S.mark.floor.position; if (!direct && Math.hypot(m.x - at.x, m.z - at.z) > 0.003) n.off++; return burst.call(this, S, at, direct, ...r); };
    try {
      for (let i = 0; i < 40; i++) {
        const a = i * 2.4, x = Math.cos(a) * (0.6 + i * 0.045), z = Math.sin(a) * (0.6 + i * 0.045), bx = x + Math.cos(i) * 0.42, bz = z + Math.sin(i) * 0.42;
        enemies.clear(); tp(x, L.at(x, z) + 0.01, z); world.focus(player.position, 1);
        const fly = enemies.spawn('dragonfly', V(bx, L.at(bx, bz) + 0.12, bz)), beetle = enemies.spawn('beetle', V(bx, L.at(bx, bz) + 0.02, bz)); step(1);
        const c = { foot: player.position.clone() }; fly.whirlAt = c.foot.clone();
        enemies.skipEgg(fly, c, { gap: 0.2, speed: 0.5, hop: 0.05, radius: 0.08, dmg: 3 }); const E = K.eggs[0]; n.eggs++; if (E.ends.length < 3) n.short++;
        const P = { blast: 0.3, size: 0.05, speed: 1.2, dmg: 5, knock: 0.5 }; enemies.boilAim(beetle, c, P); if (Math.hypot(beetle.boilAt.x - x, beetle.boilAt.z - z) > 0.05) n.cut++;
        beetle.boilMark = B.mark(beetle); B.place(beetle.boilMark, beetle.pos, beetle.boilAt, beetle.boilR, beetle.boilWide, 1, 1, beetle.boilFloor); beetle.state = 'charge'; enemies.boilShot(beetle, P); beetle.state = 'rest'; beetle.shotCd = fly.skipCd = 99; n.boils++;
        step(120, () => !K.eggs.length && !B.shots.length);
      }
    } finally { delete K.touch; delete B.burst; }
    return ok(!n.off && n.short > 0 && n.cut > 0, n);
  },
});
