// Stories: how the Stillclaw's night ends, how it gets up, and how it ends itself (src/stillclaw-rise.js, -ride, -pan, -end), on shore number 7. Shared helpers are in ./kit.js; src/stories.js imports this file in order.
import * as THREE from 'three';
import { G, V, fresh, ok, stillFight, story, tp } from './kit.js';
import { sfx } from '../sfx.js';

const scStory = (name, about, play, more = {}) => story('shore/stillclaw-' + name, { about, shore: true, setup() {}, play, ...more });
const { hypot, abs, max, min } = Math, round = (o) => JSON.parse(JSON.stringify(o, (k, v) => (typeof v === 'number' ? +v.toFixed(3) : v)));
const shoreOf = () => G().APT.jungle;
// a night just begun, `s` seconds before its end, the jelly at (x, z)
function eve(s = 0.001, x, z, up = 0.01) { fresh({ bubbles: false, lash: false, elites: false }); const { run } = G(), S = shoreOf(); if (x !== undefined) tp(x, max(S.land.at(x, z), 0) + up, z); G().GAME.step(1 / 60); run.t = run.duration - s; return { run, S, R: S.rise, P: G().player.position }; }
const run_ = (secs, fps, each) => { for (let i = 0, n = Math.round(secs * fps); i < n; i++) { G().GAME.step(1 / fps); if (each?.(i / fps) === true) return i / fps; } return secs; };

scStory('last-minute', 'In the night\'s last minute the hill breathes shorter and shorter, and the Rosewades are up and away before it is over.', () => {
  const { S, R, run } = eve(75), breaths = [], fled = [], birds = R.birds?.birds || [], stir = R.stir.bind(R); let early = 0; R.stir = (k) => { breaths.push(run.t); stir(k); };
  run_(12, 20, () => { if (R.near > 0 && run.t < run.duration - 60.1) early++; }); run_(62, 20, () => { fled.push(birds.filter((a) => a.mode === 'fly' && hypot(a.x, a.z) > 6).length); }); delete R.stir;
  const gaps = breaths.slice(1).map((t, i) => t - breaths[i]), shorter = gaps.every((g, i) => !i || g < gaps[i - 1] + 0.1);
  return ok(!early && breaths.length > 8 && shorter && gaps.at(-1) < 0.35 * gaps[0] && birds.length > 0 && fled.at(-1) === birds.length && S.rise.breath > 0, { early, gaps: round(gaps), birds: birds.length, fled: fled.at(-1) });
});

scStory('slides-you-in', 'At 5:00 the plates slide the jelly into the pan from wherever it stands: every part of the shore, at 24, 30 and 60 frames a second alike, never through what is solid, never faster than a fall.', () => {
  const { S, R } = eve(100), { land } = S, { ride } = R, { player } = G(), p = V(0, 0, 0), bad = []; ride.ways(); let n = 0;
  const N = 72, C = 7.2 / N, sq = (x, z) => Math.floor((z + 3.6) / C) * N + Math.floor((x + 3.6) / C);
  for (let i = 0; i < 9; i++) for (let j = 0; j < 9; j++) {
    const x = -3.3 + i * 0.825, z = -3.3 + j * 0.825; if (ride.hard[sq(x, z)] || S.taken(x, z, 0.03)) continue; n++; const ends = [];
    for (const f of [24, 30, 60]) {
      p.set(x, land.at(x, z), z); ride.start(p, player); let t = 0, px = x, py = p.y, pz = z, fast = 0, falls = 0, inside = 0; const dt = 1 / f;
      while (t < 3.6) { t += dt; ride.at(p, t, dt, player); fast = max(fast, hypot(p.x - px, p.z - pz) / dt); falls = max(falls, (py - p.y) / dt); if (hypot(p.x, p.z) > 1.5 && hypot(p.x - x, p.z - z) > 0.15 && ride.hard[sq(p.x, p.z)]) inside++; px = p.x; py = p.y; pz = p.z; }
      ends.push([p.x, p.z]); if (abs(hypot(p.x, p.z) - 1) > 0.02 || inside || fast > 2.6 || falls > 3 || !ride.there) bad.push({ x, z, f, r: hypot(p.x, p.z), inside, fast, falls });
    }
    if (ends.some(([a, b]) => hypot(a - ends[2][0], b - ends[2][1]) > 0.02)) bad.push({ x, z, ends });
  }
  return ok(n > 40 && !bad.length, round({ n, bad: bad.slice(0, 6) }));
});

// what of the shore the rise moves
const asItIs = () => {
  const S = shoreOf(), R = S.rise, kin = S.parts.find((p) => p.kin).kin, sum = (a) => { let s = 0; for (let i = 0; i < a.length; i++) s = (s * 31 + Math.round(a[i] * 1e4)) % 1e9; return s; };
  const pic = S.uniforms.uLand.value.image.data, off = S.land.H.reduce((n, y, k) => n + (pic[k * 2] !== THREE.DataUtils.toHalfFloat(y)), 0);
  return { land: sum(S.land.H), picture: sum(pic), wrong: off, ground: sum(S.root.children.filter((m) => m.name === 'jungle ground').flatMap((m) => [...m.geometry.attributes.position.array])), solids: sum(S.solids.filter((m) => m.name !== 'a dead tree').flatMap((m) => [...m.geometry.attributes.position.array])), crawl: sum(S.crawl.over),
    trees: R.wood.trees.map((t) => t.state + t.over.toFixed(3) + t.down + t.post.position.y.toFixed(1)).join(), pan: R.pan.u.value.toArray().join(), hill: R.u.value.y + R.u.value.z, hills: R.hill.map((m) => m.visible).join(), crab: R.crab.holder.visible, kin: sum(kin.map), shells: kin.kin.map((c) => c.x.toFixed(3)).join(), rivers: S.awake.toArray().join(), birds: R.birds.birds.filter((a) => a.mode === 'fly').length };
};
scStory('a-new-night-puts-it-back', 'After the rise, the fight and the ending, a new night has the hill, the trees, the towers, the rivers and all that lives there just as they were; and it can all happen again.', () => {
  fresh({ bubbles: false, lash: false, elites: false }); G().GAME.step(1 / 60); G().GAME.render(); const was = asItIs(), B = stillFight(), mid = asItIs(); B.hp = 0; B.die(); run_(9, 30);
  fresh({ bubbles: false, lash: false, elites: false }); G().GAME.step(1 / 60); G().GAME.render(); const is = asItIs(), off = Object.keys(was).filter((k) => was[k] !== is[k]), moved = Object.keys(was).filter((k) => was[k] !== mid[k]), again = stillFight();
  return ok(!off.length && !was.wrong && !mid.wrong && ['land', 'picture', 'ground', 'solids', 'crawl', 'trees', 'pan', 'crab'].every((k) => moved.includes(k)) && again.kind === 'stillclaw', { wrong: [was.wrong, mid.wrong, is.wrong], off: off.map((k) => [k, was[k], is[k]]), moved });
});

for (const [fps, name, x, z, up] of [[24, 'from-a-high-ground', 2.8, -2.45, 0.01], [30, 'off-its-back', 0.15, 0.35, 0.4]])
  scStory('rises-' + name, `The rise as it is played, ${name.replaceAll('-', ' ')}, at ${fps} frames a second: no cut, the hill gone, the crab up, and the jelly on its feet in the pan before the fight begins.`, () => {
    const { run, S, R, P } = eve(0.001, x, z, up), at = P.clone(); let jump = 0, first = 0, eyes = 0, seen = 0;
    const secs = run_(6, fps, (t) => { jump = max(jump, P.distanceTo(at) * fps); at.copy(P); if (run.phase === 'intro' || R.on) first ||= t; if (!eyes && R.crab.holder.visible && R.crab.want.lids > 0.5) eyes = t; return run.phase === 'boss' && !!run.boss; });
    run_(1, fps, () => { G().GAME.render(); if (R.hill.some((m) => m.visible)) seen++; }); const took = secs - first;
    return ok(run.phase === 'boss' && took > 3 && took < 4 && jump < 3.4 && eyes > first + 2 && !seen && R.crab.holder.visible && hypot(P.x, P.z) < 1.35 && abs(P.y - R.pan.y) < 0.05 && S.solids.every((m) => m.name !== 'a dead tree' || hypot(m.position.x, m.position.z) > 1.35 || m.position.y < -50), round({ took, jump, eyes: eyes - first, seen, at: P.toArray() }));
  });

scStory('ends', 'Beaten, it stops, turns its back and opens; the small crab in it looks round and leaves for the tide; the rivers run, the soldiers\' lights go home but for three that follow it, and the Shellkin find the shell: in that order, and before the night moves on.', () => {
  const heard = [], names = ['stillStop', 'stillSplit', 'stillLift', 'stillSmall', 'stillGo'], kept = names.map((n) => sfx[n]); let B; const T = (n) => heard.find(([k]) => k === n)?.[1] ?? 99;
  B = stillFight(); names.forEach((n) => { sfx[n] = () => heard.push([n, B.st]); }); const R = shoreOf().rise, E = R.end, M = B.model, at = B.at.clone(), t = {}; const { home } = shoreOf().land; let warned = 0, inside = 0, goes = 0, from = null;
  B.hp = 0; B.die(); run_(B.outro / 1000 - 0.1, 30, () => {
    const s = M.small.at, d = hypot(s.x - at.x, s.z - at.z); warned += B.warn.length; if (M.want.lift > 0.99) t.open ||= B.st; if (M.small.show > 0.9) t.shows ||= B.st; const tide = -home.sx * s.x - home.sz * s.z; if (t.shows && d > 0.6) { t.out ||= B.st; from ??= tide; } goes = tide - from; if (t.out && d < 0.52) inside++;
    if (shoreOf().awake.x > 0.99) t.rivers ||= B.st; if (E.kin.some((c) => c.there)) t.kin ||= B.st;
  }); names.forEach((n, i) => { sfx[n] = kept[i]; });
  const s = M.small.at, left = E.lights.filter((l) => l.on), stay = left.filter((l) => l.stay), order = [T('stillStop'), T('stillSplit'), T('stillLift'), t.shows, t.open, t.out, t.rivers, t.kin];
  return ok(order.every((v, i) => v < 99 && (!i || v >= order[i - 1])) && !warned && !inside && T('stillSmall') < t.out && heard.filter(([n]) => n === 'stillGo').length > 15 && stay.length === 3 && left.length < 6 && stay.every((l) => hypot(l.p.x - s.x, l.p.z - s.z) < 0.7)
    && goes > 0.25 && M.holder.visible && hypot(B.at.x - at.x, B.at.z - at.z) < 0.01 && G().run.phase === 'boss', round({ order, t, warned, inside, left: left.length, stay: stay.length, small: s.toArray(), goes, said: heard.filter(([n]) => n === 'stillGo').length, near: stay.map((l) => hypot(l.p.x - s.x, l.p.z - s.z)), phase: G().run.phase }));
});

scStory('every-shader-builds', 'Every shader of the shore, dressed for the pan, and of the fight in it builds: one that does not is only not drawn, and nothing else says so.', () => {
  const { APT, GAME } = G(), broken = () => { GAME.render(); const gl = APT.renderer.getContext(); return APT.renderer.info.programs.filter((p) => !gl.getProgramParameter(p.program, gl.LINK_STATUS)).map((p) => (gl.getAttachedShaders(p.program) || []).map((s) => gl.getShaderInfoLog(s)).join(' ') || 'no link'); };
  fresh({ bubbles: false, lash: false, elites: false }); const shore = broken(), B = stillFight({ part: 3 }); B.worn.warm(); const fight = broken(); return ok(!shore.length && !fight.length, { shore, fight });
});
