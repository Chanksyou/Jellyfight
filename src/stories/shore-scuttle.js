// Stories for the Paleshore's ground life (src/shore-scuttle.js), played on shore number 7 (`shore: true`). Shared helpers are in ./kit.js; src/stories.js imports this file in order.
import { G, V, fresh, ok, record, spawn, step, story, tp } from './kit.js';
import { bus } from '../events.js';

const shore = () => G().APT.jungle, life = () => shore().parts.find((p) => p.scuttle).scuttle, far = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), r2 = (v) => +v.toFixed(2);
const stand = (x, z) => { tp(x, shore().land.at(x, z) + 0.01, z, 0); step(1); };
const setup = () => { fresh({ elites: false, bubbles: false, lash: false }); shore().sleep(); };
const done = (result) => { G().enemies.clear(); shore().sleep(); G().GAME.render(); return result; };
// a big colony with the jelly well off, and no other that could be the nearer one
const colony = (off = 0.95) => { const Z = life(), C = [...Z.colonies].sort((a, b) => b.crabs.length - a.crabs.length)[0]; stand(C.x + (C.x > 0 ? -off : off), C.z); step(60); return C; };
const up = (C) => C.crabs.filter((c) => c.deep < 0.5).length;

story('shore/crabs-run-for-their-holes', {
  about: 'When the jelly walks up to a colony the nearest crabs look up and run for their holes, and the alarm goes on ahead of it; a hard landing sends all near by down at once. They go down their holes: none is gone while it is still up. Then eyes come up, and after them crabs.',
  shore: true,
  setup,
  play() {
    const Z = life(), C = colony(), { player } = G(), P = player.position, L = shore().land, sounds = record('shore_sound'), before = up(C), X = P.x, Z0 = P.z;
    let ahead = 0, touched = 0; step(150, (i) => { const t = (i + 1) / 150; P.x = X + (C.x - X) * t; P.z = Z0 + (C.z - Z0) * t; P.y = L.at(P.x, P.z) + 0.01; player.velocity.set(0, 0, 0); for (const c of C.crabs) { const d = far(c, P); if (c.job === 'run' && d > 0.2) ahead = Math.max(ahead, d); if (c.deep < 0.3 && d < 0.05) touched++; } return false; });
    const near = C.crabs.filter((c) => far(c, P) < 0.16 && c.deep < 0.5 && c.job !== 'run').length, alarms = Z.told.alarms, heard = sounds.some((s) => s.what === 'scuttle-run');
    shore().sleep(); colony(); const some = up(C); bus.emit('land', { pos: V(C.x, L.at(C.x, C.z), C.z), drop: 0.8 }); step(75); const after = up(C); let eyes = 0; const first = step(900, () => { for (const c of C.crabs) if (c.job === 'peep') eyes++; return up(C) > 0.5 * some; });
    return done(ok(before > 5 && ahead > 0.2 && !touched && near === 0 && alarms > 0 && heard && some > 5 && after <= 1 && eyes > 20 && first > 40 && first < 900, { before, ahead: r2(ahead), touched, near, alarms, heard, some, after, eyes, first }));
  },
});

story('shore/crabs-never-pop', {
  about: 'Over a minute beside a colony, a crab in the picture never jumps, and only ever goes from sight down a hole and comes back out of one. None stands in the water.',
  shore: true,
  setup,
  play() {
    // (a crab reaches 0.29 of its width up when drawn together, and sinks by 0.52 of it: from 0.77 of the way down none of it is above the salt)
    const UNDER = 0.77, Z = life(), C = colony(0.6), L = shore().land, view = shore().view, was = new Map(); let jump = 0, gone = 0, wet = 0, seen = 0;
    step(3600, (i) => {
      if (i % 900 === 450) bus.emit('land', { pos: V(C.x, L.at(C.x, C.z), C.z), drop: 0.5 });
      for (const c of Z.crabs) { if (!c.C.live) { was.delete(c); continue; } const w = was.get(c), inside = view.sees(c.x, c.y, c.z); if (inside) seen++; if (w) { if (inside && Math.hypot(w.x - c.x, w.z - c.z) > 0.014 && c.deep < 0.95) jump++; if (inside && w.inside && w.shown && !c.shown && w.deep < UNDER && w.far < 1.75) gone++; w.x = c.x; w.z = c.z; w.deep = c.deep; w.shown = c.shown; w.inside = inside; w.far = c.shown ? G().tpc.camera.position.distanceTo(V(c.x, c.y, c.z)) : 9; } else was.set(c, { x: c.x, z: c.z, deep: c.deep, shown: c.shown, inside, far: 9 }); if (L.shore(c.x, c.z) < 0) wet++; }
      return false;
    });
    return done(ok(jump === 0 && gone === 0 && wet === 0 && seen > 3600, { jump, gone, wet, seen }));
  },
});

story('shore/crabs-keep-busy-together', {
  about: 'Left alone, a colony feeds, tidies its holes, waves together and quarrels, and now and then a band of them marches to another ground and finds holes there.',
  shore: true,
  setup,
  play() {
    const Z = life(); colony(); const all = Z.crabs.length, kinds = new Set(); let most = 0; step(60 * 50, () => { for (const C of Z.live_) for (const c of C.crabs) kinds.add(c.job); most = Math.max(most, Z.crabs.filter((c) => c.waving > 0).length); return false; });
    // a band is sent off from wherever one can go from here
    step(60 * 60, () => !Z.band); let sent = 0; for (const A of Z.colonies) { if (sent || !A.ways.length || A.crabs.length < 10) continue; stand(A.x + 0.7, A.z); Z.next = 99; step(200); if (Z.set()) sent = Z.band.n; } const arrived0 = Z.told.arrived; if (sent) step(60 * 40, () => !Z.band); const homes = Z.crabs.filter((c) => c.band || (c.hole && c.hole.owner === c)).length;
    return done(ok(['feed', 'tidy', 'idle', 'spat'].every((k) => kinds.has(k)) && Z.told.waves > 2 && most >= 3 && Z.told.spats > 0 && Z.told.tidied > 5 && sent >= 5 && Z.told.arrived - arrived0 >= sent - 1 && Z.crabs.length === all && homes === all, { kinds: [...kinds].join(' '), told: Z.told, most, sent, all, homes }));
  },
});

story('shore/crabs-carry-crumbs-home', {
  about: 'What a bug leaves where it falls near a colony is fetched piece by piece and carried down the holes; a bug cleared away silently leaves nothing.',
  shore: true,
  setup,
  play() {
    const Z = life(), C = colony(), L = shore().land, { enemies } = G(); let at = null; for (let i = 0; i < 300 && !at; i++) { const a = i * 2.4, d = 0.1 + i * 0.001, x = C.x + Math.cos(a) * d, z = C.z + Math.sin(a) * d; if (Z.may(x, z) && C.crabs.filter((c) => Z.clear(c.x, c.z, x, z)).length > 4) at = V(x, L.at(x, z) + 0.01, z); }
    if (!at) return done(ok(false, 'no open spot')); const fell = (silent) => enemies.kill(spawn('roach', at, { still: true }), silent), lying = () => Z.crumbs.some((F) => F.left > 0);
    for (let i = 0; i < 8; i++) fell(true); const silent = lying(); let kills = 0; while (!lying() && kills++ < 30) fell(false); const some = Z.crumbs.reduce((n, F) => n + F.left, 0); let carried = 0; step(60 * 60, () => { if (Z.crabs.some((c) => c.crumb && c.load > 0.5)) carried++; return !lying() && !Z.crabs.some((c) => c.crumb); });
    return done(ok(!silent && some >= 3 && carried > 30 && Z.told.fetched >= 3, { silent, kills, some, carried, fetched: Z.told.fetched }));
  },
});

story('shore/crabs-stay-in-budget', {
  about: 'The crabs of the open salt are drawn in three goes, never with more than 7,000 triangles, wherever on the shore the jelly stands; half of them stay in when the picture is drawn plainly; and nowhere along the roads is a colony far off.',
  shore: true,
  setup,
  play() {
    const Z = life(), M = shore(), meshes = [Z.fineMesh, Z.coarseMesh, Z.liesMesh]; let most = 0, least = 99, long = 0; const tris = () => meshes.reduce((n, m) => n + m.geometry.instanceCount * m.geometry.index.count / 3, 0);
    for (const line of M.ways) for (let i = 0; i < line.length; i += 9) { const [x, z] = line[i]; stand(x, z); step(20); G().GAME.render(); most = Math.max(most, tris()); if (Math.hypot(x, z) > 0.9) long = Math.max(long, Math.min(...Z.colonies.map((C) => Math.hypot(C.x - x, C.z - z) - C.r))); } for (const C of Z.colonies) least = Math.min(least, C.crabs.length);
    const C = Z.colonies[0], full = Z.share(C), low = Z.low; Z.low = !low; const other = Z.share(C); Z.low = low;
    return done(ok(most > 500 && most <= 7000 && Z.colonies.length >= 24 && Z.colonies.length <= 40 && least >= 6 && long < 0.9 && Math.abs(Math.min(full, other) / Math.max(full, other) - 0.5) < 0.01, { most, colonies: Z.colonies.length, crabs: Z.crabs.length, least, long: r2(long) }));
  },
});
