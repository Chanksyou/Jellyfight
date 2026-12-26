// Stories: the Paleshore's the Shellkin, the Sleepers and the sea sparks (src/shore-shells.js), played on shore number 7 (`shore: true`). Shared helpers are in ./kit.js; src/stories.js imports this file in order.
import { G, V, fresh, ok, record, spawn, step, story, stub, tp } from './kit.js';
import { walker } from './shore-alive.js';
import { bus } from '../events.js';
import { PLAY, rng } from '../jungle-land.js';
import { PerspectiveCamera } from 'three';

const shore = () => G().APT.jungle, life = () => shore().parts.find((p) => p.kin), kin = () => life().kin, brood = () => life().brood, r2 = (v) => +v.toFixed(2), far = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const awake = (c) => shore().parts.find((p) => p.kin).kin.ctx.awakeAt(c.x, c.z) > 0.6;      // (by a living spring it is so from the first second)
const stand = (x, z) => { tp(x, shore().land.at(x, z) + 0.01, z, 0); step(1); };
const setup = () => { fresh({ elites: false, bubbles: false, lash: false }); stub(kin(), 'find', () => {}); shore().sleep(); };      // (without the empty shell a night begins with: these bring their own)
const done = (result) => { G().enemies.clear(); shore().sleep(); G().GAME.render(); return result; };
// the first family, all of them out and about, with the jelly well away
const family = () => { const K = kin(), H = K.homes[0]; stand(H.x + 0.9, H.z); for (const c of H.kin) { c.scare = 0; c.mode = 'feed'; c.wait = 99; } step(70); return H.kin; };
// the jelly goes to (x, z) over n frames, on its own feet
const go = (x, z, n) => { const { player } = G(), p = player.position, X = p.x, Z = p.z; step(n, (i) => { p.x = X + (x - X) * (i + 1) / n; p.z = Z + (z - Z) * (i + 1) / n; p.y = shore().land.at(p.x, p.z) + 0.01; player.velocity.set(0, 0, 0); return false; }); };
// a husk on the salt beside the first family, without waiting for a bug to leave one
const husk = () => { const K = kin(), H = K.homes[0], L = shore().land; for (let i = 0; i < 400; i++) { const a = i * 2.4, d = 0.15 + i * 0.0015, x = H.x + Math.cos(a) * d, z = H.z + Math.sin(a) * d; if (K.leave({ pos: V(x, L.at(x, z) + 0.03, z), r: 0.034 })) return K.husks[0]; } return null; };
const until = (what, most = 1800) => step(most, () => what()) < most;

story('shore/shellkin-hide-and-look-out-again', {
  about: 'The Shellkin get out of the way of a jelly that comes on, and snap shut, with a click, only when it is right upon them, when it lands hard near by or when a bug goes over them. Their eyes come out first, and soon. A jelly that keeps still may watch them.',
  shore: true,
  setup,
  play() {
    const L = shore().land, clicks = record('shore_sound'), all = family(), H = kin().homes[0], out = () => all.filter((c) => c.out > 0.6).length, before = out(), c = all[0], q = all[1]; for (const o of all) o.tired = 0; const from = { x: q.x, z: q.z }; let dodged = 0, up = 1; go(q.x + 0.32, q.z, 60); for (let i = 0; i < 40; i++) { go(q.x + 0.32 - 0.003 * Math.min(i, 38), q.z, 1); dodged = Math.max(dodged, far(q, from)); up = Math.min(up, q.out); }
    family(); for (const o of all) o.tired = 99; go(c.x + 0.05, c.z, 30); step(8); const shut = c.out < 0.15 && c.eyes < 0.15, tapped = clicks.filter((s) => s.what === 'shell-tap').length; let eyes = 0, body = 0;
    step(700, (i) => { if (!eyes && c.eyes > 0.6) eyes = i; if (c.out > 0.6) { body = i; return true; } if (eyes && c.mode === 'rest') { c.mode = 'feed'; c.wait = 99; } return false; });
    const near = Math.hypot(G().player.position.x - c.x, G().player.position.z - c.z);
    family(); const by = all.filter((o) => far(o, c) < 0.35); bus.emit('land', { pos: V(c.x + 0.05, L.at(c.x + 0.05, c.z), c.z), drop: 0.2 }); step(12); const landed = by.filter((o) => o.out > 0.6).length;
    family(); const e = spawn('roach', V(c.x + 0.1, L.at(c.x + 0.1, c.z) + 0.01, c.z), { still: true }); step(20); const bug = c.out;
    return done(ok(before === all.length && dodged > 0.05 && up > 0.6 && shut && tapped > 0 && eyes > 35 && eyes < 130 && body > eyes + 10 && near < 0.24 && landed === 0 && bug < 0.2 && !e.dead, { before, dodged: r2(dodged), up: r2(up), shut, tapped, eyes, body, near: r2(near), landed, bug: r2(bug) }));
  },
});

story('shore/shellkin-tap-back', {
  about: 'When light runs by in the cracks, the Shellkin it passes knock on their shells, each a moment after it, and not again for some seconds.',
  shore: true,
  setup,
  play() {
    const all = family(), H = kin().homes[0]; for (const c of all) { c.mode = 'rest'; c.wait = 99; } step(60);
    const n = kin().taps, at = []; let last = n; shore().weave.pulse(H.x, H.z, 1); step(150, (i) => { if (kin().taps > last) { last = kin().taps; at.push(i); } return false; });
    const told = all.filter((c) => c.quiet > 0), was = told.map((c) => c.quiet), back = told.length; shore().weave.pulse(H.x, H.z, 1); step(60); const again = told.filter((c, i) => c.quiet > was[i]).length;      // (one that the first light missed may answer the next)
    return done(ok(back >= 3 && back <= all.length && at.length >= 2 && again === 0, { back, at, again }));
  },
});

story('shore/the-shell-chain', {
  about: 'A bug that falls may leave its husk (never two in a row, never one cleared away silently, never more than two waiting). The Shellkin line up behind it from the biggest to the smallest, all swap within a second, each into the shell of the one before, and the smallest shell is left empty.',
  shore: true,
  setup,
  play() {
    const { enemies } = G(), K = kin(), L = shore().land, H = K.homes[0], sounds = record('shore_sound'); family(); stand(H.x + 1.1, H.z);
    const spot = husk(); const at = V(spot.x, L.at(spot.x, spot.z) + 0.01, spot.z); shore().sleep(); stand(H.x + 1.1, H.z);
    const fell = (silent) => { enemies.kill(spawn('roach', at, { still: true }), silent); step(2); return K.husks.length; };
    K.since = 99; for (let i = 0; i < 6; i++) fell(true); const silent = K.husks.length;
    K.since = 0; for (let i = 0; i < 6; i++) fell(false); const soon = K.husks.length; let kills = 0; while (!K.husks.length && kills < 40) { K.since = 99; fell(false); kills++; }
    const one = K.husks[0]; if (!one) return done(ok(false, { silent, soon, kills }));
    for (let i = 0; i < 20; i++) { K.since = 99; fell(false); } const most = K.husks.length; K.husks.slice(1).forEach((s) => K.shells.splice(K.shells.indexOf(s), 1)); K.husks.length = 1;
    const met = until(() => K.chain?.phase === 'still'), line = met ? [...K.chain.line] : [], was = line.map((c) => c.shell), sizes = line.map((c) => c.S), smaller = sizes.every((s, i) => !i || s < sizes[i - 1]);
    until(() => K.chain?.phase === 'swap'); const took = step(300, () => K.chains > 0), along = line.every((c, i) => c.shell === (i ? was[i - 1] : one) && c.shell.owner === c), left = was.at(-1), bigger = line.every((c, i) => c.shell.q > was[i].q);
    const heard = sounds.filter((s) => s.what === 'shell-swap').length; step(400); const walked = line.filter((c) => Math.hypot(c.x - left.x, c.z - left.z) > 0.06).length;
    return done(ok(silent === 0 && soon === 0 && most <= 2 && met && line.length >= 3 && line.length <= 6 && smaller && took <= 62 && along && bigger && !left.owner && !left.sunk && K.shells.includes(left) && heard === 1 && walked >= 2, { silent, soon, kills, most, met, line: line.length, smaller, took, along, bigger, left: !left?.owner, heard, walked }));
  },
});

story('shore/the-shell-chain-survives-a-barge-in', {
  about: 'If the jelly lands beside the line, or kicks the husk along, the Shellkin hide, come out again, line up behind it where it lies now, and finish.',
  shore: true,
  setup,
  play() {
    const K = kin(), L = shore().land, H = K.homes[0]; family(); stand(H.x + 1.1, H.z); const h = husk(); if (!h) return done(ok(false, 'no husk'));
    const met = until(() => K.chain?.phase === 'gather'); step(40); const x = h.x, z = h.z;
    bus.emit('land', { pos: V(h.x, L.at(h.x, h.z), h.z), drop: 0.25 }); step(12); const hid = K.kin.filter((c) => c.line && c.scare > 0).length, swaps = K.swaps, done0 = K.chains;
    go(h.x + 0.1, h.z, 20); go(h.x + 0.02, h.z, 20); const kicked = Math.hypot(h.x - x, h.z - z); go(h.x + 0.9, h.z, 40);
    const finished = until(() => K.chains > 0, 5400), whole = K.kin.every((c) => c.shell.owner === c) && new Set(K.kin.map((c) => c.shell)).size === K.kin.length;
    return done(ok(met && hid >= 3 && swaps === 0 && done0 === 0 && kicked > 0.01 && finished && whole && h.owner, { met, hid, swaps, kicked: r2(kicked), finished, whole, worn: !!h.owner, broken: K.broken, why: K.why }));
  },
});

story('shore/shellkin-keep-to-the-salt', {
  about: 'Over minutes no Shellkin walks into the water, off the map or up a wall of rock, and none stays on a road: it is over it and gone; and they are up and walking whether the ground is awake or asleep.',
  shore: true,
  setup,
  play() {
    const K = kin(), M = shore(), L = M.land, { player, tpc } = G(), view = { player, foes: [], camera: tpc.camera }; stand(M.stage.start[0], M.stage.start[2]);
    const road = K.kin.map(() => 0); let bad = 0, longest = 0;
    const live = (s) => { const n = [0, 0], w = [0, 0]; for (let i = 0; i < s * 60; i++) { K.update(1 / 60, view); for (const c of K.kin) { const a = +(c.awake > 0.5); n[a]++; if (c.go > 0.3) w[a]++; if (i % 6) continue; if (L.shore(c.x, c.z) < 0 || Math.max(Math.abs(c.x), Math.abs(c.z)) > PLAY || !K.may(c.x, c.z)) bad++; road[c.i] = K.may(c.x, c.z) === 1 ? road[c.i] + 0.1 : 0; longest = Math.max(longest, road[c.i]); } } return w.map((v, a) => r2(v / Math.max(1, n[a]))); };
    const many = K.kin.length, [asleep] = live(60);
    // one that finds itself on a road goes off it
    let way = null; for (const line of L.roads) for (const [x, z] of line) if (!way && K.may(x, z) === 1 && K.homes.some((h) => Math.hypot(h.x - x, h.z - z) < 1)) way = [x, z]; const c = K.kin[0]; if (way) { [c.x, c.z] = way; c.mode = 'rest'; c.scare = 0; } live(14); const left = !way || K.may(c.x, c.z) === 2;
    for (let i = 0; i < 3; i++) M.wake(i); step(960); const [, up] = live(60);
    return done(ok(many >= 16 && many <= 24 && bad === 0 && longest < 45 && left && asleep > 0.12 && up > 0.12, { many, bad, longest: r2(longest), left, asleep, up }));
  },
});

story('shore/small-life-is-up-at-a-spring', {
  about: 'Where the ground is awake from the start of a night, by a living spring, a family of Shellkin lives and is out at once, the whole of the shrimp cloud is up and its sparks soon rise. Everywhere else half of the shrimp are.',
  shore: true,
  setup,
  play() {
    const K = kin(), B = brood(), { land, start } = K.ctx, c = B.clouds.find((o) => !awake(o) && o.r > 0.1), was = land.springs, real = K.ctx.awakeAt; stand(start.x, start.z);
    land.springs = [{ x: c.x, z: c.z, r: 0.35 }]; stub(K.ctx, 'awakeAt', (x, z) => (Math.hypot(x - c.x, z - c.z) < 0.75 ? 1 : real(x, z))); const homes = K.homes; K.homes = K.settle(rng(5)); shore().sleep();
    const H = K.homes[0], near = far(H, c), out = H.kin.filter((k) => k.out > 0.9).length, up = c.hatch === 1 && c.many === 1 && life().clouds().includes(c.at), rest = B.clouds.every((o) => o.hatch === 1 && (o.many === 1) === awake(o)); let lit = 0; step(900, (i) => { if (!lit && c.show >= 0) lit = i; return false; });
    K.homes = homes; land.springs = was; fresh({ elites: false, bubbles: false, lash: false }); return done(ok(near < 0.5 && out === H.kin.length && up && rest && lit > 0, { near: r2(near), out, up, rest, lit }));
  },
});

story('shore/small-life-answers-the-jelly', {
  about: 'A shrimp cloud draws in at the edge of the quiet light of the jelly, its hard landing scatters them, and they draw together again. When something falls near by the Shellkin come a little closer to look.',
  shore: true,
  setup,
  play() {
    const M = shore(), B = brood(), K = kin(), { player } = G(); stand(M.stage.start[0], M.stage.start[2]); for (let i = 0; i < 3; i++) M.wake(i); step(960);
    // (the jelly goes to the far end of its pool, as far as there is water all the way)
    const c = B.clouds[0], view = { player, renderer: G().APT.renderer }, live = (s) => { for (let i = 0; i < s * 60; i++) B.update(1 / 60, view); }; const off = (b) => Math.hypot(b[0] - c.at.x, b[1] - c.at.z), open = (b) => [0.2, 0.4, 0.6, 0.8].every((u) => c.cells.some((q) => Math.hypot(c.at.x + (b[0] - c.at.x) * u - q[0], c.at.z + (b[1] - c.at.z) * u - q[1]) < 0.06)), [x, z] = c.cells.filter(open).reduce((a, b) => (off(b) > off(a) ? b : a)), P = V(x, c.y, z);
    player.position.copy(P); const away = far(c.at, P); for (let i = 0; i < 40 && far(c.at, P) > 0.32; i++) live(1); const near = far(c.at, P), wide = c.wide; bus.emit('land', { pos: P, drop: 0.2 }); live(0.8); const burst = c.wide, fled = far(c.at, P); live(12); const again = c.wide;
    shore().sleep(); const all = family(), p = { x: all[0].x + 0.45, z: all[0].z }, was = all.map((k) => far(k, p)); bus.emit('shore_sound', { what: 'tree-fall', pos: V(p.x, M.land.at(p.x, p.z), p.z), hard: 1 }); step(540); const closer = all.filter((k, i) => far(k, p) < was[i] - 0.04).length;
    return done(ok(away > 0.2 && near < away - 0.1 && near < 0.4 && burst > wide * 1.3 && again < wide * 1.15 && closer >= 2, { away: r2(away), near: r2(near), wide: r2(wide), burst: r2(burst), fled: r2(fled), again: r2(again), closer }));
  },
});

story('shore/sleepers-hatch-where-the-river-has-been', {
  about: 'Half of the shrimp are up in every pool from the first second of a night, and the other half, dust in the cracks till then, hatch when the river has reached it and not before. Each cloud stays over its own water.',
  shore: true,
  setup,
  play() {
    const M = shore(), B = brood(), L = M.land; stand(M.stage.start[0], M.stage.start[2]); step(120); const early = B.clouds.filter((c) => c.many > 0.5 && !awake(c)).length, half = B.clouds.every((c) => c.hatch === 1 && c.many >= 0.5);
    M.wake(0); step(60 * 16 + 60 * 13); const reached = B.clouds.filter((c) => c.many >= 1), waiting = B.clouds.filter((c) => c.many === 0.5), right = B.clouds.every((c) => awake(c) === c.many > 0.5) && life().clouds().length === B.clouds.length;
    for (let i = 0; i < 1800; i++) B.update(1 / 60, { player: G().player, renderer: G().APT.renderer }); const dry = B.clouds.filter((c) => L.water(c.at.x, c.at.z) < 0.01).length, moved = reached.filter((c) => far(c.at, c) > 0.03).length;
    return done(ok(early === 0 && half && reached.length > 0 && waiting.length > 0 && right && dry === 0 && moved > 0, { early, half, reached: reached.length, waiting: waiting.length, right, dry, moved }));
  },
});

story('shore/sea-sparks-rise-in-step', {
  about: 'In a pool the strings of teal lights set off on one beat, dot after dot, and then it is dark a long while: twice as long in brine that is still asleep. A few answer where the jelly wades or lands hard.',
  shore: true,
  setup,
  play() {
    const M = shore(), B = brood(), L = M.land, { player } = G(); stand(M.stage.start[0], M.stage.start[2]); const view = { player, renderer: G().APT.renderer }, some = B.clouds.filter((c) => !awake(c)), often = () => { let n = 0; for (let i = 0; i < 60 * 180; i++) { B.update(1 / 60, view); for (const c of some) if (c.show >= 0) n++; } return r2(n / some.length / 10800); }; step(600); const quiet = B.answered, early = often();
    const p = B.clouds.find((c) => !awake(c)); tp(p.x, p.y, p.z, 0); player.position.set(p.x, L.at(p.x, p.z) + 0.01, p.z); step(2); const n0 = B.answered; bus.emit('land', { pos: V(p.x, L.at(p.x, p.z), p.z), drop: 0.2 }); const landed = B.answered - n0; const n1 = B.answered; go(p.x + 0.05, p.z + 0.02, 40); go(p.x - 0.05, p.z, 60); go(p.x + 0.05, p.z, 60); const waded = B.answered - n1;
    stand(M.stage.start[0], M.stage.start[2]); const beats = B.strings.every((s) => Number.isInteger(s.beat)), pools = B.clouds.filter((c, i) => B.strings.filter((s) => s.cloud === i).length > 1).length;
    for (let i = 0; i < 3; i++) M.wake(i); step(960); const late = often(); let lit = 0, dark = 0; const c = B.clouds[0], frames = 60 * 90; for (let i = 0; i < frames; i++) { B.update(1 / 60, view); if (c.show >= 0) lit++; else dark++; }
    return done(ok(early > 0 && early < 0.8 * late && quiet === 0 && landed >= 3 && landed <= 8 && waded >= 2 && waded < 12 && beats && pools >= 6 && B.shows > 5 && dark > lit, { early, late, quiet, landed, waded, beats, pools, shows: B.shows, lit: r2(lit / 60), dark: r2(dark / 60) }));
  },
});

story('shore/small-life-new-night', {
  about: 'A new night finds every Shellkin at home in the shell it had, one empty shell beside the family by the way in and no other on the salt, half of the Sleepers dust again and the pools dark.',
  shore: true,
  setup() { fresh({ elites: false, bubbles: false, lash: false }); shore().sleep(); },
  play() {
    const M = shore(), K = kin(), B = brood(), look = () => JSON.stringify([K.kin.map((c) => [r2(c.x), r2(c.z), c.shell.kind, r2(c.shell.q * 100)]), K.shells.length]), first = look();
    family(); stand(K.homes[0].x + 1.1, K.homes[0].z); husk(); until(() => K.chains > 0); for (let i = 0; i < 3; i++) M.wake(i); step(60 * 28); const changed = look() !== first, hatched = B.clouds.filter((c) => c.many >= 1).length;
    fresh({ elites: false, bubbles: false, lash: false }); step(1); const again = look() === first, calm = !K.chain && K.husks.length <= 1 && K.husks.every((s) => s.found) && B.clouds.every((c) => (c.many === 1) === awake(c) && c.show < 0);
    return done(ok(changed && hatched > 0 && again && calm, { changed, hatched, again, calm }));
  },
});

// the first minute of a run, the jelly on its way along the roads: `each(seconds)` after every step
const minute = (secs, each) => { const go = walker(); for (let i = 1; i <= secs * 60; i++) { go(); each(i / 60, i); } };
const normal = () => { fresh({ waves: true, bubbles: true }); G().tpc.pitch = 1.05; shore().sleep(); };      // (a new night sets them all down again: before the story looks, not in its first frame)

story('shore/shellkin-are-where-the-player-is', {
  about: 'In the first minute of a normal run, every river asleep and the bugs coming, there are Shellkin out in the open in the picture for most of the time, wherever the jelly goes, and they walk there in families, one behind another. None is ever set down, or taken away, where it is seen.',
  shore: true,
  setup: normal,
  play() {
    const K = kin(), M = shore(), was = K.kin.map((c) => [c.x, c.z, false]); let seen = 0, walks = 0, n = 0, jumps = 0, lines = 0;
    minute(60, (t, i) => {
      const see = M.view.sees; K.kin.forEach((c, k) => { const w = was[k], here = see(c.x, c.y, c.z); if (Math.hypot(c.x - w[0], c.z - w[1]) > 0.06 && (here || w[2])) jumps++; w[0] = c.x; w[1] = c.z; w[2] = here; });
      if (i % 15) return; n++; const all = K.kin.filter((c) => K.open(c.x, c.z) && see(c.x, c.y, c.z)); if (all.length) seen++; if (all.some((c) => c.go > 0.2)) walks++; if (all.filter((c) => c.after && c.go > 0.2).length > 1) lines++;
    });
    return done(ok(seen > 0.5 * n && walks > 0.35 * n && lines > 0 && K.moved > 3 && jumps === 0, { seen: r2(seen / n), walks: r2(walks / n), lines, moved: K.moved, jumps }));
  },
});

story('shore/the-shell-chain-comes-by-itself', {
  about: 'The family by the way in has found an empty shell as a night begins: within the first minute they line up behind it, from the biggest to the smallest, and swap, and no bug need fall for it.',
  shore: true,
  setup() { fresh({ elites: false, bubbles: false }); G().tpc.pitch = 1.05; },
  play() {
    const K = kin(), M = shore(); step(180, () => K.husks.length > 0); const H = K.husks[0], P = G().player.position; if (!H?.found) return done(ok(false, 'no shell')); const off = r2(Math.hypot(H.x - P.x, H.z - P.z)); let swapped = 0, seen = false, h = null; step(60 * 60, (i) => { h = K.chain?.husk || h; if (K.chain?.phase === 'swap') seen ||= M.view.sees(H.x, H.y, H.z); if (K.chains > 0) { swapped = i / 60; return true; } return false; });
    return done(ok(off < 1.3 && swapped > 1 && seen && h.found && !!h.owner, { off, swapped: r2(swapped), seen, same: h === H, worn: !!h?.owner }));
  },
});

story('shore/shellkin-mind-the-bugs-and-the-birds', {
  about: 'A Shellkin runs out of the way of a bug that comes near, and from under a Rosewade\'s foot; and two families that meet stop and knock on each other\'s shells.',
  shore: true,
  setup,
  play() {
    const K = kin(), L = shore().land, all = family(), c = all[0]; for (const o of all) o.tired = 0; const from = { x: c.x, z: c.z }, e = spawn('roach', V(c.x + 0.16, L.at(c.x + 0.16, c.z) + 0.01, c.z), { still: true }); let hid = false; step(75, () => { hid ||= c.scare > 0; return false; }); const ran = far(c, from); G().enemies.clear();
    family(); const birds = K.birds, foot = { x: c.x + 0.05, z: c.z, mode: 'feed', speed: 0.05 }, at = { x: c.x, z: c.z }; c.tired = 0; K.birds = [foot]; step(75); const stepped = far(c, at); K.birds = birds;
    family(); const o = K.homes[1].kin[0]; Object.assign(o, { x: c.x + 0.05, z: c.z, mode: 'feed', wait: 99, scare: 0, met: 0, out: 1, line: null, swap: null, dash: 0 }); c.met = 0; c.mode = 'feed'; K.greet(c); const met = c.mode === 'greet' && o.mode === 'greet'; let knocks = 0; step(100, () => { if (c.knock === 0 || o.knock === 0 || c.knock < 0.017) knocks++; return false; });
    return done(ok(ran > 0.05 && !hid && stepped > 0.05 && met, { ran: r2(ran), hid, stepped: r2(stepped), met, knocks }));
  },
});

story('shore/shellkin-sit-out-the-great-fight', {
  about: 'The Shellkin the Stillclaw\'s hill leaves on the rim of its fight stay where they are, whatever comes by or falls: in their shells, or looking out. So each still goes to the empty shell when it is sent there.',
  shore: true,
  setup,
  play() {
    const K = kin(), all = family(), homes = all.map((c) => c.home), from = all.map((c) => ({ x: c.x, z: c.z })), H = K.homes[0]; all.forEach((c, i) => Object.assign(c, { home: { ...c.home, edge: [], kin: [c] }, mode: i ? 'rest' : 'walk', wait: 0.2 * i, after: null, trek: i % 2, tired: 0 }));
    let looks = 0; const to = { x: H.x + 1, z: H.z + 1 }; all[0].tx = to.x; all[0].tz = to.z; go(H.x + 0.3, H.z, 60); K.beckon({ x: H.x + 0.5, z: H.z }); step(60 * 12, () => { looks += all.some((c) => c.mode === 'peek' && c.scare <= 0); return false; }); go(H.x - 0.6, H.z + 0.1, 90); step(60 * 4);
    const went = Math.max(...all.map((c, i) => far(c, from[i]))), c = all[0]; c.scare = 0; c.tx = c.x; c.tz = c.z + 0.1; const goal = { x: c.tx, z: c.tz }; step(240); const kept = c.tx === goal.x && c.tz === goal.z;
    all.forEach((c, i) => { c.home = homes[i]; }); return done(ok(went < 0.01 && looks > 30 && kept, { went: r2(went), looks, kept }));
  },
});

story('shore/small-life-budget', {
  about: 'The small life costs 7 draws at the most, and under 25,000 triangles from anywhere the jelly stands, near the Shellkin or in a woken pool.',
  shore: true,
  setup,
  play() {
    const M = shore(), K = kin(), B = brood(), L = M.land, eye = new PerspectiveCamera(60, 844 / 390, 0.02, 40); for (let i = 0; i < 3; i++) M.wake(i); step(960);
    const mine = [K.crabMesh, K.shellMesh, K.crabLike, K.shellLike, K.shade, B.specks, B.sparks], cost = () => mine.reduce((a, m) => a + (m.isPoints ? 0 : m.geometry.instanceCount * m.geometry.index.count / 3), 0); let worst = 0, seen = 0;
    // a phone's eye behind the jelly, wherever it may stand by them or by a pool, whichever way it looks
    for (const h of [...K.homes, ...B.clouds]) for (let i = 0; i < 8; i++) for (let a = 0; a < 12; a++) { const x = h.x + 0.4 * Math.sin(i * Math.PI / 4), z = h.z + 0.4 * Math.cos(i * Math.PI / 4), t = a * Math.PI / 6, y = L.at(x, z); eye.position.set(x - 1.1 * Math.sin(t), y + 0.6, z - 1.1 * Math.cos(t)); eye.lookAt(x, y + 0.06, z); eye.updateMatrixWorld(); K.draw(eye); worst = Math.max(worst, cost()); seen = Math.max(seen, K.crabMesh.geometry.instanceCount); }
    const others = M.root.children.filter((o) => /shellkin|sleepers|sea sparks/.test(o.name)).length;
    return done(ok(others === 7 && mine.every((m) => M.root.children.includes(m)) && worst > 0 && worst < 25000, { others, worst, seen }));
  },
});
