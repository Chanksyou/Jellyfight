// The Morrowstrand's small sounds: what its crabs, birds and fish do, its hazards as they come, and the sand and the water under the jelly. (What is always there, the sea
// and the wind, is the bed: ambience.js `COAST`, `ONCE.coast`.) All of it is worked out here, and only the Elites' have recordings over it (at the end). It plays as the shore's does, and through the same player (shore-sound.js).
//
//   bus.emit('coast_sound', { kind, pos, size })   kind: a name in SOUNDS; pos: where; size: 0..1, how hard, how big. A name it does not know is ignored
import { ambienceLevel, aside, plink, tone } from './ambience.js';
import { bus } from './events.js';
import { FARBELL } from './farbell-sound.js';
import { audio, isMuted } from './sfx.js';
import { hiss, knock, outlet, rnd, sound } from './shore-sound.js';
import { HOLDFAST } from './holdfast-sound.js';
import { record } from './recorded.js';

// a whistle that slides through `path` (Hz) in `dur` s
const pipe = (c, out, t, path, dur, k) => { const o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(path[0], t); path.slice(1).forEach((f, i) => o.frequency.exponentialRampToValueAtTime(f, t + dur * (i + 1) / (path.length - 1))); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(k, t + dur * 0.3); g.gain.linearRampToValueAtTime(0, t + dur); o.connect(g).connect(out); o.start(t); o.stop(t + dur + 0.02); };
const bubbles = (c, out, t, k, dur, lo, hi, level) => { for (let i = 0; i < k; i++) { const f = rnd(lo, hi); tone(c, aside(c, out, rnd(-0.5, 0.5)), t + dur * (i + Math.random()) / k, f, f * 1.6, 0.05, level * (1 - 0.5 * i / k)); } };

// level, reach, gap, takes, own, long: as in shore-sound.js SOUNDS
export const SOUNDS = {
  // the sea goes off, all of it, and takes the small stones with it: a long breath in, going away; and then there is nothing to hear
  'sea-draws-off': { level: 0.085, reach: 12, gap: 3, long: 4, takes: 2, own: true, play(c, out, t, n, hard, take) {
    hiss(c, out, n, t, 3400, 700, 0.6, 4, 0.55, 1.2); hiss(c, out, n, t + 0.3, 900, 210, 0.7, 3.6, 0.6, 1.4);
    for (let i = 0, k = 34 + take * 8; i < k; i++) { const u = (i / k) ** 0.8; hiss(c, aside(c, out, rnd(-0.8, 0.8)), n, t + 3.2 * u, rnd(1800, 4200), 1500, 3, 0.014, 0.5 * (1 - u)); }
  } },
  // it has turned: a low weight that grows, from out there
  'long-wave-comes': { level: 0.12, reach: 14, gap: 3, long: 3.4, takes: 2, own: true, play(c, out, t, n, hard, take) {
    hiss(c, out, n, t, 130, 420, 0.6, 3.4, 1, 2.8, 'lowpass'); hiss(c, out, n, t + 0.8, 500, 1500, 0.6, 2.6, 0.32, 2.2); tone(c, out, t, 62 + 4 * take, 88, 3, 0.35, 'triangle'); tone(c, out, t, 124 + 8 * take, 176, 3, 0.2);
  } },
  // and it is here: the fall of it, the roar going up the sand, and the spray coming down after
  'long-wave-lands': { level: 0.13, reach: 12, gap: 1.2, long: 3, takes: 3, own: true, play(c, out, t, n, hard, take) {
    const k = 0.6 + 0.4 * hard; tone(c, out, t, rnd(120, 140), 38, 0.6, 0.9 * k); hiss(c, out, n, t, 900, 160, 0.5, 0.9, 1 * k, 0.03, 'lowpass'); hiss(c, out, n, t + 0.04, 2600, 900, 0.5, 2.6, 0.6 * k, 0.12); hiss(c, out, n, t + 0.5, 4600, 2800, 0.6, 2.4, 0.22 * k, 0.7);
    for (let i = 0; i < 9 + 3 * take; i++) hiss(c, aside(c, out, rnd(-0.8, 0.8)), n, t + 0.4 + rnd(0, 1.2), 5200, 3200, 1.2, 0.03, 0.2 * k);
  } },
  // the crest under it begins to go: the deep note a dune sings, two of it not quite together, growing till it lets go
  'dune-hum': { level: 0.085, reach: 9, gap: 1, long: 1.6, takes: 2, own: true, play(c, out, t, n, hard, take) { const f = 88 + 7 * take; [1, 1.031, 2.01].forEach((k, i) => pipe(c, out, t, [f * k * 0.94, f * k, f * k * 1.05], 1.5, [0.7, 0.55, 0.3][i])); hiss(c, out, n, t + 0.1, 2200, 3400, 0.7, 1.3, 0.12, 1.1); } },
  // and it runs: dry sand, all of it at once, with the weight under it
  'dune-slips': { level: 0.1, reach: 10, gap: 1, long: 2.6, takes: 3, own: true, play(c, out, t, n, hard, take) { tone(c, out, t, rnd(96, 108), 52, 1.6, 0.6); hiss(c, out, n, t, 260, 150, 0.6, 1.7, 0.6, 0.1, 'lowpass'); hiss(c, out, n, t + 0.05, 1700, 900, 0.5, 2.1, 0.55, 0.22); for (let i = 0; i < 3 + take; i++) hiss(c, aside(c, out, rnd(-0.7, 0.7)), n, t + 0.25 + rnd(0, 1.1), rnd(3000, 4600), 2200, 0.8, 0.5, 0.2, 0.12); } },
  // sinking sand: it closes on a foot; and a foot comes out of it
  'sand-takes-foot': { level: 0.045, reach: 3.5, gap: 0.3, takes: 3, own: true, play(c, out, t, n, hard, take) { const f = [210, 240, 275][take] * rnd(0.95, 1.05); tone(c, out, t, f, f * 0.42, 0.3, 0.6); hiss(c, out, n, t, 1100, 320, 1.4, 0.36, 0.7, 0.05); bubbles(c, out, t + 0.18, 2 + take, 0.3, 260, 480, 0.28); } },
  'sand-lets-go': { level: 0.055, reach: 3, gap: 0.3, takes: 2, own: true, play(c, out, t, n, hard, take) { const f = [190, 230][take] * rnd(0.95, 1.05); hiss(c, out, n, t, 420, 1700, 1.6, 0.16, 0.7, 0.12); tone(c, out, t + 0.12, f, f * 2.6, 0.07, 0.8); hiss(c, out, n, t + 0.15, 2600, 1500, 0.7, 0.2, 0.3, 0.01); } },
  // a small claw on a small claw
  'crab-click': { level: 0.03, reach: 2.4, gap: 0.12, takes: 3, play(c, out, t, n, hard, take) { const f = [1150, 1420, 1700][take] * rnd(0.93, 1.07); for (let i = 0; i < 1 + take; i++) knock(c, out, n, t + i * rnd(0.06, 0.1), f * (1 + 0.08 * i), 0.7 - 0.15 * i); } },
  // eight feet over damp sand, quick, and stopped
  'crab-scuttle': { level: 0.026, reach: 2.2, gap: 0.2, takes: 3, play(c, out, t, n, hard, take) { for (let i = 0, k = 7 + 2 * take + Math.round(5 * hard), at = t; i < k; i++, at += rnd(0.018, 0.034)) hiss(c, out, n, at, rnd(2600, 3900), 2100, 2.4, 0.012, 0.8 * Math.sin(Math.PI * (i + 1) / (k + 1))); } },
  // a hatchling hauls itself over the sand: one small flipper, then the other
  'hatchling-scrape': { level: 0.034, reach: 1.6, gap: 0.3, takes: 3, play(c, out, t, n, hard, take) { for (let i = 0; i < 2 + take; i++) hiss(c, aside(c, out, i % 2 ? 0.2 : -0.2), n, t + i * rnd(0.13, 0.17), 1500, 1050, 1, 0.09, 0.6, 0.03); } },
  // the flock keeping together: a thin double note, and one or two others answering from beside it
  'runners-pipe': { level: 0.022, reach: 5, gap: 0.5, long: 0.8, takes: 3, play(c, out, t, n, hard, take) {
    const f = rnd(2300, 2700); for (let i = 0; i < 2 + take + Math.round(2 * hard); i++) { const at = t + i * rnd(0.07, 0.15), to = i ? aside(c, out, rnd(-0.6, 0.6)) : out, g = f * rnd(0.92, 1.1), k = 0.6 / (1 + 0.35 * i); pipe(c, to, at, [g, g * 1.16, g * 0.94], 0.075, k); if (i % 2 === 0) pipe(c, to, at + 0.095, [g * 0.96, g * 1.1, g * 0.9], 0.06, k * 0.8); }
  } },
  // a turn of the shoal at the top of the water: a small wet flick or two
  'fish-flick': { level: 0.024, reach: 2.6, gap: 0.2, takes: 3, play(c, out, t, n, hard, take) { for (let i = 0; i < 1 + take; i++) { const f = rnd(700, 980), at = t + i * rnd(0.05, 0.11); tone(c, out, at, f, f * 1.7, 0.035, 0.5); hiss(c, out, n, at, 3200, 1800, 1, 0.05, 0.5, 0.005); } } },
  // a ray goes up out of the sand it lay in: soft, wide and low, and the sand coming off it
  'ray-lift': { level: 0.04, reach: 3, gap: 0.6, takes: 2, play(c, out, t, n, hard, take) { hiss(c, out, n, t, 240, 620, 0.8, 0.5, 0.9, 0.16, 'lowpass'); hiss(c, out, n, t + 0.08, 2100, 1300, 0.7, 0.45, 0.22, 0.1); tone(c, out, t, 92 + 12 * take, 64, 0.35, 0.5); } },
  // something very large breathes, far out: the air first, and what falls back after it
  'far-blow': { level: 0.05, reach: 60, gap: 6, long: 3.2, takes: 2, sure: true, play(c, out, t, n, hard, take) { hiss(c, out, n, t, 620, 330, 0.7, 1.5, 0.9, 0.12); hiss(c, out, n, t + 0.1, 1500, 700, 0.6, 1.9, 0.3, 0.35); tone(c, out, t + 0.05, 74 - 8 * take, 52, 1.3, 0.35); } },
  // the sand under the jelly: dry and loose (a hush), or damp and packed (a small firm press); and water
  'sand-step': { level: 0.026, reach: 2, gap: 0.1, takes: 3, own: true, play(c, out, t, n, hard, take) { hiss(c, out, n, t, rnd(1900, 2500), 1300, 0.6, 0.08 + 0.02 * take, 0.55, 0.022); hiss(c, out, n, t + 0.03, 4800, 3600, 0.8, 0.07, 0.18, 0.02); } },
  'damp-step': { level: 0.02, reach: 2, gap: 0.1, takes: 3, own: true, play(c, out, t, n, hard, take) { const f = [300, 350, 410][take] * rnd(0.94, 1.06); tone(c, out, t, f, f * 0.7, 0.03, 0.3); hiss(c, out, n, t, 1500, 800, 0.8, 0.045, 0.7, 0.006); } },
  'wade-step': { level: 0.018, reach: 2, gap: 0.1, takes: 3, own: true, play(c, out, t, n, hard, take) { const f = [480, 590, 700][take] * rnd(0.92, 1.08) / (1 + 0.5 * hard); tone(c, out, t, f, f * 1.7, 0.05, 0.55); hiss(c, out, n, t, 2400 - 900 * hard, 1000, 0.7, 0.09 + 0.05 * hard, 0.5, 0.015); } },
  'sand-land': { level: 0.05, reach: 2, gap: 0.12, takes: 3, own: true, play(c, out, t, n, hard, take) { const k = 0.5 + 0.5 * hard; hiss(c, out, n, t, 1200, 380, 0.5, 0.12 + 0.06 * hard, 0.65 * k, 0.01); tone(c, out, t, 190, 96, 0.08, 0.4 * k); hiss(c, out, n, t + 0.06, rnd(4200, 5200), 3200, 0.8, 0.2 + 0.07 * take + 0.15 * hard, 0.13 * k, 0.06); } },
  'water-land': { level: 0.045, reach: 2, gap: 0.12, takes: 2, own: true, play(c, out, t, n, hard, take) { const k = 0.5 + 0.5 * hard, f = rnd(320, 390); hiss(c, out, n, t, 2400, 600, 0.6, 0.16 + 0.1 * hard, 0.6 * k, 0.006); tone(c, out, t, f, f * 0.4, 0.1, 0.6 * k); bubbles(c, out, t + 0.07, 3 + take, 0.22, 600, 1200, 0.3 * k); } },
  // an Elite lets go, and the light comes up the Well: the deep note, and one after another the ones above it, each a step up as it goes
  'well-breath': { level: 0.06, reach: 60, gap: 2, long: 6, takes: 2, sure: true, play(c, out, t, n, hard, take) {
    tone(c, out, t, 58.27, 116.5, 6, 0.8); hiss(c, out, n, t, 180, 900, 0.8, 6, 0.55, 2.6); [116.5, 174.6, 233.1, 349.2, 466.2, 698.5].forEach((f, i) => { const at = t + 0.5 + 0.55 * i; tone(c, aside(c, out, ((i + take) % 2 ? 1 : -1) * 0.12 * i), at, f, f * 1.122, 2.6, 0.32 / (1 + 0.3 * i)); }); for (let i = 0; i < 5; i++) plink(c, aside(c, out, rnd(-0.6, 0.6)), t + 3.4 + i * rnd(0.2, 0.4), 932 * [1, 1.122, 1.335, 1.5, 1.68][i], 0.08, 0.5);
  } },
  // --- what is in the air (coast-air.js). A plover a long way off over the flats: two notes, or three, each falling away; and the terns out at sea, quarrelling
  'far-plover': { level: 0.019, reach: 14, gap: 2, long: 2, takes: 3, play(c, out, t, n, hard, take) { const f = rnd(1180, 1420); for (let i = 0; i < 2 + (take === 2 ? 1 : 0); i++) pipe(c, out, t + i * (0.46 + 0.05 * take), [f * (0.92 + 0.05 * take), f * 1.06, f * 0.8], 0.4 - 0.04 * i, 0.6 - 0.14 * i); } },
  'far-terns': { level: 0.011, reach: 14, gap: 2, long: 2, takes: 3, play(c, out, t, n, hard, take) { for (let i = 0, at = t; i < 3 + take; i++, at += rnd(0.16, 0.42)) { const to = aside(c, out, rnd(-0.6, 0.6)), f = rnd(2100, 2600), k = rnd(0.25, 0.5); pipe(c, to, at, [f, f * 1.12, f * 0.78], 0.13, k); hiss(c, to, n, at, f * 1.4, f, 3, 0.11, k * 0.5, 0.02); } } },
  // wet sand as the water goes down out of it: a tick, a few more, one small bubble let go
  'wet-ticks': { level: 0.024, reach: 2.6, gap: 0.5, takes: 3, play(c, out, t, n, hard, take) { for (let i = 0, at = t; i < 4 + 2 * take; i++, at += rnd(0.05, 0.26)) hiss(c, aside(c, out, rnd(-0.7, 0.7)), n, at, rnd(2600, 4800), 2400, 4, 0.012, rnd(0.3, 0.9)); bubbles(c, out, t + 0.5, 1 + take, 0.5, 380, 720, 0.3); } },
  // a gust comes over the sand, goes by, and is gone: air first, then the dry grains it carries
  'gust-by': { level: 0.05, reach: 4, gap: 1.5, long: 3.2, takes: 2, own: true, play(c, out, t, n, hard, take) { hiss(c, out, n, t, 260, 620 + 90 * take, 0.6, 1.5, 0.8, 1.2, 'lowpass'); hiss(c, out, n, t + 1.2, 620, 230, 0.6, 1.8, 0.7, 0.25, 'lowpass'); hiss(c, out, n, t + 0.7, 3600, 5200, 0.8, 1.7, 0.1 + 0.08 * hard, 0.8); } },
  // forty small birds go by: all their wings at once, coming and going, and one thin word among them
  'flock-over': { level: 0.034, reach: 3.5, gap: 2, long: 1.8, takes: 2, own: true, play(c, out, t, n, hard, take) { for (let i = 0; i < 24; i++) { const u = i / 23; hiss(c, aside(c, out, (u - 0.5) * (take ? 1.5 : -1.5)), n, t + 1.25 * u + rnd(0, 0.03), rnd(900, 1500), 600, 0.8, 0.06, 0.7 * Math.sin(Math.PI * u) ** 1.5, 0.02); } hiss(c, out, n, t, 700, 1300, 0.7, 1.4, 0.35, 0.6); const f = rnd(2700, 3100); pipe(c, out, t + 0.62, [f, f * 1.1, f * 0.95], 0.06, 0.16); } },
  // what lives in the sand gets out of the way: a patter, dry and very small
  'hoppers-go': { level: 0.032, reach: 3, gap: 0.6, takes: 3, play(c, out, t, n, hard, take) { for (let i = 0; i < 5 + 2 * take; i++) hiss(c, aside(c, out, rnd(-0.5, 0.5)), n, t + rnd(0, 0.42), rnd(3200, 5200), 2800, 2.5, 0.01, rnd(0.3, 0.8)); } },
  // what each high ground answers the wind with. The black columns: one long low breath up through all their pipes, and spray falling back
  'columns-breathe': { level: 0.05, reach: 11, gap: 4, long: 3.6, takes: 2, play(c, out, t, n, hard, take) { const f = [58.27, 65.4][take]; pipe(c, out, t, [f, f * 1.02, f * 0.98], 3, 0.8); pipe(c, out, t + 0.1, [f * 3, f * 3.03, f * 2.97], 2.6, 0.16); hiss(c, out, n, t, f * 4, f * 6, 3, 2.4, 0.5, 1); hiss(c, out, n, t + 1.4, 3000, 1500, 0.6, 1.7, 0.14, 0.4); } },
  // the great dune: a hum under the hearing's edge, and its crest running off in the wind
  'crest-smokes': { level: 0.044, reach: 10, gap: 4, long: 3.4, takes: 2, play(c, out, t, n, hard, take) { const f = [87.3, 98][take]; [1, 1.012, 2].forEach((k, i) => pipe(c, out, t, [f * k * 0.98, f * k, f * k * 0.97], 2.9, [0.5, 0.4, 0.12][i])); hiss(c, out, n, t + 0.4, 2600, 4200, 0.7, 2.6, 0.16, 1.3); } },
  // the eaten sandstone: wind across one hole after another, a horn on a coast where there are no ships
  'comb-horn': { level: 0.042, reach: 12, gap: 4, long: 3.8, takes: 3, play(c, out, t, n, hard, take) { const f = [174.6, 155.6, 196][take]; pipe(c, out, t, [f * 0.985, f, f * 0.99], 2.2, 0.5); pipe(c, out, t + 0.05, [f * 1.497, f * 1.5, f * 1.49], 1.9, 0.12); hiss(c, out, n, t, f * 2, f * 2.1, 7, 2.2, 0.9, 0.7); const low = f * 0.749; pipe(c, out, t + 1.9, [low, low * 1.005, low * 0.985], 1.8, 0.36); hiss(c, out, n, t + 1.9, low * 2, low * 2, 7, 1.7, 0.6, 0.5); } },
};

// What fights here has its own, put into SOUNDS under its own name
Object.assign(SOUNDS, {
  // the Nightmantle's
  ...(() => {
    // its voice, between a whale and a cello: two strings not quite together that slide through `path` (Hz), opening as they swell (`open`: how many of its own notes above come through) and shutting again,
    // and `air` in it. at: when of `dur` it is full, and until when it stays so (0..1)
    const voice = (c, out, n, t, path, dur, k, air = 0.5, open = 5, at = [0.35, 0.6]) => {
      const f = c.createBiquadFilter(), g = c.createGain(), b = c.createBiquadFilter(), a = c.createGain(), s = c.createBufferSource(), sway = c.createOscillator(), by = c.createGain(), end = t + dur;
      const slide = (p, m) => { p.setValueAtTime(path[0] * m, t); path.slice(1).forEach((hz, i) => p.exponentialRampToValueAtTime(hz * m, t + dur * (i + 1) / (path.length - 1))); };
      sway.frequency.value = rnd(3.4, 4.4); by.gain.value = 9; sway.connect(by);
      for (const m of [1, 1.007]) { const o = c.createOscillator(); o.type = 'sawtooth'; slide(o.frequency, m); by.connect(o.detune); o.connect(f); o.start(t); o.stop(end + 0.02); }
      f.Q.value = 2; f.frequency.setValueAtTime(path[0] * 1.5, t); f.frequency.exponentialRampToValueAtTime(Math.max(...path) * open, t + dur * at[0]); f.frequency.setValueAtTime(Math.max(...path) * open, t + dur * at[1]); f.frequency.exponentialRampToValueAtTime(path.at(-1) * 1.5, end);
      s.buffer = n; s.loop = true; b.type = 'bandpass'; b.Q.value = 2.2; slide(b.frequency, 4); a.gain.value = air * 5;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(k, t + dur * at[0]); g.gain.linearRampToValueAtTime(k * 0.9, t + dur * at[1]); g.gain.linearRampToValueAtTime(0, end);
      f.connect(g); s.connect(b).connect(a).connect(g); g.connect(out); for (const o of [s, sway]) { o.start(t); o.stop(end + 0.02); }
    };
    // sand in the air or on the run: k grains over `dur` from both sides, thicker toward the end (lean > 0) or the start (< 0)
    const grains = (c, out, n, t, k, dur, level, lean = 0) => { for (let i = 0; i < k; i++) { const u = (i + Math.random()) / k, f = rnd(2200, 4800); hiss(c, aside(c, out, rnd(-0.8, 0.8)), n, t + dur * u, f, f * 0.6, 1.6, 0.045, level * (lean > 0 ? 0.15 + 0.85 * u : lean < 0 ? 1 - 0.85 * u : 1), 0.008); } };
    // a star: a point of glass, far up and faint. Always out of the Well's own five notes, never in order, so that it is no tune
    const star = (c, out, t, k, dur = 0.5) => { const f = 1864 * [1, 1.122, 1.335, 1.5, 1.68][Math.floor(Math.random() * 5)] * rnd(0.995, 1.005); tone(c, out, t, f, f * 0.998, dur, k); tone(c, out, t, f * 2.5, f * 2.49, dur * 0.3, k * 0.3); };
    return {
      // it wakes: one low breath that slides up, and sinks
      'mantle-wake': { level: 0.05, reach: 12, gap: 1, long: 1.7, takes: 3, own: true, play(c, out, t, n, hard, take) { voice(c, out, n, t, [[58, 117, 104, 49], [65, 104, 124, 55], [52, 87, 98, 46]][take], 1.65, 0.9, 0.95, 6, [0.4, 0.6]); voice(c, aside(c, out, 0.3), n, t + 0.04, [[87, 185, 156, 73], [98, 156, 196, 82], [78, 131, 156, 69]][take], 1.55, 0.3, 0.9, 5, [0.4, 0.6]); hiss(c, out, n, t, 300, 900, 0.7, 1.6, 0.25, 0.6); } },
      // down into the sand: it closes over, soft and heavy; and up out of it: the burst, and a wing's flat of air
      'mantle-under': { level: 0.07, reach: 8, gap: 0.3, long: 1.2, takes: 3, own: true, play(c, out, t, n, hard, take) { const f = [112, 126, 100][take]; tone(c, out, t + 0.04, f, f * 0.4, 0.5, 0.7); hiss(c, out, n, t, 1000, 170, 0.6, 0.8, 0.9, 0.09, 'lowpass'); hiss(c, out, n, t + 0.03, 1900 + 250 * take, 520, 0.7, 0.75, 0.45, 0.12); grains(c, out, n, t + 0.15, 4 + 2 * take, 0.35, 0.25, -1); } },
      'mantle-out': { level: 0.085, reach: 9, gap: 0.3, long: 0.6, takes: 3, own: true, play(c, out, t, n, hard, take) { const w = t + [0.13, 0.17, 0.1][take]; hiss(c, out, n, t, 320, 900, 0.7, 0.5, 0.7, 0.06, 'lowpass'); hiss(c, out, n, t, 1500, 2700, 0.5, 0.65, 0.6, 0.04); tone(c, out, w, 150 - 14 * take, 58, 0.26, 0.7); hiss(c, out, n, w, 850, 260, 0.7, 0.24, 0.9, 0.008); grains(c, out, n, w, 7 + 2 * take, 0.4, 0.3, -1); } },
      // under the sand and coming: a weight that rises, and the sand tearing over it
      'mantle-runs': { level: 0.085, reach: 11, gap: 0.5, long: 1.05, takes: 3, own: true, play(c, out, t, n, hard, take) { const f = [52, 58, 47][take]; voice(c, out, n, t, [f, f * 1.2, f * 2], 1.03, 0.5, 0.5, 5, [0.93, 0.95]); hiss(c, out, n, t, 130, 620, 0.7, 1.04, 0.8, 0.97, 'lowpass'); hiss(c, out, n, t + 0.1, 800 + 120 * take, 2700, 0.7, 0.94, 0.5, 0.88); grains(c, out, n, t + 0.2, 16 + 4 * take, 0.78, 0.45, 1); } },
      // and the two wingtips through it, the one and then the other
      'mantle-cuts': { level: 0.1, reach: 10, gap: 0.3, long: 0.6, takes: 3, own: true, play(c, out, t, n, hard, take) { const k = 0.7 + 0.3 * hard; [0, [0.06, 0.1, 0.03][take]].forEach((d, i) => { const to = aside(c, out, i ? 0.6 : -0.6); hiss(c, to, n, t + d, 3300 - 500 * i, 800, 0.8, 0.5, 0.9 * k, 0.02); hiss(c, to, n, t + d, 620, 170, 0.6, 0.4, 0.7 * k, 0.012, 'lowpass'); }); tone(c, out, t, 138, 52, 0.36, 0.6 * k); grains(c, out, n, t + 0.1, 8 + 3 * take, 0.4, 0.3, -1); } },
      // a great shape of it goes down: it drains, lower and lower, and more of it
      'mantle-sinks': { level: 0.075, reach: 9, gap: 0.5, long: 0.95, takes: 3, own: true, play(c, out, t, n, hard, take) { const f = [150, 168, 136][take]; voice(c, out, n, t, [f, f * 0.8, f * 0.45], 0.93, 0.4, 0.7, 4, [0.9, 0.93]); hiss(c, out, n, t, 2600 + 300 * take, 560, 0.8, 0.94, 0.6, 0.84); hiss(c, out, n, t, 520, 150, 0.6, 0.94, 0.7, 0.86, 'lowpass'); grains(c, out, n, t + 0.05, 14 + 4 * take, 0.82, 0.35, 1); } },
      // both wings shut round it like a book: soft, thick, and all its weight
      'mantle-folds': { level: 0.105, reach: 10, gap: 0.4, long: 1.2, takes: 3, own: true, play(c, out, t, n, hard, take) { const k = 0.7 + 0.3 * hard; [0, [0.014, 0.024, 0.008][take]].forEach((d, i) => { const to = aside(c, out, i ? 0.5 : -0.5); hiss(c, to, n, t + d, 2200, 240, 0.5, 0.4, 0.9 * k, 0.012, 'lowpass'); hiss(c, to, n, t + d, 760 + 120 * take, 380, 0.8, 0.28, 1.2 * k, 0.012); }); tone(c, out, t, [128, 142, 116][take], 40, 0.46, 0.8 * k); hiss(c, out, n, t + 0.02, 1700, 600, 0.6, 0.5, 0.45 * k, 0.05); } },
      // out of the dune and up: the burst, and the air drawn up after it
      'mantle-leaps': { level: 0.09, reach: 11, gap: 0.5, long: 0.8, takes: 3, own: true, play(c, out, t, n, hard, take) { tone(c, out, t, 66 + 6 * take, 148, 0.5, 0.6); hiss(c, out, n, t, 1300, 700, 0.5, 0.5, 0.8, 0.025, 'lowpass'); hiss(c, out, n, t + 0.04, 520, 1900 + 300 * take, 0.8, 0.75, 0.7, 0.24); grains(c, out, n, t + 0.08, 12 + 3 * take, 0.55, 0.35, -1); } },
      // the wind over it on the way down: more of it, and lower
      'mantle-falls': { level: 0.075, reach: 11, gap: 0.5, long: 0.95, takes: 3, own: true, play(c, out, t, n, hard, take) { hiss(c, out, n, t, 1700 + 200 * take, 400, 1.8, 0.94, 1, 0.86); hiss(c, out, n, t + 0.1, 800, 210, 0.7, 0.84, 0.8, 0.77, 'lowpass'); const f = [250, 280, 226][take]; voice(c, out, n, t, [f, f * 0.75, f * 0.4], 0.93, 0.25, 0.8, 3, [0.92, 0.94]); } },
      // and all of it falls flat: the ground takes it, then the wingtips, and the sand goes out from under it on every side
      'mantle-lands': { level: 0.11, reach: 12, gap: 0.5, long: 1.3, takes: 3, own: true, play(c, out, t, n, hard, take) {
        const k = 0.7 + 0.3 * hard; tone(c, out, t, [118, 130, 106][take], 33, 0.85, 0.85 * k); hiss(c, out, n, t, 1900, 150, 0.5, 0.95, 0.95 * k, 0.014, 'lowpass'); for (const s of [-0.6, 0.6]) hiss(c, aside(c, out, s), n, t + rnd(0.03, 0.05 + 0.02 * take), 900, 330, 0.8, 0.32, 0.8 * k, 0.008);
        for (const s of [-0.8, 0.8]) hiss(c, aside(c, out, s), n, t + 0.05, 2300 + 250 * take, 800, 0.6, 1.5, 0.75 * k, 0.14); grains(c, out, n, t + 0.2, 14 + 4 * take, 0.8, 0.25 * k, -1);
      } },
      // the pit goes: 0.8 s to gather, then 2.5 s of sand going round and down, with the hollow of a throat in the middle of it
      'mantle-drains': { level: 0.08, reach: 10, gap: 2, long: 3.4, takes: 2, own: true, play(c, out, t, n, hard, take) {
        const f = 78 + 9 * take, way = take ? 1 : -1; voice(c, out, n, t, [f * 0.8, f * 1.2, f * 1.12, f * 1.2, f * 1.1], 3.3, 0.26, 0.5, 5, [0.25, 0.93]); voice(c, out, n, t, [150, 210, 200, 205, 190], 3.3, 0.2, 1, 2, [0.25, 0.93]);
        for (let i = 0, k = 13; i < k; i++) { const at = 0.22 * i, to = aside(c, out, way * 0.75 * Math.sin(i * 1.2)), v = Math.min(1, 0.25 + at); hiss(c, to, n, t + at, 1900, 850, 0.8, 0.68, 1.1 * v, 0.27); hiss(c, to, n, t + at, 420, 220, 0.6, 0.68, 0.9 * v, 0.27, 'lowpass'); } grains(c, out, n, t + 0.4, 16, 2.7, 0.3);
      } },
      // a wide soft mouth shuts
      'mantle-bites': { level: 0.075, reach: 6, gap: 0.2, takes: 3, own: true, play(c, out, t, n, hard, take) { const f = [185, 210, 160][take]; hiss(c, out, n, t, 420, 1100, 0.9, 0.05, 0.5, 0.025); tone(c, out, t + 0.02, f, f * 0.38, 0.2, 0.9); hiss(c, out, n, t + 0.02, 1300, 280, 0.6, 0.3, 1.1, 0.008, 'lowpass'); tone(c, out, t + 0.08, f * 2.1, f * 1.2, 0.07, 0.2); } },
      // a star comes loose off its back, and a breath of air goes after it
      'mantle-star': { level: 0.04, reach: 7, gap: 0.08, takes: 3, own: true, play(c, out, t, n, hard, take) { star(c, out, t, 0.32, 0.55); hiss(c, out, n, t + 0.01, [1500, 2100, 2700][take], [3000, 1300, 1500][take], 1.1, 0.5, 0.8, 0.06); } },
      // the seven of them light, one and then another, each a little more
      'mantle-lights': { level: 0.06, reach: 9, gap: 0.6, long: 1.1, takes: 3, own: true, play(c, out, t, n, hard, take) { for (let i = 0; i < 7; i++) star(c, aside(c, out, (take - 1) * 0.2 * (i - 3) + rnd(-0.15, 0.15)), t + 0.115 * i + rnd(0, 0.03), 0.16 + 0.07 * i, 0.5); hiss(c, out, n, t, 700, 2300, 1, 0.95, 0.4, 0.78); } },
      // the tail goes back: air over something thin; and it comes round
      'mantle-tail': { level: 0.07, reach: 8, gap: 0.3, long: 0.65, takes: 3, own: true, play(c, out, t, n, hard, take) { hiss(c, out, n, t, 700 + 150 * take, 3300 + 300 * take, 3, 0.62, 1.3, 0.57); hiss(c, out, n, t, 380, 1200, 1.2, 0.62, 0.5, 0.56); } },
      'mantle-lash': { level: 0.09, reach: 9, gap: 0.2, takes: 3, own: true, play(c, out, t, n, hard, take) { hiss(c, out, n, t, 4300 - 500 * take, 1100, 0.6, 0.11, 1.1, 0.002); hiss(c, out, n, t + 0.006, 1300, 300, 0.6, 0.26, 0.8, 0.004, 'lowpass'); tone(c, out, t, 210 - 22 * take, 70, 0.16, 0.7); if (take) hiss(c, out, n, t + 0.05 * take, 2300, 900, 0.8, 0.12, 0.3, 0.01); } },
      // hurt: a breath, caught; and its cry when the light begins to run out of it
      'mantle-hurt': { level: 0.024, reach: 7, gap: 0.55, takes: 3, own: true, play(c, out, t, n, hard, take) { voice(c, out, n, t, [[190, 232, 140], [220, 196, 128], [170, 247, 165]][take], 0.34, 0.7, 1, 4, [0.25, 0.4]); } },
      'mantle-torn': { level: 0.034, reach: 14, gap: 2, long: 2.4, takes: 2, own: true, sure: true, play(c, out, t, n, hard, take) {
        const p = [[98, 220, 208, 165, 69], [110, 185, 233, 156, 73]][take]; voice(c, out, n, t, p, 1.85, 0.8, 1, 6, [0.2, 0.6]); voice(c, out, n, t, p.map((f) => f / 2), 1.9, 0.5, 1, 6, [0.2, 0.6]); voice(c, aside(c, out, 0.4), n, t + 0.09, p.map((f) => f * 1.41), 1.7, 0.26, 0.9, 3, [0.3, 0.5]); tone(c, out, t, 84, 46, 1.2, 0.5);
        hiss(c, out, n, t + 0.2, 1200, 4200, 0.8, 1.9, 0.3, 0.6); for (let i = 0; i < 9; i++) star(c, aside(c, out, rnd(-0.7, 0.7)), t + 0.45 + 0.14 * i + rnd(0, 0.08), 0.16 - 0.012 * i, 0.6);
      } },
      // hurt: it draws the light up into its throat, tighter and tighter, and holds it; and pours it out, a roar with fire in it
      'mantle-dawns': { level: 0.08, reach: 12, gap: 0.6, long: 1.15, takes: 3, own: true, play(c, out, t, n, hard, take) { const f = [58, 65, 52][take]; voice(c, out, n, t, [f, f * 1.12, f * 1.5, f * 2.6], 1.1, 0.7, 0.7, 6, [0.88, 0.94]); hiss(c, out, n, t, 240, 3400, 1.4, 1.1, 0.7, 1.0); hiss(c, out, n, t + 0.1, 90, 420, 0.7, 1.0, 0.9, 0.9, 'lowpass'); for (let i = 0; i < 6; i++) star(c, aside(c, out, i % 2 ? 0.5 : -0.5), t + 0.3 + 0.12 * i, 0.05 + 0.025 * i, 0.3); } },
      'mantle-daybreak': { level: 0.036, reach: 14, gap: 0.6, long: 1.6, takes: 3, own: true, sure: true, play(c, out, t, n, hard, take) {
        const f = [70, 63, 78][take]; voice(c, out, n, t, [f * 2.1, f * 1.7, f * 1.5, f], 1.5, 0.9, 1, 7, [0.02, 0.8]); voice(c, aside(c, out, take % 2 ? 0.4 : -0.4), n, t + 0.02, [f * 3.17, f * 2.5, f * 2.2, f * 1.4], 1.4, 0.35, 1, 5, [0.03, 0.75]); tone(c, out, t, 96, 38, 1.3, 0.8);
        hiss(c, out, n, t, 900, 260, 0.5, 1.45, 1.1, 0.012, 'lowpass'); hiss(c, out, n, t, 2600, 1500, 0.6, 1.4, 0.7, 0.015); hiss(c, out, n, t + 0.7, 1700, 3100, 0.7, 0.75, 0.45, 0.2); grains(c, out, n, t + 0.05, 24 + 4 * take, 1.3, 0.3, -1);
      } },
      // it opens its jaws at you as it goes round, and claps them shut
      'mantle-snap': { level: 0.09, reach: 6, gap: 0.8, takes: 3, own: true, play(c, out, t, n, hard, take) { [0, 0.011, 0.024 + 0.006 * take].forEach((d, i) => hiss(c, out, n, t + d, 2900 - 500 * i, 1300, 2.2, 0.03, 0.9 - 0.2 * i, 0.001)); tone(c, out, t, 190 - 16 * take, 82, 0.09, 0.8); hiss(c, out, n, t + 0.03, 640, 260, 0.8, 0.2, 0.4, 0.01, 'lowpass'); } },
      // sand slumps over it
      'mantle-buried': { level: 0.065, reach: 7, gap: 0.6, long: 1.1, takes: 3, own: true, play(c, out, t, n, hard, take) { tone(c, out, t + 0.05, 96 - 8 * take, 44, 0.7, 0.5); hiss(c, out, n, t, 620, 140, 0.6, 1.1, 0.9, 0.16, 'lowpass'); hiss(c, out, n, t + 0.04, 1800, 700, 0.6, 1.2, 0.5, 0.2); for (let i = 0; i < 1 + take; i++) hiss(c, aside(c, out, rnd(-0.6, 0.6)), n, t + 0.25 + 0.2 * i, 2700, 1200, 0.8, 0.5, 0.35, 0.1); } },
      // one slow beat of the wings
      'mantle-beat': { level: 0.04, reach: 5, gap: 0.3, long: 0.6, takes: 3, own: true, play(c, out, t, n, hard, take) { hiss(c, out, n, t, 330 + 50 * take, 170, 0.7, 0.75, 1, 0.17 + 0.03 * take, 'lowpass'); hiss(c, out, n, t + 0.05, 820 + 120 * take, 420, 0.8, 0.6, 0.4, 0.15); } },
      // well again: it opens its mouth and lets the dawn out, one warm breath that goes on opening upward
      'mantle-heals': { level: 0.07, reach: 20, gap: 4, long: 5.4, takes: 2, own: true, sure: true, play(c, out, t, n, hard, take) {
        const r = take ? 1.122 : 1; voice(c, out, n, t, [87, 117, 131, 175, 175].map((f) => f * r), 5, 0.5, 0.4, 5, [0.55, 0.72]); voice(c, aside(c, out, -0.35), n, t + 0.9, [131, 175, 196, 262, 262].map((f) => f * r), 4.1, 0.28, 0.5, 4, [0.55, 0.7]); voice(c, aside(c, out, 0.35), n, t + 1.8, [233, 262, 349, 349].map((f) => f * r), 3.2, 0.16, 0.6, 3, [0.5, 0.65]);
        hiss(c, out, n, t, 320, 2400, 0.7, 5.6, 0.5, 2.6); for (let i = 0; i < 7; i++) star(c, aside(c, out, rnd(-0.7, 0.7)), t + 2 + 0.36 * i + rnd(0, 0.2), 0.07, 0.9);
      } },
      // its call, once it is well: two notes, the one sliding to the other
      'mantle-well': { level: 0.06, reach: 14, gap: 1, long: 1.6, takes: 3, own: true, play(c, out, t, n, hard, take) { voice(c, out, n, t, [[196, 233, 233, 311, 311, 294], [233, 311, 311, 262, 262, 256], [175, 196, 196, 262, 262, 247]][take], 1.5, 0.6, 0.25, 2.5, [0.25, 0.65]); } },
    };
  })(),
  // the Holdfast's
  ...HOLDFAST,
  // the Broodkeeper's: SONG, the notes of the wind in the Comb (ambience.js), low to high; growl: his throat; reed: his cry over it; bones: he clicks them, as sea dragons do; thump: his weight; wet: his jaws
  // Every hit of his is sharp first, then body, then tail; every wind-up climbs and tightens to its end; and what warns of him is in the middle notes too, since a phone has nothing under 200 Hz.
  // What he does once he is well stays soft: count, well, hatch and chord; and stir and rustle asked for at a size under 0.5
  'brood-stir': { level: 0.11, reach: 8, gap: 0.6, long: 0.9, takes: 3, own: true, play(c, out, t, n, hard, take) {
    if (hard < 0.5) { const f = [262, 294, 233][take] * rnd(0.97, 1.03); reed(c, out, t, [f, f * 1.12, f * 1.4, f * 1.33], 0.5, 0.22); hiss(c, out, n, t, 2600, 1700, 0.9, 0.3, 0.05, 0.06); return; }
    const f = [64, 58, 71][take]; growl(c, out, n, t, [f, f * 1.25, f * 0.9], 0.85, 0.7, { open: [0.7, 1.1] }); bones(c, out, n, t + 0.1, 7 + take, 0.5, 0.5, 700, -1);
  } },
  'brood-call': { level: 0.165, reach: 13, gap: 1.5, long: 1.6, takes: 2, own: true, play(c, to, t, n, hard, take) { const out = driven(c, to);
    const f = [233, 262][take]; growl(c, out, n, t, [f * 0.25, f * 0.36, f * 0.33, f * 0.2], 1.5, 1, { open: [0.8, 1.6], at: [0.25, 0.6] }); reed(c, out, t + 0.06, [f, f * 1.5, f * 1.42, f * 0.89], 1.2, 0.55); reed(c, aside(c, out, 0.35), t + 0.09, [f * 1.06, f * 1.6, f * 1.49, f * 0.9], 1.15, 0.35); bones(c, out, n, t + 0.7, 9, 0.75, 0.5, 620, -1);
  } },
  // his leaves come off him: it tears, he screams, and what is under it is only throat
  'brood-tear': { level: 0.19, reach: 14, gap: 1.5, long: 2, takes: 2, own: true, play(c, to, t, n, hard, take) { const out = driven(c, to);
    const f = [277, 311][take]; thump(c, out, n, t, 88, 0.8); hiss(c, out, n, t, 3600, 900, 0.7, 0.3, 0.8); growl(c, out, n, t, [f * 0.25, f * 0.5, f * 0.42, f * 0.46, f * 0.17], 1.8, 1, { open: [0.9, 1.8], at: [0.12, 0.6], rough: 31 });
    reed(c, aside(c, out, -0.3), t, [f, f * 1.9, f * 1.6, f * 1.85, f * 0.75], 1.5, 0.6); reed(c, aside(c, out, 0.3), t + 0.05, [f * 1.06, f * 2, f * 1.5, f * 1.78, f * 0.7], 1.45, 0.45);
    for (let i = 0; i < 9; i++) hiss(c, aside(c, out, rnd(-0.6, 0.6)), n, t + 0.1 * i + rnd(0, 0.05), rnd(1500, 2600), 900, 1.3, 0.09, 0.8, 0.01); bones(c, out, n, t + 1.1, 9, 0.7, 0.5, 560, -1);
  } },
  // awake, and angry: jaws come apart, a growl from the bottom of him breaks into a scream of three that will not agree, and his bones rattle it out
  'brood-roar': { level: 0.23, reach: 16, gap: 1.2, long: 1.8, takes: 3, own: true, play(c, to, t, n, hard, take) { const out = driven(c, to);
    const f = [330, 370, 294][take] * rnd(0.98, 1.02), b = t + [0.42, 0.36, 0.46][take]; wet(c, out, n, t, 0.6); bones(c, out, n, t + 0.02, 9, 0.4, 0.6, 520, 1);
    growl(c, out, n, t, [52, 60, 132, 148, 118, 50], 1.65, 1, { open: [0.7, 1.9], at: [0.32, 0.7], rough: 24, air: 0.8 }); thump(c, out, n, b, 82, 0.7);
    [[1, 0, 0.95], [1.06, -0.5, 0.75], [1.43, 0.5, 0.55]].forEach(([k, side, v], i) => reed(c, aside(c, out, side), b + 0.02 * i, [f * k, f * k * 2.3, f * k * 2.05, f * k * 2.2, f * k * 0.8], 1.05, v));
    hiss(c, out, n, b, 1100, 2300, 0.9, 1, 0.7, 0.2); bones(c, out, n, b + 0.55, 12, 0.7, 0.7, 640, -1);
  } },
  'brood-hurt': { level: 0.095, reach: 8, gap: 0.3, long: 0.6, takes: 3, own: true, play(c, out, t, n, hard, take) { const f = [330, 370, 294][take] * rnd(0.96, 1.05), dur = 0.24 + 0.24 * hard; growl(c, out, n, t, [f * 0.4, f * 0.46, f * 0.2], dur + 0.08, 0.9, { open: [1.6, 0.9], at: [0.08, 0.4], rough: 34 }); reed(c, out, t, [f * 1.3, f * 1.5, f * 0.9], dur, 0.5); bones(c, out, n, t + 0.02, 4, 0.2, 0.6, 900, -1); } },
  // beaten: the last of the growl runs down, all his plates go slack, and it is a breath
  'brood-fall': { level: 0.13, reach: 11, gap: 2, long: 1.9, takes: 2, own: true, play(c, to, t, n, hard, take) { const out = driven(c, to); growl(c, out, n, t, [92, 74, 52, 38], 1.7, 0.8, { open: [1.5, 0.6], at: [0.06, 0.35], rough: 20 }); reed(c, out, t, [262, 247, 196, take ? 175 : 165], 1.5, 0.35); thump(c, out, n, t + 0.5, 74, 0.6); bones(c, out, n, t + 0.5, 11, 0.9, 0.5, 480, -1); hiss(c, out, n, t + 0.3, 700, 260, 0.7, 1.4, 0.4, 0.3); } },
  // the breath between two attacks, through all his teeth
  'brood-hiss': { level: 0.12, reach: 8, gap: 0.25, takes: 3, own: true, play(c, out, t, n, hard, take) { hiss(c, out, n, t, 2300 + 300 * take, 3900, 0.8, 0.42, 0.95, 0.07); for (let i = 0; i < 9; i++) hiss(c, aside(c, out, i % 2 ? 0.4 : -0.4), n, t + 0.036 * i + rnd(0, 0.012), rnd(2600, 4200), 2200, 3, 0.035, 1.5 - 0.12 * i); growl(c, out, n, t, [84, 96, 70], 0.42, 0.35, { open: [1.3, 0.9], rough: 30 }); } },
  // two beats of a heart much too big for him, while he is angry
  'brood-heart': { level: 0.105, reach: 10, gap: 0.4, long: 0.6, takes: 2, own: true, play(c, out, t, n, hard, take) { [[0, 1], [0.27 + 0.02 * take, 0.7]].forEach(([d, k], i) => { tone(c, out, t + d, 74 - 8 * i, 44, 0.24, k); tone(c, out, t + d, 290 - 30 * i, 150, 0.16, 0.9 * k, 'triangle'); hiss(c, out, n, t + d, 620, 300, 0.8, 0.12, 1.4 * k, 0.01); }); } },
  // his nose against one pearl, and what answers inside it
  'brood-count': { level: 0.032, reach: 3.5, gap: 0.12, takes: 3, own: true, play(c, out, t, n, hard, take) { const f = SONG[2 + Math.round(3 * hard)] * [1, 1.004, 0.996][take]; knock(c, out, n, t, 1500 + 500 * hard, 0.35); tone(c, out, t + 0.012, f, f, 0.34, 0.3); tone(c, out, t + 0.012, f * 2.76, f * 2.76, 0.12, 0.08); } },
  // Sip: he sets himself and his throat works, higher and tighter; the air goes by you to him; his jaws shut
  'brood-draw': { level: 0.12, reach: 9, gap: 0.5, long: 0.9, takes: 2, own: true, play(c, out, t, n, hard, take) { growl(c, out, n, t, [58, 74, 116 + 8 * take], 0.72, 0.7, { open: [0.7, 1.7], at: [0.92, 0.95] }); hiss(c, out, n, t, 600, 2300 + 300 * take, 2.2, 0.72, 1, 0.66); ratchet(c, out, n, t, 9, 0.68, 480, 1150, 0.55); } },
  'brood-sip': { level: 0.18, reach: 10, gap: 0.5, long: 0.6, takes: 2, own: true, play(c, to, t, n, hard, take) { const out = driven(c, to); hiss(c, out, n, t, 420, 2500 + 300 * take, 1.6, 0.48, 1.3, 0.38); hiss(c, out, n, t, 220, 640, 0.8, 0.46, 1, 0.36, 'lowpass'); hiss(c, out, n, t, 1500, 4600, 0.8, 0.45, 0.3, 0.4); growl(c, out, n, t, [78, 96, 172], 0.47, 0.8, { open: [0.8, 1.9], at: [0.85, 0.95], rough: 36 }); bubbles(c, out, t + 0.05, 5, 0.36, 300, 620, 0.25); } },
  'brood-snap': { level: 0.23, reach: 10, gap: 0.3, long: 0.6, takes: 3, own: true, play(c, to, t, n, hard, take) { const out = driven(c, to); const f = [980, 1120, 860][take]; hiss(c, out, n, t, 4200, 1300, 0.7, 0.05, 1.3, 0.001); knock(c, out, n, t, f, 0.9); knock(c, out, n, t + 0.016, f * 0.62, 0.8); thump(c, out, n, t + 0.006, 104 - 8 * take, 1); wet(c, out, n, t + 0.05, 0.6); bones(c, out, n, t + 0.09, 5 + take, 0.3, 0.5, 1000, -1); } },
  // Whistle: a breath, long and deep, and his plates stretch with it; each hole's own note as the wind finds it (size: which hole), with a sour one beside it; and the wind out of it
  'brood-breath': { level: 0.12, reach: 9, gap: 0.5, long: 0.9, takes: 2, own: true, play(c, out, t, n, hard, take) { hiss(c, out, n, t, 340, 1150 + 120 * take, 1.1, 0.8, 1.3, 0.68); hiss(c, out, n, t, 1700, 3300, 0.8, 0.76, 0.3, 0.68); growl(c, out, n, t, [50, 62, 88], 0.8, 0.45, { open: [0.7, 1.4], at: [0.88, 0.94] }); ratchet(c, out, n, t + 0.1, 7, 0.66, 420, 900, 0.4); } },
  'brood-whistle': { level: 0.085, reach: 11, gap: 0.12, long: 0.8, takes: 2, own: true, play(c, out, t, n, hard, take) { const f = SONG[1 + Math.round(3 * hard)] * (take ? 1.003 : 0.997); pipe(c, out, t, [f * 0.94, f, f * 1.03], 0.68, 0.6); pipe(c, out, t, [f * 0.99, f * 1.05, f * 1.09], 0.68, 0.32); pipe(c, out, t, [f * 0.47, f * 0.5, f * 0.515], 0.68, 0.4); hiss(c, out, n, t, f * 1.1, f * 2, 2.5, 0.68, 1.1, 0.6); hiss(c, out, n, t, 260, 700, 0.8, 0.68, 0.9, 0.6, 'lowpass'); } },
  'brood-blow': { level: 0.19, reach: 11, gap: 0.12, long: 0.8, takes: 3, own: true, play(c, to, t, n, hard, take) { const out = driven(c, to); hiss(c, out, n, t, 3800, 1200, 0.6, 0.07, 1, 0.001); thump(c, out, n, t, 92 + 14 * hard, 0.9); hiss(c, out, n, t, 1500, 380, 0.6, 0.55 + 0.05 * take, 1.5, 0.012); hiss(c, out, n, t, 460, 160, 0.7, 0.5, 1.1, 0.02, 'lowpass'); growl(c, out, n, t, [128, 96, 60], 0.5, 0.5, { open: [1.7, 0.8], at: [0.05, 0.3], rough: 40, air: 1.2 }); hiss(c, out, n, t + 0.1, 3900, 2400, 0.7, 0.5, 0.3, 0.05); } },
  // Drift: he goes out with a sigh of leaves and a last word; the weed bows, and there is a clicking in it; the pearls light, and climb; he strikes
  'brood-gone': { level: 0.08, reach: 9, gap: 0.5, long: 0.9, takes: 2, own: true, play(c, out, t, n, hard, take) { hiss(c, out, n, t, 3000, 700 + 200 * take, 0.8, 0.75, 0.9, 0.05); growl(c, out, n, t, [98, 74, 46], 0.7, 0.55, { open: [1.3, 0.6], at: [0.08, 0.3] }); [0, 1, 2, 3].forEach((i) => tone(c, out, t + 0.07 * i, SONG[5 - i], SONG[5 - i] * 0.94, 0.24, 0.07)); bones(c, out, n, t + 0.35, 5, 0.45, 0.4, 700, -1); } },
  'brood-rustle': { level: 0.08, reach: 8, gap: 0.2, long: 0.8, takes: 3, own: true, play(c, out, t, n, hard, take) { for (let i = 0; i < 6 + take; i++) hiss(c, aside(c, out, rnd(-0.5, 0.5)), n, t + 0.07 * i + rnd(0, 0.04), rnd(1500, 2900), 1100, 0.9, 0.14, (hard < 0.5 ? 0.33 : 0.6) * Math.sin(Math.PI * (i + 1) / (8 + take)), 0.04); if (hard >= 0.5) bones(c, out, n, t + 0.25, 4 + take, 0.4, 0.55, 760, 0); } },
  'brood-glow': { level: 0.105, reach: 10, gap: 0.4, long: 1.2, takes: 2, own: true, play(c, out, t, n, hard, take) { const f = SONG[0] * (take ? 1.01 : 1); [1, 1.06, 1.5, 2.12].forEach((k, i) => pipe(c, aside(c, out, 0.25 * (i - 1.5)), t + 0.04 * i, [f * k, f * k * 1.06, f * k * 1.5], 1.02, 0.26 / (1 + 0.3 * i))); growl(c, out, n, t, [52, 60, 104], 1.08, 0.75, { open: [0.7, 1.8], at: [0.93, 0.96], rough: 22 }); ratchet(c, out, n, t + 0.2, 12, 0.86, 460, 1300, 0.5); hiss(c, out, n, t, 700, 2600, 1.4, 1.06, 0.7, 1); } },
  'brood-lash': { level: 0.23, reach: 11, gap: 0.3, long: 0.7, takes: 3, own: true, play(c, to, t, n, hard, take) { const out = driven(c, to); const at = t + 0.08; hiss(c, out, n, t, 700, 3200, 1.1, 0.1, 1.4, 0.075); growl(c, out, n, t, [150, 128, 70], 0.42, 0.7, { open: [1.2, 1.7], at: [0.15, 0.4], rough: 38 }); hiss(c, out, n, at, 4400, 1300, 0.7, 0.05, 1.2, 0.001); knock(c, out, n, at, 820 + 90 * take, 0.9); thump(c, out, n, at, 98 - 6 * take, 1.05); hiss(c, out, n, at, 1700, 420, 0.6, 0.42, 1, 0.006); bones(c, out, n, at + 0.1, 5, 0.3, 0.5, 850, -1); } },
  // his tail, between attacks: the plates close on each other notch by notch (size: how far into the chain, each a step up); and it lands, stone under sand
  'brood-coil': { level: 0.14, reach: 10, gap: 0.12, long: 0.6, takes: 3, own: true, play(c, out, t, n, hard, take) { const p = 1 + 0.6 * hard; ratchet(c, out, n, t, 9 + take, 0.47, 430 * p, 1050 * p, 0.8); growl(c, out, n, t, [56 * p, 70 * p, 112 * p], 0.5, 0.6, { open: [0.8, 1.7], at: [0.9, 0.95], rough: 30 }); hiss(c, out, n, t, 420 * p, 1900 * p, 4, 0.5, 1.4, 0.45); } },
  'brood-crack': { level: 0.23, reach: 12, gap: 0.1, long: 0.7, takes: 3, own: true, play(c, to, t, n, hard, take) { const out = driven(c, to);
    hiss(c, out, n, t, 5200, 1700, 0.6, 0.045, 1.7, 0.0008); knock(c, out, n, t, [1250, 1420, 1080][take], 0.8); thump(c, out, n, t + 0.014, [86, 92, 80][take], 1.1); knock(c, out, n, t + 0.022, [560, 500, 620][take], 0.8);
    hiss(c, out, n, t + 0.02, 2300, 700, 0.6, 0.5, 0.75, 0.02); for (let i = 0; i < 8 + take; i++) hiss(c, aside(c, out, rnd(-0.7, 0.7)), n, t + 0.08 + 0.05 * i + rnd(0, 0.03), rnd(2200, 4400), 1900, 1.8, 0.04, 0.7 * (1 - i / 12), 0.004);
  } },
  // Swing: his tail takes the stone and takes his weight, and the stone tells you when; and over he comes
  'brood-creak': { level: 0.13, reach: 10, gap: 0.4, long: 1.1, takes: 2, own: true, play(c, out, t, n, hard, take) { ratchet(c, out, n, t, 14, 0.94, 300 + 30 * take, 900, 0.8); growl(c, out, n, t, [44, 52, 92 + 6 * take], 0.98, 0.7, { open: [0.7, 1.5], at: [0.92, 0.96], rough: 15 }); hiss(c, out, n, t, 500, 1500, 5, 0.96, 0.9, 0.9); } },
  'brood-swoop': { level: 0.15, reach: 11, gap: 0.3, long: 0.9, takes: 2, own: true, play(c, out, t, n, hard, take) { hiss(c, out, n, t, 380, 1500 + 200 * take, 1, 0.42, 1.4, 0.3); hiss(c, out, n, t + 0.32, 1500, 380, 1, 0.5, 1.2, 0.03); hiss(c, out, n, t + 0.1, 200, 420, 0.7, 0.6, 1.2, 0.24, 'lowpass'); growl(c, out, n, t, [84, 150, 132, 62], 0.85, 1, { open: [1, 1.9], at: [0.35, 0.55], rough: 33 }); reed(c, out, t + 0.04, [349, 494, 330], 0.62, 0.35); } },
  // Curl: every spine at once; and one alone, let go from him (up to a dozen close together, so each is little, and none like the last)
  'brood-spines': { level: 0.23, reach: 11, gap: 0.3, long: 0.7, takes: 3, own: true, play(c, to, t, n, hard, take) { const out = driven(c, to); hiss(c, out, n, t, 4600, 1500, 0.6, 0.06, 1.2, 0.001); for (let i = 0; i < 7; i++) knock(c, aside(c, out, rnd(-0.5, 0.5)), n, t + 0.008 * i, 1000 + 170 * i + 60 * take, 0.4); thump(c, out, n, t + 0.01, 96, 1); growl(c, out, n, t, [140, 118, 64], 0.5, 0.7, { open: [1.9, 0.9], at: [0.05, 0.3], rough: 42 }); hiss(c, out, n, t, 2600, 700, 0.7, 0.36, 0.9, 0.004); bones(c, out, n, t + 0.12, 8, 0.45, 0.55, 1100, -1); } },
  'brood-quill': { level: 0.07, reach: 9, gap: 0.03, takes: 3, own: true, play(c, out, t, n, hard, take) { const f = [1500, 1750, 1300][take] * rnd(0.88, 1.12); knock(c, out, n, t, f * 0.6, 0.7); hiss(c, out, n, t, f * 1.7, f, 7, 0.22, 2.2, 0.006); tone(c, out, t, f * 0.32, f * 0.18, 0.07, 0.6, 'triangle'); pipe(c, out, t, [f * 1.1, f * 1.25, f * 0.8], 0.24, 0.22); } },
  // well: the shell goes off his eggs, up him to his nose; one of them is out; and the Comb, that had one note, has another (size: how many have gone)
  'brood-well': { level: 0.06, reach: 12, gap: 3, long: 3.4, takes: 2, own: true, play(c, out, t, n, hard, take) { SONG.slice(take, 6 + take).forEach((f, i) => { tone(c, aside(c, out, 0.15 * (i % 2 ? 1 : -1)), t + 0.4 * i, f, f, 1.2, 0.3 / (1 + 0.25 * i)); plink(c, out, t + 0.4 * i, f * 2, 0.12, 0.3); }); hiss(c, out, n, t, 500, 2400, 0.9, 2.8, 0.25, 2); } },
  'brood-hatch': { level: 0.05, reach: 4, gap: 0.4, long: 0.8, takes: 3, sure: true, play(c, out, t, n, hard, take) { knock(c, out, n, t, 1700 + 120 * take, 0.6); knock(c, out, n, t + 0.09, 2100, 0.5); for (let i = 0; i < 3 + take; i++) plink(c, out, t + 0.18 + 0.075 * i, SONG[3 + (i + take) % 4] * 2, 0.25 / (1 + 0.3 * i), 0.22); pipe(c, out, t + 0.3, [1865, 2350, 2093], 0.3, 0.12); } },
  'brood-chord': { level: 0.05, reach: 8, gap: 1, long: 3.6, takes: 2, sure: true, play(c, out, t, n, hard, take) { const k = 1 + Math.round(6 * hard); for (let i = 0; i < k; i++) { const f = SONG[(2 + 3 * i) % 7]; pipe(c, aside(c, out, 0.5 * Math.sin(i * 2.4 + take)), t + 0.1 * i, [f * 0.985, f, f, f * 0.995], 2.6, 0.5 / Math.sqrt(k)); } hiss(c, out, n, t, 700, 1000, 0.8, 2.6, 0.18, 1.1); } },
  // the first soldier's
  ...FARBELL,
});

// What is recorded of the Broodkeeper (the elite-broodkeeper pack) and the Nightmantle (elite-nightmantle), over what is worked out above: recorded.js says how to read it. What each does once it is well has none
record(SOUNDS, {
  'brood-stir': [0.4, ['keeper-growl', 0.48, { over: 0.5 }]],
  'brood-call': [0.45, ['keeper-call', 0.75]],
  'brood-tear': [0.35, ['keeper-call', 0.81], ['keeper-rustle', 0.58, { at: 0.02 }]],
  'brood-roar': [0.35, ['keeper-roar', 1.1]],
  'brood-hurt': [0.35, ['keeper-cry', 0.9]],
  'brood-fall': [0.5, ['keeper-growl', 0.93], ['keeper-rustle', 0.56, { at: 0.5 }]],
  'brood-hiss': [0.35, ['keeper-hiss', 1.7]],
  'brood-draw': [0.8, ['keeper-breath', 1.9, { fill: [0.72, 0.72] }]],
  'brood-sip': [0.8, ['keeper-breath', 1.8, { fill: [0.48, 0.48] }]],
  'brood-snap': [0.3, ['keeper-snap', 1.6]],
  'brood-breath': [0.8, ['keeper-breath', 2, { fill: [0.8, 0.8] }]],
  'brood-blow': [0.3, ['keeper-blow', 1.5]],
  'brood-gone': [0.4, ['keeper-rustle', 3], ['keeper-hiss', 1.5]],
  'brood-rustle': [0.4, ['keeper-rustle', 0.51]],
  'brood-glow': [0.6, ['keeper-creak', 4.8, { fill: [1.06, 1.06] }]],
  'brood-lash': [0.3, ['keeper-lash', 1.6]],
  'brood-coil': [0.4, ['keeper-creak', 6.2, { fill: [0.5, 0.5] }]],
  'brood-crack': [0.3, ['keeper-crack', 1.6]],
  'brood-creak': [0.35, ['keeper-creak', 5.3, { fill: [0.96, 0.96] }]],
  'brood-swoop': [0.35, ['keeper-swoop', 1.3]],
  'brood-spines': [0.3, ['keeper-spines', 1.8]],
  'brood-quill': [0.45, ['keeper-quill', 0.68]],
  'mantle-wake': [0.45, ['night-voice', 1.5]],
  'mantle-under': [0.35, ['night-pour', 2.8], ['night-wing', 0.69]],
  'mantle-out': [0.35, ['night-burst', 1.8]],
  'mantle-runs': [0.8, ['night-slide', 2.3, { fill: [1.03, 1.03] }]],
  'mantle-cuts': [0.35, ['night-burst', 1.7], ['night-lash', 0.8, { most: 30, side: 0.6 }]],
  'mantle-sinks': [0.8, ['night-slide', 2.4, { fill: [0.94, 0.94] }]],
  'mantle-folds': [0.3, ['night-fold', 1.6], ['night-pour', 0.5, { at: 0.05, side: 0.5 }]],
  'mantle-leaps': [0.35, ['night-burst', 1.8], ['night-wing', 1.4, { at: 0.1 }]],
  'mantle-falls': [0.8, ['night-fall', 2.6, { fill: [0.94, 0.94] }]],
  'mantle-lands': [0.3, ['night-land', 1.8], ['night-pour', 0.9, { at: 0.08, most: 40, side: 0.6 }]],
  'mantle-drains': [0.4, ['night-drain', 1.4]],
  'mantle-bites': [0.35, ['night-jaw', 2.4]],
  'mantle-tail': [0.8, ['night-wing', 3.2, { fill: [0.62, 0.62] }]],
  'mantle-lash': [0.3, ['night-lash', 2.4]],
  'mantle-hurt': [0.35, ['night-cry', 1.5]],
  'mantle-torn': [0.45, ['night-voice', 2.3]],
  'mantle-dawns': [0.8, ['night-dawn', 2.5, { fill: [1.1, 1.1] }]],
  'mantle-daybreak': [0.35, ['night-voice', 3.7], ['night-burst', 2.6]],
  'mantle-snap': [0.3, ['night-jaw', 1.7]],
  'mantle-buried': [0.4, ['night-pour', 0.98], ['night-land', 0.38]],
  'mantle-beat': [0.4, ['night-wing', 0.34]],
}, ['brood-coil']);

// (the Broodkeeper's) the notes of the wind in the Comb, and a voice like a reed under water: `path` (Hz) over `dur` s, thin at the top, with a shake in it
const SONG = [349.2, 698.5, 784, 932.3, 1046.5, 1174.7, 1396.9];
function reed(c, out, t, path, dur, k) {
  const o = c.createOscillator(), b = c.createBiquadFilter(), g = c.createGain(), w = c.createOscillator(), d = c.createGain(), end = t + dur; o.type = 'sawtooth'; b.type = 'lowpass'; b.Q.value = 2.5; b.frequency.setValueAtTime(path[0] * 2, t); b.frequency.linearRampToValueAtTime(path[0] * 4.5, t + dur * 0.4); b.frequency.linearRampToValueAtTime(path[0] * 1.6, end);
  o.frequency.setValueAtTime(path[0], t); path.slice(1).forEach((f, i) => o.frequency.exponentialRampToValueAtTime(f, t + dur * (i + 1) / (path.length - 1))); w.frequency.value = 17; d.gain.value = path[0] * 0.025; w.connect(d).connect(o.frequency);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(k * 0.6, t + Math.min(0.06, dur * 0.2)); g.gain.setValueAtTime(k * 0.6, t + dur * 0.55); g.gain.exponentialRampToValueAtTime(0.0001, end); o.connect(b).connect(g).connect(out); for (const q of [o, w]) { q.start(t); q.stop(end + 0.03); }
}

// his throat: two low saws and one an octave under, never quite together, shaken `rough` times a second and driven hard, through a mouth (three hollows, `open`: how wide it starts and how wide it gets) with `air` in it.
// at: when of `dur` it is full, and until when it stays so (0..1)
const GRIT = Float32Array.from({ length: 257 }, (_, i) => Math.tanh((i / 128 - 1) * 3));
function growl(c, out, n, t, path, dur, k, { open = [0.8, 1.4], at = [0.25, 0.6], rough = 27, air = 0.6 } = {}) {
  const end = t + dur, all = [], into = c.createGain(), grit = c.createWaveShaper(), g = c.createGain(), shake = c.createOscillator(), by = c.createGain(), slow = c.createOscillator(), bend = c.createGain(), s = c.createBufferSource(), a = c.createGain();
  for (const m of [1, 1.019, 0.5]) { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(path[0] * m, t); path.slice(1).forEach((f, i) => o.frequency.exponentialRampToValueAtTime(f * m, t + dur * (i + 1) / (path.length - 1))); bend.connect(o.detune); o.connect(into); all.push(o); }
  slow.frequency.value = rnd(2, 3.4); bend.gain.value = 45; slow.connect(bend); shake.type = 'triangle'; shake.frequency.setValueAtTime(rough * rnd(0.85, 1), t); shake.frequency.linearRampToValueAtTime(rough * rnd(1, 1.25), end); by.gain.value = 0.32; into.gain.value = 0.38; shake.connect(by).connect(into.gain);
  s.buffer = n; s.loop = true; a.gain.value = air; s.connect(a).connect(into); grit.curve = GRIT; into.connect(grit);
  for (const [hz, q, v, moves] of [[130, 0.8, 0.32, 0], [430, 2.5, 1.2, 1], [1050, 4, 1, 1], [2300, 4, 0.4, 0.5]]) { const f = c.createBiquadFilter(), v_ = c.createGain(), wide = (w) => hz * w ** moves; f.type = 'bandpass'; f.Q.value = q; f.frequency.setValueAtTime(wide(open[0]), t); f.frequency.exponentialRampToValueAtTime(wide(open[1]), t + dur * at[1]); v_.gain.value = v; grit.connect(f).connect(v_).connect(g); }
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(k * 0.12, t + 0.015); g.gain.exponentialRampToValueAtTime(k, t + dur * at[0]); g.gain.setValueAtTime(k, t + dur * at[1]); g.gain.exponentialRampToValueAtTime(k * 0.02, end - 0.02); g.gain.linearRampToValueAtTime(0, end); g.connect(out); for (const q of [...all, shake, slow, s]) { q.start(t); q.stop(end + 0.03); }
}
// one bone on another, dry and hollow; a run of k of them over `dur`, never even (lean: louder toward the end, 1, or the start, -1); and k that close up on each other and climb lo → hi (Hz), as something is wound tight
const bone = (c, out, n, t, f, k) => { tone(c, out, t, f, f * 0.8, 0.03, k); hiss(c, out, n, t, f * 2.3, f * 1.7, 3, 0.022, k * 1.3, 0.001); };
const bones = (c, out, n, t, k, dur, level, f, lean) => { for (let i = 0; i < k; i++) { const u = (i + 0.7 * Math.random()) / k; bone(c, aside(c, out, rnd(-0.5, 0.5)), n, t + dur * u, f * rnd(0.8, 1.35), level * rnd(0.6, 1) * (lean > 0 ? 0.3 + 0.7 * u : lean < 0 ? 1 - 0.75 * u : 1)); } };
const ratchet = (c, out, n, t, k, dur, lo, hi, level) => { for (let i = 0; i < k; i++) { const u = i / (k - 1); bone(c, out, n, t + dur * (1 - (1 - u) ** 1.6), lo * (hi / lo) ** u * rnd(0.97, 1.03), level * (0.3 + 0.7 * u)); } };
// his weight: what is felt, f (Hz) and falling; and the same blow an octave and more up, where a phone has it
const thump = (c, out, n, t, f, k) => { tone(c, out, t, f * 1.5, f * 0.45, 0.36, 0.75 * k); tone(c, out, t, f * 4, f * 1.9, 0.16, 0.75 * k, 'triangle'); hiss(c, out, n, t, 720, 260, 0.7, 0.2, 1.5 * k, 0.003); };
// jaws, and what hangs between the teeth
const wet = (c, out, n, t, k) => { hiss(c, out, n, t, 520, 1500, 4, 0.1, 1.6 * k, 0.05); hiss(c, out, n, t + 0.05, 1900, 600, 3, 0.09, 1.1 * k, 0.01); bubbles(c, out, t + 0.03, 4, 0.18, 340, 760, 0.3 * k); };
// what a whole blow goes through: loud things in it lean on each other instead of adding up, so it is dense and its peak is held (at 1.15 of its level)
const driven = (c, out) => { const a = c.createGain(), w = c.createWaveShaper(), b = c.createGain(); a.channelCount = 1; a.channelCountMode = 'explicit'; a.gain.value = 0.3; w.curve = GRIT; b.gain.value = 1.15; a.connect(w).connect(b).connect(out); return a; };

export function buildSound({ land }) {
  const ear = { x: 0, z: 0, rx: 1, rz: 0 };         // where the jelly is, and which way is right
  let own = null, run = null, coast = null, was = 0, since = 0, within = true;   // (since: s since the last step was heard; within: it is in water)
  const S = {
    name: 'sound',
    // (none while sound is locked, muted or off: then nothing is made at all)
    outlet() { const A = audio(); return !A || A.ctx.state !== 'running' || isMuted() ? null : own ||= outlet(A.ctx, A.master); },
    play(what, pos, hard) { const A = S.outlet(), quiet = A && run ? ambienceLevel(run.ambienceState()) : 1; return !!A && quiet > 0 && sound(A, what, pos ?? ear, hard, ear, quiet, 0, SOUNDS); },
    // what is under it here: in water, on sand the sea has packed, or on dry loose sand
    under(p) { const deep = coast ? coast.deep(p.x, p.z) : -1; return deep > 0.004 ? 'water' : land.at(p.x, p.z) < 0.05 || deep > -0.02 ? 'damp' : 'sand'; },
    tick(r) { run = r; },
    update(dt, view) {
      const P = view.player.position, m = view.camera.matrixWorld.elements; coast = view.coast;
      ear.x = P.x; ear.z = P.z; ear.rx = m[0]; ear.rz = m[2];
      const low = P.y - land.at(P.x, P.z) < 0.03, wet = low && S.under(P) === 'water', into = wet && !within && since > 0.15; since += dt;      // a step is where its light runs out over the sand (coast.js), and where it goes into water
      if (coast.stepped < was || into) { const u = S.under(P); S.play(u === 'water' ? 'wade-step' : `${u}-step`, P, u === 'water' ? Math.min(1, coast.deep(P.x, P.z) / 0.05) : 0.5); since = 0; }
      was = coast.stepped; within = wet;
    },
    wake() { S.play('well-breath', { x: 0, z: 0 }, 1); },
    reset() { was = 0; within = true; },
  };
  bus.on('coast_sound', ({ kind, pos, size }) => S.play(kind, pos, size));
  bus.on('land', ({ pos, drop }) => S.play(S.under(pos) === 'water' ? 'water-land' : 'sand-land', pos, Math.min(1, drop / 0.3)));
  return S;
}
