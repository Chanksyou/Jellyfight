// The soundtrack: adaptive music synthesized live with Web Audio (no files), in the spirit of Risk
// of Rain 2: odd time signatures, glassy arpeggios over warm pads, a chunky synth bass, and drums
// and a distorted "guitar" lead that build in as the fight heats up.
//
//   drift       "Puddle Drift", exploring, after Daft Punk's Tron: Legacy score: C minor, 4/4 at
//               100 BPM, dark and low. Layers come in with intensity: string pads, then the
//               sequenced analog bass, a slow arpeggio, deep drums, toms and booms, and a low
//               brass lead on top.
//   tide        "Ephyra Tide", exploring act 2: the same band in D minor at 108 BPM, a galloping
//               bass, hats and 16th arpeggios with the fuller layer, the brass a fourth higher.
//   bloom       "Medusa Bloom", exploring act 3: E minor (Phrygian) at 116 BPM, a chord a bar,
//               full-time drums, driving 16ths and risers; the brass highest of the three.
//   sunrise     "Sunrise Set", exploring act 4: E minor at 128 BPM (the Encore recording's key and tempo), a
//               soundcheck: pads and arpeggio first, the kick held back until the fuller layer.
//   machinery   "Domestic Machinery", the Vacuum, after deadmau5's "HR 8938 Cephei" with a dubby
//               twist: F minor, 4/4 at 128 BPM, pumping supersaw chords, a wobbling reese bass,
//               risers, and a supersaw lead once the fight gets desperate.
//   stillclaw   "Slack Water", the Stillclaw, only till its recording has loaded: D and the note against it, 72 BPM. A heart that beats once in a long bar, a
//               bowed groan, dry salt; then more of each, and stabbing strings, until it has no silence left in it.
//
// Intensity (0..1) is set by the game (run.js musicState: bugs close by, elites, how late the
// night is, the boss's health); each layer fades in or out at the start of a bar, so changes
// always land on the beat. The same code renders offline (tools/music.mjs) for previews.
import { pitch } from './sfx.js';

const mtof = (m) => 440 * 2 ** ((m - 69) / 12) * pitch();   // pitch(): lower while the sound is deepened (sfx.js deepen)
const clamp01 = (x) => Math.max(0, Math.min(1, x));

// --------------------------------------------------------------------------- the songs
// chords: { pad: [midi], arp: [midi], root: midi } each `per` bars; lead: [bar, step, midi, steps]
// Inspired by Daft Punk's Tron: Legacy score: dark, low and pulsing, the weight in the bass and
// nothing sharp up top. C minor, 4/4 at 100 BPM, through Cm, Ab, Eb, Bb. A sequenced analog bass
// in 16ths (root, octave, fifth; a sine sub under every note) carries it, its filter opening as
// things heat up; dark string pads, a slow mid arpeggio, deep half-time drums with toms, and a
// low swelling brass lead. The whole mix is rolled off above ~5 kHz (air).
const DRIFT = {
  name: 'Puddle Drift', bpm: 100, steps: 16, per: 2, brass: true, sub: 1, air: 5000, arpWave: 'triangle',
  layers: { pad: -1, bass: 0.08, arp: 0.3, drums: 0.42, full: 0.62, lead: 0.74 },
  chords: [
    { pad: [48, 55, 60, 63], arp: [60, 63, 67, 70], root: 36 },   // Cm
    { pad: [44, 51, 56, 60], arp: [56, 60, 63, 67], root: 32 },   // Ab
    { pad: [46, 51, 55, 58], arp: [58, 63, 67, 70], root: 39 },   // Eb
    { pad: [46, 50, 53, 58], arp: [58, 62, 65, 69], root: 34 },   // Bb
  ],
  seq: [0, 0, 12, 0, 7, 0, 12, 0, 0, 0, 12, 0, 7, 12, 10, 7],       // the bass sequence, 16ths
  arp: [0, 1, 2, 3, 2, 1, 2, 3],                                     // 8ths, up and down
  lead: [
    [0, 0, 67, 8], [0, 8, 72, 8],
    [1, 0, 70, 6], [1, 6, 68, 2], [1, 8, 67, 8],
    [2, 0, 68, 8], [2, 8, 72, 4], [2, 12, 75, 4],
    [3, 0, 72, 12], [3, 12, 70, 4],
    [4, 0, 70, 8], [4, 8, 75, 8],
    [5, 0, 74, 6], [5, 6, 72, 2], [5, 8, 70, 8],
    [6, 0, 65, 4], [6, 4, 70, 4], [6, 8, 74, 8],
    [7, 0, 72, 16],
  ],
  tick(m, s, bar, t, L) {
    const C = this.chords[Math.floor(bar / this.per) % this.chords.length], dur = m.stepDur;
    if (s === 0 && bar % this.per === 0) m.pad(C.pad, t, dur * this.steps * this.per + 0.4, 0.042, 420 + 650 * m.I);
    // the pulse: accents on the beat, the filter opening with intensity
    if (L.bass) m.bass(C.root + this.seq[s], t, dur * 0.85, (s % 4 === 0 ? 0.15 : 0.1) * L.bass, 0.08 + 0.3 * m.I);
    if (L.arp && s % 2 === 0) m.pluck(C.arp[this.arp[(s / 2) % 8]], t, 0.05 * L.arp, 0.05 + 0.12 * m.I, (s / 2) % 2 ? 0.3 : -0.3);
    if (L.drums) {
      if (s === 0 || (L.full && (s === 6 || s === 10))) m.kick(t, 0.6 * L.drums);
      if (s === 8) m.snare(t, 0.15 * L.drums, true);
      if (bar % 4 === 3 && (s === 12 || s === 14)) m.tom(t, s === 12 ? 98 : 73, 0.3 * L.drums);
    }
    if (L.full && s === 4) m.kick(t, 0.3 * L.full);
    if (L.full && s === 0 && bar % 8 === 0) m.drop(t, 0.1 * L.full);       // a deep boom at the top of each phrase
    if (L.lead) for (const [b, st, n, len] of this.lead) if (b === bar % 8 && st === s) m.lead(n, t, dur * len, 0.08 * L.lead);
  },
};

// Act 2, the hallway and bathroom (2 to 4 am): "Puddle Drift" carried on, the same dark Tron
// band (string pads, the sequenced analog bass, the low brass), a step brighter and less settled.
// D minor, 4/4 at 108 BPM, through Dm, Bb, Gm and an A major that won't resolve. The bass
// gallops (its 16ths skip a beat), the kick lands off the bar, closed hats tick in with the
// fuller layer and the arpeggio doubles to 16ths; the brass climbs a fourth higher than act 1's.
const TIDE = {
  name: 'Ephyra Tide', bpm: 108, steps: 16, per: 2, brass: true, sub: 1, air: 6500, arpWave: 'triangle',
  layers: { pad: -1, bass: 0.06, arp: 0.25, drums: 0.38, full: 0.58, lead: 0.7 },
  chords: [
    { pad: [50, 57, 62, 65], arp: [62, 65, 69, 74], root: 38 },   // Dm
    { pad: [46, 53, 58, 62], arp: [58, 62, 65, 70], root: 34 },   // Bb
    { pad: [43, 50, 55, 58], arp: [55, 58, 62, 67], root: 31 },   // Gm
    { pad: [45, 52, 57, 61], arp: [57, 61, 64, 69], root: 33 },   // A
  ],
  seq: [0, 0, 12, 0, 0, 12, 0, 7, 0, 0, 12, 0, 7, 12, 7, 12],      // the bass gallop, 16ths
  arp: [0, 2, 1, 3, 2, 0, 3, 1],
  lead: [
    [0, 0, 69, 8], [0, 8, 74, 8],
    [1, 0, 72, 6], [1, 6, 70, 2], [1, 8, 69, 8],
    [2, 0, 70, 8], [2, 8, 74, 4], [2, 12, 77, 4],
    [3, 0, 74, 12], [3, 12, 72, 4],
    [4, 0, 70, 6], [4, 6, 74, 2], [4, 8, 79, 8],
    [5, 0, 77, 6], [5, 6, 74, 2], [5, 8, 70, 8],
    [6, 0, 69, 4], [6, 4, 73, 4], [6, 8, 76, 8],
    [7, 0, 73, 12], [7, 12, 69, 4],
  ],
  tick(m, s, bar, t, L) {
    const C = this.chords[Math.floor(bar / this.per) % this.chords.length], dur = m.stepDur;
    if (s === 0 && bar % this.per === 0) m.pad(C.pad, t, dur * this.steps * this.per + 0.4, 0.04, 480 + 750 * m.I);
    if (L.bass) m.bass(C.root + this.seq[s], t, dur * 0.8, (s % 4 === 0 ? 0.15 : 0.1) * L.bass, 0.1 + 0.32 * m.I);
    // 8ths, then 16ths once the fuller layer is in
    if (L.arp && (s % 2 === 0 || L.full)) m.pluck(C.arp[this.arp[Math.floor(s / 2) % 8]] + (s % 2 ? 12 : 0), t, 0.045 * L.arp, 0.08 + 0.15 * m.I, s % 4 < 2 ? -0.35 : 0.35);
    if (L.drums) {
      if (s === 0 || s === 10 || (L.full && s === 7)) m.kick(t, 0.58 * L.drums);
      if (s === 8) m.snare(t, 0.15 * L.drums, true);
      if (bar % 4 === 3 && s >= 12 && s < 15) m.tom(t, [110, 92, 73][s - 12], 0.28 * L.drums);
    }
    if (L.full && s % 4 === 2) m.hat(t, 0.022 * L.full, false);
    if (L.full && s === 0 && bar % 8 === 0) { m.drop(t, 0.1 * L.full); m.crash(t, 0.06 * L.full); }
    if (L.lead) for (const [b, st, n, len] of this.lead) if (b === bar % 8 && st === s) m.lead(n, t, dur * len, 0.08 * L.lead);
  },
};

// Act 3, the bedroom (4 to 6 am, the last act before the Encore): the same band at full stretch.
// E minor with a Phrygian turn, 4/4 at 116 BPM, a chord every bar through Em, C, F and B. The
// drums leave half time (snare on 2 and 4, toms every other bar, 16th hats with the fuller
// layer), the bass drives straight 16ths, the arpeggio runs 16ths from the start, a riser pulls
// into every eighth bar, and the brass sits highest of the three, falling back to B at the end of
// its phrase so it loops on a question.
const BLOOM = {
  name: 'Medusa Bloom', bpm: 116, steps: 16, per: 1, brass: true, sub: 1, air: 8000, arpWave: 'triangle',
  layers: { pad: -1, bass: 0.04, arp: 0.2, drums: 0.32, full: 0.52, lead: 0.64 },
  chords: [
    { pad: [52, 59, 64, 67], arp: [64, 67, 71, 76], root: 40 },   // Em
    { pad: [48, 55, 60, 64], arp: [60, 64, 67, 72], root: 36 },   // C
    { pad: [48, 53, 57, 60], arp: [60, 65, 69, 72], root: 41 },   // F
    { pad: [47, 54, 59, 63], arp: [59, 63, 66, 71], root: 35 },   // B
  ],
  seq: [0, 12, 0, 12, 7, 12, 0, 12, 0, 12, 0, 12, 7, 12, 7, 12],     // driving 16ths
  arp: [0, 1, 2, 3, 2, 3, 1, 2, 0, 2, 3, 1, 3, 2, 1, 0],
  lead: [
    [0, 0, 76, 6], [0, 6, 74, 2], [0, 8, 71, 8],
    [1, 0, 72, 4], [1, 4, 71, 4], [1, 8, 67, 8],
    [2, 0, 69, 6], [2, 6, 72, 2], [2, 8, 77, 8],
    [3, 0, 75, 8], [3, 8, 78, 4], [3, 12, 75, 4],
    [4, 0, 79, 6], [4, 6, 78, 2], [4, 8, 76, 8],
    [5, 0, 79, 4], [5, 4, 76, 4], [5, 8, 72, 8],
    [6, 0, 77, 4], [6, 4, 76, 4], [6, 8, 72, 4], [6, 12, 69, 4],
    [7, 0, 71, 16],
  ],
  tick(m, s, bar, t, L) {
    const C = this.chords[bar % this.chords.length], dur = m.stepDur;
    if (s === 0) m.pad(C.pad, t, dur * this.steps + 0.4, 0.036, 560 + 900 * m.I);
    if (L.bass) m.bass(C.root + this.seq[s], t, dur * 0.75, (s % 4 === 0 ? 0.15 : 0.11) * L.bass, 0.14 + 0.36 * m.I);
    if (L.arp) m.pluck(C.arp[this.arp[s]] + (bar % 2 && s > 11 ? 12 : 0), t, 0.04 * L.arp, 0.1 + 0.2 * m.I, s % 2 ? 0.4 : -0.4);
    if (L.drums) {
      if (s === 0 || s === 8 || (L.full && (s === 6 || s === 11))) m.kick(t, 0.58 * L.drums);
      if (s === 4 || s === 12) m.snare(t, 0.14 * L.drums, true);
      if (bar % 2 === 1 && (s === 13 || s === 14 || s === 15)) m.tom(t, [123, 98, 73][s - 13], 0.26 * L.drums);
    }
    if (L.full) m.hat(t, (s % 4 === 2 ? 0.03 : 0.014) * L.full, false);
    if (L.full && s === 0 && bar % 8 === 0) { m.drop(t, 0.11 * L.full); m.crash(t, 0.08 * L.full); }
    if (L.full && s === 0 && bar % 8 === 7) m.riser(t, dur * 16, 0.05 * L.full);
    if (L.lead) for (const [b, st, n, len] of this.lead) if (b === bar % 8 && st === s) m.lead(n, t, dur * len, 0.08 * L.lead);
  },
};

// Inspired by deadmau5's "HR 8938 Cephei", made dubbier for a vacuum that sucks: F minor, 4/4 at
// 128 BPM. Supersaw chords that pump against the kick (sidechain), a bright pluck arpeggio whose
// filter opens as the fight goes on, a reese bass that wobbles (8ths, then 8th triplets, then
// 16ths as the Vacuum weakens), four on the floor with claps and offbeat hats, a noise riser into
// every 8th bar, and a supersaw lead for the last stretch. While it sucks, the whole mix is
// dragged through a dub filter (music.suck).
const MACHINERY = {
  name: 'Domestic Machinery', bpm: 128, steps: 16, per: 2, hardBass: true, wobble: true, pump: true, supersaw: true, arpWave: 'sawtooth',
  layers: { pad: -1, arp: -1, bass: -1, drums: -1, full: 0.7, lead: 0.8 },
  chords: [
    { pad: [53, 56, 60, 65, 68], arp: [65, 68, 72, 77, 80], root: 29 },   // Fm
    { pad: [49, 53, 56, 60, 65], arp: [61, 65, 68, 72, 77], root: 25 },   // Dbmaj7
    { pad: [48, 51, 56, 60, 63], arp: [60, 63, 68, 72, 75], root: 32 },   // Ab
    { pad: [46, 51, 55, 58, 63], arp: [63, 67, 70, 75, 79], root: 27 },   // Eb
  ],
  arp: [0, 1, 2, 3, 4, 3, 2, 1, 0, 2, 4, 2, 3, 1, 2, 4],
  lead: [
    [0, 0, 72, 4], [0, 4, 68, 2], [0, 6, 72, 2], [0, 8, 77, 6], [0, 14, 75, 2],
    [1, 0, 77, 3], [1, 3, 79, 3], [1, 6, 80, 4], [1, 10, 79, 3], [1, 13, 75, 3],
    [2, 0, 77, 4], [2, 4, 73, 2], [2, 6, 77, 2], [2, 8, 80, 6], [2, 14, 79, 2],
    [3, 0, 80, 3], [3, 3, 82, 3], [3, 6, 84, 6], [3, 12, 82, 2], [3, 14, 80, 2],
    [4, 0, 75, 4], [4, 4, 72, 2], [4, 6, 75, 2], [4, 8, 80, 6], [4, 14, 79, 2],
    [5, 0, 77, 3], [5, 3, 75, 3], [5, 6, 72, 4], [5, 10, 75, 6],
    [6, 0, 79, 4], [6, 4, 75, 2], [6, 6, 79, 2], [6, 8, 82, 4], [6, 12, 84, 4],
    [7, 0, 85, 8], [7, 8, 84, 4], [7, 12, 80, 4],
  ],
  tick(m, s, bar, t, L) {
    const C = this.chords[Math.floor(bar / this.per) % this.chords.length], dur = m.stepDur, beat = dur * 4;
    if (s === 0 && bar % this.per === 0) m.pad(C.pad, t, dur * this.steps * this.per + 0.3, 0.036, 700 + 2600 * m.I, true);
    if (s % 4 === 0) m.pumpAt(t, beat);                                      // everything but the drums ducks under the kick
    // the pluck arp, its filter opening as the boss weakens
    m.pluck(C.arp[this.arp[s]] + (bar % 4 === 3 && s > 11 ? 12 : 0), t, 0.04, 0.2 + 0.8 * m.I, s % 2 ? 0.4 : -0.4);
    // the wobble bass: a long reese note every half bar, wobbling faster with intensity
    if (s % 8 === 0) m.bass(C.root + 12 + (s === 8 && bar % 2 ? 7 : 0), t, dur * 7.6, 0.2, 0.35 + 0.3 * m.I, m.I < 0.78 ? 2 : m.I < 0.9 ? 3 : 4);
    if (s % 4 === 0) m.kick(t, 0.6);
    if (s === 4 || s === 12) { m.snare(t, 0.2); m.clap(t, 0.16); }
    const open = s % 4 === 2;
    m.hat(t, open ? 0.055 : L.full ? (s % 2 ? 0.02 : 0.03) : 0, open);
    if (L.full && s % 4 === 0) m.hat(t, 0.025, false);                       // a ride on the beat
    if (s === 0 && bar % 8 === 0) { m.crash(t, 0.14); m.drop(t, 0.12); }
    if (s === 0 && bar % 8 === 7) m.riser(t, dur * 16, 0.07 + 0.05 * m.I);   // a noise riser into the next phrase
    if (L.full && bar % 8 === 7 && s >= 8) m.snare(t, 0.04 + 0.02 * (s - 8));  // and a snare roll building into it
    if (L.lead) for (const [b, st, n, len] of this.lead) if (b === bar % 8 && st === s) m.lead(n, t, dur * len, 0.07 * L.lead);
  },
};

// The Stillclaw (the Paleshore's Boss): almost nothing, so that what it does is heard. D with the E flat over it and the A flat
// across it, 4/4 at 72 BPM, eight bars round. In its first part (0.62 up) one heartbeat a bar, a bowed groan that slides out of
// tune and grains of dry salt, and every fourth bar nothing at all. From its second (0.78) the heart beats twice, bones knock
// under it and a thin high bow leans on the note beside its own. From its third (0.93) low strings stab, first in eighths; near
// the end (1.0) in sixteenths over a heart four times as fast, and the empty bars are gone. All of it low: the blows go over it.
const STILLCLAW = {
  name: 'Slack Water', bpm: 72, steps: 16, sub: 1, air: 7000,
  layers: { heart: -1, groan: -1, bones: 0.74, bow: 0.76, stab: 0.89, last: 0.98 },
  chords: [{ root: 38 }],
  heart: [[0], [0, 8], [0, 4, 8, 12], [0, 2, 4, 6, 8, 10, 12, 14]],     // the steps it beats on, by how far gone the fight is
  groans: [[0, 2, 38, 37, 22], [2, 0, 39, 38, 26], [4, 4, 38, 44, 20], [6, 0, 45, 38, 24]],   // [bar, step, from, to, steps]
  bones: [3, 6, 10, 11, 14],
  stab: [0, 0, 1, 0, 0, 6, 1, 0, 0, 0, 1, 0, 6, 0, 1, -1],                 // semitones over the root
  tick(m, s, bar, t, L) {
    const dur = m.stepDur, I = m.I, b = bar % 8, far = I > 1 ? 3 : I > 0.92 ? 2 : I > 0.77 ? 1 : 0, empty = bar % 4 === 3 && far < 2;
    if (!empty && this.heart[far].includes(s)) { m.thud(t, 0.44, 58); m.thud(t + (far > 2 ? 0.11 : 0.24 - 0.04 * far), 0.36, 49); }
    if (!empty || far) for (const [at, st, from, to, len] of this.groans) if (at === b && st === s) { m.bow(from, to, t, dur * len, 0.08, 900 + 1500 * (I - 0.6)); if (far > 1) m.bow(from + 12.5, to + 13, t, dur * len, 0.045, 1700); }
    // salt: single dry grains, never on the same step twice running
    const grain = (bar * 7 + s * 5 + ((bar * s) % 3)) % 11;
    if (!empty && grain < 1 + 2 * far) m.noiseHit(t + 0.02 * (grain % 2), 'bandpass', grain % 2 ? 3400 : 2300, 4, 0.035, 0.13 + 0.03 * far);
    if (L.bones && !empty && this.bones.includes(s) && (s + bar) % (far > 1 ? 1 : 2) === 0) { m.tom(t, s === 10 ? 82 : 110, 0.16 * L.bones); m.noiseHit(t, 'bandpass', 900, 3, 0.05, 0.2 * L.bones); }
    if (L.bow && s === 0 && b % 4 === 0) m.bow(74, 75, t, dur * 28, 0.032 * L.bow, 3400);
    if (L.bow && far > 1 && s === 0 && b % 4 === 2) m.bow(80, 81.3, t, dur * 26, 0.03 * L.bow, 3600);
    if (L.stab && (s % 2 === 0 || L.last)) m.bass(this.chords[0].root + this.stab[s] + (L.last && b > 5 ? 1 : 0), t, dur * 0.42, (s % 4 === 0 ? 0.12 : 0.075) * L.stab, 0.45 + 0.45 * L.last);
    if (far && s === 0 && b === 0) m.drop(t, 0.06);
    if (L.last && s === 0 && b % 4 === 3) m.riser(t, dur * 16, 0.03 * L.last);
  },
};

// The Encore (act 4's boss floor): an original French-house track for the concert floor, in the style of the
// late-90s Paris filter-house records, none of their melodies: D minor, 4/4 at 121 BPM, through
// Dm9, Bbmaj7, F and C6. An octave-jumping disco bass whose filter opens with intensity, chopped
// chord stabs pumping against the kick, four on the floor with claps and offbeat open hats, and a
// talking supersaw hook for the last stretch. The floor patterns (encore-floor.js) land on its beats.
const ENCORE = {
  name: 'Encore', bpm: 121, steps: 16, per: 1, pump: true, supersaw: true, arpWave: 'square',
  layers: { pad: -1, bass: -1, drums: -1, full: 0.45, lead: 0.72 },
  chords: [
    { stab: [57, 60, 64, 65, 69], arp: [62, 65, 69, 72, 76], root: 38 },   // Dm9
    { stab: [57, 58, 62, 65, 69], arp: [58, 62, 65, 69, 74], root: 34 },   // Bbmaj7
    { stab: [57, 60, 65, 69, 72], arp: [60, 65, 69, 72, 77], root: 41 },   // F
    { stab: [55, 57, 60, 64, 67], arp: [60, 64, 67, 69, 72], root: 36 },   // C6
  ],
  bass: [[0, 0], [2, 12], [3, 0], [6, 12], [7, 7], [10, 12], [11, 0], [14, 12]],   // [step, semitones over the root]
  stabs: [2, 6, 10, 13],                                                            // the chopped chords, off the kick
  arp: [0, 2, 4, 2, 1, 3, 4, 3, 0, 2, 4, 2, 1, 3, 2, 4],
  lead: [
    [0, 0, 74, 3], [0, 3, 72, 3], [0, 6, 69, 2], [0, 10, 72, 4], [0, 14, 74, 2],
    [1, 0, 77, 6], [1, 6, 74, 2], [1, 10, 70, 6],
    [2, 0, 72, 3], [2, 3, 69, 3], [2, 6, 65, 2], [2, 10, 69, 4], [2, 14, 72, 2],
    [3, 0, 76, 4], [3, 4, 74, 2], [3, 6, 72, 2], [3, 8, 67, 8],
  ],
  tick(m, s, bar, t, L) {
    const C = this.chords[bar % this.chords.length], dur = m.stepDur, beat = dur * 4;
    if (s % 4 === 0) m.pumpAt(t, beat);
    for (const [st, up] of this.bass) if (st === s) m.bass(C.root + 12 + up, t, dur * 1.6, 0.2, 0.15 + 0.75 * m.I);
    if (this.stabs.includes(s)) m.stab(C.stab, t, dur * 1.4, 0.03, 600 + 3400 * m.I);
    if (L.full) m.pluck(C.arp[this.arp[s]] + 12, t, 0.025, 0.3 + 0.6 * m.I, s % 2 ? 0.5 : -0.5);
    if (s % 4 === 0) m.kick(t, 0.62);
    if (s === 4 || s === 12) m.clap(t, 0.17);
    const open = s % 4 === 2;
    m.hat(t, open ? 0.06 : L.full ? 0.022 : 0, open);
    if (s === 0 && bar % 8 === 0) m.crash(t, 0.12);
    if (s === 0 && bar % 8 === 7) m.riser(t, dur * 16, 0.06 + 0.05 * m.I);
    if (L.lead) for (const [b, st, n, len] of this.lead) if (b === bar % 4 && st === s) m.lead(n, t, dur * len, 0.06 * L.lead);
  },
};

// Act 4, the living room at sunrise (the exploring song before the Encore): a soundcheck. E minor, the
// key measured from the Encore's recording (assets/audio/encore-around-the-world.mp3: E minor, close
// with B minor), 4/4 at 128 BPM like it, so the handoff to the recording lands on the same grid.
// Em7, Cmaj7, Am7 and D6, two bars each. It starts bare, a warm pad and a soft bass, then a pluck
// arpeggio, then hats and rim clicks with a count-in before each phrase; the kick stays out until the
// fuller layer (intensity ~0.6), then four on the floor pumps the pads and the lead sings on top.
const SUNRISE = {
  name: 'Sunrise Set', bpm: 128, steps: 16, per: 2, pump: true, supersaw: true, sub: 1, air: 9000, arpWave: 'triangle',
  layers: { pad: -1, bass: 0.1, arp: 0.25, drums: 0.4, full: 0.6, lead: 0.74 },
  chords: [
    { pad: [52, 59, 62, 67], arp: [64, 67, 71, 74], root: 40 },   // Em7
    { pad: [48, 55, 59, 64], arp: [60, 64, 67, 71], root: 36 },   // Cmaj7
    { pad: [45, 52, 55, 60], arp: [57, 60, 64, 67], root: 33 },   // Am7
    { pad: [50, 57, 62, 66], arp: [62, 66, 69, 71], root: 38 },   // D6
  ],
  bass: [[0, 0], [3, 12], [6, 0], [8, 7], [11, 12], [14, 0]],       // [step, semitones over the root]
  arp: [0, 1, 2, 3, 2, 1, 2, 3],                                     // 8ths, up and down
  lead: [
    [0, 0, 79, 6], [0, 6, 76, 2], [0, 8, 74, 8],
    [1, 0, 71, 8], [1, 8, 74, 4], [1, 12, 76, 4],
    [2, 0, 79, 6], [2, 6, 83, 2], [2, 8, 81, 8],
    [3, 0, 79, 12], [3, 12, 76, 4],
    [4, 0, 81, 6], [4, 6, 79, 2], [4, 8, 76, 8],
    [5, 0, 72, 4], [5, 4, 76, 4], [5, 8, 79, 8],
    [6, 0, 78, 6], [6, 6, 76, 2], [6, 8, 74, 8],
    [7, 0, 76, 16],
  ],
  tick(m, s, bar, t, L) {
    const C = this.chords[Math.floor(bar / this.per) % this.chords.length], dur = m.stepDur;
    if (s === 0 && bar % this.per === 0) m.pad(C.pad, t, dur * this.steps * this.per + 0.4, 0.04, 600 + 1800 * m.I, true);
    if (L.full && s % 4 === 0) m.pumpAt(t, dur * 4);                 // only the kick ducks the music
    if (L.bass) for (const [st, up] of this.bass) if (st === s) m.bass(C.root + up, t, dur * 1.6, 0.15 * L.bass, 0.1 + 0.4 * m.I);
    if (L.arp && s % 2 === 0) m.pluck(C.arp[this.arp[(s / 2) % 8]] + (bar % 2 && s > 7 ? 12 : 0), t, 0.045 * L.arp, 0.08 + 0.2 * m.I, (s / 2) % 2 ? 0.4 : -0.4);
    if (L.drums) {
      m.hat(t, s % 4 === 2 ? 0.03 * L.drums : 0, s % 4 === 2);
      if (!L.full && (s === 4 || s === 12)) m.clap(t, 0.07 * L.drums);            // a soft rim click on 2 and 4
      if (bar % 8 === 7 && s % 4 === 0 && !L.full) m.clap(t, 0.09 * L.drums);   // the count-in: one, two, three, four
    }
    if (L.full) {
      if (s % 4 === 0) m.kick(t, 0.6 * L.full);
      if (s === 4 || s === 12) m.clap(t, 0.1 * L.full);
      if (s % 2 === 1) m.hat(t, 0.016 * L.full, false);
      if (s === 0 && bar % 8 === 0) { m.crash(t, 0.08 * L.full); m.drop(t, 0.08 * L.full); }
      if (s === 0 && bar % 8 === 7) m.riser(t, dur * 16, 0.05 * L.full);
    }
    if (L.lead) for (const [b, st, n, len] of this.lead) if (b === bar % 8 && st === s) m.lead(n, t, dur * len, 0.07 * L.lead);
  },
};

// The drums alone, for an act that plays a recorded bed (song-track.js TRACKS: acts 1 to 4): the game's kick and
// hats on the recording's own beat (Music.play's `at`), coming in with intensity like the audition: quiet
// offbeat hats, then a kick on 1 and 3, then a kick on every beat with open hats and 16ths. No other voices.
const kit = (bpm) => ({
  name: 'Drums', bpm, steps: 16, kit: true,
  layers: { hats: 0.22, kick: 0.32, full: 0.5 },
  tick(m, s, bar, t, L) {
    if (L.hats && s % 4 === 2) m.hat(t, 0.024 * L.hats, !!L.full);
    if (L.full && s % 2 === 1) m.hat(t, 0.012 * L.full, false);
    if (L.kick && (s === 0 || s === 8)) m.kick(t, 0.6 * L.kick);
    if (L.full && (s === 4 || s === 12)) m.kick(t, 0.55 * L.full);
    if (L.full && s === 0 && bar % 8 === 0) m.crash(t, 0.05 * L.full);
  },
});

export const SONGS = { drift: DRIFT, tide: TIDE, bloom: BLOOM, machinery: MACHINERY, stillclaw: STILLCLAW, encore: ENCORE, sunrise: SUNRISE, kit112: kit(112), kit124: kit(124), kit128: kit(128) };

// --------------------------------------------------------------------------- the engine
const HALL = 1.8, TAIL = 8;   // s: how long the hall rings; how long a song may be heard in the hall and the echo once it is told to stop (its fade, 1.5, and the echo's last repeats)
export class Music {
  // ctx: an AudioContext (or OfflineAudioContext); dest: where the music goes
  constructor(ctx, dest) {
    this.ctx = ctx;
    this.out = ctx.createGain();
    this.out.gain.value = 0;
    this.out.connect(dest);
    this.tone = ctx.createBiquadFilter();               // the duck: muffles the music behind menus
    this.tone.type = 'lowpass';
    this.tone.frequency.value = 18000;
    this.tone.connect(this.out);
    this.bus = ctx.createGain();                         // everything but the drums: pumps under the kick (pumpAt)
    this.pump = ctx.createGain();
    this.bus.connect(this.pump).connect(this.tone);
    this.drumBus = ctx.createGain();
    this.drumBus.connect(this.tone);
    this.suckOn = false;
    this.air = 18000;
    // a hall reverb (a generated impulse) and a ping-pong delay, shared by everything
    this.rev = ctx.createGain();
    const conv = ctx.createConvolver();
    conv.buffer = this.impulse(HALL);
    this.rev.connect(conv);
    this.dly = ctx.createGain();
    const taps = [];
    for (const [time, pan] of [[0.43, -0.6], [0.29, 0.6]]) {
      const d = ctx.createDelay(1), fb = ctx.createGain(), f = ctx.createBiquadFilter(), p = ctx.createStereoPanner();
      d.delayTime.value = time; fb.gain.value = 0.38; f.type = 'lowpass'; f.frequency.value = 2800; p.pan.value = pan;
      this.dly.connect(d); d.connect(f).connect(fb).connect(d); f.connect(p); taps.push([f, p]);
    }
    // Plugged in, these two take four times the work of the drums, sounding or not (the echo feeds itself, so it never rests): they are
    // plugged in only while something can be heard in them. `till`: when that ends (audio time)
    this.hall = { on: false, till: 0, plug: () => conv.connect(this.tone), pull: () => conv.disconnect() };
    this.echo = { on: false, till: 0, plug: () => { for (const [f, p] of taps) { p.connect(this.tone); f.connect(this.rev); } }, pull: () => { for (const [f, p] of taps) { p.disconnect(); f.disconnect(this.rev); } } };
    this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const n = this.noise.getChannelData(0);
    for (let i = 0; i < n.length; i++) n[i] = Math.random() * 2 - 1;
    this.drive = new Float32Array(1024);
    for (let i = 0; i < 1024; i++) { const x = (i / 1023) * 2 - 1; this.drive[i] = Math.tanh(x * 3.2) * 0.8; }
    this.song = null;
    this.I = 0;                // intensity now (smoothed)
    this.target = 0;
    this.L = {};
    this.volume = 0.32;
  }

  impulse(sec) {
    const c = this.ctx, len = Math.floor(c.sampleRate * sec), b = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = b.getChannelData(ch);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 3;
    }
    return b;
  }

  get stepDur() { return 60 / this.song.bpm / 4; }

  // the hall and the echo, plugged in while a song with voices plays (the drums alone use only the hall, for a crash) and till the last of it has died away
  rooms() {
    const now = this.ctx.currentTime, voiced = !!this.song && !this.song.kit;
    if (voiced) this.hall.till = this.echo.till = now + TAIL;
    for (const R of [this.hall, this.echo]) { const on = now < R.till; if (on !== R.on) { R.on = on; if (on) R.plug(); else R.pull(); } }
  }

  // start a song (or null for silence), fading over `fade` s; a new song starts on its first bar, or, given `at`
  // (when beat 0 of a recording sounds, on the audio clock: SongTrack.zero), on that recording's next 16th
  play(name, fade = 1.5, at) {
    const now = this.ctx.currentTime, song = name ? SONGS[name] : null;
    if (song === this.song && (at == null || Math.abs(at - this.t0) < 1e-6)) return;
    this.out.gain.cancelScheduledValues(now);
    this.out.gain.setValueAtTime(this.out.gain.value, now);
    if (!song) { this.out.gain.linearRampToValueAtTime(0, now + fade); this.v?.stop(now + fade + 0.1); this.v = null; this.song = null; return; }
    const swap = !!this.song;
    if (swap) this.out.gain.linearRampToValueAtTime(0, now + 0.5);
    this.v?.stop(now + (swap ? 0.55 : 0.05));
    this.v = song.kit ? null : this.voices(song);
    this.air = song.air || 18000;                   // the song's top end
    this.tone.frequency.setTargetAtTime(this.ducked ? 700 : this.air, now, 0.3);
    this.pump.gain.cancelScheduledValues(now);
    this.pump.gain.setValueAtTime(1, now);
    this.song = song;
    const first = now + (swap ? 0.55 : 0.08);
    if (at == null) { this.step = 0; this.nextT = this.t0 = first; }
    else { this.t0 = at; this.step = Math.max(0, Math.ceil((first - at) / this.stepDur - 1e-9)); this.nextT = at + this.step * this.stepDur; }
    this.out.gain.linearRampToValueAtTime(this.volume, this.nextT + (swap ? 0.3 : fade));
  }

  // where the song is in beats from its first downbeat, as the speakers play it (the scheduler runs
  // ahead; the output latency is taken off), or null with no song. Attacks on the beat read this.
  beatNow() {
    if (!this.song) return null;
    const c = this.ctx, late = (c.outputLatency || 0) + (c.baseLatency || 0);
    return (c.currentTime - late - this.t0) * this.song.bpm / 60;
  }

  // behind a menu: muffled and quieter
  duck(on) { if (on !== this.ducked) { this.ducked = on; this.filter(); } }
  // while the Vacuum sucks: the whole mix dragged through a resonant dub filter (at: when, for
  // offline previews)
  suck(on, at) { if (on !== this.suckOn) { this.suckOn = on; this.filter(at); } }
  filter(at) {
    const now = at ?? this.ctx.currentTime, T = this.tone;
    const f = this.ducked ? 700 : this.suckOn ? 480 : this.air;
    T.frequency.cancelScheduledValues(now);
    T.frequency.setTargetAtTime(f, now, this.suckOn && !this.ducked ? 0.35 : 0.25);
    T.Q.setTargetAtTime(this.suckOn && !this.ducked ? 7 : 0.7, now, 0.2);
  }

  // sidechain: duck the music (not the drums) on the kick and swell back over the beat
  pumpAt(t, beat) {
    const g = this.pump.gain;
    g.cancelScheduledValues(t);
    g.setValueAtTime(0.25, t + 0.005);
    g.linearRampToValueAtTime(1, t + beat * 0.7);
  }

  // schedule every step that starts before `until` (seconds, on the audio clock)
  schedule(until) {
    this.rooms();
    if (!this.song) return;
    const S = this.song;
    // a page that wasn't updated for a while (a background tab, stories stepping their own clock)
    // skips the steps it missed instead of playing them all at once, in the past
    const late = this.ctx.currentTime - this.nextT;
    if (late > 1) { const k = Math.ceil(late / this.stepDur); this.step += k; this.nextT += k * this.stepDur; }
    while (this.nextT < until) {
      const s = this.step % S.steps, bar = Math.floor(this.step / S.steps);
      if (s === 0) for (const [k, th] of Object.entries(S.layers)) this.L[k] = th < 0 ? 1 : clamp01((this.I - th) / 0.1);   // layers change on the bar
      S.tick(this, s, bar, this.nextT, this.L);
      this.nextT += this.stepDur;
      this.step++;
    }
  }

  // realtime: called every frame with the intensity the game wants
  update(dt, target) {
    if (target != null) this.target = Math.min(1.1, Math.max(0, target)) || 0;   // kept in range, so the filters stay in hearing range
    this.I += (this.target - this.I) * (1 - Math.exp(-Math.max(0, dt) / 3));      // eases over a few seconds (a step back in time eases nothing)
    this.schedule(this.ctx.currentTime + 0.3);
  }

  // ------------------------------------------------------------------------- instruments
  env(g, t, a, peak, d, end) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + a);
    g.gain.setValueAtTime(Math.max(0.0002, peak), t + Math.max(a, d));
    g.gain.exponentialRampToValueAtTime(0.0001, end);
  }

  // warm pad: detuned saws through a soft lowpass, slow in and out
  pad(notes, t, dur, vol, cutoff, saws = false) {
    const c = this.ctx, f = c.createBiquadFilter(), g = c.createGain();
    f.type = 'lowpass'; f.frequency.value = cutoff; f.Q.value = 0.6;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 1.2);
    g.gain.setValueAtTime(vol, t + dur - 1.2);
    g.gain.linearRampToValueAtTime(0, t + dur + 0.8);
    f.connect(g); g.connect(this.bus); g.connect(this.rev);
    notes.forEach((n, i) => {
      // spread across the chord: wide without doubling every voice; a supersaw stacks three
      for (const det of saws ? [-16, 0, 16] : [i % 2 ? 9 : -9]) {
        const o = c.createOscillator();
        o.type = 'sawtooth'; o.frequency.value = mtof(n); o.detune.value = det + (saws ? (i % 2 ? 4 : -4) : 0);
        o.connect(f); o.start(t); o.stop(t + dur + 0.9);
      }
    });
  }

  // a chopped chord stab: saws through a lowpass, short and punchy, into the pumped bus and the delay
  stab(notes, t, dur, vol, cutoff) {
    const c = this.ctx, f = c.createBiquadFilter(), g = c.createGain();
    f.type = 'lowpass'; f.frequency.setValueAtTime(cutoff, t); f.frequency.exponentialRampToValueAtTime(cutoff * 0.4, t + dur); f.Q.value = 2;
    this.env(g, t, 0.004, vol, 0.02, t + dur);
    f.connect(g); g.connect(this.bus); g.connect(this.dly);
    notes.forEach((n, i) => {
      const o = c.createOscillator();
      o.type = 'sawtooth'; o.frequency.value = mtof(n); o.detune.value = i % 2 ? 7 : -7;
      o.connect(f); o.start(t); o.stop(t + dur + 0.02);
    });
  }

  // glassy pluck (the arpeggio): a square through a closing filter, bouncing left and right into
  // the delay; one voice, retriggered every note like a hardware arpeggiator
  pluck(n, t, vol, bright, pan = 0) {
    if (vol <= 0.0005 || !this.v) return;
    const A = this.v.arp;
    A.o.frequency.setValueAtTime(mtof(n), t);
    A.p.pan.setValueAtTime(pan, t);
    A.f.frequency.cancelScheduledValues(t);
    A.f.frequency.setValueAtTime(900 + 4200 * bright, t);
    A.f.frequency.exponentialRampToValueAtTime(500, t + 0.2);
    A.g.gain.cancelScheduledValues(t);
    A.g.gain.setValueAtTime(0.0001, t);
    A.g.gain.exponentialRampToValueAtTime(vol, t + 0.004);
    A.g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
  }

  // The bass and the lead are monophonic, like a player on one string: one voice each that runs
  // the whole song, its pitch and envelopes moved for every note (far cheaper than new
  // oscillators per note, and the lead slides between notes)
  // song.hardBass: drive the bass (the boss); song.flute: the lead is a breathy flute, not a
  // distorted guitar; song.arpWave: the arpeggio's waveform
  voices(song) {
    const c = this.ctx, t = c.currentTime, hard = !!song.hardBass, flute = !!song.flute, brass = !!song.brass, saws = !!song.supersaw || brass;
    const bass = { f: c.createBiquadFilter(), g: c.createGain(), o: [] };
    bass.f.type = 'lowpass'; bass.f.Q.value = 3;
    bass.g.gain.value = 0;
    let head = bass.f;
    if (hard) { const w = c.createWaveShaper(); w.curve = this.drive; bass.f.connect(w); head = w; }
    head.connect(bass.g).connect(this.bus);
    // a reese (two saws beating against each other) for the wobble bass, else one saw; a sine sub under both
    for (const [type, mul, v, det] of song.wobble ? [['sawtooth', 1, 0.8, -18], ['sawtooth', 1, 0.8, 18], ['sine', 0.5, 1.5, 0]] : [['sawtooth', 1, 1, 0], ['sine', song.sub || 0.5, 1.4, 0]]) {
      const o = c.createOscillator(), og = c.createGain();
      o.type = type; o.detune.value = det; og.gain.value = v; o.connect(og).connect(bass.f); o.start(t);
      bass.o.push([o, mul]);
    }
    if (song.wobble) {                                   // the wobble: an LFO on the bass filter, synced to the beat
      bass.lfo = c.createOscillator(); bass.lfoGain = c.createGain();
      bass.lfo.type = 'sine'; bass.lfoGain.gain.value = 0;
      bass.lfo.connect(bass.lfoGain).connect(bass.f.frequency); bass.lfo.start(t);
      bass.o.push([bass.lfo, 0]);
    }
    const lead = { f: c.createBiquadFilter(), g: c.createGain(), o: [], depth: c.createGain(), lfo: c.createOscillator() };
    // the guitar goes through the distortion; the flute is clean, with breath noise in it
    const w = flute || saws ? c.createGain() : c.createWaveShaper();
    if (!flute && !saws) w.curve = this.drive;
    lead.f.type = 'lowpass'; lead.f.frequency.value = flute ? 5000 : brass ? 1500 : saws ? 4500 : 3000; lead.f.Q.value = 1;
    lead.g.gain.value = 0;
    w.connect(lead.f).connect(lead.g);
    lead.g.connect(this.bus); lead.g.connect(this.dly); lead.g.connect(this.rev);
    lead.vib = flute ? 18 : brass ? 5 : saws ? 6 : 14;
    lead.attack = brass ? 0.09 : 0.01;              // brass swells in
    lead.glide = flute ? 0.035 : 0.012;
    lead.lfo.frequency.value = flute ? 5 : 5.5; lead.lfo.connect(lead.depth); lead.depth.gain.value = 0; lead.lfo.start(t);
    const leadOsc = flute ? [['triangle', -4, 0.7], ['sine', 4, 0.9]] : saws ? [['sawtooth', -14, 0.6], ['sawtooth', 0, 0.6], ['sawtooth', 14, 0.6]] : [['sawtooth', -9, 1], ['sawtooth', 9, 1]];
    for (const [type, det, v] of leadOsc) {
      const o = c.createOscillator(), og = c.createGain();
      o.type = type; o.detune.value = det; og.gain.value = v; lead.depth.connect(o.detune); o.connect(og).connect(w); o.start(t);
      lead.o.push(o);
    }
    if (flute) {
      const br = c.createBufferSource(), bf = c.createBiquadFilter(), bg = c.createGain();
      br.buffer = this.noise; br.loop = true;
      bf.type = 'bandpass'; bf.frequency.value = 2200; bf.Q.value = 0.8; bg.gain.value = 0.25;
      br.connect(bf).connect(bg).connect(w); br.start(t);
      lead.o.push(br);
    }
    const arp = { o: c.createOscillator(), f: c.createBiquadFilter(), g: c.createGain(), p: c.createStereoPanner() };
    arp.o.type = song.arpWave || 'square'; arp.f.type = 'lowpass'; arp.f.Q.value = song.arpWave ? 1.2 : 4; arp.g.gain.value = 0;
    arp.o.connect(arp.f).connect(arp.g).connect(arp.p);
    arp.p.connect(this.bus); arp.p.connect(this.dly);
    arp.o.start(t);
    return { bass, lead, arp, stop: (at) => { for (const [o] of bass.o) o.stop(at); for (const o of lead.o) o.stop(at); lead.lfo.stop(at); arp.o.stop(at); } };
  }

  // synth bass: saw + sine sub; dirt opens the filter
  // wob: wobbles per beat (2 = 8ths, 3 = 8th triplets, 4 = 16ths) for a wobble bass
  bass(n, t, dur, vol, dirt, wob = 0) {
    if (vol <= 0.0005 || !this.v) return;
    const B = this.v.bass;
    for (const [o, mul] of B.o) if (mul) o.frequency.setValueAtTime(mtof(n) * mul, t);
    B.f.frequency.cancelScheduledValues(t);
    if (wob && B.lfo) {
      B.lfo.frequency.setValueAtTime(this.song.bpm / 60 * wob, t);
      B.lfoGain.gain.setValueAtTime(350 + 900 * dirt, t);
      B.f.frequency.setValueAtTime(420 + 500 * dirt, t);
    } else {
      B.f.frequency.setValueAtTime(250 + 1600 * dirt, t);
      B.f.frequency.exponentialRampToValueAtTime(160 + 300 * dirt, t + Math.min(dur, 0.25));
    }
    B.g.gain.cancelScheduledValues(t);
    B.g.gain.setValueAtTime(0.0001, t);
    B.g.gain.exponentialRampToValueAtTime(vol, t + 0.006);
    B.g.gain.setValueAtTime(vol, t + dur * 0.8);
    B.g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.05);
  }

  // the lead: two detuned saws, distorted like a guitar, sliding into each note, vibrato swelling
  // in on held ones, into the delay and reverb
  lead(n, t, dur, vol) {
    if (!this.v) return;
    const L = this.v.lead, f = mtof(n);
    for (const o of L.o) if (o.frequency) { o.frequency.cancelScheduledValues(t); o.frequency.setTargetAtTime(f, t, L.glide); }
    L.depth.gain.cancelScheduledValues(t);
    L.depth.gain.setValueAtTime(0, t);
    L.depth.gain.linearRampToValueAtTime(L.vib, t + Math.min(0.5, dur));
    L.g.gain.cancelScheduledValues(t);
    L.g.gain.setTargetAtTime(vol, t, L.attack);
    L.g.gain.setTargetAtTime(0.0001, t + dur, 0.05);
  }

  // A hit of filtered noise. Each kind of hit keeps a few long-lived lanes (one looping noise source,
  // its filter, its gain); a hit takes a lane that is free at `t` and shapes its gain, so a hat costs a
  // few automation events instead of three new audio nodes. A lane still ringing is skipped, so hits
  // that overlap (a clap's four, a crash's tail) each get their own.
  noiseHit(t, type, freq, q, dur, vol, rev = 0) {
    const c = this.ctx, key = `${type}|${freq}|${q}|${rev}`, lanes = (this.lanes ||= new Map()).get(key) || [];
    this.lanes.set(key, lanes);
    let lane = lanes.find((l) => l.until <= t);
    if (!lane) {
      const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
      s.buffer = this.noise; s.loop = true;
      f.type = type; f.frequency.value = freq; f.Q.value = q;
      g.gain.value = 0;
      s.connect(f).connect(g).connect(this.drumBus);
      if (rev) { const r = c.createGain(); r.gain.value = rev; g.connect(r).connect(this.rev); }
      s.start(c.currentTime, Math.random() * 0.5);
      lanes.push(lane = { g, until: 0 });
    }
    lane.until = t + dur + 0.02;
    if (rev) { this.hall.till = Math.max(this.hall.till, lane.until + HALL); this.rooms(); }
    this.env(lane.g, t, 0.002, vol, 0.002, t + dur);
    lane.g.gain.setValueAtTime(0, t + dur + 0.01);
  }

  kick(t, vol) {
    if (vol <= 0.0005) return;
    const c = this.ctx, o = c.createOscillator(), g = c.createGain();
    o.frequency.setValueAtTime(150, t);
    o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
    this.env(g, t, 0.002, vol, 0.03, t + 0.38);
    o.connect(g).connect(this.drumBus);
    o.start(t); o.stop(t + 0.4);
    this.noiseHit(t, 'highpass', 3000, 0.7, 0.012, vol * 0.25);
  }

  snare(t, vol, dark = false) {
    if (vol <= 0.0005) return;
    this.noiseHit(t, 'bandpass', dark ? 800 : 1900, 0.8, dark ? 0.32 : 0.2, vol, dark ? 0.45 : 0.25);
    const c = this.ctx, o = c.createOscillator(), g = c.createGain();
    o.type = 'triangle';
    o.frequency.setValueAtTime(210, t);
    o.frequency.exponentialRampToValueAtTime(150, t + 0.08);
    this.env(g, t, 0.002, vol * 0.6, 0.01, t + 0.1);
    o.connect(g).connect(this.drumBus);
    o.start(t); o.stop(t + 0.12);
  }





  // a heart, or a bow dragged over a string as thick as an arm: the Stillclaw's
  thud(t, vol, f) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain();
    o.type = 'triangle';   // (its overtones, 170 Hz and up, are what a phone plays of it)
    o.frequency.setValueAtTime(f * 2.4, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.06);
    this.env(g, t, 0.006, vol, 0.03, t + 0.3);
    o.connect(g).connect(this.drumBus); o.start(t); o.stop(t + 0.32);
    this.noiseHit(t, 'bandpass', 520, 1.2, 0.08, vol * 0.6);
  }
  // note `n` sliding to `to` over `dur` s: two strings a little out with each other and a third an octave up, the bow catching on them
  bow(n, to, t, dur, vol, cutoff) {
    const c = this.ctx, f = c.createBiquadFilter(), g = c.createGain(), rub = c.createOscillator(), much = c.createGain(), end = t + dur;
    f.type = 'lowpass'; f.frequency.setValueAtTime(cutoff * 0.6, t); f.frequency.linearRampToValueAtTime(cutoff, t + dur * 0.6); f.frequency.linearRampToValueAtTime(cutoff * 0.5, end); f.Q.value = 2;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + dur * 0.55); g.gain.linearRampToValueAtTime(0, end);
    rub.frequency.setValueAtTime(5, t); rub.frequency.linearRampToValueAtTime(8.5, end); much.gain.value = cutoff * 0.22; rub.connect(much).connect(f.frequency); rub.start(t); rub.stop(end);
    for (const off of [-13, 16, 1206]) {
      const o = c.createOscillator();
      o.type = 'sawtooth'; o.detune.value = off; o.frequency.setValueAtTime(mtof(n), t); o.frequency.setValueAtTime(mtof(n), t + dur * 0.35); o.frequency.exponentialRampToValueAtTime(mtof(to), t + dur * 0.8);
      o.connect(f); o.start(t); o.stop(end);
    }
    f.connect(g); g.connect(this.bus); g.connect(this.rev);
  }

  // a deep tom: a tuned skin falling in pitch, with a soft thud of noise
  tom(t, f, vol) {
    if (vol <= 0.0005) return;
    const c = this.ctx, o = c.createOscillator(), g = c.createGain();
    o.frequency.setValueAtTime(f, t);
    o.frequency.exponentialRampToValueAtTime(f * 0.6, t + 0.35);
    this.env(g, t, 0.003, vol, 0.02, t + 0.5);
    o.connect(g).connect(this.drumBus);
    const r = c.createGain(); r.gain.value = 0.3; g.connect(r).connect(this.rev);
    o.start(t); o.stop(t + 0.55);
    this.noiseHit(t, 'lowpass', 600, 0.7, 0.08, vol * 0.4);
  }

  clap(t, vol) {
    if (vol <= 0.0005) return;
    for (let k = 0; k < 3; k++) this.noiseHit(t + k * 0.011, 'bandpass', 1300, 1.1, 0.03, vol * 0.7);
    this.noiseHit(t + 0.033, 'bandpass', 1200, 0.9, 0.22, vol, 0.35);
  }

  // a noise riser: white noise sweeping up and swelling over `dur`, into the next phrase
  riser(t, dur, vol) {
    const c = this.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noise; s.loop = true;
    f.type = 'bandpass'; f.Q.value = 2;
    f.frequency.setValueAtTime(300, t);
    f.frequency.exponentialRampToValueAtTime(9000, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + dur);
    g.gain.linearRampToValueAtTime(0, t + dur + 0.05);
    s.connect(f).connect(g).connect(this.drumBus);
    g.connect(this.rev);
    s.start(t); s.stop(t + dur + 0.1);
  }

  // a downlifter on the drop: a sub boom sliding down under a falling sweep
  drop(t, vol) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain();
    o.frequency.setValueAtTime(110, t);
    o.frequency.exponentialRampToValueAtTime(32, t + 1.1);
    this.env(g, t, 0.005, vol * 2, 0.1, t + 1.2);
    o.connect(g).connect(this.drumBus);
    o.start(t); o.stop(t + 1.25);
    const s = c.createBufferSource(), f = c.createBiquadFilter(), ng = c.createGain();
    s.buffer = this.noise; s.loop = true;
    f.type = 'lowpass'; f.frequency.setValueAtTime(8000, t); f.frequency.exponentialRampToValueAtTime(200, t + 1.2);
    this.env(ng, t, 0.005, vol * 0.6, 0.05, t + 1.2);
    s.connect(f).connect(ng).connect(this.drumBus); ng.connect(this.rev);
    s.start(t); s.stop(t + 1.25);
  }

  hat(t, vol, open) { if (vol > 0.0005) this.noiseHit(t, 'highpass', 7500, 0.8, open ? 0.25 : 0.04, vol); }
  crash(t, vol) { if (vol > 0.0005) this.noiseHit(t, 'highpass', 4200, 0.5, 1.8, vol, 0.5); }
}
