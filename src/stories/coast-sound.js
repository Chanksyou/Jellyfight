// Stories: what the Morrowstrand sounds like (ambience.js `BEDS.coast`, `ONCE.coast`; coast.js `hears`; coast-sound.js), played on coast number 7. Nobody listens here: levels and sides are measured. Shared helpers are in ./kit.js and ./coast.js; src/stories.js imports this file in order.
import { G, bareAndRecorded, fresh, ok, step, story, stub, tp } from './kit.js';
import { Ambience, BEDS, ONCE } from '../ambience.js';
import { bus } from '../events.js';
import { audio, setMuted, unlock } from '../sfx.js';
import { SOUNDS } from '../coast-sound.js';
import { FARBELL } from '../farbell-sound.js';
import { outlet, sound } from '../shore-sound.js';
import { PERIOD } from '../coast-swell.js';
import { coast } from './coast.js';

const RATE = 16000, HERE = { x: 0, z: 0, rx: 1, rz: 0 }, ROOM = { off: false, boss: false, intensity: 0, paused: false, dawn: 0 }, part = () => coast().parts.find((p) => p.outlet);
const level = (d, from, to) => { let sum = 0; for (let i = from; i < to; i++) sum += d[i] * d[i]; return Math.sqrt(sum / (to - from)); }, round = (o) => JSON.parse(JSON.stringify(o, (k, v) => (typeof v === 'number' ? +v.toPrecision(3) : v)));
// what the jelly hears standing at (x, z), looking north, `t` s into the night: a copy
const hear = (x, z, t = 30) => { const M = coast(), was = [M.t, M.yaw, M.swell.time]; M.t = t; M.yaw = 0; M.swell.time = t; if (M.heard) M.heard.t = -1; const H = { ...M.hears({ x, y: 0, z }) }; [M.t, M.yaw, M.swell.time] = was; return H; };
// the bed on its own for `secs`, hearing hears(t): how loud each quarter second of it is, on each side, and its loudest sample
async function bed(act, hears, secs) {
  const c = new OfflineAudioContext(2, RATE * secs, RATE), A = new Ambience(c, c.destination); A.once = () => false;
  const now = (t) => A.update(0, { ...ROOM, act, hears: hears(t) }, HERE); now(0); for (let t = 0.125; t < secs; t += 0.125) c.suspend(t).then(() => { now(t); c.resume(); });
  const s = await c.startRendering(), [l, r] = [0, 1].map((i) => s.getChannelData(i)), q = RATE / 4, each = (d) => Array.from({ length: secs * 4 }, (_, k) => level(d, k * q, (k + 1) * q)), left = each(l), right = each(r); let peak = 0; for (const d of [l, r]) for (const v of d) peak = Math.max(peak, Math.abs(v));
  return { loud: left.map((v, i) => Math.hypot(v, right[i])), left, right, peak, all: Math.hypot(level(l, RATE * 2, l.length), level(r, RATE * 2, r.length)) };
}
const beach = () => { const M = coast(), E = M.listenTo(); return E.surf.filter((q) => q.tall > 0.7).sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z))[0]; };

story('coast/it-has-its-own-sound', {
  about: 'The Morrowstrand plays its own bed. The sea is loudest beside it and fades inland; the Well is heard only near the middle; each high ground and each place is heard where it is and nowhere else; the river where it runs.',
  coast: true,
  setup() { fresh({ bubbles: false }); },
  play() {
    const M = coast(), S = G().run.ambienceState(), { land } = M, b = beach(), by = hear(b.x, b.z), mid = hear(0.3, 0), kinds = [...land.tops.map((t) => [t.make, t]), ...land.places.map((p) => [p.kind, p])], on = kinds.map(([k, p]) => ({ k, h: hear(p.x, p.z) })), river = land.river[Math.floor(land.still / 2)], r = hear(river.x, river.z);
    const own = S.act === 'coast' && !S.off && !!S.hears && BEDS.coast.length > 12 && ONCE.coast.length > 3, own1 = on.every(({ k, h }) => h[k] === 1 && kinds.every(([o]) => o === k || h[o] < 0.5)), sided = on.every(({ h }) => Object.entries(h).every(([k, v]) => Number.isFinite(v) && (!/[sS]ide$/.test(k) || Math.abs(v) <= 1)));
    const sea = by.surf > 0.8 && by.surf > mid.surf * 2.5 && by.sea > mid.sea, well = mid.well > 0.9 && by.well < 0.2, runs = r.water > 0.7 && mid.water < r.water;
    return ok(own && own1 && sided && sea && well && runs, round({ own, own1, sided, by, mid, water: [r.water, mid.water] }));
  },
});

story('coast/a-wave-is-heard-when-it-lands', {
  about: 'Standing by the water, the sound swells and sinks once for each wave that breaks there, at the moment it breaks. In the middle, by the Well, it is a far steady sound. When the long wave draws the sea off the beach goes quiet, and when it comes in it is the loudest thing there. Nothing clips.',
  coast: true,
  setup() { fresh({ bubbles: false }); },
  async play() {
    const M = coast(), b = beach(), secs = 24, at = (t) => ({ ...hear(b.x, b.z, 30 + t), gust: 0.2, calm: 1 }), near = await bed('coast', at, secs), mid = await bed('coast', (t) => ({ ...hear(0.45, 0, 30 + t), gust: 0.2 }), secs);
    // how loud it is as the wave falls (the first second) against just before the next (after 3.9 s), over every wave there is in it
    const s = M.swell, phase = (i) => { const was = s.time; s.time = 30 + (i + 0.5) / 4; const v = s.since(b.x, b.z); s.time = was; return v; }, mean = (B, ok_) => { const v = B.loud.filter((_, i) => i > 8 && ok_(phase(i))); return v.reduce((q, a) => q + a, 0) / v.length; };
    const swing = [near, mid].map((B) => mean(B, (p) => p > 0.1 && p < 1.3) / mean(B, (p) => p > 3.9 && p < PERIOD - 0.6)), dry = await bed('coast', (t) => ({ ...at(t), drawn: 1, crash: 0, wash: 0, back: 0 }), 8), long = await bed('coast', (t) => ({ ...at(t), surge: 1 }), 8);
    return ok(swing[0] > 1.45 && swing[1] < swing[0] * 0.75 && dry.all < near.all * 0.5 && long.all > near.all * 1.2 && near.all > mid.all && Math.max(near.peak, long.peak) < 0.4 && mid.all > 0.001, round({ swing, by: Array.from({ length: 11 }, (_, k) => mean(near, (p) => Math.floor(p * 2) === k)), hears: [0, 1, 2, 3, 4, 5].map((k) => { const h = at(k); return [h.surf, h.crash, h.wash, h.back]; }), near: near.all, mid: mid.all, dry: dry.all, long: long.all, peak: [near.peak, long.peak] }));
  },
});

story('coast/each-small-sound-is-heard-where-it-is', {
  about: 'Everything the strand\'s animals and hazards ask for on the bus makes a sound: on its own side, none past its reach, none clipping, never the same shape twice running, and over when it says it is. What it does not know, it ignores.',
  coast: true,
  setup() { fresh({ bubbles: false, elites: false }); step(2); },
  async play() {
    const P = G().player.position, names = Object.keys(SOUNDS).filter((k) => !(k in FARBELL)), T = 8, plays = [...names.map((k) => [k, 1]), ['crab-click', -1], ['crab-click', -20], ['a-whistle', 0]], c = new OfflineAudioContext(2, RATE * T * plays.length, RATE), A = outlet(c, c.destination), e = G().tpc.camera.matrixWorld.elements; stub(part(), 'outlet', () => A);
    plays.forEach(([kind, d], i) => c.suspend(i * T).then(() => { bus.emit('coast_sound', { kind, pos: { x: P.x + e[0] * d, y: P.y, z: P.z + e[2] * d }, size: 0.8 }); c.resume(); }));
    const s = await c.startRendering(), got = plays.map(([kind], i) => { let peak = 0, end = 0; const [l, r] = [0, 1].map((k) => { const q = s.getChannelData(k).subarray(i * T * RATE, (i + 1) * T * RATE); for (let j = 0; j < q.length; j++) { const v = Math.abs(q[j]); peak = Math.max(peak, v); if (v > 4e-4) end = Math.max(end, j / RATE); } return level(q, 0, q.length); }); return { kind, peak, end, l, r }; });
    // (0.0015 is only `there at all`: silence is 0. The quietest, a step in sand, comes to about 0.002, a little more or less with the roll)
    const known = got.slice(0, names.length), [left, past, no] = got.slice(names.length), heard = known.filter((g) => !(g.peak > 0.0015 && g.peak < (SOUNDS[g.kind].recorded ? 0.45 : 0.3) && g.r > g.l && g.end < Math.max(0.6, SOUNDS[g.kind].long ?? 0) + 0.8));
    const takes = {}; for (const k of names) stub(SOUNDS[k], 'play', (c_, o, t, n, hard, take) => { (takes[k] ||= []).push(take); }); for (let i = 0; i < 6; i++) for (const kind of names) { A.stirred = {}; A.ringing = []; bus.emit('coast_sound', { kind, pos: P, size: 0.5 }); }
    const varied = names.every((k) => takes[k].length === 6 && takes[k].every((v, i) => v < SOUNDS[k].takes && (SOUNDS[k].takes === 1 || v !== takes[k][i - 1])));
    return ok(!heard.length && left.l > left.r && past.peak === 0 && no.peak === 0 && varied, round({ wrong: heard, left, past: past.peak, no: no.peak, varied }));
  },
});

bareAndRecorded('coast/broodkeeper-sounds-carry', 'elite-broodkeeper', 'keeper-snap', {
  about: 'On a phone\'s small speaker, with nothing under 200 Hz, every threat of the Broodkeeper\'s is still heard. His wind-ups end louder than they begin. A dozen of his spines let go one after another do not clip, nor hush each other.',
  coast: true,
  setup() { fresh({ bubbles: false, elites: false }); },
  async play() {
    const secs = 2, winds = ['draw', 'breath', 'glow', 'creak', 'coil'], names = [...winds, 'roar', 'call', 'tear', 'sip', 'snap', 'blow', 'lash', 'crack', 'swoop', 'spines', 'hiss'], c = new OfflineAudioContext(1, RATE * secs * (names.length + 1), RATE), hp = [0.54, 1.31].map((Q) => new BiquadFilterNode(c, { type: 'highpass', frequency: 200, Q: 20 * Math.log10(Q) })), A = outlet(c, hp[0]);
    hp[0].connect(hp[1]).connect(c.destination); names.forEach((k, i) => c.suspend(i * secs).then(() => { sound(A, `brood-${k}`, HERE, 1, HERE, 1, 0, SOUNDS); c.resume(); }));
    const from = names.length * secs, let_ = []; for (let i = 0; i < 12; i++) c.suspend(from + 0.048 * i).then(() => { let_.push(sound(A, 'brood-quill', HERE, 1, HERE, 1, 0, SOUNDS)); c.resume(); });
    const d = (await c.startRendering()).getChannelData(0), part = (at, a, b) => level(d, Math.round((at + a) * RATE), Math.round((at + b) * RATE)), heard = names.map((k, i) => { let best = 0; for (let t = 0; t < 1.6; t += 0.1) best = Math.max(best, part(i * secs, t, t + 0.1)); return [k, best]; });
    const climbs = winds.map((k, i) => { const end = SOUNDS[`brood-${k}`].long * 0.8; return [k, part(i * secs, end - 0.15, end) / part(i * secs, 0.02, 0.17)]; }), peak = d.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
    return ok(heard.every(([, v]) => v > 0.012) && climbs.every(([, v]) => v > 1.5) && let_.length === 12 && let_.every(Boolean) && peak < 0.45, round({ heard, climbs, let_: let_.length, peak }));
  },
});

story('coast/sand-under-the-jelly', {
  about: 'Dry loose sand hushes under the jelly\'s steps, sand the sea has packed gives a small firm press, and water splashes. A landing is a soft push of sand, or a splash. An Elite letting go is heard from the Well.',
  coast: true,
  setup() { fresh({ bubbles: false, elites: false }); },
  play() {
    const M = coast(), { player, input } = G(), { land } = M, S = part(), asked = []; stub(S, 'play', (what) => { asked.push(what); return false; });
    const flat = (want) => { for (let i = 0; i < 9000; i++) { const x = ((i * 0.618034) % 1) * 6 - 3, z = ((i * 0.754878) % 1) * 6 - 3; if ([0, 0.15, 0.3, 0.45].every((d) => S.under({ x, z: z - d }) === want && land.slope(x, z - d) < 0.3 && !M.taken(x, z - d, 0.05)) && Math.hypot(x, z) > 0.9) return [x, z]; } return null; };
    const walk = ([x, z], n) => { tp(x, land.at(x, z) + 0.01, z, 0); step(3); asked.length = 0; input.keys = new Set(['KeyW']); step(n); input.keys = new Set(); return asked.filter((w) => w.endsWith('-step')); }, drop = ([x, z]) => { tp(x, land.at(x, z) + 0.01, z, 0); player.grounded = false; player.peakY = player.position.y + 0.25; asked.length = 0; step(40); return asked.filter((w) => w.endsWith('-land')); };
    const [dry, damp, wet] = ['sand', 'damp', 'water'].map(flat), steps = [walk(dry, 45), walk(damp, 45), walk(wet, 80)], falls = [dry, wet].map(drop); asked.length = 0; M.wake(0); const woke = [...asked]; M.sleep();
    return ok(steps[0].length > 0 && steps[0].every((w) => w === 'sand-step') && steps[1].includes('damp-step') && steps[2].length > 0 && steps[2].every((w) => w === 'wade-step') && falls[0].includes('sand-land') && falls[1].includes('water-land') && woke.includes('well-breath'), { dry, damp, wet, steps, falls, woke });
  },
});

story('coast/no-sound-no-work', {
  about: 'On a page whose sound has not started yet, or is muted, everything the strand asks for makes nothing at all, and throws nothing. With sound on, the same page makes it.',
  coast: true,
  setup() { fresh({ bubbles: false, elites: false }); step(2); },
  async play() {
    const M = coast(), S = part(), P = G().player.position; let made = 0; const once = Ambience.prototype.once; stub(Ambience.prototype, 'once', function (...a) { made++; return once.apply(this, a); });
    const all = () => { const n = made; for (const kind of [...Object.keys(SOUNDS), 'nothing-of-the-kind']) bus.emit('coast_sound', { kind, pos: P, size: 1 }); bus.emit('coast_sound', { kind: 'crab-click' }); M.wake(0); step(10); M.sleep(); return made - n; };
    const locked = audio() ? 0 : all(); setMuted(true); unlock(); for (let i = 0; i < 40 && audio().ctx.state !== 'running'; i++) await new Promise((r) => setTimeout(r, 25));
    const { state } = audio().ctx, muted = all(); setMuted(false); Object.assign(S.outlet(), { stirred: {}, ringing: [] }); const on = all();
    return ok(locked === 0 && muted === 0 && state === 'running' && on >= 10, { locked, state, muted, on });
  },
});
