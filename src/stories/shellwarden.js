// Stories: the Shellwarden's fight (src/shellwarden.js), the Paleshore's octopus, on shore number 7. Once she is well: ./shellwarden-life.js.
// Shared helpers are in ./kit.js; src/stories.js imports this file in order.

import { PLAYER } from '../events.js';
import { CONTENT } from '../content.js';
import { sfx, unlock as unlockAudio, loadPack, cueLog, freeVoices } from '../sfx.js';
import { rng } from '../jungle-land.js';
import { TRACKS } from '../song-track.js';
import { EVERY_ATTACK, G, V, checkAttack, fresh, holdJelly, hopper, jumps, offBeat, ok, record, shownWarnings, spare, startWarden, step, story, stub, tp, warden, wardenSpot } from './kit.js';

const SK = () => CONTENT.elites.shellwarden.skills, { sin, cos, hypot, abs, max, min, PI } = Math;
const hits = (log) => log.filter((d) => d.source === 'shellwarden' && d.targetId === PLAYER && !d.touch).map((d) => d.amount);
const say = (o) => JSON.parse(JSON.stringify(o, (_, v) => (typeof v === 'number' ? +v.toFixed(3) : v)));
const T = V(), ALL = [0, 1, 2, 3, 4, 5, 6, 7];
const swStory = (name, about, play, more = {}) => story('shore/shellwarden-' + name, { about, shore: true, setup() { fresh({ bubbles: false, lash: false }); }, play, ...more });
// put the held jelly at (x, z) from her spot
function put(e, x, z) { const P = G().player.position, B = e.brain; P.x = B.home.x + x; P.z = B.home.z + z; P.y = G().APT.jungle.land.at(P.x, P.z) + 0.001; }
// play one attack to its end (her being stuck is left to play); each(i) runs before every frame
function whole(e, each = () => {}, most = 900, fps = 60) {
  let began = false, n = 0;
  for (; n < most; n++) { each(n); G().GAME.step(1 / fps); began ||= e.state === 'windup'; if (began && e.state === 'idle') break; }
  e.cool = 1e9;
  return n;
}
// A jelly that reads the floor and nothing else: it sees a lane `late` s after it shows, swims at `pace` of its ordinary speed, never dashes or jumps, and goes the
// shortest way to somewhere none of the lanes it can see comes down on it, on the way there or after. How far it swam is `far`
function follower(e, { pace = 0.8, late = 0.25 } = {}) {
  const B = e.brain, p = G().player.cfg, v = p.walkSpeed * pace, r = (p.radius ?? 0.031) + 0.012; let x = B.px, z = B.pz; const F = { far: 0 };
  const under = (q, w, a, b) => { const dx = sin(q.yaw), dz = cos(q.yaw), s = (a - B.x) * dx + (b - B.z) * dz, off = abs((a - B.x) * dz - (b - B.z) * dx); return s > 0 && s < q.len + r && off < w / 2 + r; };
  F.swim = () => {
    if (B.move !== 'reach') return;
    const S = SK().reach, L = B.lanes.slice(0, B.laid).filter((q) => !q.done && B.t > q.born + late), d0 = hypot(x - B.x, z - B.z), a0 = Math.atan2(x - B.x, z - B.z); let best = null, cost = 1e9;
    for (let k = -30; k <= 30; k++) for (const dr of [0, 0.06, -0.06, 0.12]) {
      const d = d0 + dr, a = a0 + k * 0.035, gx = B.x + sin(a) * d, gz = B.z + cos(a) * d; if (d < 0.2 || d > 0.46) continue;
      const l = hypot(gx - x, gz - z); if (l >= cost) continue;
      if (L.every((q) => { const u = l < 1e-6 ? 1 : min(1, (q.at - B.t) * v / l); return !under(q, S.width, x + (gx - x) * u, z + (gz - z) * u); })) { best = [gx, gz, l]; cost = l; }
    }
    if (!best) { F.lost = (F.lost || 0) + 1; return; }
    const go = min(best[2], v / 60); if (go > 1e-6) { x += (best[0] - x) / best[2] * go; z += (best[1] - z) / best[2] * go; F.far += go; } put(e, x, z);
  };
  return F;
}

// swim that way with the real controls, whichever way the camera looks ((0, 0): stop)
function steer(dx, dz) { const { tpc, input } = G(), l = hypot(dx, dz), a = sin(tpc.yaw), b = cos(tpc.yaw); input.touchMove = l > 1e-3 ? { x: (dx * b - dz * a) / l, y: -(dx * a + dz * b) / l } : null; }
// A jelly that reads the floor, with the real controls: `late` s after a Warning stops following it, it swims whichever way, of 24 or none, keeps it out of all it has read. Call each frame
function reader(e, pace, late = 0.2) {
  const B = e.brain, P = G().player.position, v = G().player.cfg.walkSpeed * pace, r = 0.05; let hx = 0, hz = 0;
  const strip = (x, z, yaw, len, width) => (X, Z) => { const dx = sin(yaw), dz = cos(yaw), on = (X - x) * dx + (Z - z) * dz, off = abs((X - x) * dz - (Z - z) * dx); return on > -r && on < len + r ? max(0, width / 2 + r - off) : 0; };
  return () => {
    const x = P.x - B.home.x, z = P.z - B.home.z, S = SK(), read = [];
    if (B.move === 'thicket') B.blows.slice(0, B.planned).forEach((b, i) => { const g = B.grove[b.arm]; if (!b.done && b.w && B.t > b.born + (i < B.singles ? (b.at - b.born) * S.thicket.lock : 0) + late) read.push([b.at - B.t, strip(g.x, g.z, b.yaw, b.len, S.thicket.width)]); });
    for (const q of B.flings) if (q.on) { const T = S.shell, land = T.windup + T.flight; if (q.w && q.t > T.windup * T.lock + late) read.push([land - q.t, (X, Z) => max(0, T.radius + r - hypot(X - q.x, Z - q.z))]); if (q.lane && q.t > land + late) read.push([land + T.wait - q.t, strip(q.x, q.z, Math.atan2(q.dx, q.dz), q.long, T.width)]); }
    let best = [0, 0], cost = 1e9;
    for (let j = -1; j < 24; j++) {
      const a = j / 24 * 2 * PI, ux = j < 0 ? 0 : sin(a), uz = j < 0 ? 0 : cos(a); let c = (ux !== hx || uz !== hz ? 0.02 : 0) + (j < 0 ? 0 : 0.03);
      for (const [t, under] of read) { const s = max(0, t - 0.06), k = under(x + ux * v * s, z + uz * v * s); if (k) c += 5 + 10 * k; }
      const X = x + ux * v * 0.4, Z = z + uz * v * 0.4; c += 9 * (max(0, 0.35 - hypot(X - B.x, Z - B.z)) + max(0, hypot(X, Z) - 0.9)); if (c < cost) { cost = c; best = [ux, uz]; }
    }
    [hx, hz] = best; steer(hx, hz);
  };
}

swStory('sleeps-by-her-heap', "She has the stepped high ground to herself: asleep beside her heap of shells, eyes shut, till you come up onto it. Then one eye opens before the rest of her stirs, her colour runs back, and she is up on her arms.", () => {
  const { run } = G(), e = warden(), B = e.brain, M = B.model; step(30); const asleep = B.move, shut = B.pose.eye, hid = B.pose.hide, low = B.pose.y, H = B.hoard;
  const P = wardenSpot(0, 0.5); tp(P.x, P.y, P.z); holdJelly(); let looks = null, stirs = null;
  for (let k = 0; k < 170; k++) { step(1); if (looks === null && B.pose.eye > 0.7) looks = k; if (stirs === null && B.pose.hide < 0.4) stirs = k; }
  return ok(run.stage.elites.filter((o) => o.top === e.spec.top).length === 1 && asleep === 'asleep' && shut < 0.4 && hid > 0.6 && hypot(H.x, H.z) < 1 && looks !== null && looks < stirs && B.met && B.move !== 'asleep' && B.pose.y > low + 0.02 && Number.isFinite(M.eyeAt.y), say({ asleep, shut, hid, looks, stirs, move: B.move, heap: hypot(H.x, H.z) }));
});

swStory('every-attack-warns', "Each of her attacks shows a floor shape with a volume over it, the two filling together, builds no shader, and leaves no Warning behind.", () => {
  const out = {}, bad = [];
  for (const [name, a] of Object.entries(EVERY_ATTACK.shore.shellwarden)) { const r = out[name] = checkAttack('shellwarden', name, a); if (!(r.shown && r.filling && r.gone && r.newShaders === 0)) bad.push(name); }
  return ok(!bad.length, { bad, ...out });
});

swStory('picks-by-where-you-are', 'Past where she can throw, her arms come up round you or send ripples; far off she throws; close by she reaches; in between she sweeps an arm round for you to skip. The second attack and every third after it leaves her open, wherever you are: the Thicket and the long Reach by turns. Nothing comes twice running but a short Reach after the long one.', () => {
  const e = startWarden(null), B = e.brain, out = [];
  for (const d of [1, 1, 1, 0.6, 0.6, 0.6, 0.25, 0.25, 0.25, 0.42, 0.42, 0.42, 0.02, 0.02, 0.02]) { put(e, B.x + sin(B.yaw) * d, B.z + cos(B.yaw) * d); step(1); out.push(B.pick() + (B.long ? ' long' : '')); }
  return ok(out.join() === 'thicket,reach long,reach,shell,thicket,shell,rope,reach long,reach,rope,thicket,rope,shell,reach long,rope', { out });
});

swStory('reach-is-a-ripple', 'Reach: her eight arms go up, then come down one after another round her, each on the lane it showed, round and then back the other way, each round aimed at where you are by then. Stand still and each round hits once; read the floor and step in behind the arms and nothing touches you, at four fifths of your speed and a quarter of a second late, calm and angry, short and long, from any side.', () => {
  const S = SK().reach, e = startWarden('reach', { at: [0, 0.4] }), a = record('damage_taken'), B = e.brain; let up = 0, gaps = [], last = null, off = 0;
  B.arms.on((i, x, z) => { if (B.move !== 'reach') return; const q = B.lanes.slice(0, B.laid).filter((l) => l.arm === i && l.done).pop(); if (!q || B.t > q.at + 0.1) return; const dx = x - B.home.x - B.x, dz = z - B.home.z - B.z; off = max(off, abs(dx * cos(q.yaw) - dz * sin(q.yaw))); if (last !== null) gaps.push(B.t - last); last = B.t; });
  whole(e, () => { if (B.move === 'reach' && B.t > S.rear && B.t < S.windup - 0.15) up = max(up, ALL.filter((i) => !B.arms.planted(i)).length); });
  B.arms.steps.pop(); const stood = hits(a), out = {}, bad = [];
  for (const long of [false, true]) for (const angry of [false, true]) for (const at of [[0, 0.4], [0.3, 0.12], [-0.2, -0.33], [0.1, 0.27]]) {
    const f = startWarden(long ? 'long' : 'reach', { at, angry }), log = record('damage_taken'), F = follower(f); whole(f, F.swim);
    const k = `${long ? 'long ' : ''}${angry ? 'angry ' : ''}${at}`; out[k] = [hits(log).length, F.far, F.lost || 0]; if (hits(log).length) bad.push(k);
  }
  return ok(up === 8 && stood.length === S.laps && stood.every((d) => d === S.dmg) && off < 0.02 && !bad.length, say({ up, stood, off, gaps, bad, ...out }));
});

swStory('slaps-send-ripples', "Every slap of her Reach sends a ripple on past the end of the arm, more than twice as far. Stand anywhere out there, up on a ledge too, and each round of it hits you once, for less than an arm does; jump as it comes and it passes under you; in close, behind the arms, none of it touches you. When she is beaten the ones still running are gone.", () => {
  const S = SK().reach, out = {}, bad = [];
  // d from her toward `a`; hop: it reads the Warnings and jumps a fifth of a second before a ripple is there
  const play = (d, a, atk, angry, hop) => {
    const e = startWarden(null, { at: [0, 0.4], angry }), B = e.brain, log = record('damage_taken'); let air = 0, most = 0; B.force = atk; e.cool = 0;
    // (a jump is 0.6 s and 9 cm for a tap, up to 1.3 s and 20 cm held: the longest that is up as every ripple comes, or down again in time for the next)
    const here = (q) => abs(Math.atan2(sin(a - q.yaw), cos(a - q.yaw))) < PI / 8 + 0.15, due = () => [...(B.move === 'reach' ? B.lanes.slice(0, B.laid).filter((q) => !q.done && here(q)).map((q) => q.at + (d - q.len) / S.rippleSpeed - B.t) : []), ...B.ripples.all.filter(here).map((w) => (d - w.r) / S.rippleSpeed)].filter((t) => t > 0);
    const high = (L, t) => (0.09 + (L - 0.6) / 0.7 * 0.11) * 4 * max(0, t / L * (1 - t / L)), clears = (L) => due().every((t) => t > L + 0.25 || (high(L, t - 0.06) > 0.06 && high(L, t + 0.06) > 0.06)); let long = 1.3;
    const at = () => {
      put(e, B.x + sin(a) * d, B.z + cos(a) * d); most = max(most, B.ripples.all.length); if (!hop) return;
      if (air > 0) G().player.position.y += high(long, long - (air -= 1 / 60)); else if (due().some((t) => t < 0.2)) air = long = [1.3, 1.1, 0.95, 0.8, 0.7, 0.6].find(clears) || 0.6;
    };
    whole(e, at); for (let k = 0; k < 60; k++) { at(); step(1); } return { hits: hits(log), most, left: B.ripples.all.length, move: B.move };
  };
  for (const [d, a] of [[0.6, 0], [0.8, 0.4], [1, 2.2], [1.15, 4.2], [1.1, 3.1]]) for (const [atk, angry, laps] of [['reach', false, S.laps], ['long', false, S.longLaps], ['long', true, S.angryLongLaps]]) {
    const stay = play(d, a, atk, angry, false), hop = play(d, a, atk, angry, true), k = `${d} ${a} ${atk}${angry ? ' angry' : ''}`; out[k] = [stay.hits.join(), hop.hits.join(), stay.most];
    if (stay.hits.length !== laps || stay.hits.some((h) => h !== S.rippleDmg) || hop.hits.length || stay.left || stay.move === 'asleep') bad.push(k);
  }
  const e = startWarden('reach', { at: [0, 0.5] }), B = e.brain; step(60 * 4, () => B.ripples.all.length > 2); const ran = B.ripples.all.length; e.damage(1e6); step(2);
  return ok(!bad.length && S.ripple > 2 * S.reach && S.rippleDmg < S.dmg && ran > 2 && !B.ripples.all.length, say({ bad, ran, ...out }));
});

swStory('out-and-back', 'Out and back: an arm throws a shell at a circle where you are, and it lies there; then a lane fills from it to her and it is dragged home along it. A second follows the first. Stay and all of it hits; swim straight on and the first, thrown at where you are going, finds you; read each circle and lane as it stops, at +30% Move speed, and none does. The shells are back on the heap after.', () => {
  const S = SK().shell, e = startWarden('shell', { at: [0, 0.5] }), a = record('damage_taken'), B = e.brain, full = B.shells.lying.filter((l) => l.here).length; let sat = 0, held = 0;
  whole(e, () => {
    const s = B.flings.find((q) => q.on); if (!s) return;
    if (s.t > S.pick + 0.3 && s.t < S.windup - 0.02) held = max(held, s.at.distanceTo(B.arms.tip(s.a, T)));   // it sits in the arm that holds it
    if (s.t > S.windup + S.flight + 0.05 && s.t < S.windup + S.flight + 0.4) sat = max(sat, hypot(s.at.x - B.home.x - s.x, s.at.z - B.home.z - s.z));
  });
  const stood = hits(a); step(90); const back = !B.flings.some((s) => s.on) && B.shells.lying.filter((l) => l.here).length === full;
  const swim = (how) => { const f = startWarden('shell', { at: [0, 0.5], hold: false }), C = f.brain, b = record('damage_taken'), P = G().player.position; if (how === 'reads') stub(G().player.cfg, 'walkSpeed', G().player.cfg.walkSpeed * 1.3); const go = reader(f, 1); whole(f, () => { if (how === 'reads') return go(); const x = P.x - C.home.x, z = P.z - C.home.z, a = Math.atan2(x, z) + 0.4; steer(sin(a) * 0.55 - x, cos(a) * 0.55 - z); }); G().input.touchMove = null; return hits(b).length; }, on = swim('on'), reads = swim('reads');
  return ok(stood.length === 2 * S.throws && stood.every((d) => d === S.dmg || d === S.dragDmg) && sat < 0.01 && held < 0.06 && back && on > 0 && !reads, say({ stood, sat, held, back, on, reads }));
});

swStory('skipping-rope', "Skipping rope: one arm comes down flat, then sweeps round her over the salt like the hand of a clock, faster each round, stops, and swings back. Stand still and it hits you once each time it comes by, on the song's beat. Angry, a second arm comes down opposite the first and goes round with it.", () => {
  const S = SK().rope, out = {}, bad = [];
  for (const angry of [false, true]) for (const at of [[0, 0.42], [0.36, -0.2]]) {
    const e = startWarden('rope', { at, angry }), B = e.brain, log = record('damage_taken'), got = []; let W = null, off = 0, flat = 0, arms = 0, late = 0;
    whole(e, () => { if (hits(log).length > got.length) { got.push(B.t); off = max(off, offBeat()); } if (B.move !== 'rope') return; W = B.when; arms = max(arms, B.hands.filter((h) => B.t > h.falls && h.w).length); if (B.t > W.down + 0.3 && B.t < W.over - 0.1) flat = max(flat, B.arms.tip(W.a, T).y - G().APT.jungle.land.at(T.x, T.z)); });
    const gaps = W.passes.slice(1).map((p, i) => (p - W.passes[i]) / W.Q); if (got.length === W.passes.length) late = max(...got.map((t, i) => abs(t - W.passes[i]) * 60));
    const k = `${angry ? 'angry ' : ''}${at}`; out[k] = { hits: got.length, passes: W.passes.length, late, off, gaps, flat, arms, dmg: hits(log) };
    if (got.length !== W.passes.length || late > 1.05 || off > 1.5 || flat > S.height || arms !== (angry ? 2 : 1) || hits(log).some((d) => d !== S.dmg) || (!angry && gaps[1] >= gaps[0])) bad.push(k);
  }
  return ok(!bad.length, say({ bad, ...out }));
});

swStory('one-hop-clears-one-pass', "Hop each pass with the real jump, a tap or held all the way up, early or late, and the arm never touches you, calm and angry. However you jump one pass you are on the ground a quarter of a second and more before you must jump the next, at the song's own tempo.", () => {
  const S = SK().rope, Q = 60 / TRACKS.act3.bpm, out = {}, bad = []; startWarden(null, { at: [0, 0.42], hold: false }); const rows = jumps(S.height); let gap = 9;
  for (const [lead, hold, angry, at] of [[0.16, 0.02, false], [0.2, 0.1, true], [0.16, 2, false], [0.16, 2, true], [0.5, 0.3, true, [0.36, -0.2]], [1, 2, false, [-0.2, -0.33]]]) {
    const e = startWarden('rope', { at: at || [0, 0.42], hold: false, angry }), B = e.brain, log = record('damage_taken'); step(200, () => B.move === 'rope'); const P = B.when.passes, hop = hopper(P.map((t) => t - lead), hold); gap = min(gap, ...P.slice(1).map((t, i) => (t - P[i]) / B.when.Q));
    whole(e, () => { if (B.move === 'rope') hop(B.t); }); G().input.keys = new Set(); const k = `${lead} ${hold}${angry ? ' angry' : ''}`; out[k] = hits(log).length; if (out[k]) bad.push(k);
  }
  const left = spare(rows, gap * Q, 0.2);
  return ok(!bad.length && left >= 0.25 && gap >= 4 - 1e-6, say({ bad, left, gap, ...out }));
});

swStory('sweeps-on-her-own-ground', 'Wherever you stand on her high ground, as she sweeps and comes after you she keeps to level ground of her own, never over a drop, in a pool or on her heap, and her arm stops short of the heap.', () => {
  const out = [];
  for (let i = 0; i < 9; i++) {
    const a = i / 9 * PI * 2, e = startWarden('rope', { at: [sin(a) * 0.6, cos(a) * 0.6], angry: i % 2 === 1 }), B = e.brain, M = B.model, H = B.hoard; let drop = 0, at = 0, heap = 9, over = 9;
    whole(e, () => { const y = M.ground(B.x, B.z); at = max(at, hypot(B.x, B.z)); heap = min(heap, hypot(B.x - H.x, B.z - H.z)); for (let k = 0; k < 8; k++) drop = max(drop, abs(M.ground(B.x + sin(k * PI / 4) * 0.12, B.z + cos(k * PI / 4) * 0.12) - y));
      if (B.move === 'rope') for (const h of B.hands) if (h.was !== null && h.w) for (let r = 0.16; r < h.len; r += 0.04) over = min(over, hypot(B.x + sin(h.was) * r - H.x, B.z + cos(h.was) * r - H.z) - H.r); });
    out.push({ at, drop, heap, over });
  }
  return ok(out.every((o) => o.drop < 0.055 && o.at < 0.61 && o.heap > 0.28 && o.over > -0.02), say(out));
});

swStory('long-reach-leaves-her-stuck', 'The long Reach is three rounds. After it all eight arms are stuck flat to the salt for its whole opening while she tugs at them: nothing comes, her head is low, and your hits do their normal damage.', () => {
  const S = SK().reach, e = startWarden('long'), B = e.brain; step(60 * 20, () => B.move === 'stuck');
  step(20); const hp = e.hp; e.damage(10); const took = hp - e.hp, M = B.model, foot = B.arms.foot(0, T).clone(); let flat = 8, busy = 0, n = 20, head = 0, slid = 0;
  for (; n < 400 && B.move === 'stuck'; n++) { step(1); if (B.move === 'stuck' && B.t < B.secs - 0.3) { flat = min(flat, ALL.filter((i) => B.arms.planted(i)).length); head = max(head, M.chest.y - e.base.y); slid = max(slid, B.arms.foot(0, T).distanceTo(foot)); } busy += shownWarnings().floor.length; }
  return ok(abs(n / 60 - S.stuck) < 0.1 && took === 10 && !busy && flat === 8 && head < 0.12 && slid < 0.02, say({ secs: n / 60, took, busy, flat, head, slid }));
});

swStory('thicket-comes-up-round-you', "Thicket: all eight arms go down into the salt beside her and come up in a ring round you, close to her or out at the edge of her ground. One comes down on every beat, then all of them at once, and stand there and most of it hits. She can be hurt all the while. Then they lie in a knot where you were, nothing comes, and your hits do their normal damage; and then every arm is home, and none was ever seen on its way.", () => {
  const S = SK().thicket, out = {}, bad = [], M = warden().brain.model;
  for (const [x, z, angry] of [[0, 0.45, false], [0.85, 0, false], [0, -0.85, true]]) {
    const e = startWarden('thicket', { at: [x, z], angry }), B = e.brain, log = record('damage_taken'), got = []; let ring = null, off = 0, hp = 0, seen = 0, busy = 0;
    step(60 * 3, () => B.move === 'thicket' && B.t > B.when.up); ring = B.grove.map((g) => hypot(g.x - B.px, g.z - B.pz)); const all = B.grove.every((g) => g.put); hp = e.hp; e.damage(10); hp -= e.hp;
    whole(e, () => { if (hits(log).length > got.length) { got.push(B.t); off = max(off, offBeat()); }
      // between where it goes in and where it comes out, an arm is under the ground
      if (B.move === 'thicket') for (const A of B.arms.arms) if (A.mode === 'burrow' && A.w >= 1 && A.down >= 1) for (const n of [4, 5, 6]) if (A.P[n * 3 + 1] > M.ground(A.P[n * 3], A.P[n * 3 + 2]) - 0.02) seen++; });
    const secs = B.secs, was = e.hp; step(20); e.damage(10); const took = was - e.hp; step(60 * 4, () => { busy += shownWarnings().floor.length; return B.move !== 'stuck'; }); step(50); const home = B.arms.arms.filter((A) => A.mode !== 'burrow').length;
    const k = `${x} ${z}${angry ? ' angry' : ''}`; out[k] = { hits: got.length, off, near: min(...ring), far: max(...ring), all, hp, secs, took, busy, seen, home };
    if (!all || min(...ring) < 0.2 || max(...ring) > 0.45 || got.length < 6 || off > 1.5 || hp !== 10 || took !== 10 || busy || seen || home !== 8 || abs(secs - (angry ? S.angryStuck : S.stuck)) > 0.01) bad.push(k);
  }
  return ok(!bad.length, say({ bad, ...out }));
});

swStory('thicket-is-read-not-outrun', "Thicket, with the real controls and from five sides: a jelly with +30% Move speed that swims off each lane once it stops turning is hit by one blow in eight or less. One that only swims round and round, no faster than it was, is hit three times as often as that and more, and one that stays pressed against her as well: neither is a way out.", () => {
  const out = {}, sum = {};
  for (const angry of [false, true]) for (const how of ['reads', 'round', 'hugs']) {
    const got = []; for (const a0 of [0, 1.3, 2.6, 3.9, 5.2]) {
      const e = startWarden('thicket', { at: [sin(a0) * 0.5, cos(a0) * 0.5], angry, hold: false }), B = e.brain, log = record('damage_taken'), P = G().player.position; if (how === 'reads') stub(G().player.cfg, 'walkSpeed', G().player.cfg.walkSpeed * 1.3); const go = reader(e, 1);
      whole(e, () => { const x = P.x - B.home.x, z = P.z - B.home.z; if (how === 'reads') go(); else if (how === 'hugs') hypot(x - B.x, z - B.z) > 0.2 ? steer(B.x - x, B.z - z) : steer(0, 0); else { const a = Math.atan2(x, z) + 0.4; steer(sin(a) * 0.6 - x, cos(a) * 0.6 - z); } });
      G().input.touchMove = null; got.push(hits(log).length);
    }
    const k = `${how}${angry ? ' angry' : ''}`; out[k] = got; sum[k] = got.reduce((p, q) => p + q, 0);
  }
  const blows = 5 * (SK().thicket.blows + 1), fair = (a) => sum['reads' + a] <= blows / 8 && min(sum['round' + a], sum['hugs' + a]) > 3 * blows / 8;
  return ok(fair('') && fair(' angry'), say({ blows, ...out }));
});

swStory('rope-is-no-place-to-stand-outside', 'Skipping rope: swim out past the end of her arm and she throws a shell after you as she turns, and creeps after you till the arm reaches you again. In by the arm, where you hop it, no shell comes.', () => {
  const thrown = (off) => { const e = startWarden('rope', { at: [0, -0.35] }), B = e.brain, log = record('damage_taken'); let n = 0, far = 0, left = 0; const fling = B.fling; B.fling = function (...a) { n++; return fling.apply(this, a); }; whole(e, () => { if (B.move !== 'rope') return; if (off && B.t > B.when.down) { put(e, 0, 0.85); far = max(far, B.far); } if (B.t < B.when.over) left = B.far; }); delete B.fling; return { n, far, left, hits: hits(log).length }; }, out = thrown(true), by = thrown(false), S = SK().rope;
  return ok(out.n >= 1 && out.far > S.reach + 0.1 && out.left < S.reach && out.hits > 0 && !by.n, say({ out, by }));
});

swStory('real-bubbles-reach-her', "The jelly's own Bubbles find her and take her Health, from as far as a new jelly can reach, while she is stuck and while she isn't.", () => {
  const e = startWarden(null, { at: [0, 0.3], bubbles: true }), hp = e.hp; step(60 * 3); const up = hp - e.hp, f = startWarden('long', { at: [0, 0.3], bubbles: true }); whole(f, () => {}); const was = f.hp; step(100); return ok(up > 0 && f.hp < was, { up, stuck: was - f.hp });
});

swStory('frenzied', 'Under 65% Health she blanches and every wart on her stands up; then her ripples run both ways round at once, three shells go out and all come back, and a second arm sweeps round opposite the first. Her frenzy itself hurts nobody, and if she comes to it while her arms are stuck it is the first thing she does once she is loose.', () => {
  const S = SK(), e = startWarden(null), B = e.brain, log = record('damage_taken'); e.hp = e.maxHp * 0.6; let white = 0, horns = 0, saw = false; step(60 * 4, () => { saw ||= B.move === 'rage'; white = max(white, B.pose.blanch); horns = max(horns, B.pose.wart); return saw && B.move !== 'rage'; });
  const quiet = !hits(log).length, r = startWarden('reach', { angry: true }); let both = 0, laid = 0; whole(r, () => { const L = r.brain.lanes.slice(0, r.brain.laid); laid = max(laid, L.length); both = max(both, L.filter((q) => q.at === L[0]?.at).length); });
  const s = startWarden('shell', { angry: true, at: [0, 0.5] }); let out = 0, lanes = 0; whole(s, () => { out = max(out, s.brain.flings.filter((q) => q.on).length); lanes = max(lanes, s.brain.flings.filter((q) => q.on && q.lane).length); });
  const c = startWarden('rope', { angry: true }); let hands = 0; whole(c, () => { hands = max(hands, c.brain.hands?.filter((h) => h.w).length || 0); }); const q = startWarden('long', { angry: true }); whole(q); const stuck = q.brain.secs, rage = B.rage;
  const after = [24, 60].map((fps) => { const f = startWarden('long'), F = f.brain; whole(f); f.cool = F.secs - F.t; f.hp = f.maxHp * 0.6; let n = 0; while (n++ < 5 * fps && (F.move === 'stuck' || F.move === 'stand')) G().GAME.step(1 / fps); return F.move; });
  return ok(saw && white > 0.8 && horns > 1 && rage > 0.9 && quiet && both === 2 && laid === 8 * S.reach.angryLaps && out === S.shell.angryThrows && lanes >= 1 && hands === 2 && stuck === S.reach.angryStuck && after.join() === 'rage,rage', say({ after, saw, white, horns, rage, quiet, both, laid, out, lanes, hands, stuck }));
});

swStory('same-on-a-slow-phone', 'At 24, 30 and 60 frames a second each attack takes as long, hits as often and ends with her in the same place, and nothing of her flies off.', () => {
  const out = {}, bad = [];
  for (const [name, at] of [['reach', [0, 0.4]], ['long', [0, 0.4]], ['shell', [0, 0.5]], ['rope', [0, 0.42]], ['thicket', [0, 0.45]]]) {
    const rows = [24, 30, 60].map((fps) => {
      const e = startWarden(name, { at }), B = e.brain, log = record('damage_taken'); let far = 0; e.cool = 0; stub(G().run.elites, 'bump', () => {});      // (it is her we time: the jelly stays put, wherever she comes by)
      const n = whole(e, () => { B.arms.tip(0, T); far = max(far, T.distanceTo(e.base)); if (!Number.isFinite(T.x)) far = 99; }, fps * 12, fps);
      for (let i = 0; i < fps * 0.7; i++) G().GAME.step(1 / fps);
      return { hits: hits(log).join(), secs: n / fps, x: B.x, z: B.z, far };
    });
    out[name] = rows; const [a, b, c] = rows; if (new Set(rows.map((r) => r.hits)).size > 1 || !a.hits || max(a.secs, b.secs, c.secs) - min(a.secs, b.secs, c.secs) > 0.1 || max(hypot(a.x - c.x, a.z - c.z), hypot(b.x - c.x, b.z - c.z)) > 0.05 || rows.some((r) => r.far > 1)) bad.push(name);
  }
  return ok(!bad.length, say({ bad, ...out }));
});

swStory('soft-from-end-to-end', "Nothing of her moves in one piece. When you go round her, her eyes find you first, then her head turns, then the rest of her; she crawls in surges, not at one speed; a hit throws her head away from you; as her arms come down her head draws back from each and goes after it; and through every attack, at 24 and at 60 frames a second, her head never jumps.", () => {
  const e = startWarden(null, { at: [0, 0.4] }), B = e.brain, P = B.model.pose; step(60);
  // you are suddenly off to one side: when each has come half of its way
  const side = (a) => put(e, B.x + 0.4 * sin(a), B.z + 0.4 * cos(a)), a = B.yaw + 1.1, was = { eyes: B.gazeX, head: P.twist, body: B.yaw }, find = { eyes: 0, head: 0, body: 0 };
  for (let i = 1; i < 90; i++) { side(a); step(1); if (B.gazeX - was.eyes > 0.4) find.eyes ||= i; if (P.twist - was.head > 0.25) find.head ||= i; if (B.yaw - was.body > 0.55) find.body ||= i; }
  // on her way: how fast, at her slowest and her fastest once she is going
  const v = []; B.bout.go = false; B.bout.left = 0; for (let i = 0; i < 70; i++) { side(B.yaw); step(1); if (i > 15) v.push(B.speed); }
  const surge = max(...v) / max(0.01, min(...v));
  // hit: how far her head goes back, away from you
  step(60, () => side(B.yaw)); const lean = P.leanz; let back = 0; e.damage(5); for (let i = 0; i < 20; i++) { side(B.yaw); step(1); back = max(back, lean - P.leanz); }
  // through each attack: how far her head goes after an arm, and the most its speed changes in a sixtieth of a second
  const jump = {}, bad = []; let after = 0, before = 0;
  for (const fps of [60, 24]) for (const name of ['long', 'shell', 'rope', 'thicket']) {
    const f = startWarden(name, { at: [0, 0.45] }), C = f.brain, M = C.model, now = V(), old = V(), go = V(), went = V(); let most = 0, n = 0; f.cool = 0;
    whole(f, () => { M.spot(0, 0.12, 0.03, now); go.subVectors(now, old).multiplyScalar(fps / 60); if (n++ > 1) most = max(most, go.distanceTo(went) * fps / 60); went.copy(go); old.copy(now);
      if (fps === 60 && name === 'long' && C.move === 'reach') { const q = C.lanes[0], w = M.pose.leanx * sin(q.yaw - C.yaw) + M.pose.leanz * cos(q.yaw - C.yaw); if (C.t < q.at - 0.05 && C.t > q.at - 0.25) before = min(before, w); if (C.t > q.at && C.t < q.at + 0.2) after = max(after, w); } }, fps * 12, fps);
    jump[`${name} ${fps}`] = most; if (most > 0.02) bad.push(`${name} ${fps}`);
  }
  return ok(find.eyes && find.eyes < find.head && find.head < find.body && surge > 1.4 && back > 0.06 && before < -0.03 && after > 0.1 && !bad.length, say({ find, surge, back, before, after, bad, ...jump }));
});

swStory('stays-on-her-ground', 'Two minutes of fighting a jelly that swims all round her high ground, calm and then angry: she never leaves her level ground, never runs into her heap, uses every attack, gets no new shader, and is never quite still.', () => {
  const { APT } = G(), e = startWarden(null, { at: [0, 0.4] }), B = e.brain, M = B.model, R = rng(11), did = {}; e.cool = 0; let off = 0, heap = 9, still = 0, worst = 0, x = 0, z = 0.4, gx = 0, gz = 0.4, was = null, bad = 0, py = 0; G().GAME.render(); const built = APT.renderer.info.programs.length;
  for (let k = 0; k < 60 * 120; k++) {
    if (hypot(gx - x, gz - z) < 0.02) { const a = R() * PI * 2, d = 0.15 + 0.6 * R(); gx = sin(a) * d; gz = cos(a) * d; } const l = hypot(gx - x, gz - z) || 1, v = 0.3 / 60; x += (gx - x) / l * min(l, v); z += (gz - z) / l * min(l, v); put(e, x, z);
    if (k === 60 * 60) e.hp = e.maxHp * 0.6;
    step(1); if (B.move !== was) { was = B.move; did[was] = (did[was] || 0) + 1; }
    off = max(off, abs(M.ground(B.x, B.z)), hypot(B.x, B.z) - 0.55); heap = min(heap, hypot(B.x - B.hoard.x, B.z - B.hoard.z));
    if (abs(M.chest.y - py) < 1e-6) worst = max(worst, ++still); else still = 0; py = M.chest.y; if (!Number.isFinite(M.chest.x + M.eyeAt.y)) bad++;
    if (k % 300 === 0) G().GAME.render();
  }
  return ok(off < 0.065 && heap > 0.28 && !bad && worst < 5 && did.reach > 3 && did.thicket > 2 && did.shell > 2 && did.rope > 2 && did.stuck > 2 && did.rage === 1 && APT.renderer.info.programs.length === built, say({ off, heap, bad, worst, did, built, now: APT.renderer.info.programs.length }));
});

swStory('beaten-she-is-well', "Beaten, she isn't broken: she lies down among her arms, and the mark drains out of her from their tips to her head. Her river comes down by itself, no Warning is left, nothing of hers hurts you, and she gets up well.", () => {
  const { run, APT } = G(), J = APT.jungle, e = startWarden('shell', { at: [0, 0.5] }), B = e.brain, M = B.model; step(80); const mid = shownWarnings().floor.length, log = record('damage_taken'), was = J.waking[e.spec.top];
  e.damage(1e6); step(6); const left = shownWarnings(), lying = B.move; let low = 9, line = [], n = 0; for (; n < 60 * 9 && B.move === 'heal'; n++) { step(1); low = min(low, M.chest.y - e.base.y); if (n % 30 === 0) line.push(M.line); }
  step(120); const rises = line.filter((v) => v > -1).every((v, i, a) => !i || v >= a[i - 1]);
  return ok(mid > 0 && !was && J.waking[e.spec.top] && lying === 'heal' && !left.floor.length && !left.volume.length && rises && B.sick === 0 && M.rage === 0 && M.hope === 1 && B.shells.sick === 0 && !hits(log).length && !run.elites.alive.includes(e) && B.healed, say({ mid, river: [was, J.waking[e.spec.top]], lying, secs: n / 60, low, line, sick: B.sick, rage: M.rage, hope: M.hope, move: B.move }));
});

swStory('gives-up-when-you-leave', 'Swim off her high ground in the middle of an attack and she stops: her Warnings go, her shell is put back, and she crawls to her spot and curls up asleep. Leave while her arms are stuck or knotted and they let go at once and go with her.', () => {
  const out = [];
  for (const [atk, t] of [['long', 80], ['shell', 95], ['rope', 60], ['rope', 260], ['thicket', 240]]) { const e = startWarden(atk, { at: [0, 0.45] }), B = e.brain; step(t); const shown = shownWarnings().floor.length, P = wardenSpot(0, -2.4); tp(P.x, P.y, P.z); step(60); const w = shownWarnings(); step(60 * 14, () => B.move === 'asleep'); out.push({ shown, left: w.floor.length + w.volume.length, state: e.state, move: B.move, home: hypot(B.x, B.z), out: B.flings.filter((s) => s.on).length }); }
  const held = ['long', 'thicket'].map((atk) => { const e = startWarden(atk, { at: [0, 0.45] }), B = e.brain; step(60 * 20, () => B.move === 'stuck'); step(30); const were = B.arms.arms.map((A) => A.mode), P = wardenSpot(0, -2.4); tp(P.x, P.y, P.z); step(36); return { atk, were: were.filter((m) => m === 'burrow' || m === 'stuck').length, still: B.arms.arms.filter((A, i) => A.mode === were[i]).length, move: B.move }; });
  return ok(held.every((h) => h.were === 8 && !h.still) && out.every((o) => o.shown > 0 && !o.left && o.state === 'idle' && o.move === 'asleep' && o.home < 0.05 && !o.out), say({ held, out }));
});

swStory('a-new-run-starts-her-afresh', 'Start a new run in the middle of any of her attacks, or once she is well: the next one finds her asleep, marked, her heap whole, nothing of the last one lying about, and no more things in the scene than before.', () => {
  const out = [], { APT } = G(), count = () => { let n = 0; APT.scene.traverse(() => n++); return n; }; fresh({ bubbles: false, lash: false }); step(2); const all = count(), heap = warden().brain.shells.lying.filter((l) => l.here).length, geos = APT.renderer.info.memory.geometries;
  for (const [atk, t, dead] of [['long', 90], ['shell', 100], ['shell', 130], ['rope', 70], ['rope', 260], ['thicket', 240], ['thicket', 200, true], [null, 20, true]]) {
    const e = startWarden(atk, { at: [0, 0.45] }); step(t); if (dead) { e.damage(1e6); step(60 * 9); }
    fresh({ bubbles: false, lash: false }); step(2); const B = warden().brain, w = shownWarnings(); out.push({ left: w.floor.length + w.volume.length, move: B.move, sick: B.sick, hope: B.model.hope, line: B.model.line, flings: B.flings.filter((s) => s.on).length, heap: B.shells.lying.filter((l) => l.here).length, more: count() - all });
  }
  return ok(out.every((o) => !o.left && o.move === 'asleep' && o.sick > 0.5 && !o.hope && o.line < 0 && !o.flings && o.heap === heap && o.more <= 0), say({ heap, geos: [geos, APT.renderer.info.memory.geometries], out }));
});

swStory('her-sounds-are-recordings', 'Every sound role in her pack plays a real recording when its cue is called, and her fight and her healing play every one of them.', async () => {
  unlockAudio(); const loaded = await loadPack('elite-shellwarden'), packs = await (await fetch('/assets/audio/packs.json')).json(), wait = (ms) => new Promise((r) => setTimeout(r, ms)), roles = Object.entries(packs['elite-shellwarden'].roles);
  await wait(1500); const missing = [];
  for (const [role, r] of roles) { freeVoices(); const log = cueLog(() => 0); sfx[r.cue[0]](...r.cue.slice(1)); cueLog(null); if (!log.some((c) => c.cue === role && c.recorded)) missing.push(role); await wait(450); }
  const log = cueLog(() => 0), calls = new Set(), was = {};
  for (const n of new Set([...roles.map(([, r]) => r.cue[0])])) { was[n] = sfx[n]; sfx[n] = (...a) => { calls.add(n === 'shellCall' ? n + ' ' + a[0] : n); return was[n].apply(sfx, a); }; }
  try { for (const [atk, at] of [['long', [0, 0.4]], ['shell', [0, 0.5]], ['rope', [0, 0.4]], ['thicket', [0, 0.4]]]) { const e = startWarden(atk, { at }); whole(e); step(130); } const e = startWarden(null, { angry: true }); e.damage(20); step(5); e.damage(1e6); step(60 * 7); } finally { Object.assign(sfx, was); cueLog(null); }
  const want = roles.map(([, r]) => (r.cue[0] === 'shellCall' ? 'shellCall ' + r.cue[1] : r.cue[0])).filter((c) => !calls.has(c));
  return ok(loaded && !missing.length && !want.length, { loaded, missing, want, played: [...calls] });
});

swStory('drawn-as-fine-as-it-shows', 'On a phone she and her heap take under 36,000 triangles from the play camera and under 15,000 from 2.5 m off, all of her out to the tips of her arms still there; close up on a big screen she is drawn whole; and where two ways of drawing her meet she keeps to one.', () => {
  const e = startWarden(null), B = e.brain, M = B.model.mesh, all = [M, ...B.shells.beds.map((b) => b.mesh)], cam = G().APT.camera.clone(), P = M.geometry.attributes.position, I = M.geometry.index;
  const from = (d, height) => all.reduce((n, m) => { cam.position.copy((m.boundingSphere || m.geometry.boundingSphere).center); cam.position.y += d; cam.updateMatrixWorld(); m.onBeforeRender({ domElement: { height } }, null, cam); return n + m.geometry.drawRange.count / 3 * (m.count ?? 1); }, 0);
  const reach = () => { const { start, count } = M.geometry.drawRange; let r = 0; for (let i = start; i < start + count; i++) r = max(r, hypot(P.getX(I.getX(i)), P.getZ(I.getX(i)))); return r; };
  const near = from(0.4, 1440), wide = reach(), play = from(1.2, 585), same = reach(), far = from(2.5, 585), still = reach(), edge = 585 / 2 * cam.projectionMatrix.elements[5] / 260;
  from(edge * 0.99, 585); const held = from(edge * 1.04, 585) === play; from(edge * 1.2, 585); const kept = from(edge * 1.04, 585) === far;
  return ok(near > 70000 && play < 36000 && far < 15000 && same === wide && still === wide && held && kept, say({ near, play, far, wide, same, still, held, kept }));
});
