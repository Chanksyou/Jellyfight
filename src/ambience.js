// Room tone: the sound an act's room makes by itself, under the music. One quiet bed per act
// (a few looping layers: a fridge hum, the city far below, tile-room air, a humidifier's hiss),
// and a few one-shots on a slow random timer, placed in the room near the thing that makes them
// (a wall clock's tick, a wind chime, a drip) and faded by how far the jelly is from it.
//
// The continuous layers are synthesized. Recorded details play between them (the beds are filtered noise
// and sines), and a muted or not-yet-unlocked page makes no sound at all. It plays through the
// same master as the effects, so the Sound setting is its volume. Act 4's Encore plays only its
// own recording, so the room goes silent there.
//
// To change what an act sounds like, edit BEDS (looping layers) or ONCE (one-shots) below.
// Levels and fades are in content/look.css, `--ambience-*`. Stories: sound/ambience-*.
import { LOOK } from './look.js';
import { sfx } from './sfx.js';

// ---- the beds -------------------------------------------------------------------------------
// What glides over a tenth of a second or more is worked out 350 times a second and not 48,000: most of what a bed costs a phone, for the same sound
const glides = (...params) => { for (const p of params) if (p) p.automationRate = 'k-rate'; };

// A layer builds its nodes into `out` and returns { stop(at), gain? }. `n` is the shared noise.
// air(): noise through a filter, its level breathing slowly (lfo: Hz, depth 0..1 of its level).
// An oscillator on a gain takes four times the work of the noise it swells, so a slow swell is set by hand: whoever listens for the layer calls its `breathe`,
// ten times a second, which up to SLOW Hz is, smoothed, the same swell
const SLOW = 0.9;
const byHand = (c, param, level, hz, depth) => { const from = c.currentTime; return (t) => param.setTargetAtTime(level * (1 + depth * Math.sin(6.2832 * hz * (t - from))), t, 0.1); };
const air = (type, freq, q, level, lfo = 0, depth = 0) => (c, out, n) => {
  const src = c.createBufferSource(); src.buffer = n; src.loop = true;
  src.loopStart = 0; src.loopEnd = n.duration; src.playbackRate.value = 1;
  const f = c.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
  const g = c.createGain(); g.gain.value = level;
  src.connect(f).connect(g).connect(out);
  const stops = [src];
  const breathe = lfo && lfo <= SLOW ? byHand(c, g.gain, level, lfo, depth) : null;
  if (lfo) glides(g.gain);
  if (lfo && !breathe) {
    const o = c.createOscillator(), d = c.createGain();
    o.frequency.value = lfo; d.gain.value = level * depth;
    o.connect(d).connect(g.gain); stops.push(o); o.start();
  }
  src.start(0, Math.random() * (n.duration - 0.1));
  return { stop: (at) => stops.forEach((s) => s.stop(at)), gain: g.gain, level, listen: breathe && ((p, t) => breathe(t)), breathe };
};
// hum(): sines at a base pitch and its harmonics, each a little quieter than the one below
const hum = (base, level, harmonics = [1, 2, 3], wobble = 0.05) => (c, out) => {
  const g = c.createGain(); g.gain.value = level; g.connect(out);
  const stops = [];
  harmonics.forEach((h, i) => {
    const o = c.createOscillator(); o.type = 'sine'; o.frequency.value = base * h;
    const hg = c.createGain(); hg.gain.value = 1 / (1 + i * 1.6);
    o.connect(hg).connect(g); o.start(); stops.push(o);
  });
  glides(g.gain);
  const wander = wobble ? byHand(c, g.gain, level, 0.11, wobble) : null, layer = { stop: (at) => stops.forEach((s) => s.stop(at)), gain: g.gain, level, busy: 0 };   // the motor's load wandering a little (busy: till when something else has its gain)
  if (wander) layer.breathe = (t) => { if (t >= layer.busy) wander(t); };
  return layer;
};

// A point appliance or a span of window glass. Pan towards the nearest part of a wide source.
// Keep the original modulation on the layer and smooth only the listener's contribution.
const placed = (make, x, z, reach, halfWidth = 0, behindDoor = null, drive = null) => (c, out, n) => {
  const gain = c.createGain(), pan = c.createStereoPanner?.(), filter = c.createBiquadFilter();
  filter.type = 'lowpass'; filter.Q.value = -3; filter.frequency.value = 8000;
  glides(gain.gain, pan?.pan, filter.frequency);
  gain.connect(filter);
  if (pan) filter.connect(pan).connect(out);
  else filter.connect(out);
  const layer = make(c, gain, n);
  layer.listen = (p, t, powered) => {
    layer.breathe?.(t);
    const dx = x - p.x, side = Math.sign(dx) * Math.max(0, Math.abs(dx) - halfWidth), dz = z - p.z;
    const distance = Math.hypot(side, dz), near = 1 / (1 + (distance / reach) ** 2);
    // Across a doorway the room falls away. Smooth both changes so crossing the threshold never clicks.
    const muffled = behindDoor?.(p);
    const level = drive ? powered?.[drive] ?? 1 : 1;
    gain.gain.setTargetAtTime(level * (0.52 + 0.72 * near) * (muffled ? 0.62 : 1), t, 0.12);
    filter.frequency.setTargetAtTime(muffled ? 650 : 1050 + 6950 * near, t, 0.16);
    const right = (side * p.rx + dz * p.rz) / Math.max(distance, 0.65);
    pan?.pan.setTargetAtTime(right * (halfWidth ? 0.28 : 0.56), t, 0.12);
  };
  return layer;
};

// Beyond the living room's back wall, or outside the bathroom in the tiled hall.
const inHall = (p) => p.z > 4.85;
const FRIDGE = placed(hum(54, 0.05, [1, 2, 3, 5], 0.12), 4.8, 2.2, 2.4, 0, inHall);
const CITY = air('lowpass', 420, 0.4, 0.08, 0.07, 0.35);
const windows = (sound) => placed(sound, 2.45, 0.15, 3.2, 2.15, inHall);
const TRAFFIC = windows(air('bandpass', 1500, 0.5, 0.012, 0.043, 0.5));
// Acts 1 and 4 share a room. The rain stays at the glass in act 1.
const LIVING_ROOM = [FRIDGE, CITY, TRAFFIC];
const RAIN = [windows(air('bandpass', 3200, 0.35, 0.03, 0.06, 0.3)), air('lowpass', 900, 0.5, 0.035, 0.03, 0.25)];
// The test jungle (jungle.js) is no room: its sounds follow what lives there. `hears` is what the stage says reaches the jelly:
// { water 0..1 and side -1..1 (the river), calm 0..1 (0: a bug has frightened everything close by), gust 0..1 (the wind there: jungle-wind.js), rain 0..1 (a shower: jungle-rain.js) }; the bog's (mire.js) says more.
// how loud, from what it hears and the audio clock; side: where from, -1..1 (its second argument is the listener, whose rx, rz point to the right)
const heard = (make, how, side = (h) => h.side) => (c, out, n) => {
  const gain = c.createGain(), pan = c.createStereoPanner?.();
  gain.gain.value = 0; glides(gain.gain, pan?.pan);
  if (pan) gain.connect(pan).connect(out); else gain.connect(out);
  const layer = make(c, gain, n);
  layer.listen = (p, t, powered, hears) => { layer.breathe?.(t); gain.gain.setTargetAtTime(hears ? how(hears, t) : 0, t, 0.35); pan?.pan.setTargetAtTime((hears ? side(hears, p) * 0.6 : 0) || 0, t, 0.3); };
  layer.unplug = () => (pan || gain).disconnect();
  return layer;
};
// Out of doors most of it is out of hearing most of the time, so a layer is only there while it can be heard: built when `loud` first gives it something, put away 3 s after it last did (and unplugged: what mixes several voices works on after they end)
const asNeeded = (make, loud) => (c, out, n) => {
  let L = null, last = 0;
  return {
    stop: (at) => L?.stop(at),
    listen(p, t, powered, h) { if (h && loud(h, t) > 0.001) { L ||= make(c, out, n); last = t; } else if (L && t > last + 3) { L.stop(t); L.unplug?.(); L = null; } L?.listen(p, t, powered, h); },
  };
};
const near = (make, how, side) => asNeeded(heard(make, how, side), how);
// insects: two high notes trembling fast, swelling and sinking slowly
const crickets = (pitch, shake, swell, level) => (c, out) => {
  const o = c.createOscillator(), am = c.createGain(), slow = c.createGain(), a = c.createOscillator(), ad = c.createGain();
  o.frequency.value = pitch; am.gain.value = 0.5; ad.gain.value = 0.5; a.frequency.value = shake; slow.gain.value = level * 0.55; glides(slow.gain);
  a.connect(ad).connect(am.gain); o.connect(am).connect(slow).connect(out);
  for (const s of [o, a]) s.start();
  return { stop: (at) => [o, a].forEach((s) => s.stop(at)), gain: slow.gain, level, breathe: byHand(c, slow.gain, level * 0.55, swell, 0.45 / 0.55) };
};
const RIVER = [near(air('lowpass', 700, 0.6, 0.16, 0.31, 0.2), (h) => h.water), near(air('bandpass', 1500, 0.9, 0.12, 1.7, 0.35), (h) => h.water * h.water)];   // its body, and its chatter close by
const sings = (h, kind) => 1 - (h?.still?.[kind] ?? 0);   // in the last minute they stop, one kind at a time (jungle-last.js)
const JUNGLE = [
  heard(air('lowpass', 520, 0.4, 0.06, 0.09, 0.5), (h) => 0.82 + 0.9 * h.gust, () => 0),   // wind in the canopy, swelling as a gust goes by (1 at its usual 0.2)
  ...RIVER,
  near(air('bandpass', 2600, 0.35, 0.05, 0.23, 0.2), (h) => h.rain, () => 0), near(air('lowpass', 900, 0.5, 0.05, 0.11, 0.2), (h) => h.rain, () => 0),   // a shower: its patter on the leaves, and its body
  near(crickets(4180, 23, 0.13, 0.007), (h) => h.calm * sings(h, 'high')), near(crickets(3370, 14, 0.071, 0.006), (h) => h.calm * sings(h, 'low')),
];
// The bog the jungle's river runs down into (mire.js): wide, still, wet and nearly empty, with something huge asleep in the middle of it.
// Its `hears`: water, side, calm as the jungle's, and sour + sourSide + gas (the nearest Sourpool), wade, and her: her, herSide, breath, and deep + sigh (a deep breath, and its passing).
//
// toads far off: each trills in turns (every: s from one to the next; from: where in it they start) and rests between, over where (x, z) points
const toads = (pitch, shake, level, every, from, x, z) => near(crickets(pitch, shake, 0.11, level), (h, t) => h.calm * Math.sqrt(Math.max(0, Math.sin((t / every + from) * Math.PI * 2) - 0.2)), (h, p) => p.rx * x + p.rz * z);
// The Underbell asleep: air drawn into her, thin, and let go, low and full, over a note more felt than heard (its octaves are for a phone's
// speaker, which has nothing that low).
const UNDERBELL = (c, out, n) => {
  const pan = c.createStereoPanner?.(), to = pan || out, stops = [], part = () => { const g = c.createGain(); g.gain.value = 0; g.connect(to); return g; };
  pan?.connect(out);
  const osc = (type, f, k, into) => { const o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.value = f; g.gain.value = k; o.connect(g).connect(into); o.start(); stops.push(o); return o; };
  const filter = (type, f, q, into) => { const b = c.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; b.connect(into); return b; };
  const wind = part(), lips = filter('bandpass', 230, 0.8, wind), body = part();
  const src = c.createBufferSource(); src.buffer = n; src.loop = true; src.connect(lips); src.start(0, 1.3); stops.push(src);
  glides(wind.gain, lips.frequency, body.gain, pan?.pan);
  osc('sine', 44, 1, body); osc('sine', 88, 0.5, body); osc('sine', 176, 0.16, body);
  return {
    stop: (at) => stops.forEach((s) => s.stop(at)),
    listen(p, t, powered, h) {
      if (!h) return;
      const set = (param, v) => param.setTargetAtTime(v, t, 0.35), into = Math.max(0, -h.breath), go = Math.max(0, h.breath), near = Math.max(0.1 + 0.9 * h.her, 0.75 * h.deep, 0.8 * h.sigh);
      set(wind.gain, near * (0.1 * into + 0.16 * go));
      set(lips.frequency, 200 + 90 * into - 40 * go);
      set(body.gain, near * (0.008 + 0.02 * go));
      if (pan) set(pan.pan, h.herSide * 0.5);
    },
  };
};
const MIRE = [
  air('bandpass', 170, 0.5, 0.06, 0.043, 0.5),                                                                // open air: lower and thinner than the canopy's, with the very bottom left to her
  ...RIVER,
  near(air('bandpass', 560, 1, 0.08, 0.83, 0.9), (h) => h.wade, () => -0.4), near(air('bandpass', 840, 1, 0.09, 0.53, 0.9), (h) => h.wade, () => 0.4),   // water lapping round the jelly, one side and the other and never in time
  near(air('bandpass', 5600, 0.8, 0.12, 0.7, 0.2), (h) => Math.max(0, h.sour * 2 - 1) ** 2 * (0.4 + 0.6 * h.gas), (h) => h.sourSide),   // sour water fizzing, only from very near
  near(air('bandpass', 420, 0.5, 0.2, 0.21, 0.3), (h) => h.sigh * h.sigh, () => 0), near(air('bandpass', 3400, 0.5, 0.035, 0.6, 0.5), (h) => h.sigh, () => 0),   // her deep breath going by: the push of it, and the reeds
  toads(1390, 29, 0.012, 27, 0, -1, 0.2), toads(1455, 27, 0.008, 27, 0.03, -1, -0.1), toads(1120, 33, 0.012, 31, 0.5, 0.8, 0.6), toads(1620, 24, 0.008, 43, 0.3, 0.2, -1),
  UNDERBELL,
];
// The shore the bog runs out into (shore.js): wide and cold, and alive all the way out. The frogs stop; then there is the wind, a sea a long way off that breathes, water lapping close by, salt
// ticking, crickets, and (ONCE.shore) what goes about in the dark near and far. It is made for a phone's speaker under the music: what tells one thing from another lies between 1 and 8 kHz, where
// the music leaves room, and all of it moves, for what moves is heard through what does not.
// Its `hears`, 0..1 but the sides: bog + bogSide (what is left of the bog, behind you), calm, gust; tree and tower, each with its side (how near the dead trees
// and the salt towers stand); her, herSide, breath (the sleeper under the hill, 1 breathing in); lap + lapSide (water standing close by); and what wakes:
// awake (this spot), woke (the whole shore), water + side (a river that has come), rush + rushSide (one on its way, where it has got to), held (the breath held before it).
// And how far in the jelly is, each with its side: spring (one of those that never slept), and the four places: pools, reef, crystals, bones (its dunes)
// And from its own sound (shore-sound.js `mood`): wide (1 with no bug about, less the closer they come: what is far draws in), hush (1 while something great goes over: all that is small holds still)
const still = (h) => 1 - 0.94 * h.held, wide = (h) => 0.55 + 0.45 * (h.wide ?? 1), small = (h) => 1 - (h.hush ?? 0), nth = (i) => { const v = Math.sin(i * 127.1 + 3.7) * 43758.5; return v - Math.floor(v); };
// the bog's own toads, over one's shoulder. Each falls silent in its turn on the way out (leaves: with how much of the bog still round); talk: how little it rests
const lastToads = (pitch, shake, level, from, leaves, talk) => near(crickets(pitch, shake, 0.11, level), (h, t) => h.calm * small(h) * still(h) * Math.min(1, Math.max(0, (h.bog - leaves) * 5)) * Math.sqrt(Math.min(1, Math.max(0, talk + Math.sin((t / 19 + from) * Math.PI * 2)))), (h) => h.bogSide);
// seven seconds of air, another in each ear, and white: the noise the rooms share has next to nothing over 2 kHz. Worked out once
let AIR = null;
const openAir = () => { if (AIR) return AIR; const R = 32000; AIR = new AudioBuffer({ numberOfChannels: 2, length: R * 7, sampleRate: R }); for (const k of [0, 1]) { const d = AIR.getChannelData(k); for (let i = 0; i < d.length; i++) d[i] = rnd() * 2 - 1; } return AIR; };
// a way out of a voice that is silent most of the time: unplugged from `out`, where all its parts cost nothing, but while `loud` gives it something and 4 s after
const rarely = (w, out) => {
  const end = w.p || w.g; let on = false, last = 0; end.disconnect();
  w.loud = (v, t, k) => { if (v > 1e-4) { last = t; if (!on) { on = true; end.connect(out); } } else if (on && t > last + 4) { on = false; end.disconnect(); } w.g.gain.setTargetAtTime(v, t, k); };
  return w;
};
// one voice of it, and ways out of that: each a filter, a level and a side of its own (k-rate: what glides over half a second is worked out again 350 times a second and not 48,000, which is most of what all this costs)
const stream = (c, out) => {
  const s = c.createBufferSource(); s.buffer = openAir(); s.loop = true; s.start(0, rnd() * 6);
  return { stop: (at) => s.stop(at), way(type, hz, q) { const f = c.createBiquadFilter(), g = c.createGain(), p = c.createStereoPanner?.(); f.type = type; glides(f.frequency, g.gain, p?.pan); f.frequency.value = hz; f.Q.value = q; g.gain.value = 0; s.connect(f).connect(g); if (p) g.connect(p).connect(out); else g.connect(out); return { f, g, p }; } };
};
// the wind: the far one, that swells and dies; and over the ground the one that is seen (`gust`), a rush with the salt it carries hissing in it. Now and then as it swells it finds a note: hollow in
// a dead tree, glassy in a salt tower, from where they stand. Where the river has been it is lower and softer
const NOTES = [[233, 262, 311], [698, 784, 932]], swells = (h, t) => Math.min(1, 0.5 + 0.34 * Math.sin(t * 0.41) + 0.2 * Math.sin(t * 0.153 + 2) + 0.5 * h.gust);
const SALT_WIND = (c, out) => {
  const src = stream(c, out), flat = src.way('bandpass', 700, 0.7), rush = src.way('bandpass', 1700, 0.8), salt = src.way('bandpass', 5200, 0.9), ring = [src.way('bandpass', 262, 38), src.way('bandpass', 784, 55)].map((w) => rarely(w, out)); let turn = -1, which = -1;
  return {
    stop: src.stop,
    listen(p, t, powered, h) {
      if (!h) return;
      const set = (param, v, k = 0.5) => param.setTargetAtTime(v, t, k), swell = swells(h, t), open = (1 - 0.35 * h.bog) * (1 - Math.max(0.65 * h.crystals, 0.4 * h.pools, 0.25 * h.reef)) * still(h), g = h.gust;   // (down in the crater it goes by overhead)
      set(flat.g.gain, open * wide(h) * (0.12 + 0.88 * swell * swell) * (0.03 - 0.004 * h.awake)); set(flat.f.frequency, (900 - 350 * h.awake) * (0.7 + 0.5 * swell));
      set(rush.g.gain, open * (0.06 + 0.94 * g * g) * 0.032, g > 0.5 ? 0.25 : 0.7); set(rush.f.frequency, (1150 + 1100 * g) * (1 - 0.25 * h.awake), 0.4);
      set(salt.g.gain, open * (0.05 + 0.95 * g ** 3) * (0.017 - 0.004 * h.awake), g > 0.5 ? 0.35 : 0.9); set(salt.f.frequency, 4300 + 1800 * g);
      if (flat.p) { set(flat.p.pan, 0.5 * Math.sin(t * 0.09)); set(rush.p.pan, 0.45 * Math.sin(t * 0.31 + 1)); set(salt.p.pan, 0.55 * Math.sin(t * 0.31 + 0.4)); }
      // (a note lasts one turn of 7 s, from nothing to nothing; about one turn in three has one)
      const now = Math.floor(t / 7), u = t / 7 - now;
      if (now !== turn) { turn = now; const r = nth(now); which = r < 0.19 ? 0 : r < 0.36 ? 1 : -1; if (which >= 0) ring[which].f.frequency.setValueAtTime(NOTES[which][Math.floor(nth(now + 0.5) * 3)], t); }
      for (let i = 0; i < 2; i++) { const near = i ? h.tower : h.tree, side = i ? h.towerSide : h.treeSide; ring[i].loud(i === which ? open * near * swell * Math.sin(Math.PI * u) ** 2 * (i ? 0.24 : 0.13) : 0, t, 0.4); if (ring[i].p) set(ring[i].p.pan, side * 0.7); }
    },
  };
};
// the sea the shore was, out beyond where the bog is not: one wave after another, 9 to 15 s from one to the next and no two as high. Each gathers, goes over, and draws back hissing
const wave = (t, every, from) => { const u = t / every + from, i = Math.floor(u), at = u - i + 0.16 * (nth(i + from * 7) - 0.5), high = 0.45 + 0.55 * nth(i * 3 + from), up = Math.min(1, Math.max(0, at / 0.42)); return { gather: high * up * up * (3 - 2 * up) * Math.min(1, Math.max(0, (0.72 - at) / 0.26)), wash: high * Math.min(1, Math.max(0, (at - 0.36) / 0.12)) * Math.max(0, 1 - (at - 0.36) / 0.56) ** 2 }; };
const SURF = (c, out) => {
  const src = stream(c, out), ways = [[11.3, 0.2, 0.25], [14.9, 0.65, -0.3]].map(([every, from, off]) => ({ every, from, off, low: src.way('bandpass', 520, 0.8), top: rarely(src.way('bandpass', 2400, 0.6), out) }));
  return {
    stop: src.stop,
    listen(p, t, powered, h) {
      if (!h) return;
      const on = still(h) * wide(h) * (1 - 0.25 * h.bog) * (1 - 0.5 * h.crystals), set = (param, v, k = 0.5) => param.setTargetAtTime(v, t, k);
      for (const w of ways) { const { gather, wash } = wave(t, w.every, w.from); set(w.low.g.gain, on * (0.1 + 0.9 * gather) * 0.036); set(w.low.f.frequency, 430 + 520 * gather); w.top.loud(on * wash * 0.026, t, 0.3); set(w.top.f.frequency, 3300 - 1500 * wash, 0.6); if (w.low.p) { set(w.low.p.pan, w.off - 0.4 * h.bogSide); set(w.top.p.pan, w.off * 1.4 - 0.4 * h.bogSide); } }
    },
  };
};
// The places. All that has a note here has it out of one scale, the wind's too: B flat, C, E flat, F, G, and round again
export const SCALE = [466, 523, 622, 698, 784, 932, 1047, 1245, 1397, 1568];
// Some seconds of small things, worked out once, when the bed is made and not in play (it takes a frame or more): `fill(d, R)` puts them in, d the two ears, R samples a second. However many there are they cost one voice. The end runs over into the start, and it is
// played now a little faster, now slower (drift), so that it never comes round the same
const worked = (secs, fill, f0, level, how, side, drift = 0.12, R = 24000) => {
  let b = null; const ready = () => { if (!b) { b = new AudioBuffer({ numberOfChannels: 2, length: Math.round(R * secs), sampleRate: R }); fill([b.getChannelData(0), b.getChannelData(1)], R); } };
  const layer = near((c, to) => {
    const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = b; s.loop = true; f.type = 'lowpass'; f.frequency.value = f0; f.Q.value = -3; g.gain.value = level;
    s.connect(f).connect(g).connect(to); s.start(0, rnd() * (secs - 0.1));
    return { stop: (at) => s.stop(at), breathe: drift ? byHand(c, s.playbackRate, 1, 0.07, drift) : null };
  }, how, side);
  return (c, out, n) => { ready(); return layer(c, out, n); };
};
// one ringing thing in it: from sample `at`, `hz` bending up by `bend`, dying in `l` samples; p: which ear, 0..1
const struck = ([a, b], R, at, hz, l, k, bend, p, soft = 20) => { const m = Math.floor(l * 5), fade = Math.exp(-1 / l), w = 6.2832 * hz / R; for (let j = 0; j < m; j++, k *= fade) { const v = k * Math.min(1, j / soft) * Math.sin(w * j * (1 + bend * j / m)), i = (at + j) % a.length; a[i] += v * (1 - p) * 1.4; b[i] += v * p * 1.4; } };
// `each` a second, of lo to hi Hz, ringing about `long` s and bending up by `bend`, few of them loud
const grains = (each, lo, hi, long, bend, f0, level, how, side) => worked(6, (d, R) => { for (let i = 0; i < each * 6; i++) { const hz = lo * (hi / lo) ** rnd(); struck(d, R, Math.floor(rnd() * d[0].length), hz, long * (0.5 + rnd()) * Math.sqrt(lo / hz) * R, 0.1 + 0.9 * rnd() ** 3, bend, 0.3 + 0.4 * rnd()); } }, f0, level, how, side);
// small water at an edge: every second or so a little wave leans on the salt, runs up it with a lisp, and lets a few round drops go
const LAPS = (d, R) => {
  for (let t = 0.2; t < 10.6; t += 0.55 + 1.1 * rnd()) {
    const p = 0.15 + 0.7 * rnd(), big = 0.35 + 0.65 * rnd(), rise = 0.09 + 0.1 * rnd(), l = Math.floor((rise + 0.42) * R), at = Math.floor(t * R); let lo = 0, hi = 0;
    for (let j = 0; j < l; j++) { const u = j / R, e = u < rise ? (u / rise) ** 2 : Math.exp(-(u - rise) / 0.11), f = 0.09 + 0.2 * e, x = rnd() * 2 - 1; hi += (x - hi) * f; lo += (hi - lo) * 0.12; const v = (hi - lo) * e * big * 1.1, i = (at + j) % d[0].length; d[0][i] += v * (1 - p) * 1.4; d[1][i] += v * p * 1.4; }
    for (let i = 0, k = 2 + Math.floor(5 * rnd() * big); i < k; i++) struck(d, R, at + Math.floor((rise * 0.6 + 0.4 * rnd()) * R), 560 + 900 * rnd(), (0.008 + 0.012 * rnd()) * R, 0.5 * big * (0.4 + 0.6 * rnd()), 0.5, Math.min(1, Math.max(0, p + 0.3 * (rnd() - 0.5))));
  }
};
// the salt drying: single dry ticks high up, all round, and now and then two or three together
const TICKING = (d, R) => { for (let i = 0; i < 70; i++) { const at = Math.floor(rnd() * d[0].length), p = rnd(), hz = 2600 + 4600 * rnd(); for (let j = 0, k = rnd() < 0.2 ? 3 : 1; j < k; j++) struck(d, R, at + Math.floor(j * R * (0.02 + 0.05 * rnd())), hz * (0.9 + 0.2 * rnd()), (0.0006 + 0.0012 * rnd()) * R, 0.45 + 0.35 * rnd(), 0, p, 3); } };
// a salt cricket: eight chirps, each three or four quick strokes, over and over; but it sings for a while and rests for a while, never twice as long, and stops with a bug by. (gap: s from chirp to chirp; own: its turn; x, z: which way it lies, so that it stays there as the camera turns)
const cricket = (hz, gap, own, level, x, z) => worked(8 * gap, (d, R) => { for (let i = 0; i < 8; i++) for (let q = 0, m = 3 + (i * 5 + own) % 2; q < m; q++) struck(d, R, Math.floor(((i + 0.03 * nth(i + own)) * gap + q * 0.027) * R), hz * (1 + 0.004 * q), 0.0042 * R, (0.5 + 0.17 * q) * (0.75 + 0.25 * nth(i * 3 + own)), 0, 0.5, 90); }, 7000, level,
  (h, t) => { const k = Math.sin(t * 0.61 + own) + Math.sin(t * 0.271 + own * 2.3) + 0.7 * Math.sin(t * 0.113 + own * 5) - 0.1; return (0.12 + 0.88 * h.calm) * (1 - 0.7 * h.bog) * (1 - 0.8 * h.crystals) * small(h) * still(h) * Math.min(1, Math.max(0, k * 2)); }, (h, p) => p.rx * x + p.rz * z, 0, 12000);
// where the water has a sound of its own, what any water has steps back
const plain = (h) => 1 - 0.7 * Math.max(h.pools, 0.6 * h.reef, h.crystals), alone = (h) => h.spring * plain(h) * still(h);
// Glass, down in the crater: long notes, each swelling and dying in a time of its own, so that no two chords are the same; and under them two so close that they turn slowly against each other
const GLASS = asNeeded((c, out) => {
  const v = [[0, 0, 0.0045], [0, 0, 0.0035], [11, 4, 0.005], [13.7, 6, 0.0036], [17.3, 8, 0.0028]].map(([turn, from, k], i) => { const o = c.createOscillator(), g = c.createGain(), p = c.createStereoPanner?.(); glides(o.frequency, g.gain, p?.pan); o.frequency.value = SCALE[from] + 0.31 * (i === 1); g.gain.value = 0; o.connect(g); if (p) { p.pan.value = [-0.4, 0.4, -0.6, 0.6, 0.1][i]; g.connect(p).connect(out); } else g.connect(out); o.start(); return { o, g, p, turn, from, k, now: -1 }; });
  return {
    stop: (at) => v.forEach((q) => q.o.stop(at)), unplug: () => v.forEach((q) => (q.p || q.g).disconnect()),
    listen(p, t, powered, h) {
      const on = h ? h.crystals * still(h) : 0;
      for (const q of v) {
        let k = 1;
        if (q.turn) { const u = t / q.turn, now = Math.floor(u); if (now !== q.now) { q.now = now; q.o.frequency.setValueAtTime(SCALE[Math.min(9, q.from - 2 + Math.floor(nth(now * 5 + q.from) * 5))], t); } k = Math.sin(Math.PI * (u - now)) ** 2; }
        q.g.gain.setTargetAtTime(on * q.k * k, t, 0.4);
      }
    },
  };
}, (h) => h.crystals);
// The dunes: loose sand hissing over the crests as the wind swells, and that wind in the ribs, hollow, its note rising with it (and an octave up, for a phone's speaker)
const DUNES = asNeeded((c, out, n) => {
  const s = c.createBufferSource(); s.buffer = n; s.loop = true; s.start(0, 2.1);
  const way = (type, hz, q) => { const f = c.createBiquadFilter(), g = c.createGain(), p = c.createStereoPanner?.(); glides(f.frequency, g.gain, p?.pan); f.type = type; f.frequency.value = hz; f.Q.value = q; g.gain.value = 0; s.connect(f).connect(g); if (p) g.connect(p).connect(out); else g.connect(out); return { f, g, p }; };
  const sand = way('bandpass', 4300, 0.6), ribs = [way('bandpass', 311, 24), way('bandpass', 622, 34)];
  return {
    stop: (at) => s.stop(at), unplug: () => [sand, ...ribs].forEach((r) => (r.p || r.g).disconnect()),
    listen(p, t, powered, h) {
      const on = h ? h.bones * still(h) : 0, up = h ? swells(h, t) : 0, set = (param, v, k = 0.5) => param.setTargetAtTime(v, t, k);
      set(sand.g.gain, on * (0.1 + 0.9 * up ** 3) * 0.95); set(sand.f.frequency, 3600 + 1500 * up); if (sand.p) set(sand.p.pan, 0.6 * Math.sin(t * 0.23));
      ribs.forEach((r, i) => { set(r.g.gain, on * up * up * [0.36, 0.5][i]); set(r.f.frequency, 311 * (1 + i) * (1 + 0.123 * up), 0.9); if (r.p) set(r.p.pan, h ? h.bonesSide * 0.5 : 0); });
    },
  };
}, (h) => h.bones);
const SHORE = [
  SALT_WIND,
  near(hum(43.65, 0.022, [1, 2.004, 4.01], 0), (h) => h.her * still(h) * (0.06 + 0.94 * (0.5 + 0.5 * h.breath) ** 1.6), (h) => h.herSide),   // the sleeper: more felt than heard (its octaves are for a phone's speaker)
  lastToads(1390, 29, 0.017, 0, 0.62, 0.2), lastToads(1120, 33, 0.018, 0.4, 0.36, 0.5), lastToads(1455, 27, 0.014, 0.75, 0.12, 1.3),
  SURF,
  worked(11, LAPS, 5200, 0.14, (h) => (0.18 + 0.82 * h.lap) * plain(h) * still(h) * (1 - 0.7 * h.bones), (h) => h.lapSide, 0.12, 16000),   // water, never far off, and loud beside it
  worked(9, TICKING, 9000, 0.13, (h) => (1 - 0.8 * h.awake) * (1 - h.bones) * (0.35 + 0.65 * h.gust) * small(h) * still(h), () => 0),
  cricket(3136, 0.47, 1, 0.11, -1.2, 0.3), cricket(3729, 0.61, 4, 0.09, 1.1, 0.7), cricket(2793, 0.74, 8, 0.07, 0.4, -1.2),   // (F, G and A flat, high up)
  ...RIVER,
  near(air('bandpass', 620, 0.4, 0.17, 0.071, 0.3), (h) => h.woke * still(h), () => 0),   // water everywhere, a long way off: more with every third that wakes
  near(air('lowpass', 460, 0.6, 0.26, 0.83, 0.18), (h) => h.rush, (h) => h.rushSide), near(air('bandpass', 1700, 0.5, 0.2, 2.1, 0.25), (h) => h.rush * h.rush, (h) => h.rushSide),   // a river let go, coming: its weight, and its foam
  grains(26, 420, 1300, 0.016, 0.5, 2200, 0.065, alone, (h) => h.springSide), near(hum(174.6, 0.0035, [1, 1.498, 2.996], 0.3), alone, () => 0),   // a spring: a trickle, round and slow, and something warm under it
  grains(70, 700, 2600, 0.009, 0.35, 5200, 0.085, (h) => h.pools * still(h), (h) => h.poolsSide), near(air('bandpass', 2300, 0.5, 0.1, 0.19, 0.25), (h) => h.pools * still(h), (h) => h.poolsSide),   // the stacked pools: water going over many small lips, and the air it takes with it
  grains(20, 1500, 5200, 0.0009, 0, 5200, 0.17, (h, t) => h.reef * still(h) * small(h) * (0.2 + 0.8 * h.calm) * (0.75 + 0.25 * Math.sin(t * 0.37)), (h) => h.reefSide * 0.5),   // a reef at night: hundreds of small claws and mouths (and fewer with a bug close by)
  GLASS, DUNES,
];
// The strand where it all runs out (coast.js): the sea, at last, and it is never still. What is heard is what is seen: each wave is loud when it breaks beside you, hisses as it runs
// up the sand, and draws back with the small stones. Its `hears`, 0..1 but the sides: sea (how near the open water is), surf + surfSide (a beach that waves break on, close by),
// crash, wash, back (a wave there breaking, running up, and going), drawn + surge (the long wave: the sea gone off, and coming in), water + side and fall + fallSide (the river, and where it comes over),
// lap + lapSide (still water close by), gust, calm, well + wellSide + breath (the Well, and the light going up it), dawn (how far it has come), the three high grounds (columns, comb, dune) and the four
// places (quills, flats, kelp, pools), each with its side.
const gone = (h) => 1 - 0.85 * h.drawn, inWell = (h) => h.well * (0.6 + 0.4 * h.dawn + 0.5 * h.breath);
// the wind off the sea, wide and soft; and as it swells it finds the high ground's own voice: the black columns hollow and low, the eaten rock many thin notes, close together
const SEA_WIND = (c, out, n) => {
  const src = c.createBufferSource(); src.buffer = n; src.loop = true; src.start(0, 1.1);
  const way = (q, hz = 900) => { const f = c.createBiquadFilter(), g = c.createGain(), p = c.createStereoPanner?.(); glides(f.frequency, g.gain, p?.pan); f.type = 'bandpass'; f.Q.value = q; f.frequency.value = hz; g.gain.value = 0; src.connect(f).connect(g); if (p) g.connect(p).connect(out); else g.connect(out); return { f, g, p }; };
  const flat = way(0.6), pipes = [175, 233, 262].map((hz) => rarely(way(30, hz), out)), cells = [932, 1047, 1397].map((hz) => rarely(way(48, hz), out));
  return {
    stop: (at) => src.stop(at),
    listen(p, t, powered, h) {
      if (!h) return;
      const set = (param, v, k = 0.5) => param.setTargetAtTime(v, t, k), swell = swells(h, t), high = Math.max(h.columns, h.comb, h.dune);
      set(flat.g.gain, (0.05 + 0.95 * swell * swell) * (0.075 + 0.075 * high)); set(flat.f.frequency, (560 + 420 * high) * (0.75 + 0.5 * swell)); if (flat.p) set(flat.p.pan, 0.45 * Math.sin(t * 0.08));
      pipes.forEach((r, i) => { r.loud(h.columns * swell * swell * Math.max(0, Math.sin(t * (0.31 + 0.07 * i) + i * 2.1)) * 0.5, t, 0.6); if (r.p) set(r.p.pan, h.columnsSide * 0.5 + 0.3 * (i - 1)); });
      cells.forEach((r, i) => { r.loud(h.comb * swell * swell * Math.max(0, Math.sin(t * (0.43 + 0.09 * i) + i * 1.7)) * 0.8, t, 0.4); set(r.f.frequency, [932, 1047, 1397][i] * (0.985 + 0.03 * swell), 0.8); if (r.p) set(r.p.pan, h.combSide * 0.5 + 0.35 * (i - 1)); });
    },
  };
};
// The Well: a breath that does not end, and in it a few long notes, each of which comes up out of nothing, holds, lets itself up one step, and is gone. More of them as the dawn comes
const WELL_SONG = asNeeded((c, out) => {
  const v = [[13, 0, 0.0065], [17.3, 2, 0.0055], [21.7, 4, 0.004], [11.9, 6, 0.003]].map(([turn, from, k], i) => { const o = c.createOscillator(), g = c.createGain(), p = c.createStereoPanner?.(); glides(o.frequency, g.gain, p?.pan); o.frequency.value = SCALE[from] / 2; g.gain.value = 0; o.connect(g); if (p) { p.pan.value = [-0.3, 0.3, -0.55, 0.55][i]; g.connect(p).connect(out); } else g.connect(out); o.start(); return { o, g, p, turn, from, k, now: -1 }; });
  return {
    stop: (at) => v.forEach((q) => q.o.stop(at)), unplug: () => v.forEach((q) => (q.p || q.g).disconnect()),
    listen(p, t, powered, h) {
      const on = h ? inWell(h) : 0;
      v.forEach((q, i) => {
        const u = t / q.turn, now = Math.floor(u), a = u - now, up = Math.min(8, q.from + Math.floor(nth(now * 7 + q.from) * 3));
        if (now !== q.now) { q.now = now; q.o.frequency.cancelScheduledValues(t); q.o.frequency.setValueAtTime(SCALE[up] / 2, t); q.o.frequency.setValueAtTime(SCALE[up] / 2, t + q.turn * Math.max(0, 0.55 - a)); q.o.frequency.exponentialRampToValueAtTime(SCALE[up + 1] / 2, t + q.turn * Math.max(0.05, 0.78 - a)); }
        q.g.gain.setTargetAtTime(on * q.k * Math.sin(Math.PI * a) ** 2 * (i < 2 ? 1 : Math.min(1, h ? 0.25 + h.dawn + h.breath : 0)), t, 0.4);
      });
    },
  };
}, (h) => h.well);
const COAST = [
  SEA_WIND,
  heard(air('lowpass', 210, 0.5, 0.2, 0.061, 0.3), (h) => (0.35 + 0.65 * h.sea) * (1 - 0.6 * h.surf) * gone(h), () => 0), heard(air('bandpass', 420, 0.5, 0.07, 0.083, 0.45), (h) => (0.25 + 0.75 * h.sea) * (1 - 0.6 * h.surf) * gone(h), (h) => h.surfSide * 0.5),   // all of it, a long way out: more felt than heard, and what of it a phone can play
  near(air('lowpass', 620, 0.7, 0.62), (h) => h.crash ** 1.5, (h) => h.surfSide), near(air('bandpass', 1500, 0.5, 0.3), (h) => h.crash * h.crash, (h) => h.surfSide),   // a wave falling: its weight, and its foam
  near(air('bandpass', 3100, 0.45, 0.2, 7.3, 0.12), (h) => h.wash, (h) => h.surfSide * 0.7), near(air('bandpass', 5400, 0.7, 0.13, 3.1, 0.25), (h) => h.back, (h) => h.surfSide * 0.6),       // running up the sand; and drawing back through it
  grains(34, 1500, 4800, 0.0014, 0, 5600, 0.1, (h) => h.back, (h) => h.surfSide * 0.8),                                                                                                      // with all the small stones and shells
  near(air('lowpass', 340, 0.6, 0.42, 0.9, 0.2), (h) => h.surge, (h) => h.surfSide), near(air('bandpass', 1900, 0.4, 0.26, 2.3, 0.2), (h) => h.surge * h.surge, (h) => h.surfSide),             // the long one, coming in
  ...RIVER, near(air('lowpass', 1000, 0.5, 0.17, 1.3, 0.12), (h) => h.fall, (h) => h.fallSide), near(air('bandpass', 2700, 0.5, 0.09, 2.7, 0.15), (h) => h.fall, (h) => h.fallSide),   // the river the shore let go; and where it comes down
  near(air('bandpass', 640, 1.1, 0.065, 0.31, 0.95), (h) => h.lap, (h) => h.lapSide), near(air('bandpass', 1150, 1.4, 0.05, 0.47, 0.95), (h) => h.lap * h.lap, (h) => h.lapSide * 0.4),        // still water turning over at an edge
  near(hum(58.27, 0.03, [1, 2.003, 3.01, 4.02], 0.35), (h) => inWell(h) * 0.9, (h) => h.wellSide), near(air('bandpass', 350, 1.4, 0.1, 0.09, 0.6), inWell, (h) => h.wellSide), WELL_SONG,
  near(hum(77.8, 0.02, [1, 2.01, 3.02, 5.03], 0.3), (h, t) => h.dune * Math.max(0, swells(h, t) - 0.55) * 2.2, (h) => h.duneSide * 0.5), near(air('bandpass', 4300, 0.6, 0.18), (h, t) => h.dune * swells(h, t) ** 3 * 0.8, (h, p) => h.duneSide * 0.6),   // a great dune, humming under its breath while the wind has hold of it, and the sand going over its crest
  grains(9, 1100, 3600, 0.0012, 0.3, 5200, 0.09, (h) => h.flats * (0.3 + 0.7 * h.calm), () => 0),                                                                                             // the flats, letting the water go: ticks, everywhere, very small
  grains(16, 1500, 5200, 0.0009, 0, 5200, 0.09, (h, t) => h.pools * (0.2 + 0.8 * h.calm) * (0.75 + 0.25 * Math.sin(t * 0.37)), (h) => h.poolsSide * 0.5),                                     // the reef: shells shutting, small claws
  grains(12, 240, 620, 0.03, 0.7, 1500, 0.07, (h) => h.kelp, (h) => h.kelpSide * 0.6),                                                                                                        // the kelp: water let in and out between the straps
];
export const BEDS = {
  jungle: JUNGLE, mire: MIRE, shore: SHORE, coast: COAST,
  1: [...LIVING_ROOM, ...RAIN],
  2: [air('bandpass', 700, 0.6, 0.05, 0.05, 0.3), placed(hum(120, 0.012, [1, 2], 0.2), 1.4, 5.6, 2, 0, (p) => p.x > 1.68), air('lowpass', 300, 0.5, 0.05, 0.03, 0.4)],
  3: [placed(air('bandpass', 5200, 0.7, 0.05, 0.14, 0.3), -1.28, 11.03, 2.6, 0, null, 'mist'), air('lowpass', 230, 0.5, 0.1, 0.02, 0.2), placed(hum(96, 0.012, [1, 2], 0.1), -1.52, 9.78, 2, 0, null, 'fan')],
  4: LIVING_ROOM,
};

// ---- the one-shots ---------------------------------------------------------------------------
// ONCE[act] is a list of { name, every: [min, max] seconds, at: [x, y, z] | null, reach, level,
// when(state) -> 0..1 (how likely/loud now; default 1), play(c, out, t, rate) }. `at` null: from
// outside (a siren); its reach is how far it carries into the room, so it never fades by distance.
export const tone = (c, out, t, f0, f1, dur, level, type = 'sine') => {
  const o = c.createOscillator(), g = c.createGain();
  o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(level, t + Math.min(0.01, dur / 4)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(out); o.start(t); o.stop(t + dur + 0.02);
};
const burst = (c, out, n, t, freq, q, dur, level, type = 'bandpass') => {
  const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
  s.buffer = n; f.type = type; f.frequency.value = freq; f.Q.value = q;
  g.gain.setValueAtTime(level, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f).connect(g).connect(out); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.02);
};

let tock = 0;
const CLOCK = { name: 'clock-tick', every: [1, 1], at: [1.8, 1.1, 7.4], reach: 2.6, level: 0.05, play(c, out, t, n) {   // tick, a slightly lower tock
  tock ^= 1; burst(c, out, n, t, tock ? 2400 : 2000, 4, 0.018, 1, 'bandpass'); tone(c, out, t, tock ? 1500 : 1250, 900, 0.03, 0.5);
} };
// stir: the piece (ambient.js) whose gust also plays it, from where it hangs, at most once every stirGap seconds
const CHIME = { name: 'wind-chime', every: [40, 80], at: [3.2, 1.4, 0.2], reach: 5, level: 0.045, stir: 'Wind_chime', stirGap: 4, play(c, out, t) {   // a few soft, ringing notes
  const notes = [1046.5, 1174.7, 1318.5, 1568, 1760];
  for (let i = 0, k = 2 + Math.floor(Math.random() * 3); i < k; i++) {
    const f = notes[Math.floor(Math.random() * notes.length)], at = t + i * (0.18 + Math.random() * 0.25);
    tone(c, out, at, f, f * 0.998, 2.2, 0.55); tone(c, out, at, f * 2.76, f * 2.76, 0.7, 0.12);
  }
} };
const SIREN = { name: 'far-siren', every: [70, 140], at: null, reach: 1, level: 0.03, play(c, out, t) {   // far below, two slow wails
  const o = c.createOscillator(), g = c.createGain(), f = c.createBiquadFilter();
  f.type = 'lowpass'; f.frequency.value = 900;
  o.type = 'sawtooth'; for (let i = 0; i < 4; i++) o.frequency.linearRampToValueAtTime(i % 2 ? 640 : 880, t + 1 + i * 2);
  o.frequency.setValueAtTime(640, t);
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(1, t + 2); g.gain.linearRampToValueAtTime(0.0001, t + 9);
  o.connect(f).connect(g).connect(out); o.start(t); o.stop(t + 9.1);
} };
const FRIDGE_KICK = { name: 'fridge-kick', every: [45, 90], at: [4.8, 0.9, 2.2], reach: 6, level: 0.09, play(c, out, t) {   // the compressor clunking on
  tone(c, out, t, 120, 70, 0.22, 0.7); tone(c, out, t, 54, 54, 6, 0.35);
} };
const PIPE = { name: 'pipe-knock', every: [60, 120], at: [1.4, 1.2, 5.6], reach: 8, level: 0.08, play(c, out, t, n) {   // two knocks in the wall
  for (let i = 0; i < 2; i++) { tone(c, out, t + i * 0.34, 170, 110, 0.18, 0.8); burst(c, out, n, t + i * 0.34, 420, 1.2, 0.08, 0.6, 'lowpass'); }
} };
const DRIP = { name: 'tub-drip', every: [3.5, 8], at: [0.8, 0.5, 7.3], reach: 4.5, level: 0.07, play(c, out, t) {   // one drop into the tub
  tone(c, out, t, 1500, 650, 0.07, 0.8); tone(c, out, t + 0.012, 3100, 1500, 0.04, 0.2);
} };
const CREAK = { name: 'house-creak', every: [50, 110], at: null, reach: 1, level: 0.04, play(c, out, t, n) {   // the building settling
  const o = c.createOscillator(), g = c.createGain(), f = c.createBiquadFilter();
  f.type = 'bandpass'; f.frequency.value = 180; f.Q.value = 6;
  o.type = 'sawtooth'; o.frequency.setValueAtTime(70, t); o.frequency.linearRampToValueAtTime(48, t + 0.9);
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.8, t + 0.25); g.gain.linearRampToValueAtTime(0.0001, t + 1);
  o.connect(f).connect(g).connect(out); o.start(t); o.stop(t + 1.05);
} };
// act 4's birds arrive as the sun rises: none at first, a busy dawn chorus by the end of the night
const BIRDS = { name: 'dawn-birds', every: [3, 14], at: [2.4, 1.4, 0.15], reach: 9, level: 0.035,
  when: (s) => Math.max(0, (s.dawn - 0.25) / 0.75),
  play(c, out, t) {
    const base = 3200 + Math.random() * 1800;
    for (let i = 0, k = 2 + Math.floor(Math.random() * 4); i < k; i++) { const at = t + i * 0.13; tone(c, out, at, base, base * (1.15 + Math.random() * 0.3), 0.09, 0.7); tone(c, out, at + 0.045, base * 1.3, base * 0.9, 0.06, 0.3); }
  } };
// far thunder in act 1's rain: a long low roll, no flash
const THUNDER = { name: 'far-thunder', every: [50, 110], at: null, reach: 1, level: 0.05, play(c, out, t, n) {
  burst(c, out, n, t, 90, 0.7, 3.5, 1, 'lowpass'); burst(c, out, n, t + 0.4, 160, 0.9, 2.2, 0.6, 'lowpass');
} };
const calm = (s) => s.hears?.calm ?? 1;
const PEEP = { name: 'dartling-peep', every: [2.5, 7], at: null, reach: 1, level: 0.03, when: (s) => calm(s) * sings(s.hears, 'peep'), play(c, out, t) {   // a Dartling, and another answering it
  const f = 1250 + Math.random() * 500;
  for (const [d, k, l] of [[0, 1, 0.7], [0.11, 1, 0.6], [0.55 + Math.random() * 0.4, 0.84, 0.3]]) tone(c, out, t + d, f * k, f * k * 1.35, 0.07, l);
} };
const CALL = { name: 'jungle-call', every: [18, 40], at: null, reach: 1, level: 0.022, when: (s) => calm(s) * sings(s.hears, 'far'), play(c, out, t) {   // something large and far away, sliding down
  const f = 520 + Math.random() * 160; tone(c, out, t, f, f * 0.62, 0.9, 0.7); tone(c, out, t + 1.1, f * 0.9, f * 0.5, 1.3, 0.5); tone(c, out, t + 1.1, f * 1.8, f, 1.2, 0.12);
} };
const LEAF_DRIP = { name: 'leaf-drip', every: [3, 9], at: null, reach: 1, level: 0.03, play(c, out, t) { tone(c, out, t, 1300, 620, 0.07, 0.7); tone(c, out, t + 0.012, 2700, 1400, 0.04, 0.2); } };
// --- the bog's (mire.js)
export const aside = (c, out, side) => { const p = c.createStereoPanner?.(); if (!p) return out; p.pan.value = side; p.connect(out); return p; }, either = () => Math.random() * 1.6 - 0.8;
const PEEPER = { name: 'bog-peeper', every: [5, 14], at: null, reach: 1, level: 0.018, when: calm, play(c, out, t) {   // a tiny frog close by, three or four times over
  const f = 2250 + Math.random() * 500, gap = 0.55 + Math.random() * 0.3, to = aside(c, out, either());
  for (let i = 0, k = 3 + Math.floor(Math.random() * 2); i < k; i++) tone(c, to, t + i * gap, f, f * 1.09, 0.11, 0.8 - i * 0.12);
} };
const CROAK = { name: 'bog-croak', every: [9, 24], at: null, reach: 1, level: 0.075, when: calm, play(c, out, t) {   // a big one a way off, and another answering lower
  const side = either();
  for (const [d, f, k, s] of [[0, 92, 0.8, side], [0.34, 88, 0.7, side], [1.3 + Math.random() * 0.8, 71, 0.45, -side]]) {
    const o = c.createOscillator(), b = c.createBiquadFilter(), g = c.createGain();
    o.type = 'sawtooth'; o.frequency.setValueAtTime(f * 0.9, t + d); o.frequency.linearRampToValueAtTime(f, t + d + 0.2);
    b.type = 'bandpass'; b.frequency.value = f * 7; b.Q.value = 3;
    g.gain.setValueAtTime(0.0001, t + d); g.gain.linearRampToValueAtTime(k, t + d + 0.07); g.gain.linearRampToValueAtTime(0.0001, t + d + 0.26);
    o.connect(b).connect(g).connect(aside(c, out, s)); o.start(t + d); o.stop(t + d + 0.28);
  }
} };
const BOOM = { name: 'bog-boom', every: [38, 85], at: null, reach: 1, level: 0.05, when: calm, play(c, out, t) {   // a bird deep in the reeds, like someone blowing across a jug
  const f = 128 + Math.random() * 22, to = aside(c, out, either());
  for (let i = 0; i < 3; i++) for (const [m, k] of [[1, 0.7], [2, 0.32], [3, 0.13]]) {
    const o = c.createOscillator(), g = c.createGain(), at = t + i * 1.9;
    o.frequency.setValueAtTime(f * m * 1.06, at); o.frequency.exponentialRampToValueAtTime(f * m, at + 0.18);
    g.gain.setValueAtTime(0.0001, at); g.gain.linearRampToValueAtTime(k * (0.7 + 0.15 * i), at + 0.12); g.gain.exponentialRampToValueAtTime(0.0001, at + 0.75);
    o.connect(g).connect(to); o.start(at); o.stop(at + 0.78);
  }
} };
const bySour = (s) => s.hears?.sour ?? 0;
const MUD = { name: 'mud-plop', every: [4, 13], at: null, reach: 1, level: 0.045, when: (s) => 0.4 + 0.6 * bySour(s), play(c, out, t, n) {   // the mud letting one go, and sometimes a second
  const to = aside(c, out, either());
  for (let i = 0, k = 1 + Math.round(Math.random()); i < k; i++) { const f = 170 + Math.random() * 130, at = t + i * (0.16 + Math.random() * 0.2); tone(c, to, at, f, f * 2.1, 0.075, 0.8 - i * 0.3); burst(c, to, n, at + 0.05, 480, 0.8, 0.07, 0.5, 'lowpass'); }
} };
const GAS = { name: 'gas-bubbles', every: [0.5, 1.9], at: null, reach: 1, level: 0.024, when: (s) => bySour(s) ** 2, play(c, out, t) {   // a string of bubbles up through sour water: more often, and louder, the nearer it is
  const f = 380 + Math.random() * 420, to = aside(c, out, either() * 0.6);
  for (let i = 0, k = 3 + Math.floor(Math.random() * 5), at = t; i < k; i++, at += 0.06 + Math.random() * 0.1) { const b = f * (1 + i * 0.07) * (0.9 + Math.random() * 0.2); tone(c, to, at, b, b * 1.6, 0.05, 0.75 - i * 0.07); }
} };
// --- the shore's (shore.js)
const dry = (s) => (1 - (s.hears?.awake ?? 0)) * (1 - (s.hears?.bog ?? 0)) * (1 - (s.hears?.bones ?? 0));   // out on the salt, where nothing has woken it (and there are no plates to crack in the dunes)
const across = (c, out, t, dur) => { const p = c.createStereoPanner?.(); if (!p) return out; const from = (0.4 + 0.5 * Math.random()) * (Math.random() < 0.5 ? -1 : 1); p.pan.setValueAtTime(from, t); p.pan.linearRampToValueAtTime(-from * Math.random(), t + dur); p.connect(out); return p; };
const SALT_TICK = { name: 'salt-tick', every: [0.8, 5.5], at: null, reach: 1, level: 0.09, when: dry, play(c, out, t, n) {   // the salt cooling: one dry crack, or a run of them that goes by from one side to the other
  const k = Math.random() < 0.55 ? 1 : 3 + Math.floor(Math.random() * 7), gap = 0.04 + 0.09 * Math.random(), to = across(c, out, t, k * gap), f = 2300 + 1900 * Math.random();
  for (let i = 0, at = t; i < k; i++, at += gap * (0.5 + Math.random())) { const loud = k > 1 ? 0.35 + 0.55 * Math.sin(Math.PI * (i + 0.5) / k) : 0.8; tone(c, to, at, f * (0.85 + 0.3 * Math.random()), f * 0.55, 0.016, loud); burst(c, to, n, at, f * 1.4, 2, 0.007, loud * 5); }
} };
const SALT_CREAK = { name: 'salt-creak', every: [13, 34], at: null, reach: 1, level: 0.13, when: dry, play(c, out, t) {   // one plate leaning on the next: a slow dry stutter that runs along the edge between them
  const dur = 0.5 + 0.9 * Math.random(), o = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain(), slow = 14 + 10 * Math.random();
  f.type = 'bandpass'; f.frequency.value = 900 + 900 * Math.random(); f.Q.value = 7; o.type = 'sawtooth';
  for (let u = 0; u < 1; u += 0.05 / dur) o.frequency.setValueAtTime(slow * (1 + 2 * Math.sin(Math.PI * u)) * (0.6 + 0.9 * Math.random()), t + u * dur);   // (it catches, and lets go)
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1, t + dur * 0.35); g.gain.linearRampToValueAtTime(0.4, t + dur * 0.7); g.gain.linearRampToValueAtTime(0, t + dur);
  o.connect(f).connect(g).connect(across(c, out, t, dur)); o.start(t); o.stop(t + dur + 0.02);
} };
const PING = { name: 'brine-ping', every: [6, 19], at: null, reach: 1, level: 0.03, when: (s) => (s.hears?.lap ?? 0) * (1 - 0.5 * s.hears.awake) * (1 - (s.hears.crystals ?? 0)), play(c, out, t) {   // a thin raft of salt touching the edge: glass, a long way down
  const f = 1500 + 1300 * Math.random(), to = aside(c, out, either()); tone(c, to, t, f, f * 0.996, 1.5, 0.6); tone(c, to, t, f * 2.32, f * 2.31, 0.5, 0.16); if (Math.random() < 0.4) tone(c, to, t + 0.13, f * 1.19, f * 1.185, 1.1, 0.25);
} };
const left = (s) => s.hears?.bog ?? 0;   // (what is left of the bog, and it goes as the last toads do)
const LAST_DRIP = { ...LEAF_DRIP, name: 'last-drip', every: [1.4, 4.5], when: left }, LAST_PEEPER = { ...PEEPER, name: 'last-peeper', every: [3, 8], when: (s) => left(s) * calm(s) };
const POOL = { name: 'pool-bubbles', every: [0.9, 3.2], at: null, reach: 1, level: 0.02, when: (s) => (s.hears?.awake ?? 0) * s.hears.lap, play(c, out, t) {   // something small alive in a woken pool
  const f = 620 + 520 * Math.random(), to = aside(c, out, either() * 0.7); for (let i = 0, k = 2 + Math.floor(Math.random() * 4), at = t; i < k; i++, at += 0.05 + 0.11 * Math.random()) { const b = f * (0.85 + 0.35 * Math.random()); tone(c, to, at, b, b * 1.45, 0.04, 0.7 - i * 0.08); }
} };
const FAR_BIRDS = { name: 'far-birds', every: [3.5, 10], at: null, reach: 1, level: 0.017, when: (s) => (s.hears?.woke ?? 0) * calm(s), play(c, out, t) {   // birds standing somewhere out on the water, talking low among themselves: more of them with every third
  const f = 330 + 70 * Math.random(), nose = c.createBiquadFilter(); nose.type = 'bandpass'; nose.frequency.value = 760; nose.Q.value = 1.6; nose.connect(aside(c, out, either()));
  for (let i = 0, k = 3 + Math.floor(Math.random() * 5), at = t; i < k; i++, at += 0.16 + 0.32 * Math.random()) { const o = c.createOscillator(), g = c.createGain(), b = f * [1, 1.12, 0.89, 1.26][Math.floor(Math.random() * 4)], l = 0.12 + 0.07 * Math.random(); o.type = 'sawtooth'; o.frequency.setValueAtTime(b, at); o.frequency.linearRampToValueAtTime(b * 0.9, at + l); g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(0.5 + 0.5 * Math.random(), at + l * 0.4); g.gain.linearRampToValueAtTime(0, at + l); o.connect(g).connect(nose); o.start(at); o.stop(at + l + 0.02); }
} };
// a drop, tuned: it scoops up to its note as the bubble under it shuts
export const plink = (c, out, t, f, k, dur = 0.24) => { const o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(f * 0.78, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.03); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(k, t + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(g).connect(out); o.start(t); o.stop(t + dur + 0.02); };
// Many small things done at once, in one voice: noise through `body` ([[Hz, q, how loud]]), opened and shut by a line drawn beforehand, `draw(d)` (RATE points a second). from, to: the side it goes from and to
export const RATE = 1000; const drawn = (dur, draw) => { const d = new Float32Array(Math.ceil(dur * RATE)); draw(d); d[d.length - 1] = 0; return d; };
export function swarm(c, out, n, t, dur, level, body, draw, from = 0, to = from, end = 1) {
  const s = c.createBufferSource(), g = c.createGain(), v = c.createGain(), p = c.createStereoPanner?.(); s.buffer = n; s.loop = true; g.gain.setValueAtTime(0, t); g.gain.setValueCurveAtTime(drawn(dur, draw), t, dur); v.gain.value = level;
  for (const [hz, q, k] of body) { const f = c.createBiquadFilter(), a = c.createGain(); f.type = 'bandpass'; f.Q.value = q; f.frequency.automationRate = 'k-rate'; f.frequency.setValueAtTime(hz, t); f.frequency.linearRampToValueAtTime(hz * end, t + dur); a.gain.value = k; g.connect(f).connect(a).connect(v); }
  s.connect(g); if (p) { p.pan.setValueAtTime(from, t); p.pan.linearRampToValueAtTime(to, t + dur); v.connect(p).connect(out); } else v.connect(out);
  s.start(t, Math.random()); s.stop(t + dur + 0.02);
}
// what is drawn: a foot put down at `at` s, gone in `l` s; and a wing going from `at` for `long` s, `beat` strokes a second, slowing by `slow`
export const foot = (d, at, k, l = 0.0022) => { for (let i = Math.max(1, Math.floor(at * RATE)), v = k; v > 0.004 && i < d.length; i++, v *= Math.exp(-1 / (l * RATE))) d[i] += v; };
export const wing = (d, at, long, beat, k, slow = 0) => { let w = Math.random(); for (let i = Math.floor(at * RATE), n = Math.floor(long * RATE), j = 0; j < n && i + j < d.length; j++) { const u = j / n; w += beat * (1 - slow * u) / RATE; if (i + j > 0) d[i + j] += k * Math.min(1, u * 8, (1 - u) * 2.5) * Math.max(0, Math.sin(w * 6.2832)) ** 2; } };
const roll = (a, b) => a + (b - a) * Math.random(), pick = (l) => l[Math.floor(Math.random() * l.length)];
// how far off it is, 0 by the jelly .. 1 out of sight: fainter, its top gone, and the salt flats giving it back from the other side
export const away = (c, out, side, far) => {
  const f = c.createBiquadFilter(), g = c.createGain(); f.type = 'lowpass'; f.Q.value = -3; f.frequency.value = 9000 * (1 - 0.72 * far); g.gain.value = 1 / (1 + 2.2 * far); f.connect(g).connect(aside(c, out, side));
  if (far > 0.45) for (const [at, k, s, hz] of [[0.23 + 0.1 * far, 0.34, -side, 2200], [0.61 + 0.2 * far, 0.17, side * 0.4, 1500]]) { const d = c.createDelay(1), l = c.createBiquadFilter(), a = c.createGain(); d.delayTime.value = at; l.type = 'lowpass'; l.frequency.value = hz; a.gain.value = k * far; g.connect(d).connect(l).connect(a).connect(aside(c, out, s)); }
  return f;
};
// --- near by, in the dark
const about = (s) => 0.45 + 0.55 * calm(s);   // (they go quiet with a bug right beside them, but not altogether)
const CRAB = { name: 'crab-shuffle', every: [1.6, 6], at: null, reach: 1, level: 0.24, when: (s) => about(s) * (1 - 0.6 * (s.hears?.bog ?? 0)), play(c, out, t) {   // a little way at a run, a stop, a little way more; and sometimes a claw knocked twice on the salt
  const far = roll(0, 0.7), side = either(), to = Math.max(-1, Math.min(1, side + roll(-0.4, 0.4))), bouts = 1 + Math.floor(Math.random() * 3), step = roll(0.034, 0.055), dur = roll(0.5, 1.5), hz = roll(3600, 5200), o = away(c, out, 0, far);
  swarm(c, o, openAir(), t, dur, 1, [[hz, 1.3, 0.8], [hz * 0.46, 5, 1.3]], (d) => { for (let b = 0; b < bouts; b++) for (let at = (b + roll(0, 0.25)) / bouts * dur, z = at + dur / bouts * roll(0.4, 0.7), i = 0; at < z; at += step * roll(0.6, 1.4), i++) foot(d, at, roll(0.35, 1) * (i % 4 ? 0.6 : 1)); }, side, to);
  if (Math.random() < 0.35) for (const u of [0, roll(0.09, 0.16)]) { const f = hz * 0.4; tone(c, aside(c, o, to), t + dur + 0.08 + u, f, f * 0.8, 0.026, u ? 0.2 : 0.3); }
} };
const NEAR_DRIP = { name: 'brine-drip', every: [2.6, 9], at: null, reach: 1, level: 0.045, when: (s) => 0.5 + 0.5 * (s.hears?.lap ?? 0), play(c, out, t) {   // a drop off a lip of salt somewhere, tuned as all the shore's are; and sometimes the one it threw up, coming down
  const far = Math.random(), o = away(c, out, either(), far), i = 2 + Math.floor(Math.random() * 6); plink(c, o, t, SCALE[i] * (Math.random() < 0.3 ? 2 : 1), 0.9, 0.2); if (Math.random() < 0.45) plink(c, o, t + roll(0.1, 0.19), SCALE[Math.min(9, i + pick([1, 2, 3]))], 0.32, 0.14);
} };
const PLOP = { name: 'brine-plop', every: [6, 19], at: null, reach: 1, level: 0.1, when: (s) => (0.35 + 0.65 * (s.hears?.lap ?? 0)) * about(s), play(c, out, t) {   // something small going in: the round note of the hole it makes, and what it threw up falling back
  const o = away(c, out, either(), roll(0, 0.6)), f = roll(330, 520); tone(c, o, t, f * 1.5, f * 0.8, 0.045, 0.5); tone(c, o, t + 0.05, f, f * 2.1, 0.075, 0.8); burst(c, o, openAir(), t, 1500, 0.8, 0.05, 0.5);
  for (let i = 0, k = 2 + Math.floor(Math.random() * 3), at = t + 0.17; i < k; i++, at += roll(0.03, 0.09)) { const g = roll(900, 1700); tone(c, o, at, g, g * 1.4, 0.03, 0.22 - 0.04 * i); }
} };
const WINGS_BY = { name: 'wings-by', every: [8, 21], at: null, reach: 1, level: 0.09, when: about, play(c, out, t) {   // one or two of something soft, going over from one side to the other
  const from = Math.random() < 0.5 ? -0.95 : 0.95, dur = roll(0.9, 1.7), k = 1 + Math.floor(Math.random() * 2), beat = roll(15, 24), hz = roll(1100, 1900);
  for (let i = 0; i < k; i++) swarm(c, away(c, out, 0, roll(0, 0.5)), openAir(), t + i * roll(0.1, 0.3), dur, 1 / (1 + i), [[hz * (1 + 0.2 * i), 0.9, 1], [hz * 2.7, 1.2, 0.45]], (d) => { wing(d, 0, dur, beat * roll(0.9, 1.15), 0.9, 0.15); for (let j = 0; j < d.length; j++) d[j] *= Math.sin(Math.PI * j / d.length) ** 1.5; }, from, -from * roll(0.5, 1), 0.82);
} };
// --- and far off. Each has a voice; one calls, and out on the other side another of its kind answers, a step or two away in the scale, or does not; and as the shore wakes there are more to answer
// one voice with all its overtones (how loud each is, the note itself first)
const WAVES = new WeakMap();   // (one for each set of overtones: a wave is half a megabyte of tables, and slow to make)
export const voiced = (c, over) => { let own = WAVES.get(c); if (!own) WAVES.set(c, own = {}); const o = c.createOscillator(); o.setPeriodicWave(own[over] ||= c.createPeriodicWave(new Float32Array(over.length + 1), new Float32Array([0, ...over]), { disableNormalization: true })); return o; };
const sing = (c, out, t, dur, k, line, over = [1, 0.22, 0.07], shake = 0) => {   // a note that goes along `line` ([[u, Hz]]), soft at both its ends
  const g = c.createGain(), o = voiced(c, over), stops = [o]; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(k, t + Math.min(0.05, dur * 0.3)); g.gain.linearRampToValueAtTime(k * 0.7, t + dur * 0.6); g.gain.linearRampToValueAtTime(0, t + dur);
  if (shake) { const v = c.createGain(), l = c.createOscillator(), m = c.createGain(); v.gain.value = 0.55; m.gain.value = 0.45; l.frequency.value = shake; l.connect(m).connect(v.gain); g.connect(v).connect(out); stops.push(l); } else g.connect(out);
  line.forEach(([u, hz], i) => (i ? o.frequency.exponentialRampToValueAtTime(hz, t + dur * u) : o.frequency.setValueAtTime(hz, t))); o.connect(g); for (const q of stops) { q.start(t); q.stop(t + dur + 0.02); }
};
const VOICES = [
  { from: 4, to: 8, say(c, o, t, f) { const k = 2 + Math.floor(Math.random() * 2), l = roll(0.24, 0.36); for (let i = 0, at = t; i < k; i++) { const g = f * [1, 0.84, 0.75][i]; sing(c, o, at, l * (1 + 0.35 * i), 0.8 - 0.12 * i, [[0, g * 0.9], [0.18, g * 1.03], [1, g * 0.94]]); at += l * (1.1 + 0.35 * i); } return 0.9; } },   // a wader: two or three clear notes, coming down
  { from: 5, to: 9, say(c, o, t, f) { const k = 2 + Math.floor(Math.random() * 4); for (let i = 0, at = t; i < k; i++, at += roll(0.21, 0.42)) { const g = f * (Math.random() < 0.25 ? 1.125 : 1); tone(c, o, at, g * 0.97, g, 0.13, 0.75 - 0.1 * i); tone(c, o, at, g * 2.71, g * 2.7, 0.04, 0.16); } return 0.8; } },   // a bell toad: small glass bells, never evenly
  { from: 2, to: 6, say(c, o, t, f) { const l = roll(0.55, 0.95); sing(c, o, t, l, 0.8, [[0, f * 0.93], [0.15, f], [1, f * 0.82]], [1, 0.3, 0.12], roll(19, 27)); if (Math.random() < 0.4) sing(c, o, t + l * 1.15, l * 0.6, 0.5, [[0, f * 0.9], [1, f * 0.76]], [1, 0.3], roll(17, 23)); return l; } },   // a churr: one note, shaken, sinking
  { from: 1, to: 5, say(c, o, t, f) { const l = roll(1.1, 1.7), up = pick([1.335, 1.5]); sing(c, o, t, l, 0.6, [[0, f], [0.22, f * 1.01], [0.36, f * up], [0.62, f * up * 0.99], [1, f * 0.89]], [1, 0.34, 0.1]); return l; } },   // and one that is only heard at night: a long note that breaks up into a higher one, and falls back
];
let lastVoice = -1;
const SHORE_CALL = { name: 'shore-call', every: [4.4, 12], at: null, reach: 1, level: 0.075, when: (s) => (rnd() < 0.72 + 0.28 * (s.hears?.woke ?? 0) ? (1 - 0.7 * (s.hears?.bog ?? 0)) * (0.75 + 0.25 * calm(s)) : 0), play(c, out, t, n, _, s) {
  let v = Math.floor(Math.random() * (VOICES.length - (lastVoice >= 0))); if (lastVoice >= 0 && v >= lastVoice) v++; lastVoice = v; const V = VOICES[v], woke = s?.hears?.woke ?? 0, k = 1 + (Math.random() < 0.6 + 0.35 * woke) + (Math.random() < 0.15 + 0.7 * woke) + (Math.random() < 0.7 * woke);      // (how many voices: under two while it all sleeps, three or four once it is awake)
  let i = V.from + Math.floor(Math.random() * (V.to - V.from + 1)), side = pick([-1, 1]), at = t; for (let j = 0; j < k; j++) { const long = V.say(c, away(c, out, side * roll(0.45, 0.95), Math.min(1, roll(0.5, 0.75) + 0.13 * j)), at, SCALE[i] * roll(0.994, 1.006)); at += long + roll(0.35, 1.5); side *= -1; i = Math.max(0, Math.min(9, i + pick([-2, -1, 1, 2]))); }
} };
const amid = (place) => (s) => s.hears?.[place] ?? 0;
const PLINK = { name: 'pool-plink', every: [1.3, 4.6], at: null, reach: 1, level: 0.016, when: amid('pools'), play(c, out, t) {   // a drop from one basin to the next, and now and then two more after it, down the steps
  const i = 3 + Math.floor(Math.random() * 7), side = either(); for (let j = 0, k = Math.random() < 0.35 ? 3 : 1, u = t; j < k; j++, u += 0.12 + 0.1 * Math.random()) plink(c, aside(c, out, side * (1 - 0.4 * j)), u, SCALE[i - j], 0.7 - 0.18 * j);
} };
const REEF_POP = { name: 'reef-pop', every: [0.9, 3.4], at: null, reach: 1, level: 0.02, when: (s) => amid('reef')(s) * calm(s), play(c, out, t) {   // one of them near by: a snap, or something with a fuller mouth going pop, pop
  const to = aside(c, out, either()); if (Math.random() < 0.5) { const f = 2600 + 1400 * Math.random(); tone(c, to, t, f, f * 0.7, 0.012, 0.8); return; }
  const f = 480 + 380 * Math.random(); for (let i = 0, k = 1 + Math.floor(Math.random() * 3), u = t; i < k; i++, u += 0.08 + 0.09 * Math.random()) tone(c, to, u, f, f * 1.7, 0.035, 0.8 - 0.2 * i);
} };
const SAND_RUN = { name: 'sand-run', every: [6, 17], at: null, reach: 1, level: 0.02, when: amid('bones'), play(c, out, t, n) {   // a little of a crest letting go and running down the lee of it
  const dur = 0.9 + 0.9 * Math.random(), s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = n; s.loop = true; f.type = 'bandpass'; f.Q.value = 0.9; f.frequency.setValueAtTime(5200, t); f.frequency.exponentialRampToValueAtTime(2700, t + dur);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(3, t + dur * 0.3); g.gain.linearRampToValueAtTime(0, t + dur); s.connect(f).connect(g).connect(across(c, out, t, dur)); s.start(t, Math.random() * 2); s.stop(t + dur + 0.02);
} };
// --- the coast's (coast.js)
const light = (s) => s.hears?.dawn ?? 0;
const CURLEW = { name: 'curlew', every: [11, 30], at: null, reach: 1, level: 0.016, when: (s) => (0.45 + 0.55 * light(s)) * calm(s), play(c, out, t) {   // one bird, somewhere down the strand, saying the same thing to nobody: two long notes that bend up, and a run that bubbles and dies
  const f = 1050 + 180 * Math.random(), to = aside(c, out, either()); let at = t;
  const say = (hz, end, dur, k) => { const o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(hz, at); o.frequency.linearRampToValueAtTime(hz * 1.02, at + dur * 0.45); o.frequency.exponentialRampToValueAtTime(end, at + dur); g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(k, at + dur * 0.4); g.gain.linearRampToValueAtTime(0, at + dur); o.connect(g).connect(to); o.start(at); o.stop(at + dur + 0.02); at += dur * 1.12; };
  for (let i = 0, k = 1 + Math.floor(Math.random() * 2.4); i < k; i++) say(f, f * 1.42, 0.42 + 0.1 * Math.random(), 0.55 + 0.15 * i);
  if (Math.random() < 0.6) for (let i = 0, k = 6 + Math.floor(Math.random() * 6); i < k; i++) say(f * (1.3 - 0.022 * i), f * (1.5 - 0.03 * i), 0.1 + 0.006 * i, 0.6 * (1 - i / (k + 1)));
} };
const FAR_SONG = { name: 'far-song', every: [31, 78], at: null, reach: 1, level: 0.026, when: (s) => (s.hears ? 0.4 + 0.6 * s.hears.sea : 0), play(c, out, t) {   // something very large, a very long way out, that is not coming in
  const to = across(c, out, t, 6), f = [116.5, 130.8, 155.6][Math.floor(Math.random() * 3)], notes = [[1, 1.335, 2.6], [1.335, 1.12, 1.9], [0.89, 0.75, 2.4]].slice(0, 2 + Math.round(Math.random())); let at = t;
  for (const [a, b, dur] of notes) for (const [m, k] of [[1, 0.7], [2, 0.42], [3.01, 0.13]]) { const o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(f * a * m, at); o.frequency.exponentialRampToValueAtTime(f * b * m, at + dur); g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(k, at + dur * 0.35); g.gain.linearRampToValueAtTime(0, at + dur); o.connect(g).connect(to); o.start(at); o.stop(at + dur + 0.02); if (m > 3) at += dur * 0.8; }
} };
const BLADDER = { name: 'weed-pop', every: [1.6, 6], at: null, reach: 1, level: 0.018, when: (s) => Math.max(amid('kelp')(s), 0.6 * amid('pools')(s)), play(c, out, t) { const f = 360 + 260 * Math.random(), to = aside(c, out, either()); for (let i = 0, k = 1 + Math.floor(Math.random() * 3), u = t; i < k; i++, u += 0.07 + 0.12 * Math.random()) tone(c, to, u, f, f * 1.9, 0.045, 0.8 - 0.2 * i); } };   // a bladder of weed letting go of its air
export const ONCE = {
  coast: [CURLEW, FAR_SONG, BLADDER, { ...PLINK, name: 'rock-plink', every: [1.8, 6] }, { ...REEF_POP, when: (s) => amid('pools')(s) * calm(s) }, { ...SAND_RUN, name: 'dune-run', when: amid('dune') }],
  jungle: [PEEP, CALL, LEAF_DRIP],
  mire: [PEEPER, CROAK, BOOM, MUD, GAS],
  shore: [CRAB, SHORE_CALL, NEAR_DRIP, WINGS_BY, PLOP, SALT_TICK, SALT_CREAK, PING, LAST_DRIP, LAST_PEEPER, POOL, FAR_BIRDS, PLINK, REEF_POP, SAND_RUN],
  1: [CHIME, FRIDGE_KICK, SIREN, PIPE, THUNDER],
  2: [CLOCK, DRIP, PIPE, CREAK],
  3: [CREAK, { ...SIREN, every: [110, 200], level: 0.02 }],
  4: [CHIME, FRIDGE_KICK, { ...SIREN, when: (s) => (s.dawn > 0.6 ? 0.5 : 1) }, BIRDS],
};

// ---- the level -------------------------------------------------------------------------------
// How loud the bed is now, 0..1 of its level: quiet under a fight, quieter under a Boss, silent in
// the Encore's arena. `s`: { off, boss, intensity, paused } (run.ambienceState()).
export function ambienceLevel(s) {
  if (!s || s.off) return 0;
  const duck = LOOK.num('ambience-duck', 0.45), boss = LOOK.num('ambience-boss', 0.25), hold = LOOK.num('ambience-hold', 0.6);
  if (s.boss) return boss;
  const fight = Math.min(1, Math.max(0, ((s.intensity ?? 0) - 0.25) / 0.5));   // the bugs close in: the room tone steps back
  return (s.paused ? hold : 1) * (1 - (1 - duck) * fight);
}

// a small seeded generator of its own: the rolls are never Math.random's, so a story's seeded run is the same
let seed = 0x1b873593;
const rnd = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

// ---- the player -------------------------------------------------------------------------------
export class Ambience {
  // ctx: the audio context; master: where it plays (the Sound setting is its volume)
  constructor(ctx, master) {
    this.ctx = ctx;
    this.bus = ctx.createGain(); this.bus.gain.value = 0; this.bus.connect(master);
    this.noise = null;       // a few seconds of brown noise the layers share
    this.act = 0;            // the act whose bed is built now (0: none)
    this.layers = [];
    this.level = 0;          // the level asked for
    this.quiet = 0;          // seconds the room has been off
    this.next = [];          // when each one-shot of this act is next due (audio time)
    this.fired = [];         // the log of one-shots played (stories)
    this.stirred = {};       // when each one-shot was last played by a gust (audio time)
    this.playing = [];       // the one-shots still plugged in: { tail, end } (audio time)
  }

  // brown noise (each sample drifts from the last): warm, with no ticks, 4 s so it never reads as a loop
  makeNoise() {
    const c = this.ctx, n = c.createBuffer(1, Math.floor(c.sampleRate * 4), c.sampleRate), d = n.getChannelData(0);
    let last = 0;
    seed = 0x1b873593;   // the same noise every time, whatever ran before it in the page
    for (let i = 0; i < d.length; i++) { last = (last + 0.02 * (rnd() * 2 - 1)) / 1.02; d[i] = last * 3.5; }
    const lean = d[d.length - 1] - d[0];   // the ends meet: no click at the loop point
    for (let i = 0; i < d.length; i++) d[i] -= lean * i / d.length;
    return n;
  }

  // build an act's bed (fading the last one out); act 0 puts the room away
  setAct(act) {
    if (act === this.act) return;
    const c = this.ctx, t = c.currentTime;
    for (const L of this.layers) L.stop(t + 0.1);
    this.layers = []; this.act = act; this.next = []; this.listenAt = 0;
    if (!act || !BEDS[act]) return;
    this.noise ||= this.makeNoise();
    for (const make of BEDS[act]) this.layers.push(make(c, this.bus, this.noise));
    // an 'every' that starts a little in: no one-shot lands the instant an act begins
    this.next = (ONCE[act] || []).map((e) => t + 1 + e.every[0] * (0.3 + 0.7 * rnd()));
  }

  // each frame. state: { act, dawn (0..1), off, hush (off all at once), boss, intensity, paused }; listener: { x, z, rx, rz }
  // (where the jelly is, and the camera's right in the floor plane, for left/right).
  update(dt, state, listener, muted = false, powered = null) {
    const c = this.ctx;
    const fade = state?.hush ? LOOK.num('ambience-hush', 0.6) : LOOK.num('ambience-fade', 1.5), on = !!state && !state.off && !muted;
    this.level = on ? ambienceLevel(state) * LOOK.num('ambience-level', 1) : 0;
    this.bus.gain.setTargetAtTime(this.level, c.currentTime, fade / 3);
    if (!on) {   // faded out: put the layers away (a room with no sound costs no audio work)
      this.quiet += dt;
      if (this.quiet > fade * 1.5) this.setAct(0);
      return;
    }
    this.quiet = 0;
    if (this.act !== state.act) this.detailAt = c.currentTime + 4;
    this.setAct(state.act);
    if (listener && c.currentTime >= this.listenAt) {
      this.listenAt = c.currentTime + 0.1;
      for (const layer of this.layers) layer.listen?.(listener, c.currentTime, powered, state.hears);
    }
    if (c.currentTime >= this.detailAt && !state.boss && !state.paused && this.level > 0.5 && typeof state.act === 'number') {   // (they are of rooms: a bed with a name is out of doors)
      this.detailAt = c.currentTime + 16 + 11 * rnd();
      sfx.roomDetail(this.level);
    }
    if (this.level < 0.01) return;
    const t = c.currentTime, list = ONCE[this.act] || [];
    for (let i = 0; i < list.length; i++) {
      const e = list[i];
      if (t < this.next[i]) continue;
      this.next[i] = t + e.every[0] + (e.every[1] - e.every[0]) * rnd();
      const k = (e.when ? e.when(state) : 1) * (1 - (state.hears?.hush ?? 0));
      if (k > 0 && (k >= 1 || rnd() < k)) this.once(e, listener, k, state);
    }
  }

  // a gust stirred a piece (ambient.js 'stir'): this act's one-shot that piece makes, from where it is, rate-limited
  stir(name, pos, listener) {
    const e = (ONCE[this.act] || []).find((x) => x.stir && name.replace(/(\.\d+|_\d+)+$/, '') === x.stir), t = this.ctx.currentTime;
    if (!e || this.level < 0.01 || t < (this.stirred[e.name] ?? -Infinity) + e.stirGap) return false;
    this.stirred[e.name] = t;
    return this.once({ ...e, at: [pos.x, pos.y, pos.z] }, listener);
  }

  // play one one-shot now (stories call it directly): placed at e.at, quieter the further the jelly is
  // (what `moves` goes from its side to another by itself: `play` is told the side, and it is not put there)
  once(e, listener = null, k = 1, state = null) {
    if (typeof e === 'string') e = (ONCE[this.act] || []).find((x) => x.name === e);
    if (!e) return false;
    const c = this.ctx;
    let near = 1, pan = 0;
    if (e.at && listener) {
      const dx = e.at[0] - listener.x, dz = e.at[2] - listener.z, d = Math.hypot(dx, dz);
      near = Math.max(0, 1 - d / e.reach); near *= near;
      pan = d > 0.05 ? Math.max(-0.8, Math.min(0.8, (dx * listener.rx + dz * listener.rz) / Math.max(d, 1) * 0.9)) : 0;
    }
    if (near < 0.01) return false;   // too far to hear: make nothing
    const g = c.createGain(); g.gain.value = e.level * near * k * LOOK.num('ambience-once', 1);
    let tail = g;
    if (c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = e.moves ? 0 : pan; g.connect(p); tail = p; }
    tail.connect(this.bus);
    // What is over is unplugged. Chrome goes on working out every node that has mixed two things, silent or not, for as long as it is plugged in:
    // left so, a Boss fight's hundreds of sounds pile up until the sound skips
    const t = c.currentTime; this.playing = this.playing.filter((p) => p.end > t || p.tail.disconnect()); this.playing.push({ tail, end: t + (e.long ?? 10) + 2 });
    this.noise ||= this.makeNoise();
    e.play(c, g, c.currentTime + 0.02, this.noise, pan, state);
    if (e === FRIDGE_KICK && BEDS[this.act]?.includes(FRIDGE)) {
      // The compressor catches, then settles back into its steady hum.
      const motor = this.layers[BEDS[this.act].indexOf(FRIDGE)];
      motor.busy = c.currentTime + 9;
      motor.gain.setTargetAtTime(motor.level * 1.32, c.currentTime + 0.1, 0.4);
      motor.gain.setTargetAtTime(motor.level, c.currentTime + 3, 1.4);
    }
    this.fired.push({ name: e.name, near, pan });
    if (this.fired.length > 64) this.fired.shift();
    return true;
  }
}
