// Stories: the Broodkeeper once he is well (src/broodkeeper-life.js), on coast number 7. His fight: ./broodkeeper.js.
// Shared helpers are in ./kit.js; src/stories.js imports this file in order.
import { PLAYER } from '../events.js';
import { EGGS } from '../broodkeeper-model.js';
import { G, brood, broodSpot, fresh, noChests, ok, record, startBrood, step, story, tp } from './kit.js';

const { hypot, abs, max, min } = Math;
const say = (o) => JSON.parse(JSON.stringify(o, (_, v) => (typeof v === 'number' ? +v.toFixed(3) : v)));
const lifeStory = (name, about, play) => story('coast/broodkeeper-' + name, { about, coast: true, setup() { fresh({ bubbles: false, lash: false }); }, play });
function healed(at = [0, 0.4], angry = false) { const e = startBrood(null, { at, angry }), B = e.brain; e.damage(1e6); step(1); noChests(); step(60 * 12, () => B.move === 'life'); return e; }

lifeStory('is-well-again', 'Beaten in the middle of a drift, he is not broken: he shows himself at once, sinks round his eggs, the pearl goes out of his skin from his tail to his nose, his leaves grow back, and he looks up and one of them is free. No Warning is left, the weed that was never weed withers, and he hurts nobody.', () => {
  const e = startBrood('drift', { angry: true }), B = e.brain, M = B.model, log = record('damage_taken'); step(60 * 3, () => B.hidden); step(20); const hid = B.hidden; B.hidden = false; e.damage(1e6); step(1); noChests(); const lines = []; let warns = 0;
  for (let i = 0; i < 60 * 9; i++) { step(1); if (M.line >= 0) lines.push(M.line); warns += e.tele.length; } step(60 * 7);
  return ok(hid && e.dead && B.healed && B.move === 'life' && lines.length > 60 && lines[0] > 0.9 && lines.at(-1) < 0.1 && M.sick === 0 && M.torn === 0 && B.pose.hide < 0.05 && B.pose.up < 0.05 && B.life.gone >= 1 && !warns && M.clumps.slice(5).every((c) => c.grown === 0) && !log.some((d) => d.targetId === PLAYER), say({ hid, move: B.move, line: [lines.length, lines[0], lines.at(-1)], sick: M.sick, torn: M.torn, gone: B.life.gone, warns }));
});

lifeStory('lets-them-go-one-by-one', 'For a minute after, a pearl cracks every 5 to 9 seconds. Out of each a small dragon goes up round his head and away over the sea, he watches it, and he has one egg fewer. The Comb has one voice more each time.', () => {
  const e = healed(), B = e.brain, L = B.life, W = B.wall, sung = record('coast_sound'), when = [], out = []; let was = L.gone, watched = 0;
  for (let i = 0; i < 60 * 60; i++) { step(1); if (L.gone > was) { was = L.gone; when.push(i / 60); } if (B.eyes[0] === 2) watched++; for (const Y of L.young) if (Y.t > 12) out.push((Y.x - B.home.x) * W.ox + (Y.z - B.home.z) * W.oz); }
  const gaps = when.slice(1).map((t, i) => t - when[i]), voices = sung.filter((s) => s.kind === 'brood-chord' && s.size !== 0.4).map((s) => s.size);      // (0.4: the breath he blows through his wall now and then)
  return ok(when.length >= 6 && gaps.every((g) => g > 4.9 && g < 9.1) && out.length && min(...out) > 1 && watched > 600 && B.model.hatched > 5 && B.model.hatched <= L.gone && voices.length >= when.length && voices.at(-1) > voices[0] && L.mesh.geometry.instanceCount <= 8, say({ when, gaps, far: min(...out), watched, hatched: B.model.hatched, voices }));
});

lifeStory('lives-on-the-comb', 'For two minutes he lives his life: at least four different things, never the same one twice running, through the arch and among the weed, slowly, over his own ground, never through his wall; and he never touches you.', () => {
  const e = healed(), B = e.brain, L = B.life, log = record('damage_taken'), did = [], P = broodSpot(0, 0.9); tp(P.x, P.y, P.z); let was = '', twice = false, far = 0, fast = 0, x = B.x, z = B.z, through = 0, wall = 9;
  for (let i = 0; i < 60 * 120; i++) { step(1); if (L.act !== was) { was = L.act; twice ||= did.at(-1) === L.name; did.push(L.name); } far = max(far, hypot(B.x, B.z)); fast = max(fast, hypot(B.x - x, B.z - z) * 60); x = B.x; z = B.z; if (L.name === 'arch') through += (B.x - B.arch.x) * B.arch.nx + (B.z - B.arch.z) * B.arch.nz > 0 ? 1 : 0; else wall = min(wall, B.ahead(B.x, B.z)); }
  return ok(new Set(did).size >= 4 && !twice && far < 1.6 && fast < 0.6 && through > 30 && !log.some((d) => d.targetId === PLAYER), say({ did, twice, far, fast, through, wall }));
});

lifeStory('has-them-all-again', 'Start a new run with half his eggs gone and young in the air: the next one finds him shut up in pearl by his arch, every egg back, nothing in the air, and he can be fought.', () => {
  const e = healed(), B = e.brain; B.life.gone = 20; step(120); const half = B.model.hatched; fresh({ bubbles: false, lash: false }); const f = brood(), F = f.brain; step(2);
  return ok(half > 1 && F.model.hatched === 0 && !F.life.young.length && !F.life.mesh.visible && F.move === 'alone' && !F.healed && F.sick > 0.5 && f.hp === f.maxHp && EGGS > 30 && abs(F.model.torn) === 0, say({ half, hatched: F.model.hatched, move: F.move, hp: f.hp }));
});
