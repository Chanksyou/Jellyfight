// Stories: what the Paleshore sounds like (ambience.js `BEDS.shore`, `ONCE.shore`; shore.js `hears`; shore-sound.js), played on shore number 7. Nobody listens here: levels, sides and notes are measured. Shared helpers are in ./kit.js; src/stories.js imports this file in order.
import { G, fresh, ok, spy, step, story, stub, tp } from './kit.js';
import { Ambience, BEDS, ONCE, SCALE, ambienceLevel } from '../ambience.js';
import { bus } from '../events.js';
import { audio, setMuted, sfx, unlock } from '../sfx.js';
import { SOUNDS, mood, outlet } from '../shore-sound.js';

const shore = () => G().APT.jungle, part = () => shore().parts.find((p) => p.outlet);
const RATE = 16000, HERE = { x: 0, z: 0, rx: 1, rz: 0 }, ROOM = { off: false, boss: false, intensity: 0, paused: false, dawn: 0 };
const WHATS = ['tree-creak', 'tree-fall', 'crust-on', 'crust-off', 'thin-crack', 'thin-break', 'bird-call', 'bird-wings', 'shell-tap', 'shell-swap', 'block-hum',   // (what the other parts of the shore ask for)
  'crystal-ring', 'coral-shut', 'clam-puff', 'bone-light', 'hop', 'drip', 'spill', 'salt-puff', 'devil', 'wings-small', 'flock-settle', 'flock-chatter', 'scuttle-tap', 'scuttle-dig', 'under-turn', 'fry-jump', 'salt-fall'], PLACES = WHATS.slice(11);   // (and what lives in its places, and all over it)
const level = (d, from, to) => { let sum = 0; for (let i = from; i < to; i++) sum += d[i] * d[i]; return Math.sqrt(sum / (to - from)); };
// what the jelly hears standing at (x, z), looking north, `t` s into the night, long enough there for the toads to have settled (they keep the last story's fright): a copy
const hear = (x, z, t = 30) => { const M = shore(), was = [M.t, M.yaw]; M.t = t; M.yaw = 0; if (M.heard) M.heard.t = -99; const H = { ...M.hears({ x, y: 0, z }), wide: 1, hush: 0 }; [M.t, M.yaw] = was; return H; };
// out on the open pan: the spot on a road that is furthest from every spring and place that sounds of itself
const openPan = () => { const { land } = shore(), off = ([x, z]) => Math.min(...[...land.springs, ...land.places].map((p) => Math.hypot(p.x - x, p.z - z) - p.r)); return land.roads.flat().filter(([x, z]) => Math.hypot(x, z) > 1.2 && Math.hypot(x, z) < 2.6).reduce((a, b) => (off(b) > off(a) ? b : a)); };
// `act`'s bed on its own for `secs`, hearing hears(t): how loud each second of it is, left and right of it, and in each of `notes` (Hz, how narrow)
async function bed(act, hears, secs, notes = []) {
  const c = new OfflineAudioContext(2 + notes.length, RATE * secs, RATE), A = new Ambience(c, c.destination), all = c.createChannelMerger(2 + notes.length), split = c.createChannelSplitter(2); let sources = 0;
  for (const k of ['createOscillator', 'createBufferSource']) { const real = c[k].bind(c); c[k] = () => { sources++; return real(); }; }
  A.bus.disconnect(); A.bus.connect(split); split.connect(all, 0, 0); split.connect(all, 1, 1); all.connect(c.destination);
  notes.forEach(([f, q], i) => { const b = c.createBiquadFilter(); b.type = 'bandpass'; b.frequency.value = f; b.Q.value = q; A.bus.connect(b).connect(all, 0, i + 2); });
  A.once = () => false;
  const now = (t) => A.update(0, { ...ROOM, act, hears: hears(t) }, HERE); now(0);
  for (let t = 0.25; t < secs; t += 0.25) c.suspend(t).then(() => { now(t); c.resume(); });
  const s = await c.startRendering(), each = (i) => Array.from({ length: secs }, (_, k) => level(s.getChannelData(i), k * RATE, (k + 1) * RATE)); let peak = 0;
  for (const i of [0, 1]) for (const v of s.getChannelData(i)) peak = Math.max(peak, Math.abs(v));
  const left = each(0), right = each(1), mean = (a) => Math.sqrt(a.slice(1).reduce((q, v) => q + v * v, 0) / (a.length - 1));
  return { left, right, loud: left.map((v, i) => Math.hypot(v, right[i])), all: Math.hypot(mean(left), mean(right)), notes: notes.map((_, i) => mean(each(i + 2))), peak, sources };
}
// the middle of the widest pool of brine
// the middle of the widest pool that sleeps (no spring's)
const brine = (land) => { let best = { d: 9 }; for (let x = -3.4; x < 3.4; x += 0.05) for (let z = -3.4; z < 3.4; z += 0.05) { const d = Math.hypot(x, z) > 1.2 && land.springs.every((p) => Math.hypot(p.x - x, p.z - z) > p.r + 0.6) ? land.shore(x, z) : 9; if (d < best.d) best = { x, z, d }; } return best; };
const TOADS = [[1390, 40], [1120, 40], [1455, 40]], round = (o) => JSON.parse(JSON.stringify(o, (k, v) => (typeof v === 'number' ? +v.toPrecision(3) : v)));

story('shore/it-has-its-own-sound', {
  about: 'The Paleshore plays its own bed: what reaches the jelly is what is left of the bog where it walks in, the wind and the two high grounds that give it a note, the sleeper under the hill, breathing once in 12 s, and the brine close by. Asleep, no river runs in it.',
  shore: true,
  setup() { fresh({ bubbles: false }); step(2); },   // (the land goes back to sleep on the new night's first frame, after a story that ended in its Boss fight)
  play() {
    const M = shore(), S = G().run.ambienceState(), { land } = M, [sx, , sz] = M.stage.start, tower = land.tops.find((t) => t.make === 'towers'), tree = land.tops.find((t) => t.make === 'mirror');
    const start = hear(sx, sz), hill = hear(0.4, 0), on = hear(tower.x, tower.z), dead = hear(tree.x, tree.z), pond = brine(land), by = hear(pond.x, pond.z);
    const own = S.act === 'shore' && !S.off && !!S.hears && BEDS.shore.length > 5 && ONCE.shore.length > 3;
    const places = start.bog > 0.7 && hill.bog === 0 && start.her === 0 && hill.her > 0.95 && on.tower === 1 && dead.tree === 1 && on.tree < 0.2 && by.lap > 0.95;
    const breath = hear(0.4, 0, 48).breath > 0.99 && hear(0.4, 0, 54).breath < -0.99, asleep = [start, hill, on, by].every((h) => !h.water && !h.awake && !h.woke && !h.rush && !h.held);
    return ok(own && places && breath && asleep && M.hears(HERE) === M.hears(HERE), round({ own, places, breath, asleep, start, hill, by }));
  },
});

story('shore/the-bogs-toads-stay-behind', {
  about: 'At the start the bog is heard in full, its own toads still trilling behind the jelly. Walking out over the salt it fades without a step back, and they stop one after another, and by 1.5 m out there are none: only the wind, which has opened out.',
  shore: true,
  setup() { fresh({ bubbles: false }); },
  async play() {
    const M = shore(), [sx, , sz] = M.stage.start, l = Math.hypot(sx, sz), out = (d) => { const h = hear(sx * (1 - d / l), sz * (1 - d / l)); return { ...h, gust: 0.2 }; };
    // (each spot is held against itself with the toads hushed: how much water lies by it, and the wind, differ from one to the next)
    const steps = [0, 0.7, 0.95, 1.5].map(out), heard = await Promise.all(steps.map((h) => bed('shore', () => h, 20, TOADS))), hushed = await Promise.all(steps.map((h) => bed('shore', () => ({ ...h, calm: 0 }), 20, TOADS)));
    const over = heard.map((b, i) => b.notes.map((v, k) => v / hushed[i].notes[k])), trill = over.map((o) => o.filter((v) => v > 1.4).length) /* (a hushed one still hears its neighbour, up to 1.25) */, there = over[0].every((v) => v > 2), fewer = String(trill) === '3,2,1,0', none = over[3].every((v) => v < 1.3), way = Array.from({ length: 31 }, (_, i) => out(i * 0.05).bog), evenly = way[0] > 0.95 && way[30] === 0 && way.every((v, i) => !i || (v <= way[i - 1] && way[i - 1] - v < 0.1));
    const drips = (b) => ONCE.shore.filter((e) => e.name.startsWith('last-')).every((e) => (b.bog > 0 ? e.when({ hears: b }) > 0 : e.when({ hears: b }) === 0)), behind = Math.sign(steps[0].bogSide) === Math.sign(sx);
    return ok(there && none && fewer && evenly && behind && drips(steps[0]) && drips(steps[3]), round({ there, none, trill, evenly, behind, bog: steps.map((h) => h.bog), over }));
  },
});

story('shore/its-bed-breathes', {
  about: 'Out on the sleeping salt there is no more sound than in the bog or the jungle, but it is never silent either, and it comes and goes: with the gusts, and with the far surf. Most of it can be heard on a phone. The sleeper is a low note heard only by the hill. Each third that wakes adds to it. Nothing clips, it takes no more voices than the bog, and it plays no recordings of rooms.',
  shore: true,
  setup() { fresh({ bubbles: false }); },
  async play() {
    const M = shore(), pan = { ...hear(...openPan()), gust: 0.2 }, BOG = { water: 0.05, side: 0, calm: 1, gust: 0.2, rain: 0, sour: 0, sourSide: 0, gas: 0.5, wade: 0, her: 0.2, herSide: 0, breath: 0, deep: 0, sigh: 0 }, LOW = [[60, 1]];
    const [bog, jungle, open, far, hill, one, two, all, most] = await Promise.all([['mire', BOG], ['jungle', BOG], ['shore', { ...pan, her: 0, lap: 0 }], ['shore', { ...hear(1.9, 0), gust: 0.2, lap: 0, breath: 1 }], ['shore', { ...hear(0.4, 0), gust: 0.2, lap: 0, breath: 1 }],
      ...[1, 2, 3].map((k) => ['shore', { ...pan, her: 0, lap: 0.4, awake: 1, woke: k / 3 }]), ['shore', { ...pan, her: 1, breath: 1, lap: 1, awake: 1, woke: 1, water: 1, rush: 1, gust: 1 }]].map(([act, h]) => bed(act, () => h, 24, LOW))), blown = await bed('shore', (t) => ({ ...pan, her: 0, lap: 0, gust: 0.5 - 0.5 * Math.cos(t / 12 * Math.PI) }), 24, [[2600, 0.7]]);
    const quiet = open.all < bog.all * 1.05 && open.all < jungle.all && Math.min(...open.loud.slice(2)) > 0.003, dies = Math.max(...blown.loud.slice(9, 16)) > Math.min(...blown.loud.slice(2)) * 2.5 && blown.notes[0] > blown.all * 0.35, sleeper = hill.notes[0] > far.notes[0] * 4, adds = open.all < one.all && one.all < two.all && two.all < all.all;
    const c = new OfflineAudioContext(1, 128, RATE), A = new Ambience(c, c.destination), S = { ...ROOM, act: 'shore', hears: pan }; let rooms = 0; stub(sfx, 'roomDetail', () => { rooms++; });
    A.update(0, S, HERE); A.detailAt = -1; A.update(0, S, HERE); const plays = A.layers.length; for (let i = 0; i < 40; i++) A.update(0.1, S, HERE, true);
    return ok(quiet && dies && sleeper && adds && most.peak < 0.35 && open.sources <= bog.sources && rooms === 0 && plays > 0 && !A.layers.length,
      round({ quiet, dies, sleeper, adds, bog: bog.all, jungle: jungle.all, open: open.all, blown: blown.loud, high: blown.notes[0], hill: [far.notes[0], hill.notes[0]], thirds: [one.all, two.all, all.all], peak: most.peak, sources: [open.sources, bog.sources], rooms, muted: A.layers.length }));
  },
});

story('shore/a-river-is-heard-coming', {
  about: 'When a high ground lets its river go there is a crack from its side, everything holds its breath, and then water comes, louder for about 12 s, from that side in toward the middle. After that the river is heard by its bed, and hardly at all a long way from it.',
  shore: true,
  setup() { fresh({ bubbles: false, elites: false }); shore().sleep(); },
  async play() {
    const M = shore(), i = M.land.tops.findIndex((t) => t.sx !== M.land.home.sx), t = M.land.tops[i], line = M.land.channels[i].line, oc = new OfflineAudioContext(2, RATE * 2, RATE), A = outlet(oc, oc.destination);
    stub(part(), 'outlet', () => A); tp(0.3, M.land.at(0.3, 0) + 0.01, 0, 0); step(1); G().tpc.yaw = 0; step(2);
    const dry = hear(line[60].x, line[60].z).water; M.wake(i); const crack = A.fired.at(-1), split = await oc.startRendering(), [l, r] = [0, 1].map((k) => level(split.getChannelData(k), 0, RATE));
    const after = (s, x = 0.3, z = 0) => { M.awake.setComponent(i, Math.min(1, s / 15)); return { ...hear(x, z), gust: 0.2, breath: -1, lap: 0 }; }, heard = Array.from({ length: 19 }, (_, s) => after(s)), came = heard.map((h) => h.rush);
    const b = await bed('shore', (s) => after(Math.max(0, s - 2)), 18), side = (h) => Math.sign(h.rushSide) === t.sx, best = b.loud.indexOf(Math.max(...b.loud)) - 2;
    const by = after(20, line[60].x, line[60].z).water, off = after(20, -line[60].x, -line[60].z).water; M.sleep(); const again = hear(line[60].x, line[60].z).water;
    const sided = crack?.name === 'river-crack' && Math.sign(crack.pan) === t.sx && (t.sx > 0 ? r > l * 1.5 : l > r * 1.5), holds = heard[1].held > 0.9 && heard[3].held === 0 && Math.min(b.loud[2], b.loud[3]) < b.loud[1], grows = [2, 4, 6, 8, 10].every((s) => came[s + 2] > came[s]) && best >= 9 && best <= 14 && b.loud[best + 2] > b.loud[3] * 4;
    return ok(sided && holds && grows && [3, 6, 9].every((s) => side(heard[s])) && came[16] === 0 && dry === 0 && by > 0.75 && off < by * 0.2 && again === 0, round({ sided, holds, grows, crack, l, r, best, loud: b.loud, came, dry, by, off, again }));
  },
});

story('shore/each-small-sound-is-heard-where-it-is', {
  about: 'Each thing the shore\'s trees, crust, ice, birds, Shellkin and blocks, and its four places, ask for on the bus makes a sound: on its own side, fainter further off, none past its reach, never two alike running, none twice at once, and none louder than a hit on the jelly. Crust broken by a hit is bigger than crust shaken off. With bugs all round, a tree falling steps back as the bed does, and the jelly\'s own crust does not. What it does not know, it ignores.',
  shore: true,
  setup() { fresh({ bubbles: false, elites: false }); },
  async play() {
    const M = shore(), P = G().player.position; step(2); const T = 4, plays = [...WHATS.map((w) => [w, 1, 0.5]), ['crust-off', 0.5, 0.3], ['crust-off', 0.5, 1], ['tree-fall', -1, 0.6], ['tree-fall', -4, 0.6], ['tree-fall', -20, 0.6], ['a-whistle', 0, 1], ['toString', 0, 1]];
    const c = new OfflineAudioContext(2, 24000 * T * plays.length, 24000), A = outlet(c, c.destination), e = G().tpc.camera.matrixWorld.elements, to = (d) => ({ x: P.x + e[0] * d, y: P.y, z: P.z + e[2] * d }); let twice = 0;
    stub(part(), 'outlet', () => A);
    plays.forEach(([what, d, hard], i) => c.suspend(i * T).then(() => { bus.emit('shore_sound', { what, pos: to(d), hard }); const n = A.fired.length; bus.emit('shore_sound', { what, pos: to(d), hard }); twice += A.fired.length - n; c.resume(); }));
    const s = await c.startRendering(), got = plays.map(([what, d, hard], i) => { let peak = 0, end = 0; const [l, r] = [0, 1].map((k) => { const q = s.getChannelData(k).subarray(i * T * 24000, (i + 1) * T * 24000); for (let j = 0; j < q.length; j++) { const v = Math.abs(q[j]); peak = Math.max(peak, v); if (v > 3e-4) end = Math.max(end, j / 24000); } return level(q, 0, q.length); }); return { what, d, hard, peak, end, l, r }; });
    const known = got.slice(0, WHATS.length), [soft, hit, left, far, past, no, not] = got.slice(WHATS.length), heard = known.every((g) => g.peak > 0.0025 && g.r > g.l * 1.1 && g.end < T - 0.2);
    const hurt = await loudestHurt();
    const spots = left.l > left.r * 1.1 && far.l < left.l * 0.6 && far.peak > 0 && past.peak === 0 && no.peak === 0 && not.peak === 0, bigger = Math.hypot(hit.l, hit.r) > Math.hypot(soft.l, soft.r) * 1.3;
    const takes = {}; for (const w of WHATS) stub(SOUNDS[w], 'play', (c_, out, t, n, hard, take) => { (takes[w] ||= []).push(take); }); for (let k = 0; k < 8; k++) for (const w of WHATS) { A.stirred = {}; A.ringing = []; bus.emit('shore_sound', { what: w, pos: P, hard: 0.5 }); }
    const varied = WHATS.every((w) => takes[w].length === 8 && takes[w].every((v, k) => v < SOUNDS[w].takes && v !== takes[w][k - 1]));
    const asked = spy(A, 'once'); stub(G().run, 'ambienceState', () => ({ ...ROOM, intensity: 1 })); A.stirred = {}; A.ringing = []; for (const what of ['tree-fall', 'crust-off']) bus.emit('shore_sound', { what, pos: P, hard: 0.5 }); const fight = asked.map((a) => a[2]);
    return ok(heard && spots && bigger && varied && fight[0] < 0.6 && fight[1] === 1 && twice === 0 && got.every((g) => g.peak <= hurt), round({ heard, spots, bigger, varied, fight, twice, hurt, got: got.map((g) => [g.what, g.d, g.peak, g.l, g.r, g.end]) }));
  },
});

story('shore/salt-under-the-jelly', {
  about: 'Walking on dry salt makes a tiny crisp sound at each step whose light runs out along the cracks, and a wetter one in brine. A pool narrower than a step is heard too, as the jelly goes in. A landing crunches, and does not knock as wood does. All of them stay far under the jelly\'s own landing.',
  shore: true,
  setup() { fresh({ bubbles: false, elites: false }); },
  async play() {
    const M = shore(), { player, input } = G(), asked = [], said = [], { land } = M, S = part(), real = sfx.land;
    stub(S, 'play', (what, pos, hard) => { asked.push(what); return false; }); stub(sfx, 'land', (k, surface) => { said.push(surface); return real.call(sfx, k, surface); });
    const walk = (x, z, yaw, n) => { tp(x, land.at(x, z) + 0.01, z, yaw); step(3); asked.length = 0; input.keys = new Set(['KeyW']); step(n); input.keys = new Set(); return asked.filter((w) => w.endsWith('-step')); };
    const road = land.roads[0], a = road[62], b = road[40], dry = walk(a[0], a[1], Math.atan2(a[0] - b[0], a[1] - b[1]), 110), wades = (x, z) => land.water(x, z) > 0.003 && !M.taken(x, z, 0.06);   // (nothing stands in the way)
    // the longest straight way through water; and one from dry salt right through a pool that is narrower than a step (0.24 m) is long
    let far = { l: 0 }; const thins = []; for (let x = -3.3; x < 3.3; x += 0.06) for (let z = -3.3; z < 3.3; z += 0.06) if (Math.hypot(x, z) > 1.2 && wades(x, z)) for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, go = (d) => wades(x - Math.sin(a) * d, z - Math.cos(a) * d); let l = 0; while (l < 1 && go(l)) l += 0.02; if (l > far.l) far = { l, x, z, a }; let b = 0; while (b < 0.3 && go(-b)) b += 0.02; const flat = [-b - 0.14, -b - 0.07, l].every((d) => land.slope(x - Math.sin(a) * d, z - Math.cos(a) * d) < 0.25) && !go(-b - 0.07) && !go(-b - 0.14); if (flat && l + b > 0.08 && l + b < 0.2 && thins.length < 6 && !thins.some((t) => Math.hypot(t.x - x, t.z - z) < 0.5)) thins.push({ l: l + b, x: x + Math.sin(a) * (b + 0.12), z: z + Math.cos(a) * (b + 0.12), a }); }
    const wet = walk(far.x, far.z, far.a, 50), through = thins.map((t) => walk(t.x, t.z, t.a, 60).includes('wet-step'));      // (a step that fell just before the water is not followed by another)
    tp(a[0], land.at(a[0], a[1]) + 0.01, a[1], 0); player.grounded = false; player.peakY = player.position.y + 0.25; asked.length = 0; step(60); const fell = [...asked];
    const loud = async (names) => { const oc = new OfflineAudioContext(1, RATE * names.length, RATE), A = outlet(oc, oc.destination); names.forEach((n, i) => SOUNDS[n].play(oc, A.bus, i, A.noise, 1, 1)); const d = (await oc.startRendering()).getChannelData(0); return names.map((n, i) => SOUNDS[n].level * d.subarray(i * RATE, (i + 1) * RATE).reduce((q, v) => Math.max(q, Math.abs(v)), 0)); };
    const levels = await loud(['salt-step', 'wet-step', 'salt-land', 'wet-land']);
    return ok(dry.filter((w) => w === 'salt-step').length >= 2 && !dry.includes('wet-step') && wet.length > 0 && wet.every((w) => w === 'wet-step') && through.length > 2 && through.filter(Boolean).length > through.length / 2 && fell.includes('salt-land') && said.at(-1) === 'salt' && Math.max(levels[0], levels[1]) < 0.02 && Math.max(levels[2], levels[3]) < 0.05, round({ dry, wet, through, far, thins, fell, said, levels }));
  },
});

story('shore/each-place-has-a-bed-of-its-own', {
  about: 'Out on the salt there is only wind. By a living spring there is a trickle with something warm under it; on the stacked pools many small falls; in the reef hundreds of small snaps; down in the crater the wind goes by overhead and long notes of glass turn over; in the dunes sand hisses and the ribs sound hollow as the wind swells. None is louder than the jungle\'s river, and most of each is high enough for a phone.',
  shore: true,
  setup() { fresh({ bubbles: false }); },
  async play() {
    const M = shore(), { land } = M, at = Object.fromEntries(land.places.map((p) => [p.kind, hear(p.x, p.z)])), lone = land.springs.at(-1), road = openPan(), P = { open: { ...hear(...road), her: 0, lap: 0 }, spring: hear(lone.x, lone.z), ...at };
    const inside = ['pools', 'reef', 'crystals', 'bones'].every((k) => at[k][k] === 1 && ['pools', 'reef', 'crystals', 'bones'].every((o) => o === k || at[k][o] === 0)) && P.spring.spring === 1 && at.pools.spring > 0.99 && P.open.pools + P.open.reef + P.open.crystals + P.open.bones < 0.05;
    const NOTE = [[466, 60], [174.6, 40], [4300, 1], [330, 12], [1500, 0.5]], names = Object.keys(P), beds = Object.fromEntries(await Promise.all([...names.map(async (k) => [k, await bed('shore', () => ({ ...P[k], gust: 0.4 }), 20, NOTE)]), (async () => ['river', await bed('jungle', () => ({ water: 1, side: 0, calm: 1, gust: 0.2, rain: 0 }), 20)])()])), n = (k, i) => beds[k].notes[i];
    const own = n('crystals', 0) > 3 * Math.max(...names.filter((k) => k !== 'crystals').map((k) => n(k, 0))) && n('spring', 1) > 2 * n('open', 1) && n('bones', 2) > 1.5 * n('open', 2) && n('bones', 3) > 2 * n('open', 3) && n('pools', 4) > 1.3 * n('open', 4) && at.reef.reef === 1;
    const loudest = (b) => Math.max(...b.loud.slice(1)), still = names.every((k) => beds[k].all < beds.river.all * 0.6 && loudest(beds[k]) < beds.river.all && beds[k].peak < 0.2);      // (its loudest second, not its one loudest sample, which goes by the roll of the noise; the peak only says that nothing clicks)
    return ok(inside && own && still, round({ inside, own, still, all: Object.fromEntries(Object.entries(beds).map(([k, b]) => [k, [b.all, loudest(b), b.peak]])), notes: Object.fromEntries(names.map((k) => [k, beds[k].notes])) }));
  },
});

story('shore/from-one-place-to-the-next', {
  about: 'Walking right round the shore, past the spring, the reef, the pools, the crater and the dunes, nothing begins or ends at a line: what the jelly hears changes little in any 5 cm. What is out of hearing is put away, so there are never more voices going than in the bog, and no more than twelve on the open salt.',
  shore: true,
  setup() { fresh({ bubbles: false }); shore().sleep(); },
  async play() {
    const M = shore(), { land } = M, P = Object.fromEntries(land.places.map((p) => [p.kind, p])), stops = [{ x: M.stage.start[0], z: M.stage.start[2] }, land.springs[0], P.reef, P.pools, P.crystals, P.bones, P.crystals], path = [], keys = ['spring', 'pools', 'reef', 'crystals', 'bones', 'lap'];
    stops.slice(1).forEach((q, i) => { const p = stops[i], k = Math.ceil(Math.hypot(q.x - p.x, q.z - p.z) / 0.05); for (let j = 0; j < k; j++) path.push(hear(p.x + (q.x - p.x) * j / k, p.z + (q.z - p.z) * j / k, 30 + path.length * 0.1)); });
    const most = Object.fromEntries(keys.map((k) => [k, Math.max(...path.slice(1).map((h, i) => Math.abs(h[k] - path[i][k])))])), met = keys.every((k) => path.some((h) => h[k] > 0.95)), sided = path.every((h) => Object.entries(h).every(([k, v]) => !k.endsWith('Side') || Math.abs(v) <= 1));
    // the voices going, all the way round and then out on the open salt
    const c = new OfflineAudioContext(2, RATE * 60, RATE), A = new Ambience(c, c.destination), live = []; let on = 0; A.once = () => false;
    for (const k of ['createOscillator', 'createBufferSource']) { const real = c[k].bind(c); c[k] = () => { const s = real(), stop = s.stop.bind(s); let ended = false; on++; s.stop = (t) => { if (!ended) on--; ended = true; stop(t); }; return s; }; }
    const open = { ...hear(...land.roads[0][60]), her: 0, lap: 0, spring: 0 }, now = (i) => { A.update(0.1, { ...ROOM, act: 'shore', hears: i < 500 ? path[Math.floor(i / 500 * path.length)] : open }, HERE); live.push(on); };
    now(0); for (let i = 1; i < 598; i++) c.suspend(i * 0.1).then(() => { now(i); c.resume(); });
    // (water lapping at one pond, stood beside, goes up by 3 in half a second of itself)
    const s = (await c.startRendering()).getChannelData(0), at = Array.from({ length: 119 }, (_, i) => level(s, i * RATE / 2, (i + 1) * RATE / 2)), leap = Math.max(...at.slice(5).map((v, i) => Math.max(v, 0.001) / Math.max(at[i + 4], 0.001)));
    return ok(keys.every((k) => most[k] < 0.12) && met && sided && Math.max(...live) <= 32 && live.at(-1) <= 12 && leap < 3, round({ most, met, sided, voices: [Math.max(...live), live.at(-1)], leap }));
  },
});

story('shore/crystals-ring-in-a-phrase', {
  about: 'A crystal has a note of its own, low if it is long, out of the one scale the shore\'s wind and drips use too; without being told, it has the note of where it stands, and one beside it is no more than a step or two off. A landing sets off a wave of them, and what is heard is a phrase: each a step or two from the last and never the same note twice, no closer together than its gap. Struck harder, one is brighter.',
  shore: true,
  setup() { fresh({ bubbles: false, elites: false }); },
  async play() {
    const P = G().player.position; step(2); const c = new OfflineAudioContext(1, RATE * 14, RATE), A = outlet(c, c.destination), sung = []; stub(part(), 'outlet', () => A);
    const real = c.createOscillator.bind(c); let first = false; c.createOscillator = () => { const o = real(); if (first) { first = false; queueMicrotask(() => sung.push(SCALE.reduce((a, f, i) => (Math.abs(f - o.frequency.value) < Math.abs(SCALE[a] - o.frequency.value) ? i : a), 0))); } return o; };
    const ring = (at, o) => c.suspend(at).then(() => { first = true; bus.emit('shore_sound', { what: 'crystal-ring', hard: 0.6, pos: P, ...o }); first = false; }).then(() => c.resume());
    const by = (d) => ({ x: P.x + d, y: 0, z: P.z }), alone = [{ note: 0 }, { note: 1 }, { note: 0.5 }, { note: 0.5 }, { pos: by(0) }, { pos: by(0.1) }, { pos: by(0) }, { pos: by(0.8) }]; ring(0.2, { note: 0.5 }); alone.forEach((o, i) => ring(1 + i, o));      // (one before them all, not counted: the first would go on from whatever the game itself rang last)
    for (let i = 0; i < 40; i++) ring(10 + i * 0.024, { note: (i * 0.618) % 1 });
    await c.startRendering(); sung.shift(); const [low, high, mid, again, here, beside, back, off] = sung, wave = sung.slice(8), steps = wave.slice(1).map((v, i) => Math.abs(v - wave[i]));
    const own = low === 0 && high === SCALE.length - 1 && mid === again && here === back && Math.abs(beside - here) <= 2 && off !== here, phrase = wave.length >= 6 && wave.length <= 11 && steps.every((v) => v === 1 || v === 2);
    const bright = async (hard) => { const oc = new OfflineAudioContext(2, RATE, RATE), O = outlet(oc, oc.destination), all = oc.createChannelMerger(2), [f, g] = [0, 1].map(() => { const b = oc.createBiquadFilter(); b.type = 'highpass'; b.frequency.value = 1100; return b; }); O.bus.disconnect(); O.bus.connect(all, 0, 0); O.bus.connect(f).connect(g).connect(all, 0, 1); all.connect(oc.destination); SOUNDS['crystal-ring'].play(oc, O.bus, 0.01, O.noise, hard, 0, 0.1); const s = await oc.startRendering(); return level(s.getChannelData(1), 0, RATE) / level(s.getChannelData(0), 0, RATE); }, [soft, hard] = [await bright(0.2), await bright(1)];
    return ok(own && phrase && hard > soft * 1.5, round({ own, phrase, soft, hard, sung }));
  },
});

story('shore/a-crowd-of-small-sounds-is-held-to-a-few', {
  about: 'With everything on the shore going off at once, no more than 14 of the scenery\'s sounds are ever going together, and none sooner than its gap; the jelly\'s own, and a river let go, are always made. What the four places ask for can all be heard on a phone\'s speaker, which has little under 400 Hz.',
  shore: true,
  setup() { fresh({ bubbles: false, elites: false }); step(2); },     // (so that the ear is where the jelly is)
  async play() {
    const P = G().player.position, c = new OfflineAudioContext(1, RATE * 4, RATE), A = outlet(c, c.destination), made = [], once = A.once.bind(A); stub(part(), 'outlet', () => A); A.once = (e, ...a) => { const did = once(e, ...a); if (did) made.push({ what: e.name, at: c.currentTime }); return did; };
    for (let i = 0; i < 60; i++) c.suspend(0.05 + i * 0.05).then(() => { for (const what of WHATS) bus.emit('shore_sound', { what, pos: P, hard: 0.8 }); if (i === 30) for (const what of ['river-crack', 'salt-land']) bus.emit('shore_sound', { what, pos: P, hard: 1 }); c.resume(); });
    await c.startRendering(); const long = (w) => SOUNDS[w].long ?? 0.5, going = (t) => made.filter((m) => !SOUNDS[m.what].own && !SOUNDS[m.what].sure && m.at <= t && m.at + long(m.what) > t).length, most = Math.max(...made.map((m) => going(m.at)));
    const gaps = WHATS.every((w) => made.filter((m) => m.what === w).every((m, i, all) => !i || m.at - all[i - 1].at >= SOUNDS[w].gap - 0.01)), always = ['river-crack', 'salt-land'].every((w) => made.some((m) => m.what === w));
    const oc = new OfflineAudioContext(2, RATE * 4 * PLACES.length, RATE), O = outlet(oc, oc.destination), all = oc.createChannelMerger(2), a = oc.createBiquadFilter(), b = oc.createBiquadFilter(); for (const f of [a, b]) { f.type = 'highpass'; f.frequency.value = 400; f.Q.value = -3; }
    O.bus.disconnect(); O.bus.connect(all, 0, 0); O.bus.connect(a).connect(b).connect(all, 0, 1); all.connect(oc.destination); PLACES.forEach((w, i) => SOUNDS[w].play(oc, O.bus, i * 4 + 0.02, O.noise, 0.7, 0, 0.4));
    const s = await oc.startRendering(), share = Object.fromEntries(PLACES.map((w, i) => { const of = (k) => level(s.getChannelData(k), i * 4 * RATE, (i + 1) * 4 * RATE); return [w, (of(1) / of(0)) ** 2]; }));
    return ok(most <= 14 && most > 8 && gaps && always && Object.values(share).every((v) => v > 0.25), round({ most, gaps, always, made: made.length, share }));
  },
});

story('shore/loose-salt-is-soft', {
  about: 'In the dunes, where no plates lie, the jelly\'s steps are a hush instead of a crackle, and a landing is a soft push of salt instead of a crunch.',
  shore: true,
  setup() { fresh({ bubbles: false, elites: false }); },
  play() {
    const M = shore(), { player, input } = G(), { land } = M, S = part(), q = land.places.find((p) => p.kind === 'bones'), asked = []; stub(S, 'play', (what, pos, hard) => { asked.push([what, hard]); return false; });
    let at = null; for (let i = 0; i < 400 && !at; i++) { const d = 0.05 * Math.sqrt(i), x = q.x + Math.cos(i * 2.4) * d * 0.5, z = q.z + Math.sin(i * 2.4) * d * 0.5; if (land.soft(x, z) > 0.9 && land.slope(x, z) < 0.25 && !S.wet({ x, z })) at = { x, z }; }
    tp(at.x, land.at(at.x, at.z) + 0.01, at.z, q.a); step(3); asked.length = 0; input.keys = new Set(['KeyW']); step(50); input.keys = new Set(); const steps = asked.filter(([w]) => w === 'salt-step');
    tp(at.x, land.at(at.x, at.z) + 0.01, at.z, 0); player.grounded = false; player.peakY = player.position.y + 0.25; asked.length = 0; step(60); const fell = asked.map(([w]) => w);
    return ok(steps.length > 0 && steps[0][1] > 0.5 && fell.includes('salt-puff') && !fell.includes('salt-land'), round({ at, steps, fell }));
  },
});

story('shore/no-sound-no-work', {
  about: 'On a page whose sound has not started yet, or is muted, everything the shore asks for makes nothing at all, and throws nothing. With sound on, the same page makes it.',
  shore: true,
  setup() { fresh({ bubbles: false, elites: false }); shore().sleep(); },
  async play() {
    const M = shore(), S = part(), once = spy(Ambience.prototype, 'once'), all = () => { const n = once.length; for (const what of [...Object.keys(SOUNDS), 'nothing-of-the-kind']) bus.emit('shore_sound', { what, pos: G().player.position, hard: 1 }); bus.emit('shore_sound', { what: 'tree-creak' }); bus.emit('land', { pos: G().player.position, drop: 0.2 }); M.wake(0); step(20); M.sleep(); return once.length - n; };
    const locked = audio() ? 0 : all(); setMuted(true); unlock(); for (let i = 0; i < 40 && audio().ctx.state !== 'running'; i++) await new Promise((r) => setTimeout(r, 25));
    const { state } = audio().ctx, muted = all(); setMuted(false);
    Object.assign(S.outlet(), { stirred: {}, ringing: [] }); const on = all();      // (as if none had been heard: one a story just before this made would wait its gap out)
    return ok(locked === 0 && muted === 0 && state === 'running' && on >= 20, { locked, state, muted, on });
  },
});

story('shore/it-is-alive-from-the-first-seconds', {
  about: 'With every river asleep, something small is heard near by within the first few seconds of a night, and in its first minute there are crabs, drips, wings and calls. A call far off is answered from the other side of the shore. The more of the shore has woken, the more there are to answer. With a bug close by they go on, only fewer. Nothing in it needs the low notes a phone has not got.',
  shore: true,
  setup() { fresh({ bubbles: false }); },
  async play() {
    const pan = { ...hear(...shore().land.roads[0][60]), gust: 0.3 }, nights = [1, 2, 3, 4];
    // a minute of the small sounds of the bed alone: what was made, and when. (Its rolls begin again whenever its noise is made, so these nights share one noise, and each begins further on in them)
    let shared = null; const minute = (h) => { let t = 0; const c = new OfflineAudioContext(2, 128, RATE), A = new Ambience(new Proxy(c, { get: (o, k) => (k === 'currentTime' ? t : typeof o[k] === 'function' ? o[k].bind(o) : o[k]) }), c.destination), made = []; A.noise = shared ||= A.makeNoise(); for (let i = 40 * Math.random(); i > 0; i--) { A.setAct(4); A.setAct(0); } A.once = (e, l, k) => { made.push({ name: e.name, t, k }); return true; }; A.update(0, { ...ROOM, act: 'shore', hears: h }, HERE); for (const L of A.layers) L.listen = null; for (; t < 60; t += 0.1) A.update(0.1, { ...ROOM, act: 'shore', hears: h }, HERE); return made; };
    const quiet = nights.map(() => minute(pan)), scared = nights.map(() => minute({ ...pan, calm: 0 })), n = (all, name) => all.map((m) => m.filter((e) => e.name === name).length), KINDS = ['crab-shuffle', 'brine-drip', 'wings-by', 'shore-call'];
    const first = quiet.map((m) => m[0].t), soon = first.every((t) => t < 5), all = KINDS.every((k) => n(quiet, k).filter((v) => v > 0).length > 2) && n(quiet, 'brine-plop').some((v) => v > 0), sum = (a) => a.reduce((s, v) => s + v, 0), goOn = sum(scared.map((m) => m.length)) > sum(quiet.map((m) => m.length)) * 0.4 && sum(scared.map((m) => m.length)) < sum(quiet.map((m) => m.length));
    // 200 calls as each third wakes: how many voices there are to one, and does the next always come from the other side? (a voice far off is three sides one after another: its own, and two echoes)
    const call = ONCE.shore.find((q) => q.name === 'shore-call'), talk = [0, 1 / 3, 2 / 3, 1].map((woke) => { const c = new OfflineAudioContext(2, 128, RATE), real = c.createStereoPanner.bind(c); let made = [], n = 0, across = true; c.createStereoPanner = () => { const p = real(); made.push(p); return p; };
      for (let i = 0; i < 200; i++) { made = []; call.play(c, c.destination, 0, null, 0, { hears: { ...pan, woke } }); const own = made.filter((p, j) => j % 3 === 0).map((p) => p.pan.value); n += own.length; across &&= own.every((v, j) => Math.abs(v) > 0.4 && (!j || v * own[j - 1] < 0)); } return { voices: n / 200, across }; });
    const answered = talk.every((q) => q.across) && talk[0].voices > 1.4 && talk[0].voices < 2.1, more = talk.every((q, i) => !i || q.voices > talk[i - 1].voices + 0.2) && talk[3].voices > talk[0].voices * 1.6;
    // and twelve of them as they are heard: how much of it is over 400 Hz?
    const c = new OfflineAudioContext(4, RATE * 8 * 12, RATE), A = new Ambience(c, c.destination), all_ = c.createChannelMerger(4), split = c.createChannelSplitter(2), top = c.createBiquadFilter(), hi = c.createChannelSplitter(2); top.type = 'highpass'; top.frequency.value = 400;
    A.bus.gain.value = 1; A.bus.disconnect(); A.bus.connect(split); A.bus.connect(top).connect(hi); [0, 1].forEach((i) => { split.connect(all_, i, i); hi.connect(all_, i, i + 2); }); all_.connect(c.destination); const go = () => A.once(call, HERE, 1, { hears: { ...pan, woke: 0 } }); go(); for (let i = 1; i < 12; i++) c.suspend(i * 8).then(() => { go(); c.resume(); });
    const s = await c.startRendering(), pow = (a, b) => level(s.getChannelData(a), 0, s.length) ** 2 + level(s.getChannelData(b), 0, s.length) ** 2, low = pow(0, 1), phone = pow(2, 3) / low;
    return ok(soon && all && goOn && answered && more && low > 1e-8 && phone > 0.5, round({ soon, all, goOn, answered, more, phone, first, kinds: KINDS.map((k) => n(quiet, k)), scared: scared.map((m) => m.length), quiet: quiet.map((m) => m.length), talk }));
  },
});

story('shore/what-goes-by-is-heard-going-by', {
  about: 'A flock, a gust\'s front, a light under the salt and a great shadow each come from the side they are on and go off to the other. All of what the shore\'s animals and air ask for can be heard on a phone\'s speaker, none is louder than a hit on the jelly, and the great one\'s call is long, and swells up softly.',
  shore: true,
  setup() { fresh({ bubbles: false, elites: false }); step(2); },
  async play() {
    const P = G().player.position, e = G().tpc.camera.matrixWorld.elements, to = (d) => ({ x: P.x + e[0] * d, y: P.y, z: P.z + e[2] * d }), T = 9, S = part(), M = shore(), by = ['flock-pass', 'under-pass', 'great-shadow'], rest = ['flock-rise', 'scuttle-run', 'scuttle-wave', 'gust-over', 'great-call'], plays = [...by.map((w) => [w, 0.8]), ...by.map((w) => [w, -0.8]), ...rest.map((w) => [w, 0.4])];
    const c = new OfflineAudioContext(4, RATE * T * plays.length, RATE), A = outlet(c, c.destination), all = c.createChannelMerger(4), split = c.createChannelSplitter(2), a = c.createBiquadFilter(), b = c.createBiquadFilter(), top = c.createChannelSplitter(2); for (const f of [a, b]) { f.type = 'highpass'; f.frequency.value = 400; f.Q.value = -3; }
    A.bus.disconnect(); A.bus.connect(split); A.bus.connect(a).connect(b).connect(top); [0, 1].forEach((i) => { split.connect(all, i, i); top.connect(all, i, i + 2); }); all.connect(c.destination); stub(S, 'outlet', () => A);
    plays.forEach(([what, d], i) => c.suspend(i * T).then(() => { S.calm(); bus.emit('shore_sound', { what, pos: to(d), hard: 0.6 }); c.resume(); })); const s = await c.startRendering(); S.calm();
    const got = plays.map(([what, d], i) => { const from = i * T * RATE, of = (k, u, v) => level(s.getChannelData(k), Math.floor(from + u * RATE), Math.floor(from + v * RATE)), loud = Array.from({ length: T * 20 }, (_, j) => Math.hypot(of(0, j / 20, (j + 1) / 20), of(1, j / 20, (j + 1) / 20))), most = Math.max(...loud), start = loud.findIndex((v) => v > most * 0.1) / 20, end = loud.findLastIndex((v) => v > most * 0.1) / 20, third = (end - start) / 3, lean = (u) => of(1, u, u + third) / of(0, u, u + third); let peak = 0; for (const k of [0, 1]) for (const v of s.getChannelData(k).subarray(from, from + T * RATE)) peak = Math.max(peak, Math.abs(v)); return { what, d, peak, end: end - start, best: loud.indexOf(most) / 20 - start, first: lean(start), last: lean(end - third), phone: ((of(2, 0, T) ** 2 + of(3, 0, T) ** 2) / (of(0, 0, T) ** 2 + of(1, 0, T) ** 2)) }; });
    const passes = got.slice(0, 3).every((g) => g.first > 1.3 && g.last < 0.77) && got.slice(3, 6).every((g) => g.first < 0.77 && g.last > 1.3), phone = got.every((g) => g.peak > 0.004 && g.phone > 0.25), hurt = await loudestHurt(), low = got.every((g) => g.peak <= hurt), call = got.at(-1), gentle = call.end > 2.4 && call.best > 0.35;
    // (a gust comes from where the wind does, wherever it was said to be)
    const asked = spy(A, 'once'); A.stirred = {}; A.ringing = []; bus.emit('shore_sound', { what: 'gust-over', pos: P, hard: 0.5 }); const [x, , z] = asked[0][0].at, blows = (x - P.x) * M.wind.x + (z - P.z) * M.wind.z < -0.9;
    return ok(passes && phone && low && gentle && blows, round({ passes, phone, low, gentle, blows, hurt, got }));
  },
});

// the loudest a hit on the jelly gets (through the master, which the shore's own sounds here are not)
async function loudestHurt() { const { preview, sfx: own } = await import('../sfx.js?shore=1'), oc = new OfflineAudioContext(1, RATE * 8, RATE), at = preview(oc, oc.destination); for (let i = 0; i < 8; i++) { at.when(i); own.hurt(); } return (await oc.startRendering()).getChannelData(0).reduce((a, v) => Math.max(a, Math.abs(v)), 0) / 0.55; }      // (it is never twice the same: the loudest of eight)

// one layer of the shore's bed by itself, hearing the same all the while
async function lone(i, h, secs) {
  const c = new OfflineAudioContext(1, RATE * secs, RATE), A = new Ambience(c, c.destination), L = BEDS.shore[i](c, c.destination, A.noise = A.makeNoise()), now = (t) => L.listen(HERE, t, null, h);
  now(0); for (let t = 0.25; t < secs; t += 0.25) c.suspend(t).then(() => { now(t); c.resume(); }); return (await c.startRendering()).getChannelData(0);
}

story('shore/nothing-of-the-bed-is-worked-out-in-play', {
  about: 'Every sample the shore\'s bed plays is worked out when the bed is made. Coming for the first time to a spring, the stacked pools, the reef, the crater, the bones or a river let go works out none, so it costs no hitch; and a cricket stays where it is as the camera turns.',
  shore: true,
  setup() { fresh({ bubbles: false }); },
  play() {
    const c = new OfflineAudioContext(2, RATE, RATE), A = new Ambience(c, c.destination), here = shore().hears(HERE), Real = window.AudioBuffer; let made = 0; A.once = () => false;
    const t = performance.now(); A.setAct('shore'); const ms = performance.now() - t; window.AudioBuffer = class extends Real { constructor(o) { super(o); made++; } }; for (const k of ['createBuffer']) { const real = c[k].bind(c); c[k] = (...a) => { made++; return real(...a); }; }
    const all = Object.fromEntries(Object.keys(here).map((k) => [k, k.endsWith('Side') ? 0.5 : 1])); let started = 0; const real = c.createBufferSource.bind(c); c.createBufferSource = () => { started++; return real(); };
    for (const k of ['spring', 'pools', 'reef', 'crystals', 'bones', 'rush', 'water', 'woke']) A.update(1 / 60, { ...ROOM, act: 'shore', hears: { ...all, held: 0, hush: 0, bog: 0, spring: 0, pools: 0, reef: 0, crystals: 0, bones: 0, rush: 0, water: 0, woke: 0, [k]: 1 } }, HERE); window.AudioBuffer = Real;
    const sides = BEDS.shore.map((make) => { const o = new OfflineAudioContext(2, 128, RATE), pans = [], real = o.createStereoPanner.bind(o); o.createStereoPanner = () => { const p = real(), set = p.pan.setTargetAtTime.bind(p.pan); p.pan.setTargetAtTime = (v, ...a) => { pans.at(-1).push(v); return set(v, ...a); }; pans.push([]); return p; }; const L = make(o, o.destination, A.noise), h = { ...all, held: 0, hush: 0, bog: 0, reef: 0, crystals: 0 }; for (let t = 0; t < 60; t += 3) { L.listen({ x: 0, z: 0, rx: 1, rz: 0 }, t, null, h); L.listen({ x: 0, z: 0, rx: -1, rz: 0 }, t, null, h); } return pans; });
    const turn = sides.slice(8, 11).every((p) => p.some((v) => v.some((q, i) => i && Math.abs(q + v[i - 1]) < 1e-6 && Math.abs(q) > 0.1)));
    return ok(made === 0 && started >= 3 && turn, round({ made, started, turn, ms }));
  },
});

story('shore/small-things-hold-still-for-a-great-shadow', {
  about: 'While something great goes over, the crickets, the ticking salt and everything small are hushed, and then begin again; the wind, the jelly\'s own steps and the creak that warns of thin salt go on. Nothing of it is left when the jelly is put somewhere else.',
  shore: true,
  setup() { fresh({ bubbles: false, elites: false }); step(2); },
  async play() {
    const pan = { ...hear(...shore().land.roads[0][60]), gust: 0, lap: 0, her: 0, bog: 0, crystals: 0, pools: 0, reef: 0 }, S = part(), P = G().player.position;
    const M = mood(), at = (from, to) => { for (let t = from; t < to; t += 0.1) M.tick(0.1, { hears: pan, intensity: 0 }, t); return M.hush; }, may = (w, t) => M.lets(w, t, 0.5), before = may('scuttle-run', 0) && may('great-shadow', 0), under = at(0, 1.5), held = !may('scuttle-run', 1.5) && !may('shell-tap', 1.5) && may('salt-step', 1.5) && may('thin-crack', 1.5) && may('great-call', 1.5), after = at(1.5, 9), again = may('scuttle-run', 9);
    // each layer alone, with and without: which are gone, and which go on? (the wind, the surf and the water at the edge are the first, sixth and seventh)
    const kept = []; for (const i of BEDS.shore.keys()) { const [free, hush] = await Promise.all([0, 1].map((k) => lone(i, { ...pan, calm: 1, wide: 1, hush: k }, 16))), l = level(free, RATE, free.length); if (l > 1e-5) kept.push([i, level(hush, RATE, hush.length) / l]); }
    const gone = kept.filter(([, k]) => k < 0.05).map(([i]) => i), quiet = gone.length >= 4 && [0, 5, 6].every((i) => kept.some(([q, k]) => q === i && k > 0.9));
    // and through the shore itself: asked for, then hushed, then not
    const c = new OfflineAudioContext(1, RATE, RATE), A = outlet(c, c.destination); stub(S, 'outlet', () => A); bus.emit('shore_sound', { what: 'great-shadow', pos: P, hard: 0.5 }); step(60); const told = shore().heard.hush, n = A.fired.length; bus.emit('shore_sound', { what: 'scuttle-run', pos: P, hard: 0.5 }); const none = A.fired.length === n; bus.emit('shore_sound', { what: 'salt-land', pos: P, hard: 0.5 }); const own = A.fired.at(-1).name === 'salt-land';
    S.reset(); bus.emit('shore_sound', { what: 'scuttle-run', pos: P, hard: 0.5 }); const clear = A.fired.at(-1).name === 'scuttle-run' && shore().heard.hush === 0;
    return ok(before && under > 0.95 && held && after < 0.1 && again && quiet && told > 0.9 && none && own && clear, round({ before, under, held, after, again, gone, kept, told, none, own, clear }));
  },
});

story('shore/it-draws-in-but-never-away', {
  about: 'As bugs close in, the shore\'s bed steps back and narrows at once; when they are gone it opens again slowly. In the thick of a fight a fifth of it or more is still there, and it is never louder than in the quiet. No layer of it comes round the same.',
  shore: true,
  setup() { fresh({ bubbles: false }); },
  async play() {
    const pan = { ...hear(...shore().land.roads[0][60]), gust: 0.4, lap: 0.6, bog: 0 }, fight = { ...ROOM, intensity: 0.7 }, M = mood(), go = (s, secs) => { for (let t = 0; t < secs; t += 0.1) M.tick(0.1, s, t); return M.wide; };
    const start = go({ hears: pan, intensity: 0.1 }, 5), near = go({ hears: { ...pan, calm: 0 }, intensity: 0.7 }, 2.5), soon = go({ hears: pan, intensity: 0.1 }, 1), later = go({ hears: pan, intensity: 0.1 }, 9);
    const [open, close] = await Promise.all([{ ...pan, calm: 1, wide: 1 }, { ...pan, calm: 0, wide: 0 }].map((h) => bed('shore', () => h, 24))), left = close.all * ambienceLevel(fight) / open.all;
    // each layer alone for 50 s: is its loudness, a fiftieth of a second at a time, ever the same again 3 to 25 s on? (a held note, whose loudness hardly moves from one step to the next, has nothing to come round)
    const like = async (i) => { const d = await lone(i, { ...pan, calm: 1, wide: 1, hush: 0 }, 50), e = Array.from({ length: 2400 }, (_, k) => level(d, 32000 + k * 320, 32000 + (k + 1) * 320)), m = e.reduce((a, v) => a + v, 0) / e.length; let own = 0, moves = 0, most = 0; e.forEach((v, k) => { own += (v - m) ** 2; if (k) moves += (v - e[k - 1]) ** 2; }); if (own < 1e-9) return null; if (Math.sqrt(moves / e.length) < m * 0.06) return 'held'; for (let lag = 150; lag < 1250; lag++) { let q = 0; for (let k = 0; k + lag < 2400; k++) q += (e[k] - m) * (e[k + lag] - m); most = Math.max(most, q / own * 2400 / (2400 - lag)); } return most; };
    const same = []; for (const i of BEDS.shore.keys()) same.push(await like(i));
    return ok(start > 0.95 && near < 0.2 && soon < 0.6 && later > 0.9 && left > 0.2 && left < 0.8 && same.every((v) => typeof v !== 'number' || v < 0.9) && same.filter((v) => typeof v === 'number').length >= 8 && same.filter((v) => v === 'held').length <= 1, round({ start, near, soon, later, left, open: open.all, close: close.all, same }));
  },
});

story('shore/the-jungle-and-the-bog-sound-as-they-did', {
  about: 'The shore\'s sounds are its own: the jungle\'s bed and the bog\'s keep the layers and the small sounds they had.',
  shore: true,
  setup() { fresh({ bubbles: false }); },
  play() {
    const names = (act) => ONCE[act].map((e) => e.name).join(' '), alone = BEDS.shore.filter((l) => !BEDS.mire.includes(l) && !BEDS.jungle.includes(l)).length;
    return ok(BEDS.jungle.length === 7 && BEDS.mire.length === 13 && names('jungle') === 'dartling-peep jungle-call leaf-drip' && names('mire') === 'bog-peeper bog-croak bog-boom mud-plop gas-bubbles' && alone >= 10 && ONCE.shore.every((e) => !ONCE.mire.includes(e) && !ONCE.jungle.includes(e)), { jungle: BEDS.jungle.length, mire: BEDS.mire.length, alone });
  },
});
