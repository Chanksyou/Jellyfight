// The Encore's floor patterns (act 4 preview): tiles that go off on the beat, jumped or dodged.
import * as THREE from 'three';
import { buildAct4 } from '../act4-arena.js';
import { EncoreFloor, PATTERNS, FLOOR_DMG, FLOOR_STEP, tileX, tileZ } from '../encore-floor.js';
import { SetList, LINE_WAVES, OPENERS } from '../encore.js';
import { ENCORE } from '../stage4.js';
import { World } from '../collision.js';
import { CONFIG } from '../config.js';
import { Player } from '../player.js';
import { Music, SONGS } from '../music.js';
import { SongTrack, TRACKS, fetchTrack } from '../song-track.js';
import { EncoreLasers, CORNERS, LASER_DMG } from '../encore-laser.js';
import { EncoreDisco, DISCO, DISCO_DMG } from '../encore-disco.js';
import { LOOK } from '../look.js';
import { CONTENT, compileBosses, withBadNight } from '../content.js';
import { parse } from '../kdl.js';
import { callouts, rememberWin, ENCORE_KEY, ticketStubs } from '../encore-memory.js';
import { mergeSaves } from '../cloud-save.js';
import { buildEncoreBoss, MOVES } from '../encore-model.js';
import { EncoreRecords, landing } from '../encore-records.js';
import { EncoreWall } from '../encore-wall.js';
import { EncorePyro } from '../encore-pyro.js';
import { bus, PLAYER } from '../events.js';
import { sfx } from '../sfx.js';
import { EncoreHints, ENCORE_HINTS, ENCORE_HINTS_KEY } from '../first-run.js';
import { story, ok, V, encoreFight, step, stub, G, record, fresh } from './kit.js';

const N = ENCORE.tiles, S = ENCORE.tileSize, BOSS = ENCORE.bossSpace;
const BPM = TRACKS.encore.bpm, DT = 1 / 60;   // the floor plays to the Encore's track
function make() {
  const scene = new THREE.Scene(), arena = buildAct4(scene), world = new World(scene, { staticScene: true });
  for (const m of arena.solids) if (m.userData.noCollide) world.addCollider(m, false);
  world.focus(V(0, 0, 0.3), 1);
  const hits = [], floor = new EncoreFloor(arena, { onHit: (dmg, c) => hits.push({ dmg, name: c.name, beat: floor.beat }) });
  return { scene, arena, world, floor, hits, done() { floor.dispose(); arena.dispose(); } };
}
// a stand-in jelly standing still: only its feet and radius matter to the floor
const standing = (x, z, y = 0) => ({ position: V(x, y, z), cfg: { radius: CONFIG.player.radius } });
// step the floor from beat `from` to `to`, a frame at a time at the song's tempo
function play(floor, player, from, to, each) { for (let b = from; b <= to; b += DT * BPM / 60) { each?.(b); floor.update(b, player); } }
const at = (i) => [tileX(i % N), tileZ((i / N) | 0)];

story('encore/ring-travels-a-tile-a-beat', {
  about: 'The ring leaves the front of the pyramid and moves out a tile every third of a beat, one tile thick, so each tile goes off once.',
  setup() {},
  play() {
    const steps = PATTERNS.ring.steps({}), r0 = BOSS.depth / 2 + S / 2, seen = new Map();
    let thick = true;
    steps.forEach((tiles, k) => tiles.forEach((i) => {
      const [x, z] = at(i);
      thick &&= Math.abs(Math.hypot(x - BOSS.center[0], z - BOSS.center[2]) - (r0 + k * S)) < S / 2;
      seen.set(i, (seen.get(i) || 0) + 1);
    }));
    const once = [...seen.values()].every((n) => n === 1);
    return ok(steps.length >= 7 && thick && once && seen.size > 100, { steps: steps.length, tiles: seen.size, thick, once });
  },
});

story('encore/a-standing-jelly-is-hit-on-the-beat', {
  about: 'A jelly standing on a tile of the ring\'s 4th step is hit when that step goes off (a beat in, a step every third of a beat), not before, once, for the floor\'s heavy damage.',
  setup() {},
  play() {
    const T = make();
    try {
      T.floor.cast('ring', 0);
      const tile = T.floor.casts[0].steps[3][Math.floor(T.floor.casts[0].steps[3].length / 2)];
      play(T.floor, standing(...at(tile)), -3, 8);
      const h = T.hits[0];
      const due = 3 * FLOOR_STEP;
      return ok(Math.abs(FLOOR_STEP - 1 / 3) < 1e-9 && T.hits.length === 1 && h.beat >= due && h.beat < due + 0.05 && h.dmg === FLOOR_DMG, { hits: T.hits });
    } finally { T.done(); }
  },
});

// a real jelly on the arena floor, on a tile the ring's 5th step reaches; it jumps
// `early` beats before then (null: it never jumps)
function jumpTheRing(early) {
  const T = make();
  try {
    const p = new Player(T.world, CONFIG.player); T.scene.add(p.mesh);
    T.floor.cast('ring', 0);
    const steps = T.floor.casts[0].steps[4], tile = steps.find((i) => Math.abs(tileX(i % N)) < 0.07) ?? steps[0];
    const [x, z] = at(tile);
    p.spawn(V(x, 0.01, z)); p.snapToGround();
    let jump = false;
    const input = { moveAxes: () => ({ x: 0, y: 0 }), consumeJump: () => { const j = jump; jump = false; return j; }, jumpHeld: false };
    let jumped = false, maxY = 0, overAtDue = null;
    const due = T.floor.stepAt(T.floor.casts[0], 4), band = LOOK.num('encore-floor-height', 0.04);
    play(T.floor, p, -3, 6, (b) => {
      if (early !== null && !jumped && b >= due - early) { jump = jumped = true; }
      T.world.focus(p.position, DT); p.update(DT, input, 0); maxY = Math.max(maxY, p.position.y);
      if (overAtDue === null && b >= due) overAtDue = p.position.y >= band;
    });
    return { hits: T.hits.length, maxY, overAtDue };
  } finally { T.done(); }
}
story('encore/a-jump-on-the-beat-clears-the-floor', {
  about: 'A real jump pressed just before the wave reaches you (a quarter beat) clears its hot tile; one pressed 3.2 beats early has landed by then and is hit, and so is a jelly that never jumps. A jump hangs about 2.7 beats at 128 BPM.',
  setup() {},
  play() {
    const onBeat = jumpTheRing(0.25), early = jumpTheRing(3.2), never = jumpTheRing(null);
    return ok(onBeat.hits === 0 && early.hits === 1 && never.hits === 1 && onBeat.maxY > 0.15, { onBeat, early, never });
  },
});

story('encore/landing-in-the-waves-wake-is-hit', {
  about: 'A hot tile keeps hurting while it is lit (just under half a beat), not only the instant it goes off: a jump pressed so early that the jelly is still over the wave as its tile goes off, but lands while that tile is lit, is hit.',
  setup() {},
  play() {
    const tries = [];
    for (let early = 2.3; early <= 3.1; early += 0.05) tries.push({ early: +early.toFixed(2), ...jumpTheRing(early) });
    const wake = tries.filter((t) => t.overAtDue && t.hits === 1);
    return ok(wake.length >= 1, { wake: wake.map((t) => t.early), tries: tries.map((t) => `${t.early}:${t.overAtDue ? 'over' : 'down'}/${t.hits}`) });
  },
});

story('encore/the-arc-gap-is-safe-to-stand-in', {
  about: 'An arc is a ring with a gap: a jelly standing in its gap is never hit, while the same spot under a full ring is.',
  setup() {},
  play() {
    const T = make();
    try {
      const spot = standing(BOSS.center[0], 0.3);
      T.floor.cast('arc', 0, { heading: 0 }); play(T.floor, spot, -3, 14);
      const inGap = T.hits.length;
      T.floor.reset(); T.floor.cast('ring', 20); play(T.floor, spot, 17, 34);
      return ok(inGap === 0 && T.hits.length === 1, { inGap, ring: T.hits.length });
    } finally { T.done(); }
  },
});

story('encore/arrows-four-beats-apart-are-a-run-of-jumps', {
  about: 'A chevron leads with its tip and crosses the floor a row every third of a beat. Three arrows down, four beats apart, each hit a jelly that stands still: three jumps in a row.',
  setup() {},
  play() {
    const T = make();
    try {
      const steps = PATTERNS.arrow.steps({ dir: 'down' }), mid = steps.find((s) => s.some((i) => (i / N | 0) === 8));
      const rows = (cols) => mid.filter((i) => cols.includes(i % N)).map((i) => (i / N) | 0);
      const tipLeads = Math.min(...rows([5, 6])) > Math.max(...rows([0, 11]));
      for (const at of [4, 8, 12]) T.floor.cast('arrow', at, { dir: 'down' });
      play(T.floor, standing(tileX(5), tileZ(9)), -2, 18);
      const arrows = T.hits.filter((h) => h.name === 'arrow').length;
      return ok(tipLeads && arrows === 3, { tipLeads, hits: T.hits.map((h) => `${h.name}@${h.beat.toFixed(2)}`) });
    } finally { T.done(); }
  },
});

story('encore/the-wave-has-no-warning-and-is-its-djs-colour', {
  about: 'By the owner\'s call there are no Warning tiles: a tile stays dark until its step goes off, then lights in its DJ\'s colour (the silver DJ\'s electric blue, the gold DJ\'s gold) with its volume at the hit\'s height, both gone just under half a beat after. The pyramid lights in that colour over the bar before. No light is added.',
  setup() {},
  play() {
    const T = make();
    try {
      let lights = 0; T.arena.root.traverse((o) => { if (o.isLight) lights++; });
      const silver = T.floor.cast('ring', 6, { dj: 'silver' }), i = silver.steps[2][0], due = T.floor.stepAt(silver, 2);
      const c = new THREE.Color(), m = new THREE.Matrix4(), pos = V(0, 0, 0), q = new THREE.Quaternion(), sc = V(0, 0, 0), panels = T.arena.root.getObjectByName('Encore attack lighting').geometry.attributes.color;
      let now = 2;
      const look = (b) => { for (; now < b; now = Math.min(b, now + 0.05)) T.floor.update(now, null); T.floor.update(b, null); T.arena.tiles.getColorAt(i, c); T.floor.volumes.getMatrixAt(i, m); m.decompose(pos, q, sc); return { r: c.r, g: c.g, b: c.b, height: sc.y, pyramid: [panels.getX(0), panels.getY(0), panels.getZ(0)] }; };
      const windup = look(4), before = look(due - 0.05), on = look(due), after = look(due + 0.5);
      const band = LOOK.num('encore-floor-height', 0.04), blue = (v) => v.b > v.r && v.b > 0.3;
      const dark = before.r + before.g + before.b === 0 && before.height < 1e-3;
      const lit = blue(on) && Math.abs(on.height - band) < 1e-6 && after.r + after.g + after.b === 0 && after.height < 1e-3;
      const windupBlue = windup.pyramid[2] > windup.pyramid[0] && windup.pyramid[2] > 0;
      T.floor.reset();
      const gold = T.floor.cast('ring', 20, { dj: 'gold' }), j = gold.steps[2][0]; now = 16;
      const g = (() => { const b = T.floor.stepAt(gold, 2); for (; now < b; now += 0.05) T.floor.update(now, null); T.floor.update(b, null); T.arena.tiles.getColorAt(j, c); return { r: c.r, g: c.g, b: c.b }; })();
      const golden = g.r > g.b && g.g > g.b;
      let after2 = 0; T.arena.root.traverse((o) => { if (o.isLight) after2++; });
      return ok(dark && lit && windupBlue && golden && lights === 2 && after2 === 2, { before, on, after, windup, gold: g, lights });
    } finally { T.done(); }
  },
});

story('encore/the-djs-wave-pumps-an-arm-on-the-beat', {
  about: 'While a DJ\'s wave plays (from the bar before it to its end) that DJ throws his outer arm up and pumps it, down on every beat; the other DJ stays on the decks, and the arm comes back down after.',
  setup() {},
  play() {
    const T = make();
    try {
      const B = T.arena.boss, [silverArm, goldArm] = B.arms, cast = T.floor.cast('arrow', 8, { dir: 'down', dj: 'gold' });
      const go = (from, to) => { for (let b = from; b <= to; b += 1 / 30) { T.floor.update(b, null); B.update(1 / 60 * 2.13); } };
      go(0, 3.9); const rest = goldArm.rotation.x;
      go(3.9, 10); const onBeat = goldArm.rotation.x;                      // beat 10: the pump is down
      go(10, 10.5); const offBeat = goldArm.rotation.x;                    // half a beat later: up
      const silverStill = Math.abs(silverArm.rotation.x) < 1e-3;
      go(10.5, T.floor.endOf(cast) + 3); const back = goldArm.rotation.x;
      const raised = onBeat < -0.8 && offBeat < onBeat - 0.3, settled = Math.abs(back) < 0.05;
      return ok(B.arms.length === 2 && Math.abs(rest) < 1e-3 && raised && silverStill && settled, { rest, onBeat, offBeat, back, silverStill });
    } finally { T.done(); }
  },
});

story('encore/a-jump-in-time-drops-patterns-instead-of-firing-them', {
  about: 'After a pause or a long frame (the song keeps playing), the floor and the setlist skip what they missed: no burst of hits all at once, and the rest of a pattern still plays.',
  setup() {},
  play() {
    const T = make();
    try {
      const spot = standing(tileX(5), tileZ(9)), set = new SetList(T.floor, 0, { random: () => 0.5 });
      play(T.floor, spot, -8, 13, (b) => set.update(b));
      const before = T.hits.length;
      set.update(40); T.floor.update(40, spot);                       // 27 beats later at once
      const burst = T.hits.length - before;
      play(T.floor, spot, 40, 60, (b) => set.update(b));
      // a 1.2 s hitch in the middle of a ring keeps the ring: its later steps still go off
      T.floor.reset(); const ring = T.floor.cast('ring', 70); play(T.floor, null, 66, 70.5);
      T.floor.update(71.9, null); const kept = T.floor.casts.length === 1 && ring.fired === Math.floor(1.9 / FLOOR_STEP + 1e-9);
      return ok(burst === 0 && kept && T.floor.casts.length + T.hits.length > before, { before, burst, kept, after: T.hits.length });
    } finally { T.done(); }
  },
});

story('encore/the-encore-song-plays-at-121-bpm', {
  about: 'The synthesized fallback song (original French house, played if the track can\'t load) schedules its bars without error, and Music.beatNow counts its beats from the first downbeat.',
  setup() {},
  play() {
    const ctx = new OfflineAudioContext(2, 44100 * 3, 44100), m = new Music(ctx, ctx.destination), BPM = SONGS.encore.bpm;
    m.play('encore'); m.I = m.target = 0.9;
    m.schedule(m.t0 + 8 * 60 / BPM * 4);                              // 8 bars, every layer
    const beat = m.beatNow(), expect = -m.t0 * BPM / 60;
    return ok(SONGS.encore.bpm === 121 && m.step >= 8 * 16 && Math.abs(beat - expect) < 1e-6, { bpm: SONGS.encore.bpm, steps: m.step, beat });
  },
});

story('encore/the-track-loops-on-whole-bars-and-rests-in-its-breakdown', {
  about: 'The Encore\'s track starts 64 beats in (the intro skipped) and loops back there from the end of its 159th bar, a whole number of bars, so its beat counts on across the loop; the setlist leaves out any pattern that would play into its breakdown (the kick out, the file\'s bars 75 to 79), on every time round.',
  setup() {},
  play() {
    const ctx = new OfflineAudioContext(1, 44100, 44100), T = new SongTrack(ctx, ctx.destination, TRACKS.encore);
    T.buffer = ctx.createBuffer(1, 44100 * 300, 44100); T.play();
    const p = 60 / T.bpm, from = TRACKS.encore.offset + 64 * p, whole = Math.abs(T.src.loopStart - from) < 1e-9 && Math.abs(T.src.loopEnd - T.src.loopStart - (159 * 4 - 64) * p) < 1e-9 && T.src.loopEnd <= T.buffer.duration && T.loopBeats === 159 * 4 - 64;
    const L = T.loopBeats, f = (fileBeat) => fileBeat - 64, quiet = T.quiet(f(75 * 4)) && T.quiet(f(79 * 4 + 3)) && !T.quiet(f(74 * 4 + 3)) && !T.quiet(f(80 * 4)) && T.quiet(L + f(77 * 4)) && !T.quiet(0);
    const floor = { casts: [], cast(name, at) { this.casts.push(at); } }, set = new SetList(floor, 0, { random: () => 0.5, quiet: (b) => T.quiet(b) });
    for (let b = 0; b < 2 * L; b += 0.5) set.update(b);
    const rests = floor.casts.every((at) => !T.quiet(at) && !T.quiet(at + 8)), plays = floor.casts.length > 30;
    T.stop();
    return ok(whole && quiet && rests && plays, { whole, quiet, rests, casts: floor.casts.length });
  },
});

story('encore/a-seek-jumps-the-recording-on-a-bar-line-and-the-beat-counts-on', {
  about: 'The Encore\'s recording jumps to a named bar on a bar line (song-track.js `seeks`: its breakdown, bar 75, for the reboot; bar 44, the build to the bass coming back, for the last song): from that beat the file plays from that bar, a new source fading in as the old one fades out, and its breakdown and drop read from the new place; the beat count never moves (no jump back for the fight to mistake for a rewind), and beats before the jump read as they did. Played again (a second Encore on the page), none of the old jumps carry over.',
  setup() {},
  play() {
    const ctx = new OfflineAudioContext(1, 44100, 44100), T = new SongTrack(ctx, ctx.destination, TRACKS.encore);
    T.buffer = ctx.createBuffer(1, 44100 * 300, 44100); T.play(100);
    const p = 60 / T.bpm, before = T.beatNow(), was = T.bar(119), old = T.src;
    const jumped = T.seek(120, 'reboot');
    const breakdown = T.bar(120) === 75 && T.quiet(120) && T.quiet(139) && !T.quiet(140) && T.bar(119) === was;
    const swapped = T.src !== old && Math.abs(T.at(120) - (TRACKS.encore.offset + 75 * 4 * p)) < 1e-9;
    T.seek(200, 'last');
    const drop = T.bar(200) === 44 && T.bar(216) === 48 && !T.quiet(200) && T.bar(150) === 82;
    const counts = T.beatNow() === before && T.beatNow() >= 100;
    const named = T.seek(240, 'nowhere') === false;
    T.stop(); T.play(300);                                                // (played again: none of the old jumps carry over)
    const fresh = T.jumps.length === 0 && T.bar(300) === new SongTrack(ctx, ctx.destination, TRACKS.encore).bar(300);
    T.stop();
    return ok(jumped && breakdown && swapped && drop && counts && named && fresh, { jumped, breakdown, swapped, drop, counts, named, fresh, again: T.bar(300), bars: [T.bar(119), T.bar(120), T.bar(200)] });
  },
});

story('encore/a-stuck-track-decode-is-tried-again', {
  about: 'A phone could get stuck decoding the Encore\'s 5 minute track. A decode not done within the track\'s `wait` is started again once (a second one that finishes is used); if both stick, load() is false and the fight plays on its own clock with no other song in its place.',
  setup() {},
  async play() {
    const small = { ...TRACKS.encore, url: './assets/audio/fireball-flight.mp3', wait: 0.2 };
    const stuck = new OfflineAudioContext(1, 44100, 44100);
    stuck.decodeAudioData = () => new Promise(() => {});                 // never settles
    const T = new SongTrack(stuck, stuck.destination, small), t0 = performance.now();
    const gave = await T.load(), took = performance.now() - t0;
    const once = new OfflineAudioContext(1, 44100, 44100), real = once.decodeAudioData.bind(once);
    let calls = 0;
    once.decodeAudioData = (b) => (++calls === 1 ? new Promise(() => {}) : real(b));   // stuck the first time only
    const again = await new SongTrack(once, once.destination, small).load();
    return ok(gave === false && !T.buffer && took >= 350 && took < 2000 && again === true && calls === 2, { gave, took: Math.round(took), again, calls });
  },
});

story('encore/a-slow-track-decode-is-used-when-it-lands', {
  about: 'A decode that finishes after load() gave up (a slow phone) is kept: it becomes the buffer and `loaded` settles, so the Encore plays its recording late instead of staying silent, with no second decode thrown away.',
  setup() {},
  async play() {
    const small = { ...TRACKS.encore, url: './assets/audio/fireball-flight.mp3', wait: 0.1 };
    const ctx = new OfflineAudioContext(1, 44100, 44100), got = ctx.createBuffer(1, 44100, 44100);
    let calls = 0; const late = [];
    ctx.decodeAudioData = () => (++calls === 1 ? new Promise((res) => late.push(res)) : new Promise(() => {}));   // the first lands late, the second never
    const T = new SongTrack(ctx, ctx.destination, small), gave = await T.load();
    late[0](got);
    const landed = await Promise.race([T.loaded, new Promise((r) => setTimeout(() => r(false), 1000))]);
    return ok(gave === false && landed === true && T.buffer === got && calls === 2, { gave, landed, calls });
  },
});

story('encore/a-failed-track-download-is-tried-again', {
  about: 'A track download that fails is fetched again after a short wait (twice more), and the file that finally arrives is used; a download that fails every time still ends in an error, and the next try starts over.',
  setup() {},
  async play() {
    const realFetch = window.fetch;
    try {
      let calls = 0;
      const base = { ...TRACKS.encore, retry: [0.05, 0.05] };
      window.fetch = (u) => (++calls < 3 ? Promise.reject(new Error('offline')) : Promise.resolve(new Response(new Uint8Array([1, 2, 3]))));
      const bytes = await fetchTrack({ ...base, url: './retry-test-a.mp3' });
      const good = bytes.byteLength === 3 && calls === 3;
      calls = 0; window.fetch = () => (++calls, Promise.reject(new Error('offline')));
      const failed = await fetchTrack({ ...base, url: './retry-test-b.mp3' }).then(() => false, () => true);
      const exhausted = failed && calls === 3;
      calls = 0; window.fetch = () => (++calls, Promise.resolve(new Response(new Uint8Array([9]))));
      const again = await fetchTrack({ ...base, url: './retry-test-b.mp3' });   // (a failure isn't remembered)
      return ok(good && exhausted && again.byteLength === 1, { good, exhausted, calls });
    } finally { window.fetch = realFetch; }
  },
});

// a song file (url) on the Encore's grid: its duration, and how much louder the low end is just after each beat than
// halfway between (bar `quiet` beats left out), and in the file's breakdown against the bars round it
async function kicksOn(url) {
  const T = TRACKS.encore, data = await (await fetch(url)).arrayBuffer();
  const rate = 11025, buf = await new OfflineAudioContext(1, 1, rate).decodeAudioData(data);
  const off = new OfflineAudioContext(1, Math.ceil(buf.duration * rate), rate), src = off.createBufferSource(), lp = off.createBiquadFilter();
  src.buffer = buf; lp.type = 'lowpass'; lp.frequency.value = 150; src.connect(lp).connect(off.destination); src.start();
  const x = (await off.startRendering()).getChannelData(0), p = 60 / T.bpm;
  const loud = (t) => { let e = 0; const a = Math.round(t * rate); for (let i = a; i < a + rate * 0.04; i++) e += x[i] * x[i]; return e; };
  let on = 0, between = 0, rest = 0, round = 0;
  for (let k = 8; k < T.bars * 4 - 8; k++) {
    const t = T.offset + k * p, bar = Math.floor(k / 4);
    if (T.quiet.includes(bar)) { rest += loud(t); continue; }
    on += loud(t); between += loud(t + p / 2);
    if (bar >= T.quiet[0] - 5 && bar <= T.quiet.at(-1) + 5) round += loud(t);
  }
  return { duration: buf.duration, fits: T.offset + T.bars * 4 * p <= buf.duration, ratio: on / between, rests: (rest / T.quiet.length) / (round / 10) };
}

story('encore/the-track-beat-grid-lands-on-its-kicks', {
  about: 'The track loads and its measured grid (128 BPM, first beat 0.052 s) sits on the kicks: the low end is far louder just after each beat than halfway between beats, through the whole song.',
  setup() {},
  async play() {
    const { duration, fits, ratio } = await kicksOn(TRACKS.encore.url);
    return ok(Math.abs(duration - 300) < 1 && fits && ratio > 2, { duration, ratio });
  },
});

story('encore/streamer-safe-music-swaps-the-song-and-keeps-its-beat', {
  about: 'Settings > Streamer-safe music On (kept in `jellyrun.safeMusic`): the Encore plays its stand-in (encore-stand-in.mp3) instead of the Westend edit, on the same grid. The beat, bars, seeks, breakdown and drop read the same either way, and the stand-in\'s kicks land on that grid (128 BPM, first beat 0.052 s, 159 bars) with the kick out in bars 75 to 79. Off puts the Westend edit back.',
  setup() { fresh({ elites: false }); },
  async play() {
    const { mainMenu: menu } = G(), over = menu.overlay, sheet = over.querySelector('.menu-settings');
    const pressed = () => sheet.querySelector('[data-safe][aria-pressed="true"]')?.dataset.safe;
    const was = localStorage.getItem('jellyrun.safeMusic'), T = TRACKS.encore, grid = JSON.stringify({ ...T, url: 0 });
    const ctx = new OfflineAudioContext(1, 44100, 44100);
    const clock = () => { const t = new SongTrack(ctx, ctx.destination, T); t.buffer = ctx.createBuffer(1, 44100 * 300, 44100); t.play(100); t.seek(120, 'reboot'); t.seek(200, 'last'); const r = [t.beatNow(), t.at(120), t.at(200), t.bar(119), t.bar(120), t.bar(216), t.quiet(130), t.drop(-32)]; t.stop(); return JSON.stringify(r); };
    try {
      menu.show(); over.hidden = false; step(1);
      over.querySelector('.menu-gear').click();
      const before = { url: T.url, pressed: pressed(), clock: clock() };
      sheet.querySelector('[data-safe="on"]').click();
      const on = T.url.endsWith('encore-stand-in.mp3') && pressed() === 'on' && localStorage.getItem('jellyrun.safeMusic') === 'on';
      const same = JSON.stringify({ ...T, url: 0 }) === grid && clock() === before.clock;
      const kicks = await kicksOn(T.url), fits = Math.abs(kicks.duration - 300) < 1 && kicks.fits && kicks.ratio > 1.8 && kicks.rests < 0.3;   // (its bass plays the off-beats, so halfway is louder than in the edit)
      sheet.querySelector('[data-safe="off"]').click();
      const off = T.url === before.url && T.url.endsWith('encore-around-the-world.mp3') && pressed() === 'off' && localStorage.getItem('jellyrun.safeMusic') === null;
      sheet.querySelector('[data-act="sheet-close"]').click();
      return ok(before.pressed === 'off' && on && same && fits && off, { before, on, same, kicks, off });
    } finally {
      if (was == null) localStorage.removeItem('jellyrun.safeMusic'); else localStorage.setItem('jellyrun.safeMusic', was);
    }
  },
});

// a pattern's steps, and the tile a spot is on
const tileAt = (x, z) => Math.floor((z + N * S / 2) / S) * N + Math.floor((x + N * S / 2) / S);
const angle = (i) => Math.atan2(tileX(i % N) - BOSS.center[0], tileZ((i / N) | 0) - BOSS.center[2]);
story('encore/sweep-closing-gate-and-pincer-shapes', {
  about: 'The four newer waves: a sweep is a radar line swinging across the floor from the pyramid (each tile in front once, in angle order, either way round); a closing ring shrinks a tile a step onto its spot, ending on it; a gate is a whole row with a two-tile gap; a pincer is two walls from the sides meeting in the middle.',
  setup() {},
  play() {
    const cw = PATTERNS.sweep.steps({ spin: 1 }), ccw = PATTERNS.sweep.steps({ spin: -1 }), flat = (st) => st.flat();
    const once = new Set(flat(cw)).size === flat(cw).length && flat(cw).length > 80;
    const order = cw.every((st, k) => k === 0 || st.every((i) => cw[k - 1].every((j) => angle(i) >= angle(j))));
    const reverse = ccw.every((st, k) => k === 0 || st.every((i) => ccw[k - 1].every((j) => angle(i) <= angle(j))));
    const on = [tileX(3), tileZ(8)], cl = PATTERNS.closing.steps({ on });
    const ends = cl.at(-1).includes(tileAt(...on)) && cl.length === 8 && !cl.slice(0, -1).some((st) => st.includes(tileAt(...on)));
    const g = PATTERNS.gate.steps({ dir: 'down', gap: 4 }), gapOpen = g.every((st) => !st.some((i) => i % N === 4 || i % N === 5)), rows = g.every((st) => new Set(st.map((i) => (i / N) | 0)).size === 1 && st.length === N - 2);
    const pc = PATTERNS.pincer.steps(), meets = pc.length === N / 2 && pc.every((st, k) => st.every((i) => i % N === k || i % N === N - 1 - k));
    return ok(once && order && reverse && ends && gapOpen && rows && meets, { sweepSteps: cw.length, once, order, reverse, closing: cl.length, ends, gapOpen, rows, meets });
  },
});

story('encore/the-gap-the-squeeze-and-the-closing-ring-hit-as-they-should', {
  about: 'Standing in a gate\'s gap is safe and anywhere else on its way is hit; a pincer hits a jelly in the middle as its walls meet; a closing ring cast on the jelly hits it standing still and misses it jumping as it closes.',
  setup() {},
  play() {
    const T = make();
    try {
      const run = (name, o, spot, to = 12) => { T.floor.reset(); T.hits.length = 0; T.floor.cast(name, 0, o); play(T.floor, spot, -2, to); return T.hits.length; };
      const inGap = run('gate', { dir: 'down', gap: 4 }, standing(tileX(4), tileZ(9))), offGap = run('gate', { dir: 'down', gap: 4 }, standing(tileX(8), tileZ(9)));
      const middle = run('pincer', {}, standing(tileX(5), tileZ(9)));
      const on = [tileX(6), tileZ(9)], still = run('closing', { on }, standing(...on));
      const lastAt = (7 * FLOOR_STEP), jumping = (() => { T.floor.reset(); T.hits.length = 0; T.floor.cast('closing', 0, { on }); const p = standing(...on); play(T.floor, p, -2, 6, (b) => { p.position.y = b > lastAt - 0.5 && b < lastAt + 0.5 ? 0.1 : 0; }); return T.hits.length; })();
      return ok(inGap === 0 && offGap === 1 && middle === 1 && still === 1 && jumping === 0, { inGap, offGap, middle, still, jumping });
    } finally { T.done(); }
  },
});

// a stand-in floor that only records what it's asked to play
const recorder = () => ({ casts: [], cast(name, at, o) { this.casts.push({ name, at, ...o }); } });
story('encore/waves-play-as-written-phrases-per-stage', {
  about: 'Each stage plays its floor waves as written four-bar phrases (bosses.kdl `phrases`): every phrase heard is one of that stage\'s own, shape for shape and way for way, never the same one twice running, more than one turning up; each holds two waves as before (the last song two at a time), only lines (never a ring or an arc), a wave from a wing always that side\'s DJ. The sound check opens with the silver DJ\'s wave from his wing, answered by the gold DJ from his; no stage plays two waves closer than 8 beats (the old spacing), and a stage that changes partway through a phrase lets it finish and opens its own on the next phrase line, keeping that spacing. A set list with no phrases still draws at random, never the same pattern twice running.',
  setup() {},
  play() {
    const lcg = (seed) => () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
    const P = CONTENT.bosses.encore.phrases, out = {};
    for (const stage of ['warmup', 'set1', 'set2', 'set3', 'last']) {
      const f = recorder(), set = new SetList(f, 0, { random: lcg(7), stage: () => stage, slot: () => false, phrases: P });
      for (let b = -6; b <= 16 * 40; b += 0.5) set.update(b);
      // the casts phrase by phrase (16 beats each): which bars had waves and what they were
      const heard = [];
      for (const c of f.casts) { const k = Math.floor(c.at / 16), bar = (c.at % 16) / 4; ((heard[k] ||= [null, null, null, null])[bar] ||= []).push(c); }
      heard.pop();                                                     // (the last phrase is cut off by the end of the roll)
      const match = (h, p) => p.every((bar, i) => (!bar && !h[i]) || (bar && h[i] && bar.every((w, n) => h[i][n]?.name === w.name && (!w.dir || h[i][n].dir === w.dir))));
      const which = heard.map((h) => P[stage].findIndex((p) => match(h, p)));
      const per = stage === 'last' ? 4 : 2;
      out[stage] = {
        written: which.every((w) => w >= 0), fresh: which.every((w, k) => k === 0 || w !== which[k - 1]), variants: new Set(which).size > 1,
        count: heard.every((h) => h.flat().filter(Boolean).length === per), lines: f.casts.every((c) => LINE_WAVES.includes(c.name)),
        sides: f.casts.every((c) => (c.dir === 'right' ? c.dj === 'silver' : c.dir === 'left' ? c.dj === 'gold' : true)),
        first: heard[0]?.map((b) => b && b.map((c) => `${c.name}:${c.dir ?? ''}@${c.dj}`).join('+')),
        spaced: [...new Set(f.casts.map((c) => c.at))].every((at, k, a) => k === 0 || at - a[k - 1] >= 8),
      };
    }
    const callAnswer = out.warmup.first[0].endsWith('@silver') && out.warmup.first[2].endsWith('@gold');
    // set 2 to set 3 on the 2nd bar of a phrase (beat 36): set 2's phrase finishes, set 3's opens on the next line (beat 48)
    const g = recorder(), turn = new SetList(g, 0, { random: lcg(3), stage: () => (turn.next >= 9 ? 'set3' : 'set2'), slot: () => false, phrases: P });
    for (let b = -6; b <= 64; b += 0.5) turn.update(b);
    const at = (t) => g.casts.filter((c) => c.at === t).map((c) => c.name);
    const opened = at(36).length === 0 && P.set2.some((p) => p[0][0].name === at(32)[0] && p[2][0].name === at(40)[0]) && P.set3.some((p) => p[0][0].name === at(48)[0])
      && g.casts.every((c, k) => k === 0 || c.at - g.casts[k - 1].at >= 8);
    const f = recorder(), set = new SetList(f, 0, { random: lcg(1) });
    for (let b = -6; b <= 400; b += 0.5) set.update(b);
    const names = f.casts.map((c) => c.name), random = names.length > 20 && names.every((n, k) => k === 0 || n !== names[k - 1]);
    const good = Object.values(out).every((r) => r.written && r.fresh && r.variants && r.count && r.lines && r.sides && r.spaced);
    return ok(good && callAnswer && opened && random, { callAnswer, opened, random, turned: g.casts.map((c) => c.at), ...out });
  },
});

story('encore/a-phrase-or-line-written-wrong-is-refused', {
  about: 'bosses.kdl refuses a callout line that is not 3 to 6 words in capitals or names no known need, and a phrase that is not four bars, does not hold exactly two waves (the plain set\'s count), names a shape that is not a line wave, gives a way to a sweep or pincer, or names a DJ for a wave from a wing; a good one loads.',
  setup() {},
  play() {
    const load = (line) => { try { return compileBosses(parse(`boss "x" icon="x" hp=1 contact=1 {\n phrases {\n ${line}\n }\n}`, 'test.kdl')).x.phrases; } catch (e) { return e.message; } };
    const bad = ['set1 "arrow:right" "-" "-"', 'set1 "arrow:right" "gate:left" "sweep" "-"', 'set1 "ring" "-" "sweep" "-"', 'set1 "sweep:left" "-" "sweep" "-"', 'set1 "arrow:right@gold" "-" "sweep" "-"'].map(load);
    const good = load('set1 "arrow:right" "-" "sweep@gold+gate:down" "-"');
    const line = (l) => { try { return compileBosses(parse(`boss "x" icon="x" hp=1 contact=1 {\n lines {\n ${l}\n }\n}`, 'test.kdl')).x.lines; } catch (e) { return e.message; } };
    const badLines = ['any "TOO SHORT"', 'any "ONE TWO THREE FOUR FIVE SIX SEVEN"', 'any "not in capitals here"', 'soon "OPENING ACTS CLEARED"', 'type "{TYPE} MIND THE CABLES"'].map(line);
    const goodLine = line('type "{type} · MIND THE CABLES"');
    const lines = badLines.every((e) => typeof e === 'string') && goodLine.type?.[0] === '{type} · MIND THE CABLES';
    return ok(lines && bad.every((e) => typeof e === 'string') && good.set1?.[0]?.[2]?.[0]?.dj === 'gold' && good.set1[0][2][1].dir === 'down', { bad, good, badLines, goodLine });
  },
});

story('encore/the-drop-sends-two-waves-at-once-one-per-dj', {
  about: 'At the track\'s drop, 64 beats into the fight (the file\'s bars 32 to 39), the waves come two at a time, different patterns, one from each DJ, so both DJs pump; before and after it, one at a time. The drop comes round again on every loop.',
  setup() {},
  play() {
    const ctx = new OfflineAudioContext(1, 44100, 44100), track = new SongTrack(ctx, ctx.destination, TRACKS.encore);
    const f = recorder(), set = new SetList(f, 0, { drop: (b) => track.drop(b) });
    for (let b = -6; b <= 200; b += 0.5) set.update(b);
    const byBeat = new Map(); for (const c of f.casts) byBeat.set(c.at, [...(byBeat.get(c.at) || []), c]);
    const inDrop = [...byBeat].filter(([at]) => at >= 64 && at < 96), outside = [...byBeat].filter(([at]) => at < 64 || at >= 96);
    const pairs = inDrop.length === 4 && inDrop.every(([, w]) => w.length === 2 && w[0].name !== w[1].name && new Set(w.map((c) => c.dj)).size === 2);
    const singles = outside.every(([, w]) => w.length === 1);
    const again = track.drop(64 + track.loopBeats) && !track.drop(63) && !track.drop(96);
    // and on the real floor both DJs dance through it
    const T = make();
    try {
      const real = new SetList(T.floor, 0, { drop: (b) => track.drop(b) });
      for (let b = 56; b <= 72; b += 1 / 30) { real.update(b); T.floor.update(b, null); T.arena.boss.update(1 / 60); }
      const both = T.arena.boss.arms.every((arm) => arm.rotation.x < -0.8);
      return ok(pairs && singles && again && both, { inDrop: inDrop.map(([at, w]) => `${at}:${w.map((c) => `${c.name}/${c.dj}`).join('+')}`), singles, again, both });
    } finally { T.done(); }
  },
});

// the lasers on an arena of their own, hits recorded
function lasersOn() {
  const scene = new THREE.Scene(), arena = buildAct4(scene), hits = [];
  const lasers = new EncoreLasers(arena, { onHit: (dmg, c) => hits.push({ dmg, beat: lasers.beat }) });
  return { scene, arena, lasers, hits, done() { lasers.dispose(); arena.dispose(); } };
}
story('encore/the-laser-flashes-its-band-then-fires-a-plane-that-sweeps', {
  about: 'A club laser\'s Warning is a thin line (3 cm) flashing faintly green on the floor for 2 beats where it will land, with the plane barely there over it; on the beat the plane fires full from its corner\'s emitter and swings 10 cm across the band over a beat, then it is gone and its slot free. No light is added.',
  setup() {},
  play() {
    const T = lasersOn();
    try {
      let lights = 0; T.arena.root.traverse((o) => { if (o.isLight) lights++; });
      const c = T.lasers.cast(4, { corner: 1, on: [0, 0.3], side: 1 }), { plane, band } = c.slot;
      const at = (b) => { for (let x = T.lasers.beat ?? 0; x < b; x += 0.05) T.lasers.update(x, null); T.lasers.update(b, null); return { band: band.visible, flash: band.material.opacity, on: plane.material.uniforms.uOn.value, plane: plane.visible }; };
      const idle = at(1.5), warnA = at(2.6), warnB = at(3.1), fire = at(4.3);
      const apex = new THREE.Vector3().fromBufferAttribute(plane.geometry.attributes.position, 0), [cx, cz] = CORNERS[1];
      const fromEmitter = Math.abs(apex.x - cx) < 1e-6 && Math.abs(apex.z - cz) < 1e-6 && apex.y > 0.3;
      const a0 = T.lasers.line(c, 0).nx, s0 = T.lasers.line(c, 0), p0 = new THREE.Vector3(), p1 = new THREE.Vector3();
      T.lasers.line(c, 0, p0); T.lasers.line(c, 1, p1);
      const swept = Math.abs(p1.clone().sub(p0).dot(new THREE.Vector3(s0.nx, 0, s0.nz)) - LOOK.num('encore-laser-sweep', 0.1)) < 1e-6;
      const gone = at(5.6), freed = !c.slot.cast && !T.lasers.busy;
      let after = 0; T.arena.root.traverse((o) => { if (o.isLight) after++; });
      const thin = Math.abs(band.scale.x - LOOK.num('encore-laser-band', 0.03)) < 1e-9;
      const warns = thin && !idle.band && warnA.band && warnB.band && warnA.flash !== warnB.flash && Math.max(warnA.flash, warnB.flash) <= 0.2 && warnA.on > 0 && warnA.on <= 0.04;
      return ok(warns && fire.on === 1 && fromEmitter && swept && !gone.band && !gone.plane && freed && lights === 2 && after === 2 && typeof a0 === 'number', { idle, warnA, warnB, fire, gone, fromEmitter, swept, freed, lights });
    } finally { T.done(); }
  },
});

story('encore/the-laser-hits-in-its-sweep-and-can-be-jumped-far-from-its-corner', {
  about: 'Standing where the laser is aimed, or in the 10 cm it sweeps over, is a hit (once, for 4 Health); standing just outside its band on the other side is safe. The plane is tall by its corner and low at the far end, so a jump clears it far away and not near the corner.',
  setup() {},
  play() {
    const T = lasersOn();
    try {
      const run = (spot, y = 0) => { T.lasers.reset(); T.hits.length = 0; const c = T.lasers.cast(2, { corner: 3, on: [0, 0], side: 1 }); const p = standing(...spot, y); for (let b = 0; b <= 4; b += 1 / 30) T.lasers.update(b, p); return { n: T.hits.length, c }; };
      const probe = T.lasers.cast(0, { corner: 3, on: [0, 0], side: 1 }), L = T.lasers.line(probe, 0); T.lasers.reset();
      const [cx, cz] = CORNERS[3], along = (t, off) => [cx + L.ux * t + L.nx * off, cz + L.uz * t + L.nz * off];
      const aimed = run(along(0.9, 0)).n, swept = run(along(0.9, 0.06)).n, other = run(along(0.9, -0.08)).n, beyond = run(along(0.9, 0.16)).n;
      const farJump = run(along(L.far - 0.15, 0.03), 0.08).n, nearJump = run(along(0.2, 0.03), 0.08).n;
      const dmg = (() => { run(along(0.9, 0)); return T.hits[0]?.dmg; })();
      return ok(aimed === 1 && swept === 1 && other === 0 && beyond === 0 && farJump === 0 && nearJump === 1 && dmg === LASER_DMG, { aimed, swept, other, beyond, farJump, nearJump, far: L.far });
    } finally { T.done(); }
  },
});

story('encore/a-laser-fires-every-4-beats', {
  about: 'With the lasers rigged, a club laser fires on every bar, every 4 beats, with a floor wave on every other one, from a random corner (all four turn up) to a random side, aimed where the jelly is.',
  setup() {},
  play() {
    const lcg = (seed) => () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
    const shots = [], lasers = { cast(at, o) { shots.push({ at, ...o }); } }, f = recorder();
    const set = new SetList(f, 0, { random: lcg(7), lasers, target: () => [0.1, 0.2] });
    for (let b = -6; b <= 200; b += 0.5) set.update(b);
    const every4 = shots.length > 40 && shots.every((s, k) => s.at === 4 * k), withWaves = f.casts.length > 20 && f.casts.every((c) => shots.some((s) => s.at === c.at)) && f.casts.every((c, k) => k === 0 || c.at - f.casts[k - 1].at === 8);
    const corners = new Set(shots.map((s) => s.corner)).size === 4, sides = new Set(shots.map((s) => s.side)).size === 2, aimed = shots.every((s) => s.target()[0] === 0.1);
    return ok(every4 && withWaves && corners && sides && aimed, { lasers: shots.length, every4, withWaves, corners, sides, aimed });
  },
});

// the disco ball on an arena of its own, hits recorded
function discoOn(opts = {}) {
  const scene = new THREE.Scene(), arena = buildAct4(scene), hits = [];
  const disco = new EncoreDisco(arena, { onHit: (dmg) => hits.push({ dmg, beat: disco.beat }), ...opts });
  return { scene, arena, disco, hits, done() { disco.dispose(); arena.dispose(); } };
}
const roll = (d, from, to, p = null) => { for (let b = from; b <= to; b += 1 / 30) d.update(b, p); };
story('encore/the-disco-ball-visits-when-the-set-list-books-it', {
  about: 'The disco ball never drops on its own: once the set list books a visit (beat 128 here), it comes down for 8 beats, hanging low over the floor while it plays and out of sight otherwise; a visit that would play into the song\'s breakdown is skipped.',
  setup() {},
  play() {
    const T = discoOn({ quiet: (b) => b >= 224 && b < 232 });
    try {
      const D = T.disco, unbooked = [0, 127.5, 128, 200].every((b) => D.showAt(b) === null);
      D.visit(128);
      const shows = [100, 127.5, 128, 135.9, 150].map((b) => D.showAt(b)), when = shows.join() === [null, 128, 128, 128, null].join();
      roll(D, 120, 126); const before = D.hanger.visible;
      roll(D, 126, 130); const down = D.hanger.visible && D.hanger.position.y < 0.6 && D.spots.visible;
      roll(D, 130, 140); const after = !D.hanger.visible && !D.spots.visible;
      D.visit(224); const rests = D.showAt(226) === null;
      return ok(unbooked && when && !before && down && after && rests && DISCO.spots === 32, { unbooked, shows, before, down, after, rests });
    } finally { T.done(); }
  },
});

story('encore/disco-spots-wheel-then-stop-and-flash-then-strike', {
  about: 'Each 4 beats of the show: the 32 spots wheel round for 3 beats (moving), then stop and flash fast between warm white and hot magenta for the 4th; as it ends they strike where they stopped, hurting a jelly on one (once, for 4 Health), jumping or not (a beam of light: a jump doesn\'t clear it), but not one beside them. The second 4 beats turn the other way and strike again. No light is added.',
  setup() {},
  play() {
    const T = discoOn(); T.disco.visit(128);
    try {
      const D = T.disco, q = new THREE.Vector3(), m = new THREE.Matrix4(), c = new THREE.Color();
      let lights = 0; T.arena.root.traverse((o) => { if (o.isLight) lights++; });
      roll(D, 127, 128.5); const a = D.spot(0, D.turn(0.5), new THREE.Vector3()).clone();
      roll(D, 128.5, 129.5); const b = D.spot(0, D.turn(1.5), new THREE.Vector3()).clone();
      const moves = a.distanceTo(b) > 0.01;
      roll(D, 129.5, 131.2); const s1 = D.spot(0, D.turn(3.2), new THREE.Vector3()).clone();
      roll(D, 131.2, 131.8); const s2 = D.spot(0, D.turn(3.8), new THREE.Vector3()).clone();
      const stops = s1.distanceTo(s2) < 1e-9;
      const colours = new Set(); for (let x = 131.0; x < 132; x += 1 / 16) { D.update(x, null); D.spots.getColorAt(0, c); colours.add(c.getHexString()); }
      const flashes = colours.size >= 2;
      const reverse = Math.sign(D.turn(5) - D.turn(4.5)) !== Math.sign(D.turn(1) - D.turn(0.5));
      // strikes: on a stopped spot, beside one, jumping
      const strike = (place, y = 0) => { const R = discoOn({ random: (() => { let s = 9; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); })() }); R.disco.visit(128); try { roll(R.disco, 126, 127.9); const t = R.disco.turn(DISCO.move); const spot = R.disco.spot(0, t, new THREE.Vector3()).clone(); const p = standing(...place(spot, R.disco), y); roll(R.disco, 127.9, 132.2, p); return { n: R.hits.length, dmg: R.hits[0]?.dmg, at: R.hits[0]?.beat }; } finally { R.done(); } };
      const on = strike((s) => [s.x, s.z]), clear = (s, d) => { for (let k = 0; k < 64; k++) { const x = s.x + Math.cos(k) * 0.12, z = s.z + Math.sin(k) * 0.12; let near = false; for (let i = 0; i < 32; i++) { const o = d.spot(i, d.turn(DISCO.move), new THREE.Vector3()); if (o && Math.hypot(o.x - x, o.z - z) < 0.07) near = true; } if (!near) return [x, z]; } return [9, 9]; };
      const beside = strike(clear), jumping = strike((s) => [s.x, s.z], 0.08);
      let after = 0; T.arena.root.traverse((o) => { if (o.isLight) after++; });
      const strikes = on.n === 1 && on.dmg === DISCO_DMG && on.at >= 132 && on.at < 132.1 && beside.n === 0 && jumping.n === 1;
      return ok(moves && stops && flashes && reverse && strikes && lights === after, { moves, stops, colours: [...colours], reverse, on, beside, jumping });
    } finally { T.done(); }
  },
});

// The set list (encore.js SetList). Its waves and lasers at a fixed roll, as recorded when waves became
// line waves every other bar (a laser still every bar)
const lcg = (seed) => () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
const SET_FIXTURE = 'sweep@8:s:s-1 L8:2+ L12:1- gate@16:g:down:g6 L16:1+ L20:2- sweep@24:s:s-1 L24:1- L28:2+ arrow@32:g:down L32:1+ L36:2- gate@40:s:down:g7 L40:3+ L44:1- arrow@48:g:left L48:1- L52:3- pincer@56:g L56:0+ L60:2+ arrow@64:s:down L64:2- L68:1+ pincer@88:g L88:3+ L92:1+ arrow@96:s:down L96:3+ L100:0- pincer@104:g L104:0+ L108:3- arrow@112:g:left L112:2- L116:2+ gate@120:s:down:g9 pincer@120:g L120:2- L124:0+ arrow@128:s:right sweep@128:g:s1 L128:3- L132:1+ gate@136:s:down:g6 L136:2+ L140:1- sweep@144:g:s1 L144:2+ L148:1+ arrow@152:s:right L152:2- L156:2- gate@160:s:down:g9 L160:2- L164:1- sweep@168:g:s-1 L168:0+ L172:2+ gate@176:g:left:g5 L176:1+ L180:2- pincer@184:s L184:3+ L188:2- sweep@192:g:s-1 L192:2+ L196:0- pincer@200:s L200:0- L204:0+ sweep@208:g:s-1 L208:1+ L212:0- pincer@216:s L216:1+ L220:0- sweep@224:g:s-1 L224:2+ L228:2+ pincer@232:s L232:1- L236:3- gate@240:s:right:g3 L240:3+ L244:2+ sweep@248:g:s-1 L248:1- L252:3+ pincer@256:s L256:2+ L260:2+ arrow@264:g:down L264:0+';
const describe = (casts) => casts.map((c) => c.laser != null ? `L${c.laser}:${c.corner}${c.side > 0 ? '+' : '-'}` : `${c.name}@${c.at}:${c.dj[0]}${c.dir ? ':' + c.dir : ''}${c.gap != null ? ':g' + c.gap : ''}${c.spin ? ':s' + c.spin : ''}${c.heading != null ? ':h' + c.heading.toFixed(3) : ''}`).join(' ');
story('encore/the-set-list-lays-out-its-waves-and-lasers-as-recorded', {
  about: 'At a fixed roll, the set list in set 1 lays out exactly the waves and lasers recorded: a line wave every other bar and a laser every bar, the same patterns, options and DJs on the same beats, resting through a breakdown and doubling through a drop.',
  setup() {},
  play() {
    const f = recorder(), lasers = { cast(at, o) { f.casts.push({ laser: at, corner: o.corner, side: o.side }); } };
    const set = new SetList(f, 8, { random: lcg(1), quiet: (b) => b >= 80 && b < 88, drop: (b) => b >= 120 && b < 136, target: () => [0.1, 0.2], lasers });
    for (let b = -6; b <= 260; b += 0.25) set.update(b);
    const got = describe(f.casts), same = got === SET_FIXTURE;
    return ok(same, { same, first: got.split(' ').findIndex((w, k) => w !== SET_FIXTURE.split(' ')[k]), got });
  },
});

story('encore/the-set-list-adds-each-stages-attacks-bar-by-bar', {
  about: 'Whatever stage a bar is laid out in decides what it holds: the warm-up only waves, one at a time (no lasers, no doubling at a drop); from set 1 a laser on every wave; disco ball visits only in set 2, every 8 bars from 4 bars into it (halfway between its slots); sets 1, 2 and 3 open on their set-piece (silver, gold, the duet) on their first bar, then a solo slot every 16 bars, on a bar line, silver and gold in turn in sets 1 and 2, then silver, gold and a duet in set 3, the turn carrying on from stage to stage.',
  setup() {},
  play() {
    // the stage by beat (a stand-in for the Encore's Health)
    const stageAt = (b) => (b < 40 ? 'warmup' : b < 300 ? 'set1' : b < 600 ? 'set2' : 'set3');
    let now = 0;
    const f = recorder(), shots = [], visits = [], slots = [];
    const set = new SetList(f, 8, { random: lcg(3), drop: (b) => b >= 16 && b < 32, stage: () => stageAt(now + 6), lasers: { cast: (at) => shots.push(at) },
      disco: { visit: (at) => visits.push(at) }, slot: (kind, at) => slots.push(`${kind}@${at}`) });
    for (now = -6; now <= 900; now += 0.25) set.update(now);
    const o = set.origin;
    const warm = f.casts.filter((c) => c.at < o), single = warm.length > 0 && new Set(warm.map((c) => c.at)).size === warm.length;
    const noLasers = shots.every((at) => at >= o) && shots.length > 100 && f.casts.filter((c) => c.at >= o).every((c) => shots.includes(c.at));
    const disco = visits.length > 3 && visits.every((at) => stageAt(at) === 'set2' && (at - 300) % 32 === 16);
    const want = [], opens = { set1: 'silver', set2: 'gold', set3: 'duet' };
    let last = null, was = null, next = 0, open = null;
    for (let at = o; at <= 900; at += 4) {
      const st = stageAt(at), kinds = { set1: ['silver', 'gold'], set2: ['silver', 'gold'], set3: ['silver', 'gold', 'duet'] }[st];
      if (st !== was) { was = st; open = opens[st]; next = at; }
      if (at >= next) { last = open ?? kinds[(kinds.indexOf(last) + 1) % kinds.length]; open = null; want.push(`${last}@${at}`); next = at + 64; }
    }
    const solos = slots.join() === want.join() && slots[0] === 'silver@40' && slots.includes('gold@300') && slots.includes('duet@600');
    return ok(o === 40 && single && noLasers && disco && solos, { origin: o, single, noLasers, disco, visits: visits.slice(0, 6), solos, slots: slots.slice(0, 8) });
  },
});

story('encore/the-first-two-solos-come-in-set-1-with-the-real-set-list-numbers', { act: 4, scene: 2,
  about: 'With the numbers in bosses.kdl a fight that never leaves set 1 opens on the silver solo as the warm-up ends and sees the gold solo 12 bars later, so a quick kill still shows both.',
  setup() {},
  play() {
    const K = encoreFight({ hurt: false }).def.skills.set ?? {}, slots = [];
    let now = 0;
    const set = new SetList(recorder(), 0, { random: lcg(7), stage: () => (now + 6 < 32 ? 'warmup' : 'set1'), solo: K.solo, slot: (kind, at) => { slots.push(`${kind}@${(at - set.origin) / 4}`); } });
    for (now = -6; now <= 400; now += 0.25) set.update(now);
    return ok(slots.slice(0, 2).join() === 'silver@0,gold@12', { slots: slots.slice(0, 4), K });
  },
});

story('encore/a-short-fight-still-sees-every-solo', {
  about: 'The solo turn carries on across the 75%, 50% and 25% gates, so a fight paced at about 3.5 minutes (24 bars a stage after a 8 bar warm-up) sees the silver solo, the gold solo and the duet; and the duet never plays above half Health (its turn passes to the next DJ).',
  setup() {},
  play() {
    const stageAt = (b) => (b < 32 ? 'warmup' : b < 128 ? 'set1' : b < 224 ? 'set2' : b < 320 ? 'set3' : 'last');
    let now = 0;
    const slots = [], set = new SetList(recorder(), 0, { random: lcg(5), stage: () => stageAt(now + 6), slot: (kind, at) => { slots.push([kind, stageAt(at)]); } });
    for (now = -6; now <= 416; now += 0.25) set.update(now);
    const kinds = new Set(slots.map(([k]) => k)), early = slots.every(([k, st]) => (k !== 'duet' || st === 'set3' || st === 'last'));
    return ok(kinds.has('silver') && kinds.has('gold') && kinds.has('duet') && early, { slots: slots.map((x) => x.join(' in ')), early, minutes: +(416 * 60 / BPM / 60).toFixed(1) });
  },
});

// the set list in the real fight (an act-4 page in the arena)
const fight = (name, s) => story('encore/' + name, { act: 4, scene: 2, ...s });
const counting = (B) => {
  const n = { floor: 0, laser: 0 };
  for (const [sys, key] of [[B.floor, 'floor'], [B.lasers, 'laser']]) { const real = sys.cast; stub(sys, 'cast', function (...a) { n[key]++; return real.apply(this, a); }); }
  return n;
};
fight('fight-stages-follow-its-health-not-the-clock', {
  about: 'The Encore\'s stage comes from its Health, not the time: behind its opening force field it warms up with waves only (no lasers); then set 1 adds lasers; however long set 1 plays, its disco ball never visits, and a visit is booked within 6 bars of it reaching 75% (set 2). 50% is set 3 and 25% the last song.',
  setup() {},
  play() {
    const B = encoreFight({ guard: true, hurt: false });
    stub(B, 'song', { beat: () => null });
    const n = counting(B);
    step(60 * 6);
    const warm = B.stage === 'warmup' && n.floor >= 1 && n.laser === 0;
    step(60 * 9, () => !B.opening); step(60 * 24, () => n.laser > 0);   // (the lasers rest through set 1's opening solo)
    const set1 = B.stage === 'set1' && n.laser > 0;
    B.clock += 400; step(60 * 16);                                // a long set 1, far past where the old timer dropped the ball
    const noDisco = B.disco.visitAt == null && B.stage === 'set1';
    B.hp = B.maxHp * 0.75; const set2 = B.stage === 'set2';
    step(60 * 16, () => B.disco.visitAt != null);
    const booked = B.disco.visitAt != null && B.disco.visitAt > B.beat - 8;
    const gates = [[0.76, 'set1'], [0.5, 'set3'], [0.26, 'set3'], [0.25, 'last'], [0.1, 'last']].map(([f, want]) => { B.hp = B.maxHp * f; return B.stage === want; });
    const kdl = B.def.skills.stages?.set2 === 0.75 && B.def.skills.stages?.set3 === 0.5 && B.def.skills.stages?.last === 0.25 && B.def.skills.set?.solo === 12 && B.def.skills.set?.disco === 12;
    return ok(kdl && warm && set1 && noDisco && set2 && booked && gates.every(Boolean), { kdl, warm, set1, noDisco, set2, booked, visit: B.disco.visitAt, beat: B.beat, gates, n });
  },
});

fight('each-stage-opens-on-its-set-piece-and-holds-its-health-till-the-bow', {
  about: 'Set 1 opens on the silver solo as the warm-up ends. A hit that would take the Encore past 75% stops its Health just above the line: the rest is banked, shown as a gold run on the Boss bar, and lands as one burst as the silver DJ bows. A burst that goes past 50% too is held again at that line (set 2 is never skipped, and the booth only shorts out once set 2\'s gold solo bows); set 2 opens on the gold solo.',
  setup() {},
  play() {
    const B = encoreFight({ opens: true, hurt: false }), bars = record('boss_health');
    stub(B, 'song', { beat: () => null }); stub(B, 'hurtPlayer', () => {});
    step(60 * 3, () => B.solo);
    const opener = B.solo?.who === 'silver' && B.stage === 'set1';
    step(60 * 4, () => B.beat >= B.solo.at + 0.5);                   // into the solo (hits halved)
    B.damage(B.maxHp * 1.6); step(2);
    const line = B.maxHp * 0.75 + 1, held = B.hp === line && B.hold?.banked > 0 && B.stage === 'set1';
    const banked = (bars.at(-1)?.banked ?? 0) > 0 && /scaleX\(0\.[1-9]/.test(G().hud.$('.boss .bar > b').style.transform);
    const want = B.hold?.banked;
    step(60 * 20, () => B.solo?.exhaled); step(2);
    const landed = B.stage === 'set2' && B.hp === B.maxHp * 0.5 + 1 && Math.abs(B.hold?.banked - (want - (line - B.maxHp * 0.5 - 1))) < 1 && !B.cut;
    step(60 * 30, () => B.solo?.who === 'gold');
    const gold = B.solo?.who === 'gold' && B.stage === 'set2';
    return ok(opener && held && banked && landed && gold, { opener, held, banked, landed, gold, hp: Math.round(B.hp), bank: Math.round(B.hold?.banked ?? 0), stage: B.stage });
  },
});

fight('a-set-piece-booked-before-its-stage-holds-still-releases-it', {
  about: 'When the set list books a stage\'s set-piece in the same frame the stage begins, before the stage\'s hold is set up, the hold still belongs to that set-piece: its bow lands the banked damage, so Health never sticks at the stage line till a later solo.',
  setup() {},
  play() {
    const B = encoreFight({ opens: true, hurt: false });
    stub(B, 'song', { beat: () => null }); stub(B, 'hurtPlayer', () => {});
    step(60 * 3, () => B.solo);
    const S = B.solo; B.hold = null; B.holdFor(B.stage);           // (the order the race leaves: solo first, then the hold)
    const adopted = S?.who === 'silver' && B.hold?.solo === S;
    step(60 * 4, () => B.beat >= S.at + 0.5);
    B.damage(B.maxHp * 0.8); step(2);   // (halved in the solo: past 75%, short of 50%)
    const held = B.hp === B.maxHp * 0.75 + 1 && B.hold?.banked > 0;
    step(60 * 20, () => S.exhaled); step(2);
    const released = B.hp < B.maxHp * 0.75 && B.stage === 'set2';
    return ok(adopted && held && released, { adopted, held, released, hp: Math.round(B.hp), stage: B.stage });
  },
});

fight('a-clean-bow-takes-a-quarter-more', {
  about: 'A bow after a solo that never hit the jelly takes 1.25x (bosses.kdl solo `bonus`); a bow after a hit landed takes 1x, as does the song\'s breakdown bow.',
  setup() {},
  play() {
    const B = encoreFight({ hurt: false });
    const K = B.def.skills.solo, hit = () => { const was = B.hp; B.damage(100); return Math.round(was - B.hp); };
    B.solo = { who: 'silver', at: -100, end: -90, bowing: true, clean: true, bowEnd: 1e9 }; stub(B, 'soloStep', () => {});
    Object.defineProperty(B, 'exposed', { get: () => true, configurable: true });   // (bowing, as the bow's beats would say)
    const clean = hit();
    B.solo.clean = false; const hurt = hit();
    B.solo = null; const breakdown = hit();
    delete B.exposed;
    return ok(K.bonus === 1.25 && clean === 125 && hurt === 100 && breakdown === 100, { bonus: K.bonus, clean, hurt, breakdown });
  },
});

fight('the-reboot-plays-over-the-breakdown-and-the-last-song-starts-on-the-drop', {
  about: 'As the short-out cut scene ends the Encore asks its song to jump to the breakdown (`reboot`) on the next bar line a beat or more ahead, so the kick comes back about as its reboot field shatters; entering the last song it asks for bar 44 (`last`: the bass back 4 bars in). Its beat goes on forward through both: the set list is never rebuilt as for a rewind.',
  setup() {},
  play() {
    const B = encoreFight({ hurt: false }), asked = [];
    let clock = 40;
    stub(B, 'song', { beat: () => clock, quiet: () => false, drop: () => false, seek: (at, name) => { asked.push([name, at, +B.beat.toFixed(2)]); return true; } });
    step(5); clock += 0.05;
    B.damage(B.hp - B.maxHp * 0.45);
    for (let i = 0; i < 60 * 8 && (B.cut || !asked.length); i++) { clock += 128 / 60 / 60; step(1); }
    const reboot = asked[0]?.[0] === 'reboot' && asked[0][1] % 4 === 0 && asked[0][1] - asked[0][2] >= 1 && asked[0][1] - asked[0][2] <= 5;
    for (let i = 0; i < 10; i++) { clock += 128 / 60 / 60; step(1); }
    const set = B.set;
    B.hp = B.maxHp * 0.2; for (let i = 0; i < 30; i++) { clock += 128 / 60 / 60; step(1); }
    const last = asked[1]?.[0] === 'last' && asked[1][1] % 4 === 0 && asked[1][1] - asked[1][2] >= 1 && B.stage === 'last';
    return ok(reboot && last && !!set && B.set === set, { reboot, last, kept: B.set === set, asked });
  },
});

fight('the-solo-turn-carries-on-through-the-short-out', {
  about: 'The short-out rebuilds the set list, but the solo turn carries on: after a gold solo in set 2, the first slot after the short-out (set 3) is the duet, not silver again.',
  setup() {},
  play() {
    const B = encoreFight({ hurt: false }), slots = [];
    stub(B, 'song', { beat: () => null });
    stub(B, 'slot', (kind, at) => { slots.push(kind); return true; });   // (counted, not played)
    B.hp = B.maxHp * 0.6; B.soloTurn.last = 'gold';                       // set 2, its last solo the gold DJ's
    step(30); B.damage(B.hp - B.maxHp * 0.45);
    const cut = !!B.cut;
    step(60 * 60, () => slots.length > 0);
    return ok(cut && B.stage === 'set3' && slots[0] === 'duet', { cut, stage: B.stage, slots });
  },
});

fight('fight-a-hit-straight-past-half-still-shorts-out', {
  about: 'A build that takes the Encore from full Health straight past 50% (even past 25%) in one hit still gets its short-out cut scene, and comes out of it in the right stage with its disco ball down for good.',
  setup() {},
  play() {
    const B = encoreFight({ hurt: false });
    step(30);
    B.damage(B.maxHp * 0.8);
    const cut = !!B.cut && B.broken;
    step(60 * 6, () => !B.cut); step(60 * 3);
    return ok(cut && !B.cut && B.stage === 'last' && B.disco.stayFrom != null, { cut, after: !B.cut, stage: B.stage, stay: B.disco.stayFrom });
  },
});

fight('fight-a-song-rewind-in-any-stage-re-arms-the-set', {
  about: 'When the song rewinds in any stage, the set list starts again cleanly from the new beat: no attack is left booked for the old beats, fresh waves follow with their full wind-up, and what that stage adds (lasers after the warm-up, disco ball visits in set 2) comes back.',
  setup() {},
  play() {
    const B = encoreFight({ guard: true, hurt: false }), results = {};
    stub(B, 'slot', () => {});                                       // (no solo: this is about the waves, lasers and visits)
    let beat = 300;
    stub(B, 'song', { beat: () => beat, quiet: () => false, drop: () => false });
    for (const [stage, f] of [['warmup', 1], ['set1', 1], ['set2', 0.7], ['set3', 0.4], ['last', 0.2]]) {
      B.opening = stage === 'warmup'; B.guardT = B.opening ? 99 : 0; B.hp = B.maxHp * f;
      if (f < 0.5) B.broken = true;                                // (as if it had shorted out already)
      beat = 300; step(60 * 2, () => { beat += 128 / 3600; });
      const n = counting(B);
      beat = 20; step(1);
      const cleared = B.floor.casts.every((c) => c.at >= 20) && B.lasers.casts.every((c) => c.at >= 20) && (B.disco.visitAt ?? 20) >= 20 && B.set?.from >= 20;
      step(60 * 20, () => { beat += 128 / 3600; });
      const warm = stage === 'warmup';
      results[stage] = { ok: cleared && B.stage === stage && n.floor >= 4 && (warm ? n.laser === 0 : n.laser >= 4) && (stage !== 'set2' || B.disco.visitAt >= 20), cleared, floor: n.floor, laser: n.laser, visit: B.disco.visitAt };
    }
    return ok(Object.values(results).every((r) => r.ok), results);
  },
});


fight('fight-a-beat-a-hair-back-is-no-rewind', {
  about: 'A phone\'s speaker latency moves while the song plays, so its beat can read a hair behind the last frame. That is not a rewind: the set, its booked waves and lasers stay and the beat holds, instead of the whole set being thrown away and started again (attacks vanishing mid-Warning and starting late). A real rewind (over a beat back) still starts a new set.',
  setup() {},
  play() {
    const B = encoreFight({ hurt: false });
    let beat = 100;
    stub(B, 'song', { beat: () => beat, quiet: () => false, drop: () => false });
    step(60 * 3, () => { beat += 128 / 3600; });
    const set = B.set, booked = B.floor.casts.length + B.lasers.casts.length, was = B.beat;
    beat -= 0.4; step(1);                                            // the latency jumps 0.19 s
    const held = B.set === set && B.floor.casts.length + B.lasers.casts.length >= booked && B.beat === was;
    beat += 0.4 + 128 / 3600; step(1);
    const on = B.set === set && B.beat > was;
    beat -= 8; step(1);                                              // a real rewind
    const rewound = B.set !== set;
    return ok(booked > 0 && held && on && rewound, { booked, held, on, rewound });
  },
});

story('encore/a-late-song-picks-up-the-boss-beat', {
  about: 'While the Encore\'s 5 minute track decodes (seconds on a phone) the fight keeps its own beat; when the track is ready it starts at that beat, not at 0, so the beat carries on (no rewind, no set thrown away) and the song\'s bars (its breakdown, its drop) still line up with the file where it plays.',
  setup() {},
  play() {
    const ctx = { currentTime: 12.5, outputLatency: 0.06, baseLatency: 0.01, src: null,
      createGain: () => ({ gain: { value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, setTargetAtTime() {} }, connect() {} }),
      createBufferSource: () => (ctx.src = { connect() {}, start(when, offset) { this.when = when; this.offset = offset; }, stop() {} }) };
    const T = new SongTrack(ctx, {}, TRACKS.encore), p = 60 / BPM;
    T.buffer = {};
    T.play(37.25);
    const now = T.beatNow();
    ctx.currentTime += 1; const later = T.beatNow();
    // where the file is when the speakers play beat b: its first beat, `start` beats in, then b round the loop
    const heard = ctx.src.when + 0.07, beatThen = T.from, fileBeat = (ctx.src.offset - TRACKS.encore.offset) / p;
    const lined = Math.abs(fileBeat - (TRACKS.encore.start + (beatThen % T.loopBeats))) < 1e-6 && Math.abs((heard - ctx.src.when) - 0.07) < 1e-9;
    // and a beat far past the loop starts it round again, on the same bar
    const U = new SongTrack(ctx, {}, TRACKS.encore); U.buffer = {}; U.play(37.25 + T.loopBeats);
    const wrapped = Math.abs(ctx.src.offset - (TRACKS.encore.offset + (TRACKS.encore.start + (U.from % U.loopBeats)) * p)) < 1e-6 && T.bar(T.from) === U.bar(U.from);
    return ok(Math.abs(now - 37.25) < 1e-6 && Math.abs(later - now - BPM / 60) < 1e-6 && lined && wrapped, { now, later, lined, wrapped });
  },
});

// ---- the DJ rig (encore-model.js): parts, moves on the beat
const rigBeat = (fps) => TRACKS.encore.bpm / 60 / fps;
// each move's pose space: how far along its swing (wind-up to accent) the pose is now
const along = (m, now) => { let p = 0; for (let i = 0; i < now.length; i++) p += now[i] * ((m.A[i] || 0) - (m.W[i] || 0)); return p; };
function moveDefs() {
  const n = (k) => LOOK.list('encore-dance-' + k, []).map(Number);
  return Object.fromEntries(MOVES.map((m) => { const t = n(m); return [m, { lead: t[0], strike: t[1], sustain: t[2], release: t[3], W: n(m + '-wind'), A: n(m + '-hit') }]; }));
}

story('encore/dj-rig-rest-pose-and-draws-unchanged', {
  about: 'Split into torso, two arms, two legs and helmet, the DJs at rest stand exactly as before (main v545, encore-rig-rest.json): each performer, helmet, glove and outer arm within 1 mm, drawn with the same number of meshes and materials (the legs, hidden in the booth, draw nothing).',
  setup() {},
  async play() {
    const was = await (await fetch('src/stories/encore-rig-rest.json')).json(), boss = buildEncoreBoss();
    try {
      boss.root.updateMatrixWorld(true);
      const w = (o) => o.getWorldPosition(V(0, 0, 0)).toArray();
      const djs = ['Silver performer', 'Gold performer'].map((n) => { const b = new THREE.Box3().setFromObject(boss.root.getObjectByName(n), true); return [...b.min.toArray(), ...b.max.toArray()]; });
      const now = { djs, heads: boss.heads.map(w), hands: boss.hands.map(w), arms: boss.arms.map(w) };
      let worst = 0;
      for (const k of Object.keys(now)) now[k].forEach((v, i) => v.forEach((x, j) => { worst = Math.max(worst, Math.abs(x - was[k][i][j])); }));
      let meshes = 0; const mats = new Set();
      boss.root.traverseVisible((o) => { if (o.isMesh) { meshes++; mats.add(o.material); } });
      const parts = ['silver', 'gold'].every((who) => { const r = boss.rigs[who]; return r.torso && r.head && r.outer && r.inner && r.outer !== r.inner && r.outerLeg && r.innerLeg && !r.outerLeg.visible && !r.innerLeg.visible; });
      return ok(worst < 0.001 && meshes === was.meshes && mats.size === was.materials && parts, { worst, meshes, materials: mats.size, was: [was.meshes, was.materials], parts });
    } finally { boss.dispose(); }
  },
});

story('encore/dj-rig-every-move-lands-its-accent-on-its-beat', {
  about: 'Each DJ move (four wave gestures, record throw, fader crank, hands up, fist pump, flinch, bow; off the booth: vault, land, slam, conduct, push) asked for on beat 8 (asked again every frame, too) swings furthest at beat 8, within a frame, at 30 and at 60 fps, for each DJ; it moves his torso, helmet or arms on the way, and he is back at rest when it ends.',
  setup() {},
  play() {
    const defs = moveDefs(), out = {};
    for (const fps of [30, 60]) for (const who of ['silver', 'gold']) for (const move of MOVES) {
      const boss = buildEncoreBoss(), r = boss.rigs[who], m = defs[move], db = rigBeat(fps);
      try {
        boss.perform(who, move, 8);
        let best = -Infinity, bestAt = null, moved = 0;
        const end = 8 + m.sustain + m.release;
        for (let b = 8 - m.lead - 1; b <= end + 1; b += db) {
          boss.perform(who, move, 8);   // asked every frame: it plays on
          boss.update(1 / fps, false, b);
          const p = along(m, r.now);
          if (p > best) { best = p; bestAt = b; }
          moved = Math.max(moved, Math.abs(r.torso.rotation.x), Math.abs(r.outer.rotation.x), Math.abs(r.inner.rotation.x), Math.abs(r.outer.rotation.y), Math.abs(r.head.rotation.x), Math.abs(r.outerLeg.rotation.x));
        }
        boss.update(1 / fps, true, end + 2);
        const back = Array.from(r.now).every((v) => Math.abs(v) < 1e-6) && r.torso.rotation.x === 0 && r.outer.rotation.x === 0 && r.inner.rotation.x === 0 && r.outerLeg.rotation.x === 0 && r.innerLeg.rotation.x === 0;
        out[`${who}-${move}@${fps}`] = { ok: Math.abs(bestAt - 8) <= db + 1e-9 && moved > 0.1 && back, at: +bestAt.toFixed(3), moved: +moved.toFixed(2), back };
      } finally { boss.dispose(); }
    }
    const bad = Object.fromEntries(Object.entries(out).filter(([, v]) => !v.ok));
    return ok(Object.keys(out).length === MOVES.length * 4 && !Object.keys(bad).length, { bad, n: Object.keys(out).length });
  },
});

story('encore/dj-rig-reduce-effects-keeps-poses-drops-bounce', {
  about: 'With reduced effects each move still reaches its full accent pose on its beat, but nothing overshoots or bounces: after the accent it only eases back towards rest, never past it. With effects on, a swing does run past its accent and bounce back.',
  setup() {},
  play() {
    const defs = moveDefs(), db = rigBeat(60), out = {};
    let bounces = false;
    for (const move of MOVES) {
      const m = defs[move], full = along(m, m.A);
      for (const quiet of [true, false]) {
        const boss = buildEncoreBoss(), r = boss.rigs.silver;
        try {
          boss.perform('silver', move, 8);
          let peak = 0, last = Infinity, eased = true, past = false;
          for (let b = 6.9 - m.lead; b <= 8 + m.sustain + m.release + 1; b += db) {
            boss.update(1 / 60, quiet, b);
            const p = along(m, r.now);
            if (b >= 8 - db / 2 && b < 8 + db / 2) peak = p;
            if (b > 8 + db) { eased &&= p <= last + 1e-6; past ||= p < -1e-4; last = p; }
          }
          if (quiet) out[move] = { ok: Math.abs(peak - full) < 1e-3 * Math.max(1, full) && eased && !past, peak: +peak.toFixed(3), full: +full.toFixed(3), eased, past };
          else bounces ||= peak > full + 1e-3 && !eased;
        } finally { boss.dispose(); }
      }
    }
    const bad = Object.fromEntries(Object.entries(out).filter(([, v]) => !v.ok));
    return ok(!Object.keys(bad).length && bounces, { bad, bounces });
  },
});

story('encore/dj-rig-a-move-takes-over-from-the-arm-pump-and-gives-it-back', {
  about: 'A DJ pumping his arm to his wave who is asked for a fist pump blends into it within a quarter beat, with no jump in his arm while it takes over, and goes back to pumping after it; a move asked for mid-move blends from where he was.',
  setup() {},
  play() {
    const boss = buildEncoreBoss(), r = boss.rigs.gold, db = rigBeat(60);
    try {
      let jump = 0, prev = null, during = null, after = null;
      for (let b = 0; b <= 12; b += db) {
        boss.dance('gold', b);
        if (Math.abs(b - 4) < db / 2) boss.perform('gold', 'fist-pump', 5);
        if (Math.abs(b - 5.4) < db / 2) boss.perform('gold', 'flinch', 5.7);
        boss.update(1 / 60, true, b);
        const x = r.outer.rotation.x;
        if (prev !== null && ((b > 4.4 && b < 4.75) || (b > 5.4 && b < 5.55))) jump = Math.max(jump, Math.abs(x - prev));
        prev = x;
        if (Math.abs(b - 5) < db / 2) during = x;
        if (Math.abs(b - 11) < db / 2) after = { x, w: r.w };
      }
      const pumping = after.w === 0 && after.x < -1.2;
      return ok(jump < 0.25 && during < -2 && pumping, { jump: +jump.toFixed(3), during, after });
    } finally { boss.dispose(); }
  },
});

story('encore/dj-rig-a-song-rewind-drops-a-move', {
  about: 'If the song rewinds while a DJ is mid-move, the move is dropped: he eases back to rest instead of freezing, and does not play the old gesture when the beat comes round again.',
  setup() {},
  play() {
    const boss = buildEncoreBoss(), r = boss.rigs.silver, db = rigBeat(60);
    try {
      boss.perform('silver', 'hands-up', 20);
      for (let b = 18; b < 19.8; b += db) boss.update(1 / 60, true, b);
      const mid = r.outer.rotation.x;
      for (let b = 0; b < 2; b += db) boss.update(1 / 60, true, b);
      const eased = Math.abs(r.outer.rotation.x) < 1e-3;
      let replayed = 0;
      for (let b = 2; b < 23; b += db) { boss.update(1 / 60, true, b); replayed = Math.max(replayed, Math.abs(r.outer.rotation.x)); }
      return ok(mid < -0.3 && eased && replayed < 1e-3 && !r.move, { mid, eased, replayed });
    } finally { boss.dispose(); }
  },
});

// ---- the DJ rig off the booth (B1): legs, travel(), face(), the other arm
// a booth on its riser in a stand-in arena (travel moves a DJ into the booth's parent)
function rigStage() {
  const arena = new THREE.Group(), boss = buildEncoreBoss();
  boss.root.position.set(0, 0.07, -0.43); arena.add(boss.root); arena.updateMatrixWorld(true);
  return { arena, boss, done() { boss.dispose(); } };
}
const worldAt = (o) => { o.updateWorldMatrix(true, false); return o.getWorldPosition(V(0, 0, 0)); };
const MARK = [-0.3, 0, 0.1];

for (const fps of [30, 60]) story(`encore/dj-rig-a-vault-lands-on-its-beat-at-${fps}fps`, {
  about: `At ${fps} fps, a DJ asked to travel to a mark from beat 10 to beat 12 stays in the booth till beat 10, rises well over the decks between (highest half way, by the vault height), and stands on the mark at beat 12 within a frame, his legs shown only once he is off the booth; asked again every frame it is the same trip. Then a trip home on beats 20 to 22 puts him back in the booth at rest (within 1 mm), legs hidden again.`,
  setup() {},
  play() {
    const T = rigStage(), M = T.boss, r = M.rigs.silver, db = rigBeat(fps), out = {};
    try {
      const home = worldAt(r.body), h = LOOK.num('encore-vault-height', 0.26);
      let waited = true, peak = -1, peakAt = null, landedAt = null, legsInBooth = false;
      for (let b = 8; b <= 13; b += db) {
        M.travel('silver', MARK, 10, 12);   // asked every frame
        M.update(1 / fps, true, b);
        const p = worldAt(r.body);
        if (b < 10) { waited &&= p.distanceTo(home) < 1e-6 && !M.out('silver'); legsInBooth ||= r.outerLeg.visible; }
        if (b >= 10 && b < 12) { const line = home.y + (MARK[1] - home.y) * (b - 10) / 2; if (p.y - line > peak) { peak = p.y - line; peakAt = b; } }
        if (landedAt === null && p.distanceTo(V(...MARK)) < 1e-6) landedAt = b;
      }
      out.out = { waited, legsInBooth, peak: +peak.toFixed(3), peakAt: +peakAt.toFixed(2), landedAt: +landedAt?.toFixed(3), legs: r.outerLeg.visible && r.innerLeg.visible };
      const outOk = waited && !legsInBooth && Math.abs(peak - h) < 0.01 && Math.abs(peakAt - 11) <= db && Math.abs(landedAt - 12) <= db + 1e-9 && out.out.legs && M.out('silver');
      for (let b = 13; b <= 23; b += db) { M.travel('silver', 'home', 20, 22); M.update(1 / fps, true, b); }
      const back = worldAt(r.body).distanceTo(home), homeOk = back < 0.001 && !M.out('silver') && !r.outerLeg.visible && r.body.parent === M.root && Math.abs(r.body.rotation.y - r.restYaw) < 1e-9;
      out.home = { back, legs: r.outerLeg.visible, parent: r.body.parent === M.root };
      return ok(outOk && homeOk, out);
    } finally { T.done(); }
  },
});

story('encore/dj-rig-the-booth-pump-does-not-move-a-dj-on-the-floor', {
  about: 'While the booth pumps on the beat, squashes when hit and shudders (its group scaled, moved and tipped, as encore.js does), a DJ standing on the floor does not move at all, while the DJ still in the booth rides it as he always has.',
  setup() {},
  play() {
    const T = rigStage(), M = T.boss, db = rigBeat(60), home = M.root.position.clone();
    try {
      for (let b = 0; b <= 3; b += db) { M.travel('gold', [0.36, 0, -0.06], 0.5, 2.5); M.update(1 / 60, true, b); }
      const stand = worldAt(M.rigs.gold.body), still = worldAt(M.rigs.silver.body);
      let floor = 0, booth = 0;
      for (let k = 0; k < 60; k++) {
        const kick = Math.exp(-(k % 30) / 5);
        M.root.position.copy(home).add(V(Math.sin(k * 2.3) * 0.005, -0.012 * kick, 0)); M.root.rotation.z = 0.04 * kick;
        M.root.scale.set(1 + kick * 0.008, 1 - kick * 0.03, 1 + kick * 0.008);
        M.update(1 / 60, true, 3 + k * db);
        floor = Math.max(floor, worldAt(M.rigs.gold.body).distanceTo(stand));
        booth = Math.max(booth, worldAt(M.rigs.silver.body).distanceTo(still));
      }
      return ok(floor < 1e-9 && booth > 0.002 && M.out('gold') && !M.out('silver'), { floor, booth: +booth.toFixed(4) });
    } finally { T.done(); }
  },
});

story('encore/dj-rig-a-clock-hop-home-and-a-knock-back', {
  about: 'On the clock (no beat needed: the short-out\'s knock-back, a rewind\'s hop home), a DJ on the floor asked to travel home in 0.4 s is back in the booth at rest in 0.4 s (within a frame) and not before; a beat trip asked while he is home already changes nothing.',
  setup() {},
  play() {
    const T = rigStage(), M = T.boss, r = M.rigs.silver, db = rigBeat(60);
    try {
      const home = worldAt(r.body);
      for (let b = 0; b <= 3; b += db) { M.travel('silver', MARK, 0.5, 2.5); M.update(1 / 60, true, b); }
      M.travel('silver', 'home', { secs: 0.4 });
      let t = 0, at = null;
      for (let k = 0; k < 40; k++) { M.update(1 / 60, true, null); t += 1 / 60; if (!M.out('silver')) at ??= t; }
      const back = worldAt(r.body).distanceTo(home), again = M.travel('silver', 'home', 30, 32);
      M.update(1 / 60, true, 31); const stays = !M.out('silver') && worldAt(r.body).distanceTo(home) < 1e-6;
      return ok(at !== null && Math.abs(at - 0.4) <= 1 / 60 + 1e-9 && back < 0.001 && again && stays, { at, back, stays });
    } finally { T.done(); }
  },
});

story('encore/dj-rig-a-trip-asked-every-frame-or-rewound-plays-once', {
  about: 'A trip asked for every frame plays once: after landing on the mark he stays put (no new trip each frame), a clock hop home asked every frame still gets him home in its time, a trip home asked before a trip out has begun calls it off, and a song rewind past his take-off mid-flight puts him back in the booth at rest instead of freezing him in the air.',
  setup() {},
  play() {
    const T = rigStage(), M = T.boss, r = M.rigs.silver, db = rigBeat(60);
    try {
      const home = worldAt(r.body);
      for (let b = 0; b <= 3; b += db) { M.travel('silver', MARK, 0.5, 2.5); M.update(1 / 60, true, b); }
      const trip = r.trip; M.travel('silver', MARK, 0.5, 2.5); M.update(1 / 60, true, 3.1);
      const kept = r.trip === trip && worldAt(r.body).distanceTo(V(...MARK)) < 1e-6;
      let t = 0, at = null;
      for (let k = 0; k < 40; k++) { M.travel('silver', 'home', { secs: 0.4 }); M.update(1 / 60, true, null); t += 1 / 60; if (!M.out('silver')) at ??= t; }
      const hopped = at !== null && Math.abs(at - 0.4) <= 1 / 60 + 1e-9;
      M.travel('silver', MARK, 10, 12); M.travel('silver', 'home', 10, 12); M.update(1 / 60, true, 11);
      const calledOff = !M.out('silver') && !r.outerLeg.visible && !r.trip;
      for (let b = 20; b <= 21; b += db) { M.travel('silver', MARK, 20, 22); M.update(1 / 60, true, b); }
      const flying = M.out('silver');
      M.update(1 / 60, true, 4);
      const rewound = !M.out('silver') && worldAt(r.body).distanceTo(home) < 1e-6 && !r.outerLeg.visible && !r.trip;
      return ok(kept && hopped && calledOff && flying && rewound, { kept, at, calledOff, flying, rewound });
    } finally { T.done(); }
  },
});

story('encore/dj-rig-on-the-floor-he-faces-the-way-he-goes-then-the-jelly', {
  about: 'Off the booth a DJ turns to face the way he travels and, once landed, the point face() gives him (the jelly), never faster than --encore-turn-rate a second; face(null) holds his facing.',
  setup() {},
  play() {
    const T = rigStage(), M = T.boss, r = M.rigs.gold, db = rigBeat(60), rate = LOOK.num('encore-turn-rate', 6);
    try {
      let fastest = 0, prev = null, midway = null;
      const to = [0.36, 0, -0.06];
      M.face('gold', [0, 0.48]);
      for (let b = 0; b <= 8; b += db) {
        M.travel('gold', to, 0.5, 2.5); M.update(1 / 60, true, b);
        if (M.out('gold')) { if (prev !== null) fastest = Math.max(fastest, Math.abs(Math.atan2(Math.sin(r.body.rotation.y - prev), Math.cos(r.body.rotation.y - prev))) * 60); prev = r.body.rotation.y; }
        if (Math.abs(b - 1.4) < db / 2) midway = r.body.rotation.y;
      }
      const p = worldAt(r.body), want = Math.atan2(0 - p.x, 0.48 - p.z), start = r.rest.clone().add(M.root.position), going = Math.atan2(to[0] - start.x, to[2] - start.z);
      const faces = Math.abs(Math.atan2(Math.sin(r.body.rotation.y - want), Math.cos(r.body.rotation.y - want))) < 0.01;
      M.face('gold', null); const held = r.body.rotation.y; M.update(1 / 60, true, 9); const holds = r.body.rotation.y === held;
      return ok(faces && fastest <= rate + 1e-6 && Math.abs(midway - going) < 0.35 && holds, { faces, fastest: +fastest.toFixed(2), midway: +midway.toFixed(2), going: +going.toFixed(2), holds });
    } finally { T.done(); }
  },
});

story('encore/dj-rig-conduct-plays-with-either-arm', {
  about: 'A conduct asked for with his outer arm raises only that arm on its accent; asked for with his inner arm, the inner arm makes exactly the same gesture and the outer one stays down; the helmet and torso play the same either way.',
  setup() {},
  play() {
    const pose = (arm) => {
      const boss = buildEncoreBoss(), r = boss.rigs.gold;
      try {
        boss.perform('gold', 'conduct', 4, 1, undefined, null, arm);
        for (let b = 2; b <= 4 + 1e-9; b += rigBeat(60)) boss.update(1 / 60, true, b);
        boss.update(0, true, 4);
        return { outer: r.outer.rotation.toArray().slice(0, 3), inner: r.inner.rotation.toArray().slice(0, 3), torso: r.torso.rotation.x, head: r.head.rotation.x };
      } finally { boss.dispose(); }
    };
    const o = pose('outer'), i = pose('inner'), near = (a, b) => a.every((v, k) => Math.abs(v + 0 - b[k]) < 1e-6);
    // the inner arm's y and z turn the other way (each arm's own outwards), so compare x and the sizes
    const same = Math.abs(o.outer[0] - i.inner[0]) < 1e-6 && Math.abs(Math.abs(o.outer[1]) - Math.abs(i.inner[1])) < 1e-6 && Math.abs(Math.abs(o.outer[2]) - Math.abs(i.inner[2])) < 1e-6;
    const rest = Math.abs(o.inner[0]) < 1e-6 && Math.abs(i.outer[0]) < 1e-6;
    return ok(o.outer[0] < -1 && same && rest && o.torso === i.torso && o.head === i.head && !near(o.outer, i.outer), { o, i });
  },
});

fight('dj-rig-each-dj-vaults-to-a-point-and-back', {
  about: 'In the real fight (open it live to watch: each DJ in turn crouches, vaults over his decks onto the floor on the beat, lands, conducts, slams and pushes, then vaults home), every trip lands on its beat and each DJ is back in the booth at rest; the legs and moves build no new shader, and on the floor he does not ride the booth\'s beat pump.',
  setup() {},
  play() {
    const B = encoreFight({ hurt: false }), M = B.arenaView.boss, { APT, GAME } = G();
    stub(B, 'slot', () => false);                                   // (only the moves played here: no solo of the set list's)
    B.stopActs(1e-3); step(5);                                       // (both DJs home, whatever the last fight in this arena left out)
    GAME.compile();
    const programs = APT.renderer.info.programs.length, res = {};
    for (const [who, to] of [['silver', [-0.3, 0, 0.1]], ['gold', [0.36, 0, -0.06]]]) {
      B.floor.held[who] = true;
      const r = M.rigs[who], home = r.body.getWorldPosition(V(0, 0, 0)), b0 = Math.ceil(B.beat) + 2, T = b0 + 2, L = T + 2, back = L + 8;
      let landed = null, still = 0, spot = null, homeAt = null;
      step(60 * 12, () => {
        const b = B.beat;
        if (b < L - 0.3) { M.perform(who, 'vault', T, 1, 1.5); M.travel(who, to, T, L); }
        else if (b < L + 2) M.perform(who, 'land', L);
        else if (b < L + 3.5) M.perform(who, 'conduct', L + 3, 1, undefined, null, who === 'gold' ? 'inner' : 'outer');
        else if (b < L + 5) M.perform(who, 'slam', L + 5);
        else if (b < back - 0.3) M.perform(who, 'push', L + 6.5);
        else { M.perform(who, 'vault', back); M.travel(who, 'home', back, back + 2); }
        const p = r.body.getWorldPosition(V(0, 0, 0));
        if (landed === null && M.out(who) && b >= L) { landed = b; spot = p.clone(); }
        if (landed !== null && b > L + 0.1 && b < back) still = Math.max(still, p.distanceTo(spot));
        if (b >= back && !M.out(who) && homeAt === null) { homeAt = b; return true; }
      });
      step(30);
      const at = r.body.getWorldPosition(V(0, 0, 0)).distanceTo(home);
      B.floor.held[who] = false; M.perform(who, null);
      res[who] = { ok: landed !== null && Math.abs(landed - L) < 0.1 && spot.distanceTo(V(to[0], to[1], to[2]).applyMatrix4(B.arenaView.root.matrixWorld)) < 0.002 && still < 1e-6 && homeAt !== null && Math.abs(homeAt - (back + 2)) < 0.1 && at < 0.002, landed: landed && +(landed - L).toFixed(3), still, homeAt: homeAt && +(homeAt - back - 2).toFixed(3), at: +at.toFixed(4) };
    }
    G().batcher?.sync?.(); GAME.compile();
    const newShaders = APT.renderer.info.programs.length - programs;
    return ok(res.silver.ok && res.gold.ok && newShaders === 0, { ...res, newShaders });
  },
});

// ---- solos, bows and the Record toss (encore.js slot/solo, encore-records.js)
const fakeFx = () => ({ orb: () => new THREE.Object3D(), orbTick() {}, free() {}, impact() {}, splat() {}, ice: { shatter() {} } });
const HAND = () => V(-0.083, 0.45, -0.5);
function recordsRig() {
  const T = make(), hits = [], rec = new EncoreRecords(T.arena, fakeFx(), { onHit: (dmg, c) => hits.push({ dmg, beat: rec.beat, c }) });
  return { ...T, rec, hits, done() { rec.dispose(); T.done(); } };
}
const recordOpts = (target, o = {}) => ({ from: HAND, target, dmg: 4, height: 0.25, flight: 1, windup: 3, lock: 1, stand: 16, ...o });
// a real jelly on the arena floor at x, z
function realJelly(T, x, z) {
  const p = new Player(T.world, CONFIG.player); T.scene.add(p.mesh);
  p.spawn(V(x, 0.01, z)); p.snapToGround();
  const ctl = { move: { x: 0, y: 0 }, jump: false };
  const input = { moveAxes: () => ctl.move, consumeJump: () => { const j = ctl.jump; ctl.jump = false; return j; }, jumpHeld: true };
  return { p, ctl, step: (push) => { T.world.focus(p.position, DT); p.update(DT, input, 0, { push }); } };
}
// play the records from beat `from` to `to` with a jelly, each frame `each(b)` first
function playRecords(T, J, from, to, each) {
  for (let b = from; b <= to; b += DT * BPM / 60) {
    each?.(b);
    T.rec.update(b, J.p ?? J, DT);
    J.step?.({ x: T.rec.pushX / DT, z: T.rec.pushZ / DT });
  }
}

story('encore/a-record-lands-where-its-lane-locked-on-the-bar', {
  about: 'The silver DJ\'s record: its floor strip and the lane over it (25 cm tall) show from 3 beats before he throws, follow the jelly until a beat before, then lock; they fill together to the moment it lands, on the bar line (a beat after the throw), at the spot it locked on, and are gone as it lands. A spot inside the boss\'s reserved space is moved out to 6 cm clear of it.',
  setup() {},
  play() {
    const T = recordsRig();
    try {
      let on = [0.2, 0.1];
      T.rec.cast(8, recordOpts(() => on));
      const seen = [];
      let lockedAt = null, landedAt = null;
      for (let b = 2; b <= 9; b += DT * BPM / 60) {
        if (b < 6) on = [0.2 + (b - 2) * 0.05, 0.1];                     // the jelly walks until just before the throw, then on
        else on = [-0.3, 0.4];
        if (lockedAt === null && b >= 6) lockedAt = [...T.rec.casts[0].to];
        T.rec.update(b, null, DT);
        const c = T.rec.casts[0], w = T.rec.warnings[0];
        if (b > 4.2 && b < 7.9) seen.push({ b, band: w.band.visible && w.lane.visible, same: Math.abs(w.band.material.progress - w.lane.material.progress) < 1e-9, p: w.band.material.progress, h: w.lane.scale.y });
        if (landedAt === null && c.state === 'stand') landedAt = { b, to: [...c.to], warn: w.band.visible || w.lane.visible };
      }
      const before = (() => { const R = recordsRig(); try { R.rec.cast(8, recordOpts(() => [0, 0])); R.rec.update(3.9, null); return R.rec.warnings[0].band.visible; } finally { R.done(); } })();
      const shown = seen.every((s) => s.band && s.same && Math.abs(s.h - 0.25) < 1e-9) && seen.every((s, k) => !k || s.p >= seen[k - 1].p);
      const locked = Math.hypot(landedAt.to[0] - lockedAt[0], landedAt.to[1] - lockedAt[1]) < 1e-6 && Math.abs(lockedAt[0] - 0.4) < 0.01;
      const onBar = landedAt.b >= 8 && landedAt.b < 8 + BPM / 60 * DT + 1e-9 && !landedAt.warn;
      const out = landing(0, -0.3, 0.055, 0.06), clear = out[1] >= BOSS.center[2] + BOSS.depth / 2 + 0.06 + 0.055 - 1e-9;
      const side = landing(0.3, -0.5, 0.055, 0.06), clearSide = Math.abs(side[0]) >= BOSS.width / 2 + 0.06 + 0.055 - 1e-9 || side[1] >= BOSS.center[2] + BOSS.depth / 2 + 0.06;
      return ok(!before && shown && locked && onBar && clear && clearSide, { before, shown, lockedAt, landedAt, out, side });
    } finally { T.done(); }
  },
});

// a jelly standing where the record is aimed; `act(J, b)` each frame (jump or step)
function standUnderRecord(act, from = HAND) {
  const T = recordsRig();
  try {
    const J = realJelly(T, 0.1, 0.25);
    T.rec.cast(8, recordOpts(() => [J.p.position.x, J.p.position.z], { from }));
    let maxY = 0;
    playRecords(T, J, 3, 9.5, (b) => { act?.(J, b); maxY = Math.max(maxY, J.p.position.y); });
    J.ctl.move = { x: 0, y: 0 };
    return { hits: T.hits.map((h) => +h.beat.toFixed(2)), maxY: +maxY.toFixed(3) };
  } finally { T.done(); }
}
story('encore/a-jump-does-not-dodge-a-record-a-step-does', {
  about: 'A record hits a jelly standing where its lane locked as it lands, on the bar, for 4 Health. A full jump timed to be at its top as it lands still gets hit (the lane is 25 cm tall, a jump about 20); stepping off the lane after it locks dodges it.',
  setup() {},
  play() {
    const stand = standUnderRecord();
    const jump = standUnderRecord((J, b) => { if (b >= 6.6 && b < 6.6 + 0.04) J.ctl.jump = true; });
    const step = standUnderRecord((J, b) => { J.ctl.move = b >= 6.2 && b < 7.2 ? { x: 1, y: 0 } : { x: 0, y: 0 }; });
    const onBar = stand.hits.length === 1 && stand.hits[0] >= 7.9 && stand.hits[0] <= 8.05;
    return ok(onBar && jump.hits.length === 1 && jump.maxY > 0.12 && step.hits.length === 0, { stand, jump, step });
  },
});

story('encore/a-standing-record-blocks-the-jelly-and-never-hurts', {
  about: 'A landed record stands on edge for 4 bars: a jelly walking into it is stopped against it (pushed out, never through: no collider is added) and takes no hit from it; then it shatters and the way is open.',
  setup() {},
  play() {
    const T = recordsRig();
    try {
      const J = realJelly(T, 0, 0.45);
      T.rec.cast(8, recordOpts(() => [0, 0.2], { from: () => V(0, 0.45, -0.5) }));
      const c = T.rec.casts[0];
      playRecords(T, J, 3, 9);                                          // it lands at 0, 0.2, faced straight back at the stage
      const stood = c.state === 'stand';
      J.ctl.move = { x: 0, y: 1 };                                      // walk at it, up the floor towards the stage
      let nearest = Infinity;
      playRecords(T, J, 9, 16, () => { nearest = Math.min(nearest, Math.abs(J.p.position.z - 0.2)); });
      const stopped = J.p.position.z > 0.2 && nearest > CONFIG.player.radius * 0.8;
      J.ctl.move = { x: 0, y: 0 };
      playRecords(T, J, 16, 8 + 16 + 0.2);                              // its 4 bars are up: it shatters
      const gone = !T.rec.casts.length;
      J.ctl.move = { x: 0, y: 1 };
      playRecords(T, J, 24.2, 30);
      const through = J.p.position.z < 0.15;
      return ok(stood && stopped && T.hits.length === 0 && gone && through, { stood, stopped, nearest, hits: T.hits.length, gone, through, z: J.p.position.z });
    } finally { T.done(); }
  },
});

story('encore/a-record-held-against-a-jelly-that-cannot-move-stays-a-small-push', {
  about: 'A jelly that a standing record pushes but that doesn\'t move (held by the arena\'s side, a teleport, a long frame) gets the same small push frame after frame: it never feeds on itself into a fling or a stalled collision.',
  setup() {},
  play() {
    const T = recordsRig();
    try {
      T.rec.cast(8, recordOpts(() => [0, 0.2], { from: () => V(0, 0.45, -0.5) }));
      const J = standing(0, 0.23);
      playRecords(T, standing(0.5, 0.5), 3, 9);
      let most = 0;
      playRecords(T, J, 9, 15, () => { most = Math.max(most, Math.hypot(T.rec.pushX, T.rec.pushZ)); });
      return ok(T.rec.casts[0]?.state === 'stand' && most > 0 && most < 0.1, { most: +most.toFixed(4) });
    } finally { T.done(); }
  },
});

story('encore/a-solo-rests-the-lasers-and-the-other-dj-plays-every-8-beats', {
  about: 'In the 4 bars of a solo the set list casts no lasers, and only the other DJ plays a wave, one a bar into it and one every 8 beats after; before and after it the set plays as usual.',
  setup() {},
  play() {
    const f = recorder(), shots = [], solo = { who: 'silver', at: 72, end: 88 };
    const set = new SetList(f, 8, { random: lcg(5), lasers: { cast: (at) => shots.push(at) }, soloing: (at) => (at >= solo.at && at < solo.end ? solo : null) });
    for (let b = -6; b <= 120; b += 0.25) set.update(b);
    const inSolo = f.casts.filter((c) => c.at >= 72 && c.at < 88);
    const waves = inSolo.map((c) => `${c.at}:${c.dj}`).join() === '76:gold,84:gold';
    const rest = !shots.some((at) => at >= 72 && at < 88) && shots.includes(68) && shots.includes(88);
    return ok(waves && rest, { waves: inSolo.map((c) => `${c.at}:${c.dj}`), shots: shots.filter((at) => at > 60 && at < 96) });
  },
});

// the real fight on a song we play by hand: `beat` moves on at the track's tempo each frame
function soloFight(fps = 60, opts = {}) {
  const B = encoreFight({ hurt: false, ...opts }), song = { beat: 0, quiet: () => false };
  stub(B, 'song', { beat: () => song.beat, quiet: (b) => song.quiet(b), drop: () => false });
  // no waves or lasers, and no solo but the ones a story books (slot)
  const slot = B.slot.bind(B);
  stub(B.floor, 'cast', () => null); stub(B.lasers, 'cast', () => null); stub(B, 'slot', () => {});
  const go = (to, each) => { for (let i = 0; i < fps * 60; i++) { G().GAME.step(1 / fps); song.beat += BPM / 60 / fps; if (each?.() || song.beat >= to) return; } };
  step(2);                                                             // (its first frames: a DJ an earlier fight left out is home)
  return { B, song, go, slot };
}
// The Deep End's Bad Night for the Encore (content/bosses.kdl bad-night, rank 4): the run's carried Pressures name it
story('bosses/bad-night-encore', {
  act: 4, scene: 2,
  about: 'Bad Night rank 4: the silver DJ throws a Record every beat of his solo (from his mark: 12 in place of 6), each on a whole beat with its full 3-beat Warning shown before it is thrown and a beat of flight, none thrown without one; the plain fight still throws 6, one every 2 beats.',
  setup() {},
  play() {
    const solo = (set) => {
      const run = G().run, was = run.carry;
      run.carry = { ...was, pressures: set };
      try {
        const { B, go, slot } = soloFight();
        stub(B, 'hurtPlayer', () => {});
        const at = 40;
        go(at - 6); slot('silver', at);
        const casts = [...B.records.casts], lands = casts.map((c) => c.land - at);
        let bare = 0;
        go(at + 17, () => { for (const c of casts) if (c.state === 'wind' && B.song.beat() > c.warnAt + 0.05 && !c.warn) bare++; });
        return { night: run.mods.badNight.includes('encore'), lands: lands.join(), whole: lands.every(Number.isInteger), warn: [...new Set(casts.map((c) => c.release - c.warnAt))].join(), flight: [...new Set(casts.map((c) => c.land - c.release))].join(), bare };
      } finally { run.carry = was; }
    };
    const plain = solo({}), bad = solo({ badNight: 4 });
    const works = plain.lands === '4,6,8,10,12,14' && !plain.night && bad.night && bad.lands === '4,5,6,7,8,9,10,11,12,13,14,15' && bad.whole
      && bad.warn === '3' && bad.flight === '1' && plain.warn === '3' && bad.bare === 0 && plain.bare === 0;
    return ok(works, { plain, bad });
  },
});
fight('solo-and-its-bow-exposed-2-bars-after-a-hit-4-after-a-clean-solo', {
  about: 'A solo starts on its bar and lasts 4 bars, the spotlight on the soloing DJ (crouched to vault out to the floor 2 beats before it) and six records thrown from the second bar, one every 2 beats, each flung a beat before it lands (his wind-up leading to it); hits do 0.5x during the solo. Then he bows: the boss bar reads EXPOSED and hits do regular damage (1x), for 2 bars if a hit reached the jelly during his solo; 4 bars at 1.25x (bosses.kdl solo `bonus`) if none did; after, hits do 1x.',
  setup() {},
  play() {
    const { B, go, slot } = soloFight(), { hud } = G();
    stub(B, 'hurtPlayer', () => {});                                   // (no record may hurt: this is about the bow)
    const run1 = (at, hurt) => {
      go(at - 6); slot('silver', at);
      const lands = B.records.casts.map((c) => c.land).join(), rig = B.arenaView.boss.rigs.silver;
      go(at - 2.5); const throwing = rig.move != null && rig.at === at - 2;   // crouched to vault out, taking off 2 beats before the bar
      go(at + 2); const lit = B.spots.silver.visible && B.spots.silver.material.opacity > 0 && !B.spots.gold.visible && !!B.soloing(at + 2);
      if (hurt) bus.emit('damage_taken', { targetId: PLAYER, amount: 4, source: 'boss' });
      const hp = () => B.hp, hit = () => { const was = hp(); B.damage(100); return Math.round(was - hp()); };
      go(at + 15.9); const inSolo = hit();
      go(at + 16.1); const bowed = hit(), bar = /EXPOSED/.test(hud.$('.boss .nm').textContent) && hud.$('.boss').classList.contains('exposed'), bowing = B.arenaView.boss.rigs.silver.move != null;
      const len = (hurt ? 2 : 4) * 4;
      go(at + 16 + len - 0.2); const late = hit();
      go(at + 16 + len + 0.2); const after = hit(), barAfter = !/EXPOSED/.test(hud.$('.boss .nm').textContent);
      return { lands, throwing, lit, inSolo, bowed, bar, bowing, late, after, barAfter, solo: B.solo, spot: B.spots.silver.visible };
    };
    const hurt = run1(40, true), clean = run1(80, false);
    const good = (r, at, bow) => r.lands === [4, 6, 8, 10, 12, 14].map((b) => at + b).join() && r.throwing && r.lit && r.inSolo === 50 && r.bowed === bow && r.bar && r.bowing && r.late === bow && r.after === 100 && r.barAfter && !r.solo && !r.spot;
    return ok(good(hurt, 40, 100) && good(clean, 80, 125), { hurt, clean });
  },
});

fight('the-breakdown-bows-both-djs-exposed', {
  about: 'Through the song\'s breakdown both DJs bow and the Encore looks exposed (hits do regular 1x damage); after it they stand back up and hits still do 1x.',
  setup() {},
  play() {
    const { B, song, go } = soloFight();
    song.quiet = (b) => b >= 20 && b < 40;
    go(22);
    const M = B.arenaView.boss, both = M.rigs.silver.move != null && M.rigs.gold.move != null, exposed = B.exposed;
    let was = B.hp; B.damage(100); const inRest = Math.round(was - B.hp);
    go(44); was = B.hp; B.damage(100); const after = Math.round(was - B.hp);
    return ok(both && exposed && inRest === 100 && after === 100 && !B.exposed, { both, exposed, inRest, after });
  },
});

fight('the-short-out-or-defeat-mid-solo-clears-the-djs-acts', {
  about: 'If the Encore shorts out, or is beaten, in the middle of a solo, everything of it goes at once: no record flying or standing, no Warning, no spotlight, the solo and every DJ move dropped.',
  setup() {},
  play() {
    const out = {};
    for (const how of ['short-out', 'defeat']) {
      const { B, go, slot } = soloFight();
      go(34); slot('silver', 40); go(45.2);                            // a record standing, the next one wound up
      const busy = B.records.casts.some((c) => c.state === 'stand') && B.records.casts.some((c) => c.warn) && B.spots.silver.visible;
      if (how === 'short-out') B.damage((B.hp - B.maxHp * 0.45) * 2); else { B.broken = true; B.damage((B.hp + 1) * 2); }
      const M = B.arenaView.boss, W = B.records.warnings;
      out[how] = { busy, cleared: !B.records.casts.length && W.every((w) => !w.band.visible && !w.lane.visible) && !B.solo && !B.spots.silver.visible && !M.rigs.silver.move && !M.rigs.gold.move };
    }
    return ok(Object.values(out).every((r) => r.busy && r.cleared), out);
  },
});

// ---- the DJs call the waves (encore-floor.js gesture, react)
const GESTURES = { ring: 'circle', arc: 'circle', sweep: 'sweep', arrow: 'point', gate: 'point', closing: 'clap', pincer: 'clap' };
// cast `name` for `dj` on beat 20 and play from beat 12 to 24 with the boss model on; `each(b, T)` runs every frame
function conduct(name, dj, opts, each) {
  const T = make(), B = T.arena.boss, calls = [], real = B.perform.bind(B);
  B.perform = (...a) => { calls.push({ a, beat: T.floor.beat }); return real(...a); };
  try {
    T.floor.cast(name, 20, { dj, ...opts });
    play(T.floor, standing(0, 0.6), 12, 24, (b) => { each?.(b, T); B.update(DT, true, b); });
    return { calls: calls.filter((c) => c.a[1]), all: calls, rig: B.rigs[dj] };
  } finally { T.done(); }
}
story('encore/waves-are-called-by-their-dj-four-beats-ahead', {
  about: 'Each of the 7 wave shapes, for either DJ, starts its gesture (rings and arcs circle, sweeps swing, arrows and gates point, closings and pincers clap) 4 beats before the wave\'s first step, and nothing before; a sweep swings the way the line does for either DJ; two waves at once give each DJ his own.',
  setup() {},
  play() {
    const out = {}, frame = DT * BPM / 60;
    for (const dj of ['silver', 'gold']) for (const name of Object.keys(PATTERNS)) {
      const r = conduct(name, dj, name === 'sweep' ? { spin: -1 } : {}), first = r.calls[0];
      out[`${dj}-${name}`] = first && first.a[0] === dj && first.a[1] === GESTURES[name] && first.a[2] === 20 && first.beat >= 16 - 1e-9 && first.beat < 16 + frame + 1e-9;
    }
    // a sweep's mirror: spin 1 and -1 come out opposite, and the two DJs' swings run opposite for the same spin
    const dirOf = (dj, spin) => conduct('sweep', dj, { spin }).calls[0].a[3];
    const sweeps = dirOf('silver', 1) === 1 && dirOf('silver', -1) === -1 && dirOf('gold', 1) === -1 && dirOf('gold', -1) === 1;
    // two at once: each DJ has his own
    const T = make(), B = T.arena.boss, who = [], real = B.perform.bind(B);
    B.perform = (w, m, ...a) => { if (m) who.push(w + ':' + m); return real(w, m, ...a); };
    try {
      T.floor.cast('ring', 20, { dj: 'silver' }); T.floor.cast('closing', 20, { dj: 'gold' });
      play(T.floor, standing(0, 0.6), 14, 20, (b) => B.update(DT, true, b));
    } finally { T.done(); }
    const both = who.includes('silver:circle') && who.includes('gold:clap') && !who.includes('silver:clap') && !who.includes('gold:circle');
    return ok(Object.values(out).every(Boolean) && sweeps && both, { out, sweeps, both });
  },
});

story('encore/an-arcs-dj-faces-its-gap', {
  about: 'While he calls an arc, the DJ turns his helmet to face the gap (within 0.15 radians, either DJ, a gap left, ahead or right), and it comes back to rest after; a ring leaves his helmet where it was.',
  setup() {},
  play() {
    const out = {}, yaw = (dj, r) => r.head.rotation.y + r.body.rotation.y;
    for (const dj of ['silver', 'gold']) for (const heading of [-0.7, 0, 0.7]) {
      let atAccent = null, rest = null;
      const r = conduct('arc', dj, { heading }, (b, T) => {
        const rig = T.arena.boss.rigs[dj];
        if (Math.abs(b - 20) < 0.02) atAccent = yaw(dj, rig);
        if (Math.abs(b - 12) < 0.02) rest = yaw(dj, rig);
      });
      const end = yaw(dj, r.rig);
      out[`${dj}@${heading}`] = { ok: Math.abs(atAccent - heading) < 0.15 && Math.abs(end - rest) < 0.15, atAccent: +atAccent.toFixed(2), end: +end.toFixed(2), rest: +rest.toFixed(2) };
    }
    const ring = conduct('ring', 'gold', {}, (b, T) => { if (Math.abs(b - 20) < 0.02) out.ringYaw = T.arena.boss.rigs.gold.head.rotation.y; });
    const unturned = Math.abs(out.ringYaw - 0.52 * -1) < 0.2;
    delete out.ringYaw;
    return ok(Object.values(out).every((v) => v.ok) && unturned, { out, unturned });
  },
});

fight('fight-the-djs-react-to-hits', {
  about: 'A wave\'s hit on the jelly sends a fist pump from the DJ whose wave it was, accent on the next beat, and not from the other; a hit on the booth makes the DJ nearer the jelly flinch, accent just after, at most once a beat; short-out and defeat clear both reactions.',
  setup() {},
  play() {
    const B = encoreFight({ hurt: false }), M = B.arenaView.boss, calls = [], real = M.perform.bind(M);
    let beat = 300;
    stub(B, 'song', { beat: () => beat, quiet: () => false, drop: () => false });
    stub(B.floor, 'cast', () => null); stub(B, 'slot', () => {});   // (no waves, no solo: not the breakdown either, where both DJs bow)
    M.perform = (w, m, at, ...a) => { calls.push([w, m, at]); return real(w, m, at, ...a); };
    const tick = () => { beat += 1 / 60 * TRACKS.encore.bpm / 60; };
    step(10, tick);
    B.hurtPlayer(4, null, 'gold');
    step(2, tick);
    const pump = calls.find((c) => c[0] === 'gold' && c[1] === 'fist-pump');
    const rightBeat = pump && pump[2] === Math.ceil(B.beat - 2 * 1 / 60 * TRACKS.encore.bpm / 60) && !calls.some((c) => c[0] === 'silver' && c[1] === 'fist-pump');
    step(60 * 3, tick);
    // booth hits: the jelly stands on silver's side, then on gold's; two hits in one beat flinch once
    calls.length = 0;
    const p = window.player.position, cx = B.center().x;
    p.x = cx - 0.3; B.damage(1); B.damage(1); step(1, tick);
    const silver = calls.filter((c) => c[1] === 'flinch').map((c) => c[0]);
    step(60 * 3, tick); calls.length = 0;
    p.x = cx + 0.3; B.damage(1); step(1, tick);
    const gold = calls.filter((c) => c[1] === 'flinch').map((c) => c[0]);
    B.floor.react('silver', 'fist-pump', beat + 1);
    B.floor.reset();
    const cleared = !B.floor.reacting.silver && !B.floor.reacting.gold;
    return ok(rightBeat && silver[0] === 'silver' && new Set(silver).size === 1 && gold[0] === 'gold' && cleared, { pump, rightBeat, silver, gold, cleared });
  },
});

fight('a-dj-in-his-solo-or-bow-keeps-his-pose-over-wave-gestures', {
  about: 'While the silver DJ solos (from his first wind-up) and bows, a wave of his own does not take him over with its gesture: he keeps winding up and throwing his records, then stays bowed, while the gold DJ plays his wave\'s gesture as usual; after the bow the waves move him again.',
  setup() {},
  play() {
    const { B, go, slot } = soloFight(), rigs = B.arenaView.boss.rigs, cast = (name, at, dj) => EncoreFloor.prototype.cast.call(B.floor, name, at, { dj });
    stub(B, 'hurtPlayer', () => {});                                   // (no record may hurt: the gold DJ would pump his fist over his wave)
    go(30); slot('silver', 40);
    cast('ring', 46, 'silver'); cast('pincer', 46, 'gold');
    go(45.5); const throwing = rigs.silver.at === 47 && !!rigs.silver.move, goldWave = rigs.gold.at === 46 && !!rigs.gold.move;
    cast('ring', 60, 'silver');
    go(58.5); const bowed = rigs.silver.at === 56 && !!rigs.silver.move;
    go(72); cast('ring', 78, 'silver'); go(76); const after = rigs.silver.at === 78;
    return ok(throwing && goldWave && bowed && after, { throwing, goldWave, bowed, after, silver: rigs.silver.at, gold: rigs.gold.at });
  },
});

// ---- the gold DJ's Pyro (encore-pyro.js)
const LIP = BOSS.center[2] + BOSS.depth / 2;
function pyroRig() {
  const T = make(), hits = [], pyro = new EncorePyro(T.arena, fakeFx(), { onHit: (dmg, c) => hits.push({ dmg, beat: pyro.beat, fire: c.fire }) });
  return { ...T, pyro, hits, done() { pyro.dispose(); T.done(); } };
}
// play the pyro from beat `from` to `to` with a jelly (stand-in or real), each frame `each(b)` first
function playPyro(T, J, from, to, each) {
  for (let b = from; b <= to; b += DT * BPM / 60) { each?.(b); T.pyro.update(b, J.p ?? J, DT); J.step?.(); }
}
const SETS = { odd: [0, 2, 4], even: [1, 3, 5] };

story('encore/pyro-sets-alternate-never-all-six-and-warn-two-beats', {
  about: 'The gold DJ\'s flame lanes (six, 24 cm wide across the floor) fire a set a beat, odd lanes then even lanes, each on its beat; each lane\'s floor strip and its 35 cm volume fill together over the 2 beats before it fires and are gone as it does. A set of all six, or a lane again within a beat of its last, is refused.',
  setup() {},
  play() {
    const T = pyroRig();
    try {
      const P = T.pyro;
      for (let k = 0; k < 4; k++) P.cast(10 + k, { lanes: SETS[k % 2 ? 'even' : 'odd'] });
      const refused = P.cast(20, { lanes: [0, 1, 2, 3, 4, 5] }) === null && P.cast(10.5, { lanes: [2] }) === null && P.cast(11.5, { lanes: [1, 2] }) === null && P.cast(10, { lanes: [1, 3, 5] }) === null && P.casts.length === 4;
      const fired = {}, warned = [];
      for (let b = 7; b <= 14.5; b += DT * BPM / 60) {
        P.update(b, null, DT);
        for (let l = 0; l < 6; l++) if (P.burnAt[l] !== null && !(l in fired)) fired[l] = [];
        for (let l = 0; l < 6; l++) if (P.burnAt[l] !== null && fired[l].at(-1) !== P.burnAt[l]) fired[l].push(P.burnAt[l]);
        const w = P.warnings[0];
        if (b >= 8.05 && b < 9.95) warned.push({ b, on: w.band.visible && w.lane.visible, same: Math.abs(w.band.material.progress - w.lane.material.progress) < 1e-9, p: w.band.material.progress, h: w.lane.scale.y, w: w.lane.scale.x, z: w.lane.scale.z });
      }
      const odd = [0, 2, 4].every((l) => fired[l].join() === '10,12'), even = [1, 3, 5].every((l) => fired[l].join() === '11,13');
      const shown = warned.every((x) => x.on && x.same && Math.abs(x.h - 0.35) < 1e-9 && Math.abs(x.w - 0.24) < 1e-9 && Math.abs(x.z - 0.48) < 1e-9) && warned.every((x, k) => !k || x.p >= warned[k - 1].p) && warned.at(-1).p > 0.9;
      const gone = !P.warnings.some((w) => w.band.visible || w.lane.visible);
      const wide = Math.abs(P.laneX(0) + 0.6) < 1e-9 && Math.abs(P.laneX(5) - 0.6) < 1e-9;
      return ok(refused && odd && even && shown && gone && wide && P.lanes === 6, { refused, fired, shown, gone, wide });
    } finally { T.done(); }
  },
});

story('encore/pyro-hits-its-lane-on-the-beat-and-a-lane-that-just-fired-is-safe', {
  about: 'A jelly standing in a lane (inside its 48 cm reach, below 35 cm) is hit once, for 4 Health, on the beat that lane fires; the next beat, as the other set fires, the lane it stood in is safe, and it is hit again two beats on. A jelly in the other set\'s lane is hit a beat later. Past 48 cm out, or standing above 35 cm, is safe.',
  setup() {},
  play() {
    const T = pyroRig();
    try {
      const run = (x, z, y = 0) => {
        T.hits.length = 0; T.pyro.reset();
        for (let k = 0; k < 4; k++) T.pyro.cast(10 + k, { lanes: SETS[k % 2 ? 'even' : 'odd'] });
        playPyro(T, standing(x, z, y), 7, 14.5);
        return T.hits.map((h) => `${h.fire}@${+h.beat.toFixed(2)}`);
      };
      const lane0 = run(T.pyro.laneX(0), LIP + 0.2), lane1 = run(T.pyro.laneX(1), LIP + 0.2);
      const onBeat = (r) => r.every((h) => { const [f, b] = h.split('@'); return +b >= +f && +b < +f + 0.05; });
      const far = run(T.pyro.laneX(0), LIP + 0.48 + 0.05), high = run(T.pyro.laneX(0), LIP + 0.2, 0.4);
      const edge = run(T.pyro.laneX(0) + 0.12 + 0.02, LIP + 0.2);        // just inside lane 1's side of the line, its body over lane 0's
      return ok(lane0.map((h) => h.split('@')[0]).join() === '10,12' && lane1.map((h) => h.split('@')[0]).join() === '11,13' && onBeat(lane0) && onBeat(lane1)
        && far.length === 0 && high.length === 0 && edge.map((h) => h.split('@')[0]).join() === '10,11,12,13', { lane0, lane1, far, high, edge });
    } finally { T.done(); }
  },
});

story('encore/a-jump-does-not-clear-the-flames-a-step-does', {
  about: 'A real jump timed to be at its top as a lane fires still gets hit (the flames are 35 cm tall, a jump about 20); stepping from a lane that fires into the neighbour that does not clears it.',
  setup() {},
  play() {
    const trial = (act) => {
      const T = pyroRig();
      try {
        const J = realJelly(T, T.pyro.laneX(0), LIP + 0.2);
        T.pyro.cast(8, { lanes: [0, 2, 4] });
        let maxY = 0;
        playPyro(T, J, 3, 9.5, (b) => { act?.(J, b); maxY = Math.max(maxY, J.p.position.y); });
        return { hits: T.hits.length, maxY: +maxY.toFixed(3) };
      } finally { T.done(); }
    };
    const stand = trial(), jump = trial((J, b) => { if (b >= 6.6 && b < 6.64) J.ctl.jump = true; });
    const step = trial((J, b) => { J.ctl.move = b >= 7 && b < 7.9 ? { x: 1, y: 0 } : { x: 0, y: 0 }; });
    return ok(stand.hits === 1 && jump.hits === 1 && jump.maxY > 0.12 && step.hits === 0, { stand, jump, step });
  },
});

story('encore/the-mashup-never-seals-off-the-safe-flame-lanes', { act: 4, scene: 2, phone: true,
  about: 'The last song opens on the Mashup: both DJs out at once, the silver DJ\'s records and the gold DJ\'s flame lanes together. On the phone page, with the jelly standing anywhere (in each lane, in front, out by the silver DJ), no record ever lands on a beat a set of flames fires, every record stands wholly past the flames\' reach, and on every beat the flames fire at least half the lanes are open to step into (unfired, no record, no DJ in them); the silver DJ stands out past the flames too. On a Bad Night (a record every beat) the records still take every other beat at most, so the flames keep their sets.',
  setup() {},
  play() {
    const out = [];
    for (const [x, z, bad] of [[-0.6, 0], [-0.3, 0.2], [0, 0.1], [0.36, 0.3], [0.6, -0.05], [-0.3, 0.5], [0.2, 0.6], [0, 0.1, true], [0.36, 0.3, true]]) {
      const { B, go, slot } = soloFight(60, { phone: true }), P = B.pyro, R = B.records;
      stub(B, 'hurtPlayer', () => {});
      if (bad) B.def = withBadNight(B.def);                           // (a Bad Night: a record every beat, as far as the Mashup allows)
      B.hp = B.maxHp * 0.2; B.broken = true;
      window.player.position.set(x, 0, z);
      go(34); slot('mashup', 40);
      const opens = OPENERS.last === 'mashup' && B.solo?.who === 'mashup';
      const reach = LIP + B.def.skills.pyro.reach, fires = P.casts.map((c) => ({ fire: c.fire, lanes: c.lanes })), lands = R.casts.map((c) => c.land);
      go(57, () => { window.player.position.set(x, 0, z); });
      const stood = R.casts.filter((c) => c.state === 'stand');
      const clear = stood.every((c) => c.to[1] - R.r >= reach - 1e-6), apart = fires.every((f) => !lands.includes(f.fire));
      const silver = B.def && ENCORE.marks.mashup.silver[1] - (B.def.skills.floor?.body ?? 0.06) >= reach;
      const downBy = (f) => R.casts.filter((c) => c.land <= f.fire);   // (the records down by each set's beat)
      const lanesOpen = fires.every((f) => [0, 1, 2, 3, 4, 5].filter((l) => !f.lanes.includes(l) && !downBy(f).some((c) => Math.abs(c.to[0] - P.laneX(l)) < P.w / 2 + R.r && c.to[1] - R.r < reach)).length >= 3);
      const turns = fires.every((f, k) => k === 0 || f.lanes.join() !== fires[k - 1].lanes.join());
      out.push({ at: [x, z], bad: !!bad, ok: opens && fires.length >= 5 && lands.length >= 3 && stood.length >= 2 && turns && clear && apart && silver && lanesOpen, opens, fires: fires.length, lands, stood: stood.map((c) => c.to.map((v) => +v.toFixed(2))), clear, apart, lanesOpen });
    }
    return ok(out.every((r) => r.ok), out);
  },
});

fight('a-gold-solo-slams-then-burns-lane-sets-on-the-beat', {
  about: 'A gold solo: the spotlight on the gold DJ, his floor slam in the first bar as the first Warning shows (two beats before the first set, then he conducts the first set a beat ahead), then a set of lanes every beat for 3 bars (12 sets, odd then even), each a hit on the beat for 4 Health; no hit shows before it; then the bow and EXPOSED as for any solo. A short-out mid-solo clears the Warnings, flames and scorch.',
  setup() {},
  play() {
    const { B, go, slot } = soloFight(), P = B.pyro, hits = [], rigs = B.arenaView.boss.rigs;
    go(34); slot('gold', 40);
    const sets = P.casts.map((c) => `${c.fire}:${c.lanes.join('')}`);
    const plan = sets.length === 12 && sets[0] === '44:024' && sets[1] === '45:135' && sets[11] === '55:135';
    stub(B, 'hurtPlayer', (dmg) => hits.push({ dmg, beat: B.beat }));
    const p = window.player.position; p.set(P.laneX(0), 0, LIP + 0.2);
    go(40.9); const quiet = !P.warnings.some((w) => w.band.visible);
    go(42.6); const warn = [0, 2, 4].every((l) => P.warnings[l].band.visible && P.warnings[l].lane.visible) && ![1, 3, 5].some((l) => P.warnings[l].band.visible) && rigs.gold.at === 43 && B.spots.gold.visible && !B.spots.silver.visible;
    go(44.4); const burst = [0, 2, 4].every((l) => P.burnAt[l] === 44);
    go(47.5);
    const beats = hits.map((h) => h.beat);
    const onBeat = hits.length === 2 && beats.every((b, i) => b >= [44, 46][i] && b < [44, 46][i] + 0.05) && hits.every((h) => h.dmg === 4);
    go(56.5); const bowing = !!rigs.gold.move && B.solo && B.solo.bowing;
    go(60); stub(B, 'hurtPlayer', () => {}); go(73);
    const done = !B.solo && !P.casts.length;
    // a second solo, cut short by the short-out
    go(77); slot('gold', 80); go(86.2);
    const busy = P.warnings.some((w) => w.band.visible) && P.burnAt.some((t) => t !== null);
    B.damage((B.hp - B.maxHp * 0.45) * 2);
    const cleared = !P.casts.length && !P.warnings.some((w) => w.band.visible || w.lane.visible) && P.burnAt.every((t) => t === null) && !B.solo && !rigs.gold.move;
    return ok(plan && quiet && warn && burst && onBeat && bowing && done && busy && cleared, { sets, plan, quiet, warn, burst, beats, onBeat, bowing, done, busy, cleared });
  },
});

// ---- the duet: the Wall of sound (encore-wall.js), behind the silver DJ's records
const HALF = (N * S) / 2;
// three records facing the stage at x -0.3, 0 and 0.3 (z 0.1), landing on beats 8, 12, 16; the wall's
// Warning from 16, rolling from 24 for 2 beats
function wallRig({ records = true } = {}) {
  const T = recordsRig(), hits = [], wall = new EncoreWall(T.arena, fakeFx(), { onHit: (dmg) => hits.push({ dmg, beat: wall.beat }) });
  const casts = records ? [-0.3, 0, 0.3].map((x, k) => T.rec.cast(8 + k * 4, recordOpts(() => [x, 0.1], { from: () => V(x, 0.45, -0.5), stand: 99, face: 0 }))) : [];
  const w = wall.cast(16, 24, casts, { dmg: 6, height: 0.4, roll: 2, safe: 0.1, behind: 0.3, knock: 0.6 });
  return { ...T, wall, w, casts, wallHits: hits, done() { wall.dispose(); T.done(); } };
}
// play a wall rig from beat `from` to `to` with jelly J (a stand-in, or a real one), `each(b)` first each frame
function playWall(T, J, from, to, each) {
  for (let b = from; b <= to; b += DT * BPM / 60) { each?.(b); T.rec.update(b, J.p ?? J, DT); T.wall.update(b, J.p ?? J); J.step?.({ x: T.rec.pushX / DT, z: T.rec.pushZ / DT }); }
}
// where the front is as beat b: from the back of the stage at 24 to the back of the floor 2 beats later
const frontBeat = (z) => 24 + (z + HALF) / (2 * HALF) * 2;

story('encore/wall-spares-only-a-strip-behind-a-standing-record', {
  about: 'As the last record lands the whole floor fills as a Warning (a floor strip and the 40 cm slab over it, filling together for 2 bars) with a white strip 10 cm wide and 30 cm long behind each standing record. On the bar line the wall rolls from the stage to the back of the floor in 2 beats: a jelly in a strip is spared; anywhere else (in front of a record, just beside a strip, out on the floor, or jumping 35 cm up) it is hit once, for 6 Health, as the front reaches it.',
  setup() {},
  play() {
    const at = { strip: [0, 0.25, 0], front: [0, 0.02, 0], beside: [0.075, 0.2, 0], open: [0.15, 0.45, 0], jump: [0.15, 0.45, 0.35] }, out = {};
    let warn = null;
    for (const [k, [x, z, y]] of Object.entries(at)) {
      const T = wallRig();
      try {
        const J = standing(x, z, y), seen = [];
        playWall(T, J, 3, 27, (b) => {
          if (k === 'strip' && b > 16.2 && b < 23.9) seen.push({ band: T.wall.band.visible && T.wall.slab.visible, p: T.wall.band.material.progress, same: T.wall.band.material.progress === T.wall.slab.material.progress, safe: T.wall.safe.filter((m) => m.visible).length });
          if (k === 'strip' && Math.abs(b - 24.5) < 0.02) warn ??= { gone: !T.wall.band.visible && !T.wall.safe.some((m) => m.visible) };
        });
        if (k === 'strip') {
          const s = T.wall.safe[1];
          warn = { ...warn, shown: seen.every((f) => f.band && f.same && f.safe === 3) && seen.every((f, i) => !i || f.p >= seen[i - 1].p), height: T.wall.slab.scale.y, strip: [s.scale.x, s.scale.z, +s.position.x.toFixed(3), +s.position.z.toFixed(3)] };
        }
        out[k] = T.wallHits.map((h) => ({ dmg: h.dmg, beat: +h.beat.toFixed(2), want: +frontBeat(z).toFixed(2) }));
      } finally { T.done(); }
    }
    const once = (h) => h.length === 1 && h[0].dmg === 6 && Math.abs(h[0].beat - h[0].want) < 0.05;
    const good = out.strip.length === 0 && ['front', 'beside', 'open', 'jump'].every((k) => once(out[k]));
    const shown = warn.shown && warn.gone && Math.abs(warn.height - 0.4) < 1e-9 && Math.abs(warn.strip[0] - 0.1) < 1e-9 && Math.abs(warn.strip[1] - 0.3) < 1e-9 && warn.strip[2] === 0 && Math.abs(warn.strip[3] - 0.1) < 1e-3;
    return ok(good && shown, { out, warn });
  },
});

story('encore/wall-records-shatter-as-they-take-it', {
  about: 'Each record stands until the wall reaches it and shatters on that frame; while the front crosses its strip the wall shows a gap there (the columns behind the record are not drawn) and is whole again past the strip; after the roll no record and nothing of the wall is left.',
  setup() {},
  play() {
    const T = wallRig();
    try {
      const gone = [], gaps = [], frame = DT * BPM / 60, col = (x) => Math.round((x + HALF) / (2 * HALF / 36) - 0.5), m = new THREE.Matrix4(), sc = new THREE.Vector3();
      const drawn = (i) => { T.wall.mesh.getMatrixAt(i, m); sc.setFromMatrixScale(m); return sc.y > 0; };
      playWall(T, standing(0.6, 0.6), 3, 27, (b) => {
        T.casts.forEach((c, k) => { if (gone[k] == null && c.slot.cast !== c) gone[k] = b; });
        if (Math.abs(b - frontBeat(0.25)) < frame / 2) gaps.push({ behind: !drawn(col(0)), open: drawn(col(0.15)) });
        if (Math.abs(b - frontBeat(0.5)) < frame / 2) gaps.push({ past: drawn(col(0)) });
      });
      const want = frontBeat(0.1), onTime = gone.length === 3 && gone.every((b) => b >= want - 1e-9 && b < want + 2 * frame);
      const gap = gaps[0]?.behind && gaps[0]?.open && gaps[1]?.past;
      const after = !T.rec.casts.length && !T.wall.w && [...Array(72).keys()].every((i) => !drawn(i));
      return ok(onTime && gap && after, { gone: gone.map((b) => +b.toFixed(3)), want: +want.toFixed(3), gaps, after });
    } finally { T.done(); }
  },
});

story('encore/wall-with-no-standing-record-is-called-off', {
  about: 'If no record is standing as the Warning would start (none could be thrown, or they are gone), the wall is called off: no Warning, no wall, no hit.',
  setup() {},
  play() {
    const out = {};
    for (const how of ['none', 'gone']) {
      const T = wallRig({ records: how !== 'none' });
      try {
        const J = standing(0.15, 0.45);
        let shown = false;
        playWall(T, J, 3, 27, (b) => { if (how === 'gone' && b > 15 && b < 15.1) T.rec.reset(); shown ||= T.wall.band.visible || T.wall.slab.visible; });
        out[how] = { off: T.w.state === 'off', shown, hits: T.wallHits.length };
      } finally { T.done(); }
    }
    return ok(Object.values(out).every((r) => r.off && !r.shown && !r.hits), out);
  },
});

story('encore/the-duet-rests-the-floor-and-comes-only-below-half', {
  about: 'A duet slot rests the floor and the lasers from its first bar until a bar after the wall rolls (no wave from either DJ), then the set plays on; the set list books a duet only in set 3 and the last song (below half Health), never in set 1 or 2.',
  setup() {},
  play() {
    const f = recorder(), shots = [], solo = { who: 'duet', at: 72, end: 88, rest: 92 };
    const set = new SetList(f, 8, { random: lcg(7), lasers: { cast: (at) => shots.push(at) }, soloing: (at) => (at >= solo.at && at < solo.rest ? solo : null) });
    for (let b = -6; b <= 120; b += 0.25) set.update(b);
    const rests = !f.casts.some((c) => c.at >= 72 && c.at < 92) && !shots.some((at) => at >= 72 && at < 92) && f.casts.some((c) => c.at === 96) && f.casts.some((c) => c.at === 64);
    const kinds = (stage) => { const slots = [], L = new SetList(recorder(), 8, { random: lcg(7), stage: () => stage, slot: (kind) => slots.push(kind) }); for (let b = -6; b <= 900; b += 0.5) L.update(b); return slots; };
    const below = ['set1', 'set2'].every((st) => !kinds(st).includes('duet')) && ['set3', 'last'].every((st) => kinds(st).includes('duet'));
    return ok(rests && below, { rests, below, waves: f.casts.filter((c) => c.at > 60 && c.at < 100).map((c) => c.at) });
  },
});

fight('the-duet-throws-three-records-rolls-the-wall-and-both-djs-bow', {
  about: 'Below half Health a duet slot plays the Wall of sound on the floor: both DJs lit, both out on the floor for its first bar, then the silver DJ throws three records that land a bar apart on the bar lines of bars 2 to 4, at least 20 cm from each other even with the jelly standing still (and in a corner); all three stand as the 8-beat Warning starts, both DJs throw their hands up and the disco ball rests; the wall rolls on the bar line as the 5th bar ends (both DJs push it out on that beat, hits still 0.5x and the boss bar still DUET) and reaches a jelly out in the open; then both DJs bow and the Encore looks EXPOSED from the bow to its end (hits do 1.25x after a duet that never hit the jelly), and everything is gone after.',
  setup() {},
  play() {
    const out = {};
    for (const [k, spot] of [['middle', null], ['corner', [0.58, 0.5]]]) {
      const { B, go, slot } = soloFight(), M = B.arenaView.boss, p = G().player.position, hurt = [];
      B.hp = B.maxHp * 0.4; B.broken = true;
      stub(B, 'hurtPlayer', (dmg, color) => hurt.push({ dmg, beat: +B.beat.toFixed(2), wall: color === B.colors.duet }));
      if (spot) { p.x = spot[0]; p.z = spot[1]; }
      go(34); slot('duet', 40);
      const lands = B.records.casts.map((c) => c.land).join(), warn = B.solo.wall.rollAt - B.solo.wall.warnAt, bar = (B.solo.wall.rollAt - 40) % 4 === 0;
      go(41); const lit = B.spots.silver.visible && B.spots.gold.visible;
      go(52.1);
      const to = B.records.casts.map((c) => c.to), d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
      const apart = [d(to[0], to[1]), d(to[0], to[2]), d(to[1], to[2])].map((x) => +x.toFixed(3));
      const standing = B.records.casts.length === 3 && B.records.casts.every((c) => c.state === 'stand') && B.solo?.wall?.shields.length === 3 && B.wall.band.visible;
      go(54); const hands = M.rigs.silver.move != null && M.rigs.gold.move != null && M.rigs.silver.at === 53 && M.rigs.gold.at === 53, disco = B.walling(54) && B.disco.quiet(54);
      const open = [[-0.62, 0.62], [0.62, 0.62], [-0.62, 0.1], [0.62, 0.1]].sort((u, v) => Math.min(...to.map((t) => d(v, t))) - Math.min(...to.map((t) => d(u, t))))[0];
      p.x = open[0]; p.z = open[1];                                        // out in the open, far from every strip
      const hp = () => B.hp, hit = () => { const was = hp(); B.damage(100); return Math.round(was - hp()); };
      go(59.8); const before = hit();
      go(60.2); const push = M.rigs.silver.at === 60 && M.rigs.gold.at === 60, rolling = hit(), pushTag = B.tag;   // (pushing the wall out is not a bow: EXPOSED from the bow)
      go(62.2);
      const bowed = M.rigs.silver.at === 62 && M.rigs.gold.at === 62 && B.exposed && hit() === 125;
      const wallHit = hurt.filter((h) => h.wall);
      go(67.8); const late = hit();
      go(68.3); const after = hit(), clear = !B.solo && !B.records.casts.length && !B.wall.w && !B.spots.silver.visible && !B.disco.quiet(68.3) && !M.out('silver') && !M.out('gold');
      out[k] = { ok: before === 50 && rolling === 50 && pushTag === 'DUET' && lands === '44,48,52' && warn === 8 && bar && lit && apart.filter((x) => x > 0.2 - 1e-6).length >= (spot ? 2 : 3) && standing && hands && disco && push && wallHit.length === 1 && wallHit[0].dmg === 6 && wallHit[0].beat > 60 && wallHit[0].beat < 62 && bowed && late === 125 && after === 100 && clear,
        before, rolling, pushTag, lands, warn, bar, lit, apart, standing, hands, disco, push, wallHit, bowed, late, after, clear };
    }
    return ok(Object.values(out).every((r) => r.ok), out);
  },
});

// ---- the sounds of the new moves (sfx.js): each on its moment, never before the beat it belongs to
const CUES = ['recordScratch', 'recordThrow', 'recordStick', 'recordShatter', 'floorSlam', 'flameJet', 'vaultWhoosh', 'landThud', 'crowdRise', 'wallShove', 'wallSwell', 'wallShield', 'encoreWall', 'bowExhale', 'crowdCheer'];
// every cue called from now on: { cue: [[beat, ...args]] } (`now()` says the beat)
function cueBeats(now) {
  const out = Object.fromEntries(CUES.map((c) => [c, []]));
  for (const c of CUES) stub(sfx, c, (...a) => out[c].push([now(), ...a]));
  return out;
}
const near = (list, want, tol = 0.07) => list.length === want.length && list.every(([b], i) => Math.abs(b - want[i]) < tol);

fight('the-silver-solos-records-and-bow-have-their-sounds-on-the-beat', {
  about: 'In a silver solo (six records, one every 2 beats from its second bar) each record is scratched as it winds up (four beats before it lands), thrown a beat before it lands and sticks where it lands; each shatters when its four bars are up. The bow breathes out on its beat, and the crowd cheers only if no hit reached the jelly in the solo.',
  setup() {},
  play() {
    const out = {};
    for (const hurt of [false, true]) {
      const { B, go, slot } = soloFight(), cues = cueBeats(() => B.beat);
      stub(B, 'hurtPlayer', () => {});
      go(34); slot('silver', 40);
      go(42); if (hurt) bus.emit('damage_taken', { targetId: PLAYER, amount: 4, source: 'boss' });
      go(78);
      out[hurt ? 'hurt' : 'clean'] = { cues, scratch: near(cues.recordScratch, [40, 42, 44, 46, 48, 50]), thrown: near(cues.recordThrow, [43, 45, 47, 49, 51, 53]), stuck: near(cues.recordStick, [44, 46, 48, 50, 52, 54]), shattered: near(cues.recordShatter, [60, 62, 64, 66, 68, 70]), breath: near(cues.bowExhale, [56]), cheer: cues.crowdCheer.length };
    }
    const good = (r) => r.scratch && r.thrown && r.stuck && r.shattered && r.breath;
    const { clean, hurt } = out;
    return ok(good(clean) && good(hurt) && clean.cheer === 1 && hurt.cheer === 0, { clean: { ...clean, cues: undefined }, hurt: { ...hurt, cues: undefined } });
  },
});

fight('the-golds-crank-and-flames-have-their-sounds-on-the-beat', {
  about: 'In a gold solo the floor slam sounds once (its own sound), on its beat in the first bar (two beats before the first set), then a flame jet sounds on each of the 12 sets, on the beat it fires.',
  setup() {},
  play() {
    const { B, go, slot } = soloFight(), cues = cueBeats(() => B.beat);
    stub(B, 'hurtPlayer', () => {});
    go(34); slot('gold', 40); go(60);
    const crank = near(cues.floorSlam, [42]), jets = near(cues.flameJet, Array.from({ length: 12 }, (_, i) => 44 + i));
    return ok(crank && jets, { crank: cues.floorSlam, jets: cues.flameJet.map(([b]) => +b.toFixed(2)) });
  },
});

fight('a-dj-vaulting-out-and-home-has-its-sounds-on-the-beat', {
  about: 'On the floor a DJ\'s take-off whooshes and the crowd rises for the 2 beats in the air (out only, once for a duet), he lands with a thud on the bar line, and the vault home whooshes and thuds on its beats; the duet\'s wall shove sounds on its roll beat, once.',
  setup() {},
  play() {
    const out = {};
    for (const kind of ['silver', 'duet']) {
      const { B, go, slot } = soloFight(), cues = cueBeats(() => B.beat);
      stub(B, 'hurtPlayer', () => {});
      go(34); slot(kind, 40); go(76);
      const S = kind === 'duet' ? { off: 38, end: 60, bowEnd: 68 } : { off: 38, end: 56, bowEnd: 72 };
      out[kind] = { ok: near(cues.vaultWhoosh, [S.off, S.bowEnd - 2]) && near(cues.landThud, [40, S.bowEnd]) && near(cues.crowdRise, [S.off]) && Math.abs(cues.crowdRise[0]?.[1] * BPM / 60 - 2) < 1e-6 && near(cues.wallShove, kind === 'duet' ? [S.end] : []),
        whoosh: cues.vaultWhoosh.map(([b]) => +b.toFixed(2)), thud: cues.landThud.map(([b]) => +b.toFixed(2)), rise: cues.crowdRise, shove: cues.wallShove.map(([b]) => +b.toFixed(2)) };
    }
    return ok(out.silver.ok && out.duet.ok, out);
  },
});

fight('a-dj-booked-late-has-a-crowd-rise-only-as-long-as-his-air', {
  about: 'A floor solo booked late (a beat before it starts, as after a jump in time) takes off at once: its whoosh and crowd rise play on booking, the rise only as long as the air he has left (a beat), so it never runs on past his landing thud.',
  setup() {},
  play() {
    const { B, go, slot } = soloFight(), cues = cueBeats(() => B.beat);
    stub(B, 'hurtPlayer', () => {});
    go(39); slot('silver', 40); go(42);
    const rise = cues.crowdRise[0], beats = rise ? rise[1] * BPM / 60 : null;
    return ok(near(cues.vaultWhoosh, [39]) && near(cues.crowdRise, [39]) && Math.abs(beats - 1) < 0.05 && near(cues.landThud, [40]), { whoosh: cues.vaultWhoosh, rise: cues.crowdRise, beats, thud: cues.landThud });
  },
});

story('encore/the-wall-has-a-swell-a-roll-and-a-crack-for-each-record', {
  about: 'The wall\'s Warning starts a riser lasting as long as the Warning (8 beats), the roll sounds on the bar line, and each record that takes the wall cracks as the front reaches it.',
  setup() {},
  play() {
    const T = wallRig();
    try {
      const cues = cueBeats(() => T.wall.beat);
      playWall(T, standing(0.6, 0.6), 3, 27);
      const secs = 8 * 60 / BPM, swell = near(cues.wallSwell, [16]) && Math.abs(cues.wallSwell[0][1] - secs) < 1e-6;
      const roll = near(cues.encoreWall, [24]), want = frontBeat(0.1), cracks = cues.wallShield.length === 3 && cues.wallShield.every(([b]) => Math.abs(b - want) < 0.07);
      return ok(swell && roll && cracks, { swell: cues.wallSwell, roll: cues.encoreWall, cracks: cues.wallShield.map(([b]) => +b.toFixed(2)), want });
    } finally { T.done(); }
  },
});

story('encore/a-wall-cut-short-mid-warning-stops-its-riser', {
  about: 'The wall\'s riser stops as soon as its Warning is cut short (a song rewind, the short-out, the defeat all reset the wall), instead of playing out its 8 beats; one that runs to the roll ends by itself and is not stopped again.',
  setup() {},
  play() {
    const out = {};
    for (const cut of [true, false]) {
      const T = wallRig();
      try {
        let stopped = 0;
        stub(sfx, 'wallSwell', () => () => stopped++);
        playWall(T, standing(0.6, 0.6), 3, cut ? 19 : 27);
        T.wall.reset();                                                   // (a rolled wall's riser has ended: nothing to stop)
        out[cut ? 'cut' : 'rolled'] = stopped;
      } finally { T.done(); }
    }
    return ok(out.cut === 1 && out.rolled === 0, out);
  },
});

fight('the-breakdown-bow-breathes-out-on-its-beat', {
  about: 'When the song\'s breakdown bows both DJs, the bow breathes out once, on the beat they go down (a beat into the breakdown), as a solo\'s bow does.',
  setup() {},
  play() {
    const { B, song, go } = soloFight(), cues = cueBeats(() => B.beat);
    song.quiet = (b) => b >= 40 && b < 56;
    go(60);
    return ok(near(cues.bowExhale, [41]), { exhale: cues.bowExhale.map(([b]) => +b.toFixed(2)) });
  },
});

// ---- the feel pass (E7): what each Encore attack adds to its chain (docs/agents/attack-feel.md)
// an fx that counts its impacts and splats, where they were
const countingFx = () => { const fx = { ...fakeFx(), impacts: [], splats: [] }; fx.impact = (p, c) => fx.impacts.push({ p: p.clone(), c }); fx.splat = (p, c, r, mark) => fx.splats.push({ p: p.clone(), r, mark }); return fx; };

story('encore/feel-a-laser-flashes-its-emitter-as-it-fires', {
  about: 'A club laser\'s release is marked at its emitter: on the beat it fires, a flash in laser green at its corner post (where the plane starts), once, the frame its sound plays; nothing flashes there during its Warning.',
  setup() {},
  play() {
    const scene = new THREE.Scene(), arena = buildAct4(scene), fx = countingFx(), lasers = new EncoreLasers(arena, { fx });
    try {
      lasers.cast(4, { corner: 2, on: [0, 0.3], side: 1 });
      const at = []; for (let b = 1; b <= 6; b += 1 / 30) { const n = fx.impacts.length; lasers.update(b, null); if (fx.impacts.length > n) at.push(+b.toFixed(3)); }
      const [cx, cz] = CORNERS[2], p = fx.impacts[0]?.p;
      const atPost = !!p && Math.abs(p.x - cx) < 1e-6 && Math.abs(p.z - cz) < 1e-6 && Math.abs(p.y - LOOK.num('encore-laser-height', 0.35)) < 1e-6;
      return ok(at.length === 1 && at[0] >= 4 && at[0] < 4 + 1 / 30 + 1e-6 && atPost, { at, p });
    } finally { lasers.dispose(); arena.dispose(); }
  },
});

story('encore/feel-disco-spots-blaze-as-they-strike-and-the-ball-flares', {
  about: 'As the disco ball\'s spots strike (the end of each 4 beats) they blaze brighter and bigger than while they flashed, in the hot magenta, for --encore-disco-strike beats, and the ball flares once with them, the last strike of a visit included (its spots stay that long past the show); then they wheel on in warm white.',
  setup() {},
  play() {
    const scene = new THREE.Scene(), arena = buildAct4(scene), fx = countingFx(), D = new EncoreDisco(arena, { fx });
    try {
      D.visit(128);
      const c = new THREE.Color(), m = new THREE.Matrix4(), size = () => { D.spots.getMatrixAt(0, m); return new THREE.Vector3().setFromMatrixScale(m).x; };
      const look = (b) => { roll(D, D.beat ?? 126, b); D.spots.getColorAt(0, c); return { lum: c.r + c.g + c.b, size: size(), on: D.spots.visible }; };
      const flashing = look(131.9), blaze = look(132.1), wheel = look(132.6), last = look(136.1), gone = look(136.5);
      const flares = fx.impacts.length, hot = new THREE.Color(LOOK.color('hostile-encore-disco', '#ff2fd2'));
      const blazes = blaze.lum > flashing.lum && blaze.size > flashing.size && blaze.lum > wheel.lum * 1.5 && last.on && last.size > wheel.size && !gone.on;
      return ok(blazes && flares === 2 && fx.impacts.every((i) => i.c.equals(hot)), { flashing, blaze, wheel, last, gone, flares });
    } finally { D.dispose(); arena.dispose(); }
  },
});

story('encore/feel-pyro-the-set-firing-next-warns-brightest', {
  about: 'With two of the gold DJ\'s flame sets warning at once (a set a beat, each warning 2 beats), the lanes firing next show brighter than the lanes that just fired and warn again, so the six Warnings never read as one wall of gold; each still fills to full as its lanes fire.',
  setup() {},
  play() {
    const T = pyroRig();
    try {
      const P = T.pyro;
      for (let k = 0; k < 4; k++) P.cast(10 + k, { lanes: SETS[k % 2 ? 'even' : 'odd'] });
      playPyro(T, standing(9, 9), 7, 10.5);                             // odd lanes just fired at 10 and warn again for 12; even fire at 11
      const next = P.warnings[1].band.material.opacity, again = P.warnings[0].band.material.opacity, nextVol = P.warnings[1].lane.material.opacity, againVol = P.warnings[0].lane.material.opacity;
      playPyro(T, standing(9, 9), 10.5, 10.98); const full = P.warnings[1].band.material.opacity;
      const top = LOOK.num('encore-pyro-warning', 0.6);
      return ok(next > again * 1.5 && nextVol > againVol * 1.5 && Math.abs(full - top) < top * 0.05 && again >= top * LOOK.num('encore-pyro-warning-early', 0.4) - 1e-9, { next, again, nextVol, againVol, full });
    } finally { T.done(); }
  },
});

fight('feel-every-encore-hit-leaves-a-fading-scorch', {
  about: 'Every Encore hit on the jelly (a floor wave, a laser, a disco strike, the stage edge\'s shock...) leaves a scorch mark on the floor under it, harmless, fading as splats do; the stage edge\'s shock crackles.',
  setup() {},
  play() {
    const B = encoreFight({ hurt: false }), { player } = G();
    step(10);
    const before = B.fx.splats.filter((s) => s.alive).length;
    B.hurtPlayer(4, '#39ff14');
    const marks = B.fx.splats.filter((s) => s.alive), mark = marks.at(-1);
    const under = !!mark && Math.hypot(mark.m.position.x - player.position.x, mark.m.position.z - player.position.z) < 1e-6 && mark.m.position.y < 0.01;
    const scorch = !!mark && mark.m.material === B.fx.splatMats.scorch;
    step(60 * (LOOK.num('splat-life', 2) + 0.5)); const faded = !mark?.alive;
    return ok(marks.length >= Math.min(before + 1, LOOK.num('splat-most', 24)) && under && scorch && faded, { before, after: marks.length, under, scorch, faded });
  },
});

// ---- the last song (25% Health): its set, its toast, the boss bar's words, the first-time hints
story('encore/the-last-song-doubles-every-wave-and-books-a-slot-every-10-bars', {
  about: 'In the last song every wave is two at a time (one from each DJ), where set 3 plays one; its solo slots come 2 bars in (the Mashup) and then every 10 bars (silver, gold, duet, silver…), and a slot that finds a solo still playing is tried again the next bar, not skipped.',
  setup() {},
  play() {
    const run = (stage, refuse) => {
      const f = recorder(), slots = [], set = new SetList(f, 8, { random: lcg(7), stage: () => stage, soloLast: 10, slot: (kind, at) => { if (refuse-- > 0) return false; slots.push(kind + '@' + at); } });
      for (let b = -6; b <= 200; b += 0.5) set.update(b);
      const per = {}; for (const c of f.casts) per[c.at] = (per[c.at] || 0) + 1;
      return { slots: slots.join(), waves: [...new Set(Object.values(per))].join() };
    };
    const last = run('last', 1), set3 = run('set3', 0);
    return ok(last.waves === '2' && set3.waves === '1' && last.slots === 'mashup@20,silver@60,gold@100,duet@140,silver@180', { last, set3 });
  },
});

fight('the-last-song-starts-at-a-quarter-health-with-a-card', {
  about: 'Crossing 25% Health turns the stage to the last song and shows its title card, LAST SONG ("The Mashup: both DJs at once."), once however long it plays; above 25% there is none.',
  setup() {},
  play() {
    const { B, go } = soloFight(), { hud } = G(), shown = [];
    stub(hud, 'card', (t, sub) => shown.push([t, sub])); B.broken = true; B.hp = B.maxHp * 0.26;
    go(10); const before = B.stage === 'set3' && !shown.some(([t]) => t === 'LAST SONG');
    B.damage(B.maxHp * 0.02); go(14); const now = B.stage === 'last' && shown.filter(([t, sub]) => t === 'LAST SONG' && /Mashup/.test(sub)).length;
    go(60);
    return ok(before && now === 1, { before, now, shown });
  },
});

fight('the-boss-bar-names-the-solo-the-duet-and-the-bow', {
  about: 'The boss bar says whose solo is playing (SILVER DJ SOLO, GOLD DJ SOLO, DUET), turns to BOW · EXPOSED (gold) while a DJ bows, and is just the Encore\'s name between.',
  setup() {},
  play() {
    const { B, go, slot } = soloFight(), { hud } = G(), name = () => hud.$('.boss .nm').textContent, out = {};
    stub(B, 'hurtPlayer', () => {}); B.hp = B.maxHp * 0.4; B.broken = true;
    go(34); slot('silver', 40);
    go(42); out.silver = name();
    go(58); out.bow = name(); out.gold = hud.$('.boss').classList.contains('exposed');
    go(76); out.between = name();
    slot('gold', 80); go(82); out.goldSolo = name();
    go(114); slot('duet', 120); go(126); out.duet = name();
    const good = /SILVER DJ SOLO$/.test(out.silver) && /BOW · EXPOSED$/.test(out.bow) && out.gold && !/·/.test(out.between) && /GOLD DJ SOLO$/.test(out.goldSolo) && /DUET$/.test(out.duet);
    return ok(good, out);
  },
});

fight('the-first-bow-and-the-first-standing-record-each-show-a-hint-once', {
  about: 'The first time a DJ lands on the floor, a toast says he is the one to hit and the booth can\'t be hurt until he is back; the first time a DJ bows, a toast says the Encore is exposed and hits do full damage again; the first time a duet record stands before its wall, one says to get behind it. Each shows once, never again in the fight or after it (it is remembered across runs).',
  setup() {},
  play() {
    const { B, go, slot } = soloFight(), { hud } = G(), toasts = [], had = localStorage.getItem(ENCORE_HINTS_KEY);
    try {
      localStorage.removeItem(ENCORE_HINTS_KEY); B.hints = new EncoreHints();
      stub(hud, 'toast', (t) => toasts.push(t)); stub(B, 'hurtPlayer', () => {}); B.hp = B.maxHp * 0.4; B.broken = true;
      const n = (id) => toasts.filter((t) => t === ENCORE_HINTS[id]).length, seen = {};
      go(34); slot('silver', 40); go(39); seen.beforeLand = n('floor'); go(55); seen.early = n('bow') + n('cover'); seen.floor = n('floor');
      go(60); seen.bow = n('bow');
      go(74); slot('silver', 80); go(100); seen.bow2 = n('bow');
      go(114); slot('duet', 120); go(119); seen.coverEarly = n('cover');
      go(126); seen.cover = n('cover');
      go(150); seen.after = [n('floor'), n('bow'), n('cover'), toasts.length];
      const again = new EncoreHints(); seen.remembered = again.take('bow') === null && again.take('cover') === null && again.take('floor') === null;
      return ok(seen.beforeLand === 0 && seen.floor === 1 && seen.early === 0 && seen.bow === 1 && seen.bow2 === 1 && seen.coverEarly === 0 && seen.cover === 1 && seen.after.join() === '1,1,1,3' && seen.remembered, seen);
    } finally { had === null ? localStorage.removeItem(ENCORE_HINTS_KEY) : localStorage.setItem(ENCORE_HINTS_KEY, had); }
  },
});

// ---- a solo on the floor (B2): the silver DJ vaults out to his mark (ENCORE.marks), is the Encore's
// target there, pushes and never hurts, throws his records from the floor, and goes home
const SPOT = () => ENCORE.marks.silver, FL = () => G().run.boss.def.skills.floor;
const worldOf = (o) => o.getWorldPosition(V(0, 0, 0));
const markAt = (B) => V(SPOT()[0], 0, SPOT()[1]).applyMatrix4(B.arenaView.root.matrixWorld);
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
for (const fps of [30, 60]) fight(`the-silver-dj-vaults-out-on-his-solo-and-home-in-his-bow-at-${fps}fps`, {
  about: `At ${fps} fps, a silver solo booked on beat 40: the spotlight slides to his mark a beat after it is booked, he crouches and takes off 2 beats before the solo and lands on his mark on its first beat (within a frame), stands there through his solo and bow, under his spotlight through the solo (a clean bow swings it onto the jelly), and takes off 2 beats before his bow ends to land back in the booth, at rest, as it ends. The gold DJ stays in the booth.`,
  setup() {},
  play() {
    const { B, go, slot } = soloFight(fps), M = B.arenaView.boss, r = M.rigs.silver, home = worldOf(r.body), mark = markAt(B), db = BPM / 60 / fps + 1e-6;
    stub(B, 'hurtPlayer', () => {});
    go(33.9); slot('silver', 40);
    let off = null, landed = null, spotEarly = null, still = 0, spotOn = 0, back = null, gold = false;
    go(200, () => {
      const b = B.beat, p = worldOf(r.body), out = M.out('silver');
      gold ||= M.out('gold');
      if (spotEarly === null && b >= 36.5) spotEarly = flat(worldOf(B.spots.silver), mark);
      if (off === null && out) off = b;
      if (landed === null && out && flat(p, mark) < 0.002 && Math.abs(p.y - mark.y) < 0.002) landed = b;
      if (landed !== null && B.solo && b > 40.1 && b < B.solo.bowEnd - 2.05) { still = Math.max(still, flat(p, mark)); spotOn = Math.max(spotOn, B.solo.bowing ? 0 : B.spots.silver.visible ? flat(worldOf(B.spots.silver), p) : 1); }
      if (landed !== null && back === null && !out) { back = { b, at: worldOf(r.body).distanceTo(home), bowEnd: B.solo?.bowEnd ?? null }; return true; }
    });
    const bowEnd = 56 + 16;                                            // (no hit reached the jelly: the long bow)
    const res = { solo: B.solo && { ...B.solo, wall: undefined }, spotEarly: +spotEarly.toFixed(3), off: +(off - 38).toFixed(3), landed: +(landed - 40).toFixed(3), still, spotOn: +spotOn.toFixed(3), back: back && { b: +(back.b - bowEnd).toFixed(3), at: +back.at.toFixed(4) }, gold };
    const u = off - 38, l = landed - 40, h = back && back.b - bowEnd;   // (on time: within a frame)
    const checks = [spotEarly < 0.01, u >= -1e-6 && u < db, l >= -1e-6 && l < db, still < 1e-4, spotOn < 0.01, !!back && h >= -1e-6 && h < db, !!back && back.at < 0.001, !gold, !B.solo];
    return ok(checks.every(Boolean), { ...res, checks });
  },
});

fight('a-late-booked-floor-solo-still-lands-on-the-bar-line', {
  about: 'A silver solo booked only a beat before it starts (a slot that came late) takes off at once and still lands on his mark on the solo\'s first beat.',
  setup() {},
  play() {
    const { B, go, slot } = soloFight(), M = B.arenaView.boss, r = M.rigs.silver, mark = markAt(B);
    stub(B, 'hurtPlayer', () => {});
    go(39); slot('silver', 40);
    let landed = null, off = null;
    go(42, () => { const out = M.out('silver'); if (off === null && out) off = B.beat; if (landed === null && out && flat(worldOf(r.body), mark) < 0.002) landed = B.beat; });
    return ok(off !== null && off < 39.1 && landed !== null && landed >= 40 - 1e-6 && landed < 40.05, { off, landed });
  },
});

fight('no-dj-leaves-the-booth-while-its-force-field-is-up', {
  about: 'While the Encore\'s force field is up (warming up, or rebooting after the short-out) a solo slot does not start, so no DJ leaves the booth; once it drops, the next slot does.',
  setup() {},
  play() {
    const { B, go, slot } = soloFight();
    B.guardT = 5;
    go(10); const shielded = slot('silver', 16) === false && !B.solo;
    go(20); const stayed = !B.arenaView.boss.out('silver');
    B.guardT = 0; go(30); const after = slot('silver', 36) === true && !!B.solo;
    return ok(shielded && stayed && after, { shielded, stayed, after });
  },
});

fight('a-dj-on-the-floor-is-the-target-and-the-booth-cant-be-hit', {
  about: 'From his take-off till he lands home, the Encore\'s one target is the silver DJ: it sits on his chest with his own radius, wherever he is (in the air too), so the jelly\'s attacks pick and hit him and the booth is out of reach. A hit does 0.5x in his solo (he flinches, the booth doesn\'t flash) and 1.25x in his bow after a solo that never hit the jelly, looking EXPOSED; EXPOSED ends as he lands home, and the target is back in front of the booth.',
  setup() {},
  play() {
    const { B, go, slot } = soloFight(), M = B.arenaView.boss, r = M.rigs.silver, F = FL(), booth = B.position.clone(), proxy = G().enemies.list.find((e) => e.proxy === B);
    stub(B, 'hurtPlayer', () => {});
    const hit = () => { const was = B.hp; B.damage(100); return Math.round(was - B.hp); };
    go(33.9); slot('silver', 40);
    let inAir = Infinity;
    go(40, () => { if (M.out('silver')) inAir = Math.min(inAir, worldOf(r.body).add(V(0, F.chest, 0)).distanceTo(B.position)); });
    go(44);
    const chest = worldOf(r.body).add(V(0, F.chest, 0)), on = B.position.distanceTo(chest) < 1e-6 && B.r === F.r && proxy.pos === B.position && proxy.r === F.r && G().enemies.center(proxy).distanceTo(chest) < 1e-6;
    const boothAway = booth.distanceTo(B.position) > B.r + 0.2;
    B.hurtT = 0; const solo = hit(), flinch = B.flinchT > 0 && B.hurtT === 0;
    go(57); const bow = hit(), exposed = B.exposed;
    let home = null, lastExposed = null;
    go(200, () => { if (B.exposed) lastExposed = B.beat; if (!M.out('silver')) { home = B.beat; return true; } });
    go(home + 0.2); const after = hit(), back = B.position.distanceTo(booth) < 1e-6 && B.r === 0.14;
    const res = { inAir: +inAir.toFixed(5), on, boothAway, solo, flinch, bow, exposed, home, lastExposed, after, back };
    return ok(inAir < 1e-6 && on && boothAway && solo === 50 && flinch && bow === 125 && exposed && lastExposed < home && home - lastExposed < 0.1 && after === 100 && back, res);
  },
});

fight('the-jellys-bubbles-reach-a-dj-on-the-floor-and-in-the-air', {
  about: 'With its bubbles blowing, a jelly standing out on the floor hurts the silver DJ while he stands on his mark and while he is in the air vaulting (its bubbles find him wherever the target is), and nothing goes wrong as the target moves.',
  setup() {},
  play() {
    const { B, go, slot } = soloFight(60, { bubbles: true }), M = B.arenaView.boss, { player } = G();
    stub(B, 'hurtPlayer', () => {}); stub(B.records, 'cast', () => null);
    go(33.9); slot('silver', 40);
    const hurt = { air: 0, floor: 0 };
    let was = B.hp, bad = false;
    go(200, () => {
      player.position.set(-0.3, 0.01, 0.32); player.velocity?.set(0, 0, 0);    // (22 cm in front of his mark: in a bubble's range)
      const out = M.out('silver'), d = was - B.hp; was = B.hp;
      bad ||= !Number.isFinite(B.position.x + B.position.y + B.position.z);
      if (out && d > 0) hurt[B.beat < 40 || (B.solo && B.beat >= B.solo.bowEnd - 2) ? 'air' : 'floor'] += d;
      if (B.solo === null) return true;
    });
    return ok(hurt.floor > 0 && !bad, { hurt, bad, note: hurt.air > 0 ? 'hit in the air too' : 'not hit in the 2 beats of air' });
  },
});

fight('a-dj-on-the-floor-blocks-the-jelly-and-never-hurts-it', {
  about: 'A jelly set down against the silver DJ standing on his mark is pushed out of his body (never through it: no collider is added), and nothing of him hurts it; once he is home the spot is open.',
  setup() {},
  play() {
    const { B, go, slot } = soloFight(), { player, run } = G(), F = FL(), mark = markAt(B), pr = CONFIG.player.radius;
    stub(B.records, 'cast', () => null);
    let hurt = 0; const off = bus.on('damage_taken', (e) => { if (e.targetId === PLAYER) hurt += e.amount; });
    try {
      go(33.9); slot('silver', 40); go(44);
      let nearest = Infinity;
      for (let k = 0; k < 3; k++) {
        player.position.set(mark.x + 0.02, 0.01, mark.z + 0.02); player.velocity?.set(0, 0, 0);
        go(B.beat + 2, () => { if (B.beat > 0) nearest = Math.min(nearest, flat(player.position, mark)); });
      }
      const pushed = flat(player.position, mark) >= F.body + pr - 0.005;
      go(200, () => !B.solo);
      player.position.set(mark.x, 0.01, mark.z); player.velocity?.set(0, 0, 0); go(B.beat + 2);
      const open = flat(player.position, mark) < 0.02;
      return ok(pushed && hurt === 0 && open, { pushed, at: +flat(player.position, mark).toFixed(3), nearest: +nearest.toFixed(3), hurt, open, phase: run.phase });
    } finally { off(); }
  },
});

story('encore/a-jelly-pinned-between-a-dj-and-a-record-stays-a-small-push', {
  about: 'A jelly caught between a standing record and a DJ on the floor, both pushing it, gets the same small push frame after frame (the push the records use, capped at a walk): it never runs away into a fling or a stalled collision (the bug fixed in #399).',
  setup() {},
  play() {
    const T = recordsRig();
    try {
      T.rec.cast(8, recordOpts(() => [0, 0.2], { from: () => V(0, 0.45, -0.5) }));
      playRecords(T, standing(0.5, 0.5), 3, 9);
      const J = standing(0, 0.235);
      let most = 0;
      for (let b = 9; b <= 15; b += DT * BPM / 60) {
        T.rec.update(b, J, DT); T.rec.ring(0, 0.3, 0.06, 0.34, J);
        most = Math.max(most, Math.hypot(T.rec.pushX, T.rec.pushZ));
      }
      return ok(T.rec.casts[0]?.state === 'stand' && most > 0 && most < 0.1, { most: +most.toFixed(4) });
    } finally { T.done(); }
  },
});

fight('the-landing-shoves-a-jelly-on-the-mark-unhurt', {
  about: 'A jelly standing on the silver DJ\'s mark as he lands is shoved off it on the landing beat, and takes no hit.',
  setup() {},
  play() {
    const { B, go, slot } = soloFight(), { player } = G(), mark = markAt(B), shoves = [];
    stub(B.records, 'cast', () => null);
    let hurt = 0;
    const offs = [bus.on('damage_taken', (e) => { if (e.targetId === PLAYER) hurt += e.amount; }), bus.on('knockback', (e) => { if (e.targetId === PLAYER) shoves.push({ beat: B.beat, force: e.force }); })];
    try {
      go(33.9); slot('silver', 40);
      go(39.5, () => { player.position.set(mark.x + 0.01, 0.01, mark.z + 0.01); player.velocity?.set(0, 0, 0); });
      go(42);
      const away = flat(player.position, mark);
      return ok(shoves.length === 1 && shoves[0].beat >= 40 && shoves[0].beat < 40.05 && away > FL().body + CONFIG.player.radius && hurt === 0, { shoves, away: +away.toFixed(3), hurt });
    } finally { offs.forEach((f) => f()); }
  },
});

fight('records-fly-from-his-hand-on-the-floor-six-a-solo-never-near-him', {
  about: 'On the floor the silver DJ throws six records, one every 2 beats, from his hand out there (not the booth), landing from bar 2 to the end of the solo where their lanes locked; with the jelly hugging him, none lands within 17 cm of him (his body, a record and 6 cm), and each still lands on open floor.',
  setup() {},
  play() {
    const { B, go, slot } = soloFight(), { player } = G(), mark = markAt(B), F = FL(), keep = F.body + B.records.r + F.keep;
    stub(B, 'hurtPlayer', () => {});
    go(33.9); const n = (slot('silver', 40), B.records.casts.length);
    const lands = [];
    go(56, () => {
      player.position.set(mark.x + 0.1, 0.01, mark.z + 0.03); player.velocity?.set(0, 0, 0);
      for (const c of B.records.casts) if (c.state === 'stand' && !lands.includes(c)) lands.push(c);
    });
    const out = lands.map((c) => ({ land: c.land, from: +flat(c.start, mark).toFixed(3), d: +Math.hypot(c.to[0] - mark.x, c.to[1] - mark.z).toFixed(3) }));
    const okAll = lands.length === 6 && out.every((o) => o.from < 0.15 && o.d >= keep - 1e-6) && out.map((o) => o.land).join() === '44,46,48,50,52,54';
    // the keep-out on its own: no spot round him (or anywhere near) lands within it, or in the boss's space
    let worst = Infinity;
    for (let x = -0.6; x <= 0.6; x += 0.03) for (let z = -0.5; z <= 0.6; z += 0.03) {
      const p = landing(x, z, 0.055, 0.06, [0, 0], [SPOT()[0], SPOT()[1], keep]);
      worst = Math.min(worst, Math.hypot(p[0] - SPOT()[0], p[1] - SPOT()[1]));
    }
    return ok(n === 6 && okAll && worst >= keep - 1e-6 && Math.abs(keep - 0.175) < 1e-9, { n, out, keep, worst: +worst.toFixed(4) });
  },
});

story('encore/from-the-floor-a-jump-does-not-dodge-a-record-a-step-does', {
  about: 'Thrown from his hand on the floor (beside the jelly, not over the stage), a record still hits a jelly standing where its lane locked, through a full jump; stepping off the lane after it locks dodges it.',
  setup() {},
  play() {
    const from = () => V(-0.3, 0.2, 0.1);
    const stand = standUnderRecord(null, from);
    const jump = standUnderRecord((J, b) => { if (b >= 6.6 && b < 6.6 + 0.04) J.ctl.jump = true; }, from);
    const step = standUnderRecord((J, b) => { J.ctl.move = b >= 6.2 && b < 7.2 ? { x: 0, y: 1 } : { x: 0, y: 0 }; }, from);
    return ok(stand.hits.length === 1 && jump.hits.length === 1 && jump.maxY > 0.12 && step.hits.length === 0, { stand, jump, step });
  },
});

fight('the-short-out-defeat-or-a-rewind-bring-a-dj-on-the-floor-home', {
  about: 'With the silver DJ out on the floor, the short-out and the last hit knock him back into the booth in the cut\'s first 0.3 s (at once with Reduce effects), and a song rewind hops him home in 0.4 s; each time the spotlight, the target and his push are gone from the floor at once, and his records\' keep-out with them.',
  setup() {},
  play() {
    const out = {};
    for (const how of ['short-out', 'short-out calm', 'defeat', 'rewind']) {
      const { B, song, go, slot } = soloFight(), M = B.arenaView.boss, r = M.rigs.silver, home = worldOf(r.body), rootAt = worldOf(M.root), mark = markAt(B), { player, fx } = G();   // (where he stands in the booth, as it shakes)
      stub(B, 'hurtPlayer', () => {});
      if (how === 'short-out calm') stub(fx, 'reducedMotion', { matches: true });
      go(33.9); slot('silver', 40); go(45);
      const wasOut = M.out('silver');
      if (how.startsWith('short-out')) B.damage((B.hp - B.maxHp * 0.45) * 2);
      else if (how === 'defeat') { B.broken = true; B.damage((B.hp + 1) * 2); }
      else song.beat = 10;
      let t = 0, at = null, booth, spot, keep;
      for (let k = 0; k < 60 && at === null; k++) {
        player.position.set(mark.x + 0.03, 0.01, mark.z); G().GAME.step(1 / 60); t += 1 / 60;
        if (how === 'rewind') song.beat += BPM / 3600;
        if (!k) { booth = B.position.distanceTo(V(0, 0.13, -0.17)) < 1e-6; spot = B.spots.silver.visible; keep = B.records.keep; }   // (from the first frame)
        if (!M.out('silver')) at = t;
      }
      const push = !!B.update(0.001, player).push;
      out[how] = { wasOut, booth, spot, keep: !!keep, at: at && +at.toFixed(3), rest: +worldOf(r.body).sub(worldOf(M.root)).distanceTo(home.clone().sub(rootAt)).toFixed(4), push, solo: !!B.solo };
    }
    const good = (o, most) => o.wasOut && o.booth && !o.spot && !o.keep && o.at !== null && o.at <= most && o.rest < 0.002 && !o.push && !o.solo;
    return ok(good(out['short-out'], 0.32) && good(out['short-out calm'], 0.02) && good(out.defeat, 0.32) && good(out.rewind, 0.42), out);
  },
});

fight('in-the-breakdown-a-dj-on-the-floor-bows-where-he-stands', {
  about: 'If the song\'s breakdown comes while the silver DJ is out on the floor, he bows where he stands on his mark (the breakdown\'s bow, exposed), throws nothing in it, and still goes home as his own bow ends.',
  setup() {},
  play() {
    const { B, song, go, slot } = soloFight(), M = B.arenaView.boss, r = M.rigs.silver, mark = markAt(B);
    stub(B, 'hurtPlayer', () => {});
    song.quiet = (b) => b >= 46 && b < 58;
    go(33.9); slot('silver', 40);
    go(49); const bowing = r.move != null && Math.abs(r.at - 47) < 0.05 && M.out('silver') && flat(worldOf(r.body), mark) < 1e-4 && B.exposed;
    const lands = B.records.casts.map((c) => c.land).join();
    let home = null; go(200, () => { if (!M.out('silver')) { home = B.beat; return true; } });
    const bowEnd = 56 + 16;
    return ok(bowing && lands === '44' && home >= bowEnd - 0.05 && home < bowEnd + 0.05, { bowing, move: r.at, lands, home });
  },
});

fight('the-other-dj-watches-from-the-booth-and-pumps-his-fist-when-a-record-hits', {
  about: 'While the silver DJ is out on the floor the gold DJ stays in the booth and turns his helmet to watch him (turned back after he is home), and pumps his fist when one of his partner\'s records hits the jelly.',
  setup() {},
  play() {
    const { B, go, slot } = soloFight(), M = B.arenaView.boss, g = M.rigs.gold, s = M.rigs.silver, { player } = G();
    // how far the gold DJ's helmet looks off his partner (radians, on the floor plane)
    const off = () => { const h = worldOf(g.head), f = g.head.getWorldDirection(V(0, 0, 0)), to = worldOf(s.body).sub(h); return Math.abs(Math.atan2(f.x * to.z - f.z * to.x, f.x * to.x + f.z * to.z)); };
    let pump = null;
    stub(B.floor, 'react', function (dj, move, at) { if (dj === 'gold' && move === 'fist-pump') pump ??= B.beat; });
    go(30); const before = off(), yaw0 = g.head.rotation.y;
    slot('silver', 40);
    go(43); const watching = off();
    go(44.3, () => { player.position.set(...[B.records.casts[0]?.to[0] ?? 0, 0.01, B.records.casts[0]?.to[1] ?? 0.3]); player.velocity?.set(0, 0, 0); });
    go(200, () => !B.solo); go(B.beat + 4);
    // (turned back: his look is gone; the helmet's idle sway, +-0.07 on the model's clock, is all that differs from before)
    const after = Math.abs(g.head.rotation.y - yaw0), gone = B.watch.w < 0.01;
    return ok(watching < 0.3 && watching < before && pump !== null && pump >= 44 && pump < 44.2 && gone && after < 0.15 && !M.out('gold'), { before: +before.toFixed(3), watching: +watching.toFixed(3), pump, gone: +B.watch.w.toFixed(4), after: +after.toFixed(3) });
  },
});

// ---- the duet on the floor (B4): both DJs vault out together to their marks (ENCORE.marks.duet), one
// target between them, the Wall of sound a bar longer (records A+4, A+8, A+12; roll A+20; bow to A+28)
const DUO = ['silver', 'gold'];
const duoAt = (B, d) => V(ENCORE.marks.duet[d][0], 0, ENCORE.marks.duet[d][1]).applyMatrix4(B.arenaView.root.matrixWorld);
// a duet booked on beat 40, below half Health (records and wall as they play; `hurt` collects its hits)
function duetFight(fps = 60, opts = {}) {
  const T = soloFight(fps, opts), hurt = [];
  T.B.hp = T.B.maxHp * 0.4; T.B.broken = true;
  stub(T.B, 'hurtPlayer', (dmg, color) => hurt.push({ dmg, beat: T.B.beat, wall: color === T.B.colors.duet }));
  return { ...T, hurt, M: T.B.arenaView.boss };
}
for (const fps of [30, 60]) fight(`the-duet-djs-vault-out-together-and-home-together-at-${fps}fps`, {
  about: `At ${fps} fps, a duet booked on beat 40: both DJs crouch and take off together 2 beats before it and land on the same beat, its first (within a frame), each on his own mark at the stage front under his own spotlight; the Encore's one target sits between them (its duet radius, 14 cm) all the while they are out, the booth out of reach; they stay on their marks through the duet and its bow and take off together 2 beats before the bow ends (beat 68), landing home, at rest, as it ends.`,
  setup() {},
  play() {
    const { B, go, slot, M } = duetFight(fps), F = FL(), db = BPM / 60 / fps + 1e-6, mark = Object.fromEntries(DUO.map((d) => [d, duoAt(B, d)])), home = Object.fromEntries(DUO.map((d) => [d, worldOf(M.rigs[d].body)]));
    go(33.9); slot('duet', 40);
    const off = {}, landed = {}, back = {};
    let target = 0, still = 0, spots = 0;
    go(200, () => {
      const b = B.beat;
      for (const d of DUO) {
        const p = worldOf(M.rigs[d].body), out = M.out(d);
        if (off[d] == null && out) off[d] = b;
        if (landed[d] == null && out && flat(p, mark[d]) < 0.002) landed[d] = b;
        if (landed[d] != null && back[d] == null && !out) back[d] = { b, at: +p.distanceTo(home[d]).toFixed(4) };
        if (B.solo && b > 40.1 && b < B.solo.bowEnd - 2.05) { still = Math.max(still, flat(p, mark[d])); spots = Math.max(spots, B.solo.bowing && d === 'silver' ? 0 : B.spots[d].visible ? flat(worldOf(B.spots[d]), p) : 1); }
      }
      if (M.out('silver') && M.out('gold')) {
        const mid = worldOf(M.rigs.silver.body).add(worldOf(M.rigs.gold.body)).multiplyScalar(0.5).add(V(0, F.chest, 0));
        target = Math.max(target, B.position.distanceTo(mid) + Math.abs(B.r - F.duet));
      }
      if (back.silver && back.gold) return true;
    });
    const t = (o, want) => o != null && o - want >= -1e-6 && o - want < db;
    const res = { off, landed, back, target: +target.toFixed(5), still: +still.toFixed(5), spots: +spots.toFixed(4), duet: F.duet, after: B.position.distanceTo(V(0, 0.13, -0.17)) < 1e-6 && B.r === 0.14 };
    const good = DUO.every((d) => t(off[d], 38) && t(landed[d], 40) && back[d] && t(back[d].b, 68) && back[d].at < 0.001) && target < 1e-6 && F.duet === 0.14 && still < 1e-4 && spots < 0.01 && res.after && !B.solo;
    return ok(good, res);
  },
});

fight('the-duets-warning-is-8-beats-and-its-wall-rolls-on-a-bar-line-as-both-push', {
  about: 'On the floor the duet is 5 bars: its three records land on beats 44, 48 and 52, its Warning fills from 52 for 8 beats, and the wall rolls on the bar line, beat 60, as both DJs push (the push\'s accent on that beat); the floor and lasers rest from 40 to 64, and the duet\'s whole run, from take-off to both home on 68, is 30 beats.',
  setup() {},
  play() {
    const { B, go, slot, M } = duetFight(), S = (go(33.9), slot('duet', 40), B.solo), w = S.wall;
    const plan = { lands: B.records.casts.map((c) => c.land).join(), warnAt: w.warnAt, rollAt: w.rollAt, end: S.end, rest: S.rest, bowEnd: S.end + S.bow, rests: !!B.soloing(40) && !!B.soloing(63.9) && !B.soloing(64) };
    let push = null, rolled = null;
    go(61, () => { if (push == null && M.rigs.silver.move && M.rigs.silver.at === 60 && M.rigs.gold.at === 60) push = B.beat; if (rolled == null && w.state === 'roll') rolled = B.beat; });
    const good = plan.lands === '44,48,52' && plan.warnAt === 52 && plan.rollAt === 60 && plan.rollAt - plan.warnAt === 8 && plan.end === 60 && plan.rest === 64 && plan.bowEnd === 68 && plan.rests && push !== null && push < 60 && rolled >= 60 && rolled < 60.05;
    return ok(good, { plan, push, rolled });
  },
});

fight('in-the-duet-only-a-strip-behind-a-standing-record-is-safe-and-no-record-lands-by-the-djs', {
  about: 'With both DJs on the floor, no duet record lands within 17.5 cm of the line between them (their bodies, a record and 6 cm), even with the jelly standing right in front of them; when the wall rolls a jelly in the strip behind a standing record is spared, one just beside that strip is hit once for 6 Health; the gold DJ faces each record\'s landing spot and points at it as it locks.',
  setup() {},
  play() {
    const out = {}, keep = FL().body + G().run.boss.records.r + FL().keep;
    for (const where of ['strip', 'beside']) {
      const { B, go, slot, M, hurt } = duetFight(), { player } = G();
      const seg = (x, z) => { const a = duoAt(B, 'silver'), b = duoAt(B, 'gold'), q = Math.max(a.x, Math.min(b.x, x)); return Math.hypot(x - q, z - a.z); };
      go(33.9); slot('duet', 40);
      const points = new Set();
      let faced = 0;
      go(52.2, () => {
        player.position.set(0, 0.01, 0.06); player.velocity?.set(0, 0, 0);   // (just in front of them)
        const c = B.records.casts.find((r) => r.state === 'wind' && B.beat >= r.lockAt - 0.05 && B.beat < r.lockAt + 0.05);
        if (c && M.rigs.gold.move && M.rigs.gold.at === c.lockAt) points.add(c.land);
        const a = B.records.casts.find((r) => r.state === 'fly');   // (in flight: he has turned to its spot)
        if (a) { const g = worldOf(M.rigs.gold.body), f = M.rigs.gold.body.getWorldDirection(V(0, 0, 0)); faced = Math.max(faced, Math.abs(Math.atan2(f.x * (a.to[1] - g.z) - f.z * (a.to[0] - g.x), f.x * (a.to[0] - g.x) + f.z * (a.to[1] - g.z)))); }
      });
      const near = Math.min(...B.records.casts.map((c) => seg(c.to[0], c.to[1])));
      const s = B.solo.wall.shields[0], at = where === 'strip' ? [s.x, s.z + 0.15] : [s.x + 0.075, s.z + 0.15];
      go(62, () => { player.position.set(at[0], 0.01, at[1]); player.velocity?.set(0, 0, 0); });
      out[where] = { near: +near.toFixed(3), wall: hurt.filter((h) => h.wall).map((h) => h.dmg), points: [...points].join(), faced: +faced.toFixed(2) };
    }
    // the keep-out on its own, along the line between them: no spot anywhere lands within it
    let worst = Infinity;
    const [ax, az] = ENCORE.marks.duet.silver, bx = ENCORE.marks.duet.gold[0], w = (bx - ax) / 2;
    for (let x = -0.6; x <= 0.6; x += 0.03) for (let z = -0.5; z <= 0.6; z += 0.03) {
      const q = landing(x, z, 0.055, 0.06, [0, 0], [(ax + bx) / 2, az, keep, w]);
      worst = Math.min(worst, Math.hypot(q[0] - Math.max(ax, Math.min(bx, q[0])), q[1] - az));
    }
    const good = ['strip', 'beside'].every((k) => out[k].near >= keep - 1e-6 && out[k].points === '44,48,52' && out[k].faced < 0.3) && out.strip.wall.length === 0 && out.beside.wall.join() === '6' && worst >= keep - 1e-6;
    return ok(good, { keep, worst: +worst.toFixed(4), ...out });
  },
});

fight('a-duet-called-off-sends-both-djs-home-with-no-bow', {
  about: 'A duet the song\'s breakdown would cut into is called off as it is booked: neither DJ leaves the booth and the plain set plays. One whose records are all gone as its Warning would start (beat 52) is called off there: both DJs crouch and vault home at once, landing 4 beats later, with no bow, never EXPOSED, and no wall.',
  setup() {},
  play() {
    const out = {};
    {
      const { B, song, go, slot, M } = duetFight();
      song.quiet = (b) => b >= 58 && b < 90;
      go(33.9); slot('duet', 40); go(36); const solo = !!B.solo;
      let left = false; go(44, () => { left ||= M.out('silver') || M.out('gold'); });
      out.breakdown = { solo, left, ok: !solo && !left };
    }
    {
      const { B, go, slot, M, hurt } = duetFight();
      go(33.9); slot('duet', 40);
      go(51.5); B.records.reset();
      let bowed = false, exposed = false, home = {};
      const real = M.perform.bind(M);
      stub(M, 'perform', (who, move, ...a) => { bowed ||= move === 'bow'; return real(who, move, ...a); });
      go(80, () => {
        for (const d of DUO) if (home[d] == null && !M.out(d)) home[d] = B.beat;
        exposed ||= B.exposed;
        if (home.silver != null && home.gold != null && !B.solo) return true;
      });
      out.gone = { home, bowed, exposed, wall: hurt.filter((h) => h.wall).length, solo: !!B.solo, ok: DUO.every((d) => home[d] >= 56 - 1e-6 && home[d] < 56.05) && !bowed && !exposed && !hurt.some((h) => h.wall) && !B.solo };
    }
    return ok(out.breakdown.ok && out.gone.ok, out);
  },
});

fight('the-last-song-still-fits-a-duet-on-the-floor-between-its-slots', {
  about: 'In the last song a slot comes every 10 bars (bosses.kdl set last, never below 9): a duet on the floor booked on beat 40 has both DJs home and its solo over by beat 68, so the next slot, booked 6 beats before its bar 9 or 10 bars on, starts (the silver DJ vaults out on time).',
  setup() {},
  play() {
    const out = {};
    for (const bars of [9, 10]) {
      const { B, go, slot, M } = duetFight(), next = 40 + bars * 4;
      go(33.9); slot('duet', 40);
      go(next - 6); const started = slot('silver', next) === true, home = !M.out('silver') && !M.out('gold');
      let landed = null; go(next + 1, () => { if (landed == null && B.beat >= next - 0.05 && M.out('silver')) landed = B.beat; });
      out[bars] = { started, home, landed };
    }
    const last = G().run.boss.def.skills.set?.last;
    return ok(last >= 9 && [9, 10].every((k) => out[k].started && out[k].home && out[k].landed != null), { last, ...out });
  },
});

fight('the-short-out-or-a-rewind-bring-both-duet-djs-home', {
  about: 'With both DJs out on the floor in the duet, the short-out knocks both back into the booth in its first 0.3 s and a song rewind hops both home in 0.4 s; the target is back in front of the booth at once, the records\' keep-out and the duet are gone.',
  setup() {},
  play() {
    const out = {};
    for (const how of ['short-out', 'rewind']) {
      const { B, song, go, slot, M } = duetFight();
      go(33.9); slot('duet', 40); go(45);
      const wasOut = M.out('silver') && M.out('gold');
      if (how === 'short-out') { B.broken = false; B.damage(100); } else song.beat = 10;   // (below half, not yet shorted out: the next hit does it)
      let t = 0, at = null, booth = null;
      for (let k = 0; k < 60 && at === null; k++) {
        G().GAME.step(1 / 60); t += 1 / 60; if (how === 'rewind') song.beat += BPM / 3600;
        booth ??= B.position.distanceTo(V(0, 0.13, -0.17)) < 1e-6 && B.r === 0.14 && !B.records.keep;
        if (!M.out('silver') && !M.out('gold')) at = t;
      }
      out[how] = { wasOut, booth, at: at && +at.toFixed(3), solo: !!B.solo };
    }
    const good = (o, most) => o.wasOut && o.booth && o.at !== null && o.at <= most && !o.solo;
    return ok(good(out['short-out'], 0.32) && good(out.rewind, 0.42), out);
  },
});

// ---- the gold DJ's Pyro on the floor (B3): he vaults to ENCORE.marks.gold (the stage front, inside lane 4),
// slams the floor as the first Warning shows, conducts each set of flames a beat ahead with the arm for its
// lanes, and stands in his own flames untouched; encore-pyro.js is as it was
const GOLDAT = () => ENCORE.marks.gold, goldMark = (B) => V(GOLDAT()[0], 0, GOLDAT()[1]).applyMatrix4(B.arenaView.root.matrixWorld);
for (const fps of [30, 60]) fight(`the-gold-dj-vaults-to-lane-4-and-stands-in-his-flames-unhurt-at-${fps}fps`, {
  about: `At ${fps} fps, a gold solo booked on beat 40: the gold DJ lands on his mark (the stage front, inside the 24 cm lane 4) on beat 40 within a frame and stays on it, under his spotlight through the solo, while all 12 sets burst (lane 4 included); the flames neither hurt nor move him, he is still the Encore's target (on his chest), the silver DJ stays in the booth, and he lands back in the booth as his bow ends.`,
  setup() {},
  play() {
    const { B, go, slot } = soloFight(fps), M = B.arenaView.boss, g = M.rigs.gold, mark = goldMark(B), db = BPM / 60 / fps + 1e-6;
    stub(B, 'hurtPlayer', () => {}); G().player.position.set(-0.6, 0, 0.5);
    go(33.9); slot('gold', 40);
    const lane4 = B.pyro.laneX(4), inLane = Math.abs(GOLDAT()[0] - lane4) < B.pyro.w / 2 - 0.05 && GOLDAT()[1] > -0.12;   // (his body stays inside the lane, in front of the lip)
    let landed = null, still = 0, spot = 0, lane4Burst = 0, target = 0, silver = false, back = null, hp = B.hp, hpLost = 0;
    go(200, () => {
      const b = B.beat, p = worldOf(g.body);
      silver ||= M.out('silver');
      if (landed === null && M.out('gold') && flat(p, mark) < 0.002 && Math.abs(p.y - mark.y) < 0.002) landed = b;
      if (landed !== null && B.solo && b > 40.1 && b < B.solo.bowEnd - 2.05) {
        still = Math.max(still, flat(p, mark)); spot = Math.max(spot, B.solo.bowing ? 0 : B.spots.gold.visible ? flat(worldOf(B.spots.gold), p) : 1);
        if (B.pyro.burnAt[4] !== null) lane4Burst++;
        target = Math.max(target, B.position.distanceTo(p.add(V(0, FL().chest, 0))));
      }
      hpLost += Math.max(0, hp - B.hp); hp = B.hp;
      if (landed !== null && !M.out('gold')) { back = b; return true; }
    });
    const bowEnd = 56 + 16, l = landed - 40, h = back - bowEnd;
    const res = { inLane, landed: +l.toFixed(3), still, spot: +spot.toFixed(3), lane4Burst, target, silver, back: back && +h.toFixed(3), hpLost };
    const checks = [inLane, l >= -1e-6 && l < db, still < 1e-4, spot < 0.01, lane4Burst > 10, target < 1e-6, !silver, h >= -1e-6 && h < db, hpLost === 0, !B.solo];
    return ok(checks.every(Boolean), { ...res, checks });
  },
});

for (const fps of [30, 60]) fight(`the-gold-dj-slams-then-conducts-each-set-with-its-arm-at-${fps}fps`, {
  about: `At ${fps} fps, a gold solo booked on beat 40: he slams the floor on beat 42 (as the first Warning shows), then a beat before each of the 12 sets (accents on beats 43 to 54) he conducts it: the outer arm for the sets of lanes 0 2 4, the inner arm for lanes 1 3 5, only that arm raised on the accent; he conducts nothing in his bow.`,
  setup() {},
  play() {
    const { B, go, slot } = soloFight(fps), g = B.arenaView.boss.rigs.gold;
    stub(B, 'hurtPlayer', () => {}); G().player.position.set(-0.6, 0, 0.5);
    go(33.9); slot('gold', 40);
    const sets = B.pyro.casts.map((c) => c.lanes.join()), got = [];
    go(42.15); const slam = g.move != null && g.at === 42;
    for (let k = 0; k < 12; k++) {
      const accent = 43 + k, arm = k % 2 ? 'inner' : 'outer', lanes = sets[k];
      go(accent - 0.2); const before = { at: g.at, arm: g.arm, lanes: B.pyro.casts.find((c) => c.fire === accent + 1)?.lanes.join() };
      go(accent + 0.04); const up = (a) => g[a].rotation.x < -0.8, down = (a) => g[a].rotation.x > -0.6, other = arm === 'outer' ? 'inner' : 'outer';
      got.push({ k, before, r: [g.outer.rotation.x, g.inner.rotation.x], ok: before.at === accent && before.arm === arm && before.lanes === lanes && up(arm) && down(other) });
    }
    go(57); const bowed = g.move != null && g.at === 56;   // (the bow, not a conduct)
    return ok(slam && got.every((x) => x.ok) && bowed, { slam, bad: got.filter((x) => !x.ok), bowed, at: g.at });
  },
});

fight('the-gold-solo-books-the-same-flame-sets-it-always-did', {
  about: 'A gold solo books 12 sets of Pyro, one on each beat from 4 beats after the solo starts: lanes 0 2 4 on the first and every other set, lanes 1 3 5 on the rest, each 4 Health, 35 cm tall, 48 cm out, with a 2 beat Warning, a half-beat burn and 8 beats of scorch (the numbers of before the DJ left the booth: src/encore-pyro.js did not change).',
  setup() {},
  play() {
    const { B, go, slot } = soloFight(); stub(B, 'hurtPlayer', () => {});
    go(34); slot('gold', 40);
    const got = B.pyro.casts.map((c) => `${c.fire}:${c.lanes.join('')}:${c.dmg}:${c.height}:${c.reach}:${c.fire - c.warnAt}:${c.burn}:${c.scorch}`);
    const want = Array.from({ length: 12 }, (_, k) => `${44 + k}:${k % 2 ? '135' : '024'}:4:0.35:0.48:2:0.5:8`);
    return ok(got.join() === want.join(), { got, want });
  },
});

fight('a-jelly-on-the-row-in-front-of-the-gold-dj-steps-between-lanes-through-every-set', {
  about: 'A jelly stepping a beat at a time between the pockets the flames leave (x 0.15 for the sets of lanes 0 2 4, x 0.32 for the others) along the row just in front of the gold DJ on his mark (the pocket at x 0.32 is 12 cm from him, outside his body) is never hit by one of the 12 sets and never pushed by him: he does not block the step between two lanes.',
  setup() {},
  play() {
    const { B, go, slot } = soloFight(), { player } = G(), z = GOLDAT()[1] + 0.12, pocket = (k) => (k % 2 ? 0.32 : 0.15);
    let hurt = 0, pushed = 0, set = null;
    stub(B, 'hurtPlayer', () => { hurt++; });
    go(33.9); slot('gold', 40);
    go(200, () => {
      const b = B.beat;
      if (set) pushed = Math.max(pushed, Math.abs(player.position.x - set[0]) + Math.abs(player.position.z - set[1]));   // (where the game left it, against where it was put)
      if (b >= 40.5 && b < 57) {                           // (set k fires on beat 44 + k: be in its pocket then, stepping across over the beat before)
        const n = Math.max(0, Math.floor(b - 44) + 1), u = Math.min(1, Math.max(0, (b - (44 + n - 0.95)) / 0.9)), from = pocket(Math.max(0, n - 1));
        set = [from + (pocket(n) - from) * u, z];
        player.position.set(set[0], 0.01, z); player.velocity?.set(0, 0, 0);
      }
      return b >= 57;
    });
    return ok(hurt === 0 && pushed < 1e-9 && B.pyro.casts.length === 0, { hurt, pushed });
  },
});

fight('the-gold-dj-goes-home-when-the-encore-shorts-out-mid-solo', {
  about: 'If the Encore shorts out in the middle of a gold solo (flames bursting, Warnings up), the gold DJ is knocked back into the booth within a third of a second (at once with Reduce effects), the flames and Warnings are gone, and the target is back in front of the booth.',
  setup() {},
  play() {
    const out = {};
    for (const calm of [false, true]) {
      const { B, go, slot } = soloFight(), M = B.arenaView.boss, { fx } = G();
      if (calm) stub(fx, 'reducedMotion', { matches: true });
      stub(B, 'hurtPlayer', () => {}); G().player.position.set(-0.6, 0, 0.5);
      go(33.9); slot('gold', 40); go(47.2);
      const was = M.out('gold') && B.pyro.burnAt.some((t) => t !== null);
      B.damage((B.hp - B.maxHp * 0.45) * 2);
      let t = 0; while (t < 0.5 && M.out('gold')) { G().GAME.step(1 / 60); t += 1 / 60; }
      out[calm ? 'calm' : 'normal'] = { was, at: +t.toFixed(3), cleared: !B.pyro.casts.length && B.pyro.burnAt.every((x) => x === null) && !B.pyro.warnings.some((w) => w.band.visible), booth: B.position.distanceTo(V(0, 0.13, -0.17)) < 1e-6, solo: !!B.solo };
    }
    const good = (o, most) => o.was && o.at <= most && o.cleared && o.booth && !o.solo;
    return ok(good(out.normal, 0.32) && good(out.calm, 0.02), out);
  },
});

fight('solos-and-duet-halve-damage-and-bows-take-regular-damage', {
  about: 'During all three floor acts (silver solo, gold solo, and the duet), the Encore takes 50% reduced damage; when they bow after a solo that never hit the jelly, the boss bar looks EXPOSED and hits deal 1.25x (bosses.kdl solo `bonus`), and hits between acts deal 1x.',
  setup() {},
  play() {
    const out = {};
    for (const kind of ['silver', 'gold', 'duet']) {
      const { B, go, slot } = soloFight(), { hud } = G();
      stub(B, 'hurtPlayer', () => {});
      if (kind === 'duet') { B.hp = B.maxHp * 0.4; B.broken = true; }
      const hit = () => { const was = B.hp; B.damage(100); return Math.round(was - B.hp); };
      go(33.9); const before = hit();
      slot(kind, 40);
      go(44); const during = hit();
      go(kind === 'duet' ? 62.5 : 57);
      const bow = hit(), exposed = B.exposed && hud.$('.boss').classList.contains('exposed') && /EXPOSED/.test(hud.$('.boss .nm').textContent);
      go(80, () => !B.solo);
      const after = hit();
      out[kind] = { before, during, bow, exposed, after, ok: before === 100 && during === 50 && bow === 125 && exposed && after === 100 };
    }
    return ok(Object.values(out).every((r) => r.ok), out);
  },
});

// --- the Encore's own fight view (encore.js camera, look.css --encore-camera-*): with the jelly at a
// normal fighting distance from the stage (0.42 m out, facing it), each DJ on the floor is on screen head
// to feet below the boss bar, at every moment a DJ is out: silver's solo and bow, gold's, and the duet's
// Warning and bow. The fight view stands back past the arena's invisible fence: nothing in the arena fades
function djsInFrame() {
  const out = {}, bad = [], faded = new Set(), { APT, tpc, player } = G(), M = () => B.arenaView.boss;
  let B = null;
  for (const kind of ['silver', 'gold', 'duet']) {
    const f = soloFight(30); B = f.B;
    if (kind === 'duet') { B.hp = B.maxHp * 0.4; B.broken = true; }
    f.song.beat = 30;
    const hold = () => { player.position.set(-0.05, 0.01, 0.42); player.velocity?.set(0, 0, 0); };
    const look = (moment) => {
      APT.camera.updateMatrixWorld();
      const cv = APT.renderer.domElement.getBoundingClientRect(), bar = document.querySelector('#hud .boss');
      const top = bar && !bar.hidden ? bar.getBoundingClientRect().bottom - cv.top : 0;
      const px = (p) => { const q = p.project(APT.camera); return [Math.round((q.x + 1) / 2 * cv.width), Math.round((1 - q.y) / 2 * cv.height)]; };
      for (const who of kind === 'duet' ? ['silver', 'gold'] : [kind]) {
        const r = M().rigs[who], s = r.body.getWorldScale(V(0, 0, 0)).y, head = r.head.getWorldPosition(V(0, 0, 0)), feet = px(r.body.getWorldPosition(V(0, 0, 0)));
        head.y += 0.04 * s;   // the top of his helmet
        const h = px(head), seen = M().out(who) && h[1] > top && feet[1] < cv.height && [h[0], feet[0]].every((x) => x > 0 && x < cv.width);
        out[`${moment} ${who}`] = { head: h, feet, bar: Math.round(top) };
        if (!seen) bad.push(`${moment} ${who}`);
      }
      if (kind === 'duet') {
        // the disco ball, down for good in set 3 (look.css --encore-disco-stay-hang), hangs clear above both their heads
        const D = B.disco, c = D.hanger.getWorldPosition(V(0, 0, 0)), up = V(0, 1, 0).applyQuaternion(APT.camera.quaternion);
        const ball = px(c.addScaledVector(up, -D.r * D.hanger.getWorldScale(V(0, 0, 0)).y))[1], heads = Math.min(...['silver', 'gold'].map((w) => out[`${moment} ${w}`].head[1]));
        out[`${moment} ball`] = { bottom: ball, heads, y: +D.hanger.position.y.toFixed(3) };
        if (!(D.hanger.visible && Math.abs(D.hanger.position.y - D.stayHang) < 1e-3 && ball < heads - 6)) bad.push(`${moment} ball`);
      }
      const arena = new Set(B.arenaView.root.children);
      for (const m of tpc._fades.keys()) if (arena.has(m)) faded.add(`${moment}: ${m.name}`);
    };
    f.go(34, hold); f.slot(kind, 40);
    if (kind === 'duet') { f.go(B.solo.wall.warnAt + 0.5, hold); look('duet Warning'); }
    else { f.go(46, hold); look(`${kind} solo`); }
    f.go(80, () => { hold(); return B.exposed; }); f.go(f.song.beat + 1, hold); look(`${kind} bow`);
  }
  return ok(!bad.length && !faded.size && tpc.fightK > 0.99, { bad, faded: [...faded], k: +tpc.fightK.toFixed(2), ...out });
}
fight('the-fight-view-shows-each-dj-on-the-floor-head-to-feet', {
  about: 'In the Encore\'s own fight view (look.css --encore-camera-*), with the jelly 0.42 m out from the stage facing it, each DJ on the floor is on screen head to feet, below the boss bar: silver in his solo and bow, gold in his, and both in the duet\'s Warning and bow, with the disco ball (down for good in set 3) hanging clear above both their heads. The view stands back past the arena\'s invisible fence and nothing in the arena fades (a faded fence used to take the floor tiles and records with it).',
  setup() {},
  play: djsInFrame,
});
story('phone/encore-fight-view-shows-each-dj-on-the-floor-head-to-feet', {
  about: 'On a phone (its own fight view values, look.css --encore-camera-*-phone), with the jelly 0.42 m out from the stage, each DJ on the floor is on screen head to feet below the boss bar: silver\'s solo and bow, gold\'s, and the duet\'s Warning and bow, the disco ball hanging clear above their heads; nothing in the arena fades.',
  phone: true, act: 4, scene: 2,
  setup() {},
  play: djsInFrame,
});

// ---- the fight as a story: stage moments, the crowd, the muffled song, the showstopper
// title cards seen from now on ([{ title, sub, beat }]) and a function that stops listening
function cards(B) {
  const seen = [], off = bus.on('title_card', (c) => seen.push({ ...c, beat: B.beat }));
  return { seen, off };
}
fight('each-stage-opens-on-its-beat-with-a-card-and-a-blackout', {
  about: 'The fight opens on a SOUND CHECK card (not the intro toast). Each new stage plays its moment on the next whole beat, with no pause in play: its title card (SET 1 as the force field drops, SET 2 at 75%, LAST SONG at 25%), the idle floor dark for that beat, then lit faintly in the new stage\'s colour (look.css --encore-stage-*), and the arena\'s own lights leaning to it. No light is added.',
  setup() {},
  play() {
    const scene = G().APT.scene, lights = () => { let n = 0; scene.traverse((o) => { if (o.isLight) n++; }); return n; };
    const B = encoreFight({ guard: true, hurt: false }), C = cards(B), lit0 = lights();
    let beat = 10;
    stub(B, 'song', { beat: () => beat, quiet: () => false, drop: () => false });
    const go = (to, each) => { while (beat < to) { beat += 128 / 3600; step(1); each?.(); } };
    try {
      go(12);
      const toast = document.querySelector('#hud .toast').textContent, opening = C.seen[0]?.title === 'SOUND CHECK' && !/takes the stage/.test(toast) && !B.floor.base?.getHex();
      B.guardT = 0.01; go(20);
      const set1 = C.seen.find((c) => c.title === 'SET 1'), base1 = B.floor.base?.getHex();
      B.hp = B.maxHp * 0.7;
      const at = Math.ceil(B.beat), fill = B.arenaView.root.children.find((o) => o.isHemisphereLight), was = fill.color.getHex();
      let dark = true, before = null, lit = null;
      go(at + 2.2, () => { if (beat < at - 0.1) before = B.floor.base?.getHex(); if (beat > at + 0.3 && beat < at + 0.8 && B.floor.base) dark = false; if (beat > at + 1.3) lit ??= B.floor.base?.getHex(); });
      const set2 = C.seen.find((c) => c.title === 'SET 2'), want = new THREE.Color(LOOK.list('encore-stage-set2')[0]).multiplyScalar(+LOOK.list('encore-stage-set2')[1]).getHex();
      const leaned = fill.color.getHex() !== was;
      B.hp = B.maxHp * 0.2; B.broken = true; go(B.beat + 3);
      const last = C.seen.find((c) => c.title === 'LAST SONG');
      const onBeat = [set1, set2, last].every((c) => c && Math.abs(c.beat - Math.round(c.beat)) < 0.06);
      return ok(opening && !!set1 && base1 > 0 && (before === null || before === base1) && dark && lit === want && set2 && Math.abs(set2.beat - at) < 0.06 && leaned && !!last && onBeat && lights() === lit0,
        { opening, toast, cards: C.seen.map((c) => [c.title, +c.beat.toFixed(2)]), base1, before, dark, lit, want, at, leaned, lights: [lit0, lights()] });
    } finally { C.off(); }
  },
});
fight('the-crowd-changes-sides-at-the-short-out', {
  about: 'Until the short-out the crowd is on the DJs\' side: it cheers when an Encore attack hits the jelly, and four dodged waves get nothing. After it, it is on the jelly\'s: a hit on the jelly gets no cheer, four floor waves dodged in a row do (a hit starts the count again), and so does a hit on an exposed bow. In the last song it claps on beats 2 and 4 of each bar, never off the beat. Sound only.',
  setup() {},
  play() {
    const B = encoreFight({ hurt: false }), heard = { crowdCheer: [], crowdClap: [] };
    for (const k of Object.keys(heard)) stub(sfx, k, (...a) => heard[k].push([B.beat, ...a]));
    stub(B.floor, 'cast', () => null); stub(B.lasers, 'cast', () => null); stub(B, 'slot', () => {});
    const n = () => heard.crowdCheer.length, wave = (hit) => B.waveDone({ hit });
    B.hurtPlayer(1); const djsSide = n() === 1;
    for (let i = 0; i < 4; i++) wave(false); const noDodge = n() === 1;
    B.broken = true;
    B.hurtPlayer(1); const noHit = n() === 1;
    wave(false); wave(false); wave(true); wave(false); wave(false); wave(false); const reset = n() === 1;
    wave(false); const four = n() === 2;
    Object.defineProperty(B, 'exposed', { value: true, configurable: true }); B.damage(1); const bow = n() === 3;
    delete B.exposed;
    let beat = 40;
    stub(B, 'song', { beat: () => beat, quiet: () => false, drop: () => false });
    B.hp = B.maxHp * 0.2; step(2);
    for (let i = 0; i < 60 * 4; i++) { beat += 128 / 3600; step(1); }
    const claps = heard.crowdClap.map(([b]) => b), onTheBackbeat = claps.length >= 3 && claps.every((b) => Math.floor(b) % 2 === 1 && b - Math.floor(b) < 0.25);
    return ok(djsSide && noDodge && noHit && reset && four && bow && onTheBackbeat, { djsSide, noDodge, noHit, reset, four, bow, claps: claps.map((b) => +b.toFixed(2)) });
  },
});
fight('its-song-is-muffled-behind-its-force-field', {
  about: 'Behind its opening force field the Encore\'s song is muffled (the music asks the recording for muffle 1), more while it shorts out, and opens up (0) as the field shatters. The recording\'s low-pass glides there, so it sweeps open; it is still only the recording, at its own tempo.',
  setup() {},
  async play() {
    const B = encoreFight({ guard: true, hurt: false }), { run } = G();
    step(2);
    const behind = run.musicState().muffle;
    B.guardT = 0.01; step(3);
    const open = run.musicState().muffle;
    B.damage(B.hp - B.maxHp * 0.45); step(2);
    const shorting = run.musicState().muffle;
    const oc = new OfflineAudioContext(1, 4800, 48000), T = new SongTrack(oc, oc.destination, TRACKS.encore);
    T.muffle(1); const was = T.muffled; T.muffle(0);
    return ok(behind === 1 && open === 0 && shorting > 1 && !!T.lp && was === 1 && T.muffled === 0, { behind, open, shorting, lp: !!T.lp, was });
  },
});
fight('a-clean-solo-is-a-showstopper', {
  about: 'A solo with no hit on the jelly is a showstopper: on the bow\'s beat a SHOWSTOPPER card, the crowd\'s big cheer (twice the size), and the soloist\'s spotlight swings off him onto the jelly over a beat. A solo that hit the jelly gets none of it.',
  setup() {},
  play() {
    const out = {};
    for (const hurt of [false, true]) {
      const { B, go, slot } = soloFight(), C = cards(B), cheers = [];
      stub(sfx, 'crowdCheer', (k) => cheers.push(k));
      stub(B, 'hurtPlayer', () => {});
      try {
        go(34); slot('silver', 40);
        go(42); if (hurt) bus.emit('damage_taken', { targetId: PLAYER, amount: 4, source: 'boss' });
        go(B.solo.bowAt ?? B.solo.end); go(B.beat + 1.5);
        const spot = B.spots.silver.position, jelly = B.arenaView.root.worldToLocal(G().player.position.clone()), dj = B.arenaView.root.worldToLocal(B.arenaView.boss.rigs.silver.body.getWorldPosition(V(0, 0, 0)));
        out[hurt ? 'hurt' : 'clean'] = { card: C.seen.some((c) => c.title === 'SHOWSTOPPER'), cheers, onJelly: Math.hypot(spot.x - jelly.x, spot.z - jelly.z) < 0.02, offDj: Math.hypot(spot.x - dj.x, spot.z - dj.z) > 0.02 };
      } finally { C.off(); }
    }
    const { clean, hurt } = out;
    return ok(clean.card && clean.cheers[0] === 2 && clean.onJelly && clean.offDj && !hurt.card && !hurt.cheers.length && !hurt.onJelly, out);
  },
});

// ---- what the Encore remembers (encore-memory.js): marquee callouts from the run and past wins
const memStore = (init = {}) => { const d = { ...init }; return { getItem: (k) => d[k] ?? null, setItem: (k, v) => { d[k] = String(v); } }; };
story('encore/its-callouts-remember-the-run-and-past-wins', {
  about: 'The Encore\'s two marquee callouts (bosses.kdl `lines`, 3 to 6 words, never words from the DJs) come from this run and the save: a first fight opens on a first-time line or the jelly type\'s name, but a returning player\'s (a saved best score, maybe from wins before it remembered) on the type\'s name or the night, never a first-time line; a returning one on its win number ("ENCORE #3") or the type, and the first bow on this type\'s best or last time ("1:32") or the night. A win is remembered (wins, each type\'s last and best time, the fastest kept on a cloud merge), and a line shown last fight is not picked again while another can be.',
  setup() {},
  play() {
    const L = CONTENT.bosses.encore.lines, lcg = (seed) => () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
    const first = callouts(L, { type: 'fire', typeName: 'Fire Jelly', m: {}, random: lcg(3) });
    const firstOk = [...L.first, ...L.type.map((t) => t.replace('{type}', 'FIRE JELLY'))].includes(first[0]) && L.any.includes(first[1]);
    const vets = [1, 2, 3, 4, 5, 6].flatMap((s) => [callouts(L, { type: 'fire', typeName: 'Fire Jelly', m: {}, veteran: true, random: lcg(s) })[0], callouts(L, { type: 'x', m: {}, veteran: true, random: lcg(s) })[0]]);
    const veteranOk = vets.every((o) => o && !L.first.includes(o)) && vets.some((o) => /FIRE JELLY/.test(o)) && vets.some((o) => L.any.includes(o));
    const S = memStore();
    rememberWin('fire', 100, S); rememberWin('fire', 92.4, S); const m = rememberWin('fire', 130, S);
    const remembered = m.wins === 3 && m.types.fire.best === 92 && m.types.fire.last === 130 && m.types.fire.wins === 3;
    const seen = new Set(), opens = new Set();
    for (let s = 1; s < 40; s++) { const [o, b] = callouts(L, { type: 'fire', typeName: 'Fire Jelly', m, random: lcg(s) }); opens.add(o); seen.add(b); }
    const back = [...opens].every((o) => /ENCORE #4|FIRE JELLY/.test(o)) && [...opens].some((o) => /#4/.test(o));
    const times = [...seen].some((b) => /1:32/.test(b)) && [...seen].some((b) => /2:10/.test(b)) && [...seen].every((b) => !/[{}]/.test(b));
    const said = callouts(L, { type: 'fire', typeName: 'Fire Jelly', m: { ...m, said: [...opens] }, random: lcg(5) });
    const fresh = !opens.has(said[0]) || opens.size >= L.again.length + L.type.length;
    const words = [...opens, ...seen].every((l) => { const n = l.split(/\s+/).filter((w) => w !== '·').length; return n >= 3 && n <= 6 && l === l.toUpperCase(); });
    const merged = JSON.parse(mergeSaves({ [ENCORE_KEY]: JSON.stringify({ wins: 2, types: { fire: { best: 120, wins: 2 } } }) }, { [ENCORE_KEY]: JSON.stringify({ wins: 5, types: { fire: { best: 80, wins: 1 } } }) })[ENCORE_KEY]);
    const cloud = merged.wins === 5 && merged.types.fire.best === 80 && merged.types.fire.wins === 2;
    return ok(firstOk && veteranOk && remembered && back && times && fresh && words && cloud, { first, firstOk, vets, veteranOk, remembered, opens: [...opens], bows: [...seen], said, fresh, words, cloud });
  },
});
story('encore/ticket-stubs-keep-each-types-fastest-win', {
  about: 'Beating the Encore keeps a Ticket stub for that jelly type: its fastest win\'s day (the player\'s own date), time and Depth; an Easy mode win keeps none, as it posts no score (a slower win doesn\'t replace it, a faster one does), a Gold Stub for good once a win got through every solo without a hit; a cloud merge keeps the faster stub and the gold. Trophies shows a Ticket stubs button only once there is one, and its plain page has a slot for every jelly type, filled ones showing the day, time and Depth, a Gold Stub in gold.',
  setup() {},
  play() {
    const S = memStore();
    rememberWin('fire', 120, S, { depth: 3, day: '2026-12-10' }); rememberWin('fire', 150, S, { gold: true, day: '2026-12-11' }); rememberWin('fire', 95, S, { depth: 1, day: '2026-12-12' });
    rememberWin('normal', 200, S, { day: '2026-12-01' });
    const easyWin = rememberWin('wind', 60, S, { gold: true, easy: true, day: '2026-12-02' }).types.wind;   // (Easy mode: counted, no stub)
    const L = memStore(); rememberWin('fire', 50, L); const local = L.getItem(ENCORE_KEY).includes(`"day":"${new Date().toLocaleDateString('en-CA')}"`);
    const st = ticketStubs(S), kept = st.fire.secs === 95 && st.fire.day === '2026-12-12' && st.fire.depth === 1 && st.fire.gold && st.normal.secs === 200 && !st.normal.gold && !st.wind && easyWin.wins === 1 && !easyWin.gold && local;
    const merged = JSON.parse(mergeSaves({ [ENCORE_KEY]: JSON.stringify({ types: { fire: { stub: { day: 'a', secs: 90, depth: 0 } } } }) }, { [ENCORE_KEY]: JSON.stringify({ types: { fire: { stub: { day: 'b', secs: 80, depth: 2 }, gold: true } } }) })[ENCORE_KEY]);
    const cloud = merged.types.fire.stub.secs === 80 && merged.types.fire.gold === true;
    const { run } = G(), btn = document.querySelector('[data-act="stubs"]'), menu = document.querySelector('[data-act="trophies"]'), shut = () => document.querySelector('.menu-trophies [data-act="sheet-close"]').click();
    const was = localStorage.getItem(ENCORE_KEY);
    try {
      localStorage.removeItem(ENCORE_KEY); menu.click(); const none = btn.hidden; shut();
      localStorage.setItem(ENCORE_KEY, S.getItem(ENCORE_KEY)); menu.click(); const some = !btn.hidden; shut();
      run.showStubs(() => {});
      const cards = [...document.querySelectorAll('.jf-stubs article')], fire = cards.find((c) => c.classList.contains('gold'));
      const page = { cards: cards.length, won: cards.filter((c) => c.classList.contains('won')).length, fire: fire?.textContent.replace(/\s+/g, ' ').trim(), sub: document.querySelector('.jf-stubs .sub')?.textContent };
      run.ui.close();
      const shown = page.cards === Object.keys(CONTENT.jellies).length && page.won === 2 && /2026-12-12 · 1:35 · Depth 1/.test(page.fire) && /Gold Stub/.test(page.fire) && /^2\/11 kept/.test(page.sub);
      return ok(kept && cloud && none && some && shown, { st, kept, easyWin, local, cloud, none, some, page });
    } finally { if (was == null) localStorage.removeItem(ENCORE_KEY); else localStorage.setItem(ENCORE_KEY, was); }
  },
});
fight('the-fight-opens-on-its-callout-and-the-first-bow-shows-the-next', {
  about: 'In the fight the opening title card carries the first marquee callout and the first solo\'s bow the second (on the Showstopper card when the solo was clean); a later bow carries none.',
  setup() {},
  play() {
    const { B, go, slot } = soloFight(), C = cards(B);
    stub(B, 'hurtPlayer', () => {});
    try {
      B.lastStage = null; go(4);
      const opening = C.seen.find((c) => c.marquee)?.marquee;
      go(34); slot('silver', 40); go(62);
      const bow = C.seen.filter((c) => c.marquee).map((c) => c.marquee);
      go(74); slot('gold', 80); go(104);
      const later = C.seen.filter((c) => c.marquee).length;
      return ok(!!opening && opening === B.callouts[0] && bow[1] === B.callouts[1] && later === 2, { opening, bow, later, callouts: B.callouts, cards: C.seen.map((c) => c.title) });
    } finally { C.off(); }
  },
});

// ---- the finish
fight('the-finish-a-beat-of-silence-then-the-crowd', {
  about: 'On the last hit the music cuts dead. One beat later the crowd roars (its biggest cheer), confetti falls over the floor (the booth\'s spark pool, in the confetti colours), and a spotlight swings from the booth onto the jelly over two beats; from then the crowd chants EN-CORE every 2 beats of the song\'s old tempo, on into the win screen.',
  setup() {},
  play() {
    const B = encoreFight({ hurt: false }), { run } = G(), b = 60 / BPM, heard = { crowdCheer: [], crowdChant: [] };
    for (const k of Object.keys(heard)) stub(sfx, k, (...a) => heard[k].push([B.falling?.t ?? B.after?.t, ...a]));
    step(5); B.damage(B.hp + 1);
    const cut = run.musicState().song === null || B.falling != null;
    step(Math.round(60 * (b * 0.8)));
    const silent = !heard.crowdCheer.length;
    B.spark(true); B.spark(true);   // the fall's explosions just before the roar: the confetti must not take their sparks
    const hot = B.sparks.list.filter((s) => !s.c && s.t < s.life);
    step(Math.round(60 * b * 0.4));
    const kept = hot.length >= 140 && hot.every((s) => !s.c);
    step(Math.round(60 * b * 2.6));
    const roar = heard.crowdCheer.length === 1 && heard.crowdCheer[0][1] === 3 && heard.crowdCheer[0][0] >= b - 0.02 && heard.crowdCheer[0][0] < b + 0.05;
    const confetti = B.sparks.list.filter((s) => s.c && s.t < s.life).length > 50;
    const spot = B.spots.silver, jelly = B.arenaView.root.worldToLocal(G().player.position.clone()), onJelly = spot.visible && Math.hypot(spot.position.x - jelly.x, spot.position.z - jelly.z) < 0.01;
    step(60 * 8);
    const t = heard.crowdChant.map(([at]) => at), chants = t.length >= 6 && t.every((x, k) => k === 0 || Math.abs(x - t[k - 1] - 2 * b) < 0.04) && B.dead;
    return ok(cut && silent && kept && roar && confetti && onJelly && chants, { cut, silent, kept, hot: hot.length, roar: heard.crowdCheer, confetti, onJelly, chants: t.map((x) => +x.toFixed(2)), dead: B.dead });
  },
});
fight('dawn-creeps-into-the-last-song', {
  about: 'In the last song the arena\'s own lights (no new light) lean further toward dawn\'s colour (look.css --encore-dawn) as the Encore\'s Health runs out: warmer at 2% than at 24%.',
  setup() {},
  play() {
    const B = encoreFight({ hurt: false }), fill = B.arenaView.root.children.find((o) => o.isHemisphereLight), dawn = new THREE.Color(LOOK.list('encore-dawn')[0]);
    stub(B.floor, 'cast', () => null); stub(B.lasers, 'cast', () => null); stub(B, 'slot', () => {});
    B.broken = true; B.hp = B.maxHp * 0.24; step(60 * 3);
    const near = (c) => Math.hypot(c.r - dawn.r, c.g - dawn.g, c.b - dawn.b), early = near(fill.color);
    B.hp = B.maxHp * 0.02; step(10);
    const late = near(fill.color);
    return ok(B.look === 'last' && late < early - 0.05, { look: B.look, early: +early.toFixed(3), late: +late.toFixed(3) });
  },
});
fight('the-win-screen-has-the-encores-fight-line', {
  about: 'Beating the Encore puts its fight line on the win screen: the fight\'s time, then "new best!" or this jelly type\'s best time, and how many solos were got through without a hit (no line about solos when none were played).',
  setup() {},
  play() {
    const B = encoreFight({ hurt: false }), had = localStorage.getItem(ENCORE_KEY);
    try {
      localStorage.setItem(ENCORE_KEY, JSON.stringify({ wins: 1, types: { [B.jelly]: { best: 80, last: 80, wins: 1 } } }));
      B.solosDone = 3; B.solosClean = 2;
      const slower = B.fightLine(95), faster = B.fightLine(70);
      B.solosDone = 0; B.solosClean = 0;
      const none = B.fightLine(70);
      const good = /^1:35 .*best with .* 1:20.*2 of 3 solos without a hit/.test(slower) && /^1:10 .*new best!.*2 of 3/.test(faster) && !/solos/.test(none);
      return ok(good, { slower, faster, none, jelly: B.jelly });
    } finally { if (had == null) localStorage.removeItem(ENCORE_KEY); else localStorage.setItem(ENCORE_KEY, had); }
  },
});
