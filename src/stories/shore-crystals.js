// Stories for the Paleshore: what has grown in the crater (src/shore-crystals.js), played on shore number 7. Shared helpers are in ./kit.js; src/stories.js imports this file in order.
import { G, fresh, ok, record, sim, step, story, tp } from './kit.js';
import { bus } from '../events.js';
import { GONE } from '../shore-crystals.js';

const shore = () => G().APT.jungle, crater = () => shore().parts.find((p) => p.crater).crater, r2 = (v) => +v.toFixed(2);
const stand = (x, z, yaw = 0) => { tp(x, shore().land.at(x, z) + 0.01, z, yaw); step(2); };
// in the crater `k` of the way out to its rim, on the side it is open to, and everything still again
const inside = (k = 0) => { const p = crater().place; stand(p.x + Math.cos(p.a) * p.r * k, p.z + Math.sin(p.a) * p.r * k); step(20); crater().reset(); step(2); };

story('shore/crystals-hand-the-light-on', {
  about: 'One crystal rung hands its light on to those beside it, each a little less and a little later the further it is, until it dies away by itself; far off in the crater nothing rings. The game hears which rang, how hard, and how long it is (the note).',
  shore: true,
  setup() { fresh({ bubbles: false, elites: false }); },
  play() {
    inside(0.3); const C = crater(), heard = record('shore_sound'), i = C.bells.reduce((b, q, k) => (q.near.length > C.bells[b].near.length ? k : b), 0), B = C.bells[i], t0 = C.t; C.meals.length = 0; for (const s of C.herd) s.meal = 1e3;
    C.ring(i, 1); step(60 * 5);
    const rung = C.bells.map((b) => ({ k: b.k, after: b.rung - t0, d: Math.hypot(b.x - B.x, b.z - B.z) })).filter((b) => b.after >= 0 && b.d > 0), near = B.near.map(([j]) => C.bells[j]), last = Math.max(...rung.map((b) => b.after)), loud = heard.filter((e) => e.what === 'crystal-ring');
    return ok(B.k === 1 && near.every((b) => b.k < 0.61 && b.k > 0.2 && b.rung > B.rung) && rung.length > near.length && rung.length < C.bells.length * 0.8 && Math.min(...rung.map((b) => b.k)) < 0.25 && last < 3 && C.due.length === 0 && loud.length > 2 && loud.every((e) => e.note >= 0 && e.note <= 1),
      { bells: C.bells.length, near: near.map((b) => r2(b.k)), rung: rung.length, weakest: r2(Math.min(...rung.map((b) => b.k))), last: r2(last), heard: loud.length });
  },
});

story('shore/crystals-ring-under-a-step-and-a-landing', {
  about: 'A step beside a crystal rings it, standing still rings none and after a moment they all breathe light together instead; a landing sets off every one of them, in a wave from where it was.',
  shore: true,
  setup() { fresh({ bubbles: false, elites: false }); },
  play() {
    inside(); step(120); const C = crater(), P = G().player.position, all = (t) => C.bells.filter((b) => b.rung >= t); C.meals.length = 0; for (const s of C.herd) s.meal = 1e3; step(5); C.rang = 0; step(60 * 4); const still = C.rang, breath = C.u.uBreath.value;
    const b = C.bells.find((q) => q.long > 0.3), t1 = C.t; for (let k = 0; k < 8; k++) { const a = k * 0.3; tp(b.x + (0.1 + b.thick) * Math.cos(a), shore().land.at(b.x, b.z) + 0.01, b.z + (0.1 + b.thick) * Math.sin(a), 0); step(2); } const stepped = b.rung >= t1, less = C.u.uBreath.value;
    inside(0.8); const t0 = C.t; bus.emit('land', { pos: P, drop: 0.2 }); step(90); const d = C.bells.map((q) => [Math.hypot(q.x - P.x, q.z - P.z), q.rung - t0]).sort((x, y) => x[0] - y[0]), first = d.slice(0, 15).reduce((s, q) => s + q[1], 0) / 15, last = d.slice(-15).reduce((s, q) => s + q[1], 0) / 15;
    return ok(still === 0 && breath > 0.85 && stepped && less < breath && all(t0).length === C.bells.length && last > first + 0.2 && last < 1.2, { still, breath: r2(breath), stepped, less: r2(less), rung: all(t0).length, of: C.bells.length, first: r2(first), last: r2(last) });
  },
});

story('shore/crystals-glasswings-lift-and-settle', {
  about: 'The Glasswings rest on the crystals; one that rings throws its own off. They fly round, never through the ground, and within half a minute each sits on a crystal again, no two in one place. Those that are up drift off to the side the jelly is not on.',
  shore: true,
  setup() { fresh({ bubbles: false, elites: false }); },
  play() {
    inside(); const C = crater(), F = C.flock, land = shore().land, at = F.map((m) => m.seat), before = F.filter((m) => m.up).length; let jump = 0, low = 1, away = 0; const was = F.map((m) => [m.x, m.y, m.z]);
    C.wave(C.place.x, C.place.z, 1); let up = 0; step(60 * 30, () => { up = Math.max(up, F.filter((m) => m.up).length); F.forEach((m, i) => { jump = Math.max(jump, Math.hypot(m.x - was[i][0], m.y - was[i][1], m.z - was[i][2])); was[i] = [m.x, m.y, m.z]; low = Math.min(low, m.y - land.at(m.x, m.z)); away = Math.max(away, Math.hypot(m.x - C.place.x, m.z - C.place.z)); }); });
    const down = F.filter((m) => !m.up), moved = F.filter((m, i) => m.seat !== at[i]).length;
    return ok(before === 0 && up >= F.length - 2 && down.length === F.length && new Set(F.map((m) => m.seat)).size === F.length && moved > F.length / 2 && jump < 0.03 && low > 0 && away < 1.5, { before, up, down: down.length, of: F.length, moved, jump: r2(jump), low: +low.toFixed(3), away: r2(away) });
  },
});

story('shore/crystals-glasswings-keep-off-the-jelly', {
  about: 'With the jelly standing by the pool the Glasswings in the air fly over the other side of it: none goes round the jelly, and one it walks up to lifts off.',
  shore: true,
  setup() { fresh({ bubbles: false, elites: false }); },
  play() {
    inside(0.3); const C = crater(), F = C.flock, P = G().player.position; let round = 0, up = 0, near = 9; const turned = F.map(() => 0), was = F.map((m) => Math.atan2(m.x - P.x, m.z - P.z)); C.wave(C.place.x, C.place.z, 1);
    step(60 * 30, () => F.forEach((m, i) => { const a = Math.atan2(m.x - P.x, m.z - P.z), d = Math.hypot(m.x - P.x, m.z - P.z); if (m.up) { up++; near = Math.min(near, d); if (d < 0.4) turned[i] += Math.atan2(Math.sin(a - was[i]), Math.cos(a - was[i])); } was[i] = a; })); round = Math.max(...turned.map(Math.abs));
    const land = shore().land, m = F.filter((q) => !q.up).sort((a, b) => a.y - land.at(a.x, a.z) - b.y + land.at(b.x, b.z))[0]; tp(m.x + 0.06, land.at(m.x + 0.06, m.z) + 0.01, m.z, 0); step(4); const flew = m.up;
    return ok(up > 60 && round < 6.28 && flew, { up, round: r2(round), near: r2(near), flew });
  },
});

story('shore/crystals-budget', {
  about: 'The crater costs at most 5 draws and 28,000 triangles where all of it is in view, and nothing at all from the other side of the map; its great crystals are solid.',
  shore: true,
  setup() { fresh({ bubbles: false, elites: false }); },
  play() {
    const C = crater(), { gfx } = G(), mine = [C.crystals, C.likeness, C.stones, C.wings.mesh, C.slow.mesh], cost = () => { gfx.render(); gfx.render(); const a = { ...gfx.frameInfo }, was = mine.map((m) => m.visible); mine.forEach((m) => { m.visible = false; }); gfx.render(); const b = { ...gfx.frameInfo }; mine.forEach((m, i) => { m.visible = was[i]; }); return [a.calls - b.calls, a.triangles - b.triangles]; };
    // (the first picture from a new place is not counted: the Wrackhound's dead settle as they are drawn how far off they are, so their likeness in the water comes or goes a picture late)
    const p = C.place, l = Math.hypot(p.x, p.z), at = (k) => { stand(p.x * k, p.z * k, Math.atan2(p.x, p.z) + Math.PI); step(10); return cost(); }, seen = [at(1 - 0.12 / l), at(1 - 0.6 / l), at(1 - 1.25 / l)]; const off = at(-(1 + (GONE - l) / l));
    // into a great one that stands nearly upright, from all round: it can't be walked through
    const k = C.list.find((c) => c.great && !c.kind && c.rx > 0.022 && c.d[1] > 0.9), P = G().player.position; let least = 9; for (let i = 0; i < 6; i++) { const a = i * 1.05, x = k.x + Math.cos(a) * 0.2, z = k.z + Math.sin(a) * 0.2; stand(x, z, Math.atan2(k.x - x, k.z - z) + Math.PI); for (let q = 0; q < 8; q++) { sim(0.1, ['KeyW']); least = Math.min(least, Math.hypot(P.x - k.x, P.z - k.z)); } }
    return ok(seen.every(([c, t]) => c <= 5 && t <= 28000) && seen.some(([c]) => c === 5) && off[0] === 0 && least > 0.03, { seen, off, crystals: C.list.length, great: C.great, least: r2(least) });
  },
});
