// Stories: what the Farbell sounds like (farbell-sound.js), drawn offline and measured: nobody listens here. Shared helpers are in ./kit.js and ./coast.js; src/stories.js imports this file in order.
import { G, fresh, ok, step, story, stub } from './kit.js';
import { bus } from '../events.js';
import { audio, setMuted, unlock } from '../sfx.js';
import { SOUNDS } from '../coast-sound.js';
import { FARBELL } from '../farbell-sound.js';
import { outlet, sound } from '../shore-sound.js';
import { coast } from './coast.js';
import { draw } from './underbell-sounds.js';

const R = 48000, MASTER = 0.55, round = (o) => JSON.parse(JSON.stringify(o, (k, v) => (typeof v === 'number' ? +v.toPrecision(3) : v)));   // (MASTER: what sfx.js puts everything through, so that these compare with the other Bosses' sounds)
// how many shapes each has (`size`), and what a phone's speaker (nothing much under 400 Hz) must be left with of it: most of an attack or a Warning, less of what is only heard
const SIZES = { 'farbell-ribs': [0.5, 1.8], 'farbell-lash': [0, 0.5, 1], 'farbell-chooses': [0, 1], 'farbell-undertow': [0.8, 3] };
const SCENERY = ['farbell-breath', 'farbell-step', 'farbell-change', 'farbell-selves', 'farbell-stands', 'farbell-toll', 'farbell-swallow', 'farbell-inside', 'farbell-end'];
const WARNINGS = { 'farbell-ribs': 0.8, 'farbell-leap': 0.7, 'farbell-toll-up': 0.7, 'farbell-light': 0.7, 'farbell-undertow': 0.8, 'farbell-wave-up': 0.7, 'farbell-swallow': 0.7 };
// each of `calls` ([[kind, size, take], ...] together, for `secs`) in its own stretch of one render: both sides of it, how many voices it took, and what of it is above 400 Hz
async function render(calls) {
  let n = 0; const from = calls.map(([, s]) => { const at = n; n += s; return at; }), c = new OfflineAudioContext(4, Math.ceil(n * R), R), mix = c.createGain(), split = c.createChannelSplitter(2), out = c.createChannelMerger(4), f = c.createBiquadFilter(), high = c.createChannelSplitter(2);
  mix.gain.value = MASTER; mix.channelCount = 2; mix.channelCountMode = 'explicit'; f.type = 'highpass'; f.frequency.value = 400; mix.connect(split); mix.connect(f).connect(high); for (const i of [0, 1]) { split.connect(out, i, i); high.connect(out, i, i + 2); } out.connect(c.destination);
  const A = outlet(c, mix), voices = []; let made = 0; for (const k of ['createOscillator', 'createBufferSource']) { const real = c[k].bind(c); c[k] = () => { made++; return real(); }; }
  const go = (i) => { made = 0; A.stirred = {}; for (const [kind, size, take = 0] of calls[i][0]) { const e = SOUNDS[kind]; sound(A, kind, { x: 0, z: 0 }, size, null, 1, 0, { [kind]: { ...e, takes: 1, play: (c_, o, t, noise, hard) => e.play(c_, o, t, noise, hard, take) } }); A.stirred = {}; } voices[i] = made; };
  from.forEach((at, i) => (at ? c.suspend(at).then(() => { go(i); c.resume(); }) : go(i)));
  const s = await c.startRendering(), ch = [0, 1, 2, 3].map((i) => s.getChannelData(i));
  return calls.map(([, secs], i) => {
    const cut = ch.map((d) => d.subarray(Math.round(from[i] * R), Math.round((from[i] + secs) * R))), energy = (d) => d.reduce((q, v) => q + v * v, 0); let peak = 0, end = 0;
    for (const d of cut.slice(0, 2)) for (let j = 0; j < d.length; j++) { const v = Math.abs(d[j]); if (v > peak) peak = v; if (v > 4e-4) end = Math.max(end, j / R); }
    return { peak, end, voices: voices[i], share: (energy(cut[2]) + energy(cut[3])) / (energy(cut[0]) + energy(cut[1])), left: cut[0], right: cut[1] };
  });
}
const all = () => Object.keys(FARBELL).flatMap((kind) => (SIZES[kind] ?? [0.8]).flatMap((size) => Array.from({ length: FARBELL[kind].takes }, (_, take) => [kind, size, take])));
const loud = (d, a, b) => { let sum = 0; const i = Math.round(a * R), j = Math.min(d.length, Math.round(b * R)); for (let k = i; k < j; k++) sum += d[k] * d[k]; return Math.sqrt(sum / Math.max(1, j - i)); };

story('coast/farbell-sound-levels-and-lengths', {
  about: 'Every sound of the Farbell, in every shape it has, can be heard, is over when it says it is, and takes no more than 28 voices. The Toll is the strongest of them, and nothing is louder than the loudest of the Stillclaw\'s. A phone\'s speaker is left with most of every attack and Warning. The busiest moments, all at once, do not clip.',
  coast: true,
  setup() { fresh({ bubbles: false }); },
  async play() {
    const calls = all(), long = (k) => (FARBELL[k].long ?? 0.5), got = await render(calls.map((q) => [[q], long(q[0]) + 0.5])), last = Math.max(...(await draw([['stillThrow', [0.8], 0.8], ['stillSet', [], 0.8], ['stillGate', [], 0.8], ['stillShut', [], 0.6]])).map((m) => m.peak));
    const bad = got.map((g, i) => ({ kind: calls[i], peak: g.peak, end: g.end, voices: g.voices, share: g.share })).filter((g) => !(g.peak > 0.008 && g.peak < last && g.end < long(g.kind[0]) + 0.1 && g.voices <= 28 && g.share > (SCENERY.includes(g.kind[0]) ? 0.33 : 0.7)));
    const top = Object.fromEntries(Object.keys(FARBELL).map((k) => [k, Math.max(...got.filter((_, i) => calls[i][0] === k).map((g) => g.peak))])), strongest = Object.entries(top).every(([k, v]) => k === 'farbell-toll' || v < top['farbell-toll']);
    const [toll, drowned, crowd] = (await render([
      [[['farbell-toll', 1], ['farbell-hurt', 1], ['farbell-heart', 1], ['farbell-undertow', 3], ['farbell-wave', 1]], 5], [[0, 1, 2, 0, 1, 2, 0, 1].flatMap((t) => [['farbell-light', 1, t], ['farbell-lands', 1, t]]).concat([['farbell-undertow', 1], ['farbell-hurt', 1]]), 3],
      [[['farbell-march', 1], ['farbell-ribs', 1], ['farbell-shot', 1], ['farbell-shot', 1, 1], ['farbell-guard', 1], ['farbell-found', 1], ['farbell-drop', 1], ['farbell-lash', 1]], 3]])).map((g) => g.peak);
    return ok(calls.length > 60 && !bad.length && strongest && Math.max(toll, drowned, crowd) < 0.9, round({ bad, last, top, piles: { toll, drowned, crowd } }));
  },
});

story('coast/farbell-sound-keeps-its-time', {
  about: 'The ribs climb for as long as they are told and stop dead, and the undertow is over when it is told to be. Before the Toll, and before the wave, the sound has all but gone; the sea\'s breath leaves nothing after it; and Inside goes on without a dip when it is asked for again.',
  coast: true,
  setup() { fresh({ bubbles: false }); },
  async play() {
    const got = await render([[[['farbell-ribs', 0.5]], 3], [[['farbell-ribs', 1.8]], 3], [[['farbell-undertow', 0.8]], 4], [[['farbell-undertow', 3]], 4], [[['farbell-toll-up', 1]], 2], [[['farbell-wave-up', 1]], 2.5], [[['farbell-breath', 1]], 6], [[['farbell-inside', 1]], 6]]), [short, slow, tug, pull, toll, wave, breath, inside] = got;
    const ribs = [[short, 0.5], [slow, 1.8]].every(([g, s]) => loud(g.left, s * 0.8, s) > 3 * loud(g.left, 0, s * 0.3) && loud(g.left, s + 0.04, s + 0.5) < 1e-4), tide = [[tug, 0.8], [pull, 3]].every(([g, s]) => g.end > s * 0.85 && loud(g.left, s + 0.05, s + 0.5) < 1e-4);
    const hush = [[toll, 1.2], [wave, 1.8]].map(([g, s]) => loud(g.left, s - 0.15, s) / loud(g.left, 0.1, s * 0.4)), after = loud(breath.left, 5.05, 6), ends = [loud(inside.left, 0, 0.6), loud(inside.left, 5, 5.6)], mid = loud(inside.left, 0.6, 5);
    return ok(ribs && tide && hush.every((k) => k < 0.08) && after < 1e-4 && ends.every((v) => v < mid && v > mid * 0.1), round({ ribs, tide, hush, after, ends, mid }));
  },
});

story('coast/farbell-sound-each-warning-is-its-own', {
  about: 'No two of the Farbell\'s Warnings are alike to the ear: in where their sound lies, low to high, and in how it moves and swells, each is much further from every other than it is from itself the next time.',
  coast: true,
  setup() { fresh({ bubbles: false }); },
  async play() {
    // a Warning as an ear has it: how loud each of eight bands is in each sixth of a second, each measured against the whole of it (dB, nothing under -30), for its first 1.3 s
    const hear = async (d) => { const bands = [250, 400, 630, 1000, 1600, 2500, 4000], c = new OfflineAudioContext(bands.length, R * 1.3, R), b = c.createBuffer(1, R * 1.3, R), s = c.createBufferSource(), m = c.createChannelMerger(bands.length); b.copyToChannel(d.subarray(0, b.length), 0); s.buffer = b; bands.forEach((hz, i) => { const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = hz; f.Q.value = 2; s.connect(f).connect(m, 0, i); }); m.connect(c.destination); s.start(); const q = await c.startRendering(), v = bands.flatMap((_, i) => Array.from({ length: 8 }, (__, k) => loud(q.getChannelData(i), k * 0.1625, (k + 1) * 0.1625))), top = Math.max(...v); return v.map((x) => Math.max(-30, 20 * Math.log10(x / top + 1e-9))); };
    const names = Object.keys(WARNINGS), got = await render(names.flatMap((k) => [0, 1].map((take) => [[[k, WARNINGS[k], take]], 2.4]))), heard = []; for (const g of got) heard.push(await hear(g.left.map((v, i) => (v + g.right[i]) / 2)));
    const far = (a, b) => Math.sqrt(a.reduce((s, v, i) => s + (v - b[i]) ** 2, 0) / a.length), own = names.map((_, i) => far(heard[2 * i], heard[2 * i + 1])), pairs = names.flatMap((a, i) => names.slice(i + 1).map((b, j) => { const k = i + 1 + j; return [a, b, Math.min(...[0, 1].flatMap((x) => [0, 1].map((y) => far(heard[2 * i + x], heard[2 * k + y]))))]; })).sort((a, b) => a[2] - b[2]);
    return ok(pairs[0][2] > 1.4 * Math.max(...own) && pairs[0][2] > 6, round({ own: Object.fromEntries(names.map((k, i) => [k, own[i]])), nearest: pairs.slice(0, 4) }));
  },
});

story('coast/farbell-sound-asked-for-on-the-bus', {
  about: 'Every one of the Farbell\'s sounds plays when the bus asks for it, never the same shape twice running, and is as loud in a Boss fight as out of one. Before the first tap, or while muted, it makes nothing at all.',
  coast: true,
  setup() { fresh({ bubbles: false, elites: false }); step(2); },
  async play() {
    const S = coast().parts.find((p) => p.outlet), P = G().player.position, names = Object.keys(FARBELL), wrong = [], ask = () => { let n = 0; for (const kind of names) { const was = FARBELL[kind].play; FARBELL[kind].play = (...a) => { n++; return was(...a); }; try { bus.emit('coast_sound', { kind, pos: P, size: 1 }); } catch (e) { wrong.push([kind, String(e)]); } FARBELL[kind].play = was; } return n; };
    const locked = audio() ? 0 : ask(); setMuted(true); unlock(); for (let i = 0; i < 40 && audio().ctx.state !== 'running'; i++) await new Promise((r) => setTimeout(r, 25));
    const muted = ask(); setMuted(false); const A = S.outlet(); Object.assign(A, { stirred: {}, ringing: [] }); const on = ask(), again = ask();
    const takes = {}, k = []; for (const kind of names) stub(FARBELL[kind], 'play', (c, o, t, n, hard, take) => { (takes[kind] ||= []).push(take); }); const once = A.once; stub(A, 'once', function (e, ear, quiet) { k.push(quiet); return once.call(this, e, ear, quiet); }); stub(G().run, 'ambienceState', () => ({ boss: true, off: false }));
    for (let i = 0; i < 6; i++) for (const kind of names) { Object.assign(A, { stirred: {}, ringing: [] }); bus.emit('coast_sound', { kind, pos: P, size: 0.5 }); }
    const varied = names.every((q) => takes[q].length === 6 && takes[q].every((v, i) => v < FARBELL[q].takes && v !== takes[q][i - 1])), full = k.every((v) => v === 1);
    return ok(names.length === 29 && names.every((q) => SOUNDS[q] === FARBELL[q]) && !wrong.length && locked === 0 && muted === 0 && on === names.length && again === 0 && varied && full, { sounds: names.length, wrong, locked, muted, on, again, varied, full });
  },
});
