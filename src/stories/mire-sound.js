// Stories: what the Sourmere sounds like (ambience.js `BEDS.mire`, `ONCE.mire`; mire.js `hears`), played on bog number 7. Shared helpers are in ./kit.js; src/stories.js imports this file in order.
import { G, fresh, ok, spy, story, stub, step } from './kit.js';
import { Ambience, BEDS, ONCE } from '../ambience.js';
import { BREATH } from '../mire-land.js';
import { sfx } from '../sfx.js';

const mire = () => G().APT.jungle;
const RATE = 16000, HERE = { x: 0, z: 0, rx: 1, rz: 0 }, ROOM = { off: false, boss: false, intensity: 0, paused: false, dawn: 0 };
const QUIET = { water: 0.05, side: 0, calm: 1, gust: 0.2, rain: 0, sour: 0, sourSide: 0, gas: 0.5, wade: 0, her: 0.2, herSide: 0, breath: 0, deep: 0, sigh: 0 };
// `act`'s bed on its own, hearing `hears` for 6 s: how loud the last 4 are, in all and round 5600 Hz (fizz) and 1390 Hz (one toad)
async function render(act, hears) {
  const c = new OfflineAudioContext(3, RATE * 6, RATE), A = new Ambience(c, c.destination), merge = c.createChannelMerger(3);
  A.bus.disconnect(); merge.connect(c.destination); A.bus.connect(merge, 0, 0);
  [[5600, 5], [1390, 40]].forEach(([f, q], i) => { const b = c.createBiquadFilter(); b.type = 'bandpass'; b.frequency.value = f; b.Q.value = q; A.bus.connect(b).connect(merge, 0, i + 1); });
  A.once = () => false;
  A.update(0, { ...ROOM, act, hears }, HERE);
  c.suspend(1).then(() => { A.update(0, { ...ROOM, act, hears }, HERE); c.resume(); });
  const sound = await c.startRendering(), out = {};
  ['all', 'fizz', 'toads'].forEach((k, i) => { let sum = 0, peak = 0; const d = sound.getChannelData(i).subarray(RATE * 2); for (const v of d) { sum += v * v; peak = Math.max(peak, Math.abs(v)); } out[k] = Math.sqrt(sum / d.length); if (!i) out.peak = peak; });
  return out;
}

story('mire/it-has-its-own-sound', {
  about: 'The Sourmere plays its own bed: what reaches the jelly is the fall by the start, the nearest Sourpool, the water it stands in, a bug close by, and the Underbell, drawing her breath in and letting it go.',
  mire: true,
  setup() { fresh({ bubbles: false }); step(2); },   // (the land goes back to sleep on the new night's first frame, after a story that ended in its Boss fight)
  play() {
    const M = mire(), S = G().run.ambienceState(), { land } = M, was = M.t, at = (x, z) => ({ x, y: land.at(x, z), z });
    const hear = (p, t) => { M.t = t; return { ...M.hears(p) }; };
    const fall = land.river.find((q) => q.fall > 1), pool = land.sours[0], by = at(pool.x + pool.edge(0), pool.z), her = at(0.6, 0), [sx, sy, sz] = M.stage.start, start = { x: sx, y: sy, z: sz };
    const there = hear(at(fall.x, fall.z), 30), beside = hear(her, 30), sour = hear(by, 30), begin = hear(start, 30);
    const out = hear(her, BREATH * 8), into = hear(her, BREATH * 8.5);
    const pond = land.river.find((q) => q.y < 0.02 && !q.fall && q.deep > 0.02), wade = hear(at(pond.x, pond.z), 30).wade, dry = begin.wade;
    const calm = hear(her, 70).calm; for (let i = 0; i < 40; i++) { M.weave.spot(M.weave.fear, her.x, her.z, 0.5, 1); M.t += 0.1; M.hears(her); } const hush = M.hears(her).calm, same = M.hears(her) === M.hears(start);
    M.weave.clear(); M.t = was;
    const bed = S.act === 'mire' && !S.off && !!S.hears && !BEDS.mire.some((l) => BEDS[1].includes(l)) && ONCE.mire.length > 0;
    const places = there.water > 0.9 && begin.water > 0.3 && beside.water < 0.15 && sour.sour > 0.9 && begin.sour < 0.5 && beside.her > 0.95 && begin.her < 0.2 && wade === 1 && dry === 0;
    const breath = out.breath > 0.99 && into.breath < -0.99;
    return ok(bed && places && breath && calm > 0.8 && hush < 0.1 && same, { bed, places, breath, there: there.water, begin, beside, sour: sour.sour, wade, dry, calm, hush, same });
  },
});

story('mire/its-bed-follows-what-it-hears', {
  about: 'The bog is quieter than the jungle with nothing about; a bug silences the toads, sour water fizzes only from close by, the Underbell is louder beside her; nothing ever clips. The recordings of rooms stay in the rooms.',
  mire: true,
  setup() { fresh({ bubbles: false }); },
  async play() {
    const J = await render('jungle', QUIET), open = await render('mire', QUIET), bug = await render('mire', { ...QUIET, calm: 0 }), sour = await render('mire', { ...QUIET, sour: 1, gas: 1 }), off = await render('mire', { ...QUIET, sour: 0.4, gas: 1 });
    const far = await render('mire', { ...QUIET, breath: 1 }), her = await render('mire', { ...QUIET, breath: 1, her: 1 }), all = await render('mire', { ...QUIET, water: 1, sour: 1, gas: 1, wade: 1, her: 1, breath: 1 });
    const details = spy(sfx, 'roomDetail'), recordings = (act) => { const c = new OfflineAudioContext(1, 128, RATE), A = new Ambience(c, c.destination), S = { ...ROOM, act, hears: QUIET }, n = details.length; A.update(0, S, HERE); A.detailAt = -1; A.update(0, S, HERE); return details.length - n; };
    const room = recordings(1), bog = recordings('mire');
    const good = open.all < J.all && open.all > 0.002 && bug.toads < open.toads * 0.5 && sour.fizz > open.fizz * 3 && off.fizz < open.fizz * 1.5 && her.all > far.all * 1.2 && all.peak < 0.35;
    return ok(good && room === 1 && bog === 0, { J, open, bug, sour, off, far, her, all, room, bog });
  },
});

story('mire/its-bed-is-light-on-a-phone', {
  about: 'Out of doors, the bed makes only the layers that can be heard: with nothing about, the bog and the jungle leave out the river, the wading, the sour water, her deep breath and the rain; they come when they are heard and go 3 s after. And whatever a bed glides is worked out in steps, not 48,000 times a second.',
  mire: true,
  setup() { fresh({ bubbles: false }); },
  play() {
    let t = 0, on = 0, bus = null, bed = 0; const dear = new Set(), { setTargetAtTime } = AudioParam.prototype;
    const none = { ...QUIET, water: 0, her: 0 }, everything = { ...QUIET, water: 1, rain: 1, sour: 1, gas: 1, wade: 1, her: 1, breath: 1, deep: 1, sigh: 1 };
    stub(AudioParam.prototype, 'setTargetAtTime', function (...a) { if (this !== bus && this.automationRate !== 'k-rate') dear.add(bed); return setTargetAtTime.apply(this, a); });
    for (const P of [OscillatorNode.prototype, AudioBufferSourceNode.prototype]) for (const [k, n] of [['start', 1], ['stop', -1]]) { const f = P[k]; stub(P, k, function (...a) { on += n; return f.apply(this, a); }); }
    const sources = (act) => {
      const c = new OfflineAudioContext(2, 128, RATE), A = new Ambience(c, c.destination); t = 0; on = 0; bed = act; bus = A.bus.gain; A.once = () => false;
      Object.defineProperty(c, 'currentTime', { get: () => t });
      const hear = (hears, secs) => { for (let i = 0; i < secs * 5; i++) { t += 0.2; A.update(0.2, { ...ROOM, act, hears }, HERE); } return on; };
      return [hear(none, 1), hear(everything, 1), hear(none, 5)];
    };
    const bog = sources('mire'), jungle = sources('jungle'); for (const act of [1, 2, 3, 4]) sources(act);
    const light = ([a, b, c]) => a > 0 && b >= a + 4 && c <= a + 3;   // (a toad may have begun its turn meanwhile)
    return ok(light(bog) && light(jungle) && !dear.size, { bog, jungle, dear: [...dear] });
  },
});

let copies = 0;
story('mire/its-small-sounds-stay-small', {
  about: 'Each sound the bog\'s plants, pools and moths make can be heard, is over within 0.8 s, is no louder than the jelly being flung, and is not made again when asked for again at once.',
  mire: true,
  setup() { fresh({ bubbles: false }); },
  async play() {
    const S = await import(`../sfx.js?mire=${++copies}`), names = ['thrown', 'claspTwitch', 'claspSnap', 'swellPop', 'dewStick', 'dewSnap', 'gulp', 'sourSizzle', 'moth'], loud = {}, long = {};
    const c = new OfflineAudioContext(1, RATE * names.length, RATE), P = S.preview(c, c.destination), made = spy(c, 'createGain'); let again = 0;
    names.forEach((n, i) => { P.when(i); S.sfx[n](); const k = made.length; S.sfx[n](); again += made.length - k; });
    const d = (await c.startRendering()).getChannelData(0);
    names.forEach((n, i) => { const s = d.subarray(i * RATE, (i + 1) * RATE); loud[n] = 0; for (let k = 0; k < RATE; k++) { const v = Math.abs(s[k]); loud[n] = Math.max(loud[n], v); if (v > 0.0003) long[n] = k / RATE; } });
    return ok(again === 0 && names.slice(1).every((n) => loud[n] > 0.002 && loud[n] <= loud.thrown * 1.15 && long[n] < 0.8), { again, loud, long });
  },
});
