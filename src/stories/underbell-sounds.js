// Stories: the Underbell's sounds (sfx.under… in src/sfx.js), drawn offline and measured, worked out alone and with their recordings
// (pack boss-underbell) over them: that they play, that a phone's speaker can carry them, and that the ones with a time keep it.
import { cueLog, freeVoices, sfx } from '../sfx.js';
import { fetchPacks, fresh, ok, story } from './kit.js';

const R = 48000;
let copies = 0;
export const freshSfx = () => import(`../sfx.js?underbell=${++copies}`);
// every one as the fight calls it: [its arguments, the longest it may be heard (s), 1 when it is an attack of hers or its tell]
const ALL = {
  underHush: [[], 3.4], underDrain: [[2.5], 2.5], underWake: [[], 3.5], underLampOn: [[0], 2], underLampOff: [[7], 1], underOut: [[2], 2, 1], underIn: [[2], 2, 1],
  underRise: [[1], 1, 1], underFall: [[0.1], 1, 1], underDrag: [[0.9], 0.9, 1], underToll: [[], 3, 1], underTollBack: [[], 1.6, 1], underSeeds: [[], 1, 1], underSeedsBack: [[1.4], 1.4, 1],
  underClose: [[], 1, 1], underTear: [[0], 1.1, 1], underRoll: [[2.6], 2.6, 1], underSpokes: [[1.6], 1.6, 1], underDrop: [[], 1.5, 1], underSnap: [[], 0.8, 1], underStab: [[1], 0.4, 1], underBurst: [[], 0.8, 1],
  underKept: [[], 1.5], underHold: [[3], 3], underSleepers: [[], 2, 1], underHeal: [[], 1.2, 1], underHurt: [[], 0.9], underFree: [[], 4.2], underBeat: [[], 2.3], underBloom: [[5], 5], underSoul: [[0], 1.7],
};
// each call ([name, args, seconds]; a name may be a list of calls made together) drawn in its own stretch of one offline render: its peak,
// the share of its energy above 400 Hz (a high-pass, as sounds.html measures a take), how loud that part alone is in its loudest tenth of a second (`phone`,
// RMS: all a phone's speaker plays of it), its loudest 50 ms as a whole (`fifty`, mean square), its nodes, and how loud it is from a to b
// (`pack`: with this pack's recordings in)
export async function draw(calls, pack = null) {
  const S = await freshSfx(), from = []; let n = 0; if (pack) { S.unlock(); if (!await S.loadPack(pack)) throw new Error(`${pack} did not load`); await S.audio().ctx.close(); }
  for (const [, , secs] of calls) { from.push(n); n += secs + 0.3; }
  const c = new OfflineAudioContext(2, Math.ceil(n * R), R), mix = c.createGain(), both = c.createChannelMerger(2), high = c.createBiquadFilter(), { when } = S.preview(c, mix);
  high.type = 'highpass'; high.frequency.value = 400; both.connect(c.destination); mix.connect(both, 0, 0); mix.connect(high).connect(both, 0, 1);
  let made = 0; for (const k of ['createOscillator', 'createBufferSource']) { const real = c[k].bind(c); c[k] = () => { made++; return real(); }; }
  const nodes = [], play = ([name, args], i) => { made = 0; when(from[i] + 0.05); if (Array.isArray(name)) name.forEach(([f, ...a]) => S.sfx[f](...a)); else S.sfx[name](...args); nodes[i] = made; };
  calls.forEach((call, i) => (i ? c.suspend(from[i]).then(() => { S.freeVoices(); play(call, i); c.resume(); }) : play(call, i)));      // (each as its turn comes: only so many recorded takes may sound at once)
  const got = await c.startRendering(), all = got.getChannelData(0), hi = got.getChannelData(1);
  return calls.map(([name, , secs], i) => {
    const a = Math.round((from[i] + 0.05) * R), cut = (d) => d.subarray(a, a + Math.round((secs + 0.2) * R)), d = cut(all), energy = (x) => x.reduce((s, v) => s + v * v, 0);
    const loud = (t0, t1) => { let m = 0; for (let k = Math.max(0, Math.round(t0 * R)); k < Math.min(d.length, t1 * R); k++) m = Math.max(m, Math.abs(d[k])); return m; };
    let phone = 0; const h = cut(hi), w = R / 10; for (let k = 0; k + w <= h.length; k += w / 4) phone = Math.max(phone, Math.sqrt(energy(h.subarray(k, k + w)) / w));
    let fifty = 0; const f = R / 20; for (let k = 0; k + f <= d.length; k += f / 10) fifty = Math.max(fifty, energy(d.subarray(k, k + f)) / f);
    return { name, fifty, nodes: nodes[i], peak: loud(0, secs + 0.2), share: energy(h) / energy(d), phone, loud, after: loud(secs, secs + 0.2) };
  });
}

story('sound/underbell-sounds-play-when-on-and-never-when-off', {
  about: 'Every sound of the Underbell plays with sound on, plays only once when asked for twice at once, and makes nothing (and never throws) before the first tap or while muted; the list these stories check is every one there is.',
  setup() { fresh({ bubbles: false }); },
  async play() {
    const S = await freshSfx(), live = await freshSfx(), names = Object.keys(S.sfx).filter((k) => /^under[A-Z]/.test(k)), bad = [];
    for (const k of names) S.sfx[k]();                                       // before the first tap: no sound, no error
    live.unlock(); for (const k of names) live.sfx[k](...ALL[k][0]);           // the page's own kind of context
    const c = new OfflineAudioContext(1, R, R), { when } = S.preview(c, c.destination); let made = 0;
    for (const k of ['createOscillator', 'createBufferSource']) { const real = c[k].bind(c); c[k] = () => { made++; return real(); }; }
    const count = (k, ...a) => { made = 0; S.sfx[k](...a); return made; };
    for (const k of names) {
      when(0.05); const on = count(k, ...ALL[k][0]), again = count(k, ...ALL[k][0]);
      when(0.05); const plain = count(k); when(0.05); S.setMuted(true); const off = count(k, ...ALL[k][0]); S.setMuted(false);
      if (!on || again || !plain || off) bad.push({ k, on, again, plain, off });
    }
    await live.audio()?.ctx.close();
    return ok(names.length === Object.keys(ALL).length && !bad.length, { sounds: names.length, bad });
  },
});

story('sound/underbell-sounds-carry-on-a-phone-and-never-clip', {
  about: 'Every sound of the Underbell can be heard and stays far from clipping, alone or with the others of its moment; an attack of hers and its tell have at least 85% of their energy above 400 Hz, where a phone\'s speaker plays, and the rest at least 45%; each is over when it should be, and none takes more than 24 voices to make.',
  setup() { fresh({ bubbles: false }); },
  async play() {
    const names = Object.keys(ALL), made = await draw(names.map((k) => [k, ...ALL[k]])), bad = [];
    for (const m of made) if (!(m.peak > 0.015 && m.peak < 0.35 && m.share >= (ALL[m.name][2] ? 0.85 : 0.45) && m.after < m.peak * 0.01 && m.nodes <= 24)) bad.push({ name: m.name, peak: m.peak, share: m.share, after: m.after, nodes: m.nodes });
    const piles = await draw([[[0, 1, 2, 3].map((i) => ['underTear', i]).concat([['underRoll'], ['underHurt']]), [], 3], [[['underDrop'], ['underSnap'], ['underBurst'], ['underStab'], ['underFall'], ['underHurt']], [], 2], [[0, 1, 2, 3, 4, 5, 6, 7].map((i) => ['underLampOn', i]), [], 2]]);
    return ok(!bad.length && piles.every((p) => p.peak < 0.9), { bad, piles: piles.map((p) => +p.peak.toFixed(2)) });
  },
});

story('sound/underbell-sounds-keep-their-time', {
  about: 'A sound of the Underbell told how long to last is silent from then on, short or long; her breath in, the held breath and the Toll coming home get louder and stop dead; an arm\'s slap lands when it is said to; and when her breath stops there is a second of silence before the Elderbell\'s beat.',
  setup() { fresh({ bubbles: false }); },
  async play() {
    const timed = { underDrain: [1, 3], underOut: [0.8, 3], underIn: [0.8, 3], underDrag: [0.4, 1.5], underSeedsBack: [0.6, 2], underRoll: [1.5, 3.5], underSpokes: [0.8, 3], underHold: [1, 4], underBloom: [2, 6] }, late = [];
    const runs = await draw([...Object.entries(timed).flatMap(([k, l]) => l.map((s) => [k, [s], s])), ['underTollBack', [], 1.6]]);
    for (const m of runs) if (m.after > m.peak * 0.01) late.push(m.name);
    const dead = runs.filter((m) => ['underIn', 'underHold', 'underTollBack'].includes(m.name)).map((m, i) => { const secs = [0.8, 3, 1, 4, 1.6][i]; return +(m.loud(secs - 0.12, secs) / Math.max(m.loud(0, secs * 0.25), 1e-6)).toFixed(1); });
    const falls = (await draw([0.1, 0.6].map((h) => ['underFall', [h], 1.5]))).map((m, i) => { const h = [0.1, 0.6][i]; return +(m.loud(h, h + 0.05) / m.loud(0, h - 0.01)).toFixed(1); });
    const [free] = await draw([['underFree', [], 4.2]]), still = free.loud(0.75, 1.85) / free.peak, beat = free.loud(1.9, 2.2) / free.peak;
    return ok(!late.length && dead.every((k) => k > 2) && falls.every((k) => k > 2) && still < 0.01 && beat > 0.9, { late, dead, falls, still, beat });
  },
});

const HUSH = -27;      // (dB: about where the fight's music sits)
story('sound/underbell-sounds-are-recorded', {
  about: 'With the Underbell\'s recordings in, every role plays its take. The further under the fight\'s music a sound was, the more it comes up (by 0.6 of it, 10 dB at most); the loudest stay as they were, a phone plays no less of any, and nothing clips. A blow is heard as it lands, never before, whatever its time; what builds up is loudest at its end; each root cracks as it comes loose. An arm\'s fall and stab are nearly over by the next blow, which may be 0.29 s behind, and a softer stab is softer. Told how long to last, each is silent from then on.',
  setup() { fresh({ bubbles: false }); },
  async play() {
    const PACK = 'boss-underbell', { roles } = (await (await fetch('/assets/audio/packs.json')).json())[PACK], cues = [...new Set(Object.values(roles).map((r) => r.cue[0]))], calls = cues.flatMap((k) => [0, 1, 2, 3, 4, 5].map(() => [k, ...ALL[k]]));
    const bare = await draw(calls), full = await draw(calls, PACK), of = (all, k) => all.filter((m) => m.name === k), mean = (l, f) => l.reduce((n, m) => n + f(m), 0) / l.length, dB = (l) => 10 * Math.log10(mean(l, (m) => m.fifty)), bad = [];
    for (const k of cues) {
      const b = of(bare, k), f = of(full, k), was = dB(b), up = dB(f) - was, wanted = Math.min(10, Math.max(0, (HUSH - was) * 0.6)), phone = 20 * Math.log10(mean(f, (m) => m.phone) / mean(b, (m) => m.phone)), peak = Math.max(...f.map((m) => m.peak)), after = Math.max(...f.map((m) => m.after / m.peak));
      if (!(Math.abs(up - wanted) < 2 && phone > -2 && peak < 0.4 && after < 0.05)) bad.push({ k, was, up, wanted, phone, peak, after });
    }
    // where each is at its loudest: a blow on its moment, a build-up at its end
    const lands = [['underFall', [0.12], 0.12], ['underFall', [0.24], 0.24], ['underStab', [1], 0], ['underClose', [], 0.03], ['underDrop', [], 0], ['underSnap', [], 0.115], ['underTear', [0], 0.5], ['underTear', [3], 0.5]], off = [];
    (await draw(lands.flatMap(([k, a]) => [0, 1, 2, 3].map(() => [k, a, 1.5])), PACK)).forEach((m, i) => { const at = lands[i >> 2][2], hit = m.loud(at - 0.012, at + 0.05) / m.peak, early = at ? m.loud(0, at - 0.03) / m.peak : 0; if (!(hit > 0.75 && early < (m.name === 'underTear' ? 1.2 : 0.75))) off.push({ k: m.name, at, hit, early }); });
    for (const [k, secs] of [['underRise', 1], ['underIn', 0.8], ['underIn', 1.6], ['underIn', 3], ['underTollBack', 1.6], ['underSeedsBack', 1.4]]) { const [m] = await draw([[k, k === 'underTollBack' ? [] : k === 'underRise' ? [1] : [secs], secs]], PACK), end = m.loud(secs * 0.7, secs) / m.loud(0, secs * 0.4); if (!(end > 1.1)) off.push({ k, secs, end }); }
    const tails = [['underFall', 0.1], ['underStab', 0]].map(([k, hit]) => Math.max(...of(full, k).map((m) => m.loud(hit + 0.29, 1) / m.peak))), stab = dB(await draw([0, 1, 2, 3, 4, 5].map(() => ['underStab', [0.6], 0.4]), PACK)) - dB(of(full, 'underStab')), late = [];
    for (const m of await draw(Object.entries({ underDrain: [1, 3], underOut: [0.8, 3], underIn: [0.8, 3], underDrag: [0.4, 1.5], underSeedsBack: [0.6, 2], underRoll: [1.5, 3.5] }).flatMap(([k, l]) => l.map((s) => [k, [s], s])), PACK)) if (m.after > m.peak * 0.05) late.push([m.name, m.after / m.peak]);
    const missing = []; if (!await fetchPacks(PACK)) return ok(false, { loaded: false });
    for (const [role, r] of Object.entries(roles)) { freeVoices(); const log = cueLog(() => 0); sfx[r.cue[0]](...r.cue.slice(1)); cueLog(null); if (!log.some((c) => c.cue === role && c.recorded)) missing.push(role); }
    return ok(cues.length === 19 && !bad.length && !off.length && !late.length && !missing.length && tails.every((v) => v < 0.35) && stab < -2.5, JSON.parse(JSON.stringify({ bad, off, late, missing, tails, stab }, (_, v) => (typeof v === 'number' ? +v.toPrecision(3) : v))));
  },
});

story('sound/underbell-sounds-leave-room-for-the-jellys-hits', {
  about: 'With as many of the Underbell\'s recordings sounding as its busiest moment has, a breath and a moan among them, a hit of the jelly\'s still plays its recording.',
  setup() { fresh({ bubbles: false }); },
  async play() {
    if (!await fetchPacks('boss-underbell', 'jelly-normal')) return ok(false, { loaded: false });
    await new Promise((r) => setTimeout(r, 750));   // an earlier story may have just played them, and each keeps its distance from itself
    freeVoices(); const log = cueLog(() => 0); for (const k of ['underOut', 'underToll', 'underSeeds', 'underTollBack', 'underRise', 'underHurt']) sfx[k](...ALL[k][0]); const hers = log.filter((c) => c.recorded).length; sfx.hit(); const hit = log.filter((c) => c.cue === 'bubble-hit' && c.recorded).length; cueLog(null); freeVoices();
    return ok(hers === 6 && hit === 1, { hers, hit });
  },
});
