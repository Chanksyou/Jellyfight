// Stories: the new world's Elites are something you bump into (src/elite-solid.js; what is solid of each: `solid` in its model). Shared helpers are in ./kit.js; src/stories.js imports this file in order.
import { PLAYER } from '../events.js';
import { G, fresh, noChests, ok, record, step, story, stub, tp } from './kit.js';

const { sin, cos, hypot, atan2, max, min, PI } = Math, r3 = (v) => +v.toFixed(3);
const land = () => G().APT.jungle.land, middle = (e) => { const { chest: c, backAt: b = c } = e.brain.model; return { x: c.x * 0.6 + b.x * 0.4, y: b.y, z: c.z * 0.6 + b.z * 0.4 }; };
// how deep the jelly is in what is solid of it
const deep = () => { const { player, run } = G(), P = player.position, S = run.elites.solid; return S.n && S.deepest(P.x, P.y, P.z, run.cfg.radius, run.cfg.height * 1.2, run.cfg.stepHeight) ? S.out.d : 0; };
// swim straight on along `a` for `n` frames; each() before every one
const swim = (a, n, each = () => {}) => { const { input, tpc } = G(); input.keys = new Set(['KeyW']); step(n, (i) => { tpc.yaw = a + PI; each(i); }); input.keys = new Set(); };
const put = (e, a, d) => { const m = middle(e), x = m.x - sin(a) * d, z = m.z - cos(a) * d; tp(x, land().at(x, z) + 0.01, z, a + PI); };
// from eight sides, straight at its middle: how often the jelly came out on the far side having gone through it, how deep it ever was, and for how many frames on end it was in it at all (one that turns quickly may sweep over it for a moment)
function rush(e) {
  const P = G().player.position, S = G().run.elites.solid, out = { through: 0, deep: 0, long: 0 };
  for (let q = 0; q < 8; q++) {
    const a = q / 8 * 2 * PI; put(e, a, 0.36); let was = -9, long = 0;
    swim(a, 90, (i) => { e.cool = 1e9; const m = middle(e), on = (P.x - m.x) * sin(a) + (P.z - m.z) * cos(a), aside = Math.abs((P.x - m.x) * cos(a) - (P.z - m.z) * sin(a)); if (was < 0 && on >= 0 && aside < 0.02 || S.through) out.through++; was = on; const d = deep(); if (i > 30) out.deep = max(out.deep, d); long = d > 0.015 ? long + 1 : 0; out.long = max(out.long, long); });
  }
  out.deep = r3(out.deep); return out;
}

// (there is room to swim under the Loomwalker, between its legs, and under the ones that fly while they are up)
const UNDER = ['loomwalker', 'gloamwing', 'nightmantle', 'broodkeeper'];
for (const at of ['jungle', 'mire', 'shore', 'coast']) {
  story(`${at}/elites-are-solid`, { about: 'Swim straight at each of the three Elites here from eight sides, and you slide along its body: never through it, never into it. It costs no Health.', [at]: true, setup() { fresh({ bubbles: false, lash: false }); }, play() {
    const out = {}, log = record('damage_taken'); let fine = true;
    for (const e of G().run.elites.list) { put(e, 0, 0.4); step(120, () => { e.cool = 1e9; }); const r = out[e.kind] = rush(e); fine &&= r.long < 15 && (!r.through || UNDER.includes(e.kind)); }
    return ok(fine && Object.keys(out).length === 3 && !log.some((d) => d.targetId === PLAYER), { out, hurt: log.length });
  } });
  story(`${at}/elites-cant-be-stood-on`, { about: 'Come down on top of an Elite here and you slide off to one side, even swimming for its middle: on the ground within a second and a half.', [at]: true, setup() { fresh({ bubbles: false, lash: false }); }, play() {
    const out = {}, { player, input, tpc } = G(), P = player.position;
    for (const e of G().run.elites.list) { put(e, 0, 0.4); step(60, () => { e.cool = 1e9; }); const m = middle(e); tp(m.x, m.y + 0.2, m.z, 0); P.y = m.y + 0.12; player.grounded = false; player.velocity.set(0, 0, 0); input.keys = new Set(['KeyW']);
      out[e.kind] = step(150, () => { e.cool = 1e9; const o = middle(e); tpc.yaw = atan2(P.x - o.x, P.z - o.z); return player.grounded; }); input.keys = new Set(); }
    return ok(Object.values(out).every((n) => n < 90), { frames: out });
  } });
  story(`${at}/healed-elites-are-solid`, { about: 'An Elite you have healed is as solid as it was: swim at it on its rounds and you slide along it.', [at]: true, setup() { fresh({ bubbles: false, lash: false }); }, play() {
    const out = {}; let fine = true; for (const e of [...G().run.elites.list]) { for (let q = 0; q < 4 && !e.dead; q++) { put(e, q * PI / 2, 0.4); step(120, () => { e.cool = 1e9; e.damage(1e6); return e.dead; }); } step(2); noChests(); step(60 * 9); const r = out[e.kind] = rush(e); r.healed = G().run.elites.decor.includes(e); fine &&= r.healed && r.long < 15 && (!r.through || UNDER.includes(e.kind)); }
    return ok(fine, { out });
  } });
  story(`${at}/a-beaten-elites-treasure-can-be-reached`, { about: 'What a beaten Elite leaves lies beside its body, not in it, and not right at your feet, where it would open at once: swim at it and you have it within four seconds, while the Elite is still coming round. The second one of a Goodie Bag too.', [at]: true, setup() { fresh({ bubbles: false, lash: false }); }, play() {
    const out = {}, { run, player } = G(), P = player.position; let fine = true;
    for (const e of [...run.elites.list]) {
      for (const [side, bag] of [[0, 0], [2, 0], [4, 0], [6, 0], [1, 1]]) {
        fresh({ bubbles: false, lash: false }); const o = run.elites.list.find((q) => q.kind === e.kind); run.mods.eliteBonus = bag ? { every: 1 } : null;
        for (let q = 0; q < 8 && !o.dead; q++) { put(o, (side + q) * PI / 4, 0.4); step(90, () => { o.cool = 1e9; return o.awake; }); step(6); if (player.grounded) o.damage(1e6); }      // (not from the edge of its ground, sliding off)
        step(1); const T = run.roomTreasures.filter((t) => t.active), t = T[bag] || T[0]; if (!t) { fine = false; out[e.kind] = 'none'; continue; }
        const at = t.pos, close = hypot(T[0].pos.x - P.x, T[0].pos.z - P.z) < 0.1; let near = 9, held = 0;      // (held up by a stone in the way: round it, as you would)
        const n = step(600, () => { const d = hypot(P.x - at.x, P.z - at.z); held = d < near - 0.001 ? 0 : held + 1; near = min(near, d); G().tpc.yaw = atan2(P.x - at.x, P.z - at.z); G().input.keys = new Set(held > 20 ? ['KeyW', held % 120 < 70 ? 'KeyD' : 'KeyA'] : ['KeyW']); return !t.active || t.opening !== null; }); G().input.keys = new Set(); (out[e.kind] ||= []).push(n); fine &&= !close && n < 240 && T.length === 1 + bag;
      }
    }
    return ok(fine, { out });
  } });
}

// one Elite here with a plain ball for a body, where `at` says, so its own moves are out of it
function ball(at, r = 0.06) { const e = G().run.elites.list[0]; put(e, 0, 0.4); step(30, () => { e.cool = 1e9; }); const P = G().player.position; stub(e.brain.model, 'solid', (S) => { const b = at(P); if (b) S.at(b.x, b.y, b.z, r); }); return { e, P }; }

story('jungle/a-charging-elite-goes-through', { about: "What charges over the jelly at 1.5 m/s doesn't carry it along: it goes through, and the jelly is eased out of its way. One that only walks into it, at 0.3 m/s, shoulders it aside.", jungle: true, setup() { fresh({ bubbles: false, lash: false }); }, play() {
  const out = {}; for (const v of [1.5, 0.3]) { let t = 0, from = null; const { e, P } = ball((P) => { from ||= { x: P.x, y: P.y, z: P.z }; return { x: from.x + 0.01, y: from.y + 0.05, z: from.z - 0.2 + v * t }; }); step(2); let most = 0; const n = Math.round(0.4 / v * 60); step(n, () => { t += 1 / 60; e.cool = 1e9; most = max(most, deep()); }); out[v] = { moved: r3(hypot(P.x - from.x, P.z - from.z)), most: r3(most), left: r3(deep()) }; }
  return ok(out[1.5].moved < 0.15 && out[1.5].most > 0.02 && out[1.5].left === 0 && out[0.3].most < 0.012 && out[0.3].left < 0.012, out);
} });

story('jungle/an-elite-never-shuts-the-jelly-in', { about: 'Held between an Elite and a wall, the jelly is let through it after half a second, and once it is out the Elite is solid again.', jungle: true, setup() { fresh({ bubbles: false, lash: false }); }, play() {
  let on = null; const { player, run } = G(), S = run.elites.solid, { e, P } = ball(() => on); on = { x: P.x, y: P.y + 0.05, z: P.z - 0.05 }; const free = player.moveHorizontal; stub(player, 'moveHorizontal', () => {});      // (a wall on every side)
  let let_ = step(60, () => { e.cool = 1e9; return S.through; }); player.moveHorizontal = free; const from = P.z; swim(PI, 45, () => { e.cool = 1e9; }); const past = on.z - P.z, again = S.through;
  swim(0, 60, () => { e.cool = 1e9; }); return ok(let_ > 15 && let_ < 36 && past > 0.05 && !again && P.z < on.z - 0.07, { frames: let_, past: r3(past), again, moved: r3(from - P.z), back: r3(on.z - P.z) });
} });

story('jungle/the-jellys-dash-goes-through-elites', { about: "The Moon Jelly's dash, which hurts what it goes through, still goes through an Elite.", jungle: true, setup() { fresh({ bubbles: false, lash: false }); }, play() {
  const { run } = G(), out = {}; for (const dash of [0, 1]) { let on = null; const { e, P } = ball(() => on); on = { x: P.x, y: P.y + 0.05, z: P.z + 0.12 }; swim(0, 40, () => { e.cool = 1e9; run.dashT = dash; run.dashEf ||= { dmg: 0 }; run.dashHit ||= new Set(); }); run.dashT = 0; out[dash] = r3(P.z - on.z); }
  return ok(out[0] < -0.07 && out[1] > 0.02, out);
} });
