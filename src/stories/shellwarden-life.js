// Stories: the Shellwarden once she is well (src/shellwarden-life.js), on shore number 7. Her fight: ./shellwarden.js.
// Shared helpers are in ./kit.js; src/stories.js imports this file in order.

import { PLAYER } from '../events.js';
import { G, fresh, noChests, ok, record, startWarden, step, story, tp, warden, wardenSpot } from './kit.js';

const { sin, cos, hypot, abs, max } = Math;
const say = (o) => JSON.parse(JSON.stringify(o, (_, v) => (typeof v === 'number' ? +v.toFixed(3) : v)));
const lifeStory = (name, about, play) => story('shore/shellwarden-' + name, { about, shore: true, setup() { fresh({ bubbles: false, lash: false }); }, play });
// beat her, and wait till she's well and living her life. `act`: she does only that
function healed(act, at = [0, 0.45]) {
  const e = startWarden(null, { at }), B = e.brain, L = B.life; e.damage(1e6); step(60 * 20, () => L.run); noChests();
  if (act) { L.shy = 1e9; L.run = (function* () { for (;;) yield* L.do(act); })(); }
  return e;
}
// put the held jelly `d` m from her, `a` rad round from where it is now
function near(e, d, a = 0) { const B = e.brain, P = G().player.position, y = Math.atan2(P.x - B.home.x - B.x, P.z - B.home.z - B.z) + a; P.x = B.home.x + B.x + sin(y) * d; P.z = B.home.z + B.z + cos(y) * d; P.y = G().APT.jungle.land.at(P.x, P.z) + 0.001; }
// every shell there is, wherever it is: in the heap, on a crab, left lying by one, in her arm, or put down beside the heap
function count(B) {
  const { shells, kin, life } = B, worn = kin.crabs.filter((c) => c.on && !c.bare).length, left = kin.empties.filter((q) => q.on).length;
  return shells.lying.filter((s) => s.here).length + shells.loose.filter((l) => l.on).length + worn + left;
}

lifeStory('hands-a-shell-down-the-line', "Well again, the first thing she does is give a shell away: an arm takes one off the heap and holds it out low, the three crabs line up biggest first, and each moves into the one before it left. All three end in bigger shells, the little one goes back beside the heap, no shell is ever lost or doubled, and it takes under a minute.", () => {
  const e = healed(), B = e.brain, L = B.life, K = B.kin.crabs, all = B.shells.lying.length + 3, was = K.map((c) => c.shell); let lost = 0, run = 0, n = 0, line = null, first = null;
  for (; n < 60 * 70 && !L.given; n++) { step(1); if (B.move !== 'stroll') first ||= B.move; run = count(B) === all ? 0 : run + 1; lost = max(lost, run); if (!line && L.held >= 0 && L.lined()) line = K.map((c) => hypot(c.x - L.hand.x + B.home.x, c.z - L.hand.z + B.home.z)); }   // (a shell changes hands over one frame: both draw it)
  step(120); const now = K.map((c) => c.shell);
  return ok(first === 'give' && L.given === 1 && n < 60 * 60 && now.every((s, i) => s > was[i]) && lost <= 1 && count(B) === all && line && line[0] < line[1] && line[1] < line[2] && L.held < 0 && !B.kin.empties.some((q) => q.on), say({ first, secs: n / 60, was, now, lost, line, all, count: count(B) }));
});

lifeStory('hides-among-the-stones', "She sinks down and takes the colour of the stones, one gold eye still open and on you, for as long as you keep away. Come right up to her and she shows again with a start; and you're not hurt.", () => {
  const e = healed('hide'), B = e.brain, L = B.life, log = record('damage_taken'); near(e, 0.6); step(60 * 12, () => L.hid); step(90);
  const M = B.model.pose, hid = M.hide, open = M.eye, low = M.y, round = []; for (const a of [0.5, -1]) { near(e, 0.6, a); step(90); round.push(M.lookx); } const still = L.hid;
  near(e, 0.22); step(30); const pale = M.blanch, wide = M.eye; near(e, 0.6); step(60); const now = M.hide;
  return ok(hid > 0.95 && open > 0.2 && abs(round[0] - round[1]) > 0.3 && still && pale > 0.4 && wide > 1.1 && now < 0.05 && M.y > low + 0.02 && !log.some((d) => d.targetId === PLAYER), say({ hid, open, round, still, pale, wide, now }));
});

lifeStory('lays-an-arm-on-you', "Come up to her and stay a moment and she lays the end of one arm on you, very lightly, and takes it back. It doesn't hurt or push you, and she doesn't do it again for a good while.", () => {
  const e = healed(), B = e.brain, L = B.life, log = record('damage_taken'), push = record('knockback'), P = G().player.position; step(60 * 70, () => L.given); near(e, 0.9); L.shy = 0; step(60);
  let met = null, close = 9, over = 0, x = 0, z = 0, moved = 0; const C = B.model.chain;
  for (let k = 0; k < 60 * 60 && over < 60 * 20; k++) {
    if (B.move !== 'touch' && met === null) near(e, 0.31); step(1);
    if (B.move === 'touch') { if (met === null) { met = k / 60; x = P.x; z = P.z; } moved = max(moved, hypot(P.x - x, P.z - z)); for (let n = 0; n < C.length; n += 4) close = Math.min(close, hypot(C[n] - P.x, C[n + 1] - L.jelly.y, C[n + 2] - P.z)); } else if (met !== null) over++;
  }
  const again = L.touched; return ok(met !== null && again === 1 && close < 0.045 && moved < 1e-3 && !log.some((d) => d.targetId === PLAYER) && !push.some((d) => d.targetId === PLAYER), say({ met, again, close, moved, hits: log.length }));
});

lifeStory('lives-on-her-own-ground', 'For two minutes she lives her life: at least three different things, never one of the last two again, each somewhere new, slowly, on her own level ground and never through her heap. She tries shells on and cleans them and every one is always somewhere; nothing jumps, and she hurts nobody.', () => {
  const e = healed(), B = e.brain, L = B.life, away = wardenSpot(0, -1.5), log = record('damage_taken'), all = B.shells.lying.length + 3, did = [], bad = []; tp(away.x, away.y, away.z);
  let was = '', far = 0, low = 0, heap = 9, fast = 0, lost = 0, run = 0, jump = 0, x = B.x, z = B.z, held = -1, h = { x: 0, y: 0, z: 0 };
  for (let k = 0; k < 60 * 120; k++) {
    step(1); if (B.move !== was) { was = B.move; if (was !== 'stroll') { if (did.slice(-2).includes(was)) bad.push('again: ' + was); did.push(was); } }
    far = max(far, hypot(B.x, B.z)); low = max(low, abs(B.model.ground(B.x, B.z))); heap = Math.min(heap, hypot(B.x - L.hx, B.z - L.hz)); fast = max(fast, hypot(B.x - x, B.z - z) * 60); x = B.x; z = B.z;
    run = count(B) === all ? 0 : run + 1; lost = max(lost, run); if (L.held >= 0 && L.held === held) jump = max(jump, hypot(L.hand.x - h.x, L.hand.y - h.y, L.hand.z - h.z) * 60); held = L.held; h = { x: L.hand.x, y: L.hand.y, z: L.hand.z };
  }
  return ok(!bad.length && new Set(did).size >= 3 && far < 0.6 && low < 0.05 && heap > 0.4 && fast < 0.1 && lost <= 1 && jump < 1.2 && !log.some((d) => d.targetId === PLAYER), say({ did, bad, far, low, heap, fast, lost, jump }));
});

lifeStory('puts-it-all-back', 'Start a new run while she has a shell in her arm and the crabs are changing theirs: the next one finds her asleep, every shell back on the heap, no crab about and nothing in the air. On a slow phone (24 frames a second) the crabs still all get their shells.', () => {
  const out = []; for (const when of ['held', 'swap']) {
    const e = healed(), L = e.brain.life, K = e.brain.kin.crabs; step(60 * 70, () => (when === 'held' ? L.held >= 0 : K[1].act >= 2)); const mid = when === 'held' ? L.held >= 0 : !!K[1].act;
    fresh({ bubbles: false, lash: false }); step(5); const B = warden().brain; out.push({ mid, move: B.move, here: B.shells.lying.every((s) => s.here), loose: B.shells.loose.filter((l) => l.on).length, crabs: B.kin.crabs.filter((c) => c.on).length, empties: B.kin.empties.filter((q) => q.on).length });
  }
  const e = healed(), L = e.brain.life, K = e.brain.kin.crabs, was = K.map((c) => c.shell); for (let n = 0; n < 24 * 60 && !L.given; n++) G().GAME.step(1 / 24);
  const slow = L.given === 1 && K.every((c, i) => c.shell > was[i]);
  return ok(out.every((o) => o.mid && o.move === 'asleep' && o.here && !o.loose && !o.crabs && !o.empties) && slow, say({ out, slow }));
});
