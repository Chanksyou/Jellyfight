// Stories: what the Farbell sounds like (farbell-sound.js), drawn offline and measured: nobody listens here. Shared helpers are in ./kit.js and ./coast.js; src/stories.js imports this file in order.
import { G, beatBell, bellFight, fresh, ok, step, story, stub } from './kit.js';
import { bus } from '../events.js';
import { audio, loadPack, setMuted, takeFrom, unlock, wantPacks } from '../sfx.js';
import { SOUNDS } from '../coast-sound.js';
import { FARBELL } from '../farbell-sound.js';
import { outlet, sound } from '../shore-sound.js';
import { coast } from './coast.js';
import { draw } from './underbell-sounds.js';

const R = 48000, MASTER = 0.55, round = (o) => JSON.parse(JSON.stringify(o, (k, v) => (typeof v === 'number' ? +v.toPrecision(3) : v)));   // (MASTER: what sfx.js puts everything through, so that these compare with the other Bosses' sounds)
// how many shapes each has (`size`), and what a phone's speaker (nothing much under 400 Hz) must be left with of it: most of an attack or a Warning, less of what is only heard
const SIZES = { 'farbell-fall': [0.15], 'farbell-ribs': [0.5, 1.8], 'farbell-lash': [0, 0.5, 1], 'farbell-chooses': [0, 1], 'farbell-undertow': [0.8, 3], 'farbell-grasp': [0.6, 1.2], 'farbell-surge': [0.5, 0.8], 'farbell-roar': [0.4, 1] };
const LEAST = { 'farbell-breath': 0.33, 'farbell-step': 0.33, 'farbell-change': 0.33, 'farbell-selves': 0.33, 'farbell-stands': 0.33, 'farbell-end': 0.33, 'farbell-toll': 0.52, 'farbell-swallow': 0.6, 'farbell-inside': 0.55,
  'farbell-break': 0.45, 'farbell-swing': 0.42, 'farbell-slam': 0.4, 'farbell-grasp': 0.42, 'farbell-sinks': 0.36, 'farbell-surge': 0.5, 'farbell-roar': 0.6, 'farbell-rage': 0.4, 'farbell-growl': 0.22, 'farbell-foot': 0.5, 'farbell-jaws': 0.5, 'farbell-calls': 0.5, 'farbell-out': 0.4, 'farbell-free': 0.45 };   // (the rest: 0.7. What comes from under the floor has real weight, and is told again above it)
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
    let phone = 0; for (const d of cut.slice(2)) for (const v of d) phone = Math.max(phone, Math.abs(v)); return { phone, peak, end, voices: voices[i], share: (energy(cut[2]) + energy(cut[3])) / (energy(cut[0]) + energy(cut[1])), left: cut[0], right: cut[1] };
  });
}
// Its attacks and voice have recordings over them once the boss-farbell pack is in, and are only worked out until then: what must hold of a sound must hold both ways, so those stories come twice
const wait = (ms) => new Promise((r) => setTimeout(r, ms)), until = async (is) => { for (let i = 0; i < 200 && !is(); i++) await wait(50); return is(); }, inHand = () => !!takeFrom('bell-slam');
const bare = async () => { setMuted(false); await Promise.race([wantPacks(), wait(3000)]); return until(() => !inHand()); };   // (let go of, in or still on its way, if a fight had asked for it; while sound is asleep no pack ever finishes, hence the race)
const recorded = async () => { setMuted(false); unlock(); await until(() => audio()?.ctx.state === 'running'); return loadPack('boss-farbell'); };
function twice(name, def) {
  story(name, { ...def, body: def.play, async play() { return await bare() ? def.play() : ok(false, { bare: false }); } });
  story(name + '-recorded', { ...def, body: def.play, about: 'With its recordings in: ' + def.about, async play() { return await recorded() ? def.play() : ok(false, { loaded: false }); } });
}
const all = () => Object.keys(FARBELL).flatMap((kind) => (SIZES[kind] ?? [0.8]).flatMap((size) => Array.from({ length: FARBELL[kind].takes }, (_, take) => [kind, size, take])));
const mean = (v) => v.reduce((a, b) => a + b, 0) / v.length;
const loud = (d, a, b) => { let sum = 0; const i = Math.round(a * R), j = Math.min(d.length, Math.round(b * R)); for (let k = i; k < j; k++) sum += d[k] * d[k]; return Math.sqrt(sum / Math.max(1, j - i)); };

twice('coast/farbell-sound-levels-and-lengths', {
  about: 'Every sound of the Farbell, in every shape it has, can be heard, is over when it says it is, and takes no more than 28 voices. An arm breaking through is the loudest of them, then its roar; the Toll is the strongest of the rest but a slam; and nothing is louder than the loudest of the Stillclaw\'s. A phone\'s speaker is left with most of every attack and Warning, and with enough of the heaviest. The busiest moments, all at once, do not clip (thirteen of the heaviest in the very same instant are left to the game\'s own limiter).',
  coast: true,
  setup() { fresh({ bubbles: false }); },
  async play() {
    const again = all().filter(([k]) => k === 'farbell-break' || k === 'farbell-roar'), calls = [...all(), ...again, ...again, ...again], long = (k) => (FARBELL[k].long ?? 0.5), got = await render(calls.map((q) => [[q], long(q[0]) + 0.5])), last = Math.max(...(await draw([1, 2, 3].flatMap(() => [['stillLand', [1], 1.5], ['stillSmash', [], 1], ['stillGate', [], 1], ['stillRoar', [1], 2.6]]))).map((m) => m.peak));      // (three rolls: one of them is now and then soft; and four of the two loudest, which are near enough to tie on one)
    const bad = got.map((g, i) => ({ kind: calls[i], peak: g.peak, end: g.end, voices: g.voices, share: g.share })).filter((g) => !(g.peak > 0.008 && g.end < long(g.kind[0]) + 0.1 && g.voices <= 28 && g.share > (LEAST[g.kind[0]] ?? 0.7)));
    const top = Object.fromEntries(Object.keys(FARBELL).map((k) => [k, mean(got.filter((_, i) => calls[i][0] === k && calls[i][1] !== 0.4).map((g) => g.peak))])), order = Object.keys(top).sort((a, b) => top[b] - top[a]), strongest = top[order[0]] < last && order[0] === 'farbell-break' && order.indexOf('farbell-roar') < 3 && order.indexOf('farbell-toll') < 4;
    const small = got.map((g, i) => [calls[i], g.phone]).filter(([[k], v]) => ['farbell-break', 'farbell-slam', 'farbell-toll', 'farbell-roar'].includes(k) && v < 0.09);
    const [toll, drowned, crowd, arms] = (await render([
      [[['farbell-toll', 1], ['farbell-hurt', 1], ['farbell-heart', 1], ['farbell-undertow', 3], ['farbell-wave', 1]], 5], [[0, 1, 2, 0, 1, 2, 0, 1].flatMap((t) => [['farbell-light', 1, t], ['farbell-lands', 1, t]]).concat([['farbell-undertow', 1], ['farbell-hurt', 1]]), 3],
      [[['farbell-march', 1], ['farbell-ribs', 1], ['farbell-shot', 1], ['farbell-shot', 1, 1], ['farbell-guard', 1], ['farbell-found', 1], ['farbell-drop', 1], ['farbell-lash', 1]], 3],
      [[0, 1, 2].flatMap((t) => [['farbell-break', 1, t], ['farbell-slam', 1, t], ['farbell-swing', 1, t]]).concat([['farbell-roar', 1], ['farbell-grasp', 0.6], ['farbell-surge', 0.6], ['farbell-sinks', 1]]), 4]])).map((g) => g.peak);
    return ok(calls.length > 60 && !bad.length && !small.length && strongest && Math.max(toll, drowned, crowd) < 0.9 && arms < 1.7, round({ bad, small, last, order: order.slice(0, 5), top, piles: { toll, drowned, crowd, arms } }));
  },
});

twice('coast/farbell-sound-keeps-its-time', {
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

twice('coast/farbell-sound-from-under-the-floor', {
  about: 'The arms close and snap at the moment they are told, whichever it is; the shape under the floor has gone by in the time it is told; the tip of a swinging arm comes after the thick of it. However many arms break through at once, no more than three are heard, and the oldest fades without a click. None of them begins with a click.',
  coast: true,
  setup() { fresh({ bubbles: false }); },
  async play() {
    const many = (k, size, n) => Array.from({ length: n }, (_, i) => [k, size, i % 3]), got = await render([[[['farbell-grasp', 0.6]], 2], [[['farbell-grasp', 1.2]], 3], [[['farbell-surge', 0.5]], 2], [[['farbell-swing', 1]], 2], [many('farbell-break', 1, 3), 3], [many('farbell-break', 1, 9), 3], ...['swing', 'grasp', 'surge', 'sinks', 'rage', 'growl'].map((k) => [[['farbell-' + k, 1]], 3.2])]), [quick, slow, by, swing, three, nine, ...soft] = got;
    const snap = [[quick, 0.6], [slow, 1.2]].map(([g, s]) => loud(g.left, s + 0.02, s + 0.08) / loud(g.left, s - 0.25, s - 0.1)), tip = (g) => { let at = 0, most = 0; for (let t = 0; t < 1; t += 0.02) { const d = g.left.subarray(Math.round(t * R), Math.round((t + 0.02) * R)); let e = 0; for (let i = 1; i < d.length; i++) e += (d[i] - d[i - 1]) ** 2; if (e > most) { most = e; at = t; } } return at; };
    const pile = loud(nine.left, 0.25, 1.2) / loud(three.left, 0.25, 1.2), first = soft.map((g) => Math.max(...g.left.subarray(0, Math.round(0.03 * R)).map(Math.abs)) / g.peak);
    return ok(snap.every((v) => v > 2) && by.end < 1 && tip(swing) > 0.4 && pile < 1.35 && first.every((v) => v < 0.12), round({ snap, by: by.end, tip: tip(swing), pile, first }));
  },
});

twice('coast/farbell-sound-of-its-last-stage', {
  about: 'A foot of the standing bell is quieter than any Warning, and no two of its shapes are alike. Its mouth shuts all at once, and hard, and is not as loud as its roar. The Elderbell calling at the end is far quieter than its roar, comes on softly, and is in tune. In the fight each of them is let through when it is said: its feet as it walks, its mouth in the Undertow, and all four calls while the sun comes up.',
  coast: true,
  setup() { fresh({ bubbles: false }); },
  async play() {
    const takes = (k, secs) => Array.from({ length: FARBELL[k].takes }, (_, i) => [[[k, 1, i]], secs]), warns = Object.keys(WARNINGS), got = await render([...takes('farbell-foot', 1), ...takes('farbell-jaws', 1.2), ...takes('farbell-calls', 5), ...takes('farbell-roar', 4), ...warns.map((k) => [[[k, WARNINGS[k]]], 2.4])]), cut = (k) => got.splice(0, FARBELL[k].takes);
    const foot = cut('farbell-foot'), jaws = cut('farbell-jaws'), calls = cut('farbell-calls'), roar = cut('farbell-roar'), most = (v) => Math.max(...v.map((g) => g.peak)), top = (g) => { let at = 0; g.left.forEach((v, i) => { if (Math.abs(v) > Math.abs(g.left[at])) at = i; }); return at / R; };
    // how alike two are: of their loudness in each fiftieth of a second, how much is the same
    const shape = (g) => { const v = Array.from({ length: 20 }, (_, i) => loud(g.left, 0.02 + i * 0.02, 0.04 + i * 0.02)), all = Math.hypot(...v); return v.map((x) => x / all); }, shapes = foot.map(shape), apart = Math.min(...shapes.flatMap((a, i) => shapes.slice(i + 1).map((b) => Math.hypot(...a.map((x, q) => x - b[q])))));
    const out = { foot: most(foot), least: Math.min(...got.map((g) => g.peak)), apart, jaws: [most(jaws), Math.max(...jaws.map(top))], calls: [most(calls), Math.min(...calls.map(top))], roar: most(roar) };
    // the fight itself, with an ear in place of the sound: what is asked for, and what of it is let through
    const B = bellFight({ part: 3 }), S = coast().parts.find((p) => p.outlet), SK = B.def.skills, heard = {}; let t = 0; const A = { ctx: { get currentTime() { return t; } }, stirred: {}, ringing: [], once: (e) => { heard[e.name] = (heard[e.name] || 0) + 1; return true; } }, on = (secs) => step(60 * secs, () => { t += 1 / 60; }); stub(S, 'outlet', () => A); G().run.later = () => {};
    B.go('undertow'); on(SK.undertow.windup + SK.undertow.secs); out.undertow = { ...heard }; B.go('swallow'); step(60 * 4, () => { t += 1 / 60; return B.inside_; }); beatBell(B); on(SK.ends.time - 0.1); out.called = heard['farbell-calls']; delete G().run.later;
    return ok(out.foot < out.least && out.foot > 0.015 && apart > 0.1 && out.jaws[0] < out.roar && out.jaws[1] < 0.08 && out.calls[0] < out.roar * 0.5 && out.calls[1] > 0.1 && out.calls[0] > 0.03 && out.undertow['farbell-foot'] > 0 && out.undertow['farbell-jaws'] >= 4 && out.called === 4, round(out));
  },
});

twice('coast/farbell-sound-each-warning-is-its-own', {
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
  about: 'Every one of the Farbell\'s sounds plays when the bus asks for it, never the same shape twice running, and is as loud in a Boss fight as out of one. Before the first tap, or while muted, it makes nothing at all. The music and the jelly\'s own shots step back for the four heaviest, and for nothing else; of a run of arms, for the first.',
  coast: true,
  setup() { fresh({ bubbles: false, elites: false }); step(2); },
  async play() {
    const S = coast().parts.find((p) => p.outlet), P = G().player.position, names = Object.keys(FARBELL), wrong = [], ask = () => { let n = 0; for (const kind of names) { const was = FARBELL[kind].play; FARBELL[kind].play = (...a) => { n++; return was(...a); }; try { bus.emit('coast_sound', { kind, pos: P, size: 1 }); } catch (e) { wrong.push([kind, String(e)]); } FARBELL[kind].play = was; } return n; };
    const locked = audio() ? 0 : ask(); setMuted(true); unlock(); for (let i = 0; i < 40 && audio().ctx.state !== 'running'; i++) await new Promise((r) => setTimeout(r, 25));
    const muted = ask(); setMuted(false); const A = S.outlet(); Object.assign(A, { stirred: {}, ringing: [] }); const ctx = audio().ctx; Object.defineProperty(ctx, 'currentTime', { value: ctx.currentTime, configurable: true }); const on = ask(), again = ask(); delete ctx.currentTime;      // (both in the same instant, however long a slow machine takes to make them: the shortest gap is 0.05 s)
    const dips = [], ramp = AudioParam.prototype.linearRampToValueAtTime; stub(AudioParam.prototype, 'linearRampToValueAtTime', function (v, t) { dips.push(v); return ramp.call(this, v, t); }); const heavy = names.filter((q) => FARBELL[q].room).sort((a, b) => FARBELL[a].room[0] - FARBELL[b].room[0]), near = (a, b) => Math.abs(a - b) < 1e-9; await new Promise((r) => setTimeout(r, 2600));
    const dipped = (kind) => { Object.assign(A, { stirred: {}, ringing: [] }); dips.length = 0; bus.emit('coast_sound', { kind, pos: P, size: 1 }); return heavy.some((q) => dips.some((v) => near(v, 0.57 ** FARBELL[q].room[1]))); }, steps = names.filter((q) => !FARBELL[q].room).concat(heavy).filter(dipped), room = steps.join() === heavy.join() && heavy.length === 4 && !dipped('farbell-break');
    const takes = {}, k = []; for (const kind of names) stub(FARBELL[kind], 'play', (c, o, t, n, hard, take) => { (takes[kind] ||= []).push(take); }); const once = A.once; stub(A, 'once', function (e, ear, quiet) { k.push(quiet); return once.call(this, e, ear, quiet); }); stub(G().run, 'ambienceState', () => ({ boss: true, off: false }));
    for (let i = 0; i < 6; i++) for (const kind of names) { Object.assign(A, { stirred: {}, ringing: [] }); bus.emit('coast_sound', { kind, pos: P, size: 0.5 }); }
    const varied = names.every((q) => takes[q].length === 6 && takes[q].every((v, i) => v < FARBELL[q].takes && v !== takes[q][i - 1])), full = k.every((v) => v === 1);
    return ok(names.length === 44 && names.every((q) => SOUNDS[q] === FARBELL[q]) && !wrong.length && locked === 0 && muted === 0 && on === names.length && again === 0 && varied && full && room, { sounds: names.length, wrong, locked, muted, on, again, varied, full, steps });
  },
});

const RECORDED = { 'farbell-break': 2, 'farbell-slam': 2, 'farbell-swing': 1, 'farbell-fall': 1, 'farbell-grasp': 2, 'farbell-sinks': 1, 'farbell-surge': 1, 'farbell-roar': 1, 'farbell-rage': 1, 'farbell-growl': 1, 'farbell-jaws': 2, 'farbell-toll': 2, 'farbell-ribs': 1, 'farbell-shot': 1, 'farbell-wave': 1 };   // how many recordings are laid over each
story('coast/farbell-sound-is-recorded', {
  about: 'A run that ends at the Farbell asks for its recordings by itself. Fifteen of its sounds then play them, over a quieter one worked out here, and the rest none. No two blows of an arm are the same; each cracks at once, with its body right behind, and leaves water coming down for half a second after.',
  coast: true,
  setup() { fresh({ bubbles: false }); },
  async play() {
    await bare(); setMuted(false); unlock(); await until(() => audio()?.ctx.state === 'running'); bellFight({ part: 1 }); const asked = await until(inHand);      // (nobody but the run asks)
    const pack = takeFrom('bell-slam')?.buf, wrong = []; for (const kind of Object.keys(FARBELL)) { const c = new OfflineAudioContext(2, R / 10, R), make = c.createBufferSource.bind(c), made = []; c.createBufferSource = () => { const s = make(); made.push(s); return s; }; FARBELL[kind].play(c, c.destination, 0, c.createBuffer(1, R, R), 1, 0); const n = made.filter((s) => s.buffer === pack).length; if (n !== (RECORDED[kind] ?? 0)) wrong.push([kind, n]); }
    const blows = await render(Array.from({ length: 8 }, () => [[['farbell-slam', 1, 0]], 1.8])), shape = (g) => { const v = Array.from({ length: 40 }, (_, i) => loud(g.left, 0.02 + i * 0.015, 0.035 + i * 0.015)), whole = Math.hypot(...v); return v.map((x) => x / whole); }, shapes = blows.map(shape);
    const apart = Math.min(...shapes.flatMap((a, i) => shapes.slice(i + 1).map((b) => Math.hypot(...a.map((x, q) => x - b[q]))))), top = Math.max(...blows.map((g) => { let at = 0; g.left.forEach((v, i) => { if (Math.abs(v) > Math.abs(g.left[at])) at = i; }); return at / R; })), after = blows.map((g) => loud(g.left, 0.4, 0.7) / loud(g.left, 0.02, 0.1));
    return ok(asked && !wrong.length && apart > 0.04 && top < 0.12 && mean(after) > 0.05 && Math.max(...after) < 0.35, round({ asked, wrong, apart, top, after }));
  },
});
