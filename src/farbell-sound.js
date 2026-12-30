// The Farbell's sounds: the sea leaving, the first soldier's duel, the others getting up, and its reflection as a bell of standing water. Glass, water, breath and one deep
// bell. Its attacks and its voice have recordings (RECORDED, below) over what is worked out here; all the rest is only worked out. They are put into the strand's own (coast-sound.js SOUNDS) and played as those are: bus.emit('coast_sound', { kind, pos, size }).
//
// `size` is s for the ones that take as long as they are told (ribs, undertow, grasp until it snaps, surge, wave-up, toll-up); which way or whose for lash and chooses; how hard, 0..1, for the rest.
// Each Warning is known by its shape: ribs climb and stop dead · leap goes up and is gone · light falls · the Toll thins out upward to nothing · the wave sinks away, side after
// side · the undertow drags · the rim shuts everything from the top down.
import { aside, plink, tone } from './ambience.js';
import { audio, makeRoom, takeFrom } from './sfx.js';
import { hiss, rnd } from './shore-sound.js';

// up to `level` at `peak` (0..1 of `dur`) and down to nothing at `dur`; a peak near 1 is a stress let go all at once
const swell = (g, t, dur, level, peak) => { g.gain.value = 0; const top = t + Math.min(dur * peak, dur - 0.012); g.gain.setValueAtTime(level * 0.03, t); g.gain.exponentialRampToValueAtTime(level, top); if (peak < 0.9) g.gain.exponentialRampToValueAtTime(level * 0.02, t + dur - 0.01); g.gain.linearRampToValueAtTime(0, t + dur); };
// (`value` too: until its first event a note would be at 440, and in a deep one that is a click)
const slide = (p, path, t, dur) => { p.value = path[0]; p.setValueAtTime(path[0], t); path.slice(1).forEach((f, i) => p.exponentialRampToValueAtTime(f, t + dur * (i + 1) / (path.length - 1))); };
// water, breath, sand: noise through a filter that slides along `path` (Hz)
function wash(c, out, n, t, path, q, dur, level, peak = 0.4, type = 'bandpass') {
  const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = n; s.loop = true; f.type = type; f.Q.value = q; slide(f.frequency, path, t, dur); swell(g, t, dur, level, peak);
  s.connect(f).connect(g).connect(out); s.start(t, Math.random()); s.stop(t + dur + 0.02);
}
// a note that swells, sliding along `path` (Hz)
function sing(c, out, t, path, dur, level, peak = 0.4, type = 'sine') { const o = c.createOscillator(), g = c.createGain(); o.type = type; slide(o.frequency, path, t, dur); swell(g, t, dur, level, peak); o.connect(g).connect(out); o.start(t); o.stop(t + dur + 0.02); }
// what goes through it shakes, `a` to `b` times a second, by `depth`
function shake(c, out, t, dur, a, b, depth, type = 'sine') { const g = c.createGain(), o = c.createOscillator(), d = c.createGain(); g.gain.value = 1 - depth / 2; d.gain.value = depth / 2; o.type = type; o.frequency.setValueAtTime(a, t); o.frequency.linearRampToValueAtTime(b, t + dur); o.connect(d).connect(g.gain); g.connect(out); o.start(t); o.stop(t + dur + 0.02); return g; }
// what goes through it crosses from one side to the other
function cross(c, out, t, dur, from, to) { const p = aside(c, out, from); if (p !== out) { p.pan.setValueAtTime(from, t); p.pan.linearRampToValueAtTime(to, t + dur); } return p; }
// sea glass struck: its note, and the two above it that are not in tune with it
const glass = (c, out, t, f, dur, k) => { tone(c, out, t, f, f * 0.996, dur, k); tone(c, out, t, f * 2.32, f * 2.31, dur * 0.55, k * 0.32); tone(c, out, t, f * 3.87, f * 3.86, dur * 0.22, k * 0.12); };
// The bell: each note of it twice, not quite together, so that it beats slowly; the higher, the sooner gone
const BELL = [[1, 0.3, 1], [2, 0.42, 0.9], [2.38, 0.3, 0.75], [3, 0.36, 0.7], [4, 0.72, 0.72], [5.3, 0.42, 0.5], [6.7, 0.24, 0.3]];
const bell = (c, out, t, f, dur, k) => BELL.forEach(([r, a_, l], i) => { const a = i < 4 ? a_ * 0.6 : a_;   // (struck, its upper notes lead: they are what a phone has of it)
  tone(c, out, t, f * r, f * r, dur * l, k * a, i ? 'sine' : 'triangle'); if (i < 5) tone(c, out, t, f * r * 1.006 + 0.4, f * r * 1.006 + 0.4, dur * l * 0.9, k * a * 0.6); });
// What a phone cannot play it can still be told of: what goes through here is bent out of shape, which gives a deep note the ones above it, and only those (over `low` Hz) come out
const BENT = Float32Array.from({ length: 1025 }, (_, i) => Math.tanh((i / 512 - 1) * 4 + 0.45) - Math.tanh(0.45));
function torn(c, out, drive, level, low = 420) { const g = c.createGain(), w = c.createWaveShaper(), f = c.createBiquadFilter(), v = c.createGain(); g.gain.value = drive; w.curve = BENT; f.type = 'highpass'; f.frequency.value = low; v.gain.value = level; g.connect(w).connect(f).connect(v).connect(out); return g; }
// so a deep note goes both ways: as it is, for its weight, and torn, to be heard at all
const both = (c, out, drive, level, low) => { const g = c.createGain(), v = c.createGain(); v.gain.value = 0.6; g.connect(v).connect(out); g.connect(torn(c, out, drive, level, low)); return g; };
const DEEP = 58.27, NOTES = [233, 277, 311, 349, 466, 523, 622, 698];           // the Well's own note, and the ones the others hum
const some = (k) => Array.from({ length: k }, (_, i) => (k > 1 ? 1.7 * i / (k - 1) - 0.85 : 0));   // k places across, side to side
const secs = (s, lo, hi) => Math.min(hi, Math.max(lo, s));

// level, reach, gap, long, takes, own: as in shore-sound.js SOUNDS (all are `own`: a Boss fight turns the rest of the strand down, not these)
export const FARBELL = {
  // ---- it comes
  // the sea leaves, all of it: a long breath going away, taking the small stones along; and after it nothing at all
  'farbell-breath': { level: 0.22, reach: 60, gap: 3, long: 5.1, takes: 2, play(c, out, t, n, hard, take) {
    wash(c, out, n, t, [900, 1500, 620, 240], 0.7, 5, 0.75, 0.24); wash(c, aside(c, out, -0.6), n, t, [2400, 2900, 1300, 700], 0.8, 4.4, 0.3, 0.3); wash(c, aside(c, out, 0.6), n, t + 0.25, [2100, 2600, 1100, 600], 0.8, 4.2, 0.3, 0.3);
    sing(c, out, t, [DEEP * 2, DEEP * 1.9, DEEP * 1.4], 4.8, 0.05, 0.3, 'triangle'); sing(c, out, t + 0.4, [466, 440, 349], 4.2, 0.035, 0.35);
    for (let i = 0, k = 12 + 3 * take; i < k; i++) { const u = (i / k) ** 0.8; hiss(c, aside(c, out, rnd(-0.8, 0.8)), n, t + 0.5 + 3.2 * u, rnd(1700, 2500), 1300, 3, 0.02, 0.3 * (1 - u)); }
  } },
  // ---- how it moves
  // one arm-tip put down on wet sand: a tick of glass, a press; nothing over
  'farbell-step': { level: 0.079, reach: 5, gap: 0.05, takes: 3, play(c, out, t, n, hard, take) { const f = [880, 988, 784][take] * rnd(0.985, 1.015); tone(c, out, t, f, f * 0.99, 0.05, 0.3); tone(c, out, t, f * 0.5, f * 0.36, 0.03, 0.4); hiss(c, out, n, t, 1500, 900, 1.1, 0.03, 0.8, 0.003); } },
  // the Tell of everything it does: its ribs fill. A wet finger round the rim of a glass, harder and harder, and it stops dead at `size` s
  'farbell-ribs': { level: 0.14, reach: 14, gap: 0.15, long: 1.8, takes: 2, play(c, out, t, n, s, take) {
    const d = secs(s, 0.2, 3), f = [622, 587][take], rub = shake(c, out, t, d, 9, 27, 0.55);
    sing(c, rub, t, [f, f * 1.12, f * 1.68], d, 0.6, 0.97); sing(c, rub, t, [f * 1.012, f * 1.15, f * 1.78], d, 0.45, 0.97); sing(c, rub, t, [f * 2.32, f * 2.6, f * 3.6], d, 0.08, 0.97); wash(c, rub, n, t, [f * 1.4, f * 1.6, f * 2.4], 7, d, 0.9, 0.97);
  } },
  // a flick of the bell, and a Shot away: a lip of glass, and air after it
  'farbell-shot': { level: 0.26, reach: 14, gap: 0.07, takes: 3, play(c, out, t, n, hard, take) { const f = [523, 587, 494][take] * rnd(0.98, 1.02); tone(c, out, t, f * 1.6, f * 0.8, 0.11, 0.6, 'triangle'); tone(c, out, t, f * 2.32, f * 2.1, 0.09, 0.14); hiss(c, out, n, t, 1900, 1100, 1, 0.035, 0.9, 0.002); wash(c, out, n, t + 0.02, [1700, 1200, 620], 1.8, 0.34, 0.7, 0.2); } },
  // one skip over the wet sand: three touches, further and further apart; and the brake, all its arms dragging, cut off
  'farbell-skid': { level: 0.24, reach: 14, gap: 0.3, long: 1, takes: 2, play(c, out, t, n, hard, take) {
    wash(c, out, n, t, [700, 1700, 1100], 1.2, 0.42, 0.9, 0.5); [0, 0.09, 0.22].forEach((at, i) => { hiss(c, out, n, t + at, 1500, 700, 0.9, 0.06, 0.8 - 0.12 * i, 0.003); tone(c, out, t + at, 620 - 40 * i, 330, 0.05, 0.4); });
    const drag = shake(c, out, t + 0.34, 0.5, 34 + 4 * take, 15, 0.7); wash(c, drag, n, t + 0.34, [1300, 1900, 2300], 1.5, 0.5, 1.5, 0.35); sing(c, drag, t + 0.34, [392, 466, 587], 0.46, 0.18, 0.5, 'triangle'); hiss(c, out, n, t + 0.84, 1500, 900, 1, 0.12, 0.25, 0.005);
  } },
  // straight up: the sand lets go, and a breath goes up out of hearing
  'farbell-leap': { level: 0.3, reach: 14, gap: 0.25, long: 0.7, takes: 2, play(c, out, t, n, hard, take) { tone(c, out, t, 330, 660, 0.12, 0.4, 'triangle'); hiss(c, out, n, t, 800, 1500, 0.8, 0.1, 0.8, 0.004); wash(c, out, n, t + 0.02, [500, 1500, 2500], 2, 0.6, 1.8, 0.22); sing(c, out, t + 0.03, [440 + 50 * take, 830, 1245], 0.5, 0.16, 0.2); } },
  // and down: its own small weight, very fast, on sand under a hair of water; the ring of it running out, and its glass left humming
  'farbell-drop': { level: 0.17, reach: 14, gap: 0.2, long: 1, takes: 3, play(c, out, t, n, hard, take) {
    tone(c, out, t, 170, 52, 0.3, 0.3); tone(c, out, t, 620, 210, 0.13, 0.7, 'triangle'); hiss(c, out, n, t, 1300, 420, 0.7, 0.16, 1.2, 0.002); wash(c, aside(c, out, -0.5), n, t + 0.05, [1100, 1900, 2300], 0.9, 0.62, 0.6, 0.25); wash(c, aside(c, out, 0.5), n, t + 0.05, [1000, 1700, 2100], 0.9, 0.7, 0.6, 0.25);
    const f = [466, 494, 440][take]; tone(c, out, t + 0.01, f, f * 0.98, 0.8, 0.16); tone(c, out, t + 0.01, f * 1.03, f, 0.7, 0.11);
  } },
  // all its arms at once, low and wide: 0 left to right, 0.5 right to left (a little higher), 1 both, which meet in front of you
  'farbell-lash': { level: 0.25, reach: 14, gap: 0.12, long: 0.6, takes: 2, play(c, out, t, n, beat, take) {
    const both = beat > 0.75, up = beat > 0.25 && !both ? 1.22 : 1;
    for (const way of both ? [-1, 1] : beat > 0.25 ? [1] : [-1]) { const p = cross(c, out, t, 0.34, 0.8 * way, both ? 0 : -0.8 * way); for (let i = 0; i < 3; i++) wash(c, p, n, t + i * 0.028, [520, (1500 + 260 * i) * up * rnd(0.95, 1.05), 640], 1.6, 0.34 + 0.03 * take, (both ? 0.9 : 1.1) - 0.15 * i, 0.5); sing(c, p, t, [415 * up, 554 * up, 370 * up], 0.32, 0.16, 0.45, 'triangle'); }
    if (both) { hiss(c, out, n, t + 0.24, 1500, 600, 0.8, 0.14, 0.9, 0.004); tone(c, out, t + 0.24, 560, 200, 0.16, 0.45, 'triangle'); }
  } },
  // ---- what is done to it
  // sea glass struck: dull with years, but glass
  'farbell-hurt': { level: 0.18, reach: 14, gap: 0.14, takes: 3, play(c, out, t, n, hard, take) { const k = 0.6 + 0.4 * hard, f = [784, 740, 831][take] * rnd(0.99, 1.01); glass(c, out, t, f, 0.36, 0.6 * k); tone(c, out, t, f * 0.52, f * 0.4, 0.07, 0.6 * k, 'triangle'); hiss(c, out, n, t, 2100, 1300, 1.2, 0.03, 0.9 * k, 0.002); } },
  // it drops: its note falls with it, a small wet landing, and its light stutters, trying to hold
  'farbell-stun': { level: 0.24, reach: 14, gap: 0.8, long: 2, takes: 2, play(c, out, t, n, hard, take) {
    glass(c, out, t, 659, 0.4, 0.5); sing(c, out, t, [784, 523, 233], 0.44, 0.35, 0.15, 'triangle'); tone(c, out, t + 0.4, 260, 120, 0.14, 0.6, 'triangle'); hiss(c, out, n, t + 0.4, 1200, 500, 0.8, 0.16, 0.8, 0.004);
    const lit = c.createGain(); lit.connect(out); lit.gain.setValueAtTime(0, t); for (let at = t + 0.55, on = 1; at < t + 1.85; at += on ? rnd(0.04, 0.09) : rnd(0.05, 0.2), on ^= 1) lit.gain.setTargetAtTime(on ? rnd(0.5, 1) : rnd(0.02, 0.2), at, 0.012);
    sing(c, lit, t + 0.5, [587, 622, 554], 1.45, 0.3, 0.2); sing(c, lit, t + 0.5, [594, 627, 566], 1.45, 0.2, 0.2); sing(c, lit, t + 0.5, [1362, 1443, 1285], 1.3, 0.05, 0.2); wash(c, lit, n, t + 0.5, [1700, 1300], 4, 1.4, 0.35 + 0.1 * take, 0.2);
  } },
  // a stage ends: behind the walls the sea leans, and groans
  'farbell-change': { level: 0.14, reach: 60, gap: 2, long: 3.6, takes: 2, play(c, out, t, n, hard, take) {
    const heave = shake(c, out, t, 3.5, 5, 2.4, 0.45); [[-0.7, 0, 1], [0.7, 0.35, 1.19], [0, 0.8, 0.84]].forEach(([side, at, r]) => { const p = aside(c, heave, side), f = (82 + 6 * take) * r; for (const [hz, q, k] of [[520, 6, 3], [880, 7, 2.4]]) { const b = c.createBiquadFilter(); b.type = 'bandpass'; b.frequency.value = hz * r; b.Q.value = q; b.connect(p); sing(c, b, t + at, [f, f * 1.32, f * 0.78], 2.6, k, 0.42, 'sawtooth'); } });
    wash(c, out, n, t, [160, 420, 130], 0.7, 3.5, 0.3, 0.4, 'lowpass'); wash(c, out, n, t + 0.3, [600, 1300, 500], 0.7, 3, 0.6, 0.45); sing(c, out, t, [DEEP, DEEP * 1.12, DEEP * 0.9], 3.4, 0.1, 0.4);
  } },
  // ---- the others
  // the pale ones get up, all round: wet sand letting go of each, and under its breath the note it had
  'farbell-selves': { level: 0.24, reach: 60, gap: 2, long: 3.4, takes: 2, play(c, out, t, n, hard, take) {
    some(8).forEach((side, i) => { const k = (i * 5 + take * 3) % 8, at = t + k * 0.24 + rnd(0, 0.08), p = aside(c, out, side), f = NOTES[[3, 0, 6, 2, 5, 1, 7, 4][k]]; wash(c, p, n, at, [600, 1600], 1.3, 0.3, 0.6, 0.6); sing(c, p, at + 0.12, [f * 0.944, f, f * 1.004], 1.4, 0.26, 0.3); });
    sing(c, out, t, [DEEP * 2, DEEP * 2.02], 3.3, 0.05, 0.5, 'triangle');
  } },
  // they step together, once: ten small feet that are one, and the short hum of the line
  'farbell-march': { level: 0.15, reach: 60, gap: 0.2, long: 0.6, takes: 3, play(c, out, t, n, hard, take) { some(7).forEach((side, i) => hiss(c, aside(c, out, side), n, t + rnd(0, 0.035), rnd(900, 1300), 560, 1, 0.13, 1.5, 0.005)); tone(c, out, t + 0.012, 150 + 8 * take, 78, 0.18, 0.35, 'triangle'); [311, 466, 554].forEach((f, i) => sing(c, out, t + 0.02, [f, f * 0.985], 0.42, [0.12, 0.2, 0.14][i], 0.12, 'triangle')); } },
  // one takes a side: its (size 0): the note sours and a thread of heat runs into it; yours (1): it finds the fifth, and opens
  'farbell-chooses': { level: 0.16, reach: 60, gap: 0.06, long: 1.2, takes: 3, play(c, out, t, n, yours, take) {
    const f = [466, 523, 587][take]; if (yours > 0.5) { sing(c, out, t, [f, f, f * 1.5, f * 1.5], 0.95, 0.6, 0.3); sing(c, out, t + 0.3, [f * 1.5, f * 1.502], 0.8, 0.3, 0.25); plink(c, out, t + 0.32, f * 3, 0.14, 0.5); return; }
    const hot = shake(c, out, t, 0.8, 22, 38, 0.8); sing(c, out, t, [f, f, f * 0.93, f * 0.89], 0.85, 0.5, 0.35); sing(c, hot, t + 0.12, [f * 1.06, f * 0.98, f * 0.94], 0.7, 0.4, 0.6, 'triangle'); wash(c, hot, n, t + 0.1, [900, 1500, 1200], 3, 0.7, 0.9, 0.6);
  } },
  // one of yours takes a hit for you: it breaks, and its light goes out
  'farbell-guard': { level: 0.21, reach: 14, gap: 0.1, long: 1.2, takes: 3, play(c, out, t, n, hard, take) { const f = [523, 587, 466][take]; hiss(c, out, n, t, 1700, 700, 0.9, 0.09, 1, 0.002); glass(c, out, t, f * 1.5, 0.4, 0.5); sing(c, out, t + 0.06, [f, f * 0.97, f * 0.7], 1.1, 0.42, 0.12); wash(c, out, n, t + 0.1, [1400, 800, 420], 1, 0.9, 0.3, 0.2); } },
  // you hit the one whose reflection is wrong: something very big answers from under it; and all of them step back from it
  'farbell-found': { level: 0.24, reach: 60, gap: 1, long: 2, takes: 2, play(c, out, t, n, hard, take) {
    glass(c, out, t, 698, 0.5, 0.45); hiss(c, out, n, t, 1900, 900, 1, 0.05, 0.9, 0.002); [174.6, 233, 440, 466, 622].forEach((f, i) => tone(c, out, t + 0.03, f, f * 0.985, 1.6 - 0.2 * i, [0.13, 0.16, 0.3, 0.34, 0.2][i], i < 2 ? 'triangle' : 'sine'));
    some(7).forEach((side, i) => hiss(c, aside(c, out, side), n, t + 0.42 + ((i * 3 + take) % 7) * 0.05 + rnd(0, 0.03), rnd(900, 1300), 600, 1, 0.12, 0.7, 0.02)); wash(c, out, n, t + 0.4, [1500, 900, 500], 0.8, 1.1, 0.5, 0.25);
  } },
  // ---- what is under the floor comes up. Many can come within a second, so each has `most`: how many of it are heard at once (the oldest gives way), and none has the pitch of the one before
  // a great arm comes up through it: the floor cracks, twice, right under you, and gives; then water stands up round the arm, and comes down
  'farbell-break': { level: 0.41, reach: 60, gap: 0.09, long: 1.9, takes: 3, most: 3, room: [0.7, 1.7], play(c, out, t, n, hard, take) {
    const k = 0.6 + 0.4 * hard, j = rnd(0.88, 1.1), late = [0.045, 0.03, 0.065][take], deep = both(c, out, 1.8, 1.3);
    tone(c, deep, t, 98 * j, 33, 0.7, 1.1 * k); tone(c, deep, t + late, 71 * j, 38, 0.5, 0.6 * k, 'triangle'); hiss(c, out, n, t, 2300 * j, 800, 0.5, 0.05, 2.6 * k, 0.0015); hiss(c, out, n, t + late, 1500 * j, 480, 0.6, 0.13, 2.4 * k, 0.002); tone(c, out, t + late, 760 * j, 170, 0.1, 0.5 * k, 'triangle');
    wash(c, out, n, t + 0.02, [420 * j, 190, 90], 0.7, 0.6, 1 * k, 0.12, 'lowpass'); for (let i = 0; i < 3 + take; i++) hiss(c, aside(c, out, rnd(-0.7, 0.7)), n, t + rnd(0.08, 0.26), rnd(900, 1900), 600, 1.4, 0.045, 0.9 * k, 0.002);
    for (const side of [-0.65, 0.65]) wash(c, aside(c, out, side), n, t + 0.07 + rnd(0, 0.03), [480, 1500 * j, 2200, 1200], 0.6, 1.1 + 0.15 * take, 1.15 * k, 0.22);
    for (let i = 0; i < 4; i++) hiss(c, aside(c, out, rnd(-0.8, 0.8)), n, t + 0.62 + 0.2 * i + rnd(0, 0.12), rnd(1000, 1700), 600, 0.9, 0.1, 0.5 * k * (1 - 0.15 * i), 0.004);
  } },
  // it sweeps low over the ground: the thick of it first, a weight of air and water; the tip long after, and far faster
  'farbell-swing': { level: 0.37, reach: 60, gap: 0.1, long: 0.95, takes: 3, most: 3, play(c, out, t, n, hard, take) {
    const j = rnd(0.86, 1.12), way = Math.random() < 0.5 ? -1 : 1, p = cross(c, out, t, 0.7, 0.8 * way, -0.8 * way), deep = both(c, p, 2, 1.1), wet = shake(c, p, t, 0.8, 15 + 3 * take, 34, 0.55);
    sing(c, deep, t, [58 * j, 96 * j, 61 * j], 0.7, 0.6, 0.55); wash(c, p, n, t, [240, 900 * j, 420], 1, 0.68, 1.5, 0.6); wash(c, wet, n, t + 0.06, [600, 1500 * j, 800], 1.3, 0.66, 1.1, 0.6);
    const at = t + 0.4 + 0.04 * take; wash(c, p, n, at, [700, 2500 * j, 1200], 1.9, 0.26, 2, 0.6); hiss(c, p, n, at + 0.155, 1700 * j, 700, 0.8, 0.07, 1.3, 0.002); for (let i = 0; i < 2 + take; i++) hiss(c, p, n, at + 0.22 + rnd(0, 0.18), rnd(1100, 1800), 700, 1.2, 0.05, 0.35, 0.003);
  } },
  // the fall of an arm that is about to land, `size` s of it: all of it comes before the blow, faster and faster, and the blow cuts it off
  'farbell-fall': { level: 0.3, reach: 60, gap: 0.09, long: 0.4, takes: 3, most: 3, play(c, out, t, n, s, take) { const d = secs(s, 0.1, 0.3), j = rnd(0.9, 1.1) * [1, 0.92, 1.08][take]; wash(c, out, n, t, [420, 900 * j, 2300 * j], 0.9, d, 2, 0.88); wash(c, out, n, t, [240, 520 * j], 0.8, d, 1.2, 0.88); } },
  // it falls flat, all the length of it: the root first, then slap after slap out to the tip, too close to count; water thrown out flat
  'farbell-slam': { level: 0.37, reach: 60, gap: 0.09, long: 1.3, takes: 3, most: 3, room: [0.5, 1.5], play(c, out, t, n, hard, take) {
    const k = 0.6 + 0.4 * hard, j = rnd(0.88, 1.12), way = Math.random() < 0.5 ? -1 : 1, deep = both(c, out, 2, 1.6); tone(c, deep, t, 84 * j, 36, 0.5, 0.8 * k); tone(c, out, t, 430 * j, 120, 0.11, 0.6 * k, 'triangle');
    for (let i = 0, at = t, m = 5 + take; i < m; i++, at += rnd(0.011, 0.026)) hiss(c, aside(c, out, way * (1.4 * i / m - 0.7)), n, at, (1000 + 170 * i) * j, 420, 0.6, 0.12 - 0.01 * i, (2.4 - 0.22 * i) * k, 0.002);
    for (const side of [-0.7, 0.7]) wash(c, aside(c, out, side), n, t + 0.04, [900, 1900 * j, 800], 0.6, 0.75 + 0.1 * take, 0.8 * k, 0.15); wash(c, out, n, t + 0.02, [360, 110], 0.7, 0.45, 0.7 * k, 0.1, 'lowpass');
  } },
  // arms close like a hand, and are shut at `size` s: wet skin drawn over wet skin, tighter, higher; and the snap
  'farbell-grasp': { level: 0.21, reach: 60, gap: 0.2, long: 1.6, takes: 3, most: 2, play(c, out, t, n, s, take) {
    const d = secs(s, 0.25, 2.5), j = rnd(0.9, 1.1), at = t + d, skin = shake(c, out, t, d, 7 + 2 * take, 38, 0.8, 'triangle'), deep = both(c, out, 2.2, 1.2);
    for (const side of [-0.8, 0.8]) { const p = cross(c, skin, t, d, side, 0); wash(c, p, n, t, [380 * j, 700 * j, 1700 * j], 3.5, d, 1.6, 0.96); wash(c, p, n, t + 0.05, [650 * j, 900 * j, 2200 * j], 6, d - 0.05, 1.2, 0.96); }
    sing(c, torn(c, skin, 2.2, 0.45), t, [92 * j, 110 * j, 175 * j], d, 0.5, 0.96); sing(c, deep, t, [52, 60, 78], d, 0.3, 0.95);
    hiss(c, out, n, at, 2100 * j, 700, 0.6, 0.05, 2.6, 0.0015); hiss(c, out, n, at + 0.018, 1100 * j, 380, 0.7, 0.15, 1.6, 0.002); tone(c, out, at, 680 * j, 150, 0.09, 0.7, 'triangle'); tone(c, deep, at, 120 * j, 44, 0.3, 0.9); wash(c, out, n, at + 0.06, [1300, 700, 420], 1.4, 0.4, 0.4, 0.15);
  } },
  // and goes back under: the hole closes after it, and drags the water down; a gulp or two, deep
  'farbell-sinks': { level: 0.35, reach: 60, gap: 0.12, long: 1.5, takes: 3, most: 3, play(c, out, t, n, hard, take) {
    const j = rnd(0.88, 1.12), pull = shake(c, out, t, 1.3, 6, 17, 0.6), deep = both(c, out, 2, 1.1); wash(c, pull, n, t, [1900 * j, 1000 * j, 430], 0.9, 1.3, 1.5, 0.35); wash(c, pull, n, t, [700, 380, 160], 0.8, 1.2, 0.8, 0.4, 'lowpass'); sing(c, deep, t, [96 * j, 70 * j, 40], 1.2, 0.4, 0.3);
    for (let i = 0; i < 1 + take % 2; i++) { const f = rnd(150, 200), at = t + rnd(0.55, 0.7) + 0.28 * i; tone(c, deep, at, f, f * 0.4, 0.24, 0.22, 'triangle'); wash(c, out, n, at, [900, 380], 1.2, 0.22, 0.6, 0.15); }
  } },
  // the whole of it goes by just under the floor, for `size` s (0.4 to 0.8): the water it pushes up ahead, and a growl you have in your feet
  'farbell-surge': { level: 0.27, reach: 60, gap: 0.25, long: 1.1, takes: 3, most: 2, play(c, out, t, n, s, take) {
    const d = secs(s, 0.4, 0.8), j = rnd(0.88, 1.1), way = Math.random() < 0.5 ? -1 : 1, p = cross(c, out, t, d, 0.6 * way, -0.6 * way), throat = shake(c, both(c, p, 2.6, 1.2), t, d + 0.2, 21 + 3 * take, 29, 0.7, 'triangle');
    sing(c, throat, t, [47 * j, 74 * j, 52 * j], d + 0.2, 0.7, 0.6, 'triangle'); sing(c, throat, t, [71 * j, 105 * j, 76 * j], d + 0.15, 0.4, 0.6); wash(c, p, n, t, [330, 1200 * j, 700], 0.7, d + 0.1, 1.5, 0.7); wash(c, p, n, t, [180, 420, 200], 0.8, d + 0.15, 0.9, 0.65, 'lowpass'); wash(c, out, n, t + d * 0.7, [1700 * j, 1300, 700], 0.8, 0.5, 0.6, 0.2);
  } },
  // ---- its voice
  // It was a bell, and everyone it kept is in it: a drowned bell struck from inside, and a choir under water that all give way at once, each its own way, until it tears. size: how much of it, 0..1
  'farbell-roar': { level: 0.2, reach: 60, gap: 0.9, long: 3.4, takes: 3, most: 1, room: [2.2, 2.6], play(c, out, t, n, hard, take) {
    const k = 0.55 + 0.45 * Math.min(1, hard), d = 2.1 + 0.9 * k, j = [1, 0.92, 1.07][take] * rnd(0.97, 1.03), mix = c.createGain(); mix.gain.value = k; mix.connect(out);
    const deep = both(c, mix, 1.8, 1); sing(c, deep, t, [39 * j, 62 * j, 45 * j, 31], d, 0.9, 0.16);
    [1, 2.38, 4.1].forEach((r, i) => sing(c, deep, t, [DEEP * r * j, DEEP * r * j * 1.02, DEEP * r * j * 0.8], d * (1 - 0.2 * i), 0.34 - 0.07 * i, 0.03));                                                                     // the bell, sinking out of its own note
    // the choir: voices that never quite meet, each through a mouth of its own (two bands, opening and shutting), all of them shaking harder as they go
    const tear = shake(c, mix, t, d, 17, 43, 0.62, 'triangle'), choir = torn(c, tear, 1.4, 1.5, 300), M = [[-0.7, 1, 0.03], [0.7, 1.063, 0], [-0.25, 1.49, 0.09], [0.3, 1.587, 0.05], [0, 2.12, 0.14]];
    M.forEach(([side, r, late], i) => { const p = aside(c, choir, side), f = c.createBiquadFilter(), f0 = 138 * r * j; f.type = 'bandpass'; f.Q.value = 2.4; slide(f.frequency, [420 + 60 * i, 1150 + 130 * ((i * 2 + take) % 5), 760, 400], t + late, d - late); f.connect(p); sing(c, f, t + late, Array.from({ length: 12 }, (_, x) => f0 * [0.84, 1.1, 1.19, 1.17, 1.15, 1.1, 1.06, 1, 0.92, 0.82, 0.72, 0.6][x] * rnd(1 - 0.012 * x, 1 + 0.012 * x)), (d - late) * rnd(0.86, 1), 1.1, 0.2 + 0.04 * i, 'sawtooth'); });
    wash(c, tear, n, t, [600, 1700 * j, 1200, 480], 1.1, d, 1.5, 0.2); wash(c, mix, n, t + 0.05, [260, 640, 180], 0.7, d, 0.8, 0.2, 'lowpass'); hiss(c, mix, n, t, 1500 * j, 500, 0.6, 0.16, 1.2, 0.004); wash(c, mix, n, t + 0.5, [1500, 2100, 1300], 0.8, d - 0.6, 0.35, 0.3);
  } },
  // before a string of attacks: one short breath let out through a torn throat
  'farbell-rage': { level: 0.27, reach: 60, gap: 0.6, long: 0.9, takes: 3, most: 1, play(c, out, t, n, hard, take) {
    const j = rnd(0.88, 1.1), d = [0.72, 0.62, 0.8][take], rasp = shake(c, out, t, d, 44 - 5 * take, 21, 0.8, 'triangle'), throat = torn(c, rasp, 2.8, 1.5, 560); wash(c, rasp, n, t, [520 * j, 1350 * j, 600 * j], 1.8, d, 2, 0.22); wash(c, out, n, t, [900, 2100 * j, 900], 0.9, d * 0.9, 0.55, 0.18);
    sing(c, throat, t, [104 * j, 139 * j, 73 * j], d, 0.55, 0.2, 'triangle'); sing(c, throat, t, [111 * j, 146 * j, 80 * j], d, 0.4, 0.24); sing(c, out, t, [52, 69, 40], d, 0.25, 0.25);
  } },
  // now and then, from right under the floor: something very large that has not gone away. It comes up out of nothing and is gone again; never even, never the same length
  'farbell-growl': { level: 0.079, reach: 60, gap: 3, long: 2.6, takes: 3, most: 1, play(c, out, t, n, hard, take) {
    const j = rnd(0.86, 1.12), d = rnd(1.8, 2.3), way = Math.random() < 0.5 ? -1 : 1, p = cross(c, out, t, d, 0.5 * way, -0.2 * way), g = c.createGain(); g.gain.setValueAtTime(1, t); for (let at = t; at < t + d; at += rnd(0.03, 0.07)) g.gain.linearRampToValueAtTime(rnd(0.3, 1), at + 0.03); g.connect(p);
    const throat = both(c, g, 3.4, 3, 470), peak = [0.45, 0.3, 0.6][take]; sing(c, throat, t, [41 * j, 55 * j, 37 * j], d, 0.6, peak, 'triangle'); sing(c, throat, t, [61 * j, 79 * j, 56 * j], d, 0.35, peak); wash(c, g, n, t, [360, 640 * j, 330], 1.6, d, 0.9, peak); wash(c, p, n, t + 0.2, [900, 1300, 700], 1, d - 0.2, 0.18, peak);
  } },
  // ---- the reflection stands up
  // the sea goes down the Well, faster and faster round, and there is a moment with nothing in it; then it climbs out again, and it is a bell
  'farbell-stands': { level: 0.24, reach: 60, gap: 3, long: 4.6, takes: 2, play(c, out, t, n, hard, take) {
    const round = shake(c, out, t, 1.8, 2, 11 + 2 * take, 0.6); wash(c, round, n, t, [2300, 1300, 420], 0.9, 1.8, 1.5, 0.7); wash(c, round, n, t, [900, 500, 170], 0.8, 1.85, 0.5, 0.75, 'lowpass'); sing(c, round, t + 0.2, [440, 311, 116], 1.6, 0.3, 0.7, 'triangle');
    wash(c, out, n, t + 2, [150, 420, 700], 0.7, 2.3, 0.6, 0.62, 'lowpass'); wash(c, aside(c, out, -0.6), n, t + 2.1, [500, 1500, 2300], 0.8, 2.2, 0.8, 0.6); wash(c, aside(c, out, 0.6), n, t + 2.2, [450, 1300, 2100], 0.8, 2.1, 0.8, 0.6);
    BELL.slice(0, 6).forEach(([r, a], i) => { const at = 2.05 + 0.18 * i, f = DEEP * 2 * r; for (const k of [1, 1.007]) sing(c, out, t + at, [f * 0.89 * k, f * k, f * k], 4.6 - at, a * 0.3, 0.55, i ? 'sine' : 'triangle'); });
  } },
  // one of its nine arms put down, and all of that stands on it: a dull weight, the film of water pressed out from under it, a drip or two. It walks on them, so it is kept under every Warning
  'farbell-foot': { level: 0.0624, reach: 14, gap: 0.06, long: 0.45, takes: 5, most: 4, play(c, out, t, n, hard, take) {
    // each comes down its own way: how long its weight lasts, the press of it, when the rest of it follows and how hard, and how much water goes
    const [long, press, after, rest, wet] = [[0.2, 0.07, 0, 0, 0.6], [0.26, 0.05, 0.085, 1.1, 0.35], [0.14, 0.12, 0, 0, 1.2], [0.2, 0.05, 0.05, 1.5, 0.7], [0.3, 0.09, 0.13, 0.7, 0.9]][take], k = 0.55 + 0.45 * Math.min(1, hard), j = [1, 0.84, 1.16, 0.93, 0.78][take] * rnd(0.95, 1.05), deep = both(c, out, 2.4, 1.3);
    tone(c, deep, t, 104 * j, 46, long, 0.7 * k); hiss(c, out, n, t, 1250 * j, 430, 0.7, press, 1.6 * k, 0.003); if (rest) { hiss(c, out, n, t + after * rnd(0.9, 1.15), 950 * j, 420, 0.8, 0.08, rest * k, 0.003); tone(c, deep, t + after, 88 * j, 50, 0.12, 0.35 * rest * k); }
    wash(c, out, n, t + 0.015, [600 * j, 1600 * j, 900], 0.9, 0.2 + 0.14 * wet, wet * k, 0.25); for (let i = 0; i < take % 3; i++) hiss(c, out, n, t + rnd(0.18, 0.34), rnd(1100, 1800), 800, 1.6, 0.03, 0.4, 0.003);
  } },
  // its mouth shuts: two wet sides of it meet, a hair apart, with all its weight behind; the torn arms round it slap to after, and what was in it is pressed out
  'farbell-jaws': { level: 0.208, reach: 60, gap: 0.25, long: 1.4, takes: 4, most: 2, play(c, out, t, n, hard, take) {
    const k = 0.6 + 0.4 * Math.min(1, hard), j = [1, 0.88, 1.1, 0.95][take] * rnd(0.95, 1.05), late = rnd(0.009, 0.018), deep = both(c, out, 2.4, 1.3); hiss(c, out, n, t, 1900 * j, 700, 0.5, 0.045, 2.4 * k, 0.0015); hiss(c, out, n, t + late, 1150 * j, 380, 0.6, 0.12, 2.4 * k, 0.002);
    tone(c, deep, t + late, 118 * j, 41, 0.34, 0.9 * k); tone(c, out, t + late, 470 * j, 140, 0.08, 0.45 * k, 'triangle'); for (let i = 0; i < 2 + take % 3; i++) hiss(c, aside(c, out, rnd(-0.6, 0.6)), n, t + 0.05 + 0.035 * i + rnd(0, 0.02), rnd(700, 1200) * j, 420, 1, 0.06, (1 - 0.18 * i) * k, 0.003);
    wash(c, out, n, t + 0.03, [1500 * j, 800, 380], 1.1, 0.5, 0.9 * k, 0.12);
  } },
  // the Toll's Warning: the water draws up off the sand, and takes the sound with it: thinner, higher, less, and then nothing for the last moment
  'farbell-toll-up': { level: 0.21, reach: 60, gap: 0.6, long: 1.2, takes: 2, play(c, out, t, n, s, take) { const k = secs(s, 0.6, 1.2) / 1.1; wash(c, out, n, t, [2300, 3200, 5200], 1.4, k, 1.8, 0.4); wash(c, out, n, t, [1700, 2600, 4200], 1, 0.8 * k, 1, 0.4); sing(c, out, t, [1397, 1480, 2794], 0.95 * k, 0.22, 0.4, 'triangle'); sing(c, out, t + 0.1 * k, [2217 + 50 * take, 2794, 2960], 0.98 * k, 0.11, 0.4); } },
  // and the Toll: the ground first, then the bell, the size of a sea, and the water coming down round it
  'farbell-toll': { level: 0.37, reach: 60, gap: 0.8, long: 4.8, takes: 2, room: [1.8, 1.7], play(c, out, t, n, hard, take) {
    const deep = both(c, out, 2.6, 0.9); sing(c, deep, t, [42, 58, 48], 1.3, 0.28, 0.12); const at = t + 0.09; const rung = torn(c, out, 2, 0.55); sing(c, rung, at, [DEEP * 2, DEEP * 1.98], 3.4, 0.42, 0.03); sing(c, rung, at, [DEEP * 4, DEEP * 3.98], 2.6, 0.22, 0.03); hiss(c, out, n, at, 1300, 400, 0.7, 0.2, 0.9, 0.004); bell(c, out, at, DEEP * 2 * [1, 0.944][take], 5.6, 0.42); tone(c, out, at, 560, 300, 0.12, 0.4, 'triangle');
    wash(c, aside(c, out, -0.6), n, at + 0.05, [700, 1700, 900], 0.7, 1.6, 0.55, 0.2); wash(c, aside(c, out, 0.6), n, at + 0.1, [650, 1500, 800], 0.7, 1.8, 0.55, 0.2);
  } },
  // one of the drowned lets go above you (a Warning): a small light, falling, faster and further off; it is gone just before it lands
  'farbell-light': { level: 0.14, reach: 14, gap: 0.06, long: 0.9, takes: 3, play(c, out, t, n, hard, take) { const f = [1175, 1047, 1319][take] * rnd(0.98, 1.02), d = 0.86, lit = shake(c, out, t, d, 7, 13, 0.7); tone(c, out, t, f, f * 1.01, 0.16, 0.35); sing(c, lit, t, [f, f * 0.96, f * 0.82, f * 0.5], d, 0.6, 0.6); sing(c, lit, t, [f * 1.5, f * 1.42, f * 1.2, f * 0.74], d, 0.12, 0.6); wash(c, lit, n, t + 0.1, [1900, 1500, 800], 3, d - 0.1, 0.16, 0.35); } },
  // and lands, like a stone in water: a plunge, the hole closing over it, drops
  'farbell-lands': { level: 0.2, reach: 14, gap: 0.05, long: 0.6, takes: 3, play(c, out, t, n, hard, take) { const f = [620, 680, 560][take] * rnd(0.96, 1.04); tone(c, out, t, f, f * 0.4, 0.13, 0.7, 'triangle'); hiss(c, out, n, t, 1500, 600, 0.8, 0.12, 1.3, 0.003); tone(c, out, t + 0.1, f * 0.7, f * 1.5, 0.09, 0.45); wash(c, out, n, t + 0.09, [900, 1700, 1300], 1, 0.4, 0.3, 0.2); for (let i = 0; i < 1 + take; i++) tone(c, out, t + 0.24 + 0.09 * i, f * 1.5, f * 2, 0.05, 0.14); } },
  // water sliding back over sand, toward it, the whole flat of it, for `size` s: it drags, in pulls, and grain after grain goes along
  'farbell-undertow': { level: 0.2, reach: 60, gap: 0.3, long: 4, takes: 2, play(c, out, t, n, s, take) {
    const d = secs(s, 0.3, 5), pull = shake(c, out, t, d, 2.6, 4.2 + take, 0.5), grit = shake(c, pull, t, d, 19, 31, 0.8, 'triangle');
    wash(c, pull, n, t, [1500, 1050, 700], 0.8, d, 1.3, 0.4); wash(c, grit, n, t, [2500, 2100, 1600], 1.2, d, 1.2, 0.45); wash(c, pull, n, t, [320, 250, 180], 0.9, d, 0.4, 0.7, 'lowpass'); sing(c, pull, t, [466, 415, 311], d, 0.09, 0.7, 'triangle');
  } },
  // the Long Wave's Warning: one wall after another leans, and what sound there was sinks away, down and out; one low note is left, and stops
  'farbell-wave-up': { level: 0.11, reach: 60, gap: 1, long: 1.8, takes: 2, play(c, out, t, n, s, take) {
    const k = secs(s, 0.9, 1.8) / 1.8; [-0.8, 0.8, 0].forEach((side, i) => { const p = aside(c, out, take ? -side : side), at = t + 0.26 * k * i; wash(c, p, n, at, [1500, 620, 190], 0.8, 0.95 * k, 1.9 - 0.3 * i, 0.12); sing(c, p, at, [622 / 1.06 ** (2 * i), 466 / 1.06 ** (2 * i), 233], 0.85 * k, 0.24, 0.15, 'triangle'); });
    sing(c, out, t + 0.2 * k, [DEEP * 6, DEEP * 4, DEEP * 3.8], 1.5 * k, 0.12, 0.4, 'triangle');
  } },
  // three walls fall: left, right, and the one before you; the roar of them running together, and the foam coming down after
  'farbell-wave': { level: 0.3, reach: 60, gap: 1.2, long: 3.4, takes: 2, play(c, out, t, n, hard, take) {
    [-0.8, 0.8, 0].forEach((side, i) => { const p = aside(c, out, take ? -side : side), at = t + [0, 0.19, 0.42][i]; tone(c, p, at, 150, 44, 0.55, 0.3); hiss(c, p, n, at, 1300, 380, 0.5, 0.8, 1, 0.02); wash(c, p, n, at + 0.03, [1500, 1900, 750], 0.6, 2.3, 0.8, 0.12); });
    wash(c, out, n, t, [500, 750, 300], 0.6, 2.6, 0.35, 0.25, 'lowpass'); wash(c, out, n, t + 0.8, [2600, 2300, 1800], 0.8, 2.5, 0.14, 0.2);
  } },
  // the rim comes down all round: every high sound shut off from the top, from both sides, and at the end it touches, and seals
  'farbell-swallow': { level: 0.18, reach: 60, gap: 1, long: 2, takes: 2, play(c, out, t, n, hard, take) {
    for (const way of [-1, 1]) { const p = cross(c, out, t, 1.3, 0.85 * way, 0); wash(c, p, n, t, [3400, 1700, 560], 0.5, 1.42, 1, 0.88, 'lowpass'); sing(c, p, t, [way > 0 ? 698 : 740, 587, 415], 1.36, 0.18, 0.8, 'triangle'); sing(c, torn(c, p, 2, 0.3), t, [way > 0 ? 116 : 123, 98, 73], 1.4, 0.4, 0.88); }
    const at = t + 1.3; const deep = both(c, out, 2, 0.5); tone(c, deep, at, 140, 52, 0.6, 0.45, 'triangle'); tone(c, out, at, 520, 190, 0.2, 0.5, 'triangle'); hiss(c, out, n, at, 900, 260, 0.7, 0.45, 0.9, 0.012, 'lowpass'); for (let i = 0; i < 5 + take; i++) { const f = rnd(400, 700); tone(c, aside(c, out, rnd(-0.6, 0.6)), at + 0.12 + i * rnd(0.05, 0.09), f, f * 1.7, 0.06, 0.3); }
  } },
  // Inside: shut water, your own heart, and the others humming. It fades in and out over its first and last 0.6 s: asked for again every 5 s it goes on without a seam
  'farbell-inside': { level: 0.16, reach: 60, gap: 4, long: 5.6, takes: 2, play(c, out, t, n, hard, take) {
    const all = c.createGain(); all.gain.setValueAtTime(0, t); all.gain.linearRampToValueAtTime(1, t + 0.6); all.gain.setValueAtTime(1, t + 5); all.gain.linearRampToValueAtTime(0, t + 5.6); all.connect(out);
    const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = n; s.loop = true; f.type = 'lowpass'; f.frequency.value = 640; g.gain.value = 0.42; s.connect(f).connect(g).connect(all); s.start(t, Math.random()); s.stop(t + 5.62);
    const heart = both(c, all, 2.4, 0.55, 380);
    for (let i = 0; i < 5; i++) { tone(c, heart, t + 0.7 + i, 124, 58, 0.2, 0.5, 'triangle'); tone(c, heart, t + 0.96 + i, 104, 52, 0.17, 0.3, 'triangle'); }
    [3, 0, 5, 2, 6, 4].forEach((j, i) => { const v = NOTES[(j + take) % 8], p = aside(c, all, [-0.7, 0.5, -0.3, 0.75, 0, -0.55][i]); const long = 5.6 - 0.45 * i - 0.2 * (5 - i); sing(c, p, t + 0.45 * i, [v * 0.985, v, v * 0.99], long, v < 400 ? 0.17 : 0.26, 0.5); if (v < 400) sing(c, p, t + 0.45 * i, [v * 1.975, v * 2.004, v * 1.985], long, 0.13, 0.55); });
  } },
  // you hit its heart: the glass of it, all the way through, and the whole bell answers
  'farbell-heart': { level: 0.21, reach: 60, gap: 0.2, long: 1.8, takes: 3, play(c, out, t, n, hard, take) { const f = [466, 494, 440][take]; hiss(c, out, n, t, 1500, 500, 0.8, 0.1, 1, 0.002); glass(c, out, t, f * 1.5, 0.7, 0.5); tone(c, out, t, 230, 80, 0.3, 0.35, 'triangle'); [0.5, 1, 1.19, 1.012].forEach((r, i) => tone(c, out, t + 0.02, f * r, f * r * 0.97, 1.7 - 0.2 * i, [0.18, 0.5, 0.28, 0.28][i])); wash(c, out, n, t + 0.05, [420, 900, 500], 0.9, 1.1, 0.35, 0.2); } },
  // out of time: it spits you out: a rush of bubbles up into the open air, and you are slapped down on the sand
  'farbell-spit': { level: 0.21, reach: 60, gap: 1, long: 1.5, takes: 2, play(c, out, t, n, hard, take) { wash(c, out, n, t, [260, 800, 2600], 0.8, 0.6, 1, 0.85); for (let i = 0; i < 8 + 2 * take; i++) { const f = rnd(380, 520) * (1 + 0.1 * i); tone(c, aside(c, out, rnd(-0.7, 0.7)), t + 0.05 * i, f, f * 1.8, 0.06, 0.4); } const at = t + 0.62; tone(c, out, at, 560, 170, 0.2, 0.7, 'triangle'); hiss(c, out, n, at, 1500, 500, 0.7, 0.3, 1.1, 0.003); wash(c, out, n, at + 0.05, [1500, 1900, 1100], 0.8, 0.75, 0.3, 0.15); } },
  // it lets go. The bell sinks out of its own note and falls as rain, and the rain thins; one small light is left; and the first ordinary wave comes home
  'farbell-end': { level: 0.29, reach: 60, gap: 5, long: 9, takes: 2, play(c, out, t, n, hard, take) {
    BELL.slice(0, 5).forEach(([r, a], i) => sing(c, out, t, [DEEP * 2 * r, DEEP * 2 * r, DEEP * 1.5 * r], 2.6 - 0.2 * i, a * 0.4, 0.08, i ? 'sine' : 'triangle'));
    wash(c, out, n, t + 0.5, [600, 1500, 1900, 2100], 0.6, 4.8, 0.9, 0.22); wash(c, out, n, t + 0.4, [300, 520, 240], 0.7, 2.6, 0.3, 0.3, 'lowpass');
    for (let i = 0, k = 14 + 2 * take; i < k; i++) { const u = i / k; plink(c, aside(c, out, rnd(-0.8, 0.8)), t + 1.2 + 4.2 * u ** 1.3, NOTES[4 + (i * 3 + take) % 4] * (i % 3 ? 2 : 1), 0.13 * (1 - 0.6 * u), 0.3); }
    sing(c, out, t + 4.6, [698, 698, 784, 784], 3, 0.1, 0.3); sing(c, out, t + 4.6, [349, 349, 392, 392], 2.8, 0.09, 0.35);
    wash(c, aside(c, out, -0.25), n, t + 5.8, [260, 900, 420], 0.6, 2.4, 0.4, 0.5, 'lowpass'); wash(c, aside(c, out, 0.2), n, t + 6.4, [900, 2100, 2500, 1500], 0.7, 2.6, 0.7, 0.38);
  } },
  // The Elderbell, from the land, very far off: its beat (sfx.js underBeat: two soft strokes, then its glass hum), on this place's note instead of its own, with every edge the distance has taken off it,
  // and once more, fainter, off the water. Nothing in it is out of tune, and nothing in it is torn: the fight is over
  'farbell-calls': { level: 0.13, reach: 60, gap: 1, long: 4.4, takes: 2, play(c, out, t, n, hard, take) {
    const far = c.createBiquadFilter(), late = c.createDelay(1), less = c.createGain(), thin = c.createGain(); far.type = 'lowpass'; far.frequency.value = 1100; far.Q.value = 0.3; thin.gain.value = hard; thin.connect(out); out = thin; far.connect(out); late.delayTime.value = 0.43; less.gain.value = 0.26; far.connect(late).connect(less); less.connect(aside(c, out, take ? 0.5 : -0.5));      // (`hard`: how much of it still gets there)
    for (const [at, k] of [[0, 1], [0.4, 0.6]]) for (const [r, v, d] of [[1, 0.3, 0.9], [2, 0.3, 1.2], [4, 0.14, 1.3], [6, 0.24, 1.4], [8, 0.5, 1.3], [12, 0.2, 1]]) sing(c, far, t + at, [DEEP * r * 1.012, DEEP * r, DEEP * r], d, v * k, 0.13);
    [4, 6, 8, take ? 9 : 12].forEach((r, i) => sing(c, far, t + 0.35 + 0.12 * i, [DEEP * r, DEEP * r], 3.3 - 0.25 * i, [0.1, 0.13, 0.22, 0.14][i], 0.24)); wash(c, far, n, t, [420, 760, 420], 0.8, 2.2, 0.1, 0.3);
  } },
  // the way out: the water going by, faster and faster, and under it one warm chord that opens a voice at a time. All of it is the strand's own notes, and for once they agree
  'farbell-out': { level: 0.2, reach: 60, gap: 3, long: 9.4, takes: 2, play(c, out, t, n, hard, take) {
    wash(c, out, n, t, [240, 420, 900, 1500], 0.6, 7.5, 0.55, 0.7); wash(c, out, n, t + 1, [700, 1400, 2600, 3200], 0.7, 6.8, 0.22, 0.75);
    [[0, 116.5, 0.3, 'triangle'], [0.3, 233, 0.26], [1.3, 349, 0.24], [2.3, 466, 0.2], [3.2, 587, 0.18], [4.1, 698, 0.14]].forEach(([at, f, k, type], i) => { const dur = 8.8 - at; sing(c, aside(c, out, [0, -0.3, 0.3, -0.5, 0.5, 0][i]), t + at, [f, f, f], dur, k, 0.62, type); sing(c, out, t + at, [f * 1.004, f * 1.004], dur, k * 0.5, 0.6); });
    for (let i = 0; i < 9; i++) plink(c, aside(c, out, i % 2 ? 0.6 : -0.6), t + 1.6 + 0.62 * i + 0.1 * Math.random(), [466, 587, 698, 932][(i * 3 + take) % 4], 0.1 + 0.012 * i, 0.35);
  } },
  // and the leap: everything opens at once, hangs there, and it goes under
  'farbell-free': { level: 0.27, reach: 60, gap: 3, long: 4.6, takes: 2, play(c, out, t, n) {
    wash(c, out, n, t, [600, 2200, 1200], 0.7, 0.6, 0.5, 0.2); [233, 349, 587, 932].forEach((f, i) => { sing(c, aside(c, out, i % 2 ? 0.4 : -0.4), t + 0.04 * i, [f, f, f], 3.4 - 0.2 * i, 0.27 - 0.03 * i, 0.12); glass(c, out, t + 0.05 * i, f * 2, 1.1, 0.07); });
    const at = t + 1.03; wash(c, out, n, at, [1800, 700, 260], 0.6, 1.5, 1, 0.06); tone(c, out, at, 300, 90, 0.35, 0.6, 'triangle'); for (let i = 0; i < 8; i++) { const f = rnd(420, 760) * (1 + 0.09 * i); tone(c, aside(c, out, rnd(-0.6, 0.6)), at + 0.12 + 0.15 * i, f, f * 1.7, 0.06, 0.22 * (1 - i / 10)); }
  } },
};
// What is recorded of them (the boss-farbell pack: tools/sounds.json, docs/agents/sound.md). Each: [how much of the sound worked out above stays under it, then what is laid over it, in order].
// A layer: [role, how loud, { at: s after the start; most: how many ms later it may come; side: how far to either side; fill: it lasts the `size` it is told, swelling, and stops dead; end: comes when `size` is up }].
// A blow and what falls after it are two pools of takes, so hardly any two blows are the same pair. Until the pack is in, what is worked out plays alone, as loud as ever
const RECORDED = {
  'farbell-break': [0.35, ['bell-break', 1.6], ['bell-tail', 0.7, { at: 0.1, most: 60, side: 0.6 }]],
  'farbell-slam': [0.35, ['bell-slam', 1.3], ['bell-tail', 0.45, { at: 0.07, most: 50, side: 0.6 }]],
  'farbell-swing': [0.35, ['bell-swing', 0.6, { at: 0.08 }]],
  'farbell-fall': [0.35, ['bell-fall', 1]],
  'farbell-grasp': [0.35, ['bell-stretch', 1.5, { fill: [0.25, 2.5] }], ['bell-snap', 1.25, { end: [0.25, 2.5] }]],
  'farbell-sinks': [0.35, ['bell-sinks', 1]],
  'farbell-surge': [0.45, ['bell-growl', 2.5, { fill: [0.4, 0.8] }]],
  'farbell-roar': [0.35, ['bell-roar', 1.85]],
  'farbell-rage': [0.35, ['bell-rage', 0.8, { at: 0.03 }]],
  'farbell-growl': [0.45, ['bell-growl', 0.8, { at: 0.1 }]],
  'farbell-jaws': [0.35, ['bell-jaws', 1.1], ['bell-tail', 0.2, { at: 0.09, most: 40, side: 0.5 }]],
  'farbell-toll': [0.45, ['bell-toll', 0.85, { at: 0.09 }], ['bell-tail', 0.25, { at: 0.25, most: 90, side: 0.6 }]],
  'farbell-ribs': [0.35, ['bell-ribs', 1, { fill: [0.2, 3] }]],
  'farbell-shot': [0.35, ['bell-shot', 0.8]],
  'farbell-wave': [0.35, ['bell-wave', 0.65]],
};
const FULL = new Set(['farbell-fall', 'farbell-grasp', 'farbell-surge', 'farbell-ribs']);      // (their `size` is seconds, not how hard)
// one layer. No two times alike: how fast, how bright, and when; not only its pitch, which the ear hears through
function lay(c, out, t, q, loud, size, { at = 0, most = 0, side = 0, fill = null, end = null }) {
  const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), d = fill && secs(size, ...fill), v = loud * q.vol, when = t + at + Math.random() * most / 1000 + (end ? secs(size, ...end) : 0);
  let rate = rnd(0.94, 1.06), from = 0; if (d) { rate = Math.min(1.2, Math.max(0.8, q.length / d)); from = Math.max(0, q.length - d * rate); }      // (the last of it, if it is longer than it may be)
  s.buffer = q.buf; f.type = 'highshelf'; f.frequency.value = 1800; f.gain.value = rnd(-3, 2); s.connect(f).connect(g).connect(side ? aside(c, out, rnd(-side, side)) : out);
  if (d) { slide(s.playbackRate, [rate * 0.9, rate, rate * 1.08], when, d); g.gain.value = 0; g.gain.setValueAtTime(v * 0.03, when); g.gain.exponentialRampToValueAtTime(v, when + d - 0.012); g.gain.linearRampToValueAtTime(0, when + d); } else { s.playbackRate.value = rate; g.gain.value = v; }
  s.start(when, q.start + from, d ? undefined : q.length); if (d) s.stop(when + d + 0.01);
}
for (const [name, [under, ...layers]] of Object.entries(RECORDED)) {
  const e = FARBELL[name], { play } = e;
  e.play = (c, out, t, n, hard, take) => {
    const got = layers.map(([role]) => takeFrom(role)); if (got.includes(null)) return play(c, out, t, n, hard, take);
    const g = c.createGain(), k = FULL.has(name) ? 1 : 0.6 + 0.4 * Math.min(1, hard); g.gain.value = under; g.connect(out); play(c, g, t, n, hard, take); layers.forEach(([, loud, o = {}], i) => lay(c, out, t, got[i], loud * k, hard, o));
  };
}
// How they are played. `most`: how many of one are heard at once; one more, and the oldest fades. `room`: [s, how deep], what the music and the jelly's own shots step back by, for the
// heaviest: the game's own dip (sfx.js makeRoom), and only where the game is what is playing (a story draws these somewhere else). Of a run of arms only the first: while one still sounds the next takes no more room, or the jelly's shots would be faint for whole attacks
const RINGING = {};                             // [{ c, g, end }] of each that has a `most`
for (const [name, e] of Object.entries(FARBELL)) {
  e.own = true; if (!e.most && !e.room) continue; const { play } = e;
  e.play = (c, out, t, ...a) => {
    const on = RINGING[name] = (RINGING[name] ?? []).filter((v) => v.c === c && v.end > t);
    if (e.room && !(e.most > 1 && on.length) && audio()?.ctx === c) makeRoom(...e.room);
    if (!e.most) return play(c, out, t, ...a);
    const g = c.createGain(); g.connect(out);
    if (on.length >= e.most) { const v = on.shift(); v.g.gain.setValueAtTime(1, t); v.g.gain.linearRampToValueAtTime(0, t + 0.09); }
    on.push({ c, g, end: t + e.long }); play(c, g, t, ...a);
  };
}
