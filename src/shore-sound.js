// The Paleshore's small sounds: what its trees, crust, ice, birds, Shellkin and blocks do, what lives in its four places, the river let go, and the salt under the
// jelly. (What is always there, the wind and the water, is the bed: ambience.js `SHORE`, `ONCE.shore`.) All of it is worked out here; there are no recordings.
//
//   bus.emit('shore_sound', { what, pos, hard, note })   `what`: a name in SOUNDS; pos: where; hard: 0..1, how hard, how big. A name it does not know is ignored
//                                                        note: 0..1, how high, for what is tuned (crystal-ring, drip); without one it has the note of where it lies
//
// Each is heard from where it happens (its side, and fainter with distance: Ambience.once), and never twice running in the same shape (`takes`), nor in the
// same notes. With bugs all round, what is only scenery steps back as the bed does; what happens to the jelly itself (`own`) does not.
import { Ambience, SCALE, ambienceLevel, aside, plink, tone } from './ambience.js';
import { bus } from './events.js';
import { audio, isMuted } from './sfx.js';

export const rnd = (a, b) => a + (b - a) * Math.random();
// noise let through a filter that slides f0 → f1: up to `level` in `rise` s, gone at `dur`
export function hiss(c, out, n, t, f0, f1, q, dur, level, rise = 0.003, type = 'bandpass') {
  const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
  s.buffer = n; s.loop = true; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(level, t + rise); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f).connect(g).connect(out); s.start(t, Math.random()); s.stop(t + dur + 0.02);
}
// Something dry giving way a little at a time: a saw so slow that its teeth are the slips, heard through the few notes a hollow trunk has.
// path: how fast it slips (Hz), evenly spaced over `dur` (and never evenly: it catches, and lets go); heave: how loud it is at each step of that
function creak(c, out, t, path, dur, notes, heave, level) {
  const o = c.createOscillator(), g = c.createGain();
  o.type = 'sawtooth'; for (let u = 0; u < 1; u += rnd(0.03, 0.07) / dur) { const x = u * (path.length - 1), i = Math.floor(x); o.frequency.setValueAtTime((path[i] + (path[i + 1] - path[i]) * (x - i)) * rnd(0.6, 1.5), t + u * dur); }
  g.gain.setValueAtTime(0, t); heave.forEach((k, i) => g.gain.linearRampToValueAtTime(level * k * rnd(0.8, 1.1), t + dur * (i + 1) / (heave.length + 1))); g.gain.linearRampToValueAtTime(0, t + dur);
  for (const [hz, q, k] of notes) { const f = c.createBiquadFilter(), a = c.createGain(); f.type = 'bandpass'; f.frequency.value = hz; f.Q.value = q; a.gain.value = k; o.connect(f).connect(a).connect(g); }
  g.connect(out); o.start(t); o.stop(t + dur + 0.02);
}
const trunk = (size) => { const f = rnd(330, 420) / size; return [[f, 7, 1], [f * 2.3, 9, 0.8], [f * 4.1, 8, 0.6]]; };
const snap = (c, out, n, t, k, f = rnd(1500, 2600)) => { hiss(c, out, n, t, f * 1.6, f * 0.7, 0.9, 0.035, 0.7 * k); tone(c, out, t, f * 0.5, f * 0.24, 0.05, 0.6 * k, 'triangle'); };                      // a dry stick
const splinter = (c, out, t, f, k, dur = rnd(0.03, 0.12)) => { tone(c, out, t, f, f * 0.985, dur, k); tone(c, out, t, f * 2.71, f * 2.7, dur * 0.4, k * 0.35); };                                     // a crystal, or thin ice
// Thin ice (and a sheet of salt) carries a crack's high notes faster than its low ones, so from a way off one arrives as a chirp that drops at once and then bends slowly down
const chirp = (c, out, t, f, k, dur = rnd(0.16, 0.34)) => {
  const o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 0.36, t + dur * 0.16); o.frequency.exponentialRampToValueAtTime(f * rnd(0.13, 0.18), t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(k, t + 0.003); g.gain.exponentialRampToValueAtTime(k * 0.4, t + dur * 0.2); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(g).connect(out); o.start(t); o.stop(t + dur + 0.02);
};
export const knock = (c, out, n, t, f, k) => { tone(c, out, t, f, f * 0.72, 0.028, k); tone(c, out, t, f * 2.4, f * 2, 0.012, k * 0.4); hiss(c, out, n, t, f * 2.6, f * 2, 2, 0.01, k * 0.5); };                  // one small shell on another
const TOP = SCALE.length - 1, SUNG = { at: -9, i: 0, way: 1 };
// the note of a spot, 0..1: it climbs and comes down again over the shore, so that what stands side by side is a step apart (10 to 20 cm to a step)
const lies = ({ x, z }) => { const u = (0.5 * x + 0.35 * z) / 2; return Math.abs(2 * (u - Math.floor(u)) - 1); };
// Its place in the scale. One alone has its own note; but in a wave of them each goes on from the last by a step or two toward its own, and never stays: so a wave is a phrase
function phrase(t, note) {
  const own = Math.round(TOP * note), since = t - SUNG.at, far = own - SUNG.i; SUNG.at = t;
  if (since < 0 || since > 0.6) return SUNG.i = own;
  SUNG.way = Math.sign(far) || SUNG.way; if (SUNG.i + SUNG.way < 0 || SUNG.i + SUNG.way > TOP) SUNG.way *= -1;
  return SUNG.i += SUNG.way * (Math.abs(far) > 3 ? 2 : 1);
}

// level, reach (m: as far as it carries), gap (s: asked for again sooner, it is not made), takes (how many shapes it has), own (it is of the jelly itself),
// long (s: how long it goes on, if that is over half a second: of the scenery's no more than MANY sound at once, but for what is `sure`)
export const MANY = 14;
export const SOUNDS = {
  // long dry wood: it climbs and catches; or goes twice, the second shorter; or lets itself down slowly and ticks
  'tree-creak': { level: 0.12, reach: 5, gap: 0.6, long: 1.6, takes: 3, play(c, out, t, n, hard, take) {
    const s = rnd(0.85, 1.1) * (0.8 + 0.4 * hard), f = rnd(24, 34) / s, dur = rnd(1.1, 1.6) * (0.7 + 0.6 * hard);
    if (take === 0) { creak(c, out, t, [f, f * 1.5, f * 2.3, f * 1.8], dur, trunk(s), [0.3, 0.8, 1, 0.5], 1); snap(c, out, n, t + dur * 0.86, 0.35); }
    if (take === 1) { creak(c, out, t, [f * 1.4, f * 2.2, f * 1.6], dur * 0.5, trunk(s), [0.7, 1, 0.4], 0.9); creak(c, out, t + dur * rnd(0.6, 0.75), [f * 1.7, f * 2.6], dur * 0.3, trunk(s), [0.8, 0.6], 0.6); }
    if (take === 2) { creak(c, out, t, [f * 2.4, f * 1.5, f, f * 0.6], dur * 1.2, trunk(s), [0.9, 0.7, 0.8, 0.4], 0.9); for (let i = 0; i < 3; i++) snap(c, out, n, t + dur * (1.16 + 0.16 * i * rnd(0.8, 1.4)), 0.22 - 0.05 * i); }
  } },
  // a heavy dry fall on salt (at once), and its arms cracking after: each a little further along it
  'tree-fall': { level: 0.031, reach: 8, gap: 0.8, long: 1, takes: 2, play(c, out, t, n, hard, take) {
    tone(c, out, t, rnd(92, 108), 40, 0.42, 0.9); tone(c, out, t, rnd(180, 215), 78, 0.2, 0.6, 'triangle'); hiss(c, out, n, t, 900, 190, 0.6, 0.24, 0.5, 0.004, 'lowpass');
    hiss(c, out, n, t + 0.02, 5200, 2600, 0.6, rnd(0.45, 0.65), 0.1, 0.05);                                                                                // the salt it throws up, coming down
    if (take) { tone(c, out, t + 0.21, rnd(100, 125), 52, 0.22, 0.4); hiss(c, out, n, t + 0.21, 700, 220, 0.6, 0.14, 0.24, 0.004, 'lowpass'); }                                                   // (or it bounces, once)
    const side = rnd(-0.6, 0.6); for (let i = 0, k = 4 + Math.round(3 * hard), at = t + rnd(0.1, 0.18); i < k; i++, at += rnd(0.06, 0.24)) snap(c, aside(c, out, side * (i / k * 2 - 1)), n, at, 0.9 * (1 - i / (k + 1)));
  } },
  // crystals creeping up: ticks that come faster and higher in a soft fizz, and the one that shuts it
  'crust-on': { level: 0.035, reach: 2.5, gap: 0.35, takes: 2, own: true, play(c, out, t, n, hard, take) {
    const dur = rnd(0.42, 0.56), k = 9 + take * 4; hiss(c, out, n, t, 4200, 7600, 1.1, dur, 0.24, dur * 0.8);
    for (let i = 0; i < k; i++) { const u = Math.sqrt((i + rnd(0, 0.8)) / k); splinter(c, out, t + dur * u, rnd(2300, 2900) * (1 + 0.6 * u), 0.1 + 0.16 * u, 0.02); }
    splinter(c, out, t + dur, rnd(2050, 2300), 0.75, 0.09); hiss(c, out, n, t + dur, 5200, 3600, 1.5, 0.014, 0.6);
  } },
  // and off again, all at once: bright and brittle. Shaken off, a handful; broken by a hit, a pane
  'crust-off': { level: 0.06, reach: 2.5, gap: 0.09, takes: 3, own: true, play(c, out, t, n, hard, take) {
    const big = hard > 0.8 ? 1 : 0, wide = 0.12 + 0.1 * hard + 0.16 * big, k = Math.round(5 + 4 * hard + 5 * big), low = [2100, 2500, 1800][take];
    hiss(c, out, n, t, 6200, 3000, 0.7, 0.05 + 0.05 * big, 0.45 + 0.3 * hard); if (big) { tone(c, out, t, 760, 210, 0.08, 0.6, 'triangle'); hiss(c, out, n, t + 0.05, 4600, 2600, 0.6, 0.34, 0.16, 0.03); }
    for (let i = 0; i < k; i++) splinter(c, aside(c, out, rnd(-0.5, 0.5)), t + wide * (i / k) ** 1.4 + rnd(0, 0.012), low * rnd(1, 2.6), (0.4 + 0.2 * hard) * (1 - 0.7 * i / k));
  } },
  // thin ice, or a crust over water, taking weight: a tick underfoot and the crack running away through it, and back
  'thin-crack': { level: 0.055, reach: 4, gap: 0.12, takes: 3, play(c, out, t, n, hard, take) {
    const f = rnd(2700, 3900) * (1.1 - 0.25 * hard), side = rnd(0.3, 0.8) * (Math.random() < 0.5 ? -1 : 1), k = 1 + take + Math.round(hard);
    hiss(c, out, n, t, 4800, 3200, 1.4, 0.012, 0.5);
    for (let i = 0, at = t; i < k; i++, at += rnd(0.05, 0.17)) chirp(c, aside(c, out, side * (i % 2 ? -1 : 1) * (0.3 + 0.7 * i / k)), at, f * rnd(0.75, 1.15), 0.6 / (1 + 0.5 * i));
    chirp(c, aside(c, out, -side), t + rnd(0.24, 0.36), f * 0.6, 0.13, 0.42);
  } },
  // through it, into the water: the pane goes, the plunge, then bubbles, and pieces of it knocking together
  'thin-break': { level: 0.058, reach: 4, gap: 0.3, long: 1, takes: 2, own: true, play(c, out, t, n, hard, take) {
    hiss(c, out, n, t, 5600, 2200, 0.7, 0.07, 0.5); chirp(c, out, t, rnd(2400, 3000), 0.4, 0.2); for (let i = 0; i < 5; i++) splinter(c, aside(c, out, rnd(-0.6, 0.6)), t + rnd(0, 0.12), rnd(2000, 4600), 0.3);
    tone(c, out, t + 0.05, rnd(230, 280), 68, 0.26, 0.75); hiss(c, out, n, t + 0.05, 1700, 320, 0.8, 0.36, 0.6, 0.03);
    for (let i = 0, k = 4 + take * 2, at = t + 0.24; i < k; i++, at += rnd(0.05, 0.13)) { const f = rnd(300, 620); tone(c, out, at, f, f * 1.6, 0.06, 0.32 * (1 - i / (k + 2))); }
    for (let i = 0; i < 3; i++) splinter(c, aside(c, out, rnd(-0.5, 0.5)), t + rnd(0.45, 1), rnd(1500, 2300), 0.12, 0.16);
  } },
  // the sleeper lets its breath down on the sealed-in sea: a long push of low water, going away under the ground
  'tide-swell': { level: 0.075, reach: 9, gap: 2, long: 3, takes: 2, own: true, play(c, out, t, n, hard, take) {
    hiss(c, out, n, t, 240, 900, 0.7, 3, 0.7, 0.9); tone(c, out, t + 0.1, 150 - 20 * take, 88, 1.3, 0.5, 'triangle'); hiss(c, out, n, t + 0.5, 2600, 4200, 1.2, 2, 0.1, 0.8);
  } },
  // it has found a thin place: a boil that climbs till the salt gives
  'tide-rise': { level: 0.075, reach: 5, gap: 0.05, long: 1.1, takes: 3, own: true, play(c, out, t, n, hard, take) {
    hiss(c, out, n, t, 420, 2600, 1.1, 1.1, 0.5, 1); for (let i = 0, k = 13 + take * 2; i < k; i++) { const u = Math.sqrt(i / k), f = 260 + 520 * u * rnd(0.8, 1.2); tone(c, aside(c, out, rnd(-0.5, 0.5)), t + 1.05 * u, f, f * 1.7, 0.05, 0.2 + 0.3 * u); }
  } },
  // and it does: a hard slap of water going up, the rush of it, and all of it coming down again as rain
  'tide-burst': { level: 0.1, reach: 6, gap: 0.05, long: 1.5, takes: 3, own: true, play(c, out, t, n, hard, take) {
    hiss(c, out, n, t, 3800, 700, 0.6, 0.12, 0.9); tone(c, out, t, rnd(210, 250), 62, 0.3, 0.9); hiss(c, out, n, t + 0.02, 900, 2400, 0.6, 0.7, 0.6, 0.06);
    for (let i = 0, k = 9 + take * 3; i < k; i++) { const f = rnd(700, 1700), at = t + 0.55 + rnd(0, 0.85); tone(c, aside(c, out, rnd(-0.8, 0.8)), at, f, f * 1.5, 0.04, 0.2); hiss(c, out, n, at, 5200, 3400, 1, 0.03, 0.16); }
  } },
  // something tall has begun to spit: dry ticks, ever closer together, and a thin hum climbing under them
  'bolt-hum': { level: 0.06, reach: 4.5, gap: 1, long: 3, takes: 2, own: true, play(c, out, t, n, hard, take) {
    for (let at = t, u = 0; u < 1; u = (at - t) / 2.95) { hiss(c, aside(c, out, rnd(-0.4, 0.4)), n, at, rnd(3800, 7500), rnd(2600, 4200), 1.4, 0.012 + 0.02 * u, 0.25 + 0.6 * u); at += rnd(0.5, 1.4) * (0.13 - 0.095 * u); }
    const o = c.createOscillator(), g = c.createGain(), f = c.createBiquadFilter(); o.type = 'sawtooth'; o.frequency.setValueAtTime(94 + 6 * take, t); o.frequency.linearRampToValueAtTime(118 + 6 * take, t + 2.95); f.type = 'bandpass'; f.Q.value = 2.5; f.frequency.setValueAtTime(700, t); f.frequency.exponentialRampToValueAtTime(2600, t + 2.95);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.3, t + 2.9); g.gain.linearRampToValueAtTime(0.0001, t + 2.98); o.connect(f).connect(g).connect(out); o.start(t); o.stop(t + 3);
  } },
  // it is struck: a crack with no body to it, the tear of it, and the thunder rolling off over the flats
  'bolt-strike': { level: 0.13, reach: 9, gap: 0.5, long: 2.6, takes: 3, own: true, play(c, out, t, n, hard, take) {
    hiss(c, out, n, t, 6500, 1800, 0.5, 0.07, 1.1, 0.001); for (const [d, k] of [[0.03, 0.7], [0.09, 0.5], [0.17 + 0.03 * take, 0.6], [0.26, 0.35]]) hiss(c, out, n, t + d, rnd(3000, 5200), rnd(700, 1300), 0.7, 0.06, k, 0.001);
    tone(c, out, t, 170, 48, 0.35, 1); hiss(c, out, n, t + 0.05, 420, 70, 0.5, 1.1, 0.9, 0.04, 'lowpass'); for (let i = 0; i < 2 + take; i++) hiss(c, aside(c, out, rnd(-0.7, 0.7)), n, t + 0.45 + 0.4 * i + rnd(0, 0.15), rnd(180, 260), 60, 0.5, 0.9, 0.5 / (i + 1), 0.15, 'lowpass');
  } },
  // low, soft and through the nose: two notes. Down; or up, as if asking; or down, with another answering from beside it
  'bird-call': { level: 0.05, reach: 9, gap: 0.5, long: 1, takes: 3, play(c, out, t, n, hard, take) {
    const say = (to, at, hz, end, dur, k) => {
      const o = c.createOscillator(), g = c.createGain(); o.type = 'sawtooth'; o.frequency.setValueAtTime(hz * 0.94, at); o.frequency.linearRampToValueAtTime(hz, at + dur * 0.25); o.frequency.linearRampToValueAtTime(end, at + dur);
      g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(k, at + dur * 0.3); g.gain.linearRampToValueAtTime(k * 0.6, at + dur * 0.7); g.gain.linearRampToValueAtTime(0, at + dur);
      for (const [f, q, a] of [[680, 3, 1], [1250, 5, 0.55]]) { const b = c.createBiquadFilter(), m = c.createGain(); b.type = 'bandpass'; b.frequency.value = f; b.Q.value = q; m.gain.value = a; o.connect(b).connect(m).connect(g); }
      g.connect(to); o.start(at); o.stop(at + dur + 0.02);
    }, f = rnd(262, 300), next = f * (take === 1 ? 1.19 : 0.8), k = 0.6 + 0.4 * hard, long = rnd(0.2, 0.27);
    say(out, t, f, f * 0.98, long, k); say(out, t + long * 1.15, next, next * (take === 1 ? 1.03 : 0.93), long * 1.5, k * 0.85);
    if (take === 2) { const to = aside(c, out, rnd(-0.7, 0.7)), g = f * 1.12, at = t + rnd(0.85, 1.1); say(to, at, g, g * 0.98, long, k * 0.4); say(to, at + long * 1.15, g * 0.8, g * 0.75, long * 1.4, k * 0.34); }
  } },
  // big wings, each beat a push of air with the feathers' edge on it; getting away they come quicker
  'bird-wings': { level: 0.09, reach: 5, gap: 0.35, long: 0.9, takes: 2, play(c, out, t, n, hard, take) {
    const k = 3 + take + Math.round(2 * hard); let gap = rnd(0.21, 0.25) - 0.05 * hard;
    for (let i = 0, at = t; i < k; i++, at += gap, gap *= 0.95) { const l = (0.55 + 0.45 * Math.sin(Math.PI * (i + 0.7) / k)) * (0.7 + 0.3 * hard); hiss(c, out, n, at, 620, 230, 0.8, 0.17, l, 0.05); hiss(c, out, n, at + 0.03, 2500, 1500, 1, 0.09, l * 0.16, 0.03); }
  } },
  'shell-tap': { level: 0.035, reach: 2.5, gap: 0.05, takes: 3, play(c, out, t, n, hard, take) { const f = [1350, 1650, 1980][take] * rnd(0.93, 1.07); knock(c, out, n, t, f, 0.5 + 0.4 * hard); if (Math.random() < 0.3) knock(c, out, n, t + rnd(0.05, 0.09), f * 1.1, 0.25); } },
  // trying another on for size: small knocks, quicker and quicker, a moment's thought, and it fits
  'shell-swap': { level: 0.035, reach: 3, gap: 0.6, long: 1, takes: 2, play(c, out, t, n, hard, take) {
    const f = rnd(1300, 1600), k = 5 + take * 2; let at = t; for (let i = 0; i < k; i++, at += 0.12 - 0.07 * i / k + rnd(0, 0.02)) knock(c, out, n, at, f * rnd(0.85, 1.25), 0.4 + 0.25 * Math.random());
    at += rnd(0.12, 0.2); knock(c, out, n, at, f * 1.05, 0.7); tone(c, out, at + 0.03, f * 1.26, f * 1.6, 0.05, 0.6); tone(c, out, at + 0.1, f * 1.89, f * 1.9, 0.16, 0.5);
  } },
  // the glass of a block, stroked: two notes so close that they swell once against each other, and a third under them that is sorry about something
  'block-hum': { level: 0.028, reach: 3, gap: 1.6, long: 3.5, takes: 3, play(c, out, t, n, hard, take) {
    const f = [220, 247, 196][take] * rnd(0.99, 1.01), long = rnd(3.2, 3.8), beat = 1 / (long * 0.62);
    for (const [hz, k, at, dur] of [[f, 0.42, 0, long], [f + beat, 0.36, 0, long], [f * 2.71, 0.2, 0, long * 0.7], [f * 2.71 + beat * 1.5, 0.15, 0, long * 0.7], [f * 5.2, 0.035, 0, long * 0.3], [f * 0.841 * 2, 0.09, long * 0.45, long * 0.5]]) {
      const o = c.createOscillator(), g = c.createGain(); o.frequency.value = hz; g.gain.setValueAtTime(0, t + at); g.gain.linearRampToValueAtTime(k * (0.7 + 0.3 * hard), t + at + 0.14); g.gain.linearRampToValueAtTime(k * 0.4, t + at + dur * 0.6); g.gain.linearRampToValueAtTime(0, t + at + dur);
      o.connect(g).connect(out); o.start(t + at); o.stop(t + at + dur + 0.02);
    }
  } },
  // a crystal touched, or lit: glass out of the bed's own scale. Softly, only the note, swelling; struck, its edge too. Alone, the far wall of the crater gives it back
  'crystal-ring': { level: 0.021, reach: 3.6, gap: 0.09, long: 1, takes: 3, play(c, out, t, n, hard, take, note) {
    const alone = !(t - SUNG.at < 0.4 && t >= SUNG.at), f = SCALE[phrase(t, note)], k = (alone ? 1 : 0.75) * (0.3 + 0.35 * hard) * Math.sqrt(620 / f), long = rnd(1.5, 2) * (0.75 + 0.35 * hard);
    for (const [hz, l, dur, rise] of [[f, k, long, 0.03 - 0.026 * hard], [f + rnd(1.2, 2.6), k * 0.55, long * 0.8, 0.05]]) {
      const o = c.createOscillator(), g = c.createGain(); o.frequency.value = hz; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(l, t + rise); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(g).connect(out); o.start(t); o.stop(t + dur + 0.02);
    }
    if (hard > 0.25) tone(c, out, t, f * 2.32, f * 2.318, 0.3 + 0.25 * hard, k * 0.4 * hard); if (hard > 0.6) tone(c, out, t, f * 4.25, f * 4.24, 0.09, k * 0.25 * hard);
    if (alone && take) tone(c, aside(c, out, take === 1 ? -0.7 : 0.7), t + rnd(0.2, 0.28), f * (take === 1 ? 1 : 2), f * (take === 1 ? 1 : 2), 0.9, k * 0.16);
  } },
  // coral drawing in: a run of small wet clicks, quicker and lower, mouth after mouth, and the water it lets go
  'coral-shut': { level: 0.06, reach: 2.8, gap: 0.16, long: 0.7, takes: 3, play(c, out, t, n, hard, take) {
    const k = 6 + take * 2 + Math.round(4 * hard), dur = 0.15 + 0.2 * hard, f = rnd(1250, 1700) * (1.15 - 0.3 * hard);
    for (let i = 0; i < k; i++) { const u = (i + rnd(0, 0.7)) / k, hz = f * (1 - 0.45 * u) * rnd(0.85, 1.2); tone(c, out, t + dur * Math.sqrt(u), hz * 0.7, hz, 0.018, 0.5 * (1 - 0.5 * u)); }
    hiss(c, out, n, t + dur * 0.6, 1700, 620, 0.9, 0.36 + 0.14 * hard, 0.26 + 0.14 * hard, 0.1); if (take) { const hz = rnd(520, 700); tone(c, out, t + dur + 0.16, hz, hz * 1.6, 0.05, 0.2); }
  } },
  // a clam: it shuts, and the water in it goes out in a puff, with a bubble or three
  'clam-puff': { level: 0.06, reach: 3, gap: 0.25, long: 0.6, takes: 3, play(c, out, t, n, hard, take) {
    knock(c, out, n, t, rnd(560, 700), 0.22 + 0.1 * hard); tone(c, out, t, 330, 170, 0.09, 0.35);
    hiss(c, out, n, t + 0.02, 760, 1900, 0.7, 0.26 + 0.16 * hard, 0.4 + 0.2 * hard, 0.05);
    for (let i = 0, at = t + 0.13; i <= take; i++, at += rnd(0.06, 0.12)) { const f = rnd(560, 900); tone(c, out, at, f, f * 1.5, 0.05, 0.36 - 0.07 * i); }
  } },
  // the light going along the great spine: something like a voice, low, that climbs as it goes; and each bone it comes to gives a soft knock of its note, as a wooden bar does.
  // (Asked for once as the light sets off. Asked at every bone, it is still sung only once)
  'bone-light': { level: 0.036, reach: 6, gap: 2.4, long: 3.2, takes: 3, play(c, out, t, n, hard, take) {
    const long = rnd(2.7, 3.1), f = [116.5, 130.8, 116.5][take], up = [1.5, 1.335, 1.782][take], o = c.createOscillator(), v = c.createOscillator(), w = c.createGain(), g = c.createGain();
    o.type = 'sawtooth'; o.frequency.setValueAtTime(f, t); o.frequency.setValueAtTime(f, t + long * 0.2); o.frequency.exponentialRampToValueAtTime(f * up, t + long * 0.75); v.frequency.value = 4.3; w.gain.setValueAtTime(0, t); w.gain.linearRampToValueAtTime(f * 0.012, t + long); v.connect(w).connect(o.frequency);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.6, t + long * 0.4); g.gain.linearRampToValueAtTime(0.45, t + long * 0.7); g.gain.linearRampToValueAtTime(0, t + long);
    for (const [hz, q, k] of [[430, 3, 1], [840, 5, 0.6]]) { const b = c.createBiquadFilter(), a = c.createGain(); b.type = 'bandpass'; b.Q.value = q; b.frequency.setValueAtTime(hz * 0.85, t); b.frequency.linearRampToValueAtTime(hz * 1.25, t + long * 0.8); a.gain.value = k; o.connect(b).connect(a).connect(g); }
    g.connect(out); o.start(t); v.start(t); o.stop(t + long + 0.02); v.stop(t + long + 0.02);
    for (let i = 0, k = 6 + Math.round(2 * hard), at = t + 0.15; i < k; i++, at += long * 0.72 / k * rnd(0.88, 1.12)) { const hz = SCALE[Math.min(TOP, i + take % 2)] / 2, l = (0.35 + 0.25 * hard) * Math.sin(Math.PI * (i + 1) / (k + 1)); tone(c, out, at, hz, hz * 0.998, 0.42, l); tone(c, out, at, hz * 3.93, hz * 3.9, 0.07, l * 0.4); }
  } },
  // a hopper off the sand: a tick, and the grains it threw coming down. A bigger one (hard over a half) is a small frog: it pushes off, and lands flat
  'hop': { level: 0.036, reach: 2.2, gap: 0.06, takes: 4, play(c, out, t, n, hard, take) {
    if (hard <= 0.5) { hiss(c, out, n, t, rnd(4600, 5800), 3600, 2, 0.01, 0.7); tone(c, out, t, rnd(1700, 2300), 1400, 0.012, 0.35); }
    else { const f = rnd(430, 540), at = t + rnd(0.15, 0.22); tone(c, out, t, f, f * 1.45, 0.035, 0.45); tone(c, out, at, f * 1.5, f * 0.8, 0.045, 0.5); hiss(c, out, n, at, 2300, 1200, 0.8, 0.035, 0.35); }
    for (let i = 0, at = t + rnd(0.05, 0.09) + (hard > 0.5 ? 0.16 : 0); i < 2 + take; i++, at += rnd(0.015, 0.05)) hiss(c, out, n, at, rnd(3400, 5600), 3000, 2.5, 0.009, 0.4 * (1 - i / (take + 4)));
  } },
  // a drop off a lip into the basin under it: its note is that basin's. A small one (hard under 0.4) is higher; a big one throws up another, that comes down after it
  'drip': { level: 0.023, reach: 3, gap: 0.07, takes: 3, play(c, out, t, n, hard, take, note) {
    const i = Math.min(TOP, Math.round(TOP * note) + (hard < 0.4 ? 3 : 0)), k = 0.45 + 0.3 * hard; plink(c, out, t, SCALE[i], k, 0.2 + 0.12 * hard); hiss(c, out, n, t, 3600, 2200, 1.2, 0.014, 0.16 + 0.2 * hard);
    if (take && hard >= 0.4) plink(c, out, t + rnd(0.09, 0.15), SCALE[Math.min(TOP, i + take + 1)], k * 0.3, 0.14);
  } },
  // a basin too full: it goes over its lip all at once, and down on to the next in a handful of round notes
  'spill': { level: 0.042, reach: 4, gap: 0.7, long: 1.5, takes: 2, play(c, out, t, n, hard, take, note) {
    const dur = 0.8 + 0.5 * hard; hiss(c, out, n, t, 900, 2100, 0.6, dur, 0.24 + 0.12 * hard, 0.22); hiss(c, out, n, t + 0.1, 3800, 2600, 0.7, dur * 0.8, 0.07, 0.25);
    for (let i = 0, k = 8 + Math.round(5 * hard); i < k; i++) { const u = (i + Math.random()) / k, f = rnd(480, 1250); tone(c, aside(c, out, rnd(-0.4, 0.4)), t + 0.08 + dur * u, f, f * 1.5, rnd(0.03, 0.06), 0.3 * Math.sin(Math.PI * (u * 0.8 + 0.15))); }
    const i = 2 + Math.round((TOP - 2) * note); for (let j = 0; j < 2 + take; j++) plink(c, out, t + dur * 0.55 + j * rnd(0.15, 0.2), SCALE[i - (j % 3)], 0.34 - 0.07 * j);
  } },
  // down into loose salt: no crunch, a soft push of it, and what flew up sifting back
  'salt-puff': { level: 0.05, reach: 2, gap: 0.12, takes: 3, own: true, play(c, out, t, n, hard, take) {
    const k = 0.5 + 0.5 * hard; hiss(c, out, n, t, 1300, 420, 0.5, 0.13 + 0.07 * hard, 0.62 * k, 0.012); tone(c, out, t, 210, 110, 0.07, 0.35 * k); hiss(c, out, n, t + 0.02, 2700, 1500, 0.6, 0.2 + 0.12 * hard, 0.3 * k, 0.03);
    hiss(c, out, n, t + 0.09, rnd(5200, 6000), 4000, 0.8, 0.24 + 0.08 * take + 0.2 * hard, 0.12 * k, 0.07);
  } },
  // a small whirl of grains going by: a hush that turns round and round as it comes and goes. (Asked for as it goes along, each runs into the next)
  'devil': { level: 0.05, reach: 4, gap: 1.2, long: 2.4, takes: 3, play(c, out, t, n, hard, take) {
    const long = rnd(2.1, 2.5), s = c.createBufferSource(), turn = c.createOscillator(), e = c.createGain(), p = c.createStereoPanner?.(); s.buffer = n; s.loop = true; turn.frequency.setValueAtTime(rnd(2.4, 3), t); turn.frequency.linearRampToValueAtTime(rnd(3.4, 4.4), t + long * 0.5); turn.frequency.linearRampToValueAtTime(2.2, t + long);
    e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(0.5 + 0.5 * hard, t + long * 0.45); e.gain.linearRampToValueAtTime(0, t + long);
    for (const [hz, q, k, deep] of [[1500 + 200 * take, 0.9, 0.3, 0.12], [4200, 0.7, 0.13, 0.06]]) { const f = c.createBiquadFilter(), g = c.createGain(), d = c.createGain(); f.type = 'bandpass'; f.Q.value = q; f.frequency.setValueAtTime(hz * 0.8, t); f.frequency.linearRampToValueAtTime(hz * 1.3, t + long * 0.5); f.frequency.linearRampToValueAtTime(hz * 0.75, t + long); g.gain.value = k; d.gain.value = deep; turn.connect(d).connect(g.gain); s.connect(f).connect(g).connect(e); }
    if (p) { const d = c.createGain(); d.gain.value = 0.35; turn.connect(d).connect(p.pan); e.connect(p).connect(out); } else e.connect(out);
    s.start(t, Math.random()); turn.start(t); s.stop(t + long + 0.02); turn.stop(t + long + 0.02);
  } },
  // moths, or flies with wings of glass, going up: a soft purr that slows as they get away, and once or twice two wings touch
  'wings-small': { level: 0.046, reach: 2.4, gap: 0.12, long: 0.6, takes: 3, play(c, out, t, n, hard, take) {
    for (let i = 0; i < 1 + Math.round(1.4 * hard); i++) {
      const at = t + i * rnd(0.05, 0.12), long = rnd(0.35, 0.55) + 0.12 * hard, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), beat = c.createOscillator(), d = c.createGain(), e = c.createGain(); s.buffer = n; s.loop = true;
      f.type = 'bandpass'; f.Q.value = 1.1; f.frequency.setValueAtTime(rnd(1500, 1900), at); f.frequency.linearRampToValueAtTime(rnd(2500, 3100), at + long); beat.frequency.setValueAtTime(rnd(33, 40), at); beat.frequency.linearRampToValueAtTime(rnd(20, 25), at + long); g.gain.value = 0.3; d.gain.value = 0.3;
      e.gain.setValueAtTime(0, at); e.gain.linearRampToValueAtTime(1 / (1 + 0.6 * i), at + 0.05); e.gain.linearRampToValueAtTime(0, at + long); beat.connect(d).connect(g.gain); s.connect(f).connect(g).connect(e).connect(aside(c, out, rnd(-0.5, 0.5))); s.start(at, Math.random()); beat.start(at); s.stop(at + long + 0.02); beat.stop(at + long + 0.02);
    }
    for (let i = 0; i < take; i++) { const hz = SCALE[5 + Math.floor(Math.random() * 5)] * 2; tone(c, out, t + rnd(0.08, 0.4), hz, hz, 0.12, 0.07); }
  } },
  // the river let go: the salt that held it shut splits, deep down, and the split runs off through the plates. (Then the held breath, and the water: ambience.js)
  'river-crack': { level: 0.066, reach: 40, gap: 1, long: 1.2, takes: 2, sure: true, play(c, out, t, n, hard, take) {
    t += 0.12; tone(c, out, t, 74, 34, 1.1, 0.8); tone(c, out, t, 168, 62, 0.6, 0.55, 'triangle'); hiss(c, out, n, t, 1500, 160, 0.6, 0.42, 0.7, 0.003, 'lowpass'); hiss(c, out, n, t, 3400, 1500, 0.8, 0.05, 0.5);
    for (let i = 0, at = t + 0.05; i < 4 + take; i++, at += rnd(0.07, 0.19)) chirp(c, aside(c, out, rnd(-0.5, 0.5)), at, rnd(1100, 1900), 0.3 / (1 + 0.4 * i), rnd(0.3, 0.5));
    creak(c, out, t + 0.1, [46, 30, 17], 0.8, [[310, 6, 1], [720, 7, 0.6]], [1, 0.5], 0.5);
  } },
  // the salt under the jelly: dry and crisp, or loose (hard: how loose; a hush, with no grain to it), or with water lying on it. So small that a whole night of them is no more than the shore under its feet
  'salt-step': { level: 0.022, reach: 2, gap: 0.1, takes: 3, own: true, play(c, out, t, n, hard, take) { if (hard > 0.5) { hiss(c, out, n, t, rnd(2200, 2700), 1500, 0.6, 0.09, 0.5, 0.025); return; } hiss(c, out, n, t, rnd(4200, 5200), 3000, 0.8, 0.03, 0.8); for (let i = 0; i < take; i++) hiss(c, out, n, t + rnd(0.02, 0.07), rnd(5000, 7500), 5000, 2.5, 0.01, 0.6); } },
  'wet-step': { level: 0.016, reach: 2, gap: 0.1, takes: 3, own: true, play(c, out, t, n, hard, take) { const f = [520, 640, 760][take] * rnd(0.92, 1.08) / (1 + 0.5 * hard); tone(c, out, t, f, f * 1.7, 0.05, 0.55); hiss(c, out, n, t, 2400 - 900 * hard, 1100, 0.8, 0.07 + 0.05 * hard, 0.5, 0.012); } },
  'salt-land': { level: 0.04, reach: 2, gap: 0.12, takes: 2, own: true, play(c, out, t, n, hard, take) { const k = 0.5 + 0.5 * hard; hiss(c, out, n, t, 3600, 1700, 0.7, 0.05 + 0.04 * hard, 0.8 * k); tone(c, out, t, 340, 190, 0.05, 0.4 * k, 'triangle'); for (let i = 0; i < 3 + take + Math.round(3 * hard); i++) hiss(c, out, n, t + rnd(0.03, 0.12 + 0.1 * hard), rnd(4200, 7000), 4000, 2.5, 0.012, 0.5 * k); } },
  'wet-land': { level: 0.04, reach: 2, gap: 0.12, takes: 2, own: true, play(c, out, t, n, hard, take) { const k = 0.5 + 0.5 * hard, f = rnd(360, 430); hiss(c, out, n, t, 2600, 700, 0.7, 0.13 + 0.08 * hard, 0.6 * k, 0.006); tone(c, out, t, f, f * 0.42, 0.09, 0.6 * k); for (let i = 0; i < 2 + take; i++) { const g = rnd(700, 1200); tone(c, out, t + rnd(0.07, 0.22), g, g * 1.5, 0.035, 0.3 * k); } } },
};

// what the small sounds play through: a room tone with no room (once: its place, its log), and white noise, since salt and ice are all top
export function outlet(ctx, master) {
  const A = new Ambience(ctx, master), n = A.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate), d = n.getChannelData(0);
  A.ringing = [];                                   // when each that is sounding will be done
  A.bus.gain.value = 1; for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return A;
}

const last = {};                                    // each sound's last shape
export function sound(A, what, pos, hard = 0.5, ear = null, quiet = 1, note = lies(pos), from = SOUNDS) {
  const e = Object.hasOwn(from, what) ? from[what] : null, now = A.ctx.currentTime;
  if (!e || now < (A.stirred[what] ?? -9) + e.gap) return false;
  A.ringing = A.ringing.filter((end) => end > now); if (!e.own && !e.sure && A.ringing.length >= MANY) return false;
  let take = Math.floor(Math.random() * (what in last ? e.takes - 1 : e.takes)); if (take >= last[what]) take++;
  if (!A.once({ name: what, level: e.level, reach: e.reach, at: [pos.x, 0, pos.z], play: (c, out, t, n) => e.play(c, out, t, n, hard, take, Math.min(1, Math.max(0, note))) }, ear, e.own ? 1 : quiet)) return false;
  A.stirred[what] = now; last[what] = take; A.ringing.push(now + (e.long ?? 0.5));
  return true;
}

export function buildSound({ land }) {
  const ear = { x: 0, z: 0, rx: 1, rz: 0 };         // where the jelly is, and which way is right
  let own = null, run = null, shore = null, was = 0, since = 0, within = true;   // (since: s since the last step was heard; within: it is in water)
  const S = {
    // (none while sound is locked, muted or off: then nothing is made at all)
    outlet() { const A = audio(); return !A || A.ctx.state !== 'running' || isMuted() ? null : own ||= outlet(A.ctx, A.master); },
    play(what, pos, hard, note) { const A = S.outlet(), quiet = A && run ? ambienceLevel(run.ambienceState()) : 1; return !!A && quiet > 0 && sound(A, what, pos ?? ear, hard, ear, quiet, note); },
    wet: (p) => !!shore && shore.deep(p.x, p.z) > 0.003 ? 1 : shore?.ripples.wetAt(p.x, p.z) ? 0.4 : 0,   // 1 in water, less where only a film of it lies
    tick(r) { run = r; },
    update(dt, view) {
      const P = view.player.position, m = view.camera.matrixWorld.elements; shore = view.shore;
      ear.x = P.x; ear.z = P.z; ear.rx = m[0]; ear.rz = m[2];
      // a step is where its light runs out along the cracks (shore.js), and where it goes into water: many pools here are narrower than a step is long
      const wet = S.wet(P), into = wet === 1 && !within && shore.stepped > was && since > 0.15; since += dt;
      if (shore.stepped < was || into) { S.play(wet ? 'wet-step' : 'salt-step', P, wet || land.soft(P.x, P.z)); since = 0; }
      was = shore.stepped; within = wet === 1;
    },
    wake(i) { S.play('river-crack', land.channels[i].line[0], 1); },
    reset() { was = 0; within = true; },
  };
  bus.on('shore_sound', ({ what, pos, hard, note }) => S.play(what, pos, hard, note));
  bus.on('land', ({ pos, drop }) => S.play(S.wet(pos) ? 'wet-land' : land.soft(pos.x, pos.z) > 0.5 ? 'salt-puff' : 'salt-land', pos, Math.min(1, drop / 0.3)));
  return S;
}
