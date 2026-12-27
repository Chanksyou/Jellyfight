// Stories: what the new world's lands have in common: the Elderbell's root through those after the jungle (src/elder-root.js), and each one's own sign that the night is
// going, in place of the hour (`signs` on its stage; run.js). Shared helpers are in ./kit.js; src/stories.js imports this file in order.
import { G, fresh, ok, step, story } from './kit.js';
import { bus } from '../events.js';
import { ElderRoot } from '../elder-root.js';
import { BEAT, FAST } from '../jungle-elder.js';
import { LOOK } from '../look.js';
import { HALF, PLAY } from '../jungle-land.js';

const r2 = (v) => +v.toFixed(2), land = () => G().APT.jungle;
const rootOf = () => { const M = land(); return M.elder || M.parts.map((p) => p.elder || p).find((p) => p instanceof ElderRoot); };
const LANDS = [['mire', 'the bog'], ['shore', 'the shore'], ['coast', 'the coast']];

for (const [key, name] of LANDS) story(`land-links/the-root-comes-through-${key}`, {
  about: `In ${name} the Elderbell's root is lit a little way from where the player starts. Each Elite beaten sends a pulse down it, and once that has come to where the light ended, a third more of the rest is lit; with all three it is lit to its end. A run picked up part way has it lit already, and a new night takes it back.`,
  [key]: true,
  setup() { fresh({ elites: false }); },
  play() {
    const { run } = G(), M = land(), R = rootOf(), kinds = M.stage.elites, seen = [];
    M.stage.regrow(new Set()); step(2); seen.push(R.lit / R.long);
    const first = R.lit; let waits = 0;
    R.wake(0); waits = step(60 * 5, () => R.lit > first + 0.001) / 60; step(60 * 12); seen.push(R.lit / R.long);
    R.wake(1); step(60 * 12); R.wake(2); step(60 * 12); seen.push(R.lit / R.long);
    M.stage.regrow(new Set(kinds.slice(0, 2).map((e) => e.kind))); const picked = Math.abs(R.lit - R.reach) < 1e-6 && R.lit < R.long && R.lit > first + 0.1, quiet = R.since > 9;
    step(2); run.t = 9; step(2); run.t = 0; step(2); const again = Math.abs(R.lit - first) < 1e-6;
    return ok(seen[0] > 0.1 && seen[0] < seen[1] && seen[1] < 0.95 && Math.abs(seen[2] - 1) < 1e-6 && Math.abs(waits - first / FAST) < 0.1 && picked && quiet && again && R.beat < BEAT, { seen: seen.map(r2), waits: r2(waits), picked, quiet, again });
  },
});

story('land-links/an-elite-beaten-in-the-bog-lights-the-root', {
  about: 'The bog has no waking of its own, so its root listens for its Elites itself: one beaten there lights it.',
  mire: true,
  setup() { fresh(); },
  play() {
    const { run } = G(); step(2); const R = rootOf(), before = R.reach, e = run.elites.alive.find((x) => x.spec?.top >= 0);
    e.hp = 0; e.dead = true; bus.emit('elite_defeated', { elite: e }); step(30);
    return ok(e && R.reach > before && R.freed[e.spec.top], { kind: e?.kind, before: r2(before), reach: r2(R.reach) });
  },
});

for (const [key, name] of LANDS.filter(([k]) => k !== 'shore')) story(`land-links/the-root-lies-on-the-ground-of-${key}`, {
  about: `In ${name} the root is one draw under 14,000 triangles that nothing stops at and that casts no shadow. It comes in over the edge of the land, lies on the ground wherever the jelly can go, and ends near the middle.`,
  [key]: true,
  setup() { fresh({ elites: false }); },
  play() {
    const R = rootOf(), { at } = land().land, P = R.mesh.geometry.attributes.position, out = []; let high = -9, near = 9, far = 0;
    for (let i = 0; i < P.count; i++) { const x = P.getX(i), z = P.getZ(i), d = Math.max(Math.abs(x), Math.abs(z)); if (d > HALF) out.push(i); if (d < PLAY) high = Math.max(high, P.getY(i) - at(x, z)); near = Math.min(near, Math.hypot(x, z)); far = Math.max(far, d); }
    const tris = R.mesh.geometry.index.count / 3;
    return ok(tris < 14000 && !R.mesh.castShadow && R.mesh.userData.noCollide && high < 0.06 && near < 1.3 && far > HALF - 0.12, { tris, high: r2(high), near: r2(near), far: r2(far), past: out.length });
  },
});

story('land-links/the-root-gets-weaker-the-further-it-goes', {
  about: 'The Elderbell\'s root is brightest in the bog, weaker on the shore and weakest on the coast.',
  setup() { fresh(); },
  play() { const b = LANDS.map(([k]) => LOOK.num(`elder-root-${k}`, 0)); return ok(b[0] > b[1] && b[1] > b[2] && b[2] > 0, { b }); },
});

const SIGNS = { jungle: ['Moon high', 'Moon down'], mire: ['Mist thick', 'Mist gone up'], shore: ['Stars bright', 'First light'], coast: ['High tide', 'The sea gone out'] };
for (const [key, [first, last]] of Object.entries(SIGNS)) story(`land-links/the-night-goes-in-${key}`, {
  about: `The screen has no hour here but this land's own sign of the night going, from "${first}" on, six in all and each a word or four. The last is for once the Boss is up.`,
  [key]: true,
  setup() { fresh({ elites: false }); },
  play() {
    const { run, hud } = G(), read = (c) => hud.el.querySelector(c).textContent, seen = [];
    for (let i = 0; i <= 50; i++) { run.t = run.duration * Math.min(0.999, i / 50); run.refreshHud(); const s = read('.stage').split(' · ')[0]; if (s !== seen.at(-1)) seen.push(s); }
    const { signs } = run.stage, timer = read('.clock');
    return ok(seen.length === 5 && seen.join() === signs.slice(0, 5).join() && seen[0] === first && signs[5] === last && signs.every((s) => s.length <= 20 && !/\d/.test(s)) && /^Boss in 0:0/.test(timer), { seen, timer });
  },
});
