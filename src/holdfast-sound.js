// What the Holdfast sounds like (src/holdfast.js): claws on black rock, a dry throat and salt blown out of it, stone that breaks, and its crest, which is a row of thin glass rods: each hit it keeps
// rings one more, a step up from the last, and they fall silent one by one as it gives them back. Worked out here, with recordings over its body, its throat and its blows (at the end); put into the coast's own (coast-sound.js SOUNDS, which says
// what the numbers are) and played by it: bus.emit('coast_sound', { kind: 'holdfast-…', pos, size })
import { aside, tone } from './ambience.js';
import { record } from './recorded.js';
import { hiss, knock, rnd } from './shore-sound.js';

// a column struck: a low blow, the crack over it, and the bits coming down
const stone = (c, out, n, t, k, low = 95) => { tone(c, out, t, low * rnd(1.25, 1.4), low * 0.42, 0.34, k); tone(c, out, t, low * 3.1, low * 1.5, 0.07, 0.5 * k, 'triangle'); hiss(c, out, n, t, 2600, 500, 0.6, 0.16, 0.8 * k); hiss(c, out, n, t + 0.02, 420, 150, 0.6, 0.4, 0.6 * k, 0.01, 'lowpass'); };
const bits = (c, out, n, t, many, k, over = 0.5) => { for (let i = 0; i < many; i++) { const u = rnd(0.05, over); knock(c, aside(c, out, rnd(-0.6, 0.6)), n, t + u, rnd(700, 1900), k * (1 - 0.7 * u / over)); } };
// a claw dragged: small catches, close together
const scrape = (c, out, n, t, dur, f, k) => { for (let u = 0, q = 0; u < dur; u += rnd(0.012, 0.022), q++) hiss(c, out, n, t + u, f * rnd(0.85, 1.2), f * 0.7, 4, 0.016, k * (1 - 0.6 * u / dur)); hiss(c, out, n, t, f * 0.6, f * 0.42, 1.2, dur, 0.22 * k, 0.02); };
// its breath, down a long nose: `f` sliding, a little voice in it
const breath = (c, out, n, t, path, dur, k, rise) => { hiss(c, out, n, t, path[0], path[1], 1.6, dur, k, rise); hiss(c, out, n, t, path[0] * 2.4, path[1] * 2.2, 1.1, dur * 0.9, 0.5 * k, rise); };
// its voice: a throat of leather, two reeds a little apart, through how wide its mouth is
function voice(c, out, t, path, dur, k, wide = [500, 900, 420]) {
  const f = c.createBiquadFilter(), g = c.createGain(); f.type = 'bandpass'; f.Q.value = 2.2; f.frequency.setValueAtTime(wide[0], t); f.frequency.linearRampToValueAtTime(wide[1], t + dur * 0.35); f.frequency.linearRampToValueAtTime(wide[2], t + dur);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(k, t + dur * 0.12); g.gain.linearRampToValueAtTime(0.7 * k, t + dur * 0.6); g.gain.linearRampToValueAtTime(0, t + dur); f.connect(g).connect(out);
  for (const d of [1, 1.018, 0.503]) { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(path[0] * d, t); path.slice(1).forEach((h, i) => o.frequency.exponentialRampToValueAtTime(h * d * rnd(0.98, 1.02), t + dur * (i + 1) / (path.length - 1))); o.connect(f); o.start(t); o.stop(t + dur + 0.02); }
}
const STEPS = [0, 2, 3, 5, 7, 8, 10, 12, 14, 15, 17, 19, 20, 22, 24], note = (i) => 392 * 2 ** (STEPS[Math.max(0, Math.min(14, i))] / 12);
const rod = (c, out, t, f, k, dur = 0.7) => { tone(c, out, t, f, f, dur, k); tone(c, out, t, f * 2.76, f * 2.75, dur * 0.4, k * 0.4); tone(c, out, t, f * 5.4, f * 5.38, dur * 0.16, k * 0.22); };

export const HOLDFAST = {
  'holdfast-step': { level: 0.028, reach: 3, gap: 0.045, takes: 3, own: true, play(c, out, t, n, hard, take) { knock(c, out, n, t, [820, 990, 1180][take] * rnd(0.94, 1.06), 0.7); hiss(c, out, n, t, 2400, 1500, 1.6, 0.03, 0.5 + 0.4 * hard); } },
  'holdfast-claws': { level: 0.06, reach: 4, gap: 0.09, takes: 3, own: true, play(c, out, t, n, hard, take) { scrape(c, out, n, t, 0.09 + 0.16 * hard, [2100, 2500, 2900][take], 0.9); } },
  'holdfast-scurry': { level: 0.055, reach: 4, gap: 0.15, takes: 3, own: true, play(c, out, t, n, hard, take) { for (let i = 0, at = t, k = 5 + Math.round(6 * hard); i < k; i++, at += rnd(0.03, 0.048)) { hiss(c, out, n, at, rnd(1700, 2700), 1300, 1.8, 0.022, 0.75 * Math.sin(Math.PI * (i + 1) / (k + 1))); if (i % 2 === take % 2) knock(c, out, n, at, rnd(700, 1000), 0.35); } } },
  'holdfast-blow': { level: 0.05, reach: 4, gap: 0.3, takes: 3, own: true, play(c, out, t, n, hard, take) { breath(c, out, n, t, [1900 + 250 * take, 900], 0.2 + 0.22 * hard, 0.9, 0.02); for (let i = 0; i < 5; i++) hiss(c, aside(c, out, rnd(-0.5, 0.5)), n, t + 0.05 + rnd(0, 0.25), 5600, 4200, 3, 0.012, 0.3); } },
  // it has seen you: the breath held a very long time, let go; and its feet under it
  'holdfast-wakes': { level: 0.1, reach: 8, gap: 1, long: 1.5, takes: 2, own: true, play(c, out, t, n, hard, take) { voice(c, out, t, [70 + 6 * take, 118, 92, 60], 1.2, 0.9, [320, 780, 300]); breath(c, out, n, t, [700, 1500], 1, 0.5, 0.35); stone(c, out, n, t + 0.02, 0.35, 80); bits(c, out, n, t, 6, 0.4); } },
  'holdfast-angry': { level: 0.12, reach: 9, gap: 1, long: 1.9, takes: 2, own: true, play(c, out, t, n, hard, take) { voice(c, out, t, [105 + 8 * take, 190, 165, 88], 1.5, 1, [480, 1350, 420]); voice(c, out, t + 0.03, [212, 384, 322, 150], 1.2, 0.35, [900, 2100, 800]); breath(c, out, n, t, [1200, 2600], 1.4, 0.5, 0.1); stone(c, out, n, t, 0.6, 85); } },
  // through its teeth; and its jaws shut
  'holdfast-snarls': { level: 0.075, reach: 6, gap: 0.5, long: 0.9, takes: 3, own: true, play(c, out, t, n, hard, take) { const d = 0.45 + 0.25 * hard; voice(c, out, t, [64 + 7 * take, 92, 84, 70], d, 0.9, [420, 980, 460]); for (let u = 0; u < d * 0.9; u += rnd(0.022, 0.034)) hiss(c, out, n, t + u, 1500 + 700 * hard, 900, 2.4, 0.018, 0.45 * Math.sin(Math.PI * (u / d))); breath(c, out, n, t, [1500, 2300], d, 0.3, 0.12); } },
  'holdfast-bites': { level: 0.13, reach: 7, gap: 0.15, takes: 3, own: true, play(c, out, t, n, hard, take) { knock(c, out, n, t, [1500, 1750, 1320][take], 1); hiss(c, out, n, t, 4600, 1300, 0.8, 0.05, 1); tone(c, out, t, 210, 78, 0.12, 0.9); knock(c, out, n, t + 0.035, 900, 0.5); voice(c, out, t + 0.02, [150 + 12 * take, 96, 72], 0.34, 0.7, [900, 620, 340]); } },
  'holdfast-hurt': { level: 0.055, reach: 5, gap: 0.3, takes: 3, own: true, play(c, out, t, n, hard, take) { voice(c, out, t, [170 + 18 * take, 128, 104], 0.2, 0.7, [700, 900, 500]); breath(c, out, n, t, [2100, 1300], 0.16, 0.5, 0.008); } },
  // wet leather coming off, a strip at a time
  'holdfast-tears': { level: 0.075, reach: 6, gap: 0.2, long: 0.8, takes: 3, own: true, play(c, out, t, n, hard, take) { const d = 0.34 + 0.08 * take; for (let u = 0; u < d; u += rnd(0.008, 0.018)) hiss(c, out, n, t + u, rnd(900, 1500) * (1 + 1.6 * u), 800, 2, 0.02, 0.55 + 0.5 * u); hiss(c, out, n, t, 700, 3200, 0.9, d, 0.5, d * 0.8); tone(c, out, t + d, 220, 90, 0.08, 0.5); } },
  // a hit it keeps: one more rod, a step up. (How full its crest is says which)
  'holdfast-spine': { level: 0.045, reach: 7, gap: 0.05, long: 0.9, takes: 2, own: true, play(c, out, t, n, hard, take) { rod(c, out, t, note(Math.round(hard * 14)) * (1 + 0.002 * take), 0.75); hiss(c, out, n, t, 5200, 3800, 3, 0.02, 0.25); } },
  'holdfast-full': { level: 0.075, reach: 9, gap: 0.6, long: 1.9, takes: 2, own: true, play(c, out, t, n, hard, take) { [14, 12, 10, 7, 3].forEach((s, i) => rod(c, aside(c, out, 0.12 * (i - 2) * (take ? -1 : 1)), t + 0.045 * i, note(s), 0.42, 1.5)); tone(c, out, t, 98, 99, 1.4, 0.4); } },
  'holdfast-crouch': { level: 0.05, reach: 5, gap: 0.3, long: 0.8, takes: 2, own: true, play(c, out, t, n, hard, take) { scrape(c, out, n, t, 0.12, 1700 + 200 * take, 0.6); voice(c, out, t + 0.05, [58, 74, 96], 0.6, 0.5, [300, 380, 640]); for (let i = 0; i < 9; i++) hiss(c, out, n, t + 0.25 + i * 0.045, 2200, 1700, 3, 0.012, 0.16 + 0.03 * i); } },
  'holdfast-leaps': { level: 0.08, reach: 6, gap: 0.2, takes: 2, own: true, play(c, out, t, n, hard, take) { scrape(c, out, n, t, 0.07, 2300, 1); hiss(c, out, n, t + 0.02, 380, 1300 + 200 * take, 0.8, 0.34, 0.6, 0.14); voice(c, out, t, [130, 178, 150], 0.26, 0.4, [600, 1100, 700]); } },
  'holdfast-lands': { level: 0.13, reach: 8, gap: 0.12, long: 0.9, takes: 3, own: true, play(c, out, t, n, hard, take) { const k = 0.4 + 0.6 * hard; stone(c, out, n, t, k, [88, 96, 104][take]); if (hard > 0.5) { hiss(c, out, n, t + 0.012, 3800, 1200, 0.8, 0.09, 0.7 * k); bits(c, out, n, t, 7 + take * 2, 0.45 * k, 0.6); } } },
  'holdfast-nods': { level: 0.055, reach: 6, gap: 0.12, takes: 3, own: true, play(c, out, t, n, hard, take) { voice(c, out, t, [150 + 12 * take, 96], 0.13, 0.8, [620, 760, 420]); tone(c, out, t, 120, 70, 0.09, 0.5); breath(c, out, n, t + 0.03, [1700, 1100], 0.1, 0.35, 0.01); } },
  'holdfast-charges': { level: 0.095, reach: 8, gap: 0.3, long: 0.8, takes: 2, own: true, play(c, out, t, n, hard, take) { voice(c, out, t, [118, 160, 132], 0.5, 0.7, [500, 1200, 700]); for (let i = 0, at = t; i < 13; i++, at += 0.036) { hiss(c, out, n, at, rnd(1500, 2300), 1000, 1.4, 0.026, 0.7); tone(c, out, at, rnd(100, 130), 62, 0.03, 0.45); } hiss(c, out, n, t, 420, 900 + 120 * take, 0.8, 0.55, 0.5, 0.2); } },
  // into something that didn't move
  'holdfast-stopped': { level: 0.085, reach: 9, gap: 0.3, long: 1.3, takes: 2, own: true, play(c, out, t, n, hard, take) { stone(c, out, n, t, 1, 72 + 6 * take); tone(c, out, t, 640, 300, 0.05, 0.8, 'triangle'); bits(c, out, n, t, 14, 0.55, 0.9); voice(c, out, t + 0.06, [150, 120, 82, 66], 0.8, 0.45, [520, 460, 300]); } },
  'holdfast-gathers': { level: 0.065, reach: 6, gap: 0.3, long: 1, takes: 2, own: true, play(c, out, t, n, hard, take) { for (let i = 0; i < 3; i++) breath(c, out, n, t + 0.24 * i, [700 + 260 * i, 1300 + 420 * i + 80 * take], 0.2, 0.45 + 0.22 * i, 0.13); } },
  'holdfast-sprays': { level: 0.13, reach: 8, gap: 0.3, long: 1.1, takes: 2, own: true, play(c, out, t, n, hard, take) { hiss(c, out, n, t, 3600 + 300 * take, 900, 0.5, 0.42, 1, 0.006); hiss(c, out, n, t, 1100, 300, 0.7, 0.3, 0.8, 0.004); voice(c, out, t, [240, 150, 92], 0.24, 0.8, [1300, 1500, 600]); for (let i = 0; i < 22; i++) hiss(c, aside(c, out, rnd(-0.8, 0.8)), n, t + 0.08 + rnd(0, 0.7), rnd(4200, 7200), 3600, 3, 0.012, 0.35); } },
  'holdfast-drags': { level: 0.06, reach: 5, gap: 0.3, long: 0.8, takes: 2, own: true, play(c, out, t, n, hard, take) { hiss(c, out, n, t, 520, 900 + 100 * take, 1.2, 0.62, 0.8, 0.3); for (let u = 0.05; u < 0.6; u += rnd(0.03, 0.05)) knock(c, out, n, t + u, rnd(500, 800), 0.3 * (0.4 + u)); } },
  'holdfast-whips': { level: 0.115, reach: 7, gap: 0.2, takes: 2, own: true, play(c, out, t, n, hard, take) { hiss(c, out, n, t, 480, 2900 + 200 * take, 0.9, 0.24, 0.9, 0.15); hiss(c, out, n, t + 0.17, 5200, 1400, 0.7, 0.08, 1); tone(c, out, t + 0.17, 300, 110, 0.1, 0.7, 'triangle'); scrape(c, out, n, t + 0.02, 0.18, 1300, 0.6); } },
  // its claws go into the rock, all four, and the rock takes it
  'holdfast-digs': { level: 0.13, reach: 9, gap: 0.5, long: 1.7, takes: 2, own: true, play(c, out, t, n, hard, take) { for (let i = 0; i < 4; i++) stone(c, aside(c, out, [-0.4, 0.3, -0.2, 0.4][i]), n, t + 0.035 * i, 0.42, 92 + 9 * i); tone(c, out, t + 0.1, 46 + 3 * take, 74, 1.5, 0.7, 'triangle'); hiss(c, out, n, t + 0.1, 120, 380, 0.7, 1.4, 0.55, 1.1, 'lowpass'); voice(c, out, t + 0.05, [84, 98, 110], 1, 0.4, [280, 420, 620]); } },
  // a hit comes back up out of the rock it was dealt from
  'holdfast-pays': { level: 0.09, reach: 10, gap: 0.06, long: 1, takes: 3, own: true, play(c, out, t, n, hard, take) { const k = 0.55 + 0.45 * hard; stone(c, out, n, t, k, 118 - 34 * hard); hiss(c, out, n, t, 700, 4200, 0.8, 0.07, 0.8 * k, 0.05); rod(c, out, t, note(12 - 3 * take), 0.22, 0.4); bits(c, out, n, t, 4 + Math.round(6 * hard), 0.45 * k, 0.5); } },
  'holdfast-spent': { level: 0.08, reach: 7, gap: 0.6, long: 2, takes: 2, own: true, play(c, out, t, n, hard, take) { [10, 7, 3, 0].forEach((s, i) => rod(c, out, t + 0.09 * i, note(s) * 0.5, 0.35, 0.6)); voice(c, out, t + 0.05, [96, 78, 58], 0.8, 0.5, [420, 340, 240]); for (let i = 0; i < 3; i++) breath(c, out, n, t + 0.35 + 0.5 * i, [900 - 60 * take, 560], 0.36, 0.5 - 0.1 * i, 0.14); } },
  'holdfast-climbs': { level: 0.075, reach: 8, gap: 0.08, takes: 3, own: true, play(c, out, t, n, hard, take) { for (let i = 0; i < 4; i++) { scrape(c, aside(c, out, i % 2 ? 0.3 : -0.3), n, t + 0.075 * i, 0.035, [1500, 1750, 2000][take], 0.8); knock(c, out, n, t + 0.075 * i, rnd(480, 760), 0.6); } bits(c, out, n, t, 2, 0.3); } },
  // everything it still held, gone up at once; and its claws come out of the rock
  'holdfast-lets-go': { level: 0.1, reach: 14, gap: 1, long: 3.4, takes: 2, own: true, play(c, out, t, n, hard, take) { voice(c, out, t, [190, 260, 170, 84, 56], 1.5, 0.7, [900, 1200, 300]); for (let i = 0; i < 15; i++) rod(c, aside(c, out, rnd(-0.6, 0.6)), t + 0.05 * i + (i > 8 ? 0.03 * (i - 8) : 0), note((i + take) % 15), 0.3, 1.3); breath(c, out, n, t + 1.1, [1100, 420], 1.6, 0.6, 0.3); } },
  // well: a soft one, down its nose, and its throat closes on it
  'holdfast-well': { level: 0.06, reach: 6, gap: 1, long: 1.4, takes: 3, own: true, play(c, out, t, n, hard, take) { const f = [98, 110, 123][take]; voice(c, out, t, [f, f * 1.5, f * 1.33], 0.5, 0.6, [340, 620, 480]); voice(c, out, t + 0.55, [f * 1.33, f * 1.12, f], 0.55, 0.45, [460, 400, 260]); breath(c, out, n, t, [900, 700], 1, 0.22, 0.2); } },
  'holdfast-splash': { level: 0.09, reach: 8, gap: 0.4, long: 1.4, takes: 2, own: true, play(c, out, t, n, hard, take) { tone(c, out, t, 210 + 20 * take, 78, 0.2, 0.8); hiss(c, out, n, t, 2300, 600, 0.6, 0.5, 0.9, 0.012); hiss(c, out, n, t + 0.1, 4200, 2600, 0.7, 0.8, 0.3, 0.15); for (let i = 0; i < 7; i++) { const f = rnd(320, 720); tone(c, aside(c, out, rnd(-0.5, 0.5)), t + 0.12 + rnd(0, 0.6), f, f * 1.7, 0.06, 0.3); } } },
  'holdfast-swims': { level: 0.045, reach: 6, gap: 0.3, takes: 3, own: true, play(c, out, t, n, hard, take) { hiss(c, out, n, t, 1500 + 200 * take, 700, 0.8, 0.34, 0.7, 0.08); for (let i = 0; i < 3 + take; i++) { const f = rnd(420, 900); tone(c, out, t + rnd(0.03, 0.3), f, f * 1.6, 0.045, 0.4); } } },
};

// what is recorded of it (the elite-holdfast pack), over what is worked out above: recorded.js says how to read this. Its rods are never recorded, and stay as loud as they were
record(HOLDFAST, {
  'holdfast-wakes': [0.4, ['hold-groan', 0.48], ['hold-rubble', 0.25]],
  'holdfast-angry': [0.35, ['hold-rage', 1.4], ['hold-stone', 0.63]],
  'holdfast-snarls': [0.35, ['hold-snarl', 1.7]],
  'holdfast-bites': [0.3, ['hold-bite', 2.1], ['hold-grunt', 0.99, { at: 0.03 }]],
  'holdfast-hurt': [0.35, ['hold-grunt', 0.35]],
  'holdfast-tears': [0.35, ['hold-tear', 1.8]],
  'holdfast-claws': [0.35, ['hold-claws', 0.36]],
  'holdfast-crouch': [0.6, ['hold-claws', 2], ['hold-snarl', 1.7, { fill: [0.6, 0.6], at: 0.05 }]],
  'holdfast-leaps': [0.35, ['hold-claws', 0.65], ['hold-grunt', 0.79]],
  'holdfast-lands': [0.3, ['hold-stone', 1.9], ['hold-rubble', 0.9, { at: 0.06, most: 40, side: 0.5, over: 0.5 }]],
  'holdfast-nods': [0.4, ['hold-grunt', 0.44]],
  'holdfast-charges': [0.5, ['hold-snarl', 1.4], ['hold-rubble', 0.59, { at: 0.05 }]],
  'holdfast-stopped': [0.3, ['hold-stone', 2.5], ['hold-rubble', 1.9, { at: 0.05 }], ['hold-grunt', 1.4, { at: 0.06 }]],
  'holdfast-gathers': [0.8, ['hold-gather', 1.5]],
  'holdfast-sprays': [0.3, ['hold-spray', 1.5]],
  'holdfast-whips': [0.3, ['hold-whip', 2.2]],
  'holdfast-digs': [0.45, ['hold-stone', 1.7], ['hold-stone', 1.4, { at: 0.075, most: 20, side: 0.5 }], ['hold-rubble', 1.1, { at: 0.14, side: 0.5 }], ['hold-snarl', 0.83, { at: 0.05 }]],
  'holdfast-pays': [0.5, ['hold-stone', 2.7], ['hold-rubble', 0.95, { at: 0.06, most: 40, side: 0.6 }]],
  'holdfast-spent': [0.6, ['hold-groan', 1.6]],
  'holdfast-climbs': [0.35, ['hold-claws', 0.56], ['hold-claws', 0.46, { at: 0.14, most: 20, side: 0.4 }]],
  'holdfast-lets-go': [0.75, ['hold-groan', 1.1]],
  'holdfast-splash': [0.4, ['hold-splash', 1.9]],
});
