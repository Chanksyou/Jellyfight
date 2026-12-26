// Stories: the hush, how the Sourmere's night ends (src/mire-hush.js), played on bog number 7. Shared helpers are in ./kit.js; src/stories.js imports this file in order.
import { G, fresh, ok, record, spawn, step, story, tp } from './kit.js';
import { PLAYER } from '../events.js';
import { PLAY } from '../jungle-land.js';
import { FOOT, HERS } from '../mire-hush.js';

const mire = () => G().APT.jungle, r3 = (v) => +v.toFixed(3), out = (P) => Math.hypot(P.x, P.z);
const stand = (x, z, yaw = 0) => { tp(x, mire().land.at(x, z) + 0.01, z, yaw); step(2); };
// the clock runs out with the jelly at (x, z); each frame till the fight begins is handed to `see`. Returns how long that took (s)
const arrive = (x, z, see = () => {}, dt = 1 / 60) => {
  const { run, GAME } = G(); stand(x, z); run.t = run.duration - 0.001; let n = 0;
  GAME.step(1 / 60); see(0); while (run.phase === 'intro' && n * dt < 6) { n++; GAME.step(dt); see(n * dt); }
  return n * dt;
};

story('mire/underbell-arrives', {
  about: 'The night ends in the Underbell\'s fight: at the night\'s end there is no toast and no fade, the jelly is carried to the foot of her in view the whole way, and stands there facing her as the fight begins: no jump of the jelly or of the camera.',
  mire: true,
  setup() { fresh({ elites: false }); },
  play() {
    const { run, player, tpc } = G(), toasts = record('toast'), P = player.position, was = { p: P.clone(), c: tpc.camera.position.clone() };
    let jump = 0, cut = 0, fade = 0, first = true;
    const secs = arrive(1.6, -2.1, () => { if (!first) { jump = Math.max(jump, P.distanceTo(was.p)); cut = Math.max(cut, tpc.camera.position.distanceTo(was.c)); } first = false; was.p.copy(P); was.c.copy(tpc.camera.position); fade = Math.max(fade, +run.fade.style.opacity || 0); });
    const at = r3(out(P)), looks = Math.cos(player.facing - Math.atan2(-P.x, -P.z)), yaw = Math.cos(tpc.yaw - Math.atan2(P.x, P.z)), bell = mire().bell;
    return ok(run.phase === 'boss' && run.boss?.kind === 'underbell' && run.stage.boss.name === 'The Underbell' && secs > 3 && secs < 3.6 && Math.abs(at - FOOT) < 0.01 && looks > 0.99 && yaw > 0.97 && jump < 0.09 && cut < 0.12 && fade === 0 && !toasts.length && !bell.body.visible && !bell.solid.visible,
      { phase: run.phase, boss: run.boss?.kind, secs: r3(secs), at, looks: r3(looks), yaw: r3(yaw), jump: r3(jump), cut: r3(cut), fade, toasts: toasts.length });
  },
});

story('mire/hush-carries-you-from-anywhere', {
  about: 'From the far corner, a high ground, the middle of a pool, close by and on her very bell, the ride takes the same time and ends at the foot of her; it is never under the ground, never inside a dead tree, a plant that bites or her bell, and never quicker than 4 m/s.',
  mire: true,
  setup() { fresh({ elites: false, bubbles: false, lash: false }); },
  play() {
    const { player } = G(), M = mire(), L = M.land, P = player.position, home = L.home, things = [...M.snags.map((s) => ({ x: s.x, z: s.z, r: s.thick })), ...Object.values(M.beds).flat().map((b) => ({ x: b.x, z: b.z, r: b.r * 0.6 }))];
    const top = L.tops[0], sour = L.sours[0], rides = [[-home.sx * (PLAY - 0.15), -home.sz * (PLAY - 0.15)], [top.x, top.z], [sour.x, sour.z], [0.7, -0.35], [0.2, 0.1], [M.start.x, M.start.z]].map(([x, z]) => {
      fresh({ elites: false, bubbles: false, lash: false }); let under = 0, inside = 0, quick = 0, bell = 0, far = out({ x, z }) > 0.5; const was = P.clone(); let n = 0;
      const secs = arrive(x, z, () => { if (n++) quick = Math.max(quick, P.distanceTo(was) * 60); was.copy(P); under = Math.max(under, L.at(P.x, P.z) - P.y); for (const o of things) if (n > 40 && Math.hypot(o.x - P.x, o.z - P.z) < o.r) inside++; if (far && out(P) < 0.45) bell++; });
      return { from: [r3(x), r3(z)], secs: r3(secs), at: r3(out(P)), under: r3(under), inside, bell, quick: r3(quick) };
    });
    return ok(rides.every((r) => Math.abs(r.secs - rides[0].secs) < 0.02 && Math.abs(r.at - FOOT) < 0.01 && r.under < 0.003 && !r.inside && !r.bell && r.quick < 4), { rides });
  },
});

story('mire/hush-is-the-same-at-any-frame-rate', {
  about: 'At 30 steps a second the ride goes the same way in the same time as at 60.',
  mire: true,
  setup() { fresh({ elites: false, bubbles: false, lash: false }); },
  play() {
    const { player } = G(), [a, b] = [1 / 60, 1 / 30].map((dt) => { fresh({ elites: false, bubbles: false, lash: false }); const at = []; const secs = arrive(-2.4, 1.1, (t) => { if (Math.abs(t * 10 - Math.round(t * 10)) < 1e-6) at.push(player.position.toArray()); }, dt); return { secs, at }; });
    const n = Math.min(a.at.length, b.at.length), off = Math.max(...a.at.slice(0, n).map((p, i) => Math.hypot(...p.map((v, k) => v - b.at[i][k]))));
    return ok(n > 30 && Math.abs(a.secs - b.secs) < 0.04 && off < 0.04, { secs: [r3(a.secs), r3(b.secs)], compared: n, off: r3(off) });
  },
});

story('mire/hush-drains-the-bog', {
  about: 'She drinks every pool, sour and clean, before the ride is over, and they stay dry through the fight: nobody wades and nothing burns. Refilled, the water is back where it was, clean everywhere.',
  mire: true,
  setup() { fresh({ elites: false, bubbles: false }); },
  play() {
    const { run, player } = G(), M = mire(), L = M.land, pools = []; for (let x = -3.4; x < 3.4; x += 0.17) for (let z = -3.4; z < 3.4; z += 0.17) if (L.at(x, z) < -0.012) pools.push([x, z]);
    step(3); const count = (f) => pools.filter(([x, z]) => f(x, z)).length, now = () => ({ wet: count((x, z) => M.deep(x, z) > 0), wades: count((x, z) => run.stage.wading({ x, y: L.at(x, z), z })), sour: count((x, z) => M.sour(x, z) > 0) });
    const before = now(); let half = 0;
    arrive(1.9, 1.7, (t) => { if (t > 1.2 && !half) half = now().wet; });
    const after = now(), burns = record('damage_taken'), s = L.sours[0]; stand(s.x, s.z); step(90); const sour = () => burns.filter((h) => h.targetId === PLAYER && /sour/i.test(String(h.source))).length, burnt = sour(), still = now().wet, sound = M.hears(player.position).sour;
    M.refill(1); const back = now();
    return ok(before.wet > pools.length * 0.9 && before.sour > 20 && half < before.wet && half > 0 && !after.wet && !after.wades && !after.sour && !still && !burnt && sound === 0 && back.wet >= before.wet * 0.97 && back.wades > before.wades && !back.sour, { pools: pools.length, before, half, after, still, burnt, sound, back });
  },
});

story('mire/hush-puts-everything-to-sleep', {
  about: 'At the night\'s end bugs and Elites fall asleep where they are: walkers and fliers lie still on the ground and hurt nobody, even ones the jelly lies among, the ground takes them, none is left near the middle when the fight begins, and nothing but her can be aimed at.',
  mire: true,
  setup() { fresh({ hurt: true }); },
  play() {
    const { run, enemies } = G(), M = mire(), L = M.land, hits = record('damage_taken'), kills = record('enemy_killed');
    stand(1.3, 1.3); const bugs = [], kinds = [...new Set(G().CONTENT?.waves.bugs.filter((b) => b.act === 2).map((b) => b.id) || ['wasp', 'spider'])].slice(0, 6);
    kinds.forEach((k, i) => { for (const [x, z] of [[1.3 + 0.1 * Math.cos(i * 2), 1.3 + 0.1 * Math.sin(i * 2)], [0.9 * Math.cos(i), 0.9 * Math.sin(i)]]) bugs.push(spawn(k, { x, y: L.at(x, z) + 0.06, z })); });
    step(20); const elites = run.elites.list.map((e) => e.base.clone()), mine = () => hits.filter((h) => h.targetId === PLAYER).length; let moved = 0, high = 0, near = 0;
    run.t = run.duration - 0.001; step(1); const lay = bugs.filter((e) => !e.dead).map((e) => ({ e, x: e.pos.x, z: e.pos.z })), hp = run.health, took = mine();
    step(75); for (const { e, x, z } of lay) if (!e.dead) { moved = Math.max(moved, Math.hypot(e.pos.x - x, e.pos.z - z)); high = Math.max(high, (e.pos.y - L.at(e.pos.x, e.pos.z)) / e.r); }
    step(300, () => { if (run.phase === 'boss') return true; near = enemies.list.filter((e) => !e.dead && !e.proxy && Math.hypot(e.pos.x, e.pos.z) < 1.8).length; });
    const left = enemies.list.filter((e) => !e.dead), hurt = mine() - took, slid = Math.max(0, ...run.elites.list.map((e, i) => Math.hypot(e.base.x - elites[i].x, e.base.z - elites[i].z)));
    return ok(run.phase === 'boss' && lay.length >= 4 && moved < 0.002 && high < 1.6 && near === 0 && left.every((e) => e.boss || e.proxy) && hurt === 0 && run.health >= hp && !kills.length && run.elites.list.length === 3 && slid < 0.4, { kinds, lay: lay.length, moved: r3(moved), high: r3(high), near, left: left.length, hurt, kills: kills.length, slid: r3(slid) });
  },
});

story('mire/hush-is-silent', {
  about: 'At the night\'s end the bog\'s own sound and the music both go, in well under a second, and stay gone for the whole ride; both are back as the fight begins. The toads and the rest of the small animals have gone to ground.',
  mire: true,
  setup() { fresh({ elites: false }); },
  play() {
    const { run } = G(), M = mire(); step(20); const on = { music: !!run.musicState().song, air: !run.ambienceState().off }; let loud = 0, n = 0, slow = 0;
    arrive(1.2, 1.9, () => { if (run.phase !== 'intro') return; n++; const m = run.musicState(), a = run.ambienceState(); if (m.song || !a.off || !a.hush) loud++; slow = Math.max(slow, m.fade); });
    const m = run.musicState(), a = run.ambienceState();
    return ok(on.music && on.air && n > 180 && !loud && slow <= 0.8 && m.song && !a.off && !a.hush && M.hush.on, { on, frames: n, loud, slow, song: m.song });
  },
});

story('mire/her-ground-clears', {
  about: 'As the ride ends the ground round her is bare: `uHer` grows to its whole width in the last second and not before; it is one number the plants, the leaves, her roots and the ground all read.',
  mire: true,
  setup() { fresh({ elites: false }); },
  play() {
    const M = mire(), U = M.uniforms, seen = []; arrive(2.2, 0.4, (t) => seen.push([t, U.uHer.value]));
    const early = seen.filter(([t]) => t < 2.25).every(([, v]) => v === 0), grows = seen.every(([, v], i) => !i || v >= seen[i - 1][1]), blind = M.meadow.kinds.map((K) => K.mesh.material).filter((m) => m.uniforms.uHer !== U.uHer || !m.vertexShader.includes('uHer')).length;
    return ok(early && grows && U.uHer.value === HERS && !blind, { early, grows, her: U.uHer.value, blind });
  },
});

story('mire/a-new-night-puts-the-bog-back', {
  about: 'After a fight, or one given up halfway through the ride, a new run has the water, the sour pools and their gas, the plants on her ground, the Underbell lying where she did and solid, and the wind of her breaths as they were.',
  mire: true,
  setup() { fresh({ elites: false }); },
  play() {
    const { run } = G(), M = mire(), U = M.uniforms, s = M.land.sours[0], seen = [];
    for (const until of [2.4, 9]) {
      stand(1.5, 1.5); run.t = run.duration - 0.001; step(Math.round(until * 60), () => run.phase === 'boss' && run.boss); const dry = M.deep(s.x, s.z) <= 0;
      fresh({ elites: false }); stand(1.5, 1.5); step(5);
      seen.push({ dry, wet: M.deep(s.x, s.z) > 0, sour: M.sour(s.x, s.z) > 0.9, gas: s.gas > 0.2, fall: U.uFall.value.toArray().every((v) => v === 0), her: U.uHer.value, there: M.bell.body.visible && M.bell.solid.visible && M.bell.glass.geometry.drawRange.count === Infinity && !M.bell.drink, sigh: !M.sigh.held && M.sigh.now.y === 0, asleep: !!run.enemies.asleep || !!run.elites.asleep, stream: M.hush.stream.visible, lean: M.hush.lean, woke: !!M.her?.holder?.visible });
    }
    return ok(seen.every((v) => v.dry && v.wet && v.sour && v.gas && v.fall && v.her === 0 && v.there && v.sigh && !v.asleep && !v.stream && v.lean === 0 && !v.woke), { seen });
  },
});

story('mire/her-breaths-quicken-in-the-last-minute', {
  about: 'In the last minute of the night her deep breaths come one after another, and stronger, and what lights there are lean to her; before it they are as ever.',
  mire: true,
  setup() { fresh({ elites: false, bubbles: false }); },
  play() {
    const { run } = G(), M = mire(), S = M.sigh, many = (left) => { S.still(); S.wait = S.every; const was = S.count; let strong = 0; for (let i = 0; i < 30; i++) { run.t = run.duration - left; step(60); strong = Math.max(strong, S.now.y); } return { breaths: S.count - was, strong: r3(strong), lean: r3(M.hush.lean) }; };
    stand(1.4, 1.4); const early = many(150), late = many(8);
    return ok(early.breaths <= 1 && early.lean === 0 && late.breaths >= 3 && late.strong > early.strong && late.lean === 1 && run.phase === 'explore', { early, late });
  },
});
