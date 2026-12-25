// Stories: what the Paleshore sounds like (ambience.js `BEDS.shore`, `ONCE.shore`; shore.js `hears`; shore-sound.js), played on shore number 7. Nobody listens here: levels, sides and notes are measured. Shared helpers are in ./kit.js; src/stories.js imports this file in order.
import { G, fresh, ok, spy, step, story, stub, tp } from './kit.js';
import { Ambience, BEDS, ONCE } from '../ambience.js';
import { bus } from '../events.js';
import { audio, setMuted, sfx, unlock } from '../sfx.js';
import { SOUNDS, outlet } from '../shore-sound.js';

const shore = () => G().APT.jungle, part = () => shore().parts.find((p) => p.outlet);
const RATE = 16000, HERE = { x: 0, z: 0, rx: 1, rz: 0 }, ROOM = { off: false, boss: false, intensity: 0, paused: false, dawn: 0 };
const WHATS = ['tree-creak', 'tree-fall', 'crust-on', 'crust-off', 'thin-crack', 'thin-break', 'bird-call', 'bird-wings', 'shell-tap', 'shell-swap', 'block-hum'];   // (what the other parts of the shore ask for)
const level = (d, from, to) => { let sum = 0; for (let i = from; i < to; i++) sum += d[i] * d[i]; return Math.sqrt(sum / (to - from)); };
// what the jelly hears standing at (x, z), looking north, `t` s into the night: a copy
const hear = (x, z, t = 30) => { const M = shore(), was = [M.t, M.yaw]; M.t = t; M.yaw = 0; const H = { ...M.hears({ x, y: 0, z }) }; [M.t, M.yaw] = was; return H; };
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
const brine = (land) => { let best = { d: 9 }; for (let x = -3.4; x < 3.4; x += 0.05) for (let z = -3.4; z < 3.4; z += 0.05) { const d = Math.hypot(x, z) > 1.2 ? land.shore(x, z) : 9; if (d < best.d) best = { x, z, d }; } return best; };
const TOADS = [[1390, 40], [1120, 40], [1455, 40]], round = (o) => JSON.parse(JSON.stringify(o, (k, v) => (typeof v === 'number' ? +v.toPrecision(3) : v)));

story('shore/it-has-its-own-sound', {
  about: 'The Paleshore plays its own bed: what reaches the jelly is what is left of the bog where it walks in, the wind and the two high grounds that give it a note, the sleeper under the hill, breathing once in 12 s, and the brine close by. Asleep, no river runs in it.',
  shore: true,
  setup() { fresh({ bubbles: false }); },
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
  about: 'At the start the bog\'s own toads are still trilling behind the jelly. Walking out over the salt they stop one after another, and by 1.5 m out there are none: only the wind, which has opened out.',
  shore: true,
  setup() { fresh({ bubbles: false }); },
  async play() {
    const M = shore(), [sx, , sz] = M.stage.start, l = Math.hypot(sx, sz), out = (d) => { const h = hear(sx * (1 - d / l), sz * (1 - d / l)); return { ...h, gust: 0.2 }; };
    const steps = [0, 0.5, 0.8, 1.5].map(out), [at, part1, part2, gone] = await Promise.all(steps.map((h) => bed('shore', () => h, 20, TOADS))), away = await bed('shore', () => ({ ...out(1.5), bog: 0, calm: 0 }), 20, TOADS);
    const sum = (b) => Math.hypot(...b.notes), there = at.notes.every((v, i) => v > gone.notes[i] * 2), none = sum(gone) <= sum(away) * 1.05, fewer = sum(at) > sum(part1) && sum(part1) > sum(part2) && sum(part2) >= sum(gone);
    const drips = (b) => ONCE.shore.filter((e) => e.name.startsWith('last-')).every((e) => (b.bog > 0 ? e.when({ hears: b }) > 0 : e.when({ hears: b }) === 0)), behind = Math.sign(steps[0].bogSide) === Math.sign(sx);
    return ok(there && none && fewer && behind && drips(steps[0]) && drips(steps[3]), round({ there, none, fewer, behind, bog: steps.map((h) => h.bog), toads: [at, part1, part2, gone, away].map(sum) }));
  },
});

story('shore/its-bed-is-nearly-silent', {
  about: 'Out on the sleeping salt there is less than two thirds of the sound there is in the bog or the jungle, and the wind that makes it dies almost away between its swells. The sleeper is a low note heard only by the hill. Each third that wakes adds to it. Nothing clips, it takes no more voices than the bog, and it plays no recordings of rooms.',
  shore: true,
  setup() { fresh({ bubbles: false }); },
  async play() {
    const M = shore(), pan = { ...hear(...M.land.roads[0][60]), gust: 0.2 }, BOG = { water: 0.05, side: 0, calm: 1, gust: 0.2, rain: 0, sour: 0, sourSide: 0, gas: 0.5, wade: 0, her: 0.2, herSide: 0, breath: 0, deep: 0, sigh: 0 }, LOW = [[60, 1]];
    const [bog, jungle, open, far, hill, one, two, all, most] = await Promise.all([['mire', BOG], ['jungle', BOG], ['shore', { ...pan, her: 0, lap: 0 }], ['shore', { ...hear(1.9, 0), gust: 0.2, lap: 0, breath: 1 }], ['shore', { ...hear(0.4, 0), gust: 0.2, lap: 0, breath: 1 }],
      ...[1, 2, 3].map((k) => ['shore', { ...pan, her: 0, lap: 0.4, awake: 1, woke: k / 3 }]), ['shore', { ...pan, her: 1, breath: 1, lap: 1, awake: 1, woke: 1, water: 1, rush: 1, gust: 1 }]].map(([act, h]) => bed(act, () => h, 24, LOW)));
    const quiet = open.all < bog.all * 0.66 && open.all < jungle.all * 0.66 && open.all > 0.0008, dies = Math.min(...open.loud.slice(2)) < Math.max(...open.loud) * 0.35, sleeper = hill.notes[0] > far.notes[0] * 4, adds = open.all < one.all && one.all < two.all && two.all < all.all;
    const c = new OfflineAudioContext(1, 128, RATE), A = new Ambience(c, c.destination), S = { ...ROOM, act: 'shore', hears: pan }; let rooms = 0; stub(sfx, 'roomDetail', () => { rooms++; });
    A.update(0, S, HERE); A.detailAt = -1; A.update(0, S, HERE); const plays = A.layers.length; for (let i = 0; i < 40; i++) A.update(0.1, S, HERE, true);
    return ok(quiet && dies && sleeper && adds && most.peak < 0.35 && open.sources <= bog.sources && rooms === 0 && plays > 0 && !A.layers.length,
      round({ quiet, dies, sleeper, adds, bog: bog.all, jungle: jungle.all, open: open.all, hill: [far.notes[0], hill.notes[0]], thirds: [one.all, two.all, all.all], peak: most.peak, sources: [open.sources, bog.sources], rooms, muted: A.layers.length }));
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
  about: 'Each thing the shore\'s trees, crust, ice, birds, Shellkin and blocks ask for on the bus makes a sound: on its own side, fainter further off, none past its reach, never two alike running, none twice at once, and none louder than a hit on the jelly. Crust broken by a hit is bigger than crust shaken off. With bugs all round, a tree falling steps back as the bed does, and the jelly\'s own crust does not. What it does not know, it ignores.',
  shore: true,
  setup() { fresh({ bubbles: false, elites: false }); },
  async play() {
    const M = shore(), P = G().player.position; step(2); const T = 4, plays = [...WHATS.map((w) => [w, 1, 0.5]), ['crust-off', 0.5, 0.3], ['crust-off', 0.5, 1], ['tree-fall', -1, 0.6], ['tree-fall', -4, 0.6], ['tree-fall', -20, 0.6], ['a-whistle', 0, 1], ['toString', 0, 1]];
    const c = new OfflineAudioContext(2, 24000 * T * plays.length, 24000), A = outlet(c, c.destination), e = G().tpc.camera.matrixWorld.elements, to = (d) => ({ x: P.x + e[0] * d, y: P.y, z: P.z + e[2] * d }); let twice = 0;
    stub(part(), 'outlet', () => A);
    plays.forEach(([what, d, hard], i) => c.suspend(i * T).then(() => { bus.emit('shore_sound', { what, pos: to(d), hard }); const n = A.fired.length; bus.emit('shore_sound', { what, pos: to(d), hard }); twice += A.fired.length - n; c.resume(); }));
    const s = await c.startRendering(), got = plays.map(([what, d, hard], i) => { let peak = 0, end = 0; const [l, r] = [0, 1].map((k) => { const q = s.getChannelData(k).subarray(i * T * 24000, (i + 1) * T * 24000); for (let j = 0; j < q.length; j++) { const v = Math.abs(q[j]); peak = Math.max(peak, v); if (v > 3e-4) end = Math.max(end, j / 24000); } return level(q, 0, q.length); }); return { what, d, hard, peak, end, l, r }; });
    const known = got.slice(0, WHATS.length), [soft, hit, left, far, past, no, not] = got.slice(WHATS.length), heard = known.every((g) => g.peak > 0.004 && g.r > g.l * 1.1 && g.end < T - 0.2);
    const { preview, sfx: own } = await import('../sfx.js?shore=1'), oc = new OfflineAudioContext(1, RATE, RATE), at = preview(oc, oc.destination); at.when(0); own.hurt(); const hurt = (await oc.startRendering()).getChannelData(0).reduce((a, v) => Math.max(a, Math.abs(v)), 0) / 0.55;   // (through the master, which these are not)
    const spots = left.l > left.r * 1.1 && far.l < left.l * 0.6 && far.peak > 0 && past.peak === 0 && no.peak === 0 && not.peak === 0, bigger = Math.hypot(hit.l, hit.r) > Math.hypot(soft.l, soft.r) * 1.3;
    const takes = {}; for (const w of WHATS) stub(SOUNDS[w], 'play', (c_, out, t, n, hard, take) => { (takes[w] ||= []).push(take); }); for (let k = 0; k < 8; k++) for (const w of WHATS) { A.stirred = {}; bus.emit('shore_sound', { what: w, pos: P, hard: 0.5 }); }
    const varied = WHATS.every((w) => takes[w].length === 8 && takes[w].every((v, k) => v < SOUNDS[w].takes && v !== takes[w][k - 1]));
    const asked = spy(A, 'once'); stub(G().run, 'ambienceState', () => ({ ...ROOM, intensity: 1 })); A.stirred = {}; for (const what of ['tree-fall', 'crust-off']) bus.emit('shore_sound', { what, pos: P, hard: 0.5 }); const fight = asked.map((a) => a[2]);
    return ok(heard && spots && bigger && varied && fight[0] < 0.6 && fight[1] === 1 && twice === 0 && got.every((g) => g.peak <= hurt), round({ heard, spots, bigger, varied, fight, twice, hurt, got: got.map((g) => [g.what, g.d, g.peak, g.l, g.r, g.end]) }));
  },
});

story('shore/salt-under-the-jelly', {
  about: 'Walking on dry salt makes a tiny crisp sound at each step whose light runs out along the cracks, and a wetter one in brine; a landing crunches, and does not knock as wood does. All of them stay far under the jelly\'s own landing.',
  shore: true,
  setup() { fresh({ bubbles: false, elites: false }); },
  async play() {
    const M = shore(), { player, input } = G(), asked = [], said = [], { land } = M, S = part(), real = sfx.land;
    stub(S, 'play', (what, pos, hard) => { asked.push(what); return false; }); stub(sfx, 'land', (k, surface) => { said.push(surface); return real.call(sfx, k, surface); });
    const walk = (x, z, yaw, n) => { tp(x, land.at(x, z) + 0.01, z, yaw); step(3); asked.length = 0; input.keys = new Set(['KeyW']); step(n); input.keys = new Set(); return [...asked]; };
    const road = land.roads[0], a = road[62], b = road[40], dry = walk(a[0], a[1], Math.atan2(a[0] - b[0], a[1] - b[1]), 110), pond = brine(land), wet = walk(pond.x, pond.z, 0, 50);
    tp(a[0], land.at(a[0], a[1]) + 0.01, a[1], 0); player.grounded = false; player.peakY = player.position.y + 0.25; asked.length = 0; step(60); const fell = [...asked];
    const loud = async (names) => { const oc = new OfflineAudioContext(1, RATE * names.length, RATE), A = outlet(oc, oc.destination); names.forEach((n, i) => SOUNDS[n].play(oc, A.bus, i, A.noise, 1, 1)); const d = (await oc.startRendering()).getChannelData(0); return names.map((n, i) => SOUNDS[n].level * d.subarray(i * RATE, (i + 1) * RATE).reduce((q, v) => Math.max(q, Math.abs(v)), 0)); };
    const levels = await loud(['salt-step', 'wet-step', 'salt-land', 'wet-land']);
    return ok(dry.filter((w) => w === 'salt-step').length >= 2 && !dry.includes('wet-step') && wet.includes('wet-step') && fell.includes('salt-land') && said.at(-1) === 'salt' && Math.max(levels[0], levels[1]) < 0.02 && Math.max(levels[2], levels[3]) < 0.05, round({ dry, wet, fell, said, levels }));
  },
});

story('shore/no-sound-no-work', {
  about: 'On a page whose sound has not started yet, or is muted, everything the shore asks for makes nothing at all, and throws nothing. With sound on, the same page makes it.',
  shore: true,
  setup() { fresh({ bubbles: false, elites: false }); shore().sleep(); },
  async play() {
    const M = shore(), S = part(), once = spy(Ambience.prototype, 'once'), all = () => { const n = once.length; for (const what of [...Object.keys(SOUNDS), 'nothing-of-the-kind']) bus.emit('shore_sound', { what, pos: G().player.position, hard: 1 }); bus.emit('shore_sound', { what: 'tree-creak' }); bus.emit('land', { pos: G().player.position, drop: 0.2 }); M.wake(0); step(20); M.sleep(); return once.length - n; };
    const locked = audio() ? 0 : all(); setMuted(true); unlock(); for (let i = 0; i < 40 && audio().ctx.state !== 'running'; i++) await new Promise((r) => setTimeout(r, 25));
    const { state } = audio().ctx, muted = all(); setMuted(false); const on = all();
    return ok(locked === 0 && muted === 0 && state === 'running' && on >= Object.keys(SOUNDS).length, { locked, state, muted, on });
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
