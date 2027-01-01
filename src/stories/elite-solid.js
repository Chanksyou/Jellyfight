// Stories: the new world's Elites are something you bump into (src/elite-solid.js; what is solid of each: `solid` in its model). Shared helpers are in ./kit.js; src/stories.js imports this file in order.
import { PLAYER, bus } from '../events.js';
import { drawScale } from '../character.js';
import { G, fresh, give, noChests, ok, record, step, story, stub, tp } from './kit.js';

const { sin, cos, hypot, atan2, max, min, PI } = Math, r3 = (v) => +v.toFixed(3);
const land = () => G().APT.jungle.land, middle = (e) => { const { chest: c, backAt: b = c } = e.brain.model; return { x: c.x * 0.6 + b.x * 0.4, y: b.y, z: c.z * 0.6 + b.z * 0.4 }; };
// how deep the jelly is in what is solid of it
const deep = () => { const { player, run } = G(), P = player.position, S = run.elites.solid; return S.n && S.deepest(P.x, P.y, P.z, run.cfg.radius, run.cfg.height * drawScale(), run.cfg.stepHeight) ? S.out.d : 0; };
// swim straight on along `a` for `n` frames; each() before every one
const swim = (a, n, each = () => {}) => { const { input, tpc } = G(); input.keys = new Set(['KeyW']); step(n, (i) => { tpc.yaw = a + PI; each(i); }); input.keys = new Set(); };
const put = (e, a, d) => { const m = middle(e), x = m.x - sin(a) * d, z = m.z - cos(a) * d; tp(x, land().at(x, z) + 0.01, z, a + PI); };
// from eight sides, straight at its middle: how often the jelly went through its middle (in it, or with nothing of it solid, unless it isn't there: a healed Holdfast goes off for a swim; over its back is a slide off it), how deep it ever was, and for how many frames on end it was in it at all (one that turns quickly may sweep over it for a moment). While a rock holds it against the Elite (`held` frames) nothing counts: it is let through then (an-elite-never-shuts-the-jelly-in)
function rush(e) {
  const { player } = G(), P = player.position, S = G().run.elites.solid, out = { through: 0, deep: 0, long: 0, held: 0 }, move = player.moveHorizontal; let held = false;
  player.moveHorizontal = (x, z, ...a) => { const { x: x0, z: z0 } = P; move.call(player, x, z, ...a); held ||= hypot(P.x - x0, P.z - z0) < 0.8 * hypot(x, z); };
  for (let q = 0; q < 8; q++) {
    const a = q / 8 * 2 * PI; put(e, a, 0.36); let was = -9, long = 0;
    swim(a, 90, (i) => { e.cool = 1e9; const m = middle(e), on = (P.x - m.x) * sin(a) + (P.z - m.z) * cos(a), aside = Math.abs((P.x - m.x) * cos(a) - (P.z - m.z) * sin(a)); const d = deep(); if (!d) held = false; if (held) out.held++; if (!held && (was < 0 && on >= 0 && aside < 0.02 && (d > 0.015 || !e.brain.hidden && !S.whose.slice(0, S.n).includes(e)) || S.through)) out.through++; was = on; if (i > 30) out.deep = max(out.deep, d); long = d > 0.015 && !held ? long + 1 : 0; out.long = max(out.long, long); });
  }
  player.moveHorizontal = move; out.deep = r3(out.deep); return out;
}

// (there is room to swim under the Loomwalker, between its legs, and under the ones that fly while they are up)
const UNDER = ['loomwalker', 'gloamwing', 'nightmantle', 'broodkeeper'];
for (const at of ['jungle', 'mire', 'shore', 'coast']) {
  story(`${at}/elites-are-solid`, { about: 'Swim straight at each of the three Elites here from eight sides, and you slide along its body: never through it, never into it.', [at]: true, setup() { fresh({ bubbles: false, lash: false }); }, play() {
    const out = {}; let fine = true;
    for (const e of G().run.elites.list) { put(e, 0, 0.4); step(120, () => { e.cool = 1e9; }); const r = out[e.kind] = rush(e); fine &&= r.long < 15 && (!r.through || UNDER.includes(e.kind)); }
    return ok(fine && Object.keys(out).length === 3, { out });
  } });
  const costs = { jungle: 2, mire: 2, shore: 3, coast: 4 }[at];
  story(`${at}/touching-an-elite-hurts`, { about: `Touch the body of an Elite here and it costs ${costs} Health, at once and then once a second for as long as you keep swimming into it. Beside it, not touching, it costs nothing, and nor does one you have healed.`, [at]: true, setup() { fresh({ hurt: true, bubbles: false, lash: false }); }, play() {
    const out = {}, { run } = G(), hurt = record('player_hurt'); let fine = true, t = 0; run.S.dodge = 0;
    for (const e of [...run.elites.list]) {
      const at = [], calm = () => { e.cool = 1e9; run.health = 1e6; t++; while (at.length < hurt.length) at.push(t); };
      const roams = e.kind === 'holdfast', near = (i) => { if (roams && i % 6 === 0) put(e, 0, 0.6); calm(); };      // (the Holdfast walks about, and into you, or off: kept clear of its head, and longer to touch it three times)
      put(e, 0, 0.45); step(70, near); hurt.length = at.length = 0; run.touchAt.clear(); step(60, near); const beside = hurt.length;
      hurt.length = at.length = 0; put(e, 0, 0.36); const G0 = () => { const m = middle(e), P = G().player.position; return atan2(m.x - P.x, m.z - P.z); };
      G().input.keys = new Set(['KeyW']); step(roams ? 540 : 270, (i) => { G().tpc.yaw = G0() + PI; calm(); return i >= 270 && hurt.length > 2; }); G().input.keys = new Set();
      if (hurt.length < 2) { step(70, calm); const m = middle(e); tp(m.x, m.y, m.z); G().player.position.y = m.y; step(4, calm); }      // (one that is up in the air: up at it)
      const hits = hurt.map((h) => h.amount), gaps = at.slice(1).map((f, i) => f - at[i]);
      for (let q = 0; q < 4 && !e.dead; q++) { put(e, q * PI / 2, 0.4); step(120, () => { e.cool = 1e9; e.damage(1e6); return e.dead; }); } step(2); noChests(); step(60 * 9, calm); hurt.length = at.length = 0; run.touchAt.clear(); rush(e); const healed = hurt.length;
      out[e.kind] = { beside, hits, gaps, healed }; fine &&= !beside && !healed && hits.length >= (UNDER.includes(e.kind) ? 1 : 3) && hits.every((h) => Math.abs(h - costs) < 1e-6) && gaps.every((g) => g >= 59);
    }
    return ok(fine && Object.keys(out).length === 3, { out });
  } });
  story(`${at}/elites-cant-be-stood-on`, { about: 'Come down on top of an Elite here and you slide off to one side, even swimming for its middle: on the ground within a second and a half.', [at]: true, setup() { fresh({ bubbles: false, lash: false }); }, play() {
    const out = {}, { player, input, tpc } = G(), P = player.position;
    for (const e of G().run.elites.list) { put(e, 0, 0.4); step(60, () => { e.cool = 1e9; }); const m = middle(e); tp(m.x, m.y + 0.2, m.z, 0); P.y = m.y + 0.12; player.grounded = false; player.velocity.set(0, 0, 0); input.keys = new Set(['KeyW']);
      out[e.kind] = step(150, () => { e.cool = 1e9; const o = middle(e); tpc.yaw = atan2(P.x - o.x, P.z - o.z); return player.grounded; }); input.keys = new Set(); }
    return ok(Object.values(out).every((n) => n < 90), { frames: out });
  } });
  story(`${at}/healed-elites-are-solid`, { about: 'An Elite you have healed is as solid as it was: swim at it on its rounds and you slide along it.', [at]: true, setup() { fresh({ bubbles: false, lash: false }); }, play() {
    const out = {}; let fine = true; for (const e of [...G().run.elites.list]) { for (let q = 0; q < 4 && !e.dead; q++) { put(e, q * PI / 2, 0.4); step(120, () => { e.cool = 1e9; e.damage(1e6); return e.dead; }); } step(2); noChests(); step(60 * 9); step(60 * 15, () => !e.brain.hidden); let r, slid = false; for (let u = 0; u < 3 && !slid; u++) { if (r) out[`${e.kind} before ${u}`] = r; r = out[e.kind] = rush(e); slid = r.long < 15 && (!r.through || UNDER.includes(e.kind)); }      // (about once in sixty it gets up from a nap onto the jelly and shoulders it aside: that is not swimming into it, and does not happen three times running)
      r.healed = G().run.elites.decor.includes(e); fine &&= r.healed && slid; }
    return ok(fine, { out });
  } });
  story(`${at}/a-beaten-elites-treasure-can-be-reached`, { about: 'What a beaten Elite leaves lies beside its body, not in it, and not right at your feet, where it would open at once: swim at it and you have it within four seconds, while the Elite is still coming round. The second one of a Goodie Bag too.', [at]: true, setup() { fresh({ bubbles: false, lash: false }); }, play() {
    const out = {}, { run, player } = G(), P = player.position; let fine = true;
    for (const e of [...run.elites.list]) {
      for (const [side, bag] of [[0, 0], [2, 0], [2.05, 0], [4, 0], [6, 0], [1, 1]]) {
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

for (const at of ['jungle', 'mire', 'shore', 'coast']) story(`${at}/no-treasure-lands-inside-a-rock`, { about: 'Nowhere on this land does a spot inside the rock count as open for a Treasure, however tall the rock; most of its flat ground does.', [at]: true, setup() { fresh({ bubbles: false, lash: false }); }, play() {
  const { run, player } = G(), W = run.world, v = player.position.clone(), up = v.clone().set(0, 1, 0), spots = [], sides = new Map(W.colliders.map((m) => [m.material, m.material.side]));
  for (let x = -4.5; x <= 4.5; x += 0.12) for (let z = -4.5; z <= 4.5; z += 0.12) { const y = land().at(x, z), o = run.openSpot([x, y, z]); spots.push({ x, y: o.ok ? o.y : y, z, open: o.ok }); }
  for (const m of sides.keys()) m.side = 2;      // both sides of every face: inside a rock, the first one overhead is its top
  for (const s of spots) s.in = W.castAll(v.set(s.x, s.y + 0.01, s.z), up, 3)?.normal.y > 0;
  for (const [m, side] of sides) m.side = side;
  const inside = spots.filter((s) => s.in), buried = inside.filter((s) => s.open), open = spots.filter((s) => s.open).length;
  return ok(inside.length > 20 && open > 1000 && !buried.length, { inside: inside.length, open, buried: buried.length, first: buried.slice(0, 4).map((s) => [r3(s.x), r3(s.y), r3(s.z)]) });
} });

// one Elite here with a plain ball for a body, where `at` says, so its own moves are out of it
function ball(at, r = 0.06) { const e = G().run.elites.list[0]; put(e, 0, 0.4); step(30, () => { e.cool = 1e9; }); const P = G().player.position; stub(e.brain.model, 'solid', (S) => { const b = at(P); if (b) S.at(b.x, b.y, b.z, r); }); return { e, P }; }

story('jungle/a-charging-elite-goes-through', { about: "What charges over the jelly at 1.5 m/s doesn't carry it along: it goes through, and the jelly is eased out of its way. So does a slow roll, at 0.95 m/s. One that only walks into it, at 0.3 m/s, shoulders it aside.", jungle: true, setup() { fresh({ bubbles: false, lash: false }); }, play() {
  const out = {}; for (const v of [1.5, 0.95, 0.3]) { let t = 0, from = null; const { e, P } = ball((P) => { from ||= { x: P.x, y: P.y, z: P.z }; return { x: from.x + 0.01, y: from.y + 0.05, z: from.z - 0.2 + v * t }; }); step(2); let most = 0; const n = Math.round(0.4 / v * 60); step(n, () => { t += 1 / 60; e.cool = 1e9; most = max(most, deep()); }); out[v] = { moved: r3(hypot(P.x - from.x, P.z - from.z)), most: r3(most), left: r3(deep()) }; }
  return ok(out[1.5].moved < 0.15 && out[1.5].most > 0.02 && out[1.5].left === 0 && out[0.95].moved < 0.2 && out[0.95].left === 0 && out[0.3].most < 0.012 && out[0.3].left < 0.012, out);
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

story('jungle/an-elites-touch-and-its-attack-are-one-blow', { about: "An Elite's attack that lands right after its body has touched you takes only what it has over the touch, so a touch never shields you from the attack and never adds to it. A touch right after its attack costs nothing. Another one's attack is held as ever.", jungle: true, setup() { fresh({ hurt: true, bubbles: false, lash: false, elites: false }); }, play() {
  const { run } = G(), out = {}, touch = { targetId: PLAYER, amount: 2, source: 'veilcrane', body: true, touch: true, exact: true }, strike = { targetId: PLAYER, amount: 6 / run.stage.power, source: 'veilcrane' };
  for (const [name, a, b] of [['touch, strike', touch, strike], ['strike, touch', strike, touch], ['touch, another', touch, { ...strike, source: 'lampback' }], ['strike, strike', strike, strike]]) { step(120); run.S.dodge = 0; run.iFrames = 0; run.health = 100; run.touchAt.clear(); bus.emit('damage_taken', a); step(4); bus.emit('damage_taken', b); out[name] = r3(100 - run.health); }
  return ok(out['touch, strike'] === 6 && out['strike, touch'] === 6 && out['touch, another'] === 2 && out['strike, strike'] === 6, out);
} });

story('jungle/a-stomp-on-an-elite-is-no-touch', { about: 'With the Pogo Stick you spring off a corrupted Elite again and again and its body never burns you; come down on it without one and it does.', jungle: true, setup() {}, play() {
  const out = {}; for (const pogo of [true, false]) {
    fresh({ hurt: true, bubbles: false, lash: false }); if (pogo) give('pogoStick'); const { run, player } = G(), P = player.position, e = run.elites.list.find((q) => q.kind === 'lampback'), hurt = record('player_hurt'), log = record('damage_taken'); run.S.dodge = 0; put(e, 0, 0.4); step(60, () => { e.cool = 1e9; });
    const m = middle(e); hurt.length = 0; tp(m.x, m.y + 0.2, m.z, 0); P.y = m.y + 0.25; player.grounded = false; player.velocity.set(0, 0, 0); player.peakY = P.y;
    step(150, () => { e.cool = 1e9; run.health = 1e6; e.hp = e.maxHp; const o = middle(e); if (pogo) { P.x = o.x; P.z = o.z; } return !pogo && player.grounded; }); out[pogo ? 'pogo' : 'bare'] = { stomps: log.filter((d) => d.source === 'stomp').length, burns: hurt.filter((h) => h.touch).length };
  }
  return ok(out.pogo.stomps >= 2 && !out.pogo.burns && !out.bare.stomps && out.bare.burns >= 1, out);
} });
