// The Morrowstrand's small sounds: what its crabs, birds and fish do, its hazards as they come, and the sand and the water under the jelly. (What is always there, the sea
// and the wind, is the bed: ambience.js `COAST`, `ONCE.coast`.) All of it is worked out here; there are no recordings. It plays as the shore's does, and through the same player (shore-sound.js).
//
//   bus.emit('coast_sound', { kind, pos, size })   kind: a name in SOUNDS; pos: where; size: 0..1, how hard, how big. A name it does not know is ignored
import { ambienceLevel, aside, plink, tone } from './ambience.js';
import { bus } from './events.js';
import { audio, isMuted } from './sfx.js';
import { hiss, knock, outlet, rnd, sound } from './shore-sound.js';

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
  'sand-step': { level: 0.024, reach: 2, gap: 0.1, takes: 3, own: true, play(c, out, t, n, hard, take) { hiss(c, out, n, t, rnd(1900, 2500), 1300, 0.6, 0.08 + 0.02 * take, 0.55, 0.022); hiss(c, out, n, t + 0.03, 4800, 3600, 0.8, 0.07, 0.18, 0.02); } },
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
  // the Holdfast's
  // the Broodkeeper's
  // the first soldier's
});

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
