// Sound effects use Web Audio synthesis plus recorded takes by role in sound packs (sample(), docs/agents/sound.md).
// Most sounds are a few oscillators
// or a burst of filtered noise with a quick envelope, with a little random pitch so repeats
// don't sound robotic. Browsers only allow audio after a tap or click: main.js calls unlock()
// from the Play button.
let ctx = null, master = null, sfxBus = null, noiseBuf = null, deep = null;   // deep: a lowpass in the master chain (deepen)
const last = {};                 // throttle: the last time each sound played
let muted = false;
let soundLevel = 1, musicLevel = 1, musicBus = null;   // the Settings levels (LEVELS): 1 is Full
let at = null;                   // previews (tools/music.mjs): a fixed time to play sounds at, on an offline context
// Recorded sounds by role, in packs (docs/agents/sound.md): assets/audio/packs.json lists each pack's
// MP3 (built by tools/sounds.mjs), what it loads for (its `for` tags: 'unlock', 'act N', 'jelly <type>')
// and each role's takes, vol and mode. Nothing downloads before sound is on, or while it's muted; a
// pack may download early but decodes only while the audio context runs. Until a role's pack is in
// (or if it fails) its synthesized sound plays. The run says what it wants at its start (wantPacks).
const ROLES = {};                // role -> { vol, mode, takes: [{ buf, start, length, peak }], pack }
const recent = {};               // role -> the takes it played last, newest first (takeOf)
const VOICES = 10, URGENT = 2;    // recorded voices at once; the last 2 only for hostile build-ups and hits on the jelly
const sounding = new Set();     // the recorded voices playing now, oldest first: { src, g, role, tier, level, fades } (tier: -1 yields, 0 soft, 1 ordinary, 2 urgent; fades: when it starts to die away by itself)
export const EASE = 0.06;       // seconds a voice takes to fade when another takes its place: at 10 ms it was heard as a cut
// A recording's own dice (which take, how much it varies) never use Math.random: a pack arrives at an unpredictable moment,
// and a story's seeded rolls must not depend on it.
let seed = 0x2f6e2b1;
const rng = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const live = {};                 // recorded takes sounding now, by role (sample's `max`)
let taken = null;                // the take sample() last started ({ src, g, t, end }): fireLaunch makes its stop from it
const CHIME_RATE = 0.886;   // the recorded clock bell's speed that puts its strongest partial (885 Hz) on the synthesized chime's second partial (392 Hz x 2): the recording is not a clean note, so this was measured, not heard
const MOVING = { soft: true, max: 2, yields: true };   // an Elite's steps and wingbeats: they cut nothing off, and are left out when no voice is free (sample)
const EVERYDAY = { soft: true, max: 2 };   // the sounds that come in swarms (blow, pop, hit, kill): at most 2 at once each, and never the last 2 ordinary voices
// Source masters at 24 kHz stay at that rate in memory. Web Audio resamples on output.
let nativeDecoder, standardDecoder;
let manifest = null;
const wanted = new Set(['unlock']), packLoading = {};
const audioFetch = (url) => fetch(url).then((r) => { if (!r.ok) throw new Error(`${url}: ${r.status}`); return r; });
const running = () => new Promise((ok) => {
  if (ctx.state === 'running') return ok();
  const on = () => { if (ctx.state === 'running') { ctx.removeEventListener('statechange', on); ok(); } };
  ctx.addEventListener('statechange', on);
});
const packList = () => (manifest ||= audioFetch('/assets/audio/packs.json').then((r) => r.json()).catch((error) => {
  manifest = null; console.warn('Sound packs unavailable; using synthesized sounds.', error); return {};
}));
const loose = new Set();         // packs asked for by name (loadPack: stories, sounds.html) until the next wantPacks
// Menu previews use Act 1. Exactly one act owns the pitched reward roles at a time.
let palette = 'palette-1';
const isWanted = (name, P) => name.startsWith('palette-') ? name === palette : loose.has(name) || P.for.some((t) => wanted.has(t));
// the packs for these tags (and 'unlock') from now on (a run's start: 'act N', 'jelly <type>'); others are let go
export function wantPacks(...tags) {
  palette = 'palette-' + (tags.find(t => /^act [1-4]$/.test(t))?.slice(4) || '1');
  wanted.clear(); wanted.add('unlock'); tags.forEach((t) => wanted.add(t)); loose.clear();
  if (soundX.room && ctx) roomNow();   // ?room=1: the act's room is made at the run's start, not on its first hit
  return loadWanted();
}
function loadWanted() {
  if (!ctx || isMuted() || at !== null) return Promise.resolve(false);
  return packList().then((packs) => {
    for (const [role, r] of Object.entries(ROLES)) if (!packs[r.pack] || !isWanted(r.pack, packs[r.pack])) delete ROLES[role];
    for (const name in packLoading) if (!packs[name] || !isWanted(name, packs[name])) delete packLoading[name];
    return Promise.all(Object.keys(packs).filter((n) => isWanted(n, packs[n])).map(fetchPack));
  }).then((done) => done.every(Boolean));
}
// one pack by name, whatever the run wants: true once its roles play recorded, false if it can't (or sound is off)
export function loadPack(name) {
  if (name.startsWith('palette-') || name.startsWith('threats-')) return wantPacks('act ' + name.slice(8));
  loose.add(name);
  return fetchPack(name);
}
function fetchPack(name) {
  if (!ctx || isMuted() || at !== null) return Promise.resolve(false);
  const job = packLoading[name] ||= packList().then(async (packs) => {
    const P = packs[name];
    if (!P) throw new Error(`no sound pack ${name}`);
    const bytes = await (await audioFetch(`/assets/audio/${P.file}`)).arrayBuffer();
    await running();                                   // decoding on a suspended context can stall (PR #281)
    let decoder = ctx;
    if (P.native24) decoder = nativeDecoder ||= new OfflineAudioContext(1, 1, 24000);
    else if (ctx.sampleRate > 48000) decoder = standardDecoder ||= new OfflineAudioContext(1, 1, 48000);
    const buf = await decoder.decodeAudioData(bytes);
    if (packLoading[name] !== job) return false;       // let go while it loaded
    for (const [role, r] of Object.entries(P.roles)) ROLES[role] = { vol: r.vol, mode: r.mode, pack: name, takes: r.takes.map((t) => heard(buf, { buf, ...t, start: onset(buf, t) })) };
    return true;
  }).catch((error) => {
    if (packLoading[name] === job) delete packLoading[name];
    console.warn(`Sound pack ${name} unavailable; using synthesized sounds.`, error);
    return false;
  });
  return job;
}
// where a take really starts in the decoded pack: a decoder may shift it (Safari can ignore MP3's
// gapless header), so look 50 ms either side of the listed start for its onset, as tools/sounds.mjs found it
function onset(buf, { start, length }) {
  const d = buf.getChannelData(0), R = buf.sampleRate, from = Math.max(0, Math.round((start - 0.05) * R));
  const to = Math.min(d.length, Math.round((start + length) * R)), near = Math.min(d.length, Math.round((start + 0.05) * R) + Math.round(0.002 * R));
  let top = 0;
  for (let i = from; i < to; i++) top = Math.max(top, Math.abs(d[i]));
  for (let i = from; i < near; i++) if (Math.abs(d[i]) >= top * 0.1) return Math.max(0, i / R - 0.002);
  return start;
}
// A take holds its voice only while it can be heard: its length ends where it falls below -60 dB of its
// peak (the listed length runs on through the builder's fade into the 300 ms gap)
function heard(buf, take) {
  const d = buf.getChannelData(0), R = buf.sampleRate, from = Math.round(take.start * R), to = Math.min(d.length, Math.round((take.start + take.length) * R));
  let top = 0, end = to - 1;
  for (let i = from; i < to; i++) top = Math.max(top, Math.abs(d[i]));
  while (end > from && Math.abs(d[end]) < top * 0.001) end--;
  return { ...take, length: Math.min(take.length, Math.max(0.01, (end + 1) / R - take.start)) };
}
// Stop every recorded take now and free all its voices (stories/kit.js fresh: each story starts with
// every voice free, whatever the one before it left ringing; a suspended page never ends them itself)
export function freeVoices() {
  for (const { src } of sounding) { src.onended = null; try { src.stop(); } catch {} src.disconnect(); }
  sounding.clear();
  for (const k in live) live[k] = 0;
}
// the voice a capped sound takes over: its own role's oldest, else the oldest of the quietest tier at or below
// its own (a soft sound takes only a soft one's, and nothing takes an urgent one's)
function oldestVoice(role, tier) {
  let pick = null;
  for (const v of sounding) {
    if (v.role === role) return v;
    if (v.tier <= tier && (!pick || v.tier < pick.tier)) pick = v;
  }
  return pick;
}
// let a voice go early, fading out over EASE from `t` (when the sound taking its place starts). One already on its way out (from `fades`) is left to finish that
function release(v, t) {
  sounding.delete(v); live[v.role]--;
  if (t >= v.fades) return;
  holdAt(v.g.gain, t); v.g.gain.setValueAtTime(v.level, t); v.g.gain.linearRampToValueAtTime(0, t + EASE);
  v.src.stop(t + EASE + 0.002);
}
// which take a role plays next: any at random but the last 2 it played (the last 1 of 2 takes)
function takeOf(role, n) {
  const last = recent[role] ||= [], avoid = last.slice(0, Math.min(2, n - 1)).sort((a, b) => a - b);
  let i = Math.floor(rng() * (n - avoid.length));
  for (const j of avoid) if (i >= j) i++;
  last.unshift(i); last.length = Math.min(last.length, 2);
  return i;
}
// one take of a role, for a sound that plays it through its own nodes, layered with others (farbell-sound.js): null until its pack is in
export const takeFrom = (role) => { const r = ROLES[role]; return r ? { ...r.takes[takeOf(role, r.takes.length)], vol: r.vol } : null; };
// The jelly's attack recordings (its own packs, lightning's and the shared hits and kills in core) vary on every play:
// pitch within ±60 cents, level 0 to -3 dB (divided by that level's mean in energy, so the average loudness stays), and a
// role repeated within 150 ms plays 2.5 dB quieter each time, down to -9 dB, until 150 ms pass without it ("first hit loud").
const attacking = (pack) => pack === 'core' || pack.startsWith('jelly-');
const CENTS = 60, DIP = 3, REPEAT = 0.15, STEP = 2.5, FLOOR = 9;
const DIP_MEAN = Math.sqrt((1 - 10 ** (-DIP / 10)) / (DIP / 10 * Math.LN10));   // the mean of (0 to -3 dB) in energy: about -1.4 dB
const burst = {};               // role -> { at, n }: when it last played and how many quick repeats it is into
const dice = { rate: 1, gain: 1 };
function vary(role, t, again = true) {
  const B = burst[role] ||= { at: -9, n: 0 }, near = Math.abs(t - B.at) < REPEAT;
  if (!near || again) { B.n = near ? B.n + 1 : 0; B.at = Math.max(B.at, t); }
  dice.rate = 2 ** ((rng() * 2 - 1) * CENTS / 1200);
  dice.gain = 10 ** ((-rng() * DIP - Math.min(FLOOR, B.n * STEP)) / 20) / DIP_MEAN;
  return dice;
}
// Where a hit, a kill or an Element's hit comes from (heardAt): the bug's side of the screen (pan up to ±0.5), and one
// past FAR m from the camera (listenFrom, main.js) up to 3 dB softer and darker by FAR_OUT. At the jelly's scale (its
// bubbles reach 30 cm, the camera sits 77 cm behind it) nearly every hit is near; a Treasure's or a little jelly's can be far.
let listener = null, place = null, side = 0, far = 0;
const SIDE = 0.5, FAR = 1.5, FAR_OUT = 3;
export const listenFrom = (camera) => { listener = camera; };
export function heardAt(pos, play) { const was = place; place = pos; try { return play(); } finally { place = was; } }
function where(pos) {
  const e = listener.matrixWorldInverse.elements, { x: px, y: py, z: pz } = pos;
  const x = e[0] * px + e[4] * py + e[8] * pz + e[12], y = e[1] * px + e[5] * py + e[9] * pz + e[13], z = e[2] * px + e[6] * py + e[10] * pz + e[14];
  const across = z < 0 ? x / (-z * Math.tan(listener.fov * Math.PI / 360) * listener.aspect) : Math.sign(x);   // -1 the screen's left edge, 1 its right; behind the camera, its side
  side = Math.max(-1, Math.min(1, across)) * SIDE;
  far = Math.max(0, Math.min(1, (Math.hypot(x, y, z) - FAR) / (FAR_OUT - FAR)));
}
// Play the next take of `role` (rate: its speed and pitch, vol: times the role's own loudness).
// peakAt: an audio-clock time its peak should land on (a hit lined up with what it hits), else now.
// urgent: a hostile build-up or a hit on the jelly, which may use the last 2 voices.
// steady: no random speed or level (a tuned sound, like the clock's bell, that has to stay in tune with a note beside it).
// soft: an everyday sound that leaves the last 2 ordinary voices to the rarer ones; max: at most this many takes of the role at once.
// again: false for the later part of one event (a chain's arcs), which takes the event's level instead of counting as a repeat.
// A capped 'replace' sound that isn't urgent never goes silent: it takes over the oldest voice it may (oldestVoice), so the newest hit is heard.
// yields (with soft): the small sounds of moving about (MOVING: a step, a wingbeat, a swim stroke), many a second. They wait for a free voice, let what is
// sounding finish, and are the first to be taken over (so are a Boss's long breaths and moans: a hit of the jelly's takes their voice). Never for a hit, an attack or its Warning: a skipped one is silent.
// secs: the time it should fill: its speed bends to fit (0.85 to 1.2 times), and what still runs over fades out by then (use with steady).
// Returns true when the caller should skip its synthesized sound: a 'replace' role that is loaded
// unless an urgent cue needs synthesis because all voices are busy.
export function sample(role, { rate = 1, vol = 1, peakAt = null, urgent = false, soft = false, yields = false, max = 0, steady = false, index = null, delay = 0, pan = 0, ticks = null, again = true, secs = 0 } = {}) {
  const r = ROLES[role];
  if (!r || !ready()) return false;
  if (ticks) return playTicks(r, ticks);
  const skip = r.mode === 'replace', tier = urgent ? 2 : yields ? -1 : soft ? 0 : 1, steal = skip && !urgent && !yields;
  if (max && (live[role] ?? 0) >= max) { if (!steal) return skip; release(oldestVoice(role, tier), now() + delay); }
  if (sounding.size >= VOICES - (urgent ? 0 : URGENT) - (soft ? 2 : 0)) {
    const v = steal && oldestVoice(role, tier);
    if (!v) return skip && !(urgent && (r.pack === 'world' || r.pack.startsWith('threats-')));
    release(v, now() + delay);
  }
  const list = r.takes, take = list[index ?? takeOf(role, list.length)], varied = !steady && attacking(r.pack), v = varied ? vary(role, now() + delay, again) : null;
  if (secs) rate *= Math.max(0.85, Math.min(1.2, take.length / secs));
  const src = ctx.createBufferSource(), g = ctx.createGain(), speed = rate * pitch() * (v ? v.rate : steady || r.pack === 'world' || r.pack.startsWith('threats-') || r.pack === 'rewards' || r.pack.startsWith('palette-') ? 1 : 1 + (rng() - 0.5) * 0.08);
  let t = now() + delay, from = take.start, len = take.length, cut = false, away = 0, spread = 1;
  // a mono take sent through a panner splits its power between the sides (3 dB under the same take played to both): made up here
  if (place && listener && !pan) { where(place); pan = Math.abs(side) >= 0.05 ? side : 0; away = far; if (pan) spread = Math.SQRT2; }
  if (peakAt !== null) {
    t = peakAt - take.peak / speed;
    if (t < now()) { const late = Math.min(len, (now() - t) * speed); from += late; len -= late; t = now(); cut = true; }
  }
  const over = secs > 0 && len > secs * speed;
  if (over) len = secs * speed;
  src.buffer = take.buf; src.playbackRate.value = speed;
  const level = vol * r.vol * loud * (v ? v.gain : 1) * (1 - 0.29 * away) * spread;   // far: up to -3 dB
  if (cut) { g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(level, t + 0.004); }   // joined part-way through: fade in, so it doesn't start with a click
  else g.gain.value = level;
  if (over) { g.gain.setValueAtTime(level, t + secs * 0.85); g.gain.linearRampToValueAtTime(0, t + secs); }
  const output = urgent ? sfxBus : role === 'xp-pickup' || role === 'xp-big' ? xpBed : backing;
  src.connect(g);
  if (wet) g.connect(wet.rec);   // ?room=1: hits and kills also feed the room (inRoom)
  let tail = g;
  if (away > 0 && ctx.createIIRFilter) {   // far: darker, a one-pole lowpass from 12 kHz down to 3 kHz
    const a = Math.exp(-2 * Math.PI * 12000 * 0.25 ** away / ctx.sampleRate);
    tail = tail.connect(ctx.createIIRFilter([1 - a], [1, -a]));
  }
  if (pan && ctx.createStereoPanner) {
    const stereo = ctx.createStereoPanner(); stereo.pan.value = pan;
    tail = tail.connect(stereo);
  }
  tail.connect(output);
  src.start(t, from, len);
  const voice = { src, g, role, tier, level, fades: over ? t + secs * 0.85 : Infinity };
  taken = { src, g, t, end: t + len / speed, voice };
  live[role] = (live[role] ?? 0) + 1; sounding.add(voice);
  src.onended = () => { if (sounding.delete(voice)) live[role]--; src.disconnect(); g.disconnect(); if (tail !== g) tail.disconnect(); };
  cues?.push({ cue: role, frame: cueFrame(), recorded: true, pack: r.pack, take: list.indexOf(take) });
  return skip;
}

// The cue log: while on, every sfx call and every recorded take played is noted with the frame it
// came on (stories: which cue played on which frame). cueLog(() => frame) starts a fresh log and
// returns it; cueLog(null) stops.
let cues = null, cueFrame = () => 0;
const plain = {};               // the sfx methods as they were before the log wrapped them
export function cueLog(frame) {
  cues = frame ? [] : null;
  if (frame) cueFrame = frame;
  for (const [name, fn] of Object.entries(sfx)) {   // wrapped only while logging, so a call costs nothing extra otherwise
    if (typeof fn !== 'function') continue;
    if (frame && !plain[name]) { plain[name] = fn; sfx[name] = function (...args) { cues?.push({ cue: name, frame: cueFrame() }); return fn.apply(this, args); }; }
    else if (!frame && plain[name]) { sfx[name] = plain[name]; delete plain[name]; }
  }
  return cues;
}

// The fireball's flight take (sample's `stop`): a stop that fades it out over `fade` s, after a point-blank hit's short
// ignition (at least 0.1 s of it); pause and reset cut it at once (immediate).
const flights = new Set();      // the flight takes still sounding: stopFire cuts them all
function flightStop({ src, g, t, end, voice }) {
  for (const v of flights) if (v.end <= now()) flights.delete(v);
  let stopped = false;
  const stop = (immediate = false, fade = 0.045) => {
    if (stopped && !immediate) return;
    stopped = true;
    const at = Math.max(t + (immediate ? 0 : Math.min(0.1, end - t)), now()), until = Math.min(end, at + fade + 0.005);
    if (until <= now()) return;
    holdAt(g.gain, Math.max(t, until - fade - 0.005));
    g.gain.linearRampToValueAtTime(0, until - 0.005); voice.fades = Math.max(t, until - fade - 0.005);
    try { src.stop(until); } catch {}
  };
  flights.add({ stop, end });
  return stop;
}

// every sound effect plays through this bus into master (which the music shares), so the effects can
// sit lower than the music without touching it
export const SFX_LEVEL = 0.56;   // was 0.8: effects 30% quieter by default (Dec 22); the Sound pick still scales them
// Sound and Music levels (Settings): the Sound pick sets the master (effects, ambience and, through it, music);
// the Music pick sets only the music's own bus. Off is 0.
export const LEVELS = { off: 0, low: 0.35, medium: 0.65, full: 1 };
const masterGain = () => (muted || soundLevel === 0 ? 0 : 0.55 * soundLevel);
export function setSoundLevel(name) { soundLevel = LEVELS[name] ?? 1; if (master) master.gain.value = masterGain(); if (soundLevel > 0 && ctx) loadWanted(); }
export function setMusicLevel(name) { musicLevel = LEVELS[name] ?? 1; if (musicBus) musicBus.gain.value = musicLevel; }
// Leave user volume settings alone. Only music and non-urgent recordings dip.
let backing, musicBed, xpBed, recoverAt = 0;
function newMusicBus(c) {
  recoverAt = 0; warnEnd = 0;
  backing = c.createGain();
  xpBed = c.createGain();
  const soft = c.createBiquadFilter(); soft.type = 'highshelf'; soft.frequency.value = 3600; soft.gain.value = -2;
  xpBed.connect(soft).connect(sfxBus);
  const bass = c.createBiquadFilter(); bass.type = 'lowshelf'; bass.frequency.value = 110; bass.gain.value = -2;
  const lift = c.createGain(); lift.gain.value = 2;   // recordings were voiced when backing reached sfxBus twice (straight and through the shelf): one path, the same level
  backing.connect(bass).connect(lift).connect(sfxBus);
  musicBed = c.createGain(); musicBed.connect(master);
  musicBus = c.createGain(); musicBus.gain.value = musicLevel;
  musicBus.connect(musicBed);
  return musicBus;
}
// Overlapping warnings extend one dip. A short hit cannot cancel a longer warning.
// A Boss Warning's wind-up sound dips the music bed (only the music, only a little): quick attack, short hold,
// slower release; a Warning that repeats inside the hold extends the one dip, never deepens it. main.js sets these from look.css.
export const warnDip = { level: 0.71, attack: 0.03, hold: 0.15, release: 0.32 };
let warnEnd = 0;
function warnRoom() {
  const g = musicBed.gain, t = now(), { level, attack, hold, release } = warnDip, holdEnd = Math.max(t + attack + hold, warnEnd);
  warnEnd = holdEnd;
  holdAt(g, t);
  g.linearRampToValueAtTime(level, t + attack);
  g.setValueAtTime(level, holdEnd);
  g.linearRampToValueAtTime(1, holdEnd + release);
}
// deep: how far down the music and the rest go (1: a Warning's dip; more: nearly out, for the Stillclaw's roar and hush)
export function makeRoom(duration = 0.3, deep = 1) {
  const t = now(), end = t + duration;
  if (end <= recoverAt) return;
  recoverAt = end;
  for (const [node, dip] of [[backing, 0.57], [xpBed, 0.5], [musicBed, 0.77]]) {
    const gain = node.gain, level = dip ** deep;
    holdAt(gain, t);
    gain.linearRampToValueAtTime(level, t + 0.009 * deep);
    gain.setValueAtTime(level, end - 0.194);
    gain.linearRampToValueAtTime(1, end);
  }
}
function newSfxBus(c) { const g = c.createGain(); g.gain.value = SFX_LEVEL; g.connect(master); return g; }

// Previews: play the sounds into another (offline) context, each at the time given by when(t)
export function preview(c, dest) {
  ctx = c;
  master = c.createGain();
  master.gain.value = masterGain();
  master.connect(dest);
  sfxBus = newSfxBus(c);
  newMusicBus(c);
  noiseBuf = c.createBuffer(1, c.sampleRate * 0.5, c.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  room = null;
  return { when: (t) => { at = t; for (const k in last) delete last[k]; } };
}
const now = () => (at ?? ctx.currentTime);
// Freeze a param's automation at `time` so a fade can start there. Firefox has no
// cancelAndHoldAtTime: drop the later events and, if `time` has already come, pin the current value.
export function holdAt(param, time) {
  if (param.cancelAndHoldAtTime) return param.cancelAndHoldAtTime(time);
  param.cancelScheduledValues(time);
  if (time <= ctx.currentTime) param.setValueAtTime(param.value, time);
}

// How far ahead the browser mixes sound, in seconds. At its smallest (about 10 ms, the default) a
// busy frame on the audio thread misses the speakers and crackles; 30 ms gives it three times the
// room, and a sound coming 20 ms later is too little to notice.
export const AUDIO_AHEAD = 0.03;
function newContext() {
  const AC = window.AudioContext || window.webkitAudioContext;
  try { return new AC({ latencyHint: AUDIO_AHEAD }); } catch { return new AC(); }   // an old Safari takes no options
}

export function unlock() {
  try {
    if (!ctx) {
      ctx = newContext();
      master = ctx.createGain();
      master.gain.value = masterGain();
      const comp = ctx.createDynamicsCompressor();     // keeps a big fight from clipping
      deep = ctx.createBiquadFilter();                  // wide open until something deepens the sound
      deep.type = 'lowpass'; deep.frequency.value = 20000; deep.Q.value = 0.9;
      master.connect(deep).connect(comp).connect(ctx.destination);
      sfxBus = newSfxBus(ctx);
      newMusicBus(ctx);
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 0.5, ctx.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      // the browser can stop sound mid-run (another app takes the speakers, headphones change, the computer
      // sleeps; Safari calls it 'interrupted'): the next tap, click or key turns it back on
      ctx.addEventListener('statechange', () => { if (ctx.state === 'suspended' || ctx.state === 'interrupted') unlockOnGesture(); });
    }
    if (ctx.state !== 'running' && ctx.state !== 'closed') ctx.resume().catch(() => {});
    loadWanted();
  } catch { /* no audio: the game still works */ }
}

// Turn sound on at the next tap, click or key, and keep listening until it's on. Every page arms it as it
// loads (main.js), since browsers hold sound until the page's first gesture. Browsers only let
// sound start on a pointerup, touchend, click or keydown, not on a finger's pointerdown.
const GESTURES = ['pointerup', 'touchend', 'click', 'keydown'];
let listening = false;
export function unlockOnGesture() {
  if (listening) return;
  listening = true;
  const done = () => { if (ctx?.state === 'running') { listening = false; for (const g of GESTURES) removeEventListener(g, on, true); } };
  const on = () => { unlock(); ctx?.resume().then(done, () => {}); };
  for (const g of GESTURES) addEventListener(g, on, true);
}
// coming back to the page: a context the browser stopped while it was away starts again if the browser lets it
document.addEventListener('visibilitychange', () => { if (!document.hidden && ctx && ctx.state !== 'running' && ctx.state !== 'closed' && at === null) ctx.resume().catch(() => {}); });

// iPhone Safari mutes the page's sound with the silent switch: its default audio session follows the switch.
// 'playback' plays anyway, as a video does (iOS 17+, WebKit bug 237322). Settings > Sound on silent.
export const canSoundOnSilent = () => !!navigator.audioSession;
export function soundOnSilent(on) { try { if (navigator.audioSession) navigator.audioSession.type = on ? 'playback' : 'auto'; } catch {} }

// times the sound fell behind and skipped since the page opened, and for how long in all (ms), where the browser counts them (Chrome): for the run log
export const skips = () => { const s = ctx?.playbackStats; return Number.isFinite(s?.underrunEvents) ? { skips: s.underrunEvents, skipMs: Math.round(s.underrunDuration * 1000) } : {}; };

// the audio context and master volume, for the music (music.js); null until unlocked
export const audio = () => (ctx ? { ctx, master, music: musicBus || master } : null);

// the whole sound eases to nothing over `sec` seconds (before an act's page reload)
export function fadeOut(sec) { if (master && ctx) master.gain.setTargetAtTime(0, ctx.currentTime, sec / 4); }
export function setMuted(m) { muted = m; if (master) master.gain.value = masterGain(); if (!m && soundLevel > 0 && ctx) loadWanted(); }
export const isMuted = () => muted || soundLevel === 0;   // (silent either way: M, or Sound set to Off)
export const isKeyMuted = () => muted;

let hush = 0;
// fn's sounds don't play (the pick screen's attack preview runs the real attacks, quietly)
export function hushed(fn) { hush++; try { return fn(); } finally { hush--; } }

// sound is wanted but the browser still waits for a press to let it start
export const isAsleep = () => !!ctx && ctx.state !== 'running' && !isMuted();
const ready = () => ctx && (at !== null || ctx.state === 'running') && !isMuted() && !hush;

// Deepened sound (the Cream Whipper's balloon): for `hold` s everything (music and sound effects)
// plays low and muffled, then eases back to normal over `ease` s. pitch() is the factor every
// new note is played at right now (music.js and the sounds here use it).
const daze = { from: 0, until: 0, back: 0 };
const LOW = 0.6;
export function pitch() {
  const n = performance.now();
  if (n < daze.from || n >= daze.back) return 1;
  if (n < daze.from + 300) return 1 - (1 - LOW) * (n - daze.from) / 300;     // a quick dive down
  if (n < daze.until) return LOW;
  return LOW + (1 - LOW) * (n - daze.until) / (daze.back - daze.until);
}
export function deepen(hold = 5, ease = 3) {
  const n = performance.now();
  daze.from = pitch() < 1 ? n - 300 : n;                                   // already deep: stay down, start the clock again
  daze.until = n + hold * 1000;
  daze.back = daze.until + ease * 1000;
  if (!deep) return;
  const t = ctx.currentTime, f = deep.frequency;
  f.cancelScheduledValues(t);
  f.setValueAtTime(f.value, t);
  f.exponentialRampToValueAtTime(650, t + 0.3);
  f.setValueAtTime(650, t + hold);
  f.exponentialRampToValueAtTime(20000, t + hold + ease);
}
export const isDeep = () => { const n = performance.now(); return n >= daze.from && n < daze.back; };
// back to normal at once (a new run)
export function calm() {
  daze.from = daze.until = daze.back = 0;
  if (deep) { deep.frequency.cancelScheduledValues(ctx.currentTime); deep.frequency.value = 20000; }
}
const jitter = (k = 0.08) => 1 + (Math.random() - 0.5) * 2 * k;
// What the jelly lands on (or a bubble pops on), as a short quiet colour under the landing: glass ticks, tile taps,
// wood knocks, metal pings, fabric pats, plastic clicks, a plant rustles. Synthesized; k (0..1) is how hard.
const TICKS = {
  glass: (j, k) => { tone('sine', 3100 * j, 2900 * j, 0.07, 0.03 * k); tone('sine', 4700 * j, 4500 * j, 0.05, 0.015 * k); },
  tile: (j, k) => { noise(3400 * j, 3, 0.03, 0.05 * k, 'bandpass'); tone('sine', 1500 * j, 1200 * j, 0.04, 0.025 * k); },
  wood: (j, k) => { tone('triangle', 230 * j, 150 * j, 0.06, 0.05 * k); noise(1400 * j, 1.5, 0.025, 0.03 * k, 'bandpass'); },
  metal: (j, k) => { tone('sine', 1250 * j, 1230 * j, 0.22, 0.03 * k); tone('sine', 2380 * j, 2350 * j, 0.16, 0.015 * k); },
  fabric: (j, k) => { noise(500 * j, 0.7, 0.07, 0.05 * k, 'lowpass'); },
  plastic: (j, k) => { tone('square', 900 * j, 700 * j, 0.025, 0.012 * k); noise(2600 * j, 2, 0.02, 0.025 * k, 'bandpass'); },
  plant: (j, k) => { noise(5200 * j, 1, 0.12, 0.03 * k, 'bandpass', 0, 3000); },
};
export const surfaceTick = (surface, k = 1) => { const t = TICKS[surface]; if (t && ready() && gap('surface', 60)) t(jitter(0.08), k); };

function gap(name, ms) {
  const now = performance.now();
  if (last[name] && now - last[name] < ms) return false;
  last[name] = now;
  return true;
}

// every sound made inside quieter(k, play) is k times as loud (a whole family turned down at once, or up)
let loud = 1;
function quieter(k, play) { const was = loud; loud = was * k; try { return play(); } finally { loud = was; } }   // multiplies: a family inside another keeps both
// a synthesized sound under a recorded take: a light top (0.35) if a take started since `before` (the `taken` of that moment),
// in full if none did (no pack yet, or every voice busy)
const under = (before, play) => quieter(taken === before ? 1 : 0.35, play);
const LIGHTNING = 0.7;   // all of lightning's sounds, recorded and synthesized
const CRIT_SHING = 0.7;   // a crit's shing under its new body (critBody): the stack stays no louder than the shing alone was

// one tone: type, start/end frequency, duration, volume
function tone(type, f0, f1, dur, vol, delay = 0) {
  const t = now() + delay;
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type;
  const k = pitch();
  o.frequency.setValueAtTime(f0 * k, t);
  o.frequency.exponentialRampToValueAtTime(Math.max(20, f1 * k), t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol * loud, t + 0.006);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(sfxBus);
  if (wet) g.connect(wet.synth);
  o.start(t);
  o.stop(t + dur + 0.02);
}

// a burst of noise through a filter
function noise(freq, q, dur, vol, type = 'bandpass', delay = 0, sweepTo = null, pan = 0) {
  const t = now() + delay;
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = noiseBuf;
  f.type = type;
  const k = pitch();
  f.frequency.setValueAtTime(freq * k, t);
  if (sweepTo) f.frequency.exponentialRampToValueAtTime(sweepTo * k, t + dur);
  s.playbackRate.value = k;                          // slowed noise sounds lower too
  f.Q.value = q;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol * loud, t + 0.004);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f).connect(g);
  if (pan && ctx.createStereoPanner) {
    const stereo = ctx.createStereoPanner();
    stereo.pan.value = pan;
    g.connect(stereo).connect(sfxBus);
  } else g.connect(sfxBus);
  if (wet) g.connect(wet.synth);
  s.start(t, Math.random() * 0.3);
  s.stop(t + dur + 0.02);
}

// the reward spin's one ticking voice (sfx.spinTick); a new schedule or a tap stops the last
let ticker = null, hum = null;   // hum: the vent hiss's one looped voice (ventHum)
const TICK_GAP = 0.05;
// Mix the short ticks into a single cancellable voice, including when the player skips.
function playTicks(r, times) {
  const rate = r.takes[0].buf.sampleRate, s = ctx.createBufferSource(), g = ctx.createGain();
  const buf = ctx.createBuffer(1, Math.ceil((times.at(-1) + 0.06) * rate), rate);
  const out = buf.getChannelData(0);
  times.forEach((t, i) => {
    const take = r.takes[i % r.takes.length], from = Math.round(take.start * rate);
    const pcm = take.buf.getChannelData(0);
    out.set(pcm.subarray(from, from + Math.round(take.length * rate)), Math.round(t * rate));
  });
  s.buffer = buf; g.gain.value = r.vol * loud;
  s.connect(g).connect(backing);
  s.start(now()); ticker = { s, g };
  cues?.push({ cue: 'reel-tick', frame: cueFrame(), recorded: true });
  return true;
}
function stopTicker() {
  if (!ticker) return;
  const { s, g } = ticker, t = now();
  holdAt(g.gain, t); g.gain.linearRampToValueAtTime(0.0001, t + 0.01);
  s.stop(t + 0.02);
  ticker = null;
}

// debris: `n` tiny ticks scattered from `from` s to `from + spread` s (bits and drops pattering down)
function patter(n, from, spread, vol = 0.04) {
  for (let k = 0; k < n; k++) noise(3000 + Math.random() * 3500, 3, 0.015, vol * (1 - k * 0.15), 'bandpass', from + Math.random() * spread);
}

// Chrome goes on working at a node that has mixed two voices, silent or not, for as long as it is plugged in: what several share
// (a filter, a tremolo, an envelope) is unplugged when the last of them ends. Say so for each voice, before any can end
const sharing = new WeakMap();
function share(node, src) {
  sharing.set(node, (sharing.get(node) ?? 0) + 1);
  src.addEventListener('ended', () => { const left = sharing.get(node) - 1; sharing.set(node, left); if (!left) node.disconnect(); });
}

// a wobble in a sound's loudness: a gain of 1 ± depth at `rate` Hz, from t to end, placed after the
// sound's own envelope so it multiplies it. Added to the envelope's gain instead, the wobble swung the
// sound through silence as it swelled in and kept it sounding after its fade, cut off with a pop.
function tremolo(t, end, rate, depth) {
  const lfo = ctx.createOscillator(), amt = ctx.createGain(), out = ctx.createGain();
  lfo.frequency.setValueAtTime(rate, t); amt.gain.value = depth;
  lfo.connect(amt).connect(out.gain); lfo.start(t); lfo.stop(end);
  return { out, lfo };
}

// a voice that swells and bends (tone and noise only decay, and noise is over within its half-second buffer): `path` is
// the pitches it slides through, evenly spaced over `dur` (a noise's filter for type 'noise'). It's loudest at `peak`
// (a share of dur) and silent again exactly at dur. pan: [from, to]; out: where it plays (a filter or a tremolo)
function swell(type, path, dur, vol, { delay = 0, peak = 0.3, q = 1, filter = 'bandpass', pan = null, out = sfxBus } = {}) {
  const t = now() + delay, end = t + dur, top = t + dur * peak, g = ctx.createGain(), hiss = type === 'noise', k = pitch();
  const src = hiss ? ctx.createBufferSource() : ctx.createOscillator(), f = hiss ? ctx.createBiquadFilter() : src;
  if (hiss) { src.buffer = noiseBuf; src.loop = true; f.type = filter; f.Q.value = q; src.connect(f); } else src.type = type;
  path.forEach((hz, i) => (i ? f.frequency.exponentialRampToValueAtTime(hz * k, t + dur * i / (path.length - 1)) : f.frequency.setValueAtTime(hz * k, t)));
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol * loud, top);
  g.gain.linearRampToValueAtTime(vol * loud * 0.45, top + (end - top) * 0.5); g.gain.linearRampToValueAtTime(0, end);
  let last = f.connect(g);
  if (pan && ctx.createStereoPanner) {
    const stereo = ctx.createStereoPanner();
    stereo.pan.setValueAtTime(pan[0], t); stereo.pan.linearRampToValueAtTime(pan[1], end);
    last = last.connect(stereo);
  }
  last.connect(out); if (out !== sfxBus) share(out, src);
  src.start(t, ...(hiss ? [Math.random() * 0.4] : [])); src.stop(end + 0.02);
}

// The Underbell's three materials (sfx.under…). Glass, or a bell, struck: its note, and the odd overtones over it, each shorter and quieter
const glass = (f, ring, vol, delay = 0) => { for (const [m, d, v] of [[1, 1, 1], [2.76, 0.45, 0.3], [5.4, 0.2, 0.12]]) tone('sine', f * m, f * m * 0.998, ring * d, vol * v, delay); };
// `n` bubbles up through mud or water, scattered from `from` s to `from + spread` s: each a short chirp up from about `f` Hz
function bubbles(n, from, spread, vol = 0.05, f = 520) {
  for (let i = 0; i < n; i++) { const b = f * jitter(0.35); tone('sine', b, b * 1.8, 0.055, vol * jitter(0.3), from + Math.random() * spread); }
}
// her voice, a whale's a long way off: a note bending along `path`, heard mostly through a hollow throat three times higher (a phone plays that, not the note)
function moan(path, dur, vol, { delay = 0, peak = 0.4 } = {}) {
  const throat = ctx.createBiquadFilter(); throat.type = 'bandpass'; throat.frequency.value = path[0] * 3.1 * pitch(); throat.Q.value = 2.2; throat.connect(sfxBus);
  swell('sawtooth', path, dur, vol, { delay, peak, out: throat }); swell('sine', path, dur, vol * 0.3, { delay, peak });
  swell('sine', path.map((f) => f * 3.01), dur * 0.9, vol * 0.3, { delay, peak });
}
const LAMPS = [440, 523, 587, 698, 880, 1047, 1319, 1760];   // the Underbell's eight lamps: one quiet chord on D (minor, with its seventh and ninth), rising

// The Stillclaw's materials (sfx.still…), all dry. Salt cracking: three hard ticks, one on another
const crack = (f, vol, delay = 0) => { noise(f, 1.2, 0.035, vol, 'bandpass', delay); noise(f * 1.9, 0.8, 0.014, vol * 0.5, 'highpass', delay + 0.011); noise(f * 0.66, 1.5, 0.06, vol * 0.6, 'bandpass', delay + 0.027); };
// a great empty shell knocked: three notes that don't belong together, gone at once
const knock = (f, vol, delay = 0, ring = 1) => { for (const [m, v, d] of [[1, 1, 0.13], [1.48, 0.5, 0.09], [2.63, 0.3, 0.05]]) tone('triangle', f * m, f * m * 0.93, d * ring, vol * v, delay); };
// something heavy dragged over salt: it catches and slips, `from` times a second at first and `to` at the end
function grind(path, dur, vol, { delay = 0, peak = 0.4, from = 18, to = 30 } = {}) {
  const t = now() + delay, slip = tremolo(t, t + dur, from, 0.7); slip.lfo.frequency.linearRampToValueAtTime(to, t + dur); slip.out.connect(sfxBus);
  swell('noise', path, dur, vol, { delay, peak, q: 2, out: slip.out }); swell('sawtooth', path.map((f) => f * 0.31), dur, vol * 0.22, { delay, peak, out: slip.out });
}
// its voice, a hill's: a low note shaken inside a shell, heard mostly through the shell (a phone plays that, not the note)
function groan(path, dur, vol, { delay = 0, peak = 0.4, shell = 700 } = {}) {
  const t = now() + delay, shake = tremolo(t, t + dur, 19, 0.45), room = ctx.createBiquadFilter(); room.type = 'bandpass'; room.frequency.value = shell * pitch(); room.Q.value = 1.6; room.connect(shake.out).connect(sfxBus);
  swell('sawtooth', path, dur, vol, { delay, peak, out: room }); swell('sawtooth', path.map((f) => f * 1.51), dur, vol * 0.6, { delay, peak, out: room });
}

// What is felt more than heard, 40 to 60 Hz: a note driven until it is nearly square and leaned toward `mid` Hz, so a phone, which can't play the note,
// plays its overtones (three times it, five, seven...) and still seems to hear it. Returns where to play that note, at 0.3 to 1; `vol` is how loud it comes out
let square = null;
function depth(vol, mid = 190) {
  const w = ctx.createWaveShaper(), l = ctx.createBiquadFilter(), g = ctx.createGain();
  w.curve = square ||= Float32Array.from({ length: 1025 }, (_, i) => Math.tanh((i / 512 - 1) * 4));
  l.type = 'bandpass'; l.frequency.value = mid; l.Q.value = 0.6; g.gain.value = vol * loud; w.connect(l).connect(g).connect(sfxBus); return w;
}
// the ground struck: it drops to `f` Hz in the first tenth and dies away there
const boom = (f, dur, vol, delay = 0) => swell('sine', [f * 3.4, f * 1.25, f, f * 0.95, f * 0.9, f * 0.86], dur, 0.6 / loud, { delay, peak: 0.01, out: depth(vol) });
// All the Stillclaw's weight coming down on something (v 0..1: how hard). A hard front, stone breaking, the ground under it, and what it throws up; never twice alike.
// The recorded slam carries the front and the stone when its pack is in (boss-stillclaw); the ground is always made here
function blow(v, { f = 48, rate = 1, delay = 0, long = 1, bits = 4 } = {}) {
  const before = taken, j = jitter(0.08), more = Math.random();
  quieter(v, () => {
    boom(f * j, (0.42 + 0.16 * more) * long, 0.42, delay);
    if (sample('still-slam', { urgent: true, rate: rate * jitter(0.07), delay })) return;
    under(before, () => {
      noise(3100 * j, 0.8, 0.035, 0.7, 'highpass', delay); noise(1250 * j, 0.7, 0.15 * long, 1.5, 'bandpass', delay, 480); noise(470 * j, 0.9, 0.2 * long, 0.8, 'bandpass', delay + 0.004, 240);
      tone('triangle', 640 * rate * j, 170 * rate * j, 0.2, 0.42, delay); knock((300 + 90 * more) * rate * j, 0.1, delay + 0.012, 2);
    });
    for (let i = 0; i < bits; i++) noise(700 + 2600 * Math.random(), 2.2, 0.03 + 0.03 * Math.random(), 0.24 * (1 - i / (bits + 1)), 'bandpass', delay + 0.07 + (0.1 + 0.34 * long) * ((i + Math.random()) / bits) ** 1.3);
  });
}

// a wall of salt, or shell, gone at once
function shatter(v, rate = 1) {
  const before = taken, j = rate * jitter(0.09);
  if (sample('still-crack', { urgent: true, rate: j, vol: v })) return;
  under(before, () => { crack(2100 * j, 1.4 * v); noise(1500 * j, 0.8, 0.11, 1.4 * v, 'bandpass', 0, 800 * j); });
}
// eight hard points running for `secs`: never evenly, quicker and quicker
function feet(secs, v) {
  const before = taken, takes = Math.ceil(secs / 1.3), n = Math.min(11, Math.max(4, Math.round(secs * 16)));
  for (let i = 0; i < takes; i++) if (sample('still-scuttle', { urgent: true, steady: true, secs: secs / takes, delay: i * secs / takes, vol: v })) return;
  under(before, () => { for (let i = 0; i < n; i++) noise((i % 4 ? 2500 : 1300) * jitter(0.18), 2.4, 0.024, v * (i % 4 ? 1 : 1.5) * jitter(0.25), 'bandpass', (secs - 0.045) * (i / (n - 1)) ** 0.85 * (1 - 0.3 * Math.random() * (1 - i / (n - 1)))); });   // (the last lands just before secs, however short)
}

// Damage events are synchronous. Fold ordinary deaths from one update into a single cue
// before the next paint, without delaying individual kills to wait for a second one.
let pendingKills = 0;
const killAt = { x: 0, y: 0, z: 0 };   // where the first of them died (heard from there)
export function queueKill(big, pos = null) {
  if (hush || ++pendingKills > 1) return;
  if (pos) { killAt.x = pos.x; killAt.y = pos.y; killAt.z = pos.z; }
  queueMicrotask(() => {
    const count = pendingKills;
    pendingKills = 0;
    heardAt(pos && killAt, () => (count > 1 ? sfx.multiKill() : sfx.kill(big ? 1.6 : 1)));
  });
}

export const sfx = {
  // A soft double scuff or a wing flutter at the side the bug actually enters from.
  arrival(fly, pan, distance) {
    if (!ready() || !gap('arrival', 320)) return;
    const v = 0.023 / (1 + distance), side = Math.max(-0.8, Math.min(0.8, pan));
    noise(fly ? 950 : 2800, fly ? 3 : 1, fly ? 0.15 : 0.065, v, 'bandpass', 0, fly ? 1800 : 1200, side);
    noise(fly ? 1500 : 1900, 2, 0.08, v * 0.64, 'bandpass', 0.073, fly ? 780 : 850, side);
  },
  // Each threats pack owns its act's boss roles. The warning takes priority over the mix.
  // the resume countdown's 3, 2, 1: three soft sine beats, each a step higher, like a bubble rising
  countBeat(n) {
    if (!ready()) return;
    const f = { 3: 262, 2: 330, 1: 392 }[n] || 330;
    tone('sine', f * 0.9, f, 0.3, 0.05); tone('sine', f * 1.5, f * 1.5, 0.22, 0.012, 0.03);
  },
  bossEntrance() {
    if (!ready() || !gap('bossEntrance', 1500)) return;   // (the Vacuum's power-on and the Clog's rise play it too: once, however many ask)
    makeRoom(0.85);
    if (sample('boss-entrance', { urgent: true })) return;
    tone('sine', 180, 60, 0.7, 0.1);
  },
  // the jelly drying out (run.die, as the hit lands): one soft sinking tone and a slow breath of air going out of it, under the 0.7 s before the panel
  lightPulse(beat) {
    if (!ready()) return;
    if (beat === 0) {
      makeRoom(.85);
      tone('sine', 132, 36, .42, .19);
      noise(510, .7, .55, .07, 'lowpass', .01, 90);
    } else if (beat < 3) {
      tone('sine', 96, 44, .24, beat === 1 ? .14 : .085);
      tone('sine', 78, 39, .19, .055, .105);
    } else {
      tone('sine', 928, 924, 1.3, .036);
      tone('sine', 1858, 1850, .8, .012);
    }
  },
  deathDry() {
    if (!ready()) return;
    makeRoom(0.6);
    tone('sine', 300, 70, 0.8, 0.07);
    noise(1800, 0.7, 0.8, 0.05, 'bandpass', 0.05, 380);
  },
  bossWind() {
    if (!ready()) return;
    makeRoom(0.88); warnRoom();   // (the pack's wind-up: the music takes the Warning dip, the backing keeps its own)
    if (sample('boss-windup', { urgent: true, max: 1 })) return;
    tone('triangle', 110, 330, 0.45, 0.06);
  },
  bossStrike() {
    if (!ready()) return;
    makeRoom(0.52);
    if (sample('boss-strike', { urgent: true, max: 2 })) return;
    tone('sine', 230, 65, 0.24, 0.1);
  },
  bossShift() {
    if (!ready()) return;
    makeRoom(0.88);
    if (sample('boss-shift', { urgent: true })) return;
    tone('triangle', 150, 90, 0.3, 0.08); tone('triangle', 200, 110, 0.3, 0.07, 0.19);
  },
  bossDefeat() {
    if (!ready()) return;
    if (sample('boss-defeat', { urgent: true })) return;
    tone('triangle', 330, 660, 0.48, 0.08);
  },
  eliteWake(kind) {
    if (!ready() || !gap('wake-' + kind, 4000)) return;
    if (kind === 'controller') { if (sample('wake-controller')) return; }
    if (kind === 'mug') { if (sample('wake-mug')) return; }
    if (kind === 'kettle') { if (sample('wake-kettle')) return; }
    if (kind === 'soap') { if (sample('wake-soap')) return; }
    if (kind === 'clock') { if (sample('wake-clock')) return; }
    if (kind === 'whipper') { if (sample('wake-whipper')) return; }
    if (kind === 'croc') { if (sample('wake-croc')) return; }
    if (kind === 'bull') { if (sample('wake-bull')) return; }
    if (kind === 'coffer') { if (sample('wake-coffer')) return; }
    if (kind === 'bowl') { if (sample('wake-bowl')) return; }
    if (kind === 'pillow') { if (sample('wake-pillow')) return; }
    if (kind === 'headphones') { if (sample('wake-headphones')) return; }
    if (kind === 'veilcrane') return sfx.craneCall('hope');
    if (kind === 'barrowback') return sfx.barrowCall('wake');
    if (kind === 'gloamwing') return sfx.gloamTwitch(0.7);
    if (kind === 'lampback') return sfx.lampCall('fear');
    if (kind === 'loomwalker') return sfx.loomCall('alarm');
    if (kind === 'shellwarden') return sfx.shellCall('wake');
    if (kind === 'wickmother') return sfx.wickCall('wake');
    if (kind === 'wrackhound') return sfx.wrackCall('wake');
    if (kind === 'saltwright') return sfx.saltCall('wake');
    if (kind === 'nightmantle') return;   // (it calls when it is awake: coast-sound.js `mantle-wake`)
    if (kind === 'holdfast') return;      // (it says so itself: coast-sound.js)
    tone('triangle', 390, 210, 0.18, 0.035);
  },
  roomDetail(vol = 1) {
    if (!ready()) return;
    if (sample('room-detail', { soft: true, yields: true, vol })) return;
    noise(480, 0.5, 0.4, 0.008 * vol);
  },
  swim() {
    if (!ready() || !gap('swim', 550)) return;
    if (sample('swim', { soft: true, yields: true })) return;
    tone('sine', 170, 320, 0.11, 0.016);
  },
  dash() {
    if (!ready() || !gap('dash', 180)) return;
    if (sample('dash')) return;
    sfx.moonSurge();
  },
  uiBack() {
    if (!ready()) return;
    if (sample('back')) return;
    tone('sine', 610, 320, 0.1, 0.03);
  },
  purchase() {
    if (!ready()) return;
    if (sample('purchase')) return;
    sfx.buy();
  },
  gadgetBubble(kind){
    if(!ready()||!gap('gadgetBubble-'+kind,100))return;const j=jitter(.08);
    if(kind==='giant'){tone('sine',100*j,180*j,.18,.05);noise(700,1,.18,.025,'lowpass');}
    else if(kind==='gold'){tone('sine',1400*j,2100*j,.16,.035);tone('triangle',2100*j,2800*j,.1,.018,.025);}
    else{noise(4200*j,3,.025,.025,'highpass');tone('sine',1800*j,900*j,.04,.02);}
  },
  // Big Finish reached another bug: a bright rising plink and a shimmer of spray (on top of the pop)
  bigFinish() { if (!ready() || !gap('bigFinish', 120)) return; const j = jitter(0.1); tone('sine', 700 * j, 1900 * j, 0.09, 0.09); tone('triangle', 1400 * j, 2800 * j, 0.12, 0.05, 0.03); noise(6500 * j, 3, 0.1, 0.05, 'bandpass', 0.02); },
  // a jump: a soft bloop sliding up out of the bell, and a little bubbly fizz under it
  jump(jelly = false) {
    if (!ready() || !gap('jump', 90)) return;
    if (jelly) { if (sample('jelly-jump')) return; }
    if (sample('jump')) return;
    const j = jitter(0.08);
    tone('sine', 260 * j, 620 * j, 0.11, 0.05);
    noise(1800 * j, 2, 0.06, 0.025, 'bandpass', 0.01, 3200 * j);
  },
  // a landing (k 0..1: how far it fell): a wet pat, a low plop under a harder one, droplets pattering
  land(k = 0.5, surface = null) {
    if (!ready() || !gap('land', 120)) return;
    const vol = 0.6 + 0.4 * k;
    if (surface === 'wood') { if (sample('land-wood', { vol })) return; }
    if (surface === 'tile') { if (sample('land-tile', { vol })) return; }
    if (surface === 'fabric') { if (sample('land-fabric', { vol })) return; }
    surfaceTick(surface, 0.5 + 0.5 * k);
    if (sample('land', { rate: 1.1 - 0.3 * k, vol: 0.6 + 0.4 * k })) return;   // a longer fall lands lower and louder
    const j = jitter(0.1);
    noise(900 * j, 1, 0.07 + 0.05 * k, 0.04 + 0.06 * k, 'lowpass', 0, 300);
    tone('sine', 170 * j, 80, 0.09 + 0.05 * k, 0.03 + 0.05 * k);
    for (let i = 0; i < 2 + Math.round(2 * k); i++) noise((2200 + Math.random() * 1600) * j, 3, 0.015, 0.015 + 0.015 * k, 'bandpass', 0.04 + i * 0.035);
  },
  // A cap bottoms out over a hollow switch. Keep a quick slide across several keys quiet.
  keyTap() {
    if (!ready() || !gap('keyTap', 95)) return;
    noise(2700, 1.7, 0.014, 0.025, 'bandpass');
    tone('triangle', 490, 310, 0.038, 0.023, 0.004);
    noise(1200, 2, 0.021, 0.014, 'bandpass', 0.009);
  },
  // a door leaf shivering on its hinge (ambient.js, a big hit near it; k 0..1 how hard): a short low rattle, a few knocks in the frame dying away
  doorRattle(k = 1) {
    if (!ready() || !gap('doorRattle', 250)) return;
    const j = jitter(0.08);
    for (let i = 0; i < 4; i++) {
      const v = k * (1 - i * 0.22), at = i * 0.045 * j;
      tone('square', 110 * j, 85 * j, 0.035, 0.012 * v, at);
      noise(520 * j, 3, 0.035, 0.03 * v, 'bandpass', at);
    }
  },
  // swat (Badminton Racket): a short swish as the Shot is hit, a thwock when it lands on its owner
  racketSwat() {
    if (!ready() || !gap('racketSwat', 60)) return;
    const j = jitter(0.06);
    noise(3200 * j, 2, 0.07, 0.035, 'bandpass', 0, 1400);
    tone('triangle', 900 * j, 1500 * j, 0.06, 0.03);
  },
  thwock() {
    if (!ready() || !gap('thwock', 60)) return;
    const j = jitter(0.06);
    tone('sine', 220 * j, 90, 0.09, 0.07);
    noise(1800 * j, 2, 0.04, 0.04, 'bandpass');
  },
  // a stomp (Pogo Stick; n: stomps in a row before it, 0 for the first): a soft thump on the bug's back
  // under a springy boing, a whole tone higher each stomp in a row
  stomp(n = 0) {
    if (!ready() || !gap('stomp', 60)) return;
    const j = jitter(0.05), up = 2 ** (Math.min(n, 4) / 6);
    noise(800 * j, 1, 0.06, 0.05, 'lowpass', 0, 250);
    tone('sine', 150 * j, 70, 0.08, 0.05);
    tone('triangle', 240 * up * j, 720 * up * j, 0.15, 0.045, 0.01);
    tone('sine', 720 * up * j, 480 * up * j, 0.12, 0.02, 0.08);
  },
  // the jelly springs off the Elderbell (much: 0..1, how hard): a soft wet give, then its bell hums, low and glassy
  elderTouch(much = 1) {
    if (!ready() || !gap('elderTouch', 150)) return;
    const j = jitter(0.04), k = 0.5 + 0.5 * much;
    noise(420 * j, 1, 0.09, 0.05 * k, 'lowpass', 0, 160);
    tone('sine', 130 * j, 92 * j, 0.22, 0.07 * k);
    for (const [i, f] of [294, 441, 662].entries()) tone('sine', f * j, f * j * 0.985, 0.9 - 0.2 * i, 0.026 * k / (1 + i), 0.03 + 0.05 * i);
  },
  gadgetSpring(){if(!ready()||!gap('gadgetSpring',150))return;if (sample('ability')) return;const j=jitter();tone('triangle',260*j,900*j,.14,.045);tone('sine',900*j,500*j,.12,.025,.06);},
  gadgetFizz(){if(!ready()||!gap('gadgetFizz',150))return;const j=jitter();noise(4500*j,1,.3,.04,'highpass');tone('sine',180*j,80*j,.13,.045);},
  gadgetRemote(){if(!ready()||!gap('gadgetRemote',90))return;const j=jitter();tone('square',1100*j,700*j,.035,.025);noise(3000*j,2,.07,.03,'bandpass');},
  cradle(pass=1){if(!ready()||!gap('cradle',50))return;const f=2100*(1+.14*pass);tone('triangle',f,f*.9,.07,.05);tone('sine',f*1.5,f*1.4,.04,.025);},
  gadgetStatic(){if(!ready()||!gap('gadgetStatic',90))return;noise(6200*jitter(),4,.035,.04,'highpass');tone('triangle',1900,700,.06,.02);},
  gadgetLamp(){if(!ready()||!gap('gadgetLamp',200))return;const j=jitter(.04);noise(2600*j,3,.02,.03,'bandpass');tone('sine',520*j,540*j,.35,.018,.03);tone('sine',780*j,800*j,.3,.01,.05);},
  gadgetBounty(paid=false){if(!ready()||!gap('gadgetBounty-'+paid,150))return;const j=jitter(.03);if(paid){for(const [i,f]of [784,988,1319].entries())tone('triangle',f*j,f*j,.16,.04,i*.06);}else{tone('sine',1319*j,1319*j,.18,.03);tone('sine',1976*j,1976*j,.14,.012,.04);}},
  gadgetGhost(hit=false){if(!ready()||!gap('gadgetGhost-'+hit,90))return;const j=jitter(.07);if(hit){tone('sine',240*j,120*j,.1,.04);tone('sine',1500*j,1250*j,.12,.016,.01);noise(1800*j,1,.06,.02,'bandpass');}else{tone('sine',380*j,760*j,.28,.025);noise(1200*j,1,.25,.012,'lowpass');}},
  gadgetFairy(){if(!ready()||!gap('gadgetFairy',160))return;const j=jitter();tone('sine',1700*j,1500*j,.08,.018);tone('sine',2500*j,2300*j,.1,.008,.015);},
  gadgetPaper(){if(!ready()||!gap('gadgetPaper',180))return;noise(3500*jitter(),2,.045,.018,'highpass');},
  gadgetAura(k=1){if(!ready()||!gap('gadgetAura',300))return;tone('sine',(220+110*k)*jitter(.04),300,.12,.012);},   // k: Glow Stick's charge, the hum rises with it
  gadgetPin(){if(!ready()||!gap('gadgetPin',120))return;const j=jitter();tone('triangle',1800*j,700*j,.045,.03);noise(2200*j,2,.025,.025);},
  gadgetSnooze(){if(!ready()||!gap('gadgetSnooze',500))return;const j=jitter(.03);for(const [i,f]of [659,523,784].entries())tone('sine',f*j,f*j,.28,.055,i*.08);noise(1400,1,.15,.025,'bandpass');},
  gadgetBath(){
    if(!ready()||!gap('gadgetBath',140))return;const j=jitter(.08);
    tone('sine',170*j,480*j,.16,.06);noise(2200*j,1,.14,.025,'bandpass',0,4400);
  },
  gadgetEcho(hit=false){
    if(!ready()||!gap('gadgetEcho-'+hit,70))return;const j=jitter(.05),f=(hit?1800:1200)*j;
    tone('sine',f,f*1.4,.08,.025);tone('triangle',f*1.5,f*.8,.05,.012,.015);
  },
  gadgetCotton(){
    if(!ready()||!gap('gadgetCotton',120))return;const j=jitter(.1);
    tone('sine',100*j,55*j,.18,.075);noise(700*j,1,.23,.05,'lowpass',0,140);
  },
  dustSweep(){if(!ready()||!gap('dustSweep',90))return;const j=jitter(.1);noise(2200*j,.7,.16,.03,'bandpass',0,900);},   // Dustpan: a soft fff as a dust bunny is swept up
  snackChomp(){if(!ready()||!gap('snackChomp',120))return;const j=jitter(.08);noise(700*j,2,.06,.05,'lowpass');noise(900*j,2,.06,.04,'lowpass',.09);tone('triangle',240*j,160*j,.08,.02);},   // Leftover Meatball: two quick chomps
  pedometerClick(){if(!ready()||!gap('pedometerClick',120))return;const j=jitter(.05);noise(4200*j,3,.02,.04,'bandpass');tone('square',1600*j,1200*j,.025,.018);tone('triangle',2200*j,2200*j,.06,.014,.04);},   // Pedometer: the counter clicks over
  xpRipe(){if(!ready()||!gap('xpRipe',140))return;const j=jitter(.03);for(const [i,f]of [523,659,784].entries())tone('triangle',f*j,f*j,.2,.03,i*.045);tone('sine',1568*j,1568*j,.25,.012,.12);},   // Cheese Wedge: ripe XP picked up, a warm rising chord
  doorstopSpring(){if(!ready()||!gap('doorstopSpring',200))return;const j=jitter(.06);tone('triangle',220*j,380*j,.22,.05);tone('sine',300*j,520*j,.18,.025,.02);noise(3200*j,2,.025,.04,'bandpass');},   // Doorstop: a doorstop spring's boing off the wall
  cameraReady(){if(!ready()||!gap('cameraReady',400))return;const j=jitter(.02);tone('sine',2093*j,2093*j,.18,.018);tone('sine',3136*j,3136*j,.14,.01,.05);},   // Camera Flash: charged full, a soft glassy chime
  cameraFlash(k=1){if(!ready()||!gap('cameraFlash',120))return;const j=jitter(.06);noise(6500*j,3,.02,.06+.04*k,'highpass');tone('square',1800*j,900*j,.03,.02,.01);tone('sine',3200*j,700*j,.12+.1*k,.03+.03*k,.02);noise(2400*j,1.5,.1+.1*k,.02,'bandpass',.03);},   // Camera Flash: a shutter click, a capacitor pop and a crackle, bigger with the charge
  dominoClack(n=1){if(!ready()||!gap('dominoClack',120))return;for(let i=0;i<Math.min(5,n+1);i++){const j=jitter(.08)*(1+i*.06);noise(2600*j,4,.018,.05,'bandpass',i*.025);tone('triangle',1100*j,900*j,.03,.025,i*.025);}},   // Domino: tiles knocking down in a row
  goldCoin(){if(!ready()||!gap('goldCoin',90))return;const j=jitter(.03);tone('triangle',2637*j,2637*j,.09,.03);tone('triangle',3520*j,3520*j,.16,.022,.06);},   // Gold Ring: a coin clink
  swat(){if(!ready()||!gap('swat',120))return;const j=jitter(.08);noise(1600*j,.8,.05,.07,'bandpass',0,600);tone('triangle',180*j,70*j,.09,.05);noise(4000*j,1,.03,.03,'highpass',.01);},   // Fly Swatter: a flat thwack
  bombLob(){if(!ready()||!gap('bombLob',120))return;const j=jitter(.06);tone('sine',300*j,700*j,.14,.025);},   // Bath Bomb: thrown
  bombFizz(){if(!ready()||!gap('bombFizz',200))return;const j=jitter(.06);noise(5200*j,.8,.55,.03,'highpass',0,7000);},   // Bath Bomb: fizzing on the floor
  geyser(){if(!ready()||!gap('geyser',150))return;const j=jitter(.06);noise(900*j,.7,.45,.06,'bandpass',0,3200);tone('sine',140*j,420*j,.3,.04);},   // Bath Bomb: the foam column whooshes up
  iceDrop(){if(!ready()||!gap('iceDrop',150))return;const j=jitter(.05);tone('triangle',2100*j,1900*j,.05,.03);tone('triangle',2700*j,2500*j,.07,.018,.05);},   // Ice Cube: clink on the floor
  skid(){if(!ready()||!gap('skid',90))return;const j=jitter(.12);tone('sine',1500*j,2300*j,.09,.02);noise(2800*j,3,.08,.015,'bandpass');},   // Ice Cube: a bug skids on the puddle (a squeak)
  disco(){if(!ready()||!gap('disco',300))return;const j=jitter(.03);tone('sawtooth',330*j,494*j,.22,.018);tone('sine',660*j,990*j,.25,.02,.02);noise(6000,1,.2,.01,'highpass',.05);},   // Disco Ball: the spotlight picks (a wah)
  whaleSpout(){if(!ready()||!gap('whaleSpout',200))return;const j=jitter(.06);noise(1400*j,.8,.3,.05,'bandpass',0,500);tone('sine',260*j,180*j,.2,.02);},   // Whale: a blowhole pfff
  wrapPops(n=8){if(!ready()||!gap('wrapPops',150))return;for(let i=0;i<n;i++){const j=jitter(.15);noise(3200*j,2,.025,.05,'bandpass',i*.035);tone('square',900*j,500*j,.02,.012,i*.035);}},   // Bubble Wrap: pop-pop-pop
  gadgetSalt(depth=0){   // deeper in a chain of bursts: a higher chime
    if(!ready()||!gap('gadgetSalt',65))return;const j=jitter(.14)*(1+depth*.12);
    noise(4200*j,3,.035,.055,'highpass');tone('triangle',2600*j,900*j,.07,.025);noise(6500*j,2,.1,.02,'highpass',.025);
  },
  // Ink Cloud: a wet squirt, a low gloop under it, a few drops pattering
  inkSquirt() {
    if (!ready() || !gap('inkSquirt', 150)) return; const j = jitter(0.12);
    noise(1100 * j, 1.2, 0.12, 0.09, 'bandpass', 0, 350); tone('sine', 220 * j, 90, 0.16, 0.08);
    for (let i = 0; i < 3; i++) noise((2600 + Math.random() * 1200) * j, 3, 0.02, 0.03, 'bandpass', 0.08 + i * 0.04 + Math.random() * 0.02);
  },
  gadgetSqueak(){
    if(!ready()||!gap('gadgetSqueak',150))return;const j=jitter(.12);
    tone('triangle',480*j,1300*j,.07,.055);tone('sine',1300*j,360*j,.12,.045,.065);noise(1800*j,2,.08,.025,'bandpass',.03);
  },
  gadgetMirror(burst=false){
    if(!ready()||!gap('gadgetMirror',150))return;const j=jitter(.04);
    tone('sine',2400*j,1800*j,.18,.04);tone('sine',3600*j,2700*j,.13,.02,.015);noise(5000*j,3,.035,.025,'highpass');
    if(burst){tone('sine',160*j,60*j,.25,.06);noise(900*j,1,.12,.06,'lowpass');for(let i=0;i<3;i++)tone('sine',(3000+i*700)*j,(2600+i*500)*j,.09,.015,.05+i*.04);}
  },
  gadgetChord(){
    if(!ready()||!gap('gadgetChord',120))return;const j=jitter(.03);
    for(const [i,f]of [220,277.18,329.63].entries())tone('triangle',f*j,f*j*.98,.35,.035,i*.008);
    noise(1900*j,2,.035,.045,'bandpass');tone('sine',110*j,90*j,.16,.04);
  },
  gadgetNeedles(){
    if(!ready()||!gap('gadgetNeedles',120))return;const j=jitter(.12);
    noise(4300*j,2,.09,.05,'highpass',0,1800);tone('triangle',1600*j,700*j,.04,.025,.025);
  },
  gadgetMouse(phase){
    if(!ready()||!gap('gadgetMouse-'+phase,phase==='run'?170:100))return;const j=jitter(.09);
    if(phase==='slam'){noise(420*j,1,.09,.11,'lowpass');tone('sine',120*j,45*j,.22,.07);tone('triangle',380*j,120*j,.09,.045,.01);noise(2600*j,3,.05,.03,'bandpass',.06);}
    else if(phase==='hit'){noise(650*j,1,.045,.07,'lowpass');tone('triangle',380*j,120*j,.09,.045);tone('sine',1100*j,500*j,.14,.025,.025);}
    else if(phase==='wind'){tone('triangle',700*j,1200*j,.1,.03);noise(2500*j,3,.04,.025,'bandpass',.025);}
    else{noise(2200*j,3,.025,.018);tone('triangle',480*j,350*j,.035,.012,.03);}
  },
  gadgetBrick(hit=false){
    if(!ready()||!gap('gadgetBrick-'+hit,70))return;const j=jitter(.12);
    noise(1800*j,2,.035,hit?.07:.035);tone('triangle',hit?240*j:640*j,hit?90*j:440*j,.06,hit?.055:.025);
    if(hit)for(let i=0;i<3;i++)tone('triangle',(1200+i*200)*j,800*j,.035,.018,.025+i*.025);
  },
  moonSurge(){if(!ready()||!gap('moonSurge',200))return;const j=jitter(.05);noise(900*j,1.5,.25,.02,'bandpass',0,1800);tone('sine',520*j,260*j,.2,.012);},   // Moon Jelly's surge: a soft rushing swish
  gadgetMarble(phase,bounce=0){   // bounce: a pinball wall hit, each one higher and sharper
    if(!ready()||!gap('gadgetMarble-'+phase,phase==='roll'?210:65))return;const j=jitter(.06)*(1+.09*bounce);
    if(phase==='roll')noise(650*j,2,.13,.012,'bandpass',0,450);
    else{tone('sine',(phase==='wall'?2100:1300)*j,900*j,.12,.035);noise(500*j,1,.035,.03,'lowpass');if(bounce)tone('square',3200*j,2400*j,.05,.012);}
  },
  gadgetFocus(acquire=false){
    if(!ready()||!gap('gadgetFocus',150))return;const j=jitter(.05);
    tone('sine',acquire?800*j:1400*j,acquire?1400*j:1100*j,.09,.014);
    noise(3200*j,3,.08,.012,'bandpass',0,4200*j);
  },
  windCharge(duration) {
    if (!ready() || !gap('windCharge', 35)) return;
    const t = now(), source = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), gain = ctx.createGain();
    source.buffer = noiseBuf; source.loop = true;
    filter.type = 'bandpass'; filter.frequency.setValueAtTime(500, t);
    filter.frequency.exponentialRampToValueAtTime(2200, t + duration);
    gain.gain.setValueAtTime(0, t); gain.gain.linearRampToValueAtTime(0.12, t + duration * 0.8);
    gain.gain.linearRampToValueAtTime(0, t + duration);
    source.connect(filter).connect(gain).connect(sfxBus);
    source.start(t); source.stop(t + duration + 0.02);
    source.onended = () => { source.disconnect(); filter.disconnect(); gain.disconnect(); };
    return () => {
      const end = Math.min(t + duration, now());
      holdAt(gain.gain, end); gain.gain.linearRampToValueAtTime(0, end + 0.015);
      source.stop(end + 0.02);
    };
  },
  // a vent catching the jelly: a soft whump as the air takes it, a rush rising with it
  ventGust() {
    if (!ready() || !gap('ventGust', 300)) return;
    if (sample('vent', { max: 2 })) return;
    const j = jitter(0.08);
    tone('sine', 120 * j, 60, 0.14, 0.09);                                       // the whump
    noise(500 * j, 0.7, 0.55, 0.13, 'bandpass', 0.02, 2600 * j);                 // the rush, rising
    noise(5200 * j, 0.8, 0.08, 0.035, 'highpass', 0.05);                         // its airy edge
  },
  // the air of a vent the jelly is near: k 0..1 (1 on the grille), called every frame. One quiet looped hiss;
  // each call holds it for a moment, so it fades out on its own when the calls stop (a pause, the menu)
  ventHum(k) {
    if (!ctx) return;
    if (hum && hum.ctx !== ctx) hum = null;                                      // (a new audio context after a reset)
    const t = now(), v = ready() ? Math.min(1, Math.max(0, k || 0)) * 0.022 * loud : 0;
    if (!hum) {
      if (!v) return;
      const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
      s.buffer = noiseBuf; s.loop = true;
      f.type = 'bandpass'; f.frequency.value = 800; f.Q.value = 0.7;
      s.connect(f).connect(g).connect(sfxBus);
      s.start(t);
      hum = { ctx, s, f, g, quiet: t, at: t, from: 0, to: 0 };
    }
    // Start each frame's ramp from where our own last ramp is now, never from the gain read back: Firefox
    // reads back a stale value (often the default 1), and re-read every frame that held the hiss ~40x too loud.
    const d = t - hum.at, from = d < 0.12 ? hum.from + (hum.to - hum.from) * Math.max(0, d) / 0.12 : hum.to * Math.max(0, 0.6 - d) / 0.48;
    hum.g.gain.cancelScheduledValues(t);
    hum.g.gain.setValueAtTime(from, t);
    hum.g.gain.linearRampToValueAtTime(v, t + 0.12);
    hum.g.gain.linearRampToValueAtTime(0, t + 0.6);
    Object.assign(hum, { at: t, from, to: v });
    if (v) hum.quiet = t;
    else if (t - hum.quiet > 2) {                                                // far from every vent a while: let the voice go
      const h = hum; hum = null;
      h.s.stop(t + 0.7); h.s.onended = () => { h.s.disconnect(); h.f.disconnect(); h.g.disconnect(); };
    }
  },
  // the gust leaving the bell: a whump of air, a whoosh sweeping down past you, a thin whistle on its edge
  windLaunch() {
    if (!ready() || !gap('windLaunch', 35)) return;
    if (sample('wind-launch', EVERYDAY)) return;
    const j = jitter(0.1);
    tone('sine', 140 * j, 55, 0.12, 0.12);                                       // the whump
    noise(2300 * j, 0.6, 0.22, 0.26, 'bandpass', 0, 550);                        // the whoosh
    noise(6000 * j, 0.8, 0.05, 0.1, 'highpass');                                 // the crisp edge of it
    tone('sine', 1900 * j, 1300 * j, 0.2, 0.018, 0.02);                          // a whistle
  },
  // a bug slammed into the scenery: a thud, a crack, a knock of wood, dust and bits pattering down
  windSlam() {
    if (!ready() || !gap('windSlam', 65)) return;
    const j = jitter(0.12);
    noise(1300 * j, 0.8, 0.11, 0.23, 'lowpass', 0, 240);
    tone('sine', 160 * j, 65, 0.1, 0.15);
    noise(4200 * j, 1.2, 0.03, 0.12, 'highpass');                                // the crack
    tone('triangle', 620 * j, 380 * j, 0.06, 0.05, 0.005);                       // the knock
    for (let k = 0; k < 5; k++) noise(3500 + Math.random() * 2200, 2, 0.018, 0.05, 'bandpass', 0.025 + k * 0.025 + Math.random() * 0.015);
  },
  // Includes short ignition tails whose projectiles have already hit or expired.
  stopFire() {
    for (const v of flights) if (v.end > now()) v.stop(true, 0.008);
    flights.clear();
  },
  // blowing a bubble: a soft rising bloop
  rebound() {
    if (!ready() || !gap('rebound', 120)) return;
    const j = jitter(0.15);
    tone('sine', 760 * j, 310 * j, 0.12, 0.055);
    noise(2400 * j, 1.3, 0.16, 0.025, 'bandpass', 0, 700 * j);
  },
  mirage() {
    if (!ready() || !gap('mirage', 150)) return;
    const j = jitter(0.12);
    tone('sine', 420 * j, 850 * j, 0.22, 0.07);
    tone('sine', 630 * j, 1275 * j, 0.25, 0.04, 0.04);
    noise(3000 * j, 1.5, 0.2, 0.035, 'bandpass');
  },
  blow() { if (!ready() || !gap('blow', 60)) return; if (sample('normal-launch', EVERYDAY)) return; if (sample('bubble-blow', EVERYDAY)) return; const j = jitter(0.12); tone('sine', 260 * j, 520 * j, 0.09, 0.07); },
  // a bubble flying off: a soft airy whoosh that falls away behind it (at most ~6 a second)
  whiz() { if (!ready() || !gap('whiz', 160)) return; const j = jitter(0.15); noise(2600 * j, 1.4, 0.24, 0.03, 'bandpass', 0.03, 900 * j); },
  // a bubble bursting on an enemy: a water-drop plink that rises (the music's drums and plucks all
  // fall in pitch, so this one never blends in), then a carbonated fizz of tiny crackles
  pop(big = false, hostile = false, surface = null, r = null) {   // hostile: a bug's own pop (the Bull's little bulls), which keeps its synthesized sound; r: the bubble's radius (m)
    if (!ready() || !gap('pop', 25)) return;
    if (surface && !hostile) surfaceTick(surface, 0.6);
    if (soundX.bubblesynth && !hostile) return bubblePop(r ?? BUBBLE_R * (big ? 2 : 1));
    const R = { ...EVERYDAY, rate: (0.92 + rng() * 0.16) * (big && !hostile ? 0.85 : 1) };   // a giant bubble pops lower
    if (!hostile) { if (sample('normal-hit', R)) return; }
    if (big && !hostile) { if (sample('bubble-pop-big', R)) return; } else if (!hostile) { if (sample('bubble-pop', R)) return; }
    const j = jitter(0.12);
    tone('sine', (big ? 380 : 900) * j, (big ? 1300 : 2600) * j, big ? 0.07 : 0.035, big ? 0.2 : 0.13);
    if (big) tone('sine', 120 * j, 260 * j, 0.12, 0.18);            // a deep glorp under the big ones
    for (let k = 0; k < (big ? 6 : 3); k++) noise(7000 + Math.random() * 4000, 4, 0.012, (big ? 0.06 : 0.045) * (1 - k * 0.15), 'bandpass', 0.02 + k * 0.016 + Math.random() * 0.01);
  },
  // a tentacle sting: a quick zip
  lashDraw() { if (!ready() || !gap('lashDraw', 75)) return; const j = jitter(0.14); tone('sine', 210*j, 330*j, 0.045, 0.025); },
  evolutionGather() {
    if (!ready()) return;
    const j = jitter(0.05);
    tone('sine', 160*j, 510*j, 0.65, 0.08);
    noise(1200, 1, 0.55, 0.045, 'bandpass', 0, 3600);
  },
  evolutionBloom() {
    if (!ready()) return;
    const j = jitter(0.04);
    tone('sine', 240*j, 80*j, 0.16, 0.07);
    [0, 4, 7, 12].forEach((s, i) => tone('triangle', 523*j*2**(s/12), 523*j*2**(s/12), 0.28, 0.07, i*0.055));
    noise(4200, 1.5, 0.18, 0.04, 'bandpass', 0.02);
  },
  lashRelease() { if (!ready() || !gap('lashRelease', 55)) return; if (sample('tentacle-launch', EVERYDAY)) return; noise(1700*jitter(0.16), 2, 0.045, 0.045, 'bandpass', 0, 5800); },
  sting() {
    if (!ready() || !gap('sting', 40)) return;
    if (sample('tentacle-hit', EVERYDAY)) return;
    const j = jitter(0.15);
    noise(4200*j, 2, 0.018, 0.09, 'highpass');
    tone('sine', 210*j, 80*j, 0.065, 0.07);
    noise(1500*j, 1.2, 0.065, 0.06, 'bandpass', 0.008);
    for (let i = 0; i < 2; i++) tone('sine', (1100+i*320)*j, (1700+i*350)*j, 0.025, 0.025, 0.035+i*0.018);
  },
  // boss-finish sequence: immediate 0-HP break, Dendi's approach/windup/slap, and celebratory payoff
  bossBreak() {
    if (!ready()) return;
    const j = jitter(0.03);
    noise(5200 * j, 1.2, 0.14, 0.11, 'highpass');                       // crisp glassy shatter
    tone('triangle', 2600 * j, 1500 * j, 0.08, 0.045);                  // crystalline crack
    patter(4, 0.02, 0.16, 0.03);                                        // bright glass shards
    [[523.25, 0.02, 0.34], [783.99, 0.11, 0.45]].forEach(([f, delay, dur]) => {
      tone('triangle', f * j, f * j, dur, 0.08, delay);                 // C5 -> G5 major-fifth shimmer
      tone('sine', f * j, f * 1.005 * j, dur * 1.05, 0.055, delay);
      tone('sine', f * 2 * j, f * 2 * j, dur * 0.85, 0.028, delay + 0.01);
    });
  },
  catStep() {
    if (!ready()) return;
    const j = jitter(.12); noise(260*j, 1, .07, .035, 'lowpass'); tone('sine',100*j,65*j,.07,.025);
  },
  catWind() {
    if (!ready()) return; warnRoom();
    const j = jitter(0.08);
    noise(600 * j, 1.1, 0.38, 0.08, 'bandpass', 0, 3800 * j);           // rising airy paw whoosh
    tone('sine', 90 * j, 175 * j, 0.35, 0.04);                          // subtle rising sub-tension swell
  },
  catImpact() {
    if (!ready()) return;
    const j = jitter(0.08);
    tone('sine', 155 * j, 32 * j, 0.38, 0.28);                          // heavy sub-bass thump
    noise(2800 * j, 1, 0.035, 0.24, 'highpass');                        // crisp paw slap transient
    noise(520 * j, 1.2, 0.24, 0.16, 'bandpass', 0, 220 * j);            // mid crunch
    patter(6, 0.07, 0.28, 0.045);                                       // bouncing debris clatter
    for (let i = 0; i < 3; i++) tone('triangle', (950 + i * 320) * j, (620 + i * 200) * j, 0.05, 0.025, 0.08 + i * 0.065);
  },
  bossVictory() {
    if (!ready()) return;
    if (ROLES['boss-defeat']) return sfx.bossDefeat();
    const j = jitter(0.025);
    const notes = [
      [523.25, 0, 0.34, 0.09],                                          // C5
      [659.25, 0.08, 0.34, 0.095],                                      // E5
      [783.99, 0.16, 0.38, 0.1],                                        // G5
      [1046.5, 0.26, 0.62, 0.115],                                      // C6
    ];
    for (const [f, delay, dur, vol] of notes) {
      tone('triangle', f * j, f * j, dur, vol, delay);                  // warm major arpeggio
      tone('sine', f * 2 * j, f * 2 * j, dur * 0.72, vol * 0.35, delay + 0.008); // bell overtone
    }
    tone('sine', 261.63 * j, 261.63 * j, 0.55, 0.045, 0.24);            // warm C4 resolution pad
    for (let i = 0; i < 3; i++) {                                       // playful feline purr/chirp trill
      tone('sine', (310 + i * 50) * j, (440 + i * 70) * j, 0.065, 0.024, 0.04 + i * 0.06);
    }
  },
  // the Encore's Wall of sound rolling out (act 4): a soft sub whomp with an airy rush
  encoreWall() { if (!ready() || !gap('encoreWall', 120)) return; if (ROLES['boss-strike']) return sfx.bossStrike(); const j = jitter(0.08); tone('sine', 120 * j, 45 * j, 0.22, 0.09); noise(900 * j, 0.7, 0.2, 0.04, 'lowpass', 0, 300); },
  // the Encore's disco ball spots striking (act 4): a glassy shimmer over a hard snap
  encoreDisco() { if (!ready() || !gap('encoreDisco', 120)) return; const j = jitter(0.06); for (let k = 0; k < 4; k++) tone('triangle', (1800 + k * 420) * j, (1700 + k * 400) * j, 0.22, 0.018, k * 0.012); noise(3200 * j, 0.9, 0.08, 0.05, 'bandpass'); tone('square', 180 * j, 70 * j, 0.09, 0.05); },
  // the Encore's club laser firing (act 4): a bright falling zap with a buzz and a hiss under it
  encoreLaser() { if (!ready() || !gap('encoreLaser', 80)) return; const j = jitter(0.08); tone('sawtooth', 2600 * j, 320 * j, 0.32, 0.045); tone('square', 1300 * j, 1250 * j, 0.36, 0.018); noise(5200 * j, 1.2, 0.28, 0.03, 'bandpass', 0, 1400); },
  // the Encore's floor wave launching (act 4): subtle musical sub-thump + low air sweep under the track
  encoreFloor() { if (!ready() || !gap('encoreFloor', 160)) return; const j = jitter(0.06); tone('sine', 96 * j, 52 * j, 0.16, 0.045); noise(620 * j, 0.9, 0.18, 0.022, 'bandpass', 0, 1400 * j); },
  // hitting the Encore's force field: resonant glassy ping + low energy hum
  encoreShieldHit() { if (!ready() || !gap('encoreShieldHit', 70)) return; const j = jitter(0.08); tone('triangle', 1480 * j, 920 * j, 0.12, 0.04); tone('sine', 420 * j, 280 * j, 0.1, 0.03); },
  // hitting an EXPOSED DJ or booth (1.5x): crisp harmonic snap on top of the hit
  encoreExposedHit() { if (!ready() || !gap('encoreExposedHit', 70)) return; const j = jitter(0.07); tone('triangle', 1120 * j, 1680 * j, 0.09, 0.045); noise(3600 * j, 1.4, 0.05, 0.03, 'bandpass'); },
  // the Encore's new moves (act 4), all synthesized and kept low under the recording
  // the silver DJ scratching a record as he winds up: two quick strokes, back and forth
  recordScratch() { if (!ready() || !gap('recordScratch', 150)) return; const j = jitter(0.08); tone('sawtooth', 180 * j, 520 * j, 0.09, 0.04); tone('sawtooth', 520 * j, 200 * j, 0.1, 0.04, 0.09); noise(2400 * j, 3, 0.2, 0.04, 'bandpass', 0, 900); },
  // a record leaving his hand: a thin spinning whoosh
  recordThrow() { if (!ready() || !gap('recordThrow', 120)) return; const j = jitter(0.1); noise(3200 * j, 1.6, 0.22, 0.035, 'bandpass', 0, 1100 * j); tone('triangle', 900 * j, 420 * j, 0.12, 0.02); },
  // a record landing on its edge and sticking: a hard knock over a low thud
  recordStick() { if (!ready() || !gap('recordStick', 80)) return; const j = jitter(0.06); tone('square', 320 * j, 110 * j, 0.06, 0.06); noise(4200 * j, 1, 0.05, 0.06, 'highpass'); tone('sine', 140 * j, 70 * j, 0.12, 0.08); },
  // a record breaking: bright shards pattering down
  recordShatter() { if (!ready() || !gap('recordShatter', 60)) return; const j = jitter(0.06); noise(6500 * j, 1, 0.26, 0.18, 'highpass'); tone('triangle', 3000 * j, 900 * j, 0.14, 0.05); patter(6, 0.03, 0.25, 0.03); },
  // a DJ vaulting off the booth or back (B6): a short rising whoosh of air
  vaultWhoosh() { if (!ready() || !gap('vaultWhoosh', 120)) return; const j = jitter(0.08); noise(500 * j, 0.8, 0.5, 0.05, 'bandpass', 0, 2600); tone('sine', 220 * j, 420 * j, 0.3, 0.012); },
  // a DJ landing on the floor or back in the booth, on the bar line: low and short
  landThud() { if (!ready() || !gap('landThud', 120)) return; const j = jitter(0.05); tone('sine', 110 * j, 48 * j, 0.14, 0.1); noise(420 * j, 0.8, 0.07, 0.05, 'lowpass'); },
  // the crowd rising as a DJ is in the air, over `dur` s
  crowdRise(dur = 1) { if (!ready() || !gap('crowdRise', 400)) return; const d = Math.min(3, Math.max(0.3, dur)); noise(900, 0.6, d, 0.04, 'bandpass', 0, 2200); patter(8, 0.05, d * 0.8, 0.012); },
  // the gold DJ slamming his hands on the floor: a hard knock over a boom
  floorSlam() { if (!ready() || !gap('floorSlam', 300)) return; const j = jitter(0.05); tone('sine', 95 * j, 40 * j, 0.28, 0.11); noise(2600 * j, 1, 0.05, 0.07, 'highpass'); noise(380 * j, 0.8, 0.2, 0.06, 'lowpass'); },
  // both DJs shoving the Wall of sound out (the duet's roll beat): a deep push under the wall's own whomp
  wallShove() { if (!ready() || !gap('wallShove', 300)) return; const j = jitter(0.05); tone('sine', 70 * j, 38 * j, 0.4, 0.08); noise(300 * j, 0.7, 0.35, 0.05, 'lowpass', 0, 120); },
  // a flame jet along its lanes: a roar with a crackle
  flameJet() { if (!ready() || !gap('flameJet', 120)) return; const j = jitter(0.08); noise(1400 * j, 0.8, 0.45, 0.07, 'bandpass', 0, 500); noise(400, 0.7, 0.4, 0.09, 'lowpass'); patter(5, 0.05, 0.3, 0.03); },
  // the Wall of sound's Warning filling: a sub riser over `dur` s, dropping away as the wall goes
  wallSwell(dur = 2) {
    if (!ready() || !gap('wallSwell', 300)) return;
    const t = now(), d = Math.min(6, Math.max(0.5, dur)), o = ctx.createOscillator(), g = ctx.createGain(), k = pitch();
    o.type = 'sawtooth'; o.frequency.setValueAtTime(55 * k, t); o.frequency.exponentialRampToValueAtTime(220 * k, t + d);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.07 * loud, t + d); g.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.08);
    o.connect(g).connect(sfxBus); o.start(t); o.stop(t + d + 0.1);
    // (cut short: a rewind or the short-out mid-Warning fades it out)
    return () => { const n = now(); g.gain.cancelScheduledValues(n); g.gain.setTargetAtTime(0.0001, n, 0.015); try { o.stop(n + 0.1); } catch {} };
  },
  // a record taking the wall for the jelly: a crack and a drop
  wallShield() { if (!ready() || !gap('wallShield', 20)) return; const j = jitter(0.06); noise(5000 * j, 1, 0.12, 0.12, 'highpass'); tone('square', 1800 * j, 300 * j, 0.08, 0.06); tone('sine', 90 * j, 50 * j, 0.18, 0.1); },
  // a DJ bowing: a long breath out
  bowExhale() { if (!ready() || !gap('bowExhale', 300)) return; noise(1800, 0.7, 0.55, 0.05, 'bandpass', 0, 600); tone('sine', 200, 140, 0.4, 0.015); },
  // the crowd cheering a clean solo: a swell of noise with claps through it
  // (k: how big, 2 for a showstopper: louder, longer, more claps)
  crowdCheer(k = 1) { if (!ready() || !gap('crowdCheer', 800)) return; noise(1400, 0.6, 1.2 * Math.sqrt(k), 0.07 * Math.sqrt(k), 'bandpass', 0, 2200); patter(Math.round(20 * k), 0.1, Math.sqrt(k), 0.025); tone('sine', 500, 800, 0.5, 0.015, 0.1); },
  // the crowd chanting EN-CORE once: two shouted syllables a beat (`beat` s) apart, with claps under them
  crowdChant(beat = 0.47) { if (!ready() || !gap('crowdChant', 600)) return; noise(650, 1.4, 0.22, 0.06, 'bandpass', 0, 700); noise(480, 1.4, 0.34, 0.07, 'bandpass', beat, 420); patter(6, 0, 0.05, 0.025); patter(6, beat, 0.05, 0.025); },
  // the crowd clapping along, once (the Encore's last song, on the backbeat)
  crowdClap() { if (!ready() || !gap('crowdClap', 250)) return; patter(5, 0, 0.03, 0.03); },
  // an enemy hit: a short thud
  hit() { if (!ready() || !gap('hit', 30)) return; if (sample('bubble-hit', { ...EVERYDAY, rate: 0.92 + rng() * 0.16 })) return; tone('triangle', 200 * jitter(), 90, 0.06, 0.12); },
  // buff-looks.js: extra damage landing (Rolling Pin, Can Opener): a flat, heavy thud
  // Dartboard: a dart thunks in, higher with each hit in a row; a bright ding at the most
  dartHit(n = 2) { if (!ready() || !gap('dartHit', 60)) return; const j = jitter(0.05), up = 1 + Math.min(4, n - 2) * 0.12; noise(1800 * up * j, 2, 0.03, 0.05, 'bandpass'); tone('triangle', 330 * up * j, 180 * up * j, 0.07, 0.05); },
  bullseye() { if (!ready() || !gap('bullseye', 200)) return; const j = jitter(0.03); tone('sine', 1320 * j, 1320 * j, 0.25, 0.05); tone('sine', 1980 * j, 1980 * j, 0.2, 0.03, 0.04); },
  // Letter Opener: a crisp paper slice
  letterSlice() { if (!ready() || !gap('letterSlice', 90)) return; const j = jitter(0.12); noise(5200 * j, 2, 0.07, 0.06, 'bandpass', 0, 8000 * j); tone('sine', 2400 * j, 3200 * j, 0.05, 0.012); },
  bonusThud() { if (!ready() || !gap('bonusThud', 120)) return; tone('sine', 120, 55, 0.14, 0.12); noise(500, 1, 0.06, 0.1, 'lowpass'); },
  // Thimble soaking part of a hit: a small silver tink
  thimbleTink() { if (!ready() || !gap('thimbleTink', 80)) return; tone('sine', 3200, 2900, 0.12, 0.04); tone('sine', 4800, 4600, 0.08, 0.02, 0.012); },
  // a critical hit: a bright metallic shing over the thud, a falling glint after it
  heavyHit() {
    if (!ready() || !gap('heavyHit', 45)) return;
    if (sample('heavy-hit', EVERYDAY)) return;
    tone('triangle', 310 * jitter(), 80, 0.12, 0.15);
    noise(750, 1, 0.06, 0.08, 'lowpass');
  },
  multiKill() {
    if (!ready() || !gap('multiKill', 150)) return;
    if (sample('multikill', { max: 1 })) return;
    for (let i = 0; i < 4; i++) tone('sine', 250 + i * 90, 590 + i * 150, 0.09, 0.09, i * 0.055);
  },
  crit() {
    if (!ready() || !gap('crit', 60)) return;
    sfx.critBody();   // the hit itself lands heavier; the shing (recorded or not) sits on top, turned down to make room
    if (sample('crit', { vol: CRIT_SHING })) return;
    const j = jitter(0.06), k = CRIT_SHING;
    tone('triangle', 2400 * j, 1900 * j, 0.16, 0.05 * k); tone('sine', 3600 * j, 3300 * j, 0.22, 0.03 * k, 0.01);
    noise(7000 * j, 1.5, 0.07, 0.07 * k, 'highpass');
    tone('sine', 1500 * j, 900 * j, 0.12, 0.04 * k, 0.05);
  },
  // a crit's weight under its shing: a fuller, lower wet body than a hit's thud and a bright crack (always synthesized, no role)
  critBody() {
    if (!ready()) return;
    const j = jitter(0.06);
    tone('triangle', 560 * j, 240 * j, 0.11, 0.16);   // the body, mostly above 300 Hz so a phone keeps it
    tone('sine', 250 * j, 120 * j, 0.12, 0.05);      // the low half of it, felt on headphones
    noise(1400 * j, 0.9, 0.07, 0.1, 'lowpass', 0, 500 * j);   // wet slap
    noise(3400 * j, 1.1, 0.025, 0.09, 'bandpass');   // the crack
  },
  // the jelly's attack landing on an Elite or a Boss (feedback.js elite_hit): a thick wet thunk with a short
  // body, lower than a bug's thud, at most one every 100 ms so a fast jelly doesn't machine-gun it
  eliteHit() {
    if (!ready() || !gap('eliteHit', 100)) return false;
    const j = jitter(0.07);
    tone('triangle', 500 * j, 230 * j, 0.12, 0.105);
    tone('sine', 220 * j, 100 * j, 0.15, 0.045);
    noise(1300 * j, 1.1, 0.08, 0.085, 'lowpass', 0, 450 * j);
    tone('sine', 700 * j, 1100 * j, 0.035, 0.018, 0.025);   // a wet glop rising out of it
    return true;
  },
  // a hit on a hard-shelled bug (the hard-shell word): a short crisp chitin tick, very soft, on top of the thud
  shellTick() {
    if (!ready() || !gap('shellTick', 40)) return;
    const j = jitter(0.1);
    noise(4600 * j, 2.5, 0.018, 0.03, 'bandpass');
    tone('triangle', 2900 * j, 2300 * j, 0.022, 0.012);
  },
  // a plain ring going off round the jelly (gadgets.js ring with no look of its own), once per ring:
  // 'cold' (it Chills or freezes) a glassy ring, 'gust' (it shoves) an airy whoomp, 'plain' a soft wet whoomp
  ringPulse(kind = 'plain') {
    if (!ready() || !gap('ring-' + kind, 120)) return;
    const j = jitter(0.05);
    if (kind === 'cold') {
      tone('sine', 2093 * j, 2060 * j, 0.32, 0.022); tone('sine', 3140 * j, 3100 * j, 0.24, 0.014, 0.008);
      tone('sine', 4710 * j, 4650 * j, 0.14, 0.007, 0.014);
      noise(6500 * j, 1, 0.09, 0.025, 'highpass');
      noise(900 * j, 1, 0.08, 0.03, 'lowpass', 0, 400 * j);   // a soft pad under the glass
    } else if (kind === 'gust') {
      noise(700 * j, 1.1, 0.22, 0.06, 'bandpass', 0, 1900 * j);
      tone('sine', 330 * j, 190 * j, 0.14, 0.035);
    } else {
      noise(1300 * j, 0.9, 0.18, 0.06, 'lowpass', 0, 380 * j);
      tone('triangle', 380 * j, 190 * j, 0.14, 0.045);
      tone('sine', 700 * j, 1050 * j, 0.04, 0.01, 0.05);   // a wet lip at its end
    }
  },
  // an enemy dies: a crunchy squish; bigger for bigger things
  kill(size = 1) {
    if (!ready() || !gap('kill', 35)) return;
    const R = { ...EVERYDAY, rate: 0.94 + rng() * 0.12 };
    // the jelly type's own kill (only its pack is in): Normal, Summoner, Plunder and Tentacle kills land here; a bigger bug, lower
    const T = { ...R, rate: R.rate * (size > 1.3 ? 0.85 : 1) };
    if (sample('normal-kill', T)) return; if (sample('summoner-kill', T)) return; if (sample('plunder-kill', T)) return; if (sample('tentacle-kill', T)) return;
    if (size > 1.3) { if (sample('kill-big', R)) return; } else if (sample('kill', R)) return;
    const j = jitter(0.1);
    noise(900 * j, 1.2, 0.12 + size * 0.05, 0.28, 'lowpass', 0, 200);
    tone('square', 180 * j / size, 50, 0.1 + size * 0.04, 0.08);
    tone('sine', 520 * j, 1040 * j, 0.08, 0.06, 0.03);
  },
  // cartoon electrocution death: rapid 60 Hz buzz + crispy high-pass crackle snaps
  deathZap(big = false) {
    if (!ready() || !gap('deathZap', 65)) return;
    if (sample('lightning-kill', { ...EVERYDAY, rate: big ? 0.85 : 1 })) return;   // the Lightning Jelly's own kill
    const j = jitter(0.1), d = big ? 0.8 : 1;
    tone('square', 120 * j * d, 95 * d, 0.18, 0.05);
    for (let k = 0; k < 3; k++) tone('sawtooth', 60 * j * d, 58 * d, 0.055, 0.1 * (1 - k * 0.2), k * 0.06);
    noise(6500 * j, 0.9, 0.025, 0.22, 'highpass');
    for (let k = 0; k < 4; k++) noise((4800 + Math.random() * 3200) * j, 1.5, 0.015, 0.12 * (1 - k * 0.18), 'highpass', 0.02 + k * 0.045 + Math.random() * 0.015);
  },
  // cartoon wet/rubber squish-splat for Pogo Stomp / Brick / Wind wall-slam
  deathPancake(big = false) {
    if (!ready() || !gap('deathPancake', 60)) return;
    const j = jitter(0.12), d = big ? 0.8 : 1;
    noise(1200 * j * d, 1.0, 0.14, 0.22, 'lowpass', 0, 260);
    noise(3400 * j, 1.5, 0.03, 0.14, 'bandpass');
    tone('triangle', (big ? 240 : 320) * j * d, 65 * d, 0.12, 0.14);
    tone('sine', 190 * j * d, 480 * j * d, 0.08, 0.08, 0.05);
    tone('sine', 440 * j * d, 140 * d, 0.09, 0.06, 0.11);
    patter(3, 0.05, 0.12, 0.03);
  },
  // elastic upward bloop-pop for Balloon Pop / eye pop
  deathPop(big = false) {
    if (!ready() || !gap('deathPop', 55)) return;
    const j = jitter(0.12), d = big ? 0.82 : 1;
    tone('sine', 260 * j * d, 920 * j * d, 0.075, 0.12);
    tone('triangle', 680 * j * d, 1560 * j * d, 0.045, 0.1, 0.045);
    noise(4800 * j, 1.4, 0.025, 0.18, 'highpass', 0.045);
    tone('sine', 1100 * j * d, 1850 * j * d, 0.035, 0.05, 0.085);
  },
  // tiny delayed high-pitched tink/clack taps synced to bouncing shells, antlers, and pushpins
  partClatter(n = 2) {
    if (!ready() || !gap('partClatter', 70)) return;
    const j = jitter(0.12), count = Math.max(1, Math.min(3, Math.round(n)));
    for (let k = 0; k < count; k++) {
      const t = 0.18 + k * 0.05 + Math.random() * 0.025;
      const f = (2400 + Math.random() * 1900) * j;
      const v = 0.042 * (1 - k * 0.22);
      tone('triangle', f, f * 0.86, 0.055, v, t);
      noise(f * 1.4, 3.5, 0.014, v * 0.9, 'bandpass', t);
    }
  },
  controllerCharge(rumble = false, duration = 0.6) {
    if (!ready() || !gap('controllerCharge', 100)) return;
    if (sample('controller-charge', { urgent: true, rate: rumble ? 0.85 : 1 })) return;   // the recorded sweep rides over the synthesized build-up
    const j = jitter(0.08);
    tone(rumble ? 'sawtooth' : 'triangle', (rumble ? 55 : 220)*j, (rumble ? 150 : 750)*j, duration, rumble ? 0.035 : 0.045);
    noise(rumble ? 180 : 1600, 2, duration, 0.025, 'bandpass', 0, rumble ? 600 : 3200);
  },
  controllerLock() { if (!ready()) return; const j = jitter(); tone('square', 900*j, 900*j, 0.025, 0.035); tone('sine', 1350*j, 1350*j, 0.04, 0.025, 0.035); },
  controllerFire() {
    if (!ready()) return; const j = jitter(0.1);
    if (sample('controller-click', { urgent: true })) return;
    noise(4200*j, 2, 0.025, 0.12, 'highpass'); tone('triangle', 340*j, 100*j, 0.08, 0.08);
    noise(1400*j, 2, 0.14, 0.05, 'bandpass', 0.02, 4200);
  },
  controllerContact() {
    if (!ready() || !gap('controllerContact', 45)) return; const j = jitter(0.12);
    noise(2700*j, 3, 0.035, 0.07, 'bandpass');
    [0, 1].forEach(i => tone('triangle', (1200+i*430)*j, (700+i*260)*j, 0.045, 0.022, 0.025+i*0.025));
  },
  // a symbol landing on the jelly (controllerContact is its click on the floor, hit or miss)
  controllerHit() {
    if (!ready()) return; const j = jitter(0.12);
    if (sample('controller-hit', { urgent: true })) return;
    tone('sine', 180*j, 70*j, 0.08, 0.09);
  },
  controllerRumble() {
    if (!ready()) return; const j = jitter(0.1);
    if (sample('controller-slam', { urgent: true })) return;
    noise(1700*j, 1, 0.035, 0.18, 'highpass'); tone('sine', 135*j, 35*j, 0.24, 0.18);
    noise(170*j, 1.4, 0.24, 0.09, 'lowpass', 0.015, 60);
    for (let i = 0; i < 4; i++) noise((700+i*350)*j, 3, 0.035, 0.025, 'bandpass', 0.06+i*0.035);
  },
  // Stick Drift Dash windup: a rising servo whine and plastic stick click
  controllerDriftWind() {
    if (!ready() || !gap('controllerDriftWind', 300)) return; const j = jitter(0.08);
    tone('square', 920*j, 620*j, 0.025, 0.05);
    tone('sawtooth', 180*j, 520*j, 0.6, 0.035, 0.02);
    noise(2400*j, 2, 0.12, 0.03, 'bandpass', 0.05);
  },
  // Stick Drift Dash release: a sharp plastic skid and impact snap
  controllerDrift() {
    if (!ready() || !gap('controllerDrift', 200)) return; const j = jitter(0.1);
    tone('sine', 220*j, 70*j, 0.18, 0.14);
    noise(2800*j, 1.1, 0.28, 0.12, 'bandpass', 0, 900*j);
    noise(4800*j, 1.5, 0.08, 0.08, 'highpass', 0.02);
  },
  // the Mug flinging coffee: a slosh off the rim, then the whoosh of it flying
  mugLob() {
    if (!ready() || !gap('mugLob', 90)) return; const j = jitter(0.12);
    if (sample('mug-lob')) return;
    noise(2400*j, 2, 0.03, 0.08, 'bandpass'); tone('sine', 360*j, 210*j, 0.07, 0.05);
    noise(900*j, 1.2, 0.3, 0.035, 'bandpass', 0.03, 2600*j);
  },
  // coffee landing: a wet slap, a thud, drops pattering round it (louder on the jelly)
  mugSplash(hit = false) {
    if (!ready() || !gap('mugSplash', 70)) return; const j = jitter(0.14), k = hit ? 1 : 0.6;
    if (sample('mug-splash', { vol: k, urgent: hit })) return;
    noise(3800*j, 1, 0.04, 0.16*k, 'highpass'); tone('sine', 170*j, 60, 0.12, 0.12*k);
    noise(800*j, 0.9, 0.14, 0.08*k, 'lowpass', 0.01, 220);
    for (let i = 0; i < 3; i++) noise((2200 + Math.random()*1800)*j, 4, 0.015, 0.04*k, 'bandpass', 0.05 + i*0.04 + Math.random()*0.02);
  },
  // the Mug tipping out its wave: a heavy glug, then the pour running out
  mugPour() {
    if (!ready() || !gap('mugPour', 200)) return; const j = jitter(0.1);
    if (sample('mug-pour', { urgent: true })) return;
    tone('sine', 240*j, 120*j, 0.12, 0.1); noise(1200*j, 1, 0.05, 0.1, 'bandpass');
    noise(1800*j, 0.8, 0.8, 0.07, 'bandpass', 0.04, 700*j);
    for (let i = 0; i < 4; i++) tone('sine', (300 + i*40)*j, 180*j, 0.06, 0.04, 0.12 + i*0.13);
  },
  // Espresso Ring: ceramic spoon clink + swirling coffee whoosh
  mugStir(release = false) {
    if (!ready() || !gap('mugStir', release ? 150 : 220)) return; const j = jitter(0.1);
    if (!release) {
      tone('triangle', 2600*j, 2100*j, 0.05, 0.045);
      tone('sine', 1400*j, 1800*j, 0.06, 0.03, 0.07);
      noise(1500*j, 1.8, 0.16, 0.035, 'bandpass', 0.02, 2400*j);
    } else {
      tone('triangle', 2900*j, 2400*j, 0.07, 0.07);
      tone('sine', 210*j, 95*j, 0.2, 0.11);
      noise(2200*j, 1.0, 0.35, 0.1, 'bandpass', 0.01, 900*j);
    }
  },
  // standing in something scalding: a short sizzle
  scald() { if (!ready() || !gap('scald', 220)) return; const j = jitter(0.15); noise(6000*j, 1, 0.12, 0.05, 'highpass'); noise(2400*j, 3, 0.05, 0.03, 'bandpass', 0.03); },
  // the sun (sunrise.js): stepping into it, a sharp hiss with a crackle; standing in it, a low
  // sizzle (a warm hiss and a few spits), every one a little different
  sunIn() { if (!ready() || !gap('sunIn', 400)) return; const j = jitter(0.12); noise(5200*j, 1.2, 0.22, 0.05, 'highpass'); noise(1400*j, 2, 0.3, 0.035, 'bandpass', 0.02, 900*j); patter(3, 0.03, 0.15, 0.025); },
  sunSizzle() { if (!ready() || !gap('sunSizzle', 250)) return; const j = jitter(0.18); noise(1100*j, 0.9, 0.45, 0.022, 'bandpass', 0, 800*j); noise(4200*j, 2.5, 0.2, 0.01, 'bandpass', 0.05); patter(2, 0.04, 0.3, 0.015); },
  // the Sourmere's plants and pools (mire-hazards.js, mire-animals.js): all small, wet and close, and none of them louder than the jelly being flung (`thrown`)
  claspTwitch() { if (!ready() || !gap('claspTwitch', 110)) return; const j = jitter(0.12); tone('triangle', 620*j, 880*j, 0.04, 0.03); noise(2600*j, 3, 0.03, 0.014, 'bandpass', 0.035); },   // a hair touched: the trap flinches
  claspSnap() { if (!ready() || !gap('claspSnap', 90)) return; const j = jitter(0.1); noise(1900*j, 0.8, 0.05, 0.058, 'bandpass', 0, 600*j); tone('sine', 250*j, 85, 0.12, 0.058); for (let i = 0; i < 4; i++) noise((3000 + i*350)*j, 5, 0.016, 0.026, 'bandpass', 0.022 + i*0.012); tone('sine', 420*j, 300*j, 0.14, 0.018, 0.07); },   // two wet leaves clap shut, and the teeth close one after another
  swellPop() { if (!ready() || !gap('swellPop', 80)) return; const j = jitter(0.14); tone('sine', 420*j, 95, 0.13, 0.062); noise(2600*j, 0.7, 0.045, 0.045, 'bandpass', 0, 900*j); noise(1300*j, 0.8, 0.55, 0.035, 'bandpass', 0.03, 480*j); for (let i = 0; i < 3; i++) { const f = (420 + Math.random()*380)*j; tone('sine', f, f*1.6, 0.045, 0.018, 0.12 + i*0.07); } },   // a tight skin goes, and the gas sighs out through what is left
  dewStick() { if (!ready() || !gap('dewStick', 160)) return; const j = jitter(0.12); noise(850*j, 1.4, 0.07, 0.035, 'bandpass', 0, 420*j); tone('sine', 330*j, 210*j, 0.11, 0.035); tone('sine', 520*j, 610*j, 0.07, 0.012, 0.07); },   // a drop of glue takes hold
  dewSnap() { if (!ready() || !gap('dewSnap', 70)) return; const j = jitter(0.14); tone('triangle', 480*j, 1350*j, 0.055, 0.035); noise(3400*j, 2, 0.025, 0.026, 'bandpass', 0.035); tone('sine', 900*j, 700*j, 0.09, 0.012, 0.05); },   // a strand of it stretched till it lets go
  gulp() { if (!ready() || !gap('gulp', 220)) return; const j = jitter(0.1); tone('sine', 340*j, 105*j, 0.13, 0.072); noise(520*j, 0.9, 0.1, 0.04, 'lowpass', 0.02, 200); tone('sine', 150*j, 260*j, 0.09, 0.045, 0.15); tone('sine', 420*j, 640*j, 0.05, 0.016, 0.24); },   // swallowed: down it goes, and a bubble comes back up
  sourSizzle() { if (!ready() || !gap('sourSizzle', 240)) return; const j = jitter(0.16); noise(3600*j, 0.9, 0.34, 0.022, 'bandpass', 0, 2300*j); noise(900*j, 1, 0.3, 0.018, 'bandpass', 0.02, 600*j); for (let i = 0; i < 3; i++) { const f = (700 + Math.random()*700)*j; tone('sine', f, f*1.5, 0.03, 0.012, 0.03 + Math.random()*0.24); } },   // in sour water: a fizz with small bubbles in it, wetter than sunSizzle
  moth() { if (!ready() || !gap('moth', 260)) return; const j = jitter(0.15); for (let i = 0; i < 6; i++) noise((820 + 90*(i % 2))*j, 1.2, 0.03, 0.05*(1 - i*0.1), 'bandpass', i*0.036*j); noise(4200*j, 1.5, 0.18, 0.012, 'bandpass', 0.02); },   // dusty wings, a few beats of them
  // a sub drop falling away under a swelling hiss: the stage door's moment (concert-dressing.js)
  bassDrop() { if (!ready() || !gap('bassDrop', 1000)) return; const j = jitter(0.05); tone('sine', 120*j, 38, 0.5, 0.22); tone('triangle', 240*j, 76, 0.5, 0.05); noise(600*j, 0.8, 0.45, 0.025, 'bandpass', 0, 2400*j); },
  claspTense() { if (!ready() || !gap('claspTense', 200)) return; const j = jitter(0.1); tone('triangle', 240*j, 520*j, 0.15, 0.03); noise(1100*j, 5, 0.14, 0.02, 'bandpass', 0, 2200*j); },   // a Clasp drawing itself up, just before `claspSnap`
  // the Kettle charging its steam ball: a whistle climbing over the second, a hiss swelling under it, a boiling rattle
  kettleCharge() {
    if (!ready() || !gap('kettleCharge', 400)) return; const j = jitter(0.08);
    if (sample('kettle-charge', { urgent: true })) return;
    tone('sine', 900*j, 2600*j, 1.0, 0.035); tone('sine', 1800*j, 5200*j, 1.0, 0.012);
    noise(3000*j, 0.8, 1.0, 0.05, 'bandpass', 0, 7000*j);
    for (let i = 0; i < 8; i++) noise((1500 + Math.random()*1500)*j, 3, 0.03, 0.02 + i*0.006, 'bandpass', i*0.12);
  },
  // a gust of the steam ball bursting: a whump of steam and a hiss (the first, as it lands, heavier); a sizzle on you
  kettleGust(hit = false, first = false) {
    if (!ready()) return; const j = jitter(0.15), k = first ? 1 : 0.6;
    tone('sine', (first ? 110 : 160)*j, 50, 0.16, 0.12*k); noise(900*j, 1, 0.12, 0.12*k, 'bandpass', 0, 2600*j);
    noise(5200*j, 0.8, 0.3, 0.06*k, 'highpass', 0.02);
    if (hit) noise(6500*j, 1, 0.2, 0.06, 'highpass', 0.03);
  },
  // the Kettle firing its steam ball: a crack as it vents, a roaring hiss that falls away, spits of water
  kettleBlast() {
    if (!ready() || !gap('kettleBlast', 300)) return; const j = jitter(0.1);
    if (sample('kettle-blast', { urgent: true })) return;
    noise(5200*j, 0.8, 0.04, 0.2, 'highpass'); tone('sine', 140*j, 55, 0.18, 0.14);
    noise(3600*j, 0.7, 0.95, 0.12, 'bandpass', 0.02, 1400*j);
    for (let i = 0; i < 5; i++) noise((3000 + Math.random()*3000)*j, 4, 0.012, 0.05, 'bandpass', 0.1 + i*0.16 + Math.random()*0.05);
  },
  // Pressure Whistle Sweep windup: rising high-pitched tea-kettle whistle
  kettleWhistleWind() {
    if (!ready() || !gap('kettleWhistleWind', 400)) return; const j = jitter(0.06);
    tone('sine', 1200*j, 2900*j, 0.72, 0.04);
    tone('triangle', 2400*j, 5400*j, 0.72, 0.014);
    noise(3600*j, 1.2, 0.7, 0.04, 'bandpass', 0, 6200*j);
  },
  // Pressure Whistle Sweep release: pressurized sweeping steam jet
  kettleWhistleJet() {
    if (!ready() || !gap('kettleWhistleJet', 300)) return; const j = jitter(0.08);
    tone('sine', 2700*j, 1900*j, 0.5, 0.035);
    noise(4200*j, 0.7, 0.55, 0.13, 'bandpass', 0, 2200*j);
    noise(6400*j, 1.0, 0.45, 0.07, 'highpass', 0.02);
  },
  // the Kettle's lid popping: a clank, a boiling burble, the drops whooshing up
  kettlePop() {
    if (!ready() || !gap('kettlePop', 200)) return; const j = jitter(0.1);
    if (sample('kettle-pop', { urgent: true })) return;
    tone('triangle', 1500*j, 1100*j, 0.09, 0.06); noise(4200*j, 2, 0.03, 0.12, 'bandpass');
    for (let i = 0; i < 4; i++) tone('sine', (220 + Math.random()*160)*j, 400*j, 0.05, 0.05, 0.03 + i*0.05);
    noise(800*j, 1, 0.35, 0.06, 'bandpass', 0.05, 2800*j);
  },
  // a boiling drop landing: a plop, a thud, a sizzle and spatter
  kettleDrop(hit = false) {
    if (!ready() || !gap('kettleDrop', 60)) return; const j = jitter(0.15), k = hit ? 1 : 0.6;
    if (sample('kettle-drop', { vol: k, urgent: hit })) return;
    noise(2600*j, 3, 0.03, 0.12*k, 'bandpass'); tone('sine', 200*j, 80, 0.1, 0.1*k);
    noise(6500*j, 1, 0.25, 0.05*k, 'highpass', 0.02);
    for (let i = 0; i < 2; i++) noise((3000 + Math.random()*2000)*j, 4, 0.012, 0.04*k, 'bandpass', 0.06 + i*0.05);
  },
  // XP collected: a chime that climbs with continuous collection
  xp(chain = 0, big = false) {
    if (!ready() || !gap('xp', 45)) return;
    const step = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24][Math.min(10, Math.max(0, Math.floor(chain)))];
    if (big) { if (sample('xp-big', { max: 3 })) return; }
    else if (sample('xp-pickup', { vol: 1 - 0.039 * Math.min(10, Math.max(0, chain)), index: Math.max(0, Math.min(10, Math.floor(chain))), max: 3 })) return;
    const f = 880 * Math.pow(2, step / 12);
    tone('sine', f, f, 0.12, 0.08);
    tone('triangle', f * 2, f * 2, 0.06, 0.03, 0.01);
    if (big) tone('sine', f / 2, f / 2, 0.16, 0.045);
  },
  // you get hurt: a low wobbly bonk, deeper and heavier the harder the hit (weight 0..1)
  hurt(weight = 0) {
    if (!ready() || !gap('hurt', 150)) return;
    const w = Math.min(1, Math.max(0, weight));
    makeRoom();
    if (w >= 7 / 9) { if (sample('hurt-heavy', { urgent: true })) return; }
    else if (sample('hurt', { urgent: true, vol: 1 + 0.2 * w })) return;
    tone('sawtooth', 220 - 50 * w, 70 - 20 * w, 0.22 + 0.08 * w, 0.14 + 0.04 * w);
    noise(400 - 100 * w, 1, 0.15 + 0.06 * w, 0.15 + 0.05 * w, 'lowpass');
    if (w > 0.3) tone('sine', 110, 42, 0.14 + 0.06 * w, 0.12 * w);
  },
  lowHealth() {
    if (!ready() || !gap('lowHealth', 2400)) return;
    makeRoom(0.97);
    if (sample('low-health', { urgent: true, steady: true })) return;
    for (const t of [0, 0.16, 0.61, 0.78]) tone('sine', 178, 82, 0.16, 0.1, t);
  },
  heal() {
    if (!ready() || !gap('heal', 600)) return;
    makeRoom();
    if (sample('heal', { urgent: true })) return;
    tone('sine', 330, 660, 0.24, 0.05);
    tone('sine', 495, 990, 0.28, 0.035, 0.08);
  },
  // level up / treasure: a bright arpeggio
  levelUp() { if (!ready()) return; if (sample('level-up', { urgent: true })) return; [0, 4, 7, 12].forEach((s, i) => tone('triangle', 523 * Math.pow(2, s / 12), 523 * Math.pow(2, s / 12), 0.18, 0.12, i * 0.07)); },
  treasure() { if (!ready()) return; if (sample('treasure-pickup', { urgent: true })) return; [0, 7, 12, 16, 19].forEach((s, i) => tone('sine', 660 * Math.pow(2, s / 12), 660 * Math.pow(2, s / 12), 0.25, 0.1, i * 0.06)); },
  // the menus and reward screens (ui.js, creator.js, main.js): small and soft
  tap() { if (!ready() || !gap('tap', 40)) return; if (sample('menu-tap')) return; tone('sine', 900 * jitter(0.04), 640, 0.05, 0.05); },
  // subtle blown-glass UI micro-interaction cues (ui-juice.js): pitch-tiered hover chime & droplet press
  uiHover(tier = 0) {
    if (!ready() || !gap('uiHover', 45)) return;
    if (sample('hover', { max: 2 })) return;
    const f = 980 * Math.pow(2, ([0, 2, 4, 7][Math.max(0, Math.min(3, tier))] || 0) / 12) * jitter(0.03);
    tone('sine', f, f * 1.06, 0.045, 0.022);
  },
  uiPress(primary = false) {
    if (!ready() || !gap('uiPress', 50)) return;
    if (primary) { if (sample('confirm')) return; }
    else if (sample('press')) return;
    const f = (primary ? 540 : 720) * jitter(0.04);
    tone('triangle', f, f * (primary ? 1.45 : 0.86), primary ? 0.085 : 0.055, primary ? 0.055 : 0.035);
    if (primary) tone('sine', f * 2, f * 2.15, 0.09, 0.028, 0.02);
  },
  deal(delay = 0) { if (!ready()) return; if (sample('card-deal', { delay })) return; noise(2600 * jitter(0.1), 1.2, 0.09, 0.035, 'bandpass', delay, 900); },
  // a pick card landing, grander the rarer: tier 0 Common … 3 Legendary
  reveal(tier = 0, delay = 0) {
    if (!ready()) return;
    if (tier === 0) if (sample('reveal-0', { delay, urgent: true })) return;
    if (tier === 1) if (sample('reveal-1', { delay, urgent: true })) return;
    if (tier === 2) if (sample('reveal-2', { delay, urgent: true })) return;
    if (tier === 3) if (sample('reveal-3', { delay, urgent: true })) return;
    [[0], [0, 7], [0, 4, 7, 12], [0, 4, 7, 12, 16, 19]][tier].forEach((s, i) => { const f = 784 * Math.pow(2, s / 12); tone('triangle', f, f, 0.25 + tier * 0.1, 0.04 + tier * 0.012, delay + i * 0.045); });
    if (tier === 3) noise(7000, 1, 0.6, 0.03, 'highpass', delay + 0.1);
  },
  // the reward spin (spin-screen.js): the lever pulled; the reels' ticks, a list per reel of seconds from
  // now when a cell crosses the payline (a new call replaces the last schedule, [] cancels it); a reel
  // landing (tier 0 Common … 3 Legendary)
  spinLever(down = 0.25) {                                 // down: s until the lever bottoms out (--spin-lever)
    if (!ready()) return;
    if (sample('reel-lever', { steady: true, rate: 0.25 / Math.max(0.1, down) })) return;
    noise(500, 0.8, 0.12, 0.05, 'lowpass');                  // the grip
    tone('triangle', 150, 70, 0.14, 0.12, down);             // the clunk as it bottoms out
    noise(1800, 1, 0.05, 0.05, 'bandpass', down);
  },
  spinTick(reels) {
    stopTicker();
    if (!ready()) return;
    let last = -1;
    const times = reels.flat().sort((a, b) => a - b).filter((t) => t - last >= TICK_GAP && (last = t, true));   // a fast reel's cells blur into one buzz
    if (!times.length) return;
    if (sample('reel-tick', { ticks: times })) return;
    const t0 = now(), s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noiseBuf; s.loop = true;                      // one voice for the whole roll, a gain event per tick
    f.type = 'bandpass'; f.Q.value = 3;
    g.gain.value = 0.0001;
    times.forEach((t, i) => {
      f.frequency.setValueAtTime((2000 + 1500 * (i / times.length) * (i / times.length)) * pitch(), t0 + t);   // brighter as the reel slows
      g.gain.setValueAtTime(0.14 * loud, t0 + t);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + t + 0.022);
    });
    s.connect(f).connect(g).connect(sfxBus);
    s.start(t0);
    s.stop(t0 + times[times.length - 1] + 0.05);
    ticker = { s, g };
  },
  spinStop(tier = 0, delay = 0) {
    if (!ready()) return;
    if (tier === 0) { if (sample('stop-0', { delay })) return; }
    if (tier === 1) { if (sample('stop-1', { delay })) return; }
    if (tier === 2) { if (sample('stop-2', { delay })) return; }
    if (tier === 3) { if (sample('stop-3', { delay })) return; }
    const f = 120 * Math.pow(2, tier * 3 / 12);              // a thunk, pitched up by rarity
    tone('sine', f * 1.8, f, 0.16, 0.1, delay);
    noise(900 + tier * 500, 1, 0.05, 0.06, 'bandpass', delay);
    if (tier >= 2) tone('triangle', f * 8, f * 8, 0.18 + tier * 0.05, 0.025, delay + 0.03);
    if (tier === 3) noise(7000, 1, 0.3, 0.02, 'highpass', delay + 0.04);
  },
  pick() { if (!ready()) return; if (sample('menu-pick')) return; tone('sine', 320, 140, 0.12, 0.16); noise(900, 1, 0.05, 0.06, 'lowpass'); },
  // a Treasure taken again goes up to level n: a breath in, then a chime that climbs, a step higher for each level
  treasureLevel(n = 2) {
    if (!ready()) return;
    const k = Math.pow(2, (Math.min(n, 5) - 2) * 2 / 12);
    noise(700, 1, 0.24, 0.05, 'bandpass', 0, 4200); tone('sine', 220 * k, 660 * k, 0.24, 0.07);
    [0, 4, 7, 12].forEach((s, i) => { const f = 587 * k * Math.pow(2, s / 12); tone('triangle', f, f, 0.3 + i * 0.06, 0.06, 0.2 + i * 0.055); tone('sine', f * 2, f * 2, 0.22, 0.025, 0.2 + i * 0.055); });
  },
  burn() { if (!ready()) return; if (sample('discard')) return; noise(3200, 0.7, 0.38, 0.03, 'highpass', 0.06, 1200); },
  // a number counting up (k 0..1: how far along), then where it lands
  count(k = 0) { if (!ready() || !gap('count', 45)) return; const f = 520 * (1 + k); tone('square', f, f, 0.025, 0.02); },
  counted() { if (!ready()) return; tone('sine', 523, 523, 0.3, 0.09); tone('sine', 1046, 1046, 0.22, 0.07, 0.02); },
  buy() { if (!ready()) return; if (sample('buy')) return; [0, 7, 12].forEach((s, i) => tone('sine', 1320 * Math.pow(2, s / 12), 1320 * Math.pow(2, s / 12), 0.16, 0.06, i * 0.06)); noise(6000, 1, 0.2, 0.03, 'highpass', 0.14); },
  award() {
    if (!ready()) return;
    if (sample('award', { urgent: true })) return;
    [0, 4, 7, 12, 16].forEach((s, i) => { const f = 392 * Math.pow(2, s / 12); tone('triangle', f, f, 0.9, 0.06, i * 0.08); });
    noise(7000, 1, 1.1, 0.035, 'highpass', 0.3);
  },
  // a Trident earned (the Deep End's win-screen moment): one low, warm bell in the golden-award family, a fifth and an octave over it, and a soft shimmer
  trident() {
    if (!ready()) return;
    [[0, 0.5], [7, 0.3], [12, 0.22]].forEach(([s, v], i) => { const f = 147 * Math.pow(2, s / 12); tone('triangle', f, f, 1.6, 0.09 * v * 2, i * 0.04); tone('sine', f * 2, f * 2, 1.1, 0.03 * v * 2, i * 0.04); });
    noise(5200, 1, 0.9, 0.018, 'highpass', 0.12);
  },
  stamp() { if (!ready()) return; tone('sine', 140, 50, 0.3, 0.3); noise(500, 1, 0.12, 0.12, 'lowpass'); },
  // a treasure chest, in two beats (pickups.js): it strains with a wooden creak while it
  // shakes, then the lid pops with a thump and a little jingle. kind 1 (an Elite's chest)
  // creaks for longer and rings higher; every jingle note is jittered so repeats differ
  podTouch() {
    if (!ready()) return;
    tone('sine', 178, 61, 0.135, 0.22);
    noise(610, 1.6, 0.075, 0.055, 'bandpass', 0, 230);
  },
  bloom(tier = 0) {
    if (!ready()) return;
    const f = 570 + 155 * tier;
    tone('sine', f * 0.85, f, 0.19, 0.075);
    tone('sine', f * 2.02, f * 2, 0.27, 0.025, 0.022);
  },
  chestCreak(kind = 0) { if (!ready()) return; if (sample('chest-creak', { rate: kind ? 0.8 : 1 })) return; const d = kind ? 0.4 : 0.12; noise(320, 7, d, 0.045, 'bandpass', 0, 150); tone('sawtooth', 130, 65, d, 0.028); },
  // a scheduled Treasure turning up in the room (pickups.js show): a rising glassy shimmer, louder than the pings after it
  treasureAppear() { if (!ready() || !gap('treasureAppear', 300)) return; [0, 4, 7, 12, 16].forEach((s, i) => { const f = 880 * Math.pow(2, s / 12); tone('sine', f, f * 1.01, 0.5 - i * 0.03, 0.11, i * 0.07); }); tone('triangle', 440, 1320, 0.3, 0.07); noise(7000, 1, 0.35, 0.05, 'highpass', 0.05); },
  // a wave running up the sand for `up` s with the jelly on it, and drawing back for `back` s (act-arrival.js)
  waveIn(up = 1.5, back = 2) { if (!ready() || !gap('waveIn', 500)) return; const j = jitter(0.05); swell('noise', [360 * j, 900 * j, 1500 * j], up, 0.2, { peak: 0.85, q: 0.6 }); patter(14, up * 0.5, up * 0.9, 0.035); swell('noise', [1700 * j, 1100 * j, 420 * j], back, 0.09, { peak: 0.25, q: 0.8, delay: up }); },
  // the corruption creeping in over a Treasure's light, `secs` long: dry and low, closing (blight-creep.js)
  blightCreep(secs = 2) { if (!ready() || !gap('blightCreep', 300)) return; const j = jitter(0.05); swell('noise', [520 * j, 300 * j, 190 * j], secs, 0.05, { peak: 0.8, q: 1.4 }); patter(9, 0.25, secs * 0.85, 0.03); tone('triangle', 92 * j, 58 * j, secs, 0.05); },
  // a Blight (blights.js): dry and hard, something brittle with a hollow in it. It pushes up out of the ground (0.9 s)
  blightRise() { if (!ready() || !gap('blightRise', 300)) return; const j = jitter(0.05); grind([240 * j, 420 * j, 300 * j], 0.85, 0.2, { peak: 0.5, from: 14, to: 34 }); tone('triangle', 70 * j, 118 * j, 0.7, 0.16); [0.16, 0.33, 0.47, 0.6, 0.72].forEach((at, i) => noise((900 + 240 * i) * j, 2.2, 0.03, 0.22, 'bandpass', at)); },
  // ... cracks (i 0..2: each hit opens it further, so it splits lower and longer, and what is inside rings clearer through the gap)
  blightCrack(i = 0) {
    if (!ready() || !gap('blightCrack', 80)) return; const j = jitter(0.06);
    noise(2300 * j, 1.1, 0.03, 0.5, 'bandpass'); noise((1250 - 170 * i) * j, 1.5, 0.09 + 0.02 * i, 0.42, 'bandpass', 0.008, 480); tone('triangle', (330 - 50 * i) * j, 90, 0.11, 0.26); [0.05, 0.085, 0.14].slice(0, i + 1).forEach((at) => noise(1700 * j * jitter(0.2), 2.4, 0.022, 0.26, 'bandpass', at));
    patter(4 + 2 * i, 0.1, 0.25, 0.045); [0, 7].forEach((s, k) => tone('sine', 660 * 2 ** ((s + 2 * i) / 12), 660 * 2 ** ((s + 2 * i) / 12), 0.4, 0.018 * (i + 1), 0.05 + 0.05 * k));
  },
  // ... and bursts: one heavy split, its pieces coming down, and the Treasure's shimmer let out of it
  blightBreak() {
    if (!ready() || !gap('blightBreak', 200)) return; const j = jitter(0.04);
    noise(1900 * j, 0.8, 0.05, 0.7, 'bandpass'); noise(760 * j, 0.9, 0.26, 0.6, 'bandpass', 0.006, 190); tone('triangle', 210 * j, 52, 0.3, 0.42); swell('noise', [3200 * j, 900 * j], 0.5, 0.2, { delay: 0.03, peak: 0.1, q: 0.7 });
    [0.16, 0.24, 0.31, 0.42, 0.55].forEach((at, i) => noise((1500 - 160 * i) * jitter(0.15), 2, 0.03, 0.2 - 0.025 * i, 'bandpass', at)); patter(9, 0.15, 0.6, 0.05);
    [0, 4, 7, 12, 16].forEach((s, i) => { const f = 660 * 2 ** (s / 12); tone('sine', f, f * 1.01, 0.6, 0.06, 0.12 + i * 0.06); });
  },
  // the light that runs ahead of a Treasure (treasure-seed.js): four soft notes climbing to the shimmer it turns up with
  seedRun(secs) { if (!ready()) return; [-12, -8, -5, -3].forEach((s, i) => { const f = 880 * Math.pow(2, s / 12); tone('sine', f, f, 0.7, 0.04 + i * 0.013, secs * i / 4); tone('sine', f * 2, f * 2, 0.4, 0.01, secs * i / 4); }); },
  // the minimap's ping for a Treasure waiting in the room: small and high, climbing as its time runs out (u 0..1)
  treasurePing(u = 0) { if (!ready() || !gap('treasurePing', 250)) return; const f = 1318 * Math.pow(2, u * 5 / 12); tone('sine', f, f, 0.22, 0.05); tone('sine', f * 2, f * 2, 0.12, 0.018); },
  chestPop(kind = 0) { if (!ready()) return; if (sample('chest-pop', { urgent: true })) return; tone('sine', 150, 45, 0.16, 0.3); noise(1000, 1, 0.07, 0.09); const base = kind ? 1560 : 1240; [0, 4, 7, 12].forEach((s, i) => { const f = base * Math.pow(2, s / 12) * jitter(0.03); tone('sine', f, f, 0.14, 0.055, 0.03 + i * 0.05); }); },
  // elements
  fireLaunch(weight = 1) {
    if (!ready() || !gap('fireLaunch', 35)) return;
    const w = Math.max(0.7, Math.min(1.6, weight)), j = jitter(0.12) / Math.sqrt(w), g = 0.85 + w * 0.3;
    taken = null;   // the fireball's flight: a recorded take, its stop handed back for the hit's ignition (flightStop)
    if (sample('fire-flight', { rate: 1 / Math.pow(w, 0.15), vol: 1 + (w - 1) * 0.26, max: 3 })) return taken ? flightStop(taken) : undefined;
    // A pressure pulse under an opening flame, with enough midrange for phone speakers.
    tone('sine', 105 * j, 52 * j, 0.17, 0.24 * g);
    tone('triangle', 220 * j, 440 * j, 0.095, 0.11 * g);
    noise(460 * j, 0.65, 0.21, 0.4 * g, 'lowpass', 0, 3400 * j);
    noise(2200 * j, 1.2, 0.09, 0.2 * g, 'bandpass', 0.018, 550 * j);
    noise(4200 * j, 1, 0.045, 0.1 * g, 'highpass', 0.035);
  },
  // a one-shot flare of flame (Flare Up, Fanned Flames): a short rising whoosh, never the fireball's flight voice
  fireFlare(weight = 1) {
    if (!ready() || !gap('fireFlare', 90)) return;
    const j = jitter(0.12), g = Math.max(0.6, Math.min(1.4, weight));
    noise(700 * j, 0.7, 0.2, 0.16 * g, 'lowpass', 0, 2600 * j);
    noise(2600 * j, 1.1, 0.12, 0.08 * g, 'bandpass', 0.02, 900 * j);
    tone('sine', 90 * j, 140 * j, 0.14, 0.08 * g);
  },
  fireDeath(kill = false) {   // kill: a burning bug dying (the Fire Jelly's own kill), not a Flashpoint or Inferno burst
    if (!ready() || !gap('fireDeath', 150)) return;
    if (kill) { if (sample('fire-kill', EVERYDAY)) return; }
    noise(900, 0.7, 0.26, 0.14, 'lowpass', 0, 180);
    noise(3400, 1, 0.18, 0.08, 'bandpass', 0.07, 1800);
    for (let k = 0; k < 5; k++) noise(3500 + Math.random() * 3000, 2, 0.018, 0.09, 'bandpass', 0.04 + k * 0.055);
  },
  fireBurn() {
    if (!ready() || !gap('fireBurn', 240)) return;
    noise(2900 * jitter(0.15), 1.6, 0.045, 0.045, 'bandpass');
    noise(6500, 2, 0.012, 0.035, 'highpass', 0.025);
  },
  cinderStep() {
    if (!ready() || !gap('cinderStep', 220)) return;
    const j = jitter(0.16);
    noise(2400 * j, 1.3, 0.09, 0.03, 'bandpass', 0, 3800 * j);
    tone('sine', 190 * j, 280 * j, 0.04, 0.02);
    noise(6500 * j, 2, 0.015, 0.02, 'highpass', 0.035);
  },
  cinderHit() {
    if (!ready() || !gap('cinderHit', 100)) return;
    const j = jitter(0.15);
    noise(4800 * j, 1.5, 0.025, 0.06, 'highpass');
    tone('sine', 150 * j, 65 * j, 0.07, 0.04);
    noise(2300 * j, 1.3, 0.1, 0.04, 'bandpass', 0.015);
    noise(7000 * j, 2, 0.016, 0.025, 'highpass', 0.06);
  },
  fire(weight = 1) {
    if (!ready() || !gap('fire', 95)) return;
    const w = Math.max(0.7, Math.min(1.6, weight)), j = jitter(0.14) / Math.sqrt(w), g = 0.85 + w * 0.3;
    if (sample('fire-hit', { ...EVERYDAY, rate: 1 / Math.sqrt(w), vol: g })) return;
    // Crack first, then chest and midrange punch, then a ragged, falling flame tail.
    noise(4300 * j, 0.8, 0.045, 0.4 * g, 'highpass', 0, 1100);
    noise(700 * j, 0.8, 0.065, 0.18 * g, 'bandpass', 0.004, 180);
    tone('sine', 125 * j, 48, 0.13, 0.22 * g);
    noise(1600 * j, 0.7, 0.13, 0.27 * g, 'lowpass', 0.008, 260);
    noise(750 * j, 1.1, 0.11, 0.1 * g, 'bandpass', 0.04, 180);
    for (let k = 0; k < 5; k++) {
      noise((3600 + Math.random() * 4000) * j, 2.5, 0.008 + Math.random() * 0.012,
        (0.08 - k * 0.01) * g, 'bandpass', 0.035 + k * 0.027 + Math.random() * 0.018);
    }
  },
  // the other Elements leaving the bell (fire's launch is fireLaunch): each a transient, then the
  // sound of it flying off
  elementLaunch(el) {
    if (!ready() || !gap('elLaunch' + el, 80)) return;
    const j = jitter(0.12) * (el === 'poison' ? 1.25 : 1);   // poison: acid's gloop, a little higher
    if (el === 'lightning') return quieter(LIGHTNING, () => {   // a snap, a buzzing zip rising away, crackles trailing it
      if (sample('lightning-launch')) return;
      noise(6500 * j, 1, 0.03, 0.16, 'highpass');
      tone('sawtooth', 110 * j, 180 * j, 0.12, 0.05); tone('square', 113 * j, 184 * j, 0.12, 0.025);
      tone('sine', 500 * j, 2600 * j, 0.09, 0.035, 0.01);
      for (let k = 0; k < 4; k++) noise(3500 + Math.random() * 3500, 4, 0.012, 0.05, 'bandpass', 0.03 + k * 0.035 + Math.random() * 0.02);
    });
    if (el === 'ice') {   // a cold crystalline ring with an airy rush behind it: a glassy chord, a breath of frost
      if (sample('ice-launch', EVERYDAY)) return;
      tone('sine', 2600 * j, 2450 * j, 0.09, 0.045); tone('sine', 3900 * j, 3650 * j, 0.08, 0.03, 0.01); tone('triangle', 5200 * j, 5000 * j, 0.06, 0.012, 0.02);
      noise(5200 * j, 2.5, 0.02, 0.06, 'highpass');                                   // the crisp snap of it leaving
      noise(3000 * j, 1.2, 0.2, 0.05, 'bandpass', 0.02, 1100);                         // the cold whoosh
    }
    else if (el === 'acid' || el === 'poison') {   // a wet gloop out of the bell: a sliding bloop, a slosh, a bubble popping behind it
      if (el === 'poison') { if (sample('poison-launch', EVERYDAY)) return; }
      tone('sine', 180 * j, 430 * j, 0.08, 0.08); tone('sine', 140 * j, 300 * j, 0.1, 0.05, 0.02);
      noise(700 * j, 1, 0.12, 0.06, 'lowpass', 0.01, 300);
      tone('sine', 900 * j, 1400 * j, 0.03, 0.03, 0.09);
    }
    else if (el === 'glitter') {   // a lob: a soft pop out of the bell, a twinkling run up a major arpeggio, an airy swish
      if (sample('glitter-launch', EVERYDAY)) return;
      tone('sine', 520 * j, 900 * j, 0.06, 0.06); noise(2200 * j, 1, 0.04, 0.05, 'bandpass');
      for (let k = 0; k < 4; k++) tone('sine', [1568, 1976, 2349, 3136][k] * j, [1568, 1976, 2349, 3136][k] * j * 1.01, 0.07, 0.03, 0.02 + k * 0.03);
      noise(4200 * j, 1.4, 0.2, 0.035, 'bandpass', 0.03, 1600);
    }
    else if (el === 'prism') {   // the Prism Jelly's Light Beam: a punchy optical rail thump, a razor laser snap and a glassy harmonic chord ringing after it
      if (sample('prism-launch', EVERYDAY)) return;
      tone('sine', 190 * j, 52 * j, 0.14, 0.11); tone('triangle', 360 * j, 110 * j, 0.07, 0.05);
      noise(8500 * j, 2.2, 0.016, 0.13, 'highpass');
      tone('sawtooth', 3600 * j, 950 * j, 0.06, 0.028);
      tone('sine', 2093 * j, 2093 * j, 0.26, 0.052, 0.008); tone('sine', 3136 * j, 3136 * j, 0.22, 0.032, 0.012); tone('sine', 4186 * j, 4186 * j, 0.16, 0.018, 0.015);
    }
    else if (el === 'plunder') {   // the Plunder Jelly's Doubloon: a bright coin flick off the thumb, a ringing metal ping and a soft whirr as it spins away
      if (sample('plunder-launch', EVERYDAY)) return;
      noise(6500 * j, 2.5, 0.014, 0.1, 'highpass');
      tone('triangle', 1975 * j, 1760 * j, 0.11, 0.045); tone('sine', 2960 * j, 2790 * j, 0.09, 0.022, 0.006);
      noise(1800 * j, 4, 0.08, 0.03, 'bandpass', 0.02, 2600 * j);
      tone('sine', 220 * j, 90 * j, 0.06, 0.05);
    }
    else if (el === 'signal') {   // the Summoner's Signal Shot: a crisp sonar ping, a soft tick in front of it, a thin whistle as it goes
      if (sample('summoner-launch', EVERYDAY)) return;
      noise(7000 * j, 2, 0.012, 0.05, 'highpass');
      tone('sine', 1760 * j, 1700 * j, 0.16, 0.05); tone('sine', 2640 * j, 2580 * j, 0.1, 0.018, 0.005);
      tone('sine', 3000 * j, 4200 * j, 0.08, 0.008, 0.03);
    }
  },
  // the other Elements landing on a bug (fire's is fire): the contact, a body under it, and its debris
  elementHit(el) {
    if (!ready() || !gap('elHit' + el, 50)) return;
    const j = jitter(0.12) * (el === 'poison' ? 1.2 : 1);
    if (el === 'lightning') return quieter(LIGHTNING, () => {   // the crack, a falling zap, a low thump with a rumble of thunder under it, sizzling crackles
      if (sample('lightning-chain', { vol: 1.25, max: 3 })) return;   // the strike plays the arc's softer zap, a little louder (Chan); with its arcs, at most 3 at once
      noise(7000 * j, 0.7, 0.025, 0.34, 'highpass');
      noise(2600 * j, 1.2, 0.06, 0.2, 'bandpass', 0.005);
      tone('sawtooth', 2400 * j, 220, 0.12, 0.07);
      tone('sine', 95 * j, 34, 0.32, 0.22);
      noise(320 * j, 0.8, 0.55, 0.13, 'lowpass', 0.02, 70);
      for (let k = 0; k < 7; k++) noise(3000 + Math.random() * 4500, 4, 0.012 + Math.random() * 0.01, 0.06 * (1 - k * 0.1), 'bandpass', 0.05 + Math.random() * 0.35);
    });
    if (el === 'ice') {   // it shatters: a sharp crystal crack, a crunch, a low thud under it, then shards tinkling down
      if (sample('ice-hit', EVERYDAY)) return;
      noise(7500 * j, 1, 0.018, 0.3, 'highpass');                                      // the crack
      noise(3200 * j, 1.5, 0.07, 0.17, 'bandpass', 0.004, 1800);                       // the crunch
      tone('sine', 130 * j, 55, 0.1, 0.14);                                             // the thud
      for (let k = 0; k < 6; k++) tone('triangle', (3000 + Math.random() * 3500) * j, 2800, 0.035 + Math.random() * 0.03, 0.025 * (1 - k * 0.1), 0.04 + k * 0.045 + Math.random() * 0.02);   // tinkling down
    }
    else if (el === 'poison') {   // the blob: a wet slap, a bloop, then the burst: a soft gassy whoomph and a long fizz
      if (sample('poison-hit', EVERYDAY)) return;
      noise(800 * j, 0.9, 0.08, 0.16, 'lowpass', 0, 250);
      tone('sine', 340 * j, 200, 0.09, 0.06);
      noise(400 * j, 0.7, 0.3, 0.12, 'lowpass', 0.03, 1400);                           // the gas bursting out
      for (let k = 0; k < 4; k++) noise((1800 + Math.random() * 1500) * j, 3, 0.02, 0.03, 'bandpass', 0.08 + k * 0.05 + Math.random() * 0.03);
      noise(5200 * j, 1.2, 0.5, 0.03, 'highpass', 0.1);
    }
    else if (el === 'acid') {   // the splat: a wet slap, two bloops, the drops pattering down, then a long corrosive hiss
      noise(800 * j, 0.9, 0.1, 0.18, 'lowpass', 0, 250);
      noise(2400 * j, 1.5, 0.04, 0.08, 'bandpass');
      tone('sine', 300 * j, 180, 0.1, 0.07); tone('sine', 420 * j, 250, 0.08, 0.05, 0.05);
      for (let k = 0; k < 5; k++) noise((1500 + Math.random() * 1500) * j, 3, 0.02, 0.04, 'bandpass', 0.1 + k * 0.05 + Math.random() * 0.03);
      noise(6000 * j, 1, 0.45, 0.035, 'highpass', 0.08);
    }
    else if (el === 'glitter') {   // the bomb: a bright pop, a low boom under it, a hiss of flakes and a long shimmer of tinkles settling
      if (sample('glitter-hit', EVERYDAY)) return;
      noise(6000 * j, 1, 0.025, 0.24, 'highpass');                                     // the pop
      tone('sine', 900 * j, 2400 * j, 0.05, 0.1);
      tone('sine', 120 * j, 45, 0.18, 0.16); noise(500 * j, 0.8, 0.2, 0.1, 'lowpass', 0.005, 120);   // the boom
      noise(7000 * j, 2, 0.4, 0.04, 'bandpass', 0.02, 4000);                           // flakes hissing through the air
      for (let k = 0; k < 10; k++) tone('sine', (2400 + Math.random() * 3600) * j, 2600, 0.05 + Math.random() * 0.06, 0.022 * (1 - k * 0.06), 0.05 + k * 0.05 + Math.random() * 0.03);   // the shimmer settling
    }
    else if (el === 'prism') {   // the beam lands: a sharp crystal crack, optical sizzle, high glass ping and meaty thud under it
      if (sample('prism-hit', EVERYDAY)) return;
      noise(7800 * j, 1.8, 0.016, 0.17, 'highpass');
      noise(4800 * j, 2.5, 0.065, 0.055, 'bandpass', 0.008);
      tone('sine', 2637 * j, 2400 * j, 0.08, 0.052); tone('triangle', 3951 * j, 3520 * j, 0.06, 0.022, 0.01);
      tone('sine', 145 * j, 62, 0.11, 0.1);
    }
    else if (el === 'plunder') {   // the coin lands: a metal clink, a short ring and a small thud under it
      if (sample('plunder-hit', EVERYDAY)) return;
      noise(5200 * j, 2, 0.02, 0.13, 'highpass');
      tone('triangle', 2489 * j, 2349 * j, 0.09, 0.04); tone('sine', 3729 * j, 3520 * j, 0.06, 0.016, 0.008);
      tone('sine', 170 * j, 80, 0.08, 0.08);
    }
    else if (el === 'signal') {   // the dart lands: a tight tick, a short bright blip and a little thud under it
      if (sample('summoner-hit', EVERYDAY)) return;
      noise(6000 * j, 1.5, 0.015, 0.12, 'highpass');
      tone('sine', 2200 * j, 1500 * j, 0.06, 0.05); tone('sine', 160 * j, 90, 0.07, 0.06);
    }
  },
  // Cursed Doubloon's roll: lucky, a bright two-coin jingle; dull, a flat low clunk
  plunderRoll(lucky) {
    if (!ready() || !gap('plunderRoll' + lucky, 70)) return;
    const j = jitter(0.06);
    if (lucky) { tone('triangle', 2637 * j, 2637 * j, 0.08, 0.03); tone('triangle', 3520 * j, 3520 * j, 0.1, 0.022, 0.04); }
    else { tone('square', 330 * j, 220 * j, 0.09, 0.025); noise(900 * j, 1.5, 0.05, 0.05, 'lowpass'); }
  },
  // Broadside: a quick rattle of coins and a low cannon thump under it
  broadside() {
    if (!ready() || !gap('broadside', 120)) return;
    const j = jitter(0.08);
    tone('sine', 110 * j, 40, 0.22, 0.14); noise(420 * j, 0.8, 0.18, 0.1, 'lowpass', 0, 120);
    for (let k = 0; k < 4; k++) tone('triangle', (2200 + k * 330) * j, 2100 * j, 0.06, 0.018, 0.02 + k * 0.03);
  },
  // a bug becomes Wanted: a short low bell and a lifted fifth over it, so you hear a new target
  wantedMark() {
    if (!ready() || !gap('wantedMark', 300)) return;
    const j = jitter(0.04);
    tone('sine', 784 * j, 784 * j, 0.28, 0.035); tone('triangle', 1175 * j, 1175 * j, 0.24, 0.02, 0.08);
  },
  // the Wanted bug is killed: a cash-register ching, a rising coin run and a soft bell after it
  wantedClear() {
    if (!ready() || !gap('wantedClear', 150)) return;
    const j = jitter(0.04);
    noise(7000 * j, 2, 0.03, 0.12, 'highpass');
    [1568, 1976, 2349, 3136].forEach((f, k) => tone('triangle', f * j, f * j, 0.1, 0.03, 0.02 + k * 0.04));
    tone('sine', 1568 * j, 1568 * j, 0.5, 0.02, 0.2);
  },
  // a Treasure pick's Re-spin: a ratchet of clicks speeding up
  respin() {
    if (!ready() || !gap('respin', 150)) return;
    const j = jitter(0.05);
    for (let k = 0; k < 6; k++) noise(3200 * j, 3, 0.012, 0.07, 'bandpass', 0.11 - k * 0.012 + k * 0.035);
  },
  // a Gamble won: a bright major jingle; busted: two falling notes and a low thud
  gambleWin() {
    if (!ready() || !gap('gamble', 200)) return;
    const j = jitter(0.03);
    [1047, 1319, 1568, 2093].forEach((f, k) => tone('triangle', f * j, f * j, 0.16, 0.035, k * 0.06));
    noise(8000 * j, 2, 0.25, 0.03, 'highpass', 0.18);
  },
  gambleBust() {
    if (!ready() || !gap('gamble', 200)) return;
    const j = jitter(0.03);
    tone('triangle', 494 * j, 466 * j, 0.18, 0.04); tone('triangle', 370 * j, 330 * j, 0.3, 0.04, 0.16);
    tone('sine', 120 * j, 50, 0.2, 0.1, 0.16);
  },
  // Dead Man's Hoard: a killing hit paid off with a Treasure, a heavy chest slam and a low choir-like swell
  treasureSave() {
    if (!ready() || !gap('treasureSave', 500)) return;
    const j = jitter(0.03);
    tone('sine', 90 * j, 40, 0.3, 0.18); noise(600 * j, 0.8, 0.2, 0.12, 'lowpass');
    tone('sine', 392 * j, 392 * j, 0.7, 0.03, 0.1); tone('sine', 587 * j, 587 * j, 0.6, 0.02, 0.15);
  },
  // a Light Beam's Crit splitting into rays: a high chime, a fifth and an octave over the launch's ping, pitch-varied
  prismCrit() {
    if (!ready() || !gap('prismCrit', 90)) return;
    const j = jitter(0.05);
    tone('sine', 3136 * j, 3136 * j, 0.25, 0.04); tone('sine', 4699 * j, 4699 * j, 0.22, 0.025, 0.02); tone('triangle', 6272 * j, 6272 * j, 0.15, 0.01, 0.04);
    noise(9000 * j, 3, 0.15, 0.02, 'highpass', 0.02);
  },
  // a bug a Light Beam kills shattering: a bright glassy crack and a falling chord of glass harmonics (a Crit kill, a
  // higher sparkle on top; a bigger bug, a little lower)
  prismDeath(big = false, crit = false) {
    if (!ready() || !gap('prismDeath', 60)) return;
    if (sample('prism-kill', { ...EVERYDAY, rate: big ? 0.85 : 1 })) return;   // the Prism Jelly's own kill
    const j = jitter(0.08) * (big ? 0.85 : 1);
    noise(9000 * j, 1, 0.025, 0.3, 'highpass');
    [2093, 2637, 3136, 3951].forEach((f, k) => tone('sine', f * j, f * j * 0.94, 0.28 - k * 0.04, 0.05 - k * 0.008, 0.015 + k * 0.035));
    if (crit) tone('triangle', 6272 * j, 5588 * j, 0.18, 0.02, 0.06);
    for (let k = 0; k < (big ? 7 : 5); k++) tone('triangle', (3000 + Math.random() * 3500) * j, 2600, 0.03, 0.02, 0.08 + k * 0.045);
  },
  // a Light Beam bouncing off a wall (Backboard): a glassy ricochet ping, higher with each bounce
  prismReflect(k = 0) {
    if (!ready() || !gap('prismReflect' + k, 60)) return;
    const j = jitter(0.06) * Math.pow(1.12, k);
    noise(7500 * j, 3, 0.02, 0.05, 'highpass');
    tone('sine', 2349 * j, 2794 * j, 0.12, 0.035); tone('sine', 3520 * j, 4186 * j, 0.09, 0.015, 0.01);
  },
  // a Crit's flash Stunning bugs round it (Dazzle): a bright pop of light, a fizz and a falling shimmer
  prismDazzle() {
    if (!ready() || !gap('prismDazzle', 120)) return;
    const j = jitter(0.08);
    noise(6000 * j, 1, 0.04, 0.12, 'highpass');
    tone('sine', 4186 * j, 1568 * j, 0.2, 0.03, 0.01); tone('triangle', 5274 * j, 2093 * j, 0.18, 0.012, 0.03);
  },
  // a light node set down (Crystal Web, Afterimage): a soft crystal tink
  prismNode() {
    if (!ready() || !gap('prismNode', 150)) return;
    const j = jitter(0.06);
    tone('sine', 2637 * j, 2637 * j, 0.14, 0.02); tone('sine', 3951 * j, 3951 * j, 0.1, 0.01, 0.02);
  },
  // the Summoner's Signal moving to a new bug: a soft lock-on chime, two notes a fifth apart, pitch-varied
  signalMark() {
    if (!ready() || !gap('signalMark', 120)) return;
    const j = jitter(0.06);
    tone('sine', 1318 * j, 1318 * j, 0.12, 0.035); tone('sine', 1976 * j, 1976 * j, 0.18, 0.03, 0.06);
    tone('triangle', 3952 * j, 3952 * j, 0.1, 0.008, 0.06);
  },
  // a chain bolt jumping to the k-th bug: a tzzt that climbs with each jump, `delay` s from now (a chain's arcs follow one another)
  chainZap(k = 0, delay = 0) {
    if (!ready() || !gap('chainZap' + k, 40)) return;
    quieter(LIGHTNING, () => {
      if (sample('lightning-chain', { rate: Math.pow(1.12, k), max: 3, delay, again: !delay })) return;   // a chain's later arcs: part of its strike, not repeats
      const j = jitter(0.08) * Math.pow(1.19, k);
      noise(6000 * j, 1, 0.025, 0.14, 'highpass', delay);
      tone('sawtooth', 900 * j, 2600 * j, 0.06, 0.06, delay); tone('square', 450 * j, 1300 * j, 0.06, 0.025, delay);
      noise(3800 * j, 3, 0.04, 0.05, 'bandpass', 0.03 + delay);
    });
  },
  // a lightning chain that really jumped (2+ bugs): a heavier strike with thunder rolling under it
  lightningBig(jelly = false) {   // jelly: the Lightning Jelly's chain, which never plays the Encore's thunder (they share no recording)
    if (!ready() || !gap('lightningBig', 350)) return;
    quieter(LIGHTNING, () => {
      if (jelly) { if (sample('lightning-chain', { rate: 0.8, vol: 1.07 })) return; }   // the jelly's: its own chain zap, lower (as loud as the thunder it had)
      else if (sample('lightning-big', { max: 1 })) return;   // a new strike's thunder takes over the last one's tail
      const j = jitter(0.08);
      noise(6000 * j, 0.7, 0.04, 0.26, 'highpass');
      tone('sawtooth', 1800 * j, 160, 0.2, 0.05);
      tone('sine', 70 * j, 28, 0.6, 0.18);
      noise(240 * j, 0.7, 1.1, 0.12, 'lowpass', 0.03, 50);   // the thunder
    });
  },
  // the acid puddle eating at a bug: a quiet hiss with a pop or two
  acidSizzle() {
    if (!ready() || !gap('acidSizzle', 160)) return;
    const j = jitter(0.15);
    noise(5500 * j, 0.9, 0.22, 0.035, 'highpass', 0, 3000);
    tone('sine', 520 * j, 900 * j, 0.03, 0.025, 0.04 + Math.random() * 0.08);
  },
  zap() { if (!ready() || !gap('zap', 60)) return; tone('sawtooth', 1800 * jitter(), 300, 0.12, 0.07); noise(5000, 3, 0.08, 0.08, 'highpass'); },
  // a bug finished by acid melting down: a sinking gurgle, bubbles glooping up through it, a long hiss
  acidMelt(big = false) {
    if (!ready() || !gap('acidMelt', 80)) return;
    if (sample('poison-kill', { ...EVERYDAY, rate: big ? 0.85 : 1 })) return;   // the Poison Jelly's own kill
    const j = jitter(0.1), d = big ? 0.8 : 1;
    tone('sine', 260 * j * d, 70 * d, 0.5, 0.12); noise(500 * j, 1, 0.5, 0.12, 'lowpass', 0, 150);
    for (let k = 0; k < 6; k++) tone('sine', (200 + Math.random() * 300) * j, (500 + Math.random() * 500) * j, 0.05, 0.05, 0.05 + k * 0.08 + Math.random() * 0.04);
    noise(6500 * j, 1, 0.7, 0.04, 'highpass', 0.1);
  },
  // a bug finished by glitter bursting into it: a sparkly pop and a quick rising run of chimes
  glitterBurst(big = false) {
    if (!ready() || !gap('glitterBurst', 60)) return;
    if (sample('glitter-kill', { ...EVERYDAY, rate: big ? 0.85 : 1 })) return;   // the Glitter Jelly's own kill
    const j = jitter(0.1);
    noise(6500 * j, 1, 0.03, 0.2, 'highpass'); tone('sine', (big ? 160 : 220) * j, 60, 0.12, 0.14);
    for (let k = 0; k < 6; k++) tone('sine', [1319, 1568, 1976, 2637, 3136, 3951][k] * j, [1319, 1568, 1976, 2637, 3136, 3951][k] * j, 0.09, 0.03, 0.02 + k * 0.035);
    noise(7000 * j, 2, 0.3, 0.03, 'bandpass', 0.04, 4500);
  },
  // a chilled bug dying: it shatters like glass. A heavy crack, a spray of breaking ice, a low crunch,
  // and a long tinkling rain of shards (bigger bugs, a deeper crack and more shards)
  iceShatter(big = false, kill = false) {   // kill: a chilled bug dying (the Ice Jelly's own kill), not a slide or Ice Shards
    if (!ready() || !gap('iceShatter', 60)) return;
    if (kill) { if (sample('ice-kill', { ...EVERYDAY, rate: big ? 0.85 : 1 })) return; }
    const j = jitter(0.1), d = big ? 0.8 : 1;
    noise(8000 * j, 0.8, 0.03, 0.4, 'highpass');
    noise(2400 * j * d, 1.2, 0.14, 0.26, 'bandpass', 0.005, 900);
    tone('sine', 110 * j * d, 40, 0.18, 0.2);
    noise(5500 * j, 2, 0.35, 0.06, 'bandpass', 0.03, 2500);
    for (let k = 0; k < (big ? 12 : 9); k++) tone('triangle', (2600 + Math.random() * 4200) * j, 2400, 0.03 + Math.random() * 0.04, 0.03 * (1 - k * 0.06), 0.05 + k * 0.04 + Math.random() * 0.03);
  },
  freeze() { if (!ready() || !gap('freeze', 80)) return; [0, 5, 9].forEach((s, i) => tone('sine', 1760 * Math.pow(2, s / 12), 1760 * Math.pow(2, s / 12), 0.2, 0.05, i * 0.03)); },
  // the Alligator's frost volley: a catapult thump and a rising icy whoosh as the balls leave its
  // mouth, and a crunchy ice crash with a low thud as each one lands
  // the Alligator's frost balls: a cough of cold air leaving its mouth (crack, thump, the whoosh away, a
  // shimmer), and each landing: an icy crack, a thud, the hiss of frost and a few tinkling bits
  frostLaunch() { if (!ready() || !gap('frostLaunch', 120)) return; const j = jitter(0.1); noise(5200 * j, 1, 0.03, 0.12, 'highpass'); tone('sine', 140 * j, 55, 0.18, 0.22); noise(900 * j, 0.8, 0.35, 0.12, 'bandpass', 0, 3600 * j); tone('triangle', 1200 * j, 2400 * j, 0.25, 0.03, 0.05); },
  frostLand() {
    if (!ready() || !gap('frostLand', 40)) return; const j = jitter(0.12);
    noise(6000 * j, 1, 0.05, 0.22, 'highpass'); tone('sine', 110 * j, 45, 0.16, 0.2);
    noise(3200 * j, 0.7, 0.18, 0.16, 'bandpass', 0, 1400); noise(7000, 1, 0.12, 0.07, 'highpass', 0.02);
    for (let k = 0; k < 3; k++) { const f = (2200 + Math.random() * 1600) * j; tone('triangle', f, f * 0.7, 0.06, 0.025, 0.04 + k * 0.035 + Math.random() * 0.02); }
  },
  shatter() { if (!ready() || !gap('shatter', 60)) return; noise(6000, 1, 0.3, 0.25, 'highpass'); tone('triangle', 2400, 800, 0.2, 0.08); },
  acid() { if (!ready() || !gap('acid', 90)) return; tone('sine', 300 * jitter(), 180, 0.1, 0.07); tone('sine', 420 * jitter(), 250, 0.08, 0.05, 0.05); },
  // a gust hitting a bug: a buffet of air, a thump, a flutter as the dust blows off
  wind(hostile = false) {   // hostile: the Alligator's push off, which keeps its synthesized sound
    if (!ready() || !gap('wind', 80)) return;
    if (!hostile) { if (sample('wind-hit', EVERYDAY)) return; }
    const j = jitter(0.12);
    noise(4500 * j, 0.8, 0.035, 0.18, 'highpass');
    noise(1200 * j, 0.7, 0.14, 0.16, 'bandpass', 0.01, 400);
    tone('sine', 120 * j, 60, 0.07, 0.08);
    for (let k = 0; k < 4; k++) noise((2400 + Math.random() * 1200) * j, 2, 0.02, 0.04, 'bandpass', 0.05 + k * 0.03 + Math.random() * 0.01);
  },
  // a bug finished by wind blown away: a rising howl as it's swept up, a whoosh, a soft poof of dust
  windBlowAway(big = false) {
    if (!ready() || !gap('windBlowAway', 70)) return;
    if (sample('wind-kill', { ...EVERYDAY, rate: big ? 0.85 : 1 })) return;   // the Wind Jelly's own kill
    const j = jitter(0.1), d = big ? 0.8 : 1;
    noise(900 * j * d, 0.7, 0.5, 0.18, 'bandpass', 0, 3200 * j);
    tone('sine', 500 * j * d, 1500 * j * d, 0.35, 0.03, 0.03);
    noise(6000 * j, 1, 0.3, 0.05, 'highpass', 0.1);
    noise(700 * j, 1, 0.12, 0.08, 'lowpass', 0.55, 300);
  },
  // a big moment: boss or elite down
  shieldCharge() { if (!ready() || !gap('shieldCharge', 300)) return; if (sample('shield-charge', { steady: true })) return; const j = jitter(0.04); tone('sine', 420 * j, 840 * j, 0.5, 0.025); noise(2600 * j, 3, 0.4, 0.015, 'bandpass', 0, 5200 * j); },   // the Shield starting to refill: a soft rising hum
  shieldReady() { if (!ready() || !gap('shieldReady', 150)) return; if (sample('shield-up')) return; const j = jitter(0.04); tone('sine', 700 * j, 1400 * j, 0.2, 0.06); tone('sine', 1400 * j, 2100 * j, 0.2, 0.04, 0.08); },
  // Damp Sponge: a soft squelch as the healing pool opens; Houseplant: a gentle bell-like bloom
  spongeSoak() { if (!ready() || !gap('spongeSoak', 300)) return; const j = jitter(0.08); noise(900 * j, 1.5, 0.16, 0.04, 'bandpass', 0, 420 * j); tone('sine', 380 * j, 620 * j, 0.14, 0.03); },
  plantBloom() { if (!ready() || !gap('plantBloom', 120)) return; const j = jitter(0.05); tone('sine', 660 * j, 990 * j, 0.22, 0.035); tone('sine', 990 * j, 1320 * j, 0.26, 0.025, 0.07); },
  // Toy Rocket: a bottle-rocket whoosh off the jelly, and a sharp pop-boom where it lands
  rocketLaunch() { if (!ready() || !gap('rocketLaunch', 90)) return; const j = jitter(0.1); noise(900 * j, 1.2, 0.22, 0.06, 'bandpass', 0, 3800 * j); tone('triangle', 520 * j, 1250 * j, 0.14, 0.025); },
  rocketBoom() { if (!ready() || !gap('rocketBoom', 60)) return; const j = jitter(0.08); noise(2600 * j, 1, 0.05, 0.12, 'highpass'); noise(320 * j, 0.7, 0.3, 0.22, 'lowpass', 0, 70); tone('sine', 150 * j, 48, 0.28, 0.2); },
  // Pop Rocks: a fizz of crackle while the fuse runs (k 0..1: quicker and brighter near the end), and a run of quick pops when it goes
  popRocksFizz(k = 0) { if (!ready() || !gap('popRocksFizz', 110)) return; const j = jitter(0.2); noise((4200 + 2400 * k) * j, 2.5, 0.03, 0.018 + 0.02 * k, 'bandpass'); },
  popRocksBurst() { if (!ready() || !gap('popRocksBurst', 60)) return; const j = jitter(0.08); tone('sine', 140 * j, 50, 0.3, 0.22); noise(380 * j, 0.7, 0.25, 0.16, 'lowpass', 0, 80); for (let i = 0; i < 4; i++) { noise((3600 + i * 700) * j, 3, 0.025, 0.08, 'bandpass', 0.03 + i * 0.035); tone('triangle', (900 + i * 260) * j, (500 + i * 120) * j, 0.04, 0.03, 0.03 + i * 0.035); } },
  boom() { if (!ready()) return; noise(300, 0.7, 0.6, 0.4, 'lowpass', 0, 60); tone('sine', 120, 40, 0.5, 0.3); },
  // an Elite is beaten (run.js eliteDefeated plays the kind's `down` from elites.js, else boom): the boom, with the thing itself breaking over it
  controllerDown() { if (!ready()) return; if (sample('controller-down')) return; this.boom(); },
  mugDown() { if (!ready()) return; if (sample('mug-down')) return; this.boom(); },
  kettleDown() { if (!ready()) return; if (sample('kettle-down')) return; this.boom(); },
  soapDown() { if (!ready()) return; if (sample('soap-down')) return; this.boom(); },
  clockDown() { if (!ready()) return; if (sample('clock-down')) return; this.boom(); },
  whipperDown() { if (!ready()) return; if (sample('whipper-down')) return; this.boom(); },
  // ---------------------------------------------------------- the Vacuum (vacuum.js)
  // booting up: a rising motor and a three-note startup chime
  vacPowerOn() {
    if (!ready()) return;
    if (ROLES['boss-entrance']) return sfx.bossEntrance();
    tone('sawtooth', 50, 220, 1.3, 0.12); tone('sine', 80, 330, 1.3, 0.14);
    [660, 880, 1320].forEach((f, i) => tone('triangle', f, f, 0.16, 0.1, 0.9 + i * 0.13));
  },
  // the charge wind-up: a two-tone alarm over a motor revving up
  vacChargeWind(dur) {
    if (!ready()) return; if (ROLES['boss-windup']) return sfx.bossWind(); warnRoom();
    for (let k = 0; k * 0.12 < dur; k++) tone('square', k % 2 ? 900 : 1250, k % 2 ? 900 : 1250, 0.09, 0.05, k * 0.12);
    tone('sawtooth', 90, 520, dur, 0.1);
  },
  // the ram itself: a roaring whoosh
  vacRam() {
    if (!ready()) return; if (ROLES['boss-strike']) return sfx.bossStrike();
    const j = jitter(0.08);
    tone('triangle', 260 * j, 90, 0.07, 0.14); noise(2200 * j, 1.5, 0.04, 0.12, 'bandpass');   // the clunk as its wheels bite
    noise(300 * j, 0.8, 0.8, 0.3, 'lowpass', 0, 3500 * j);
    tone('sawtooth', 70 * j, 190 * j, 0.8, 0.14); tone('square', 140 * j, 300 * j, 0.6, 0.05);
  },
  // the ram landing on the jelly: a hard plastic thwack, a thud, a rattle of its insides
  vacSmack() {
    if (!ready() || !gap('vacSmack', 150)) return;
    const j = jitter(0.1);
    noise(3400 * j, 1.2, 0.035, 0.3, 'bandpass'); tone('sine', 150 * j, 45, 0.25, 0.32);
    noise(700 * j, 0.8, 0.2, 0.18, 'lowpass', 0.01, 160);
    for (let k = 0; k < 4; k++) noise((1800 + Math.random() * 2400) * j, 4, 0.015, 0.06, 'bandpass', 0.06 + k * 0.04 + Math.random() * 0.02);
  },
  // slamming into a wall (or stopping hard): a boom, a crunch and a metal clang
  vacImpact(hard = true) {
    if (!ready() || !gap('vacImpact', 200)) return;
    const j = jitter(0.08);
    tone('sine', 130 * j, 32, 0.5, hard ? 0.5 : 0.3);
    noise(900 * j, 0.7, 0.35, hard ? 0.35 : 0.2, 'lowpass', 0, 120);
    if (hard) { tone('triangle', 1830 * j, 1790 * j, 0.5, 0.07); tone('triangle', 2470 * j, 2400 * j, 0.4, 0.05); tone('triangle', 3610 * j, 3500 * j, 0.3, 0.03); }
  },
  // suction: a dub-wobbling roar that swells in, a sub that breathes in, and a rising whistle
  vacSuction(dur) {
    if (!ready()) return; warnRoom();
    const t = now(), src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    const lfo = ctx.createOscillator(), lg = ctx.createGain(), j = jitter(0.08);
    tone('triangle', 220 * j, 70, 0.1, 0.14); noise(1600 * j, 1.5, 0.05, 0.1, 'bandpass');   // the motor kicking in
    src.buffer = noiseBuf; src.loop = true;
    f.type = 'lowpass'; f.Q.value = 9;
    f.frequency.setValueAtTime(700 * j, t);
    lfo.frequency.setValueAtTime(7, t); lfo.frequency.linearRampToValueAtTime(2.5, t + dur);   // the wobble slows as it pulls harder
    lg.gain.value = 600;
    lfo.connect(lg).connect(f.frequency);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.3, t + 0.5);
    g.gain.setValueAtTime(0.3, t + dur - 0.3);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.2);
    src.connect(f).connect(g).connect(sfxBus);
    src.start(t); src.stop(t + dur + 0.25); lfo.start(t); lfo.stop(t + dur + 0.25);
    const sub = ctx.createOscillator(), sg = ctx.createGain(), breath = tremolo(t, t + dur + 0.25, 3.5, 0.55);
    sub.frequency.setValueAtTime(55, t); sub.frequency.exponentialRampToValueAtTime(38, t + dur);
    sg.gain.setValueAtTime(0.0001, t); sg.gain.linearRampToValueAtTime(0.22, t + 0.6); sg.gain.setValueAtTime(0.22, t + dur - 0.3); sg.gain.linearRampToValueAtTime(0, t + dur + 0.2);
    sub.connect(sg).connect(breath.out).connect(sfxBus);
    sub.start(t); sub.stop(t + dur + 0.25);
    tone('sawtooth', 180 * j, 720 * j, dur, 0.035);
  },
  // something caught in its mouth: a grinding crunch and grit rattling round the intake
  vacGrind() {
    if (!ready() || !gap('vacGrind', 160)) return;
    const j = jitter(0.15);
    noise(1300 * j, 2, 0.06, 0.12, 'bandpass'); tone('square', 110 * j, 70, 0.08, 0.05);
    for (let k = 0; k < 3; k++) noise((2500 + Math.random() * 2500) * j, 5, 0.012, 0.04, 'bandpass', 0.03 + k * 0.03);
  },
  // the side brushes whirring up (a rising, fluttering whine), and each sweep (a swish and a thump)
  vacBrushes(dur) {
    if (!ready()) return; warnRoom();
    const t = now(), o = ctx.createOscillator(), g = ctx.createGain(), flutter = tremolo(t, t + dur + 0.05, 32, 0.83);
    o.type = 'sawtooth'; o.frequency.setValueAtTime(220, t); o.frequency.exponentialRampToValueAtTime(1400, t + dur * 0.6);
    g.gain.setValueAtTime(0.06, t); g.gain.setValueAtTime(0.06, t + dur - 0.1); g.gain.linearRampToValueAtTime(0, t + dur);
    o.connect(g).connect(flutter.out).connect(sfxBus);
    o.start(t); o.stop(t + dur + 0.05);
  },
  vacSweep() {
    if (!ready() || !gap('vacSweep', 120)) return;
    const j = jitter(0.1);
    noise(5000 * j, 1.2, 0.28, 0.3, 'bandpass', 0, 700 * j);
    tone('sine', 160 * j, 60, 0.18, 0.25);
    for (let k = 0; k < 4; k++) noise((2000 + Math.random() * 3000) * j, 5, 0.012, 0.05, 'bandpass', 0.1 + k * 0.05 + Math.random() * 0.03);   // grit flicked off
  },
  // the bin dropping roaches: a clunk, the hatch hissing, a scatter of tiny legs
  // before it: the bin rattling as the hatch unlatches
  vacDumpWind() {
    if (!ready()) return; warnRoom();
    const j = jitter(0.1);
    for (let k = 0; k < 6; k++) noise(1400 * j, 4, 0.025, 0.06, 'bandpass', k * 0.08);
    tone('triangle', 500 * j, 700 * j, 0.4, 0.025);
  },
  vacDump() {
    if (!ready()) return;
    const j = jitter(0.1);
    tone('triangle', 320 * j, 110, 0.16, 0.22);
    noise(2500 * j, 1, 0.3, 0.12, 'highpass', 0.05);
    for (let k = 0; k < 8; k++) noise(4000 + Math.random() * 3000, 6, 0.01, 0.07, 'bandpass', 0.15 + k * 0.035 + Math.random() * 0.02);
  },
  // spinning: a whirling siren with a whoosh going round, and a pft for every dust clump
  vacSpin(dur) {
    if (!ready()) return; warnRoom();
    const t = now(), o = ctx.createOscillator(), g = ctx.createGain(), lfo = ctx.createOscillator(), lg = ctx.createGain();
    o.type = 'sawtooth'; o.frequency.value = 600 * jitter(0.06);
    lfo.frequency.value = 4.5; lg.gain.value = 260; lfo.connect(lg).connect(o.frequency);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.06, t + 0.2); g.gain.setValueAtTime(0.06, t + dur - 0.2); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(sfxBus);
    o.start(t); o.stop(t + dur + 0.05); lfo.start(t); lfo.stop(t + dur + 0.05);
    for (let k = 0; k * 0.22 < dur; k++) noise(800, 0.7, 0.2, 0.12, 'bandpass', k * 0.22, 2400);
  },
  vacSpray() { if (!ready() || !gap('vacSpray', 90)) return; noise(1400 * jitter(0.2), 1, 0.08, 0.12, 'bandpass', 0, 500); },
  // a dust clump bursting: a dull pff and grit (on the jelly: a thump under it)
  vacClump(hit = false) {
    if (!ready() || !gap('vacClump', hit ? 60 : 110)) return;
    const j = jitter(0.18);
    noise(1100 * j, 1, 0.07, hit ? 0.16 : 0.06, 'lowpass', 0, 300);
    if (hit) tone('sine', 160 * j, 60, 0.1, 0.12);
    noise((3000 + Math.random() * 2000) * j, 5, 0.012, hit ? 0.05 : 0.025, 'bandpass', 0.04);
  },
  // launching the lanternflies: a rising alarm wail, then four pops out of the bin
  vacFliesWind() {
    if (!ready()) return; warnRoom();
    tone('square', 420, 980, 0.32, 0.06); tone('square', 420, 980, 0.32, 0.06, 0.36);
  },
  vacFliesLaunch() {
    if (!ready()) return;
    const j = jitter(0.08);
    for (let k = 0; k < 4; k++) { const q = j * jitter(0.05); tone('sine', 260 * q, 900 * q, 0.09, 0.2, k * 0.07); noise(1800 * q, 1, 0.06, 0.15, 'bandpass', k * 0.07); }
    noise(900 * j, 1, 0.45, 0.06, 'bandpass', 0.05, 3000 * j);   // them whooshing up out of the bin
  },
  // the shield: up (a shimmering chord swelling in), hit (a ringing deflect), broken (shattering glass)
  shieldUp() {
    if (!ready()) return;
    [880, 1108.7, 1318.5, 1760].forEach((f, i) => tone('sine', f * 0.98, f, 0.9, 0.06, i * 0.05));
    noise(3000, 0.7, 0.6, 0.12, 'bandpass', 0, 9000);
  },
  shieldHit(own = false) {   // own: the jelly's Shield (the Vacuum's has no recording yet)
    if (!ready() || !gap('shieldHit', 90)) return;
    if (own) { if (sample('shield-hit', { urgent: true })) return; }
    const j = jitter(0.05);
    tone('sine', 2640 * j, 2600 * j, 0.22, 0.07); tone('sine', 3960 * j, 3900 * j, 0.14, 0.04);
  },
  shieldBreak(own = false) {
    if (!ready()) return;
    if (own) { makeRoom(); if (sample('shield-break', { urgent: true })) return; }
    noise(6000, 0.8, 0.6, 0.35, 'highpass');
    [2400, 1800, 1300, 900].forEach((f, i) => tone('triangle', f, f * 0.7, 0.3, 0.07, i * 0.05));
    tone('sine', 140, 40, 0.5, 0.3);
  },
  // below 45%: an angry two-tone siren
  vacAngry() {
    if (!ready()) return; if (ROLES['boss-shift']) return sfx.bossShift();
    for (let k = 0; k < 6; k++) tone('sawtooth', k % 2 ? 620 : 830, k % 2 ? 620 : 830, 0.22, 0.07, k * 0.24);
  },
  // down: the motor winding down to nothing, crackles, a boom
  vacDeath() {
    if (!ready()) return;
    tone('sawtooth', 420, 28, 1.8, 0.16); tone('square', 210, 20, 1.8, 0.06);
    for (let k = 0; k < 10; k++) noise(3000 + Math.random() * 4000, 3, 0.02, 0.12, 'bandpass', 0.2 + Math.random() * 1.4);
    noise(300, 0.7, 0.9, 0.4, 'lowpass', 1.6, 60); tone('sine', 110, 30, 0.8, 0.4, 1.6);
  },
  // the combo ticking up at milestones
  // a house fly's poke: a buzzy chirp up as the straw shoots out, and a wet little tick at the end
  flyPoke() {
    if (!ready() || !gap('flyPoke', 90)) return;
    const j = jitter(0.1);
    tone('sawtooth', 240 * j, 520 * j, 0.09, 0.05); tone('sawtooth', 248 * j, 540 * j, 0.09, 0.035);
    noise(3200 * j, 4, 0.04, 0.08, 'bandpass', 0.07);
  },
  // a bug's hit landing on the jelly (enemies.js landed): a wet slap with a low body and droplets
  // pattering after; a touch (contact) adds a dry crunch of a bite or a ram. Many bugs: one per 90 ms
  bugHit(contact = false) {
    if (!ready() || !gap('bugHit', 90)) return;
    const j = jitter(0.12);
    if (contact) noise(3600 * j, 2, 0.03, 0.12, 'bandpass');
    noise(1100 * j, 1, 0.09, 0.18, 'lowpass', 0, 300); tone('sine', 190 * j, 70, 0.1, 0.1);
    patter(3, 0.04, 0.12);
  },
  // the lanternfly springing off (a flick and a whirr of wings) and slamming down (a thud with bits pattering)
  leapJump() { if (!ready() || !gap('leapJump', 80)) return; if (sample('leap', { max: 2, urgent: false })) return; const j = jitter(0.12); tone('triangle', 500 * j, 1200 * j, 0.06, 0.05); noise(2600 * j, 1.5, 0.25, 0.05, 'bandpass', 0.02, 1400 * j); },
  leapSlam() {
    if (!ready() || !gap('leapSlam', 70)) return;
    const j = jitter(0.12);
    noise(5000 * j, 1, 0.03, 0.1, 'highpass'); tone('sine', 140 * j, 45, 0.18, 0.2); noise(500 * j, 0.8, 0.18, 0.18, 'lowpass', 0, 120);
    patter(3, 0.06, 0.25);
  },
  // spit leaving the mouth: a web ball's wet thwip, or a pin's whoosh
  spit(kind = 'web') {
    if (!ready() || !gap('spit', 80)) return;
    if (kind === 'web') { if (sample('spit', { max: 2 })) return; }
    const j = jitter(0.1);
    if (kind === 'web') { noise(1600 * j, 1.5, 0.1, 0.1, 'bandpass', 0, 600); tone('sine', 300 * j, 140, 0.08, 0.06); return; }
    noise(3200 * j, 2, 0.02, 0.08, 'bandpass'); noise(1800 * j, 1.2, 0.16, 0.05, 'bandpass', 0.02, 700 * j); tone('triangle', 900 * j, 1400 * j, 0.12, 0.02, 0.03);   // a pin: a click of jaws, a whirring whoosh
  },
  // a thrown pin sinking into the scenery: a hard tock and a little twang
  pinStick() {
    if (!ready() || !gap('pinStick', 60)) return;
    const j = jitter(0.12);
    noise(4200 * j, 3, 0.02, 0.1, 'bandpass'); tone('sine', 1300 * j, 900 * j, 0.12, 0.03, 0.01);
  },
  // a thrown leaf biting into the scenery: a papery slap and a short flutter
  leafStick() {
    if (!ready() || !gap('pinStick', 60)) return;
    const j = jitter(0.12);
    noise(1500 * j, 1.6, 0.03, 0.12, 'bandpass'); tone('sine', 420 * j, 260 * j, 0.07, 0.04);
    for (let i = 0; i < 4; i++) noise(2600 * j, 2, 0.018, 0.035 - i * 0.007, 'bandpass', 0.05 + i * 0.035);
  },
  // the millipede: a clicking rattle as it coils (all those plates), a whirr that revs up, a rolling rumble
  milliCurl() {
    if (!ready()) return;
    for (let k = 0; k < 10; k++) noise(3500 + Math.random() * 2500, 5, 0.012, 0.07, 'bandpass', k * 0.035 + Math.random() * 0.01);
  },
  milliRev(dur) {
    if (!ready()) return;
    const t = now(), o = ctx.createOscillator(), g = ctx.createGain(), rev = tremolo(t, t + dur + 0.1, 8, 0.6);
    o.type = 'sawtooth'; o.frequency.setValueAtTime(70, t); o.frequency.exponentialRampToValueAtTime(420, t + dur);
    rev.lfo.frequency.exponentialRampToValueAtTime(40, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.05, t + dur * 0.8); g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.05);
    o.connect(g).connect(rev.out).connect(sfxBus);
    o.start(t); o.stop(t + dur + 0.1);
  },
  milliRoll(dur) {
    if (!ready()) return;
    const j = jitter(0.1);
    noise(260 * j, 0.8, dur, 0.22, 'lowpass', 0, 520 * j); tone('sine', 90 * j, 60, dur, 0.12);
  },
  // the Sourmere's own bugs (mire-bugs.js). Mole cricket: a gritty shuffle as it digs in, claws raking faster and faster, a wet
  // rumble of earth as it ploughs, a thud and falling clods as it stops
  moleDown() { if (!ready()) return; const j = jitter(0.1); noise(420 * j, 1, 0.3, 0.16, 'lowpass', 0, 200); patter(5, 0.05, 0.35); },
  moleDig(dur = 1) {
    if (!ready()) return;
    const n = 15, k = jitter(0.08);
    for (let i = 0; i < n; i++) { const u = i / n; noise((700 + 900 * u) * k, 1.6, 0.05, 0.07 + 0.08 * u, 'bandpass', dur * (1 - (1 - u) ** 1.7), 380 * k); }
    tone('sawtooth', 55 * k, 120 * k, dur, 0.03);
  },
  moleGo(dur = 0.8) { if (!ready()) return; const j = jitter(0.1); noise(340 * j, 0.7, dur, 0.26, 'lowpass', 0, 620 * j); noise(1500 * j, 1, dur * 0.8, 0.06, 'bandpass', 0.03, 700 * j); tone('sine', 74 * j, 48, dur, 0.14); },
  moleStop() { if (!ready() || !gap('moleStop', 80)) return; const j = jitter(0.12); noise(260 * j, 0.8, 0.2, 0.26, 'lowpass', 0, 110); tone('sine', 110 * j, 44, 0.2, 0.18); patter(7, 0.08, 0.45); },
  // scorpionfly: its tail creaks up over it joint by joint with a dry rattle, then cracks out like a whip with a wet stab
  stingWind(dur = 0.5) {
    if (!ready() || !gap('stingWind', 90)) return;
    const k = jitter(0.1); for (let i = 0; i < 8; i++) noise((1700 + 260 * i) * k, 7, 0.018, 0.09, 'bandpass', dur * 0.6 * i / 8); tone('sawtooth', 150 * k, 330 * k, dur, 0.022);
  },
  stingStab() { if (!ready() || !gap('flyPoke', 90)) return; const j = jitter(0.1); noise(5200 * j, 2, 0.03, 0.16, 'bandpass', 0, 1500 * j); noise(900 * j, 1, 0.08, 0.14, 'lowpass', 0.02, 260); tone('triangle', 620 * j, 130 * j, 0.09, 0.08); },
  // diving bell spider: silk stretching and gas bubbling into it, a heavy wet lob, a gulp and a hiss as it bursts
  bellWind(dur = 0.7) {
    if (!ready() || !gap('bellWind', 120)) return;
    const k = jitter(0.1); for (let i = 0; i < 7; i++) { const f = (150 + 45 * i) * k; tone('sine', f, f * 1.9, 0.07, 0.055, dur * 0.85 * i / 7); } noise(2400 * k, 5, dur, 0.022, 'bandpass', 0, 4200 * k);
  },
  bellThrow(flight = 0.9) { if (!ready() || !gap('bellThrow', 90)) return; const j = jitter(0.12); noise(600 * j, 1.4, 0.12, 0.16, 'bandpass', 0, 1500 * j); tone('sine', 260 * j, 120 * j, 0.12, 0.12); tone('sine', 520 * j, 240 * j, flight * 0.5, 0.018, flight * 0.5); },
  bellBurst(hit = false) {
    if (!ready() || !gap('bellBurst', 70)) return; const j = jitter(0.12);
    tone('sine', 340 * j, 62, 0.2, 0.2); noise(1300 * j, 1, 0.1, 0.2, 'bandpass', 0, 400); noise(3800 * j, 0.8, 0.6, 0.05, 'highpass', 0.04, 6200);
    if (hit) tone('sine', 120 * j, 55, 0.16, 0.13); patter(4, 0.08, 0.3, 0.03);
  },
  // phantom crane fly: a breath sinking over you with joints ticking open, a click as it locks, six feet down in a flurry; sucking free of the mud
  cageWind(dur = 1.1) {
    if (!ready() || !gap('cageWind', 120)) return;
    const k = jitter(0.06); noise(2600 * k, 3, dur, 0.05, 'bandpass', 0, 700 * k); tone('sine', 880 * k, 440 * k, dur, 0.022); tone('sine', 932 * k, 466 * k, dur, 0.018);
    for (let i = 0; i < 6; i++) noise(3400 * k, 9, 0.014, 0.07, 'bandpass', dur * (0.08 + i * 0.08));
  },
  cageLock() { if (!ready() || !gap('cageLock', 80)) return; const j = jitter(0.05); tone('triangle', 1250 * j, 1250 * j, 0.05, 0.06); tone('triangle', 1870 * j, 1870 * j, 0.05, 0.04, 0.05); },
  cageShut(hit = false) {
    if (!ready() || !gap('cageShut', 70)) return; const j = jitter(0.1);
    for (let i = 0; i < 6; i++) { noise((900 + Math.random() * 500) * j, 1.4, 0.035, 0.13, 'bandpass', i * 0.012, 300); }
    noise(5400 * j, 2, 0.04, 0.12, 'bandpass'); tone('sine', 150 * j, 50, 0.16, 0.17); if (hit) tone('sine', 240 * j, 80, 0.14, 0.12);
  },
  cageFree() { if (!ready() || !gap('cageFree', 80)) return; const j = jitter(0.15); for (let i = 0; i < 4; i++) tone('sine', (160 + 40 * i) * j, (380 + 70 * i) * j, 0.07, 0.07, i * 0.06); noise(700 * j, 1, 0.2, 0.08, 'bandpass', 0, 1800 * j); },
  // the Paleshore's own bugs (shore-bugs.js)
  // bee fly: a low hum that drops away to nothing as it draws back; then a dart, a flat zip with a thump in it, a step up each time
  stitchWind(dur = 0.5) { if (!ready() || !gap('stitchWind', 120)) return; const k = jitter(0.06); tone('sawtooth', 190 * k, 120 * k, dur * 0.72, 0.03); tone('triangle', 95 * k, 60 * k, dur * 0.72, 0.05); },
  stitchGo(n = 1) { if (!ready() || !gap('stitchGo', 60)) return; const j = jitter(0.05), f = 1 + 0.18 * (n - 1); noise(1100 * f * j, 1.4, 0.2, 0.2, 'bandpass', 0, 420 * f * j); tone('sawtooth', 330 * f * j, 150 * f * j, 0.16, 0.05); tone('sine', 120 * f * j, 60, 0.09, 0.1); },
  // camel spider: its jaws sawing, a dry rattle that quickens and stops dead before the bite; four blades shut, one after another, and a crunch
  camelRattle(dur = 0.5) { if (!ready() || !gap('camelRattle', 100)) return; const k = jitter(0.1), n = 16; for (let i = 0; i < n; i++) { const u = i / n; noise((i % 2 ? 1500 : 2300) * k * (1 + 0.3 * u), 5, 0.022, 0.06 + 0.07 * u, 'bandpass', dur * 0.82 * (1 - (1 - u) ** 1.6), 700 * k); } tone('sawtooth', 70 * k, 130 * k, dur * 0.85, 0.028); },
  camelSprint() { if (!ready() || !gap('camelSprint', 120)) return; const k = jitter(0.1); for (let i = 0; i < 9; i++) noise((900 + 70 * i) * k, 2.5, 0.03, 0.1, 'bandpass', i * 0.052, 500); noise(420 * k, 0.8, 0.45, 0.06, 'bandpass', 0, 900 * k); },
  // salt worm: wet rings creaking as it lays itself down; then each swing a drag of salt and a wooden knock, tick and tock, lower the further it reaches
  wormCoil(dur = 1) { if (!ready() || !gap('wormCoil', 150)) return; const k = jitter(0.08); for (let i = 0; i < 5; i++) tone('triangle', (150 - 12 * i) * k, (110 - 9 * i) * k, 0.12, 0.05, i * dur * 0.13); },
  wormTick(n = 0) { if (!ready() || !gap('wormTick', 90)) return; const j = jitter(0.03), f = (n % 2 ? 300 : 400) * (1 - 0.05 * n) * j; tone('triangle', f, f * 0.7, 0.08, 0.2); noise(f * 4, 5, 0.025, 0.16, 'bandpass'); noise(700 * j, 0.9, 0.34, 0.11 + 0.012 * n, 'bandpass', 0.02, 1700 * j); },
  camelBite() { if (!ready() || !gap('mantisSwat', 70)) return; const j = jitter(0.1); for (let i = 0; i < 4; i++) noise((2900 - 300 * i) * j, 3, 0.03, 0.17, 'bandpass', i * 0.022, 700); tone('square', 520 * j, 130, 0.06, 0.05); tone('sine', 150 * j, 48, 0.16, 0.18); noise(600 * j, 1, 0.12, 0.16, 'lowpass', 0.05, 160); },
  // bombardier beetle: bubbles rising faster as it heats (k 0 to 1); a string of steam cracks as it goes off; a scalding splash
  boilBubble(k) { if (!ready() || !gap('boilBubble', 130 - 85 * k)) return; const j = jitter(0.25), f = (130 + 330 * k) * j; tone('sine', f, f * 2, 0.05, 0.03 + 0.05 * k); noise((1800 + 3200 * k) * j, 2, 0.07, 0.015 + 0.045 * k, 'bandpass'); },
  boilFire() {
    if (!ready() || !gap('boilFire', 80)) return; const j = jitter(0.08);
    for (let i = 0; i < 6; i++) { noise((2600 - 220 * i) * j, 0.9, 0.04, 0.26 - 0.03 * i, 'bandpass', i * 0.045, 700); tone('square', (240 - 14 * i) * j, 70, 0.035, 0.06, i * 0.045); }
    tone('sine', 170 * j, 45, 0.24, 0.22); noise(5200 * j, 0.7, 0.6, 0.09, 'highpass', 0.04, 7500);
  },
  boilBurst(hit = false) {
    if (!ready() || !gap('boilBurst', 70)) return; const j = jitter(0.1);
    tone('sine', 140 * j, 38, 0.36, 0.28); noise(900 * j, 0.8, 0.3, 0.26, 'lowpass', 0, 200); noise(3600 * j, 0.7, 0.9, 0.12, 'highpass', 0.03, 6800);
    for (let i = 0; i < 8; i++) { const f = (300 + 90 * (i % 4)) * j; tone('sine', f, f * 1.9, 0.045, 0.05, 0.12 + i * 0.07); } if (hit) tone('sine', 230 * j, 70, 0.18, 0.14);
  },
  // the dragonfly: a dry papery whirr as it darts, a sharper one as it dodges a hit
  zip() { if (!ready() || !gap('zip', 120)) return; const j = jitter(0.15); noise(1800 * j, 2, 0.08, 0.05, 'bandpass', 0, 3400 * j); },
  evade() { if (!ready()) return; noise(1400, 1.5, 0.14, 0.12, 'bandpass', 0, 5200); tone('triangle', 900, 1600, 0.08, 0.03); },
  // the dragonfly's whirlwind: a whirr rising as its wings whip it up, a whoosh as it's flung, and
  // a gusty thump when it hits you (a softer puff when it breaks up on a wall or runs out)
  whirlCharge(dur = 0.7) {
    if (!ready() || !gap('whirlCharge', 150)) return;
    const j = jitter(0.1);
    noise(700 * j, 3, dur, 0.06, 'bandpass', 0, 2600 * j); tone('triangle', 110 * j, 330 * j, dur, 0.03);
  },
  whirlFling() { if (!ready() || !gap('whirlFling', 80)) return; const j = jitter(0.12); noise(2200 * j, 1.2, 0.3, 0.1, 'bandpass', 0, 600 * j); tone('sine', 260 * j, 120, 0.12, 0.04); },
  // One passing blade. Cap overlapping volleys and let the chop rise as the shot closes in.
  whirlChop(near) {
    if (!near || !ready() || !gap('whirlChop', 68)) return;
    noise(1150, 1.2, 0.105, 0.085 * near, 'bandpass', 0, 260);
    tone('triangle', 175, 72, 0.085, 0.036 * near);
  },
  whirlEnd(hit) {
    if (!ready() || !gap('whirlEnd', 60)) return;
    const j = jitter(0.12);
    noise(4800, 1.1, 0.09, hit ? 0.08 : 0.035, 'highpass');
    noise((hit ? 500 : 900) * j, 1, hit ? 0.22 : 0.15, hit ? 0.16 : 0.06, 'lowpass', 0, 200);
    if (hit) tone('sine', 140 * j, 60, 0.12, 0.08);
  },
  // the cicada's burrow: a scrape and a rush of grit as it digs in, then a deep thud with the floor thrown up when it bursts out
  burrowDig() {   // it rears up with a rising buzz, then scrapes in with grit
    if (!ready() || !gap('burrowDig', 80)) return;
    const j = jitter(0.1);
    tone('sawtooth', 380 * j, 1500 * j, 0.22, 0.05); noise(4200 * j, 2, 0.2, 0.04, 'bandpass', 0, 6500);
    noise(1500 * j, 1.5, 0.4, 0.1, 'bandpass', 0.18, 450 * j); tone('sine', 170 * j, 60, 0.3, 0.07, 0.18); patter(5, 0.2, 0.3);
  },
  // the mound ploughing along under the floor; k 0..1 along the trail: the rumble comes closer and the song swells in it
  burrowRumble(k = 0) {
    if (!ready() || !gap('burrowRumble', 380)) return;
    const j = jitter(0.12), v = 0.6 + 0.9 * k;
    noise(260 * j, 0.8, 0.32, 0.07 * v, 'lowpass', 0, 110); tone('sine', 62 * j, 46, 0.3, 0.05 * v);
    const t = now(), o = ctx.createOscillator(), g = ctx.createGain(), buzz = tremolo(t, t + 0.4, 42, 0.8);   // the song: a buzz that gets louder and higher
    o.type = 'sawtooth'; o.frequency.value = (1500 + 1300 * k) * j * pitch();
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.004 + 0.02 * k, t + 0.1); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.38);
    o.connect(g).connect(buzz.out); buzz.out.connect(sfxBus); o.start(t); o.stop(t + 0.4);
  },
  burrowHeave(k = 0) {   // each beat under: the floor humps, a heavier thump as it nears you
    if (!ready() || !gap('burrowHeave', 120)) return;
    const j = jitter(0.08);
    tone('sine', 95 * j, 42, 0.16, 0.07 + 0.08 * k); noise(500 * j, 0.8, 0.1, 0.05 + 0.04 * k, 'lowpass', 0, 160); patter(3, 0.02, 0.12, 0.03);
  },
  burrowLock() {   // the hush: one low knock, a dip, and then nothing (the rumble stops with it)
    if (!ready() || !gap('burrowLock', 200)) return;
    const j = jitter(0.05);
    tone('sine', 70 * j, 30, 0.2, 0.1); noise(3000 * j, 2, 0.05, 0.03, 'bandpass', 0, 600);
  },
  burrowSwell(secs = 0.47) {   // the inhale: a long rising breath and a climbing tone that stops on the burst
    if (!ready() || !gap('burrowSwell', 200)) return;
    const j = jitter(0.05), d = Math.max(0.2, secs), t = now(), g = ctx.createGain(), o = ctx.createOscillator(), buzz = tremolo(t, t + d + 0.03, 24, 0.6);
    const br = ctx.createBufferSource(), bf = ctx.createBiquadFilter(), bg = ctx.createGain();   // the breath: noise that climbs and swells (noise() only decays)
    br.buffer = noiseBuf; br.loop = true; bf.type = 'bandpass'; bf.Q.value = 2;
    bf.frequency.setValueAtTime(300 * j, t); bf.frequency.exponentialRampToValueAtTime(4200 * j, t + d);
    bg.gain.setValueAtTime(0.0001, t); bg.gain.exponentialRampToValueAtTime(0.16 * loud, t + d * 0.95); bg.gain.linearRampToValueAtTime(0.0001, t + d + 0.01);
    br.connect(bf).connect(bg).connect(sfxBus); br.start(t); br.stop(t + d + 0.03);
    o.type = 'sawtooth'; o.frequency.setValueAtTime(140 * j * pitch(), t); o.frequency.exponentialRampToValueAtTime(900 * j * pitch(), t + d);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.07 * loud, t + d * 0.95); g.gain.linearRampToValueAtTime(0.0001, t + d + 0.01);
    o.connect(g).connect(buzz.out); buzz.out.connect(sfxBus); o.start(t); o.stop(t + d + 0.03);
  },
  burrowBurst() {   // the big one: a sub thud, a crack on top, a rush of dust and chunks, and its shriek
    if (!ready() || !gap('burrowBurst', 70)) return;
    const j = jitter(0.08), t = now(), k = pitch();
    tone('sine', 120 * j, 28, 0.55, 0.42); tone('triangle', 220 * j, 60, 0.18, 0.2);
    noise(5200 * j, 1, 0.07, 0.34, 'highpass'); noise(2400 * j, 1.5, 0.16, 0.26, 'bandpass', 0, 500);   // the crack
    noise(700 * j, 0.8, 0.55, 0.3, 'lowpass', 0, 140); patter(10, 0.04, 0.45, 0.06);
    const o = ctx.createOscillator(), o2 = ctx.createOscillator(), g = ctx.createGain(), shriek = tremolo(t, t + 0.7, 38, 0.7);   // the shriek
    o.type = 'sawtooth'; o2.type = 'square';
    for (const [x, m] of [[o, 1], [o2, 1.51]]) { x.frequency.setValueAtTime(3300 * j * k * m, t + 0.02); x.frequency.exponentialRampToValueAtTime(2100 * j * k * m, t + 0.65); x.connect(g); share(g, x); x.start(t + 0.02); x.stop(t + 0.7); }
    g.gain.setValueAtTime(0.0001, t + 0.02); g.gain.exponentialRampToValueAtTime(0.07 * loud, t + 0.06); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.66);
    g.connect(shriek.out); shriek.out.connect(sfxBus);
  },
  burrowHit() {   // the jelly is caught in it: a heavy smack and a crunch (the freeze is 60 ms: its flight starts after)
    if (!ready() || !gap('burrowHit', 120)) return;
    const j = jitter(0.06);
    tone('sine', 190 * j, 50, 0.3, 0.3); noise(1400 * j, 1, 0.12, 0.3, 'bandpass', 0, 300); noise(4500 * j, 2, 0.05, 0.16, 'highpass'); tone('square', 520 * j, 140, 0.08, 0.08);
  },
  burrowLand() {   // it comes down heavy: a second, smaller thump and the chunks clattering back
    if (!ready() || !gap('burrowLand', 150)) return;
    const j = jitter(0.08);
    tone('sine', 90 * j, 36, 0.22, 0.22); noise(600 * j, 0.8, 0.2, 0.16, 'lowpass', 0, 160); patter(9, 0.05, 0.7, 0.05);
  },
  thrown(beats = 1) {   // the jelly flung: a whoosh that rises and falls away (after the hit's freeze)
    if (!ready() || !gap('thrown', 300)) return;
    const j = jitter(0.08), d = 0.5 + 0.2 * Math.min(1, beats);
    noise(500 * j, 1.5, d, 0.2, 'bandpass', 0.06, 2600 * j); tone('sine', 300 * j, 110 * j, d, 0.05, 0.06);
  },
  thrownLand() {   // the throw ends: a heavy wet thump and a skid
    if (!ready() || !gap('thrownLand', 200)) return;
    const j = jitter(0.08);
    tone('sine', 150 * j, 42, 0.26, 0.3); noise(900 * j, 1, 0.12, 0.2, 'lowpass', 0, 250); noise(2600 * j, 2, 0.22, 0.05, 'bandpass', 0.05, 800); patter(4, 0.04, 0.18, 0.03);
  },
  // the stag beetle: an electric whine rising through its charge with crackles thickening in it
  // (returns a function that cuts it off), the zap of the release with a whoosh as the ball flies,
  // the crack of a hit; the explosion where it lands is sparkBoom
  sparkCharge(dur = 1) {
    if (!ready()) return null;
    const t = now(), k = pitch() * jitter(0.06), g = ctx.createGain(), oscs = [];
    for (const [type, f0, f1, v] of [['sawtooth', 160, 1300, 0.5], ['square', 240, 1950, 0.2], ['sine', 80, 320, 1]]) {
      const o = ctx.createOscillator(), og = ctx.createGain();
      o.type = type; og.gain.value = v;
      o.frequency.setValueAtTime(f0 * k, t); o.frequency.exponentialRampToValueAtTime(f1 * k, t + dur);
      o.connect(og).connect(g); share(g, o); o.start(t); o.stop(t + dur + 0.05); oscs.push(o);
    }
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.03, t + dur * 0.4); g.gain.exponentialRampToValueAtTime(0.075, t + dur);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.04);
    g.connect(sfxBus);
    for (let i = 0; i < 9; i++) { const d = dur * Math.sqrt(Math.random()); noise(3500 + Math.random() * 4000, 4, 0.025, 0.04 + 0.08 * d / dur, 'bandpass', d); }   // crackles, more as it nears
    return () => { const n = now(); g.gain.cancelScheduledValues(n); g.gain.setValueAtTime(g.gain.value, n); g.gain.exponentialRampToValueAtTime(0.0001, n + 0.05); for (const o of oscs) { try { o.stop(n + 0.06); } catch {} } };
  },
  sparkFire() {
    if (!ready()) return;
    const j = jitter(0.1);
    noise(7000 * j, 0.8, 0.05, 0.28, 'highpass');                       // the snap
    tone('sawtooth', 2600 * j, 220, 0.16, 0.08); tone('square', 1300 * j, 180, 0.12, 0.04);
    noise(1800 * j, 1.2, 0.35, 0.1, 'bandpass', 0.02, 600);              // the whoosh as it flies
  },
  sparkHit() {
    if (!ready() || !gap('sparkHit', 80)) return;
    const j = jitter(0.12);
    noise(5200 * j, 0.7, 0.07, 0.3, 'highpass'); tone('sawtooth', 1500 * j, 120, 0.18, 0.08); tone('sine', 140 * j, 50, 0.22, 0.12);
    for (let i = 0; i < 4; i++) noise(3000 + Math.random() * 3500, 3, 0.02, 0.05, 'bandpass', 0.08 + Math.random() * 0.3);
  },
  // the ball exploding: a sharp crack, a low boom with a rumble under it, then crackles and bits pattering down
  sparkBoom() {
    if (!ready() || !gap('sparkBoom', 70)) return;
    const j = jitter(0.12);
    noise(6000 * j, 0.7, 0.05, 0.3, 'highpass');
    tone('sine', 150 * j, 38, 0.4, 0.3); tone('square', 700 * j, 90, 0.12, 0.06);
    noise(380 * j, 0.9, 0.45, 0.28, 'lowpass', 0.01, 120);
    for (let i = 0; i < 6; i++) noise(2600 + Math.random() * 4000, 3, 0.02, 0.05, 'bandpass', 0.06 + Math.random() * 0.45);
    for (let i = 0; i < 3; i++) tone('triangle', (1800 + Math.random() * 1600) * j, 900, 0.04, 0.03, 0.2 + Math.random() * 0.3);
  },
  // the mantis: a dry rustle of a swat and the snap of its forelegs; the worm in it: a wet burst
  // out of the body and the crack of its whip
  mantisSwat() { if (!ready() || !gap('mantisSwat', 70)) return; const j = jitter(0.1); noise(2400 * j, 1.2, 0.12, 0.16, 'bandpass', 0, 900 * j); tone('square', 900 * j, 300, 0.05, 0.04, 0.09); noise(5000 * j, 3, 0.03, 0.12, 'bandpass', 0.1); },
  wormBurst() { if (!ready() || !gap('wormBurst', 70)) return; const j = jitter(0.1); noise(500 * j, 0.8, 0.35, 0.3, 'lowpass', 0, 160); tone('sine', 160 * j, 50, 0.3, 0.14); noise(2600 * j, 2, 0.15, 0.1, 'bandpass', 0.05); patter(4, 0.12, 0.3); },
  wormCrack() { if (!ready() || !gap('wormCrack', 70)) return; const j = jitter(0.1); noise(1600 * j, 1.5, 0.1, 0.12, 'bandpass', 0, 4800 * j); noise(7000 * j, 0.7, 0.04, 0.3, 'highpass', 0.09); noise(400 * j, 0.8, 0.12, 0.12, 'lowpass', 0.1, 120); patter(3, 0.14, 0.25); },
  // the worm's lash leaving: a whoosh as it cracks down (wormCrack is where it lands)
  whipLash() { if (!ready() || !gap('whipLash', 70)) return; const j = jitter(0.12); noise(1100 * j, 1.2, 0.12, 0.08, 'bandpass', 0, 4200 * j); },
  // wasps: a buzz climbing as one rears to dive (the only warning), the sting, one crawling out of its nest
  waspWind(dur = 0.5) {
    if (!ready()) return;
    if (gap('wing-alert', 420)) makeRoom(0.42);
    if (sample('wasp-wind', { urgent: true, max: 2 })) return;
    const t = now(), o = ctx.createOscillator(), o2 = ctx.createOscillator(), g = ctx.createGain(), k = pitch();
    o.type = 'sawtooth'; o2.type = 'square';
    o.frequency.setValueAtTime(190 * k, t); o.frequency.exponentialRampToValueAtTime(420 * k, t + dur);
    o2.frequency.setValueAtTime(196 * k, t); o2.frequency.exponentialRampToValueAtTime(430 * k, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.05, t + dur * 0.8); g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.08);
    o.connect(g); o2.connect(g); g.connect(sfxBus); share(g, o); share(g, o2);
    o.start(t); o2.start(t); o.stop(t + dur + 0.1); o2.stop(t + dur + 0.1);
  },
  waspSting() { if (!ready() || !gap('waspSting', 60)) return; if (sample('wasp-sting', { max: 2, urgent: true })) return; const j = jitter(0.1); noise(4200 * j, 2, 0.05, 0.25, 'bandpass'); tone('sawtooth', 900 * j, 120, 0.2, 0.08); noise(700 * j, 0.8, 0.2, 0.2, 'lowpass', 0.03, 200); patter(3, 0.1, 0.25); },
  // a wasp setting off on its dive: a buzzing rip that climbs away
  diveGo() { if (!ready() || !gap('diveGo', 80)) return; if (sample('dive', { max: 2, urgent: true })) return; const j = jitter(0.12); noise(2000 * j, 1.5, 0.2, 0.07, 'bandpass', 0, 5000 * j); tone('sawtooth', 420 * j, 620 * j, 0.15, 0.03); },
  // a firefly's lob: a soft rising hum as it lifts its tail (the warning), a wet pop as the glow leaves
  // it with a slow whistle rising and falling over its flight, a fizzing splash where it lands (a
  // thump under it when it catches you), and a hiss while the jelly stands in a pool
  glowWind(dur = 0.45) { if (!ready() || !gap('glowWind', 120)) return; const j = jitter(0.1); tone('sine', 300 * j, 620 * j, dur, 0.05); tone('triangle', 606 * j, 1240 * j, dur, 0.015); },
  glowLob(flight = 1.2) {
    if (!ready() || !gap('glowLob', 90)) return; const j = jitter(0.12);
    noise(900 * j, 2, 0.06, 0.1, 'bandpass', 0, 2200 * j); tone('sine', 420 * j, 180 * j, 0.09, 0.08);
    tone('sine', 1300 * j, 1900 * j, flight * 0.5, 0.012); tone('sine', 1900 * j, 1100 * j, flight * 0.5, 0.012, flight * 0.5);
  },
  glowLand(hit = false) {
    if (!ready() || !gap('glowLand', 70)) return; const j = jitter(0.14);
    noise(1500 * j, 1.5, 0.12, 0.16, 'bandpass', 0, 500 * j); noise(5000 * j, 1, 0.5, 0.05, 'highpass', 0.05);
    if (hit) tone('sine', 140 * j, 60, 0.15, 0.12);
    patter(4, 0.08, 0.3, 0.03);
  },
  // a butterfly's prism ball: a glassy shimmer rising as it grows (the warning), a bright toss, a
  // chime as each ring of bolts goes out (a different note each time), and a sparkling burst where it lands
  prismWind(dur = 0.6) { if (!ready() || !gap('prismWind', 120)) return; const j = jitter(0.1); tone('triangle', 520 * j, 1040 * j, dur, 0.035); tone('sine', 1560 * j, 2600 * j, dur, 0.012); tone('sine', 783 * j, 1566 * j, dur, 0.01); },
  prismThrow() { if (!ready() || !gap('prismThrow', 90)) return; const j = jitter(0.12); noise(1400 * j, 2, 0.08, 0.09, 'bandpass', 0, 3400 * j); tone('triangle', 1300 * j, 620 * j, 0.12, 0.05); },
  prismRing() {
    if (!ready() || !gap('prismRing', 60)) return; const j = jitter(0.04), n = [1, 1.25, 1.5, 2][(Math.random() * 4) | 0];
    tone('sine', 1320 * j * n, 1320 * j * n, 0.16, 0.03); tone('triangle', 2640 * j * n, 2400 * j * n, 0.1, 0.012); noise(6000 * j, 1, 0.06, 0.03, 'highpass');
  },
  prismBurst(hit = false) {
    if (!ready() || !gap('prismBurst', 70)) return; const j = jitter(0.12);
    noise(2600 * j, 1.5, 0.14, 0.14, 'bandpass', 0, 900 * j); tone('triangle', 1760 * j, 880 * j, 0.25, 0.03);
    if (hit) tone('sine', 150 * j, 60, 0.15, 0.12);
    patter(5, 0.07, 0.25, 0.025);
  },
  // the Morrowstrand's own bugs (coast-bugs.js). Sea firefly: a wet flick as it sets off, a soft pluck a light it hangs, each a step lower; then the spark takes them back up, a wet pop a step
  seaDart() { if (!ready() || !gap('seaDart', 80)) return; const j = jitter(0.06); noise(700 * j, 1, 0.3, 0.1, 'bandpass', 0, 1900 * j); tone('sine', 240 * j, 420 * j, 0.14, 0.07); },
  seaHang(i = 0) { if (!ready() || !gap('seaHang', 40)) return; const j = jitter(0.03), f = 520 * j * 0.92 ** i; tone('sine', f * 1.4, f, 0.16, 0.055); tone('triangle', f * 2, f * 2, 0.07, 0.014, 0.01); noise(1300 * j, 1.6, 0.05, 0.04, 'bandpass'); },
  seaBurst(i = 0, hit = false) {
    if (!ready() || !gap('seaBurst', 50)) return; const j = jitter(0.04), f = 230 * j * 1.09 ** i;
    tone('sine', f * 2, f * 0.6, 0.13, 0.12); noise(1700 * j, 1.2, 0.09, 0.13, 'bandpass', 0, 500 * j); noise(5200 * j, 1, 0.2, 0.025, 'highpass', 0.03);
    if (hit) tone('sine', 140 * j, 55, 0.17, 0.14);
  },
  // lacewing: two streamers whirring round faster and faster, a double whip crack as the sand stands up; the devil's hiss, turning; a low gust as it goes; it falls apart
  devilWind(dur = 0.6) { if (!ready() || !gap('devilWind', 120)) return; const j = jitter(0.08), n = 9; for (let i = 0; i < n; i++) { const u = i / n; noise((900 + 1700 * u) * j, 3, 0.07, 0.05 + 0.06 * u, 'bandpass', dur * (1 - (1 - u) ** 1.7), (1700 + 2300 * u) * j); } tone('triangle', 130 * j, 360 * j, dur, 0.025); },
  devilRise() { if (!ready() || !gap('devilRise', 90)) return; const j = jitter(0.08); for (const at of [0, 0.045]) { noise(6000 * j, 0.8, 0.025, 0.2, 'highpass', at); noise(2300 * j, 2, 0.06, 0.12, 'bandpass', at, 800); } noise(420 * j, 0.8, 0.5, 0.16, 'bandpass', 0.05, 1500 * j); tone('sine', 120 * j, 60, 0.2, 0.1); },
  devilSpin(k = 0) { if (!ready() || !gap('devilSpin', 150 - 60 * k)) return; const j = jitter(0.2); noise((650 + 900 * k) * j, 1.6, 0.24, 0.045 + 0.05 * k, 'bandpass', 0, (1100 + 1300 * k) * j); noise(5200 * j, 1, 0.16, 0.016, 'highpass'); },
  devilGo() { if (!ready() || !gap('devilGo', 70)) return; const j = jitter(0.08); noise(320 * j, 0.9, 0.55, 0.26, 'bandpass', 0, 1500 * j); noise(2600 * j, 1, 0.3, 0.08, 'bandpass', 0.04, 900 * j); tone('sine', 95 * j, 160 * j, 0.22, 0.12); },
  devilHit() { if (!ready() || !gap('devilHit', 70)) return; const j = jitter(0.08); noise(1500 * j, 0.8, 0.2, 0.24, 'bandpass', 0, 400 * j); noise(4800 * j, 1, 0.1, 0.1, 'highpass'); tone('sine', 210 * j, 60, 0.18, 0.17); patter(5, 0.04, 0.3, 0.04); },
  devilFall() { if (!ready() || !gap('devilFall', 70)) return; const j = jitter(0.1); noise(900 * j, 0.7, 0.45, 0.13, 'lowpass', 0, 170); patter(9, 0.06, 0.7, 0.04); },
  // mantis shrimp: a hard rattle of legs going in; a sub growl and clicking under the sand; two clubs like shots; the bubble's creak, and the crack as it shuts
  shrimpDig() { if (!ready() || !gap('burrowDig', 80)) return; const j = jitter(0.1); for (let i = 0; i < 9; i++) noise((2600 - 170 * i) * j, 3, 0.024, 0.11, 'bandpass', i * 0.035, 700); noise(1100 * j, 1.1, 0.42, 0.12, 'bandpass', 0.16, 320 * j); tone('sine', 150 * j, 52, 0.3, 0.1, 0.16); patter(6, 0.2, 0.3); },
  shrimpRumble(k = 0) { if (!ready() || !gap('burrowRumble', 330 - 130 * k)) return; const j = jitter(0.12), v = 0.7 + 0.9 * k; noise(230 * j, 0.8, 0.34, 0.09 * v, 'lowpass', 0, 90); tone('sawtooth', 48 * j, 39, 0.28, 0.03 * v); for (let i = 0; i < 3; i++) noise((2900 + 500 * i) * j, 9, 0.012, 0.05 * v, 'bandpass', 0.05 + i * 0.06); },
  shrimpBurst() { if (!ready() || !gap('burrowBurst', 70)) return; const j = jitter(0.06); for (const at of [0, 0.035]) { noise(5600 * j, 0.8, 0.03, 0.42, 'highpass', at); tone('square', 900 * j, 110, 0.045, 0.14, at); tone('sine', 210 * j, 34, 0.3, 0.32, at); } noise(700 * j, 0.8, 0.5, 0.28, 'lowpass', 0.03, 140); patter(10, 0.05, 0.45, 0.06); },
  shrimpHeave(k = 1) { if (!ready() || !gap('shrimpHeave', 120)) return; const j = jitter(0.05); tone('sine', (70 + 45 * k) * j, 36, 0.16 + 0.1 * k, 0.2 + 0.16 * k); noise((260 + 260 * k) * j, 0.8, 0.14 + 0.1 * k, 0.1 + 0.12 * k, 'lowpass', 0, 120); noise(1500 * j, 1, 0.2, 0.04 + 0.05 * k, 'bandpass', 0.03, 500); patter(2 + Math.round(4 * k), 0.06, 0.3, 0.035); },   // the heap under you, a step heavier each time
  snapSwell(secs = 0.47) { if (!ready() || !gap('snapSwell', 90)) return; const j = jitter(0.05); tone('sine', 190 * j, 520 * j, secs * 0.8, 0.07); for (let i = 0; i < 9; i++) { const u = i / 9, f = (380 + 700 * u) * j; tone('sine', f, f * 1.8, 0.035, 0.045, secs * (0.08 + 0.7 * u)); } tone('sine', 1500 * j, 260 * j, secs * 0.2, 0.08, secs * 0.8); },
  snapCrack(hit = false) { if (!ready() || !gap('snapCrack', 70)) return; const j = jitter(0.05); noise(7000 * j, 0.6, 0.022, 0.5, 'highpass'); tone('square', 1900 * j, 160, 0.03, 0.14); tone('sine', 260 * j, 30, 0.34, 0.32); noise(1300 * j, 0.8, 0.22, 0.18, 'bandpass', 0.01, 260); noise(5200 * j, 1, 0.5, 0.05, 'highpass', 0.05); if (hit) tone('sine', 170 * j, 55, 0.2, 0.16); },
  glowSizzle() { if (!ready() || !gap('glowSizzle', 220)) return; const j = jitter(0.15); noise(7000 * j, 1, 0.14, 0.04, 'highpass'); tone('sine', 900 * j, 1300 * j, 0.08, 0.01); },
  // a mosquito's bite: its thin whine climbing as it draws back (the warning), a zip as it darts in,
  // and a sharp prick as it bites
  biteWind(dur = 0.35) {
    if (!ready()) return;
    const t = now(), o = ctx.createOscillator(), o2 = ctx.createOscillator(), g = ctx.createGain(), k = pitch();
    o.type = 'sawtooth'; o2.type = 'triangle';
    o.frequency.setValueAtTime(560 * k, t); o.frequency.exponentialRampToValueAtTime(1150 * k, t + dur);
    o2.frequency.setValueAtTime(574 * k, t); o2.frequency.exponentialRampToValueAtTime(1180 * k, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.035, t + dur * 0.85); g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.06);
    o.connect(g); o2.connect(g); g.connect(sfxBus); share(g, o); share(g, o2);
    o.start(t); o2.start(t); o.stop(t + dur + 0.08); o2.stop(t + dur + 0.08);
  },
  biteGo() { if (!ready() || !gap('biteGo', 80)) return; const j = jitter(0.12); noise(4200 * j, 2, 0.12, 0.05, 'bandpass', 0, 7000 * j); tone('sawtooth', 1100 * j, 1500 * j, 0.1, 0.02); },
  // the vampire moth's: its wings beat faster and higher as it draws back (the same warning), then one rush of air
  mothWind(dur = 0.35) {
    if (!ready()) return;
    const n = 7, k = jitter(0.08);
    for (let i = 0; i < n; i++) { const u = i / n, at = dur * (1 - (1 - u) ** 1.5); noise((500 + 1100 * u) * k, 1.4, 0.04, 0.07 + 0.06 * u, 'bandpass', at, (300 + 600 * u) * k); }
    tone('triangle', 300 * k, 760 * k, dur, 0.03);
  },
  mothGo() { if (!ready() || !gap('biteGo', 80)) return; const j = jitter(0.12); noise(900 * j, 1.2, 0.16, 0.12, 'bandpass', 0, 2600 * j); tone('triangle', 700 * j, 1050 * j, 0.1, 0.025); },
  bite() { if (!ready() || !gap('bite', 60)) return; const j = jitter(0.12); noise(6000 * j, 3, 0.03, 0.14, 'bandpass'); tone('sine', 1800 * j, 700 * j, 0.06, 0.05); },
  waspHatch() { if (!ready() || !gap('waspHatch', 300)) return; noise(3000, 3, 0.08, 0.05, 'bandpass'); tone('sawtooth', 220, 260, 0.25, 0.02, 0.05); },
  // the Clog: a deep gurgle rising out of the drain, a wet growl of a roar, hair ropes creaking
  // taut then cracking down, a squelching roll, rustling hair, the drain glugging, a splat, death
  clogRise() {
    if (!ready()) return;
    if (ROLES['boss-entrance']) return sfx.bossEntrance();
    for (let k = 0; k < 10; k++) { const f = 90 + Math.random() * 160; tone('sine', f, f * 1.8, 0.09, 0.12, k * 0.12 + Math.random() * 0.05); }
    noise(300, 0.8, 1.4, 0.18, 'lowpass', 0, 900);
  },
  clogRoar() {
    if (!ready()) return;
    tone('sawtooth', 75, 52, 1.0, 0.16); tone('square', 112, 70, 0.9, 0.06);
    noise(500, 0.7, 1.0, 0.2, 'lowpass', 0, 200);
    for (let k = 0; k < 6; k++) { const f = 120 + Math.random() * 120; tone('sine', f, f * 1.6, 0.06, 0.07, 0.1 + k * 0.14); }   // gurgling in it
  },
  clogLashWind() { if (!ready()) return; if (ROLES['boss-windup']) return sfx.bossWind(); warnRoom(); tone('sawtooth', 160, 420, 0.8, 0.04); noise(2200, 3, 0.8, 0.05, 'bandpass', 0, 4000); },
  // the crack (transient), the wet slap down (body), hair and gunk pattering after (debris)
  clogLash() {
    if (!ready()) return; if (ROLES['boss-strike']) return sfx.bossStrike(); const j = jitter(0.1);
    noise(6000 * j, 0.6, 0.06, 0.4, 'highpass'); noise(700 * j, 0.9, 0.25, 0.3, 'lowpass', 0.03, 150); tone('sine', 160 * j, 50, 0.25, 0.25, 0.03);
    for (let k = 0; k < 4; k++) noise(1400 + Math.random() * 2400, 3, 0.02, 0.05, 'bandpass', 0.09 + Math.random() * 0.25);
  },
  clogRollWind() { if (!ready()) return; warnRoom(); tone('sawtooth', 80, 300, 1.0, 0.06); noise(900, 1, 1.0, 0.08, 'bandpass', 0, 2500); },
  clogRoll() { if (!ready()) return; const j = jitter(0.1); noise(2200 * j, 1.2, 0.05, 0.12, 'bandpass'); noise(250 * j, 0.7, 1.1, 0.28, 'lowpass', 0, 600); for (let k = 0; k < 8; k++) noise(500 * jitter(0.15), 2, 0.06, 0.1, 'lowpass', k * 0.13); },
  clogRustle() { if (!ready()) return; for (let k = 0; k < 8; k++) noise(3000 + Math.random() * 2000, 2, 0.08, 0.05, 'bandpass', k * 0.1); },
  // the snap of hair springing up (transient), a wet thump (body), strands settling (debris)
  clogSnare() {
    if (!ready()) return; const j = jitter(0.1);
    noise(4500 * j, 0.8, 0.15, 0.3, 'highpass'); noise(1200 * j, 1.5, 0.3, 0.15, 'bandpass', 0.03, 400);
    tone('sine', 130 * j, 50, 0.18, 0.18, 0.02);
    for (let k = 0; k < 4; k++) noise(3000 + Math.random() * 2500, 3, 0.03, 0.04, 'bandpass', 0.12 + Math.random() * 0.25);
  },
  // a glob of gunk spat out as it spins: a wet click (transient) and a short whiz away (travel)
  clogSpit() { if (!ready() || !gap('clogSpit', 60)) return; const j = jitter(0.15); noise(1800 * j, 2, 0.03, 0.12, 'bandpass'); tone('sine', 260 * j, 120 * j, 0.05, 0.06); noise(2400 * j, 1.4, 0.16, 0.05, 'bandpass', 0.02, 900); },
  // a rubber duck squashed by a hair chunk: a squeak that wheezes up and back down
  duckSqueak() {
    if (!ready() || !gap('duckSqueak', 50)) return; const j = jitter(0.12);
    tone('square', 900 * j, 1500 * j, 0.07, 0.035); tone('square', 1500 * j, 1100 * j, 0.1, 0.03, 0.07); noise(3500 * j, 3, 0.12, 0.03, 'bandpass', 0.02);
  },
  // it shakes the tangles loose: a wet rip (transient), a squelch (body), hair landing (debris)
  clogShed() {
    if (!ready()) return; const j = jitter(0.1);
    noise(3800 * j, 1, 0.08, 0.22, 'bandpass', 0, 1200); noise(600 * j, 0.9, 0.2, 0.22, 'lowpass', 0.02, 180); tone('sine', 150 * j, 60, 0.16, 0.15, 0.02);
    for (let k = 0; k < 5; k++) noise(1200 + Math.random() * 2000, 3, 0.03, 0.05, 'bandpass', 0.15 + Math.random() * 0.25);
  },
  // the tap running into the tub, then the plug pulled: a glugging rush and a deep sucking whirl
  clogPour(dur = 2) { if (!ready()) return; noise(2600, 0.6, dur, 0.22, 'bandpass', 0, 1200); noise(600, 0.8, dur, 0.12, 'lowpass', 0, 300); },
  clogDrain(dur = 2.4) {
    if (!ready()) return;
    noise(400, 1.2, dur, 0.3, 'lowpass', 0, 90);
    tone('sine', 140, 45, dur, 0.18);
    for (let k = 0; k * 0.11 < dur; k++) { const f = 60 + Math.random() * 120; tone('sine', f, f * 2.2, 0.07, 0.12, k * 0.11 + Math.random() * 0.04); }
  },
  // the Clog bounding about: a soft hop off (small) and a squelchy thud as it lands (`land`)
  clogHop(land = false) {
    if (!ready() || !gap('clogHop' + land, 120)) return;
    const j = jitter(0.12);
    if (land) { tone('sine', 150 * j, 55, 0.13, 0.13); noise(500 * j, 0.8, 0.1, 0.08, 'lowpass', 0, 180); noise(1500 * j, 2, 0.04, 0.03, 'bandpass', 0.02); }
    else noise(900 * j, 1.2, 0.12, 0.04, 'bandpass', 0, 1800);
  },
  // a big leap: a wet heave and a rising whoosh as it flies
  clogLeap() {
    if (!ready()) return;
    const j = jitter(0.1);
    tone('sine', 110 * j, 210 * j, 0.14, 0.12); noise(700 * j, 1, 0.1, 0.12, 'lowpass', 0, 300);
    noise(900 * j, 1.1, 0.5, 0.1, 'bandpass', 0.05, 2600);
  },
  // the Clog slamming into you or the tub: a heavy wet thud, a splat, and bits pattering down
  clogSlam() {
    if (!ready() || !gap('clogSlam', 90)) return;
    const j = jitter(0.1);
    tone('sine', 115 * j, 36, 0.32, 0.34); noise(800 * j, 0.8, 0.28, 0.3, 'lowpass', 0, 140);
    noise(1900 * j, 1.4, 0.08, 0.18, 'bandpass', 0.01, 700);
    for (let k = 0; k < 5; k++) noise(1200 + Math.random() * 2600, 3, 0.02, 0.05, 'bandpass', 0.08 + Math.random() * 0.3);
  },
  clogSplat() { if (!ready() || !gap('clogSplat', 70)) return; noise(900 * jitter(), 1, 0.12, 0.22, 'lowpass', 0, 250); tone('sine', 140, 60, 0.1, 0.12); },
  clogDeath() {
    if (!ready()) return;
    tone('sawtooth', 120, 30, 2.2, 0.15); noise(300, 0.7, 2.2, 0.25, 'lowpass', 0, 60);
    for (let k = 0; k < 16; k++) { const f = 60 + Math.random() * 150; tone('sine', f, f * 1.5, 0.1, 0.1, k * 0.13 + Math.random() * 0.06); }
  },
  // the ladybug and its missile: a buzz on take-off, a tap as it lands, the lock-on beeps (higher
  // as it closes in), the ignition roar, the rocket's hiss, the engine coughing out, the clink of
  // a spent one landing, the explosion
  ladyBuzz() { if (!ready()) return; tone('sawtooth', 170, 230, 0.35, 0.035); tone('sawtooth', 176, 238, 0.35, 0.025); },
  ladyLand() { if (!ready() || !gap('ladyLand', 80)) return; tone('triangle', 600, 300, 0.05, 0.05); },
  lockBeep(k = 0, pan = null) {
    if (!ready()) return;
    // Only the first beep is a full warning. Leave the accelerating countdown intact.
    if (k === 0) {
      makeRoom(0.45);
      if (pan !== null) { if (sample('offscreen', { pan, urgent: true, max: 2 })) return; }
      else if (sample('lock', { urgent: true, max: 2 })) return;
    }
    const f = 1500 + k * 900; tone('square', f, f, 0.045, 0.035);
  },
  missileLaunch() {
    if (!ready()) return;
    const j = jitter(0.1);
    noise(5000 * j, 0.7, 0.08, 0.25, 'highpass');                     // the crack of ignition
    noise(400 * j, 0.7, 0.6, 0.3, 'lowpass', 0.02, 2600 * j);         // the roar, rising
    tone('sawtooth', 110 * j, 380 * j, 0.5, 0.07, 0.02);
  },
  missileHiss() { if (!ready() || !gap('missileHiss', 150)) return; noise(3800 * jitter(), 1.4, 0.24, 0.035, 'bandpass'); },
  missileSputter() { if (!ready()) return; tone('sawtooth', 300, 70, 0.7, 0.06); for (let k = 0; k < 5; k++) noise(700, 1, 0.05, 0.12, 'lowpass', 0.05 + k * 0.11 + Math.random() * 0.05); },
  missileCough() { if (!ready() || !gap('missileCough', 90)) return; noise(500 * jitter(0.2), 1, 0.06, 0.1, 'lowpass'); },
  missileClink() { if (!ready()) return; tone('triangle', 2300, 2200, 0.09, 0.05); tone('triangle', 3400, 3300, 0.06, 0.03, 0.05); noise(1500, 1, 0.3, 0.06, 'bandpass', 0.05, 600); },
  missileBoom() {
    if (!ready() || !gap('missileBoom', 70)) return;
    const j = jitter(0.1);
    noise(3000 * j, 0.6, 0.15, 0.35, 'highpass');
    noise(500 * j, 0.7, 0.7, 0.45, 'lowpass', 0, 60);
    tone('sine', 120 * j, 35, 0.6, 0.4);
    for (let k = 0; k < 6; k++) noise(2500 + Math.random() * 3000, 3, 0.02, 0.08, 'bandpass', 0.08 + Math.random() * 0.35);   // crackle
  },
  // the Cream Whipper: the regulator hissing as a balloon fills (rubber creaking as it stretches),
  // the squeak as it lets go, the bang when it bursts, the cream spraying
  balloonFill(dur = 1, rubber = true) {   // rubber false: the cream piping's hiss, which has no balloon in it
    if (!ready()) return;
    if (rubber) if (sample('balloon-fill', { urgent: true })) return;
    noise(3500, 1.5, dur, 0.08, 'bandpass', 0, 5500);
    for (let k = 0; k < 4; k++) tone('triangle', 300 + k * 90, 380 + k * 120, 0.08, 0.035, k * dur / 4 + 0.05);
  },
  balloonLoose() { if (!ready()) return; if (sample('balloon-loose', { urgent: true })) return; const j = jitter(0.08); tone('square', 900 * j, 1400 * j, 0.12, 0.03); tone('sine', 600 * j, 1100 * j, 0.15, 0.04); noise(3000 * j, 1.5, 0.25, 0.04, 'bandpass', 0.05, 1500); },
  balloonTick() { if (!ready() || !gap('balloonTick', 80)) return; tone('sine', 1800, 1700, 0.03, 0.03); },
  balloonPop() {
    if (!ready()) return;
    if (sample('balloon-pop', { urgent: true })) return;
    const j = jitter(0.1);
    noise(2500 * j, 0.6, 0.18, 0.5, 'highpass'); noise(400 * j, 0.8, 0.35, 0.35, 'lowpass', 0, 90);
    tone('sine', 140 * j, 40, 0.4, 0.35);
    for (let k = 0; k < 5; k++) noise(5000 + Math.random() * 3000, 4, 0.015, 0.06, 'bandpass', 0.05 + k * 0.04);   // scraps of rubber
  },
  // your ears going funny: a long slide down
  daze() { if (!ready()) return; tone('sine', 520, 180, 0.9, 0.08); tone('triangle', 260, 90, 1.1, 0.06); },
  // the nozzle opening (a pssht), the cream rushing out, and it sputtering as it runs dry
  creamSpray(dur = 0.8) {
    if (!ready()) return; const j = jitter(0.1);
    if (sample('cream-spray', { urgent: true })) return;   // the opening burst; the stream itself stays synthesized
    noise(5200 * j, 1, 0.05, 0.16, 'highpass'); noise(2600 * j, 0.9, dur, 0.18, 'bandpass', 0, 1600); noise(700 * j, 1, dur * 0.6, 0.1, 'lowpass');
    for (let k = 0; k < 3; k++) noise(1100 * jitter(0.2), 2, 0.04, 0.06, 'lowpass', dur - 0.1 + k * 0.06);
  },
  // cream splatting onto the jelly: a soft wet slap and a few drops
  creamSplat() { if (!ready() || !gap('creamSplat', 80)) return; const j = jitter(0.12); if (sample('cream-splat', { urgent: true })) return; noise(1500 * j, 1, 0.1, 0.2, 'lowpass', 0, 400); tone('sine', 240 * j, 110, 0.09, 0.08); for (let k = 0; k < 3; k++) noise(3500 * jitter(0.3), 3, 0.02, 0.04, 'bandpass', 0.06 + k * 0.05); },
  // the Wall Clock: a tick, a whoosh as its hand sweeps, a bronze bell for each chime (k: which, a
  // little lower each time), the wreath whirring through the air
  // the Alligator (elites.js): a soft plush thump on the bed, its tail or its whole body landing
  // (k: how heavy) a fabric slap, the plush body's thump, then a soft patter as the quilt settles
  crocThump(k = 1) {
      if (!ready() || !gap('crocThump', 60)) return; const before = taken; if (sample('croc-thump', { urgent: true, vol: 0.6 + 0.3 * k, rate: 1.16 - 0.14 * k })) return; under(before, () => { const j = jitter(0.1);
      noise(1500 * j, 1.2, 0.035, 0.12 * Math.min(1, k), 'bandpass', 0, 600);
      noise(260 * j, 0.8, 0.18 * k, 0.3, 'lowpass', 0, 90); tone('sine', 110 * j, 45, 0.22 * k, 0.22);
      for (let i = 0; i < 3; i++) noise((500 + Math.random() * 400) * j, 1.5, 0.04, 0.05 * Math.min(1, k), 'lowpass', 0.07 + i * 0.05 + Math.random() * 0.02);
    });
  },
  // its leap: it shoves off the quilt with a hiss and a heave of air
  crocLeap() { if (!ready()) return; const before = taken; if (sample('croc-leap', { urgent: true })) return; under(before, () => { sfx.wind(true); sfx.crocThump(0.5); }); },
  // the Great White One (shark.js): every attack has its own sound, wet and heavy like a plush
  // shark in a sheet of water
  // its jaws snapping shut: a breath in, a hard clack, a felt crunch and a deep chomp under it
  sharkChomp() {
    if (!ready() || !gap('sharkChomp', 70)) return; const j = jitter(0.08);
    noise(1400 * j, 1, 0.08, 0.06, 'bandpass', 0, 3200);
    noise(5200 * j, 2.5, 0.025, 0.24, 'bandpass', 0.07); tone('square', 320 * j, 90, 0.06, 0.1, 0.07);
    noise(700 * j, 0.8, 0.16, 0.3, 'lowpass', 0.075, 140); tone('sine', 85 * j, 34, 0.3, 0.32, 0.07);
    for (let i = 0; i < 3; i++) noise((2600 + Math.random() * 1600) * j, 4, 0.018, 0.05, 'bandpass', 0.13 + i * 0.035);
  },
  // a fin or tail sweeping through the water (k: how long): a rising swish and a spray behind it
  sharkSwish(k = 1) {
    if (!ready() || !gap('sharkSwish', 90)) return; const j = jitter(0.12);
    noise(600 * j, 1.6, 0.22 * k, 0.16, 'bandpass', 0, 3400 * j); noise(4200 * j, 1, 0.16 * k, 0.07, 'highpass', 0.08 * k);
    tone('sine', 150 * j, 70, 0.18 * k, 0.08);
  },
  // the whole shark crashing down (a leap, an eruption, heavy: the big ones): a sub boom, a slap
  // of water, the splash sheet hissing out and drops raining back
  sharkSlam(heavy = false) {
    if (!ready() || !gap('sharkSlam', 80)) return; if (heavy && ROLES['boss-strike']) return sfx.bossStrike(); const j = jitter(0.08), k = heavy ? 1 : 0.65;
    tone('sine', 95 * j, 30, 0.55 * k, 0.36 * k); noise(240 * j, 0.7, 0.45 * k, 0.32 * k, 'lowpass', 0, 50);
    noise(3600 * j, 1, 0.05, 0.22 * k, 'highpass'); noise(1500 * j, 0.8, 0.5 * k, 0.12 * k, 'bandpass', 0.02, 4800 * j);
    for (let i = 0; i < 6; i++) noise((2400 + Math.random() * 2600) * j, 5, 0.014, 0.045 * k, 'bandpass', 0.16 + i * 0.05 + Math.random() * 0.04);
  },
  // going under: a gulp, a sucking swirl, bubbles up after it
  sharkDive() {
    if (!ready() || !gap('sharkDive', 120)) return; const j = jitter(0.1);
    tone('sine', 260 * j, 70 * j, 0.16, 0.14); noise(1900 * j, 1.2, 0.32, 0.1, 'bandpass', 0.02, 380 * j);
    for (let i = 0; i < 5; i++) tone('sine', (520 + Math.random() * 500) * j, (900 + Math.random() * 500) * j, 0.04, 0.035, 0.2 + i * 0.06);
  },
  // something big rising under the water toward you: a low surge that swells to the moment it breaks
  // the jaw wall coming up: a long low grind while the fins and wall rise, then the teeth clicking up in a ripple
  sharkWallRise(time = 2.4) {
    if (!ready() || !gap('sharkWallRise', 400)) return; const j = jitter(0.06);
    noise(150 * j, 2.2, time, 0.30, 'bandpass', 0, 260 * j); noise(520 * j, 3, time * 0.9, 0.07, 'bandpass', 0.05, 380 * j);
    tone('sawtooth', 48 * j, 62 * j, time, 0.05);
    for (let i = 0; i < 9; i++) noise((900 + Math.random() * 1800) * j, 6, 0.04, 0.05, 'bandpass', Math.random() * time * 0.9);
    for (let i = 0; i < 10; i++) noise((2600 + i * 240) * j, 7, 0.025, 0.07, 'bandpass', time * (0.72 + i * 0.027));   // the teeth clicking up round the ring
  },
  // the jaw seated: a heavy thud and a dust patter
  sharkWallSeat() {
    if (!ready() || !gap('sharkWallSeat', 400)) return; const j = jitter(0.06);
    tone('sine', 78 * j, 34, 0.5, 0.42); noise(220 * j, 0.7, 0.4, 0.3, 'lowpass', 0, 60);
    noise(1400 * j, 0.8, 0.12, 0.1, 'bandpass', 0.01, 3800 * j);
    for (let i = 0; i < 5; i++) noise((2400 + Math.random() * 2400) * j, 5, 0.012, 0.04, 'bandpass', 0.12 + i * 0.05 + Math.random() * 0.04);
  },
  sharkRumble(time = 0.6) {
    if (!ready() || !gap('sharkRumble', 200)) return; if (ROLES['boss-windup']) return sfx.bossWind(); warnRoom(); const j = jitter(0.08);
    tone('sawtooth', 48 * j, 70 * j, time, 0.05); noise(180 * j, 0.8, time, 0.12, 'lowpass', 0, 420 * j);
  },
  // a fish flung out of a whirlwind (a wet flip) and landing (a slap and a splash circle opening)
  sharkFish(landing = false) {
    if (!ready() || !gap(landing ? 'sharkFishLand' : 'sharkFish', 70)) return; const j = jitter(0.15);
    if (!landing) { noise(2800 * j, 2, 0.03, 0.08, 'bandpass'); tone('sine', 520 * j, 980 * j, 0.07, 0.04); return; }
    noise(4200 * j, 1, 0.035, 0.12, 'highpass'); tone('sine', 210 * j, 70, 0.1, 0.12); noise(900 * j, 1, 0.18, 0.08, 'lowpass', 0.02, 260);
  },
  // its tornadoes spinning up: a howling swirl that climbs
  sharkTornado() {
    if (!ready() || !gap('sharkTornado', 300)) return; const j = jitter(0.08);
    noise(500 * j, 3, 0.9, 0.1, 'bandpass', 0, 2200 * j); noise(1100 * j, 4, 0.7, 0.06, 'bandpass', 0.15, 3000 * j); tone('sine', 90 * j, 160 * j, 0.8, 0.07);
  },
  // the Bull: its rush landing (a snap, a deep boom through the table, stuffing pattering down), a
  // puff for each spiral beat, a spiral Shot striking, the snort sending its little bulls off and
  // a little bull bursting (hit: on the jelly, heavier)
  bullRush() {
      if (!ready()) return; const before = taken; if (sample('bull-rush', { urgent: true })) return; under(before, () => { const j = jitter(0.1);
      noise(2600 * j, 1, 0.04, 0.2, 'bandpass'); noise(300 * j, 0.7, 0.6, 0.38, 'lowpass', 0, 60); tone('sine', 120 * j, 38, 0.5, 0.3);
      for (let i = 0; i < 5; i++) noise((700 + Math.random() * 600) * j, 2, 0.04, 0.05, 'lowpass', 0.1 + i * 0.06 + Math.random() * 0.03);
    });
  },
  // its hoof on the table top, stamping before it runs
  bullStamp() { if (!ready() || !gap('bullStamp', 60)) return; const j = jitter(0.1), before = taken; if (sample('bull-stamp', { urgent: true })) return; under(before, () => { noise(1500 * j, 1.2, 0.035, 0.06, 'bandpass', 0, 600); noise(260 * j, 0.8, 0.09, 0.3, 'lowpass', 0, 90); tone('sine', 110 * j, 45, 0.11, 0.22); }); },
  bullShot() { if (!ready() || !gap('bullShot', 70)) return; const before = taken; if (sample('bull-shot', { max: 2 })) return; under(before, () => { const j = jitter(0.15); noise(1800 * j, 2, 0.05, 0.05, 'bandpass', 0, 3200 * j); tone('sine', 260 * j, 140 * j, 0.05, 0.035); }); },
  bullHit() { if (!ready() || !gap('bullHit', 60)) return; quieter(2.8, () => { const j = jitter(0.12); noise(3000 * j, 2, 0.03, 0.1, 'bandpass'); tone('sine', 180 * j, 70 * j, 0.09, 0.1); noise(900 * j, 1.5, 0.05, 0.04, 'lowpass', 0.05); }); },
  bullSnort() { if (!ready()) return; const before = taken; if (sample('bull-snort', { urgent: true })) return; under(before, () => { const j = jitter(0.1); for (let i = 0; i < 2; i++) noise(900 * j, 1.2, 0.12, 0.12, 'bandpass', i * 0.14, 400); tone('sawtooth', 90 * j, 70 * j, 0.25, 0.03, 0.04); }); },
  bullMini(hit = false) {
      if (!ready() || !gap('bullMini', 30)) return; const before = taken; if (sample('bull-burst', { urgent: true, vol: hit ? 1.3 : 1, rate: hit ? 0.85 : 1 })) return; under(before, () => { const j = jitter(0.12);
      noise(2400 * j, 1.5, 0.03, 0.12, 'bandpass'); tone('sine', (hit ? 130 : 200) * j, 50, hit ? 0.2 : 0.1, hit ? 0.2 : 0.12);
      for (let i = 0; i < (hit ? 4 : 2); i++) noise((800 + Math.random() * 500) * j, 2, 0.03, 0.04, 'lowpass', 0.05 + i * 0.04);
    });
  },
  // the Latticework Coffer (elites.js): its bellows wheezing out as the lid shoots off (dur: how
  // long it unfolds) and the lid slamming down; its lid creaking open (dur), the tongue lashing
  // out (and snapping back), latching on wet, and the chomp; its jewels pinging off its lid (k:
  // which one, each a little higher), whistling down (dur: how long they fall) and cracking apart
  cofferWheeze(dur = 0.5) {
      if (!ready()) return; const before = taken; if (sample('coffer-wheeze', { urgent: true, secs: dur })) return; under(before, () => {
      noise(700, 1.2, dur, 0.14, 'bandpass', 0, 2200);
      for (const f of [196, 247, 294]) tone('sawtooth', f * jitter(0.02), f * 1.06, dur, 0.018);   // a reedy accordion chord
    });
  },
  cofferSlam() {
      if (!ready() || !gap('cofferSlam', 60)) return; const before = taken; if (sample('coffer-slam', { urgent: true })) return; under(before, () => { const j = jitter(0.1);
      noise(3200 * j, 2, 0.03, 0.12, 'bandpass'); noise(320 * j, 0.8, 0.16, 0.32, 'lowpass', 0, 90); tone('square', 140 * j, 55, 0.12, 0.08);
      for (let i = 0; i < 3; i++) { const f = (900 + Math.random() * 700) * j; tone('triangle', f, f * 0.8, 0.03, 0.025, 0.05 + i * 0.04 + Math.random() * 0.02); }   // the lattice rattling
    });
  },
  cofferCreak(dur = 0.4) { if (!ready()) return; const before = taken; if (sample('coffer-creak', { urgent: true, secs: dur })) return; under(before, () => { tone('sawtooth', 70, 110, dur, 0.05); noise(1100, 6, dur, 0.06, 'bandpass', 0, 600); }); },
  tongueLash() { if (!ready() || !gap('tongueLash', 80)) return; const before = taken; if (sample('coffer-lash', { urgent: true })) return; under(before, () => { noise(5000, 0.7, 0.07, 0.25, 'highpass'); noise(1400, 1.5, 0.12, 0.14, 'bandpass', 0, 3600); }); },
  tongueLatch() { if (!ready()) return; const before = taken; if (sample('coffer-latch', { urgent: true })) return; under(before, () => { noise(600, 1.4, 0.18, 0.25, 'lowpass', 0, 200); tone('sine', 300, 120, 0.15, 0.12); tone('sine', 520, 260, 0.08, 0.05, 0.05); }); },
  cofferChomp() { if (!ready()) return; const before = taken; if (sample('coffer-chomp', { urgent: true })) return; under(before, () => { const j = jitter(0.1); noise(900 * j, 0.9, 0.12, 0.35, 'lowpass', 0, 160); tone('square', 220 * j, 60, 0.1, 0.1); noise(4000 * j, 1.5, 0.04, 0.2, 'bandpass', 0.02); tone('sine', 90 * j, 40, 0.22, 0.25); noise(1600, 1, 0.16, 0.12, 'lowpass', 0.05, 500); }); },
  // chewing on the jelly: a short wet crunch each bite, its pitch a little different every time;
  // the spit: a wet splat and a puff of air
  cofferCrunch() { if (!ready() || !gap('cofferCrunch', 60)) return; const before = taken; if (sample('coffer-crunch', { urgent: true })) return; under(before, () => { const j = jitter(0.15); noise(2600 * j, 1.2, 0.07, 0.22, 'bandpass', 0, 900); tone('square', 160 * j, 70, 0.06, 0.07); noise(700 * j, 0.8, 0.1, 0.12, 'lowpass', 0.02, 250); }); },
  cofferSpit() { if (!ready()) return; const before = taken; if (sample('coffer-spit', { urgent: true })) return; under(before, () => { const j = jitter(0.1); noise(1200 * j, 0.7, 0.18, 0.22, 'lowpass', 0, 3200); tone('sine', 420 * j, 160, 0.12, 0.08); noise(5000, 1, 0.06, 0.08, 'highpass', 0.08); }); },
  // the Singing Bowl: a struck rim (a wooden tok, then the bowl's long inharmonic ring; the faster
  // second ring of an angry bar a fourth higher), the rim rubbed into song, the hum let go, a ring's echo coming back, one landing
  // (its takes are at the bowl's own pitch: the notes worked out under one keep to it, or the two would beat)
  bowlStrike(high = false) {
      if (!ready() || !gap('bowlStrike', 80)) return; const before = taken; if (sample('bowl-strike', { urgent: true, steady: true, rate: high ? 293 / 220 : 1 })) return; under(before, () => { const j = taken === before ? jitter(0.03) : 1, f = (high ? 293 : 220) * j;
      noise(2400 * j, 2, 0.03, 0.14, 'bandpass'); tone('triangle', 900 * j, 500 * j, 0.04, 0.08);       // the striker's tok
      for (const [m, v, d] of [[1, 0.13, 2.4], [1.006, 0.07, 2.2], [2.71, 0.06, 1.5], [5.13, 0.03, 0.9], [8.27, 0.015, 0.5]]) tone('sine', f * m, f * m * 0.997, d, v);
      patter(3, 0.05, 0.25, 0.025);                                                                   // the glints falling
    });
  },
  bowlSing(dur = 1.5) {
      if (!ready()) return; const before = taken; if (sample('bowl-sing', { urgent: true, steady: true, peakAt: now() + dur })) return; const j = taken === before ? jitter(0.03) : 1, f = 440 * j;
      for (let k = 0; k < 6; k++) { tone('sine', f, f * 1.003, dur * 0.45, 0.012 + k * 0.01, k * dur / 7); tone('sine', f * 2.71, f * 2.72, dur * 0.3, 0.004 + k * 0.003, k * dur / 7); }   // swelling as it's rubbed
      noise(1800 * j, 4, dur, 0.025, 'bandpass', 0, 2600 * j);                                          // the rub round the rim
  },
  bowlHum() {                                                                                    // the swelled song let go: a wide, low, beating swell and a bright shimmer over it
      if (!ready()) return; const before = taken; if (sample('bowl-hum', { urgent: true, steady: true })) return; under(before, () => { const j = taken === before ? jitter(0.03) : 1, f = 110 * j;
      tone('sine', f, f * 0.99, 1.4, 0.2); tone('sine', f * 1.014, f * 1.0, 1.4, 0.15); tone('sine', f * 2, f * 1.98, 1, 0.08); tone('sine', f * 2.71, f * 2.68, 0.7, 0.04);
      noise(900 * j, 1.2, 0.5, 0.12, 'lowpass', 0, 220); noise(5200, 2, 0.04, 0.06, 'highpass'); patter(4, 0.03, 0.3, 0.025);
    });
  },
  bowlEcho() {                                                                                    // a ring coming back in: the strike's ring, softer and a step down
      if (!ready() || !gap('bowlEcho', 80)) return; const before = taken; if (sample('bowl-echo', { urgent: true, steady: true })) return; under(before, () => { const j = taken === before ? jitter(0.03) : 1, f = 185 * j;
      for (const [m, v, d] of [[1, 0.07, 1.4], [2.71, 0.03, 0.8], [5.13, 0.015, 0.5]]) tone('sine', f * m, f * m * 0.99, d, v);
      noise(1800 * j, 2, 0.2, 0.04, 'bandpass', 0, 600);
    });
  },
  bowlHit() { if (!ready() || !gap('bowlHit', 60)) return; const before = taken; if (sample('bowl-hit', { urgent: true })) return; under(before, () => { const j = jitter(0.08); tone('sine', 180 * j, 90, 0.16, 0.16); noise(1100 * j, 1, 0.08, 0.1, 'lowpass'); tone('sine', 1320 * j, 1300 * j, 0.25, 0.025, 0.02); patter(4, 0.03, 0.2, 0.03); }); },
  // the Veilcrane (elites.js): breath, glass and wood on soft moss. Its takes are real birds, feathers, cloth and soil (pack elite-veilcrane):
  // its calls, telegraphs and big hits keep these sounds as a light top (under), the rest play recorded alone. Its voice: a hollow two-note crane trumpet (an odd-harmonic
  // reed through a soft lowpass, breath riding on its pitch, a glassy overtone left ringing). hope asks (the second note
  // rises); heartbreak cracks upward and falls, rougher as it goes; well is a warm open chord
  craneCall(mood) {
    if (!ready() || !gap('craneCall', 300)) return;
    const before = taken;
    if (mood === 'well') { if (sample('crane-well')) return; } else if (mood === 'heartbreak') { if (sample('crane-cry')) return; } else if (sample('crane-call')) return;
    const j = jitter(0.035), throat = ctx.createBiquadFilter();
    throat.type = 'lowpass'; throat.frequency.value = 2100; throat.Q.value = 1.6; throat.connect(sfxBus);
    const note = (path, dur, vol, delay, peak, out = throat) => {
      const p = path.map((f) => f * j);
      swell('triangle', p, dur, vol, { delay, peak, out }); swell('square', p.map((f) => f * 1.003), dur, vol * 0.2, { delay, peak, out });
      swell('noise', p.map((f) => f * 2), dur, vol * 0.7, { delay, peak: peak * 0.6, q: 2.5 });
      swell('sine', p.map((f) => f * 2.76), dur, vol * 0.13, { delay, peak });
    };
    under(before, () => { if (mood === 'well') {
      [294, 440, 587, 740].forEach((f, i) => note([f * 0.97, f, f], 1.6 - i * 0.12, 0.042 - i * 0.006, i * 0.12, 0.35));
      for (const [f, d] of [[1175, 0.3], [1760, 0.5]]) tone('sine', f * j, f * j, 1, 0.009, d);
    } else if (mood === 'heartbreak') {
      const rough = tremolo(now(), now() + 1.45, 26, 0.38); rough.lfo.frequency.linearRampToValueAtTime(44, now() + 1.3); rough.out.connect(throat); share(throat, rough.lfo);
      note([600, 690], 0.2, 0.074, 0, 0.4);
      note([1040, 790, 720, 560, 430, 320], 1.2, 0.099, 0.19, 0.12, rough.out);               // the voice breaks up, then falls away
      noise(2600 * j, 3, 0.04, 0.031, 'bandpass', 0.19); tone('sine', 1290 * j, 1240 * j, 0.7, 0.01, 0.6);
    } else {
      note([370, 392, 385], 0.27, 0.068, 0, 0.35);
      note([440, 587, 600, 660], 0.64, 0.087, 0.25, 0.3);
      tone('sine', 1760 * j, 1770 * j, 0.45, 0.009, 0.45);
    } });
  },
  // a foot planted (k: how hard; it walks at about 0.3): a soft knock on the root, the moss giving, a tiny wet sour tick
  craneStep(k = 1, stamp = false) {   // stamp: the blow of its Waltz, which is always heard
    if (!ready() || !gap('craneStep', 90)) return; const j = jitter(0.12);
    quieter(Math.max(0.05, Math.min(1.2, k)), () => {
      if (sample('crane-step', { ...MOVING, yields: !stamp })) return;
      tone('triangle', 290 * j, 165 * j, 0.09, 0.15); tone('sine', 120 * j, 62, 0.12, 0.12); noise(900 * j, 1.4, 0.03, 0.08, 'bandpass');
      swell('noise', [2300 * j, 1000 * j], 0.17, 0.07, { delay: 0.015, peak: 0.2, q: 0.8 });
      tone('sine', 1150 * j, 1900 * j, 0.03, 0.022, 0.05 + Math.random() * 0.02);
    });
  },
  // the neck drawing back: a breath in and a creak climbing (ticks closer together), silent again exactly at secs
  craneCoil(secs = 0.6) {
    if (!ready() || !gap('craneCoil', 200)) return; const j = jitter(0.06), d = Math.max(0.12, secs), before = taken;
    if (sample('crane-coil', { urgent: true, steady: true, secs: d })) return;
    under(before, () => {
    swell('noise', [500 * j, 900 * j, 2600 * j], d, 0.082, { peak: 0.9, q: 1.6 });
    const creak = tremolo(now(), now() + d + 0.02, 14, 0.75); creak.lfo.frequency.linearRampToValueAtTime(46, now() + d); creak.out.connect(sfxBus);
    swell('triangle', [230 * j, 310 * j, 560 * j], d, 0.061, { peak: 0.9, out: creak.out });
    swell('sine', [690 * j, 1550 * j], d, 0.012, { peak: 0.92 });
    });
  },
  // the hero hit: the neck whips out (a crack on the call), then the beak goes thock into the root `hit` s later (transient,
  // wooden body, weight), and moss and splinters fall
  craneStrike(hit = 0.07) {
    if (!ready() || !gap('craneStrike', 100)) return; const j = jitter(0.07), before = taken;
    if (sample('crane-strike', { urgent: true, peakAt: now() + hit })) return;
    under(before, () => {
    noise(4300 * j, 0.9, 0.035, 0.158, 'highpass'); tone('triangle', 2300 * j, 620 * j, 0.03, 0.058); swell('noise', [1500 * j, 4200 * j, 1300 * j], 0.09, 0.086, { peak: 0.35, q: 1.2 });
    noise(1900 * j, 1.6, 0.022, 0.216, 'bandpass', hit); tone('triangle', 470 * j, 215 * j, 0.11, 0.216, hit); tone('sine', 910 * j, 760 * j, 0.06, 0.072, hit);
    tone('sine', 140 * j, 46, 0.24, 0.173, hit); noise(620 * j, 0.8, 0.14, 0.144, 'lowpass', hit, 170);
    swell('noise', [2600 * j, 900 * j], 0.28, 0.043, { delay: hit + 0.02, peak: 0.15, q: 0.8 }); patter(5, hit + 0.06, 0.26, 0.025);
    });
  },
  // the stuck beak pulled: a short stretch of wet wood, catching as it slides
  craneTug() {
    if (!ready() || !gap('craneTug', 100)) return; if (sample('crane-tug')) return; const j = jitter(0.12), t = now(), grip = tremolo(t, t + 0.21, 52, 0.55); grip.out.connect(sfxBus);
    swell('triangle', [340 * j, 610 * j, 500 * j], 0.18, 0.078, { peak: 0.5, out: grip.out }); swell('sine', [1020 * j, 1720 * j, 1500 * j], 0.16, 0.018, { peak: 0.5, out: grip.out });
    swell('noise', [1100 * j, 1900 * j], 0.17, 0.078, { peak: 0.4, q: 6 }); tone('sine', 170 * j, 110 * j, 0.07, 0.046);
  },
  craneFree() {   // it comes loose: a round pop and a scatter of moss
    if (!ready() || !gap('craneFree', 100)) return; if (sample('crane-free')) return; const j = jitter(0.09);
    noise(2100 * j, 1.5, 0.02, 0.12, 'bandpass'); tone('sine', 270 * j, 720 * j, 0.065, 0.2); tone('triangle', 240 * j, 120 * j, 0.09, 0.12, 0.02);
    swell('noise', [1200 * j, 3000 * j, 1100 * j], 0.3, 0.08, { delay: 0.02, peak: 0.2, q: 0.8 }); patter(6, 0.05, 0.3, 0.035);
  },
  // the veil sweeping round: one airy pass about every 0.8 s, fuller in the middle of the turn, crossing from side to side with leaves brushed as it goes by
  craneSpin(secs = 1.6) {
    if (!ready() || !gap('craneSpin', 300)) return; const j = jitter(0.06), d = Math.max(0.3, secs), n = Math.max(1, Math.round(d / 0.8)), each = d / n, before = taken;
    if (sample('crane-spin', { urgent: true, steady: true, secs: d })) return;
    under(before, () => { for (let i = 0; i < n; i++) {
      const start = Math.max(0, (i - 0.15) * each), dur = Math.min(d, (i + 1.15) * each) - start, k = 0.6 + 0.4 * Math.sin(Math.PI * (i + 0.5) / n), side = i % 2 ? 0.45 : -0.45, u = j * jitter(0.05);
      swell('noise', [420 * u, 1500 * u, 480 * u], dur, 0.26 * k, { delay: start, peak: 0.5, q: 1.1, pan: [side, -side] });
      swell('noise', [2600 * u, 4600 * u, 2400 * u], dur * 0.7, 0.045 * k, { delay: start + dur * 0.15, peak: 0.5, q: 0.9, pan: [side, -side] });
      swell('triangle', [190 * u, 262 * u, 180 * u], dur, 0.05 * k, { delay: start, peak: 0.5 });
      if (d > 0.6) quieter(k, () => patter(4, start + dur * 0.45, dur * 0.25, 0.03));
    } });
  },
  craneLeap() {   // the push off: two big soft wing beats, the second higher
    if (!ready() || !gap('craneLeap', 200)) return; const j = jitter(0.08), before = taken;
    if (sample('crane-leap', { urgent: true })) return;
    under(before, () => [[0, 1], [0.27, 1.22]].forEach(([delay, up], i) => {
      const u = j * up, k = i ? 0.85 : 1;
      swell('noise', [300 * u, 1050 * u, 380 * u], 0.27, 0.3 * k, { delay, peak: 0.35, q: 0.9 }); swell('triangle', [150 * u, 250 * u, 190 * u], 0.22, 0.13 * k, { delay, peak: 0.35 });
      swell('noise', [2400 * u, 3800 * u], 0.14, 0.05 * k, { delay: delay + 0.07, peak: 0.3 });
    }));
  },
  craneFloat(secs = 1.2) {   // drifting down under the open veil: a thin airy shimmer sinking, silent again exactly at secs
    if (!ready() || !gap('craneFloat', 300)) return; const j = jitter(0.04), d = Math.max(0.2, secs), before = taken;
    if (sample('crane-float', { steady: true, secs: d })) return;
    const air = tremolo(now(), now() + d + 0.02, 5.5, 0.35); air.out.connect(sfxBus);
    under(before, () => {
      swell('noise', [3600 * j, 1500 * j], d, 0.075, { peak: 0.25, q: 1.4, out: air.out });
      for (const [f, v] of [[1175, 0.026], [1183, 0.018], [1760, 0.013]]) swell('sine', [f * j, f * j * 0.62], d, v, { peak: 0.3, out: air.out });
    });
  },
  // the kit's biggest hit: a deep soft thud with a woody middle a phone can play, the veil slapping down after it, the moss bursting up and pattering back
  craneLand() {
    if (!ready() || !gap('craneLand', 200)) return; const j = jitter(0.07), before = taken;
    if (sample('crane-land', { urgent: true })) return;
    under(before, () => {
    noise(1500 * j, 1, 0.04, 0.137, 'bandpass'); tone('sine', 112 * j, 38, 0.5, 0.228); tone('triangle', 250 * j, 92 * j, 0.2, 0.152); swell('noise', [420 * j, 90], 0.4, 0.228, { peak: 0.02, q: 0.7, filter: 'lowpass' });
    noise(1800 * j, 0.9, 0.09, 0.152, 'bandpass', 0.045, 700 * j);
    swell('noise', [1300 * j, 2900 * j, 900 * j], 0.55, 0.076, { delay: 0.05, peak: 0.15, q: 0.8 }); patter(6, 0.12, 0.5, 0.03);
    tone('sine', 1175 * j, 1150 * j, 0.5, 0.011, 0.06);
    });
  },
  craneBow() {   // the bow: a sigh let out, three soft glass partials settling downward
    if (!ready() || !gap('craneBow', 300)) return; if (sample('crane-bow')) return; const j = jitter(0.03);
    swell('noise', [1500 * j, 1900 * j, 650 * j], 0.9, 0.05, { peak: 0.25, q: 1.3 }); swell('sine', [440 * j, 294 * j], 0.8, 0.045, { peak: 0.25 });
    [880, 740, 587].forEach((f, i) => { tone('sine', f * j, f * j, 1.1, 0.055, 0.06 + i * 0.17); tone('sine', f * 2.76 * j, f * 2.75 * j, 0.5, 0.012, 0.06 + i * 0.17); });
  },
  cranePeck() {   // healed, it pokes its beak in the moss: a small dry tick, the soil giving
    if (!ready() || !gap('cranePeck', 90)) return; if (sample('crane-peck', { soft: true, max: 2 })) return; const j = jitter(0.12);
    noise(1500 * j, 1.8, 0.025, 0.06, 'bandpass'); tone('sine', 210 * j, 130 * j, 0.05, 0.05); patter(2, 0.04, 0.1, 0.015);
  },
  craneRuffle() {   // it shakes its feathers out: a few quick dry flutters and loose bits falling
    if (!ready() || !gap('craneRuffle', 300)) return; if (sample('crane-ruffle')) return; const j = jitter(0.08);
    for (let i = 0; i < 5; i++) swell('noise', [1300 * j, 3200 * j, 1500 * j], 0.13, 0.07 - i * 0.008, { delay: i * 0.11, peak: 0.3, q: 0.9 });
    patter(5, 0.1, 0.5, 0.02);
  },
  craneHurt() {   // it catches the jelly: a wet snap and a short sour buzz, always in full, under the bird's own soft squawk (at most one per 0.9 s)
    if (!ready() || !gap('craneHurt', 80)) return; if (gap('craneSquawk', 900)) if (sample('crane-hurt', { soft: true, max: 1 })) return;
    const j = jitter(0.09);
    noise(2700 * j, 1.4, 0.05, 0.16, 'bandpass', 0, 800 * j); tone('sine', 360 * j, 130 * j, 0.12, 0.16);
    for (const f of [311, 330]) swell('sawtooth', [f * j, f * 0.8 * j], 0.2, 0.035, { delay: 0.02, peak: 0.12 });   // a semitone apart: the sour
    noise(5000 * j, 1, 0.09, 0.04, 'highpass', 0.03);
  },
  craneSour() {   // an old footprint going off: a small wet pop and its fizz
    if (!ready() || !gap('craneSour', 45)) return; const j = jitter(0.16);
    tone('sine', 420 * j, 980 * j, 0.055, 0.09); noise(1500 * j, 2, 0.03, 0.08, 'bandpass'); noise(5200 * j, 0.9, 0.16, 0.045, 'highpass', 0.02); patter(3, 0.05, 0.14, 0.025);
  },
  // the Nightmantle lets go (played in place of boom): one low soft beat; the light it lets out has a sound of its own (coast-sound.js `mantle-heals`)
  mantleDown() { if (!ready() || !gap('mantleDown', 500)) return; tone('sine', 98, 58, 0.7, 0.14); noise(260, 0.6, 0.35, 0.05, 'lowpass', 0, 90); },
  // beaten, it heals (played in place of boom): one deep clean bell beat, then warm glass tones opening upward for about 3 s
  craneHeal() {
    if (!ready() || !gap('craneHeal', 500)) return; const j = jitter(0.015), f = 147 * j;
    noise(1300 * j, 1.5, 0.03, 0.06, 'bandpass'); tone('sine', f * 0.75, f * 0.5, 0.35, 0.12);
    for (const [m, v, d] of [[1, 0.11, 1.8], [2, 0.11, 1.8], [2.997, 0.05, 1.4], [5.52, 0.022, 0.9]]) tone('sine', f * m, f * m * 0.999, d, v);
    [2, 3, 4, 5, 6, 8].forEach((m, i) => {
      const delay = 0.35 + i * 0.2, dur = 3.1 - delay, v = 0.064 - i * 0.007;
      swell('triangle', [f * m * 0.99, f * m, f * m], dur, v, { delay, peak: 0.3 }); swell('sine', [f * m * 1.004, f * m * 1.004], dur, v * 0.6, { delay, peak: 0.4 });
      tone('sine', f * m * 2.76, f * m * 2.75, 0.5, 0.007, delay + 0.08);
    });
    swell('noise', [600, 1500, 3400], 2.6, 0.027, { delay: 0.3, peak: 0.55, q: 1.2 });
    [12, 16, 20].forEach((m, i) => tone('sine', f * m, f * m, 0.8, 0.011, 1.7 + i * 0.16));
  },
  // the Tanglecrown (the test jungle's Boss): old strangler-fig wood, wet sap, a hiss like steam through bark. Its takes are real
  // steam, snakes, creaking doors and floors, cracking wood, whips, a rattlesnake, mud, paper and a centipede (pack boss-tanglecrown);
  // every one replaces the short synthesized sound below it. k: how loud (its tell before an attack)
  tangleHiss(k = 1) {
    if (!ready() || !gap('tangleHiss', 250)) return;
    if (sample('tangle-hiss', { urgent: true, vol: k })) return;
    const j = jitter(0.05);
    quieter(k, () => { swell('noise', [2600 * j, 4200 * j, 3000 * j], 1.1, 0.12, { peak: 0.3, q: 1.4 }); swell('noise', [900 * j, 1400 * j], 0.9, 0.03, { peak: 0.3, q: 4 }); patter(4, 0.1, 0.7, 0.02); });
  },
  tangleRise() {   // it rears up out of the ground: wood groaning as it bends, soil pouring off, a deep breath in
    if (!ready() || !gap('tangleRise', 400)) return;
    if (sample('tangle-rise', { urgent: true })) return;
    const j = jitter(0.05), t = now(), creak = tremolo(t, t + 1.4, 18, 0.7); creak.out.connect(sfxBus);
    swell('sawtooth', [180 * j, 240 * j, 200 * j], 1.3, 0.03, { peak: 0.5, out: creak.out }); swell('noise', [700 * j, 2800 * j], 1.3, 0.07, { peak: 0.85, q: 1.2 });
    patter(8, 0.2, 1, 0.03);
  },
  // the lunge: a whoosh into a hard wooden smack into the earth `hit` s from now
  tangleStrike(hit = 0.12) {
    if (!ready() || !gap('tangleStrike', 100)) return;
    if (sample('tangle-strike', { urgent: true, peakAt: now() + hit })) return;
    const j = jitter(0.06), w = Math.max(0.03, hit);
    swell('noise', [900 * j, 3600 * j], w, 0.1, { peak: 0.9, q: 1 });
    noise(1700 * j, 1.4, 0.05, 0.22, 'bandpass', hit); tone('triangle', 520 * j, 240 * j, 0.09, 0.18, hit); tone('sine', 150 * j, 60, 0.18, 0.14, hit); patter(5, hit + 0.04, 0.25, 0.03);
  },
  tangleStuck() {   // fangs stuck in the soil, wrenched free: wood grinding and roots tearing
    if (!ready() || !gap('tangleStuck', 200)) return;
    if (sample('tangle-stuck')) return;
    const j = jitter(0.08), t = now(), grind = tremolo(t, t + 0.7, 30, 0.8); grind.out.connect(sfxBus);
    swell('sawtooth', [260 * j, 330 * j, 220 * j], 0.65, 0.035, { peak: 0.5, out: grind.out }); swell('noise', [1200 * j, 2000 * j], 0.6, 0.06, { peak: 0.6, q: 3 });
    noise(2400 * j, 1.5, 0.04, 0.1, 'bandpass', 0.6);
  },
  tangleSlither(secs = 1) {   // bark scales dragged over the ground, silent again by secs
    if (!ready() || !gap('tangleSlither', 200)) return; const d = Math.max(0.2, secs);
    if (sample('tangle-slither', { steady: true, secs: d })) return;
    const j = jitter(0.06), t = now(), rasp = tremolo(t, t + d, 11, 0.5); rasp.out.connect(sfxBus);
    swell('noise', [1600 * j, 2400 * j, 1500 * j], d, 0.07, { peak: 0.4, q: 1.5, out: rasp.out });
  },
  tangleSqueeze() {   // the coil snapping shut: wood straining, then a crunchy crack
    if (!ready() || !gap('tangleSqueeze', 150)) return;
    if (sample('tangle-squeeze', { urgent: true })) return;
    const j = jitter(0.06), t = now(), strain = tremolo(t, t + 0.45, 24, 0.7); strain.lfo.frequency.linearRampToValueAtTime(60, t + 0.42); strain.out.connect(sfxBus);
    swell('sawtooth', [240 * j, 420 * j], 0.42, 0.035, { peak: 0.95, out: strain.out });
    noise(2200 * j, 1.2, 0.06, 0.24, 'bandpass', 0.42); tone('triangle', 640 * j, 260 * j, 0.08, 0.14, 0.42); patter(6, 0.45, 0.2, 0.035);
  },
  tangleRattle(secs = 0.8) {   // the tail's rattle of dried fig pods, silent again by secs
    if (!ready() || !gap('tangleRattle', 200)) return; const d = Math.max(0.15, secs);
    if (sample('tangle-rattle', { urgent: true, steady: true, secs: d })) return;
    const j = jitter(0.05), t = now(), buzz = tremolo(t, t + d, 38, 0.9); buzz.out.connect(sfxBus);
    swell('noise', [4200 * j, 5200 * j], d, 0.09, { peak: 0.15, q: 1.6, out: buzz.out });
  },
  tangleWhip() {   // the tail lash: a whip crack and bark splintering
    if (!ready() || !gap('tangleWhip', 120)) return;
    if (sample('tangle-whip', { urgent: true })) return;
    const j = jitter(0.07);
    swell('noise', [1200 * j, 3800 * j], 0.08, 0.08, { peak: 0.9, q: 1 }); noise(5200 * j, 0.9, 0.03, 0.24, 'highpass', 0.08); noise(2000 * j, 1.5, 0.06, 0.12, 'bandpass', 0.09); patter(5, 0.1, 0.2, 0.03);
  },
  tanglePod() {   // one dried pod bursting (they burst in quick runs)
    if (!ready() || !gap('tanglePod', 40)) return;
    if (sample('tangle-pod', { soft: true, max: 2 })) return;
    const j = jitter(0.15); noise(3000 * j, 2, 0.03, 0.09, 'bandpass'); patter(3, 0.01, 0.08, 0.025);
  },
  tangleFlood(secs = 1.5) {   // sap pumping through the roots: a wet gurgle, silent again by secs
    if (!ready() || !gap('tangleFlood', 300)) return; const d = Math.max(0.3, secs);
    if (sample('tangle-flood', { steady: true, secs: d })) return;
    const n = Math.max(3, Math.round(d * 7));
    for (let i = 0; i < n; i++) { const f = 500 * jitter(0.3); tone('sine', f, f * 1.9, 0.06, 0.05, (i / n) * d * 0.9 + Math.random() * 0.05); }
    swell('noise', [700, 1100, 600], d, 0.04, { peak: 0.4, q: 2 });
  },
  tangleShed() {   // its skin tearing off: a long dry rip and a wet pull
    if (!ready() || !gap('tangleShed', 400)) return;
    if (sample('tangle-shed')) return;
    const j = jitter(0.06), t = now(), rip = tremolo(t, t + 0.95, 55, 0.8); rip.out.connect(sfxBus);
    swell('noise', [2200 * j, 3600 * j, 1800 * j], 0.9, 0.12, { peak: 0.3, q: 0.9, out: rip.out }); tone('sine', 380 * j, 900 * j, 0.08, 0.08, 0.95);
  },
  tangleSwarm() {   // a root wall splitting open, roaches pouring out
    if (!ready() || !gap('tangleSwarm', 300)) return;
    if (sample('tangle-swarm', { urgent: true })) return;
    const j = jitter(0.06);
    noise(1800 * j, 1.2, 0.07, 0.22, 'bandpass'); tone('triangle', 480 * j, 220 * j, 0.1, 0.14); patter(14, 0.1, 1.1, 0.03);
  },
  tangleHurt() {   // hit hard: a short angry hiss-snort
    if (!ready() || !gap('tangleHurt', 350)) return;
    if (sample('tangle-hurt', { soft: true, max: 1 })) return;
    const j = jitter(0.08); noise(3200 * j, 0.8, 0.22, 0.14, 'bandpass', 0, 1800 * j); noise(900 * j, 2, 0.08, 0.06, 'bandpass');
  },
  tangleDeath() {   // beaten: a long creaking groan of wood, turning into a soft rising glassy shimmer
    if (!ready() || !gap('tangleDeath', 1000)) return;
    if (sample('tangle-death', { urgent: true })) return;
    const j = jitter(0.03), t = now(), creak = tremolo(t, t + 1.6, 9, 0.8); creak.lfo.frequency.linearRampToValueAtTime(4, t + 1.5); creak.out.connect(sfxBus);
    swell('sawtooth', [220 * j, 170 * j, 120 * j], 1.5, 0.04, { peak: 0.3, out: creak.out });
    [1175, 1568, 2349].forEach((f, i) => swell('sine', [f * j * 0.97, f * j], 1.3, 0.018, { delay: 1.1 + i * 0.12, peak: 0.85 }));
  },
  // a soldier's light in its side: 'offer' the wood splitting over it and a small glass call, 'free' out it comes, 'guard' it takes a hit and goes out
  tangleLight(what) {
    if (!ready() || !gap('tangleLight-' + what, 150)) return; const j = jitter(0.03);
    if (what === 'offer') { noise(2100 * j, 1.5, 0.05, 0.10, 'bandpass'); patter(3, 0.03, 0.15, 0.025); glass(880 * j, 0.5, 0.05, 0.08); glass(1320 * j, 0.7, 0.045, 0.24); }
    else if (what === 'free') { bubbles(4, 0, 0.18, 0.04, 700); [587, 880, 1175].forEach((f, i) => glass(f * j, 0.5, 0.055, 0.04 + i * 0.08)); }
    else { noise(3200 * j, 1, 0.05, 0.14, 'bandpass'); tone('triangle', 420 * j, 210 * j, 0.12, 0.13); glass(1760 * j, 0.6, 0.075); glass(1175 * j, 0.9, 0.05, 0.12); glass(587 * j, 1.1, 0.04, 0.3); }
  },
  rootsGrab() {   // roots burst out of the ground round the jelly, snap tight and drag it under
    if (!ready() || !gap('rootsGrab', 400)) return;
    if (sample('roots-grab', { urgent: true })) return;
    const j = jitter(0.06);
    noise(1400 * j, 1, 0.08, 0.2, 'bandpass'); tone('sine', 130 * j, 55, 0.2, 0.14); patter(8, 0.03, 0.4, 0.035);
    noise(2600 * j, 1.5, 0.04, 0.12, 'bandpass', 0.2); swell('noise', [1200 * j, 500 * j], 0.6, 0.06, { delay: 0.35, peak: 0.3, q: 1, filter: 'lowpass' });
  },
  // the Stillclaw (the Paleshore's Boss, stillclaw.js): a crab as old as the shore, grown over with salt. Dry cracks, grinding, a great hollow
  // shell, pouring grains, and under them a hill's groan. The jellies it wears speak in their own Elements' voices, thin and dead. Only its
  // end is warm: it opens on to the Elderbell's note, D. Its roar, slam, cracks, feet, creak, drag, grunt and breath are recorded (pack boss-stillclaw); what is felt under them, and all the rest, is made here
  stillStir(k = 0.5) {   // the hill breathing in its sleep (k 0..1: how near it is to waking): a long low creak, and salt slipping off it (2.6 s)
    if (!ready() || !gap('stillStir', 1500)) return; const j = jitter(0.05);
    quieter(0.45 + 0.55 * k, () => { swell('sine', [44 * j, (50 + 8 * k) * j, 41 * j], 2.6, 0.5, { peak: 0.45, out: depth(0.09 + 0.1 * k, 210) }); groan([78 * j, (96 + 30 * k) * j, 74 * j], 2.6, 0.2, { peak: 0.45, shell: 560 }); swell('noise', [500 * j, 900 * j, 450 * j], 2.4, 0.11, { peak: 0.45, q: 0.9 }); swell('noise', [4200, 3000], 1.1, 0.03, { delay: 0.9, peak: 0.2, q: 0.8 }); patter(5, 0.9, 1.1, 0.03); });
  },
  stillIn(secs = 2.5) {   // the night's end: it draws one breath in, through all its empty shell: a hollow wind that climbs, salt running in after it; stops dead at secs
    if (!ready() || !gap('stillIn', 1000)) return; const j = jitter(0.03), d = Math.max(0.4, secs), peak = 1 - 0.05 / d; makeRoom(d + 0.3);
    swell('noise', [380 * j, 700 * j, 1500 * j], d, 0.42, { peak, q: 5 }); swell('noise', [900 * j, 1500 * j, 2700 * j], d, 0.2, { peak, q: 7 }); swell('noise', [3400, 6000], d, 0.05, { peak, q: 0.8 }); groan([74 * j, 82 * j, 123 * j], d, 0.1, { peak });
  },
  stillRise(secs = 3) {   // it stands: the salt over it cracks, faster and faster, under one long groan; silent by secs
    if (!ready() || !gap('stillRise', 1000)) return; const j = jitter(0.04), d = Math.max(1, secs); makeRoom(d, 2);
    for (const [at, f, v] of [[0.03, 1500, 0.7], [0.3, 1900, 0.5], [0.64, 1200, 0.7]]) crack(f * j, v, at * d);
    swell('sine', [40 * j, 52 * j, 66 * j, 45 * j], d, 0.8, { peak: 0.62, out: depth(0.22, 210) }); boom(46 * j, 0.56, 0.5, 0.03 * d);
    groan([65 * j, 98 * j, 131 * j, 82 * j], d, 0.4, { peak: 0.6 }); grind([700 * j, 1300 * j, 900 * j], d * 0.9, 0.22, { peak: 0.6, from: 9, to: 26 });
  },
  stillShed() {   // brine and wet weed pour off its back: a sheet of water falling, slapping where it lands (1.8 s)
    if (!ready() || !gap('stillShed', 600)) return; const j = jitter(0.06), t = now(), fall = tremolo(t, t + 1.7, 13, 0.4); fall.out.connect(sfxBus);
    swell('noise', [3000 * j, 1900 * j, 1200 * j], 1.7, 0.18, { peak: 0.12, q: 0.7, out: fall.out }); for (const at of [0.3, 0.52, 0.85]) noise(1100 * jitter(0.25), 1.2, 0.11, 0.17, 'bandpass', at, 700); bubbles(5, 0.4, 1, 0.045, 600); patter(6, 0.6, 1, 0.04);
  },
  stillPlates(i = 0) {   // one plate of the shore tipping (each i a little lower): it cracks loose, grates up on its edge, and drops flat
    if (!ready() || !gap('stillPlates' + i, 60)) return; const j = jitter(0.05) * 0.95 ** (i % 8);
    crack(1700 * j, 0.2); grind([900 * j, 1500 * j], 0.26, 0.13, { delay: 0.03, peak: 0.8, from: 30, to: 45 }); noise(900 * j, 1, 0.1, 0.45, 'bandpass', 0.29, 600); knock(430 * j, 0.09, 0.29); tone('sine', 120 * j, 50, 0.2, 0.08, 0.29);
  },
  stillUp() {   // it settles on its feet: four points come down one after another, the last with all of it, and its shell creaks to rest on them
    if (!ready() || !gap('stillUp', 600)) return; const j = jitter(0.05); makeRoom(0.9);
    [0, 0.13, 0.22].forEach((at, i) => { noise((1700 - 160 * i) * j, 1.3, 0.05, 0.4, 'bandpass', at); tone('triangle', (720 - 60 * i) * j, 260 * j, 0.09, 0.18, at); });
    blow(0.7, { f: 44, rate: 0.95, delay: 0.38, bits: 3 }); groan([123 * j, 92 * j, 73 * j], 1, 0.24, { delay: 0.35, peak: 0.12 });
  },
  stillRaise(secs = 1.15) {   // the big arm going up: shell straining on shell, higher and higher, grains running off it, and the weight of it; silent by secs
    if (!ready() || !gap('stillRaise', 150)) return; const j = jitter(0.05), d = Math.max(0.25, secs), before = taken;
    quieter(0.7, () => { swell('sine', [41 * j, 47 * j, 62 * j], d - 0.03, 0.7, { peak: 0.88, out: depth(0.07, 210) }); if (sample('still-creak', { urgent: true, steady: true, secs: d })) return;
      under(before, () => { grind([620 * j, 1000 * j, 1750 * j], d, 0.4, { peak: 0.85, from: 13, to: 34 }); for (let i = 0; i < 4; i++) noise((1700 + 330 * i) * j, 5, 0.022, 0.16, 'bandpass', d * (0.15 + 0.2 * i) * jitter(0.06)); }); swell('noise', [4600, 3400], d * 0.8, 0.06, { delay: d * 0.15, peak: 0.5, q: 0.8 }); });
  },
  // Its own voice, let go (k 0..1: how much of it): a lion, a crocodile and a reptile's scream slowed until they are one thing too big to be any of them. Everything else drops away under it (2.4 s)
  stillRoar(k = 1) {
    if (!ready() || !gap('stillRoar', 700)) return; const j = jitter(0.06), before = taken, t = now(); makeRoom(1.7 + 0.5 * k, 2 + 2 * k);
    quieter(0.55 + 0.45 * k, () => {
      const throat = tremolo(t, t + 2.3, 23, 0.55); throat.lfo.frequency.linearRampToValueAtTime(14, t + 2.3); throat.out.connect(depth(0.32, 210)); swell('sine', [52 * j, 71 * j, 60 * j, 41 * j], 2.3, 0.9, { peak: 0.2, out: throat.out });
      if (sample('still-roar', { urgent: true, max: 1, rate: (1.08 - 0.12 * k) * jitter(0.04) })) return;
      under(before, () => {
        groan([98 * j, 165 * j, 131 * j, 69 * j], 2.3, 0.75, { peak: 0.18, shell: 640 }); groan([139 * j, 220 * j, 196 * j, 87 * j], 2, 0.42, { delay: 0.03, peak: 0.22, shell: 1150 });
        const torn = tremolo(t, t + 2.1, 41, 0.8); torn.lfo.frequency.linearRampToValueAtTime(22, t + 2.1); torn.out.connect(sfxBus); swell('noise', [900 * j, 2100 * j, 1500 * j, 600 * j], 2.1, 0.75, { peak: 0.16, q: 1.5, out: torn.out }); swell('noise', [2600 * j, 3900 * j, 2000 * j], 1.4, 0.2, { peak: 0.15, q: 0.9 });
      });
    });
  },
  stillHush() {   // before the worst of it: the music and everything small go out, and it draws one breath in; stopped dead at 1.25 s
    if (!ready() || !gap('stillHush', 900)) return; const j = jitter(0.05), before = taken; makeRoom(1.6, 8);
    if (sample('still-hush', { urgent: true, steady: true, secs: 1.25 })) return;
    under(before, () => { swell('noise', [360 * j, 720 * j, 1700 * j], 1.25, 0.7, { peak: 0.94, q: 4 }); swell('noise', [1100 * j, 1500 * j, 3000 * j], 1.25, 0.3, { peak: 0.94, q: 6 }); groan([74 * j, 87 * j, 131 * j], 1.25, 0.2, { peak: 0.94 }); });
  },
  stillScuttle(secs = 0.6) {   // it moves, all at once and far too fast: eight hard points running on salt; silent by secs
    if (!ready() || !gap('stillScuttle', 150)) return; const j = jitter(0.06), d = Math.max(0.15, secs);
    feet(d, 1); swell('noise', [600 * j, 1100 * j, 700 * j], d, 0.12, { peak: 0.5, q: 1 }); swell('sine', [57 * j, 52 * j], d, 0.7, { peak: 0.3, out: depth(0.02, 210) });
  },
  stillSlam(k = 0.7) {   // a claw brought down with all of it behind (k 0..1): the ground jumps
    if (!ready() || !gap('stillSlam', 90)) return; makeRoom(0.4 + 0.4 * k, 1 + k);
    blow(0.55 + 0.5 * k, { f: 54 - 10 * k, rate: 1.12 - 0.2 * k, long: 0.8 + 0.4 * k, bits: 3 + Math.round(3 * k) });
  },
  stillLeap() {   // it lets go of the ground: eight legs straighten with one crack, and the air it leaves goes in after it (0.7 s)
    if (!ready() || !gap('stillLeap', 300)) return; const j = jitter(0.06); makeRoom(0.8, 2);
    shatter(0.75, 0.8 * j); boom(74 * j, 0.18, 0.3); swell('noise', [500 * j, 1500 * j, 2600 * j], 0.7, 0.55, { delay: 0.02, peak: 0.2, q: 1.1 }); groan([110 * j, 175 * j, 147 * j], 0.55, 0.4, { delay: 0.02, peak: 0.25, shell: 780 }); patter(3, 0.15, 0.4, 0.06);
  },
  stillLand(k = 1) {   // and comes down (k 0..1), all of it: one side of its legs, then the other, then every shell on it (1.2 s)
    if (!ready() || !gap('stillLand', 200)) return; const j = jitter(0.05), late = 0.045 + 0.03 * Math.random(); makeRoom(0.7 + 0.5 * k, 1 + 2 * k);
    quieter(0.6 + 0.4 * k, () => { blow(1.1, { f: 41, rate: 0.88, long: 1.5, bits: 5 }); tone('triangle', 520 * j, 140 * j, 0.16, 0.4, late); noise(1500 * j, 0.8, 0.09, 0.8, 'bandpass', late, 700); [0.17, 0.3, 0.47].forEach((at, i) => noise((900 + 260 * i) * j, 5, 0.06, 0.34 - 0.08 * i, 'bandpass', at * jitter(0.1))); });
  },
  stillHeart(k = 0.5) {   // its heart, one beat (k 0..1: how near the end): two dull blows inside the shell (0.45 s)
    if (!ready() || !gap('stillHeart', 200)) return; const j = jitter(0.02);
    quieter(0.35 + 0.65 * k, () => [[0, 1, 56], [0.2 - 0.05 * k, 0.75, 48]].forEach(([at, v, f]) => { boom(f * j, 0.16, 0.3 * v, at); noise(560 * j, 1.6, 0.07, 1.5 * v, 'bandpass', at, 330); tone('triangle', 420 * j, 230 * j, 0.09, 0.2 * v, at); }));
  },
  stillDrag(secs = 0.7) {   // the claw dragged back out of the hole it made: stone hauled over stone, catching, and free at secs
    if (!ready() || !gap('stillDrag', 200)) return; const j = jitter(0.06), d = Math.max(0.25, secs), before = taken;
    quieter(0.8, () => { if (sample('still-drag', { urgent: true, steady: true, secs: d })) return;
      under(before, () => { grind([680 * j, 1000 * j, 780 * j, 1350 * j], d, 0.75, { peak: 0.55, from: 10, to: 22 }); crack(1500 * j, 0.16, d - 0.1); }); swell('sine', [44 * j, 52 * j, 47 * j], d, 0.7, { peak: 0.6, out: depth(0.03, 210) }); });
  },
  // it comes down: half a hill's weight on hard salt, and a wall shooting up out of the ground along it
  stillSet() {
    if (!ready() || !gap('stillSet', 150)) return; const j = jitter(0.06); makeRoom(0.6);
    blow(1, { f: 46, bits: 3 }); for (let i = 0; i < 4; i++) noise((1000 + 460 * i) * j, 2.4, 0.05, 0.3 - 0.04 * i, 'bandpass', 0.07 + 0.035 * i); swell('noise', [1300 * j, 3600 * j], 0.26, 0.2, { delay: 0.05, peak: 0.75, q: 1.6 });
  },
  stillCock(secs = 0.5) {   // the small claw drawn back, click by click, like a spring being wound; the last click is at secs
    if (!ready() || !gap('stillCock', 100)) return; const j = jitter(0.05), d = Math.max(0.12, secs), n = Math.min(9, Math.max(4, Math.round(d * 12)));
    for (let i = 0; i < n; i++) { const at = (d - 0.04) * Math.sqrt(i / (n - 1)); noise((2300 + 190 * i) * j, 6, 0.024, 0.38 + 0.05 * i, 'bandpass', at); } swell('triangle', [740 * j, 1240 * j], d, 0.036, { peak: 0.9 });
  },
  stillFlick() {   // and let go: one dry snap, and the piece away
    if (!ready() || !gap('stillFlick', 80)) return; const j = jitter(0.05);
    noise(3100 * j, 0.7, 0.035, 0.52, 'bandpass'); noise(5200, 0.8, 0.012, 0.2, 'highpass'); tone('triangle', 2100 * j, 620 * j, 0.06, 0.22); noise(1300 * j, 1.4, 0.07, 0.28, 'bandpass', 0.018); swell('noise', [2600 * j, 900 * j], 0.28, 0.12, { delay: 0.03, peak: 0.15, q: 1.5 });
  },
  stillSlide(secs = 0.5) {   // a block of salt sliding over the pan, slowing to a stop; silent by secs
    if (!ready() || !gap('stillSlide', 60)) return; const j = jitter(0.08), d = Math.max(0.12, secs);
    grind([1900 * j, 1450 * j, 820 * j], d, 0.17, { peak: 0.12, from: 46, to: 13 }); swell('noise', [3800 * j, 2300 * j], d * 0.9, 0.05, { peak: 0.1, q: 0.8 });
  },
  stillCrumble(big = 0.5) {   // a piece giving way (big 0..1): a soft crunch, and it runs out as grains
    if (!ready() || !gap('stillCrumble', 60)) return; const j = jitter(0.1);
    quieter(0.45 + 0.55 * big, () => { [0, 0.035, 0.09].forEach((at, i) => noise((1700 - 330 * i) * j, 1.6, 0.05, 0.5 - 0.1 * i, 'bandpass', at)); swell('noise', [4300 * j, 2500 * j], 0.55, 0.15, { delay: 0.04, peak: 0.1, q: 0.7 }); patter(6, 0.08, 0.45, 0.05); });
  },
  stillStep(k = 0.5) {   // one point of it put down on hard salt (k 0..1: how hard): a tick, and the weight behind it
    if (!ready() || !gap('stillStep', 45)) return; const j = jitter(0.16);
    quieter(0.3 + 0.7 * k, () => { noise(1900 * j, 1.8, 0.022, 0.32, 'bandpass'); tone('triangle', 820 * j, 380 * j, 0.05, 0.1); noise(520 * j, 1.2, 0.07, 0.2, 'bandpass', 0.003, 260); if (k > 0.45) tone('triangle', 190 * j, 85 * j, 0.09, 0.12); });
  },
  stillTurn() {   // it turns side-on: eight feet shuffling round, the whole shell scraping after them, and it settles low (0.8 s)
    if (!ready() || !gap('stillTurn', 300)) return; const j = jitter(0.05), before = taken;
    quieter(0.8, () => { if (sample('still-drag', { urgent: true, steady: true, secs: 0.8, vol: 0.55 })) return;
      under(before, () => grind([1100 * j, 760 * j, 1200 * j], 0.78, 0.3, { peak: 0.5, from: 11, to: 11 })); for (let i = 0; i < 8; i++) noise((1300 + 320 * (i % 3)) * j, 2.2, 0.026, 0.36, 'bandpass', 0.085 * i + Math.random() * 0.03); knock(470 * j, 0.1, 0.7); swell('sine', [58 * j, 44 * j], 0.78, 0.6, { peak: 0.8, out: depth(0.035, 210) }); });
  },
  stillRun(secs = 0.7) {   // the charge: feet too fast to count, and the weight of it going past; silent by secs
    if (!ready() || !gap('stillRun', 200)) return; const j = jitter(0.05), d = Math.max(0.2, secs), n = Math.min(4, Math.ceil(d * 5)); makeRoom(d + 0.2);
    feet(d, 1.1); const t = now(), rush = tremolo(t, t + d, 21, 0.55); rush.out.connect(sfxBus);
    swell('noise', [700 * j, 1700 * j, 900 * j], d, 0.6, { peak: 0.6, q: 1, pan: [-0.4, 0.4], out: rush.out }); swell('sawtooth', [150 * j, 260 * j, 170 * j], d, 0.08, { peak: 0.6, out: rush.out });
    swell('sine', [48 * j, 60 * j, 50 * j], d - 0.04, 0.9, { peak: 0.6, out: depth(0.17, 210) }); for (let i = 0; i < n; i++) boom(62 * jitter(0.1), Math.min(0.16, d / 3), 0.26, (d - 0.17) * i / n);
  },
  stillSmash() {   // it runs through a piece: a wall gone to splinters all at once, thrown out ahead
    if (!ready() || !gap('stillSmash', 60)) return; const j = jitter(0.09); makeRoom(0.35);
    shatter(1, 0.9); boom(70 * j, 0.21, 0.45); for (let i = 0; i < 4; i++) tone('sine', (2300 + Math.random() * 2600) * j, 1900 * j, 0.05, 0.05, 0.03 + 0.035 * i); swell('noise', [3300 * j, 1300 * j], 0.42, 0.2, { delay: 0.03, peak: 0.1, q: 0.8 });
  },
  stillTip() {   // tipped over: all of it lands on its back and rocks there, an empty bowl on stone, slower and slower (1.6 s)
    if (!ready() || !gap('stillTip', 500)) return; const j = jitter(0.04); makeRoom(0.8);
    blow(0.95, { f: 42, rate: 0.9, bits: 3 }); [[0.34, 0.62], [0.72, 0.4], [1.18, 0.22]].forEach(([at, v], i) => knock((430 - 26 * i) * j, 0.3 * v, at, 2.2)); swell('noise', [1300 * j, 700 * j], 0.5, 0.1, { delay: 0.04, peak: 0.1, q: 1 });
  },
  stillGrowl(secs = 1.2) {   // every shell on it rattling, a growl made of knocks over one you feel: louder and louder, silent at secs
    if (!ready() || !gap('stillGrowl', 200)) return; const j = jitter(0.04), d = Math.max(0.3, secs), t = now(), rattle = tremolo(t, t + d, 24, 0.9); rattle.lfo.type = 'triangle'; rattle.lfo.frequency.linearRampToValueAtTime(33, t + d); rattle.out.connect(sfxBus);
    const low = tremolo(t, t + d, 17, 0.5); low.lfo.frequency.linearRampToValueAtTime(27, t + d); low.out.connect(depth(0.22, 240));
    swell('noise', [1200 * j, 1400 * j, 2100 * j], d, 0.42, { peak: 0.9, q: 3, out: rattle.out }); swell('triangle', [610 * j, 640 * j, 820 * j], d, 0.09, { peak: 0.9, out: rattle.out }); groan([98 * j, 104 * j, 139 * j], d, 0.26, { peak: 0.88, shell: 800 }); swell('sine', [49 * j, 52 * j, 69 * j], d - 0.03, 0.8, { peak: 0.9, out: low.out });
  },
  stillBurst(i = 0) {   // a standing piece bursting (each i a little higher, so a row of them runs upward; of several at once only the first has the ground under it)
    if (!ready() || !gap('stillBurst' + i, 50)) return; const j = jitter(0.05) * (1 + 0.07 * (i % 6)), first = gap('stillBursts', 110);
    if (first) boom(64 * j, 0.19, 0.42);
    quieter(first ? 1 : 0.6, () => { shatter(0.95, j); tone('triangle', 820 * j, 260 * j, 0.12, 0.22); swell('noise', [2600 * j, 4400 * j], 0.4, 0.13, { delay: 0.03, peak: 0.1, q: 0.8 }); patter(3, 0.06, 0.35, 0.07); });
  },
  stillCreak(secs = 1.2) {   // both claws opening wide: two old hinges of shell, one a little behind the other, giving; silent by secs
    if (!ready() || !gap('stillCreak', 200)) return; const j = jitter(0.05), d = Math.max(0.3, secs), t = now(), before = taken;
    if (sample('still-creak', { urgent: true, steady: true, secs: d })) return;
    under(before, () => [[1, 0, 9, 26], [1.34, 0.12, 12, 31]].forEach(([k, at, a, b]) => { const hinge = tremolo(t + at * d, t + d, a, 0.92); hinge.lfo.frequency.linearRampToValueAtTime(b, t + d); hinge.out.connect(sfxBus); swell('sawtooth', [440 * k * j, 510 * k * j, 800 * k * j], d * (1 - at), 0.09, { delay: at * d, peak: 0.8, out: hinge.out }); swell('noise', [1700 * k * j, 2600 * k * j], d * (1 - at), 0.14, { delay: at * d, peak: 0.8, q: 5, out: hinge.out }); }));
    swell('sine', [43 * j, 47 * j, 64 * j], d - 0.03, 0.7, { peak: 0.88, out: depth(0.08, 210) });
  },
  stillGate() {   // and swinging shut: two slabs of shell meeting, one just after the other, and a wall thrown up between
    if (!ready() || !gap('stillGate', 200)) return; const j = jitter(0.04), late = 0.03 + 0.02 * Math.random(); makeRoom(0.65);
    swell('noise', [600 * j, 2300 * j], 0.09, 0.3, { peak: 0.9, q: 1 }); noise(1250 * j, 0.9, 0.08, 1, 'bandpass', 0.08, 800); knock(560 * j, 0.2, 0.08, 1.4); blow(1, { f: 52, rate: 1.1, delay: 0.08 + late, bits: 3 });
    swell('noise', [1500 * j, 3600 * j], 0.3, 0.16, { delay: 0.16, peak: 0.6, q: 1.6 });
  },
  stillStomp() {   // Walk Over: one leg of it, straight down, all its weight on the point
    if (!ready() || !gap('stillStomp', 70)) return;
    blow(0.62, { f: 58, rate: 1.18, long: 0.6, bits: 3 });
  },
  stillOffer(secs = 1.6) {   // the Offer: the whole pan starts to hum, two notes too close together, and tightens; silent at secs
    if (!ready() || !gap('stillOffer', 500)) return; const j = jitter(0.01), d = Math.max(0.4, secs), peak = 1 - 0.06 / d;
    for (const [f, v] of [[587, 0.06], [622, 0.06], [1174, 0.022], [1245, 0.022]]) swell('triangle', [f * 0.94 * j, f * 0.97 * j, f * 1.06 * j], d, v, { peak }); swell('noise', [1500 * j, 2600 * j], d, 0.13, { peak, q: 6 }); grind([800 * j, 1500 * j], d, 0.07, { peak, from: 8, to: 40 });
  },
  stillFace() {   // the jelly's shot landing on its bare face: a brittle ring, clearly not shell
    if (!ready() || !gap('stillFace', 90)) return; const j = jitter(0.03);
    glass(1397 * j, 0.28, 0.075); glass(1865 * j, 0.2, 0.04, 0.012); noise(3000 * j, 2, 0.02, 0.1, 'bandpass');
  },
  stillShut() {   // the claws closing on where you stood: a hiss of shell along shell, then the bite
    if (!ready() || !gap('stillShut', 200)) return; const j = jitter(0.04); makeRoom(0.5);
    swell('noise', [1200 * j, 5200 * j], 0.12, 0.4, { peak: 0.92, q: 2 }); noise(2500 * j, 0.8, 0.06, 1.1, 'bandpass', 0.11); knock(620 * j, 0.22, 0.12, 1.4); blow(0.85, { f: 60, rate: 1.3, delay: 0.112, long: 0.7, bits: 2 });
  },
  stillThrow(secs = 0.8) {   // everything still standing torn up out of the pan: roots of salt parting under one long heave; the last gives at secs
    if (!ready() || !gap('stillThrow', 300)) return; const j = jitter(0.05), d = Math.max(0.3, secs); makeRoom(d);
    swell('sine', [46 * j, 55 * j, 82 * j], d - 0.03, 0.9, { peak: 0.9, out: depth(0.26, 220) }); groan([110 * j, 131 * j, 208 * j], d, 0.46, { peak: 0.9, shell: 850 }); swell('noise', [700 * j, 1300 * j, 3200 * j], d, 0.36, { peak: 0.9, q: 1.3 }); for (let i = 0; i < 5; i++) crack((1300 + 240 * i) * j, 0.2 + 0.05 * i, (d - 0.08) * Math.sqrt((i + 0.4) / 4.4));
  },
  stillHurt() {   // hit hard (at most every 0.7 s): its shell cracks, and a grunt comes out of the hollow
    if (!ready() || !gap('stillHurt', 700)) return; const j = jitter(0.08), before = taken;
    if (sample('still-hurt')) return;
    under(before, () => { crack(2300 * j, 0.32); knock(500 * j, 0.13, 0.005); groan([165 * j, 139 * j, 88 * j], 0.5, 0.5, { delay: 0.02, peak: 0.12, shell: 700 }); }); swell('sine', [74 * j, 56 * j, 46 * j], 0.4, 0.7, { peak: 0.1, out: depth(0.09) });
  },
  stillCrust(k = 0) {   // salt growing over the jelly (k 0..1, how much: higher and closer together): small crystals ticking into place
    if (!ready() || !gap('stillCrust', 120)) return; const f = 2100 * (1 + 0.5 * k) * jitter(0.03);
    quieter(0.6 + 0.4 * k, () => { for (let i = 0; i < 6; i++) { const at = 0.05 * i * jitter(0.3); tone('sine', f * (1 + 0.11 * i), f * (1.03 + 0.11 * i), 0.05, 0.075, at); noise(f * 1.7, 5, 0.012, 0.07, 'bandpass', at); } swell('noise', [2600, 4200], 0.34, 0.04, { peak: 0.8, q: 4 }); });
  },
  stillCrustOff() {   // shaken off: it breaks like thin ice, and the bits fall
    if (!ready() || !gap('stillCrustOff', 150)) return; const j = jitter(0.06);
    crack(3300 * j, 0.26); tone('sine', 620 * j, 1300 * j, 0.09, 0.08); for (let i = 0; i < 7; i++) tone('sine', (2400 + Math.random() * 2400) * j, 2200 * j, 0.06, 0.05, 0.02 + 0.045 * i); swell('noise', [5200, 3400], 0.35, 0.07, { delay: 0.02, peak: 0.1, q: 0.8 });
  },
  stillShell() {   // the salt shell on a bug breaking: a nut cracked
    if (!ready() || !gap('stillShell', 50)) return; const j = jitter(0.12);
    crack(2700 * j, 0.24); knock(1150 * j, 0.11, 0.004, 0.7); patter(4, 0.04, 0.16, 0.04);
  },
  // the dead jellies it wears. One lighting up (i 0..2): a lamp with a bad wire, its note never quite holding
  stillLight(i = 0) {
    if (!ready() || !gap('stillLight' + i, 150)) return; const f = [440, 523, 622][i % 3] * jitter(0.004), t = now(), wire = tremolo(t, t + 1.3, 17, 0.7); wire.lfo.frequency.linearRampToValueAtTime(6, t + 1.2); wire.out.connect(sfxBus);
    swell('triangle', [f * 0.9, f, f * 0.985], 1.3, 0.07, { peak: 0.35, out: wire.out }); swell('sine', [f * 2.76, f * 2.7], 1, 0.025, { peak: 0.3, out: wire.out }); noise(3600, 3, 0.03, 0.1, 'bandpass'); noise(4200, 3, 0.02, 0.07, 'bandpass', 0.09);
  },
  stillOut() {   // one broken: its glass goes, the note sinks, and something small is let out of it
    if (!ready() || !gap('stillOut', 150)) return; const j = jitter(0.02);
    crack(3000 * j, 0.3); glass(1245 * j, 0.5, 0.07); glass(1661 * j, 0.35, 0.05, 0.03); swell('triangle', [622 * j, 466 * j, 311 * j], 0.8, 0.07, { peak: 0.06 }); swell('sine', [587, 880, 1175], 0.9, 0.05, { delay: 0.35, peak: 0.5 });
  },
  stillGustUp(secs = 1) {   // Wind: air finding its way through a dead bell, a thin whistle climbing; silent by secs
    if (!ready() || !gap('stillGustUp', 150)) return; const j = jitter(0.05), d = Math.max(0.25, secs), t = now(), waver = tremolo(t, t + d, 7, 0.4); waver.out.connect(sfxBus);
    swell('noise', [950 * j, 1300 * j, 1150 * j, 2300 * j], d, 0.42, { peak: 0.88, q: 14, out: waver.out }); swell('noise', [1900 * j, 2500 * j, 4100 * j], d, 0.16, { peak: 0.88, q: 9 }); swell('sine', [950 * j, 1300 * j, 1150 * j, 2300 * j], d, 0.018, { peak: 0.88, out: waver.out });
  },
  stillGust(secs = 1.2) {   // and the blow: a wall of air across half the pan, sand in it; silent by secs
    if (!ready() || !gap('stillGust', 200)) return; const j = jitter(0.05), d = Math.max(0.3, secs);
    swell('noise', [1000 * j, 1700 * j, 1200 * j, 700 * j], d, 0.5, { peak: 0.14, q: 0.8, pan: [-0.5, 0.5] }); swell('noise', [2300 * j, 1500 * j, 1000 * j], d * 0.9, 0.2, { peak: 0.12, q: 8 }); swell('noise', [5200, 3800], d * 0.8, 0.08, { delay: 0.03, peak: 0.2, q: 0.7 });
  },
  stillBoltUp(secs = 0.9) {   // Lightning: a dry buzz tightening from piece to piece, ticking faster; silent by secs
    if (!ready() || !gap('stillBoltUp', 150)) return; const j = jitter(0.04), d = Math.max(0.25, secs), t = now(), buzz = tremolo(t, t + d, 48, 0.85); buzz.lfo.frequency.linearRampToValueAtTime(76, t + d); buzz.out.connect(sfxBus);
    swell('sawtooth', [830 * j, 990 * j, 1660 * j], d, 0.05, { peak: 0.9, out: buzz.out }); swell('noise', [3000 * j, 5200 * j], d, 0.1, { peak: 0.9, q: 2, out: buzz.out }); for (let i = 0; i < 7; i++) noise((3600 + 300 * i) * j, 4, 0.012, 0.13, 'bandpass', (d - 0.04) * Math.sqrt(i / 7));
  },
  stillBolt() {   // the strike along the line: a whip of light, and its crackle dying
    if (!ready() || !gap('stillBolt', 60)) return; const j = jitter(0.06);
    noise(4200 * j, 0.7, 0.05, 0.5, 'bandpass'); tone('sawtooth', 3400 * j, 260, 0.13, 0.13); noise(1500 * j, 1, 0.08, 0.34, 'bandpass', 0.015); for (let i = 0; i < 7; i++) noise((2800 + Math.random() * 3200) * j, 3, 0.014, 0.17 * (1 - i / 8), 'bandpass', 0.05 + 0.32 * (i / 7) ** 1.3);
  },
  stillEmber(i = 0) {   // Fire: one ember spat out (each i of the row a step lower)
    if (!ready() || !gap('stillEmber' + i, 60)) return; const j = jitter(0.04) * 0.93 ** (i % 6);
    noise(2100 * j, 1.2, 0.07, 0.22, 'bandpass', 0, 3800 * j); tone('sine', 1300 * j, 560 * j, 0.11, 0.075); swell('noise', [4800 * j, 3200 * j], 0.22, 0.06, { delay: 0.03, peak: 0.15, q: 1 });
  },
  stillFlame() {   // and where it lands, catching: a dull thump of air, then dry crackling
    if (!ready() || !gap('stillFlame', 60)) return; const j = jitter(0.08);
    swell('noise', [600 * j, 1700 * j, 950 * j], 0.55, 0.62, { peak: 0.12, q: 0.9 }); tone('triangle', 480 * j, 220 * j, 0.14, 0.2); for (let i = 0; i < 6; i++) noise((1900 + Math.random() * 2600) * j, 4, 0.014, 0.13, 'bandpass', 0.12 + Math.random() * 0.5);
  },
  stillIceUp(secs = 1) {   // Ice: frost running outward, each needle a note higher than the last; the last is at secs
    if (!ready() || !gap('stillIceUp', 150)) return; const j = jitter(0.03), d = Math.max(0.25, secs);
    for (let i = 0; i < 9; i++) tone('sine', 1760 * 1.07 ** i * j, 1760 * 1.07 ** i * j, 0.06, 0.085 + 0.005 * i, (d - 0.075) * Math.sqrt(i / 8)); swell('noise', [3400 * j, 6200 * j], d, 0.13, { peak: 0.88, q: 3 }); swell('sine', [1244 * j, 1319 * j], d, 0.022, { peak: 0.88 });
  },
  stillIce() {   // five blades of it let go at once, and the wet pan freezing hard under them
    if (!ready() || !gap('stillIce', 100)) return; const j = jitter(0.05);
    noise(5000 * j, 0.7, 0.05, 0.55, 'bandpass'); [0, 1, 2, 3, 4].forEach((i) => tone('sine', (4300 - 480 * i) * j, (2500 - 260 * i) * j, 0.1, 0.075, 0.022 * i)); noise(2300 * j, 1, 0.07, 0.5, 'bandpass', 0.03); tone('triangle', 990 * j, 620 * j, 0.09, 0.14, 0.03); swell('noise', [2000 * j, 5600 * j], 0.45, 0.09, { delay: 0.08, peak: 0.25, q: 3 });
  },
  stillCloud(secs = 2) {   // Poison: a sick breath following you, wet and slow, bubbling; silent by secs
    if (!ready() || !gap('stillCloud', 300)) return; const j = jitter(0.05), d = Math.max(0.4, secs), t = now(), heave = tremolo(t, t + d, 3.2, 0.65); heave.lfo.frequency.linearRampToValueAtTime(6.5, t + d); heave.out.connect(sfxBus);
    swell('noise', [1050 * j, 1400 * j, 1250 * j], d, 0.24, { peak: 0.6, q: 2.4, out: heave.out }); swell('triangle', [494 * j, 466 * j, 523 * j], d, 0.03, { peak: 0.6, out: heave.out }); bubbles(Math.min(12, Math.round(d * 5)), 0, Math.max(0.1, d - 0.08), 0.05, 760);
  },
  stillPoison() {   // it bursts: one fat wet pop, and a hiss that eats into the salt
    if (!ready() || !gap('stillPoison', 100)) return; const j = jitter(0.06);
    tone('sine', 430 * j, 1250 * j, 0.09, 0.26); noise(1500 * j, 1, 0.1, 0.34, 'bandpass', 0.05, 2600); swell('noise', [5600 * j, 3900 * j, 2600 * j], 0.8, 0.13, { delay: 0.07, peak: 0.12, q: 1.2 }); bubbles(5, 0.12, 0.5, 0.06, 820);
  },
  stillPrismUp(secs = 0.9) {   // Prism: a thin beam finding its way, one clean note splitting into two, then three; silent by secs
    if (!ready() || !gap('stillPrismUp', 150)) return; const j = jitter(0.006), d = Math.max(0.25, secs), peak = 1 - 0.07 / d;
    [[1175, 1175, 0], [1175, 1480, 0.3], [1175, 1865, 0.55]].forEach(([a, b, at]) => swell('sine', [a * j, b * j], d * (1 - at), 0.06, { delay: at * d, peak })); swell('triangle', [2349 * j, 2794 * j], d, 0.014, { peak }); swell('noise', [4200, 7000], d, 0.035, { peak, q: 4 });
  },
  stillPrism() {   // and burning: the three notes at once, hard, and a scatter of colours off every wall
    if (!ready() || !gap('stillPrism', 100)) return; const j = jitter(0.01);
    noise(4600, 0.8, 0.03, 0.5, 'bandpass'); [1175, 1480, 1865].forEach((f) => tone('sawtooth', f * j, f * 0.985 * j, 0.32, 0.085)); noise(2200 * j, 1, 0.09, 0.45, 'bandpass', 0.01); [2349, 2960, 3729, 2637, 3322].forEach((f, i) => tone('sine', f * j, f * j, 0.14, 0.075, 0.05 + 0.045 * i));
  },
  stillStop() {   // the last blow: everything stops. One deep knock left ringing in the empty shell, and dust coming down (2 s)
    if (!ready() || !gap('stillStop', 1500)) return; const j = jitter(0.02); makeRoom(3, 3);
    crack(1800 * j, 0.4); noise(800 * j, 0.8, 0.12, 0.5, 'bandpass'); boom(40, 1.3, 0.48); knock(311 * j, 0.24, 0.01, 7); knock(466 * j, 0.11, 0.02, 5); swell('noise', [3600, 2400], 1.5, 0.04, { delay: 0.3, peak: 0.2, q: 0.7 });
  },
  stillSplit() {   // a line running across its back from one side to the other, slowly, then all at once (1.5 s)
    if (!ready() || !gap('stillSplit', 800)) return; const j = jitter(0.04);
    for (let i = 0; i < 15; i++) noise((1700 + 1500 * Math.random()) * j, 2.4, 0.022, 0.1 + 0.012 * i, 'bandpass', 1.2 * Math.sqrt(i / 15), null, -0.45 + 0.9 * i / 14); swell('noise', [1000 * j, 2600 * j], 1.25, 0.09, { peak: 0.92, q: 2 }); crack(1500 * j, 0.32, 1.24); knock(392 * j, 0.13, 1.25, 2);
  },
  // the shell lifting off: one long soft creak, air going in where none has been, and the Elderbell's note opening under it (D, then its fifth, its third); silent by secs
  stillLift(secs = 3) {
    if (!ready() || !gap('stillLift', 1000)) return; const d = Math.max(1, secs), j = jitter(0.004);
    grind([560, 760, 620], d * 0.7, 0.06, { peak: 0.3, from: 7, to: 14 }); swell('noise', [600, 1500, 2600], d, 0.05, { peak: 0.5, q: 1 });
    [[147, 0.05, 0], [294, 0.06, 0.05], [440, 0.055, 0.2], [587, 0.05, 0.3], [740, 0.04, 0.42]].forEach(([f, v, at]) => { swell('triangle', [f * j, f * j], d * (1 - at), v, { delay: at * d, peak: 0.6 }); swell('sine', [f * 1.004 * j, f * 1.004 * j], d * (1 - at), v * 0.5, { delay: at * d, peak: 0.65 }); });
  },
  stillSmall() {   // the small crab climbs out: a few light feet, not one of them hard, and two round notes, D and A
    if (!ready() || !gap('stillSmall', 500)) return; const j = jitter(0.02);
    [0, 0.11, 0.2, 0.36, 0.46].forEach((at, i) => tone('sine', (980 + 90 * (i % 2)) * j, 700 * j, 0.05, 0.05, at)); for (const [f, at] of [[587, 0.55], [880, 0.85]]) { swell('sine', [f * 0.97 * j, f * j], 0.9, 0.09, { delay: at, peak: 0.12 }); swell('sine', [f * 2 * j, f * 2 * j], 0.5, 0.022, { delay: at, peak: 0.1 }); }
  },
  stillGo(i = 0) { sfx.underSoul(i); },   // a soldier's light going home: the same sound as in the Sourmere, because it is the same thing
  // the Underbell (the Sourmere's Boss, underbell.js): a jelly as old as the Elderbell, lying in black water. A bell under water, a whale far
  // off, mud, breath and glass lamps, all round the Elderbell's note, D: minor while she is sick, opening to major as she heals.
  // Her attacks and their tells are dry and mostly above 400 Hz; what is sad or kind rings. Her attacks, breath and moans have recordings
  // over them (pack boss-underbell: wet cloth, rubber, mud, one bell under water); her lamps, the lost jellies and the heartbeat stay as worked out here.
  underHush() {   // the night's end: everything stops. One enormous soft breath in (2.2 s), then the floor drops out, and nothing (3.3 s in all)
    if (!ready() || !gap('underHush', 3000)) return; const j = jitter(0.03); makeRoom(3.3);
    swell('noise', [320 * j, 800 * j, 2400 * j], 2.2, 0.26, { peak: 0.93, q: 1.1 }); swell('noise', [2400 * j, 5200 * j], 2.2, 0.06, { peak: 0.93, q: 0.8 });
    swell('sine', [294 * j, 440 * j], 2.2, 0.03, { peak: 0.95 }); swell('sine', [587 * j, 880 * j], 2.2, 0.02, { peak: 0.95 });
    tone('sine', 105 * j, 30, 1.1, 0.2, 2.2); tone('triangle', 480 * j, 100, 0.6, 0.14, 2.2); noise(700 * j, 0.8, 0.18, 0.14, 'bandpass', 2.2, 260);
  },
  underDrain(secs = 2.5) {   // every pool in the bog running away down a throat: a rush, a sucking whirl, gurgles sinking, a last slurp; silent by secs
    if (!ready() || !gap('underDrain', 500)) return; const before = taken; if (sample('under-drain', { yields: true, secs: Math.max(0.6, secs) })) return; under(before, () => {
    const j = jitter(0.05), d = Math.max(0.6, secs), t = now(), whirl = tremolo(t, t + d, 6, 0.6), n = Math.min(12, Math.round(d * 4));
    whirl.lfo.frequency.linearRampToValueAtTime(15, t + d); whirl.out.connect(sfxBus);
    swell('noise', [900 * j, 1800 * j, 1100 * j, 600 * j], d * 0.85, 0.16, { peak: 0.25, q: 0.8 });
    swell('noise', [1700 * j, 900 * j, 1400 * j, 620 * j, 900 * j, 460 * j], d * 0.95, 0.3, { peak: 0.5, q: 6, out: whirl.out });
    for (let i = 0; i < n; i++) { const at = i / n, f = (900 - 420 * at) * jitter(0.15); tone('sine', f, f * 0.6, 0.09, 0.08, (0.1 + 0.75 * at) * d + Math.random() * 0.04); }
    swell('noise', [600 * j, 2600 * j], Math.min(0.35, d * 0.3), 0.13, { delay: d - Math.min(0.35, d * 0.3), peak: 0.8, q: 3 });
    });
  },
  underWake() {   // mud tearing as a rim two metres wide lifts out of it, and a long low moan, almost a note (3.4 s)
    if (!ready() || !gap('underWake', 1500)) return; const before = taken; if (sample('under-wake', { yields: true })) return; under(before, () => {
    const j = jitter(0.03), t = now(), tear = tremolo(t, t + 1.9, 13, 0.75); tear.lfo.frequency.linearRampToValueAtTime(24, t + 1.8); tear.out.connect(sfxBus);
    swell('noise', [800 * j, 1900 * j, 1100 * j, 2200 * j], 1.9, 0.24, { peak: 0.45, q: 1.1, out: tear.out }); swell('triangle', [62, 80, 55], 1.9, 0.05, { peak: 0.4 });
    for (const at of [0.25, 0.7, 1.15, 1.5]) { noise(1300 * j, 2, 0.07, 0.12, 'bandpass', at, 700); tone('sine', 330 * jitter(0.2), 760, 0.07, 0.08, at + 0.03); }
    moan([147 * j, 220 * j, 208 * j, 147 * j], 2.5, 0.2, { delay: 0.9, peak: 0.4 }); patter(6, 1.2, 1, 0.03);
    });
  },
  underLampOn(i = 0) {   // one of her lamps opening (i 0..7: rising through one quiet chord): a breath of light, then its glass
    if (!ready() || !gap('underLampOn' + i, 120)) return; const f = LAMPS[i % 8] * jitter(0.002);
    swell('sine', [f * 0.94, f], 0.5, 0.03, { peak: 0.6 }); glass(f, 1.7, 0.07, 0.12); swell('noise', [f * 2, f * 4], 0.35, 0.02, { peak: 0.6, q: 2 });
  },
  underLampOff(i = 0) {   // one going out: the same note, dulled and sinking, and a small fizz
    if (!ready() || !gap('underLampOff' + i, 120)) return; const f = LAMPS[i % 8] * jitter(0.002);
    glass(f, 0.35, 0.06); swell('sine', [f, f * 0.94, f * 0.7], 0.8, 0.05, { peak: 0.08 }); noise(3200, 1, 0.16, 0.03, 'bandpass', 0.03, 1100);
  },
  underOut(secs = 2) {   // her breath let go: airy and huge, sinking, her voice just inside it; silent by secs
    if (!ready() || !gap('underOut', 300)) return; const before = taken; if (sample('under-out', { yields: true, secs: Math.max(0.3, secs) })) return; under(before, () => {
    const j = jitter(0.04), d = Math.max(0.3, secs);
    swell('noise', [900 * j, 1500 * j, 800 * j, 480 * j], d, 0.26, { peak: 0.16, q: 0.8 }); swell('noise', [3600 * j, 4600 * j, 2200 * j], d * 0.8, 0.06, { peak: 0.14, q: 0.8 });
    moan([208 * j, 196 * j, 147 * j], d, 0.05, { peak: 0.25 });
    });
  },
  underIn(secs = 2) {   // her breath drawn in: a pull that rises, and stops dead at secs
    if (!ready() || !gap('underIn', 300)) return; const before = taken; if (sample('under-in', { yields: true, rate: Math.max(0.85, Math.min(1.2, 1.68 / Math.max(0.3, secs))), peakAt: now() + Math.max(0.3, secs) - 0.045 })) return; under(before, () => {
    const j = jitter(0.04), d = Math.max(0.3, secs), peak = 1 - 0.05 / d;
    swell('noise', [420 * j, 900 * j, 3000 * j], d, 0.28, { peak, q: 1.4 }); swell('noise', [2600 * j, 6400 * j], d, 0.06, { peak, q: 0.9 });
    swell('sine', [294 * j, 392 * j, 587 * j], d, 0.035, { peak }); swell('sine', [440 * j, 587 * j, 932 * j], d, 0.025, { peak });
    });
  },
  underRise(k = 1) {   // an arm lifting (k: how loud): wet rope drawn tight, gristle creaking faster and faster (1 s)
    if (!ready() || !gap('underRise', 120)) return; const before = taken; if (sample('under-rise', { urgent: true, vol: k })) return; under(before, () => {
    const j = jitter(0.07), t = now(), creak = tremolo(t, t + 1, 14, 0.8); creak.lfo.frequency.linearRampToValueAtTime(38, t + 1); creak.out.connect(sfxBus);
    quieter(k, () => {
      swell('sawtooth', [420 * j, 520 * j, 830 * j], 1, 0.05, { peak: 0.85, out: creak.out }); swell('noise', [900 * j, 2300 * j], 1, 0.14, { peak: 0.85, q: 2.2, out: creak.out });
      for (let i = 0; i < 6; i++) noise((1500 + 260 * i) * j, 4, 0.02, 0.1, 'bandpass', 0.95 * Math.sqrt((i + 0.5) / 6));   // gristle, giving
      bubbles(3, 0.05, 0.5, 0.04);
    });
    });
  },
  // an arm coming down like a tree: the air it pushes, then a flat wet slap `hit` s from now with its weight under it, and water thrown up
  underFall(hit = 0.1) {
    if (!ready() || !gap('underFall', 80)) return; const before = taken; if (sample('under-fall', { urgent: true, peakAt: now() + hit })) return; under(before, () => {
    const j = jitter(0.07), w = Math.max(0.03, hit);
    swell('noise', [700 * j, 1500 * j, 3000 * j], w, 0.12, { peak: 0.92, q: 1 });
    noise(1500 * j, 1, 0.08, 0.5, 'bandpass', hit, 800 * j); noise(3400 * j, 0.8, 0.03, 0.2, 'highpass', hit); tone('triangle', 760 * j, 430 * j, 0.14, 0.22, hit); tone('sine', 140 * j, 45, 0.3, 0.08, hit);
    swell('noise', [2800 * j, 1300 * j], 0.45, 0.1, { delay: hit + 0.02, peak: 0.08, q: 0.8 }); patter(5, hit + 0.08, 0.35, 0.04); bubbles(3, hit + 0.1, 0.3, 0.04);
    });
  },
  underDrag(secs = 0.9) {   // an arm dragged home across her skin: wet, catching as it slides; silent by secs
    if (!ready() || !gap('underDrag', 120)) return; const before = taken; if (sample('under-drag', { urgent: true, secs: Math.max(0.2, secs) })) return; under(before, () => {
    const j = jitter(0.08), d = Math.max(0.2, secs), t = now(), rub = tremolo(t, t + d, 21, 0.65); rub.out.connect(sfxBus);
    swell('noise', [1000 * j, 1700 * j, 800 * j], d, 0.17, { peak: 0.35, q: 2, out: rub.out }); swell('triangle', [470 * j, 620 * j, 430 * j], d, 0.045, { peak: 0.4, out: rub.out }); swell('noise', [3200 * j, 2200 * j], d, 0.04, { peak: 0.3, q: 1 });
    });
  },
  // the Toll: a great bell struck under water, and its wave going out (3 s). Its low note is heard from the overtones over it (3, 4, 6 and 8 times 147 Hz), so a phone rings it too
  underToll() {
    if (!ready() || !gap('underToll', 400)) return; const before = taken; if (sample('under-toll', { urgent: true, steady: true })) return; under(before, () => {
    const j = jitter(0.006), f = 147 * j;
    noise(1300, 1.2, 0.05, 0.3, 'bandpass', 0, 700); noise(3600, 1, 0.025, 0.1, 'bandpass');
    for (const [m, v, d] of [[1, 0.05, 2.4], [2.4, 0.04, 2], [3, 0.12, 2.8], [3.02, 0.08, 2.6], [4, 0.13, 2.2], [4.8, 0.05, 1.6], [6, 0.07, 1.4], [8.1, 0.04, 0.9], [10.8, 0.02, 0.5]]) tone('sine', f * m * 1.006, f * m * 0.994, d, v);
    swell('noise', [600, 1500, 700], 1.5, 0.13, { delay: 0.06, peak: 0.25, q: 1 }); bubbles(5, 0.15, 0.9, 0.03, 620);
    });
  },
  underTollBack() {   // the same coming home as if played backwards: it swells out of nothing and stops dead on its stroke, 1.6 s from now
    if (!ready() || !gap('underTollBack', 400)) return; const before = taken; if (sample('under-toll-back', { urgent: true, steady: true, peakAt: now() + 1.56 })) return; under(before, () => {
    const f = 147 * jitter(0.006);
    for (const [m, v, d] of [[1, 0.04, 1.6], [2.4, 0.03, 1.4], [3, 0.09, 1.6], [3.02, 0.06, 1.5], [4, 0.1, 1.4], [4.8, 0.05, 1.1], [6, 0.06, 0.9], [8.1, 0.04, 0.6], [10.8, 0.02, 0.35]]) swell('sine', [f * m * 0.994, f * m * 1.006], d, v, { delay: 1.6 - d, peak: 1 - 0.03 / d });
    swell('noise', [600, 900, 2200], 1.4, 0.14, { delay: 0.2, peak: 0.97, q: 1 }); swell('noise', [1300, 2600], 0.16, 0.16, { delay: 1.44, peak: 0.9, q: 1 });
    });
  },
  underSeeds() {   // a cloud of hot stinging seeds let go: a puff, a fizz, and tiny needles of glass
    if (!ready() || !gap('underSeeds', 150)) return; const before = taken; if (sample('under-seeds', { urgent: true })) return; under(before, () => {
    const j = jitter(0.06);
    noise(1900 * j, 1, 0.07, 0.24, 'bandpass', 0, 3600); tone('sine', 520 * j, 1150 * j, 0.06, 0.07); swell('noise', [5200 * j, 7200 * j, 4400 * j], 0.9, 0.12, { delay: 0.02, peak: 0.12, q: 0.8 });
    for (let i = 0; i < 12; i++) tone('sine', 3000 + Math.random() * 3200, 2600, 0.035, 0.035, 0.03 + 0.7 * (i / 12) ** 1.4 + Math.random() * 0.03);
    });
  },
  underSeedsBack(secs = 1.4) {   // all of them drawn back past you: the fizz rising and crossing over, the needles coming thicker; silent by secs
    if (!ready() || !gap('underSeedsBack', 150)) return; const before = taken; if (sample('under-seeds-back', { urgent: true, peakAt: now() + Math.max(0.3, secs) - 0.08 })) return; under(before, () => {
    const j = jitter(0.06), d = Math.max(0.3, secs), t = now(), fizz = tremolo(t, t + d, 24, 0.5); fizz.out.connect(sfxBus);
    swell('noise', [2400 * j, 3800 * j, 7400 * j], d, 0.15, { peak: 0.88, q: 1, pan: [-0.4, 0.4], out: fizz.out }); swell('noise', [700 * j, 1000 * j, 2400 * j], d, 0.11, { peak: 0.9, q: 1.4 });
    for (let i = 0; i < 12; i++) tone('sine', 2600, 3200 + Math.random() * 3000, 0.035, 0.035, (d - 0.06) * (1 - ((i + Math.random() * 0.5) / 12) ** 1.6));
    });
  },
  underClose() {   // the whole rim snapping shut: a wet clap, its boom under it, the water sucked after it
    if (!ready() || !gap('underClose', 200)) return; const before = taken; if (sample('under-close', { urgent: true })) return; under(before, () => {
    const j = jitter(0.05);
    [[0, 0.3], [0.016, 0.4], [0.034, 0.5]].forEach(([at, v]) => noise(1500 * j, 0.9, 0.09, v, 'bandpass', at, 900)); noise(3200 * j, 0.8, 0.04, 0.26, 'highpass', 0.034);
    tone('triangle', 800 * j, 400 * j, 0.2, 0.26, 0.03); tone('sine', 120 * j, 34, 0.6, 0.15, 0.03); swell('sine', [470 * j, 420 * j], 0.55, 0.09, { delay: 0.03, peak: 0.03 });
    swell('noise', [2200 * j, 800 * j], 0.6, 0.12, { delay: 0.07, peak: 0.1, q: 1.4 }); bubbles(5, 0.15, 0.5, 0.05); patter(5, 0.1, 0.4, 0.04);
    });
  },
  underTear(i = 0) {   // one of her great roots tearing loose (i 0..3, each a little higher): fibres ripping, a snap, mud
    if (!ready() || !gap('underTear' + i, 100)) return; const before = taken; if (sample('under-tear', { urgent: true, rate: 1 + 0.06 * i, peakAt: now() + 0.5 })) return; under(before, () => {
    const j = jitter(0.05) * (1 + 0.1 * i), t = now(), rip = tremolo(t, t + 0.6, 46, 0.8); rip.lfo.frequency.linearRampToValueAtTime(20, t + 0.5); rip.out.connect(sfxBus);
    swell('noise', [2600 * j, 1500 * j, 3000 * j], 0.55, 0.28, { peak: 0.7, q: 1, out: rip.out }); swell('sawtooth', [330 * j, 270 * j, 470 * j], 0.5, 0.05, { peak: 0.85, out: rip.out });
    noise(1900 * j, 1.1, 0.06, 0.42, 'bandpass', 0.5); noise(4200, 0.8, 0.025, 0.16, 'highpass', 0.5); tone('triangle', 720 * j, 240 * j, 0.12, 0.22, 0.5); tone('sine', 130 * j, 45, 0.28, 0.12, 0.5);
    noise(1000 * j, 1.6, 0.16, 0.12, 'bandpass', 0.55, 600); patter(5, 0.55, 0.35, 0.04);
    });
  },
  underRoll(secs = 2.6) {   // she turns over in the air: one slow vast whoosh, water and mud pouring off her, settling on a low note; silent by secs
    if (!ready() || !gap('underRoll', 500)) return; const before = taken; if (sample('under-roll', { urgent: true, secs: Math.max(0.8, secs) })) return; under(before, () => {
    const j = jitter(0.04), d = Math.max(0.8, secs), t = now(), pour = tremolo(t, t + d, 11, 0.45); pour.out.connect(sfxBus);
    swell('noise', [380 * j, 1000 * j, 1500 * j, 600 * j], d * 0.9, 0.34, { peak: 0.5, q: 0.8, pan: [-0.35, 0.35] }); swell('noise', [1800 * j, 3800 * j, 1600 * j], d * 0.8, 0.07, { delay: d * 0.08, peak: 0.5, q: 0.8 });
    swell('noise', [3600 * j, 2400 * j, 1500 * j], d * 0.75, 0.11, { delay: d * 0.2, peak: 0.35, q: 1, out: pour.out });
    bubbles(5, d * 0.3, d * 0.5, 0.04); patter(6, d * 0.3, d * 0.5, 0.04); moan([175 * j, 147 * j, 147 * j], d * 0.5, 0.16, { delay: d * 0.5, peak: 0.45 });
    });
  },
  underSpokes(secs = 1.6) {   // her arms planted like spokes, and turning: thud after thud, then a heavy wet grind with a beat as each goes by; silent by secs
    if (!ready() || !gap('underSpokes', 200)) return; const j = jitter(0.05), d = Math.max(0.5, secs), t = now(), turn = tremolo(t, t + d, 5, 0.6); turn.lfo.frequency.linearRampToValueAtTime(9, t + d); turn.out.connect(sfxBus);
    for (let i = 0; i < 4; i++) { const at = i * 0.055; noise((1300 + 170 * i) * j, 1.3, 0.05, 0.26, 'bandpass', at); tone('triangle', 520 * j, 240 * j, 0.07, 0.09, at); }
    tone('sine', 130 * j, 50, 0.22, 0.09, 0.05);
    swell('noise', [900 * j, 1900 * j, 1200 * j], d - 0.12, 0.27, { delay: 0.12, peak: 0.55, q: 1, out: turn.out }); swell('sawtooth', [430 * j, 560 * j, 460 * j], d - 0.12, 0.035, { delay: 0.12, peak: 0.55, out: turn.out }); swell('noise', [3000 * j, 4200 * j], d - 0.12, 0.05, { delay: 0.12, peak: 0.6, q: 1 });
  },
  underDrop() {   // two metres of bell slamming down, the kit's biggest hit: the slap of it, a dull stroke of the bell, the ground, and the bog thrown up and falling back
    if (!ready() || !gap('underDrop', 300)) return; const before = taken; if (sample('under-drop', { urgent: true })) return; under(before, () => {
    const j = jitter(0.04), f = 147 * j;
    noise(1100 * j, 0.8, 0.12, 0.62, 'bandpass', 0, 650); noise(2800 * j, 0.8, 0.04, 0.26, 'highpass'); tone('triangle', 780 * j, 420 * j, 0.24, 0.26); tone('sine', 105 * j, 28, 0.8, 0.16);
    for (const [m, v, d] of [[2.4, 0.05, 0.5], [3, 0.12, 0.8], [4, 0.1, 0.6], [6.1, 0.05, 0.35]]) tone('sine', f * m, f * m * 0.97, d, v);
    swell('noise', [1500 * j, 3000 * j, 1100 * j], 0.9, 0.18, { delay: 0.04, peak: 0.14, q: 0.8 }); patter(6, 0.2, 0.7, 0.05); bubbles(6, 0.3, 0.8, 0.05);
    });
  },
  underSnap() {   // eight arms snapping together: a run of wet cracks closing into one clap
    if (!ready() || !gap('underSnap', 200)) return; const before = taken; if (sample('under-snap', { urgent: true, peakAt: now() + 0.115 })) return; under(before, () => {
    const j = jitter(0.06);
    for (let i = 0; i < 8; i++) noise((2900 - 170 * i) * j, 2, 0.022, 0.12 + 0.015 * i, 'bandpass', 0.11 * Math.sqrt(i / 8));
    noise(1600 * j, 0.9, 0.08, 0.48, 'bandpass', 0.115, 900); noise(3600 * j, 0.8, 0.03, 0.2, 'highpass', 0.115); tone('triangle', 860 * j, 440 * j, 0.13, 0.2, 0.115); tone('sine', 150 * j, 50, 0.26, 0.07, 0.115);
    swell('noise', [2400 * j, 1000 * j], 0.35, 0.09, { delay: 0.13, peak: 0.08, q: 1.2 }); bubbles(3, 0.2, 0.25, 0.04);
    });
  },
  underStab(k = 1) {   // an arm stabbing the ground (k: how hard): a hard point through a wet skin, and in
    if (!ready() || !gap('underStab', 60)) return; const before = taken; if (sample('under-stab', { urgent: true, vol: k })) return; under(before, () => {
    const j = jitter(0.09);
    quieter(k, () => { noise(2700 * j, 1.2, 0.035, 0.36, 'bandpass'); tone('triangle', 1150 * j, 520 * j, 0.08, 0.18); tone('sine', 170 * j, 65, 0.16, 0.06); noise(1500 * j, 1.8, 0.12, 0.2, 'bandpass', 0.02, 850); patter(3, 0.03, 0.15, 0.04); });
    });
  },
  underBurst() {   // the hole it leaves bursting: a fat bubble let go, mud and water thrown up
    if (!ready() || !gap('underBurst', 60)) return; const before = taken; if (sample('under-burst', { urgent: true })) return; under(before, () => {
    const j = jitter(0.1);
    tone('sine', 380 * j, 1100 * j, 0.09, 0.2); noise(1200 * j, 0.9, 0.12, 0.38, 'bandpass', 0.05, 2200); tone('sine', 150 * j, 55, 0.2, 0.09, 0.05);
    swell('noise', [3400 * j, 1500 * j], 0.45, 0.13, { delay: 0.06, peak: 0.12, q: 0.8 }); bubbles(4, 0.1, 0.3, 0.05); patter(5, 0.12, 0.35, 0.04);
    });
  },
  underKept() {   // a pale lost jelly let go from a lamp: a small sad voice of glass, two notes falling
    if (!ready() || !gap('underKept', 200)) return; const j = jitter(0.02), t = now(), cry = tremolo(t, t + 1.5, 5.5, 0.3); cry.out.connect(sfxBus);
    [[0, 1175, 1], [0.5, 932, 0.75]].forEach(([at, f, v]) => { swell('sine', [f * 0.97 * j, f * j, f * 0.92 * j], 0.75, 0.075 * v, { delay: at, peak: 0.25, out: cry.out }); swell('sine', [f * 2.76 * j, f * 2.6 * j], 0.4, 0.015 * v, { delay: at, peak: 0.1, out: cry.out }); });
    glass(1760 * j, 0.6, 0.02);
  },
  underHold(secs = 3) {   // the held breath: next to nothing, one far heartbeat, a thin sour tension; it stops dead at secs
    if (!ready() || !gap('underHold', 500)) return; const d = Math.max(0.6, secs), peak = 1 - 0.04 / d; makeRoom(d);
    for (const [f, v] of [[622, 0.02], [659, 0.02], [1245, 0.007]]) swell('sine', [f, f * 1.02], d, v, { peak }); swell('noise', [1400, 2600], d, 0.02, { peak, q: 3 });
    [[0, 1], [0.24, 0.7]].forEach(([at, v]) => { tone('sine', 82, 48, 0.24, 0.07 * v, d * 0.35 + at); tone('triangle', 470, 250, 0.11, 0.04 * v, d * 0.35 + at); });
  },
  underSleepers() {   // sleepwalking bugs rising out of the mud: it lets them go one by one, and they hum in their sleep, a little out of tune
    if (!ready() || !gap('underSleepers', 400)) return; const j = jitter(0.05), t = now(), doze = tremolo(t, t + 1.8, 7, 0.6); doze.out.connect(sfxBus);
    [0, 0.27, 0.46, 0.78].forEach((at, i) => { tone('sine', (300 + 60 * i) * j, 860 * j, 0.09, 0.12, at); noise(1200 * j, 1.8, 0.1, 0.12, 'bandpass', at + 0.05, 700); });
    for (const f of [466, 494, 698]) swell('triangle', [f * 0.9 * j, f * j, f * 0.95 * j], 1.6, 0.03, { delay: 0.2, peak: 0.5, out: doze.out }); swell('noise', [1500 * j, 2600 * j, 1800 * j], 1.4, 0.05, { delay: 0.1, peak: 0.4, q: 2, out: doze.out });
  },
  underHeal() {   // one of them reaching her, bad news: she swallows it, and her bell swells, sour
    if (!ready() || !gap('underHeal', 150)) return; const j = jitter(0.02);
    tone('sine', 900 * j, 380 * j, 0.14, 0.14); noise(1000 * j, 1.5, 0.1, 0.1, 'bandpass', 0.03, 600);
    for (const [f, v] of [[587, 0.05], [622, 0.05], [831, 0.045], [1245, 0.015]]) swell('sine', [f * 0.94 * j, f * j, f * j], 0.95, v, { delay: 0.12, peak: 0.45 }); tone('sine', 147 * j, 139 * j, 0.6, 0.04, 0.15);
  },
  underHurt() {   // hit hard (at most every 0.7 s): her glass cracks, and a short moan out of her
    if (!ready() || !gap('underHurt', 700)) return; const before = taken; if (sample('under-hurt', { yields: true })) return; under(before, () => {
    const j = jitter(0.05);
    noise(2600 * j, 1.4, 0.05, 0.2, 'bandpass', 0, 1200); for (const f of [740, 784, 1865]) tone('sine', f * j, f * 0.95 * j, 0.22, 0.05); moan([277 * j, 247 * j, 185 * j], 0.65, 0.22, { delay: 0.02, peak: 0.15 });
    });
  },
  underFree() {   // her breath catches, and stops. Silence (over a second), then the Elderbell's beat
    if (!ready() || !gap('underFree', 1500)) return; const j = jitter(0.03); makeRoom(3.5);
    swell('noise', [700 * j, 1100 * j, 1900 * j], 0.7, 0.18, { peak: 0.9, q: 1.1 }); swell('sine', [440 * j, 523 * j], 0.7, 0.03, { peak: 0.92 }); sfx.underBeat(1.9);
  },
  underBeat(delay = 0) {   // the one slow warm heartbeat of the Elderbell: two soft strokes, then its glass hum on D
    if (!ready() || !gap('underBeat', 500)) return; const j = jitter(0.004);
    for (const [at, k] of [[0, 1], [0.36, 0.6]]) for (const [f, v, d] of [[73.5, 0.1, 0.5], [147, 0.1, 0.7], [441, 0.1, 0.8], [588, 0.07, 0.6]]) swell('sine', [f * 1.03 * j, f * j], d, v * k, { delay: delay + at, peak: 0.07 });
    [294, 441, 662, 882].forEach((f, i) => swell('sine', [f * j, f * j], 2 - 0.2 * i, 0.05 / (1 + 0.4 * i), { delay: delay + 0.1 + 0.06 * i, peak: 0.12 }));
  },
  // violet leaving her and pink coming in: her sick chord stays, and its two sour notes are let up into place (F to F sharp, C to D), then glass
  // opening over it; silent by secs
  underBloom(secs = 5) {
    if (!ready() || !gap('underBloom', 1000)) return; const d = Math.max(1.5, secs), j = jitter(0.004);
    for (const [path, v] of [[[147, 147], 0.05], [[294, 294], 0.05], [[440, 440], 0.055], [[698, 698, 740, 740], 0.045], [[1047, 1047, 1175, 1175], 0.028]]) { swell('triangle', path.map((f) => f * j), d, v, { peak: 0.55 }); swell('sine', path.map((f) => f * 1.004 * j), d, v * 0.4, { peak: 0.65 }); }
    swell('noise', [500, 1100, 2600, 3600], d, 0.04, { peak: 0.6, q: 1 });
    [1175, 1480, 1760, 2349].forEach((f, i) => glass(f * j, Math.min(1.4, d * 0.28), 0.03 - 0.004 * i, d * (0.45 + 0.09 * i)));
  },
  underSoul(i = 0) {   // one of her soldiers' lights going home (each i a step higher): a soft note rising away, and a small glass where it arrives
    if (!ready() || !gap('underSoul' + i, 80)) return; const f = 587 * 2 ** ([0, 2, 4, 7, 9][i % 5] / 12 + Math.floor(i / 5) % 2) * jitter(0.003);
    swell('sine', [f * 0.75, f, f * 1.5], 1.1, 0.05, { peak: 0.4 }); swell('triangle', [f * 0.75, f, f * 1.5], 1, 0.02, { peak: 0.4 }); glass(f * 1.5, 0.8, 0.028, 0.75);
  },
  // the Barrowback (elites.js): a mossy alligator snapping turtle in the Sourmere's mud, hungry and patient rather than angry.
  // Its takes are real hisses, an alligator's growl, mud, water, wood, bone and tearing (pack elite-barrowback); its voice,
  // telegraphs and big hits keep these synthesized sounds as a light top (under), the rest play recorded alone.
  // its voice: wake is a long low hiss as it notices you, angry a harsh hiss and roar as the moss tears off, well a soft low grunt
  barrowCall(mood) {
    if (!ready() || !gap('barrowCall', 300)) return;
    const before = taken;
    if (mood === 'well') { if (sample('barrow-well')) return; } else if (mood === 'angry') { if (sample('barrow-angry', { urgent: true })) return; } else if (sample('barrow-call')) return;
    const j = jitter(0.05);
    under(before, () => { if (mood === 'well') {
      swell('noise', [900 * j, 1300 * j, 700 * j], 0.8, 0.05, { peak: 0.3, q: 1.2 });
      const rasp = tremolo(now(), now() + 0.6, 30, 0.6); rasp.out.connect(sfxBus);
      swell('triangle', [480 * j, 440 * j, 400 * j], 0.55, 0.04, { delay: 0.05, peak: 0.3, out: rasp.out });
    } else if (mood === 'angry') {
      const rasp = tremolo(now(), now() + 0.8, 38, 0.7); rasp.out.connect(sfxBus);
      swell('sawtooth', [620 * j, 760 * j, 540 * j], 0.75, 0.05, { peak: 0.15, out: rasp.out });
      swell('noise', [3800 * j, 6000 * j, 3200 * j], 0.8, 0.12, { peak: 0.12, q: 0.8 });
    } else {
      swell('noise', [2600 * j, 4200 * j, 3000 * j], 1.5, 0.1, { peak: 0.3, q: 0.9 });                                 // the hiss
      const rasp = tremolo(now() + 0.2, now() + 1.3, 24, 0.5); rasp.out.connect(sfxBus);
      swell('sawtooth', [520 * j, 560 * j, 480 * j], 1.1, 0.025, { delay: 0.2, peak: 0.3, out: rasp.out });          // its throat under it
    } });
  },
  // a heavy clawed foot in wet mud and moss (k: how hard): a soft squelch over a dull thud
  barrowStep(k = 1) {
    if (!ready() || !gap('barrowStep', 90)) return; const j = jitter(0.12);
    quieter(Math.max(0.05, Math.min(1.2, k)), () => {
      if (sample('barrow-step', MOVING)) return;
      tone('sine', 120 * j, 55, 0.12, 0.12); noise(1500 * j, 1.6, 0.08, 0.08, 'bandpass', 0, 700 * j);
      swell('noise', [2400 * j, 1200 * j], 0.12, 0.05, { delay: 0.02, peak: 0.2, q: 2 });
    });
  },
  // the snap, its signature: the neck whips out (a fast whoosh) into a hard bony clack of the jaws `hit` s later
  barrowSnap(hit = 0.09) {
    if (!ready() || !gap('barrowSnap', 100)) return; const j = jitter(0.07), before = taken;
    if (sample('barrow-snap', { urgent: true, peakAt: now() + hit })) return;
    under(before, () => {
      swell('noise', [900 * j, 3000 * j, 5200 * j], hit, 0.14, { peak: 0.95, q: 0.9 });
      noise(4200 * j, 1.2, 0.025, 0.24, 'bandpass', hit); tone('triangle', 1900 * j, 900 * j, 0.03, 0.12, hit);
      tone('square', 820 * j, 610 * j, 0.04, 0.06, hit); noise(2200 * j, 1.5, 0.08, 0.08, 'bandpass', hit + 0.015, 900 * j);
    });
  },
  // rising out of its mound: mud and moss tearing off the shell, earth sliding off (about 0.8 s)
  barrowHeave() {
    if (!ready() || !gap('barrowHeave', 300)) return; const j = jitter(0.06), before = taken;
    if (sample('barrow-heave', { urgent: true })) return;
    under(before, () => {
      const tear = tremolo(now(), now() + 0.5, 34, 0.8); tear.out.connect(sfxBus);
      swell('noise', [1800 * j, 3400 * j, 2200 * j], 0.5, 0.12, { peak: 0.3, q: 1.2, out: tear.out });
      swell('noise', [1200 * j, 700 * j], 0.45, 0.08, { delay: 0.35, peak: 0.2, q: 0.8 }); patter(6, 0.3, 0.45, 0.03);
    });
  },
  // the shell crashing back down into mud, the kit's biggest hit: a deep thud with a wet splash and mud slopping back
  barrowLand() {
    if (!ready() || !gap('barrowLand', 200)) return; const j = jitter(0.07), before = taken;
    if (sample('barrow-land', { urgent: true })) return;
    under(before, () => {
      noise(1400 * j, 1, 0.05, 0.15, 'bandpass'); tone('sine', 95 * j, 34, 0.5, 0.24); tone('triangle', 230 * j, 85 * j, 0.2, 0.16);
      swell('noise', [3000 * j, 1400 * j], 0.4, 0.12, { delay: 0.01, peak: 0.05, q: 0.7 }); noise(800 * j, 0.8, 0.16, 0.12, 'lowpass', 0.02, 200);
      swell('noise', [1600 * j, 2600 * j, 900 * j], 0.5, 0.06, { delay: 0.1, peak: 0.2, q: 0.9 }); patter(6, 0.12, 0.45, 0.03);
    });
  },
  // a big wet gulp of bog water, the wind-up of its spit
  barrowGulp() {
    if (!ready() || !gap('barrowGulp', 200)) return; const j = jitter(0.06), before = taken;
    if (sample('barrow-gulp', { urgent: true })) return;
    under(before, () => {
      swell('noise', [700 * j, 1400 * j], 0.25, 0.08, { peak: 0.6, q: 2 });
      tone('sine', 900 * j, 420 * j, 0.09, 0.12, 0.22); tone('sine', 600 * j, 1100 * j, 0.05, 0.05, 0.3);
    });
  },
  // spitting a gob: a forceful wet burst
  barrowSpit() {
    if (!ready() || !gap('barrowSpit', 100)) return; if (sample('barrow-spit')) return; const j = jitter(0.1);
    noise(2400 * j, 1.2, 0.12, 0.16, 'bandpass', 0, 1200 * j); noise(5200 * j, 0.9, 0.2, 0.05, 'highpass', 0.02);
    tone('sine', 520 * j, 240 * j, 0.06, 0.08); patter(3, 0.04, 0.12, 0.025);
  },
  // the gob landing: a heavy wet splat
  barrowSplat() {
    if (!ready() || !gap('barrowSplat', 60)) return; if (sample('barrow-splat')) return; const j = jitter(0.12);
    noise(1400 * j, 1.5, 0.1, 0.14, 'bandpass', 0, 600 * j); tone('sine', 160 * j, 70, 0.1, 0.1);
    noise(4200 * j, 0.9, 0.18, 0.04, 'highpass', 0.02); patter(4, 0.03, 0.2, 0.03);
  },
  // the whole body surging forward through mud and water for secs (0.5 to 1.2), silent again exactly at secs
  barrowLunge(secs = 0.8) {
    if (!ready() || !gap('barrowLunge', 200)) return; const j = jitter(0.06), d = Math.max(0.2, secs), before = taken;
    if (sample('barrow-lunge', { urgent: true, steady: true, secs: d })) return;
    under(before, () => {
      const churn = tremolo(now(), now() + d + 0.02, 9, 0.5); churn.out.connect(sfxBus);
      swell('noise', [900 * j, 2200 * j, 1100 * j], d, 0.16, { peak: 0.3, q: 0.8, out: churn.out });
      swell('noise', [3400 * j, 4600 * j, 3000 * j], d, 0.05, { peak: 0.4, q: 1 }); patter(Math.round(d * 7), 0.05, d - 0.08, 0.025);
    });
  },
  // its jaws burying in the mud: a deep squelching thud
  barrowBite() {
    if (!ready() || !gap('barrowBite', 100)) return; const j = jitter(0.07), before = taken;
    if (sample('barrow-bite', { urgent: true })) return;
    under(before, () => {
      tone('sine', 130 * j, 50, 0.2, 0.18); tone('triangle', 360 * j, 160 * j, 0.1, 0.1);
      noise(1300 * j, 1.8, 0.16, 0.14, 'bandpass', 0.005, 600 * j); patter(4, 0.05, 0.2, 0.03);
    });
  },
  // pulling its jaws free: a suction pop
  barrowTug() {
    if (!ready() || !gap('barrowTug', 100)) return; if (sample('barrow-tug')) return; const j = jitter(0.1);
    swell('noise', [600 * j, 1400 * j], 0.14, 0.07, { peak: 0.8, q: 3 }); tone('sine', 280 * j, 900 * j, 0.05, 0.14, 0.13);
  },
  // moss tearing off its back as it frenzies
  barrowRip() {
    if (!ready() || !gap('barrowRip', 200)) return; if (sample('barrow-rip')) return; const j = jitter(0.08);
    const tear = tremolo(now(), now() + 0.4, 46, 0.85); tear.out.connect(sfxBus);
    swell('noise', [2600 * j, 4400 * j, 3000 * j], 0.38, 0.12, { peak: 0.2, q: 1.1, out: tear.out }); patter(5, 0.15, 0.3, 0.025);
  },
  // a hit on its shell: a dull hollow knock
  barrowHurt() {
    if (!ready() || !gap('barrowHurt', 80)) return; const j = jitter(0.09), before = taken;
    if (sample('barrow-hurt', { soft: true, max: 1 })) return;
    under(before, () => { tone('triangle', 520 * j, 430 * j, 0.08, 0.12); tone('sine', 1040 * j, 900 * j, 0.05, 0.04); noise(1800 * j, 2, 0.03, 0.06, 'bandpass'); });
  },
  // beaten, it heals (played in place of boom): a gentle watery shimmer rising as the bog's sour light leaves it
  barrowHeal() {
    if (!ready() || !gap('barrowHeal', 500)) return; const j = jitter(0.015), f = 196 * j, before = taken;
    if (sample('barrow-heal')) return;
    under(before, () => {
      swell('noise', [900, 1800, 3200], 1.6, 0.03, { peak: 0.5, q: 1.4 });
      [2, 3, 4, 6].forEach((m, i) => swell('sine', [f * m * 0.97, f * m * 1.06], 1.8 - i * 0.2, 0.05 - i * 0.008, { delay: 0.1 + i * 0.2, peak: 0.4 }));
    });
  },
  // the Gloamwing (elites.js): a big pale moth, all soft wings and dust. Its takes are real wingbeats, cloth, sand, breath and a
  // small creature's voice (pack elite-gloamwing); its voice, telegraphs and big hits keep these synthesized sounds as a light
  // top (under), the rest play recorded alone.
  // its voice: wake is a thin rising chitter as it sees your light, angry a shriek as its wings tear, well a soft trill
  gloamCall(mood) {
    if (!ready() || !gap('gloamCall', 300)) return; const before = taken, j = jitter(0.05);
    if (mood === 'well') { if (sample('gloam-well')) return; } else if (mood === 'angry') { if (sample('gloam-angry', { urgent: true })) return; } else if (sample('gloam-call')) return;
    under(before, () => {
      const wing = tremolo(now(), now() + 0.9, mood === 'well' ? 17 : 31, 0.8); wing.out.connect(sfxBus);
      if (mood === 'well') swell('sine', [880 * j, 1175 * j, 1046 * j], 0.7, 0.045, { peak: 0.3, out: wing.out });
      else if (mood === 'angry') { swell('sawtooth', [1400 * j, 2300 * j, 1500 * j], 0.8, 0.04, { peak: 0.2, out: wing.out }); swell('noise', [3200 * j, 6200 * j, 3600 * j], 0.75, 0.08, { peak: 0.2, q: 1 }); }
      else swell('triangle', [980 * j, 1500 * j, 1960 * j], 0.7, 0.04, { peak: 0.7, out: wing.out });
    });
  },
  // one beat of its wings (k: how hard): a soft breath of air with a papery edge
  gloamFlap(k = 1) {
    if (!ready() || !gap('gloamFlap', 110)) return; const j = jitter(0.1);
    quieter(Math.max(0.05, Math.min(1.2, k)), () => { if (sample('gloam-flap', MOVING)) return; swell('noise', [420 * j, 900 * j, 380 * j], 0.17, 0.1, { peak: 0.4, q: 0.8 }); noise(3000 * j, 1.4, 0.05, 0.02, 'bandpass', 0.05); });
  },
  // its wings thrown wide: a long soft snap of cloth
  gloamOpen() {
    if (!ready() || !gap('gloamOpen', 200)) return; const j = jitter(0.06), before = taken; if (sample('gloam-open', { urgent: true })) return;
    under(before, () => { swell('noise', [500 * j, 1700 * j, 800 * j], 0.32, 0.13, { peak: 0.5, q: 0.8 }); tone('triangle', 340 * j, 510 * j, 0.3, 0.04); });
  },
  // setting off round you for secs: a low flutter that climbs all the way to the dive
  gloamCircle(secs = 3.5) {
    if (!ready() || !gap('gloamCircle', 500)) return; const j = jitter(0.03), wing = tremolo(now(), now() + secs, 11, 0.7); wing.out.connect(sfxBus);
    swell('triangle', [196 * j, 262 * j, 392 * j], secs, 0.035, { peak: 0.9, out: wing.out }); swell('noise', [700 * j, 1300 * j, 2200 * j], secs, 0.022, { peak: 0.9, q: 1.4, out: wing.out });
  },
  // a patch of dust shaken off, sifting down
  gloamDust() { if (!ready() || !gap('gloamDust', 120)) return; if (sample('gloam-dust', { soft: true, max: 3 })) return; const j = jitter(0.12); swell('noise', [5200 * j, 3800 * j], 0.3, 0.03, { peak: 0.2, q: 0.9 }); },
  // and bursting: a dry soft pop
  gloamPuff() { if (!ready() || !gap('gloamPuff', 70)) return; if (sample('gloam-puff', { max: 5 })) return; const j = jitter(0.12); noise(1500 * j, 0.9, 0.11, 0.12, 'bandpass', 0, 600 * j); tone('sine', 210 * j, 90, 0.09, 0.09); },
  // climbing over you, its eyespots lighting: a rising shimmer that stops dead as its wings fold, w s later
  gloamRise(w = 1) {
    if (!ready() || !gap('gloamRise', 200)) return; const j = jitter(0.03), before = taken; if (sample('gloam-rise', { urgent: true, steady: true, secs: w })) return;
    under(before, () => { const wing = tremolo(now(), now() + w, 26, 0.75); wing.out.connect(sfxBus); swell('triangle', [330 * j, 520 * j, 880 * j], w, 0.06, { peak: 0.92, out: wing.out }); swell('noise', [900 * j, 1900 * j, 3600 * j], w, 0.05, { peak: 0.92, q: 1.2, out: wing.out }); });
  },
  // its aim is taken: a small glassy tick, the moment to go
  gloamLock() { if (!ready() || !gap('gloamLock', 100)) return; tone('sine', 1760, 1740, 0.09, 0.05); tone('sine', 2637, 2620, 0.06, 0.02, 0.01); },
  // folded, falling: air tearing past for secs, loudest as it lands
  gloamDive(secs = 0.2) {
    if (!ready() || !gap('gloamDive', 100)) return; const j = jitter(0.06), before = taken; if (sample('gloam-dive', { urgent: true, peakAt: now() + secs })) return;
    under(before, () => swell('noise', [700 * j, 2400 * j, 5200 * j], secs + 0.03, 0.2, { peak: 0.92, q: 0.8 }));
  },
  // the whole of it hitting the ground: a deep soft thud and a burst of dust
  gloamLand() {
    if (!ready() || !gap('gloamLand', 100)) return; const j = jitter(0.07), before = taken; if (sample('gloam-land', { urgent: true })) return;
    under(before, () => { tone('sine', 125 * j, 42, 0.32, 0.24); tone('triangle', 260 * j, 95 * j, 0.14, 0.13); noise(1900 * j, 0.8, 0.09, 0.14, 'bandpass', 0, 700 * j); swell('noise', [3400 * j, 1500 * j], 0.45, 0.07, { delay: 0.02, peak: 0.06, q: 0.7 }); });
  },
  // the clap, its loudest sound: two great wings meeting, and the gust off them
  gloamClap() {
    if (!ready() || !gap('gloamClap', 150)) return; const j = jitter(0.05), before = taken; if (sample('gloam-clap', { urgent: true })) return;
    under(before, () => { noise(1500 * j, 0.8, 0.05, 0.3, 'bandpass', 0, 700 * j); tone('sine', 170 * j, 52, 0.22, 0.22); swell('noise', [2600 * j, 1200 * j, 500 * j], 0.5, 0.15, { delay: 0.02, peak: 0.1, q: 0.7 }); });
  },
  // its wings tearing along their edges
  gloamRip() { if (!ready() || !gap('gloamRip', 300)) return; if (sample('gloam-rip', { urgent: true })) return; const j = jitter(0.08), tear = tremolo(now(), now() + 0.6, 42, 0.9); tear.out.connect(sfxBus); swell('noise', [2200 * j, 4800 * j, 3000 * j], 0.6, 0.12, { peak: 0.3, q: 1.1, out: tear.out }); },
  // a dry scrabble: legs and wings on moss (k: how loud)
  gloamTwitch(k = 1) { if (!ready() || !gap('gloamTwitch', 150)) return; quieter(k, () => { if (sample('gloam-twitch', { soft: true, yields: true })) return; const j = jitter(0.1), wing = tremolo(now(), now() + 0.3, 24, 0.9); wing.out.connect(sfxBus); swell('noise', [1400 * j, 2600 * j, 1800 * j], 0.28, 0.07, { peak: 0.3, q: 1.3, out: wing.out }); }); },
  // hit: a small chirp and a puff off its fur
  gloamHurt() {
    if (!ready() || !gap('gloamHurt', 90)) return; const j = jitter(0.1), before = taken; if (sample('gloam-hurt', { soft: true, max: 1 })) return;
    under(before, () => { tone('triangle', 1500 * j, 980 * j, 0.09, 0.07); noise(2400 * j, 1.2, 0.05, 0.06, 'bandpass'); });
  },
  // beaten, it heals (played in place of boom): a soft chord opening as the violet drains out of it
  gloamHeal() {
    if (!ready() || !gap('gloamHeal', 500)) return; const f = 293.7 * jitter(0.01), before = taken; if (sample('gloam-heal')) return;
    under(before, () => { swell('noise', [1200, 2600, 4200], 2, 0.025, { peak: 0.5, q: 1.3 }); [1, 1.5, 2, 3].forEach((m, i) => swell('sine', [f * m * 0.98, f * m], 2.4 - i * 0.25, 0.05 - i * 0.008, { delay: 0.1 + i * 0.22, peak: 0.35 })); });
  },
  // the Lampback (elites.js): a low, heavy leaf-scaled gardener, afraid rather than angry, on soft moss and earth. Its takes are real
  // squeaks, snorts, purrs, dry leaves, earth, wood and whips (pack elite-lampback); its voice, telegraphs and big hits keep these
  // synthesized sounds as a light top (under), the rest play recorded alone.
  // its voice: fear is a huff and a startled chitter, panic a shrill squeal falling away, well a soft purring trill
  lampCall(mood) {
    if (!ready() || !gap('lampCall', 300)) return;
    const before = taken;
    if (mood === 'well') { if (sample('lamp-well')) return; } else if (mood === 'panic') { if (sample('lamp-panic', { urgent: true })) return; } else if (sample('lamp-call')) return;
    const j = jitter(0.05);
    under(before, () => { if (mood === 'well') {
      const purr = tremolo(now(), now() + 0.95, 24, 0.6); purr.out.connect(sfxBus);
      swell('triangle', [440 * j, 470 * j, 430 * j], 0.9, 0.05, { delay: 0.12, peak: 0.3, out: purr.out }); swell('noise', [900 * j, 1200 * j], 0.9, 0.04, { delay: 0.12, peak: 0.3, q: 2, out: purr.out });
      tone('sine', 1180 * j, 1480 * j, 0.09, 0.03); tone('sine', 1320 * j, 1560 * j, 0.08, 0.025, 0.07);
    } else if (mood === 'panic') {
      swell('sawtooth', [1500 * j, 2300 * j, 1900 * j, 1200 * j], 0.6, 0.05, { peak: 0.2 }); swell('sine', [3000 * j, 4500 * j, 3700 * j], 0.55, 0.03, { peak: 0.2 });
      noise(2600 * j, 2, 0.5, 0.04, 'bandpass', 0, 1500 * j);
    } else {
      noise(1400 * j, 1.2, 0.09, 0.08, 'bandpass', 0, 700 * j);                                 // the huff
      for (let i = 0; i < 4; i++) tone('square', (2100 + i * 180) * j, (2600 + i * 120) * j, 0.035, 0.022, 0.08 + i * 0.05);   // the chitter
    } });
  },
  // a heavy clawed foot in leaf litter (k: how hard; it walks at about 0.3): a dry crunch over a dull thud and a claw tick
  lampStep(k = 1) {
    if (!ready() || !gap('lampStep', 90)) return; const j = jitter(0.12);
    quieter(Math.max(0.05, Math.min(1.2, k)), () => {
      if (sample('lamp-step', MOVING)) return;
      tone('sine', 130 * j, 60, 0.12, 0.14); tone('triangle', 320 * j, 170 * j, 0.07, 0.08);
      swell('noise', [3200 * j, 1800 * j], 0.14, 0.08, { peak: 0.1, q: 0.7 }); noise(5200 * j, 3, 0.012, 0.04, 'bandpass', 0.01);
    });
  },
  // its leaf scales bristling up: a fast dry rattle of leaves
  lampRattle() {
    if (!ready() || !gap('lampRattle', 250)) return; if (sample('lamp-rattle')) return; const j = jitter(0.08);
    for (let i = 0; i < 6; i++) swell('noise', [3500 * j, 5200 * j, 3000 * j], 0.08, 0.06 - i * 0.006, { delay: i * 0.065, peak: 0.2, q: 1.4 });
    patter(6, 0.02, 0.4, 0.03);
  },
  // rearing up before the slam: a sharp breath in through the nose and the body creaking up
  lampRear() {
    if (!ready() || !gap('lampRear', 200)) return; const j = jitter(0.06), before = taken;
    if (sample('lamp-rear', { urgent: true })) return;
    under(before, () => {
      swell('noise', [700 * j, 1600 * j, 2800 * j], 0.4, 0.09, { peak: 0.85, q: 1.4 });
      const creak = tremolo(now() + 0.35, now() + 0.62, 30, 0.7); creak.out.connect(sfxBus);
      swell('triangle', [260 * j, 420 * j], 0.27, 0.06, { delay: 0.35, peak: 0.4, out: creak.out });
    });
  },
  // the whole front body slamming into the earth, the kit's biggest hit: a deep thud with a woody middle, leaves crushed, earth spraying back down
  lampSlam() {
    if (!ready() || !gap('lampSlam', 200)) return; const j = jitter(0.07), before = taken;
    if (sample('lamp-slam', { urgent: true })) return;
    under(before, () => {
      noise(1700 * j, 1, 0.04, 0.15, 'bandpass'); tone('sine', 105 * j, 36, 0.5, 0.24); tone('triangle', 240 * j, 90 * j, 0.2, 0.16);
      swell('noise', [3600 * j, 1500 * j], 0.3, 0.1, { delay: 0.01, peak: 0.05, q: 0.8 }); noise(900 * j, 0.8, 0.14, 0.12, 'lowpass', 0.02, 200);
      swell('noise', [1300 * j, 2900 * j, 900 * j], 0.55, 0.07, { delay: 0.06, peak: 0.15, q: 0.8 }); patter(7, 0.1, 0.5, 0.03);
    });
  },
  // flicking a bud off its back into the air: a woody pop
  lampLob() {
    if (!ready() || !gap('lampLob', 80)) return; if (sample('lamp-lob')) return; const j = jitter(0.1);
    tone('sine', 380 * j, 900 * j, 0.06, 0.16); tone('triangle', 620 * j, 300 * j, 0.05, 0.06, 0.01); noise(3000 * j, 2, 0.04, 0.04, 'bandpass', 0.01);
  },
  // the sick bud landing and bursting: a wet squelchy pop and a hiss
  lampBud() {
    if (!ready() || !gap('lampBud', 60)) return; if (sample('lamp-bud')) return; const j = jitter(0.12);
    tone('sine', 300 * j, 820 * j, 0.06, 0.12); noise(1300 * j, 2, 0.08, 0.1, 'bandpass', 0, 600 * j);
    noise(5600 * j, 0.9, 0.3, 0.05, 'highpass', 0.04); patter(3, 0.05, 0.15, 0.025);
  },
  // coiling its tail before the whip: a strained creak climbing over a leaf rustle, silent again exactly at secs (0.4 to 0.7)
  lampWind(secs = 0.6) {
    if (!ready() || !gap('lampWind', 200)) return; const j = jitter(0.06), d = Math.max(0.12, secs), before = taken;
    if (sample('lamp-wind', { urgent: true, steady: true, secs: d })) return;
    under(before, () => {
      const creak = tremolo(now(), now() + d + 0.02, 12, 0.75); creak.lfo.frequency.linearRampToValueAtTime(40, now() + d); creak.out.connect(sfxBus);
      swell('triangle', [210 * j, 300 * j, 520 * j], d, 0.06, { peak: 0.9, out: creak.out });
      swell('noise', [2400 * j, 4200 * j], d, 0.05, { peak: 0.85, q: 0.9 });
    });
  },
  // the tail whip: a fast whoosh into a hard crack and smack, leaves flying
  lampWhip() {
    if (!ready() || !gap('lampWhip', 100)) return; const j = jitter(0.07), hit = 0.11, before = taken;
    if (sample('lamp-whip', { urgent: true, peakAt: now() + hit })) return;
    under(before, () => {
      swell('noise', [700 * j, 2600 * j, 5200 * j], hit, 0.16, { peak: 0.95, q: 0.9 });
      noise(4800 * j, 0.8, 0.03, 0.22, 'highpass', hit); tone('triangle', 2400 * j, 700 * j, 0.03, 0.08, hit);
      noise(1600 * j, 1.4, 0.05, 0.2, 'bandpass', hit + 0.004); tone('sine', 170 * j, 70, 0.12, 0.14, hit);
      patter(5, hit + 0.02, 0.2, 0.03);
    });
  },
  // rolling as a ball for secs (0.8 to 1.6): a woody rumble and leaves crunching under it, silent again exactly at secs
  lampRoll(secs = 1.2) {
    if (!ready() || !gap('lampRoll', 300)) return; const j = jitter(0.05), d = Math.max(0.3, secs), before = taken;
    if (sample('lamp-roll', { urgent: true, steady: true, secs: d })) return;
    under(before, () => {
      const turn = tremolo(now(), now() + d + 0.02, 7, 0.5); turn.out.connect(sfxBus);
      swell('noise', [500 * j, 700 * j, 450 * j], d, 0.16, { peak: 0.3, q: 0.8, out: turn.out }); swell('triangle', [95 * j, 110 * j, 90 * j], d, 0.08, { peak: 0.3, out: turn.out });
      swell('noise', [3000 * j, 3800 * j, 2800 * j], d, 0.05, { peak: 0.4, q: 1.2 }); patter(Math.round(d * 8), 0.05, d - 0.1, 0.025);
    });
  },
  // the rolling ball hitting something and bouncing: a thump
  lampBump() {
    if (!ready() || !gap('lampBump', 120)) return; if (sample('lamp-bump')) return; const j = jitter(0.08);
    tone('sine', 150 * j, 60, 0.16, 0.18); tone('triangle', 420 * j, 200 * j, 0.06, 0.1); noise(2400 * j, 1.2, 0.05, 0.08, 'bandpass'); patter(3, 0.02, 0.12, 0.03);
  },
  // falling over onto its side after the roll: a thud and its scales rattling after
  lampTip() {
    if (!ready() || !gap('lampTip', 200)) return; const j = jitter(0.07), before = taken;
    if (sample('lamp-tip')) return;
    under(before, () => {
      tone('sine', 120 * j, 45, 0.3, 0.18); tone('triangle', 300 * j, 120 * j, 0.12, 0.1); noise(1500 * j, 1, 0.05, 0.1, 'bandpass');
      for (let i = 0; i < 4; i++) swell('noise', [3400 * j, 4800 * j], 0.08, 0.05 - i * 0.008, { delay: 0.08 + i * 0.07, peak: 0.2, q: 1.4 });
    });
  },
  // stuck on its side: little scrabbling claw kicks at the dirt
  lampKick() {
    if (!ready() || !gap('lampKick', 120)) return; if (sample('lamp-kick')) return; const j = jitter(0.15);
    for (let i = 0; i < 3; i++) noise((2600 + i * 400) * j, 2.5, 0.04, 0.05, 'bandpass', i * 0.08, (4200 + i * 300) * j);
  },
  // one of its buds bursting open and letting out glowing motes: a soft pod pop and a glassy sparkle rising
  lampOpen() {
    if (!ready() || !gap('lampOpen', 120)) return; const j = jitter(0.04), before = taken;
    if (sample('lamp-open')) return;
    under(before, () => { tone('sine', 330 * j, 700 * j, 0.05, 0.1); noise(2200 * j, 2, 0.04, 0.05, 'bandpass'); });
    [1568, 2093, 2637, 3136].forEach((f, i) => { tone('sine', f * j, f * j, 0.5, 0.024, 0.04 + i * 0.05); tone('sine', f * 2.76 * j, f * 2.75 * j, 0.2, 0.006, 0.04 + i * 0.05); });   // the motes: always in full
  },
  // one of its attacks catches the jelly: a short sharp sting, always in full (at most one recorded per 0.9 s)
  lampHurt() {
    if (!ready() || !gap('lampHurt', 80)) return; if (gap('lampSting', 900)) if (sample('lamp-hurt', { soft: true, max: 1 })) return;
    const j = jitter(0.09);
    noise(3000 * j, 1.4, 0.05, 0.16, 'bandpass', 0, 900 * j); tone('sine', 380 * j, 140 * j, 0.1, 0.15);
    for (const f of [622, 659]) swell('sawtooth', [f * j, f * 0.8 * j], 0.16, 0.03, { delay: 0.015, peak: 0.12 });   // a semitone apart: the sting
  },
  // beaten, it heals (played in place of boom): a long relieved breath out, a purr, and warm tones opening upward
  lampHeal() {
    if (!ready() || !gap('lampHeal', 500)) return; const j = jitter(0.015), f = 165 * j, before = taken;
    if (sample('lamp-heal')) return;
    under(before, () => {
      swell('noise', [1400, 900, 500], 1, 0.05, { peak: 0.2, q: 1 });
      for (const [m, v, d] of [[1, 0.08, 1.8], [2, 0.08, 1.8], [3, 0.035, 1.3]]) tone('sine', f * m, f * m * 0.999, d, v, 0.3);
      [4, 5, 6, 8].forEach((m, i) => swell('triangle', [f * m * 0.99, f * m], 2.6 - i * 0.2, 0.04 - i * 0.006, { delay: 0.5 + i * 0.2, peak: 0.3 }));
    });
  },
  // planting a seedling bough in soft earth: a soft dig and a gentle chime
  lampPlant() {
    if (!ready() || !gap('lampPlant', 200)) return; const j = jitter(0.05), before = taken;
    if (sample('lamp-plant')) return;
    under(before, () => { swell('noise', [1200 * j, 2600 * j, 900 * j], 0.2, 0.08, { peak: 0.2, q: 0.9 }); tone('sine', 180 * j, 90, 0.1, 0.08); });
    for (const [n, d] of [[1047, 0.18], [1568, 0.3]]) tone('sine', n * j, n * j, 0.7, 0.022, d);
  },
  // the Loomwalker (elites.js): a stilt-legged harvestman on the jungle's third high ground, dark glossy chitin, thin hard leg tips, silk
  // threads on the ground. Dry, hard and bright: its takes are real bug chitters, shells clacking, wire-brush scrapes, bow strings, a
  // fishing reel, a glass hum, earth and leaves (pack elite-loomwalker); its voice, telegraphs and big hits keep these synthesized
  // sounds as a light top (under), the rest play recorded alone.
  // its voice: alarm a dry burst of chittering clicks, rage a harsh stridulating rasp, well a soft glassy trilling hum
  loomCall(mood) {
    if (!ready() || !gap('loomCall', 300)) return;
    const before = taken;
    if (mood === 'well') { if (sample('loom-well')) return; } else if (mood === 'rage') { if (sample('loom-rage', { urgent: true })) return; } else if (sample('loom-call')) return;
    const j = jitter(0.05);
    under(before, () => { if (mood === 'well') {
      const trill = tremolo(now(), now() + 0.8, 9, 0.4); trill.out.connect(sfxBus);
      for (const [f, v] of [[1046, 0.03], [1052, 0.02], [2093, 0.008]]) swell('sine', [f * j, f * 1.02 * j, f * j], 0.8, v, { peak: 0.3, out: trill.out });
    } else if (mood === 'rage') {
      const rasp = tremolo(now(), now() + 0.7, 38, 0.8); rasp.out.connect(sfxBus);
      swell('sawtooth', [900 * j, 1400 * j, 1100 * j], 0.7, 0.04, { peak: 0.2, out: rasp.out }); swell('noise', [3800 * j, 5200 * j, 4200 * j], 0.7, 0.08, { peak: 0.2, q: 1.2, out: rasp.out });
    } else {
      for (let i = 0; i < 6; i++) noise((3800 + (i % 3) * 600) * j, 4, 0.012, 0.06, 'bandpass', i * 0.04);   // the clicks
      for (let i = 0; i < 3; i++) tone('square', (2400 + i * 260) * j, (2900 + i * 200) * j, 0.03, 0.018, 0.03 + i * 0.07);   // the chitter
    } });
  },
  // one thin hard leg tip planting in leaf litter (k: how hard; it walks at about 0.3): a tick of chitin and a small dry crunch
  loomStep(k = 1) {
    if (!ready() || !gap('loomStep', 60)) return; const j = jitter(0.15);
    quieter(Math.max(0.05, Math.min(1.2, k)), () => {
      if (sample('loom-step', MOVING)) return;
      noise(4200 * j, 5, 0.01, 0.07, 'bandpass'); tone('triangle', 1400 * j, 700 * j, 0.025, 0.04);
      swell('noise', [3400 * j, 2200 * j], 0.07, 0.05, { peak: 0.1, q: 0.8 });
    });
  },
  // a feeler leg tip tapping the ground: a tiny click
  loomTap() {
    if (!ready() || !gap('loomTap', 80)) return; if (sample('loom-tap')) return; const j = jitter(0.12);
    noise(5200 * j, 6, 0.008, 0.05, 'bandpass'); tone('triangle', 2200 * j, 1500 * j, 0.015, 0.025);
  },
  // bobbing to defend itself: a fast buzzy rattle of legs and chitin, about 0.5 s
  loomBob() {
    if (!ready() || !gap('loomBob', 250)) return; if (sample('loom-bob')) return; const j = jitter(0.08);
    const buzz = tremolo(now(), now() + 0.5, 26, 0.85); buzz.out.connect(sfxBus);
    swell('noise', [3000 * j, 4200 * j, 2800 * j], 0.5, 0.07, { peak: 0.2, q: 1.3, out: buzz.out });
    for (let i = 0; i < 5; i++) noise(4800 * j, 5, 0.01, 0.04, 'bandpass', 0.04 + i * 0.085);
  },
  // rearing up before the Spear: a sharp breath in and the joints creaking up
  loomRear() {
    if (!ready() || !gap('loomRear', 200)) return; const j = jitter(0.06), before = taken;
    if (sample('loom-rear', { urgent: true })) return;
    under(before, () => {
      swell('noise', [900 * j, 2000 * j, 3400 * j], 0.4, 0.08, { peak: 0.85, q: 1.4 });
      const creak = tremolo(now() + 0.3, now() + 0.62, 34, 0.7); creak.out.connect(sfxBus);
      swell('triangle', [420 * j, 640 * j], 0.32, 0.05, { delay: 0.3, peak: 0.4, out: creak.out });
    });
  },
  // two leg tips stabbing deep into the earth, the kit's sharpest hit: a hard double thunk and the earth cracking
  loomSpear() {
    if (!ready() || !gap('loomSpear', 200)) return; const j = jitter(0.07), before = taken;
    if (sample('loom-spear', { urgent: true })) return;
    under(before, () => [0, 0.075].forEach((d, i) => {
      const k = i ? 0.85 : 1;
      noise(2600 * j, 1.4, 0.03, 0.16 * k, 'bandpass', d); tone('sine', 150 * j, 55, 0.22, 0.2 * k, d); tone('triangle', 520 * j, 210 * j, 0.06, 0.1 * k, d);
      swell('noise', [3200 * j, 1600 * j], 0.2, 0.06 * k, { delay: d + 0.01, peak: 0.05, q: 0.8 });
      if (i) patter(5, d + 0.03, 0.3, 0.03);
    }));
  },
  // straining to pull a stuck leg out of the earth: a creak and a wet suck
  loomTug() {
    if (!ready() || !gap('loomTug', 200)) return; if (sample('loom-tug')) return; const j = jitter(0.08);
    const creak = tremolo(now(), now() + 0.5, 22, 0.7); creak.out.connect(sfxBus);
    swell('triangle', [300 * j, 380 * j, 340 * j], 0.5, 0.05, { peak: 0.6, out: creak.out });
    noise(1100 * j, 2, 0.25, 0.06, 'bandpass', 0.12, 600 * j);
  },
  // a leg popping free of the earth: an earthy pop
  loomFree() {
    if (!ready() || !gap('loomFree', 120)) return; if (sample('loom-free')) return; const j = jitter(0.1);
    tone('sine', 260 * j, 720 * j, 0.06, 0.14); noise(2200 * j, 1.5, 0.05, 0.06, 'bandpass', 0.01); patter(3, 0.04, 0.15, 0.025);
  },
  // palps snapping shut: a sharp chitin clack
  loomSnap() {
    if (!ready() || !gap('loomSnap', 80)) return; if (sample('loom-snap', { urgent: true })) return; const j = jitter(0.08);
    [0, 0.018].forEach((d) => { noise(3600 * j, 3, 0.015, 0.14, 'bandpass', d); tone('triangle', 1800 * j, 900 * j, 0.03, 0.07, d); });
  },
  // a thread hooked and drawn taut: a stretching string creaking upward
  loomPluck() {
    if (!ready() || !gap('loomPluck', 200)) return; if (sample('loom-pluck')) return; const j = jitter(0.06);
    const creak = tremolo(now(), now() + 0.7, 16, 0.6); creak.lfo.frequency.linearRampToValueAtTime(40, now() + 0.7); creak.out.connect(sfxBus);
    swell('sawtooth', [380 * j, 560 * j, 900 * j], 0.7, 0.03, { peak: 0.9, out: creak.out });
  },
  // the taut thread let go, whipping up into a wall: a deep string twang and a whip crack
  loomTwang() {
    if (!ready() || !gap('loomTwang', 150)) return; const j = jitter(0.06), before = taken;
    if (sample('loom-twang', { urgent: true })) return;
    under(before, () => {
      for (const [f, v] of [[110, 0.14], [220, 0.08], [330, 0.04]]) tone('triangle', f * 1.06 * j, f * j, 0.5, v);
      noise(4600 * j, 0.8, 0.03, 0.2, 'highpass', 0.03); tone('triangle', 2400 * j, 800 * j, 0.03, 0.07, 0.03);
      swell('noise', [1800 * j, 5000 * j], 0.12, 0.08, { delay: 0.02, peak: 0.3, q: 0.9 });
    });
  },
  // a thread tapped in its Tune (i: which, low to high): a clear plucked string, each a step up from the one before
  loomNote(i = 0) {
    if (!ready() || !gap('loomNote', 60)) return; const f = 220 * [1, 1.189, 1.335, 1.498, 1.782][i];
    tone('triangle', f * 1.01, f, 0.5, 0.13); tone('sine', f * 2, f * 2, 0.32, 0.05); tone('sawtooth', f * 3, f * 2.98, 0.07, 0.02); noise(4200, 3, 0.012, 0.05, 'bandpass');
  },
  // its threads drawn taut for secs: silk reeling in, silent again exactly at secs
  loomClimb(secs = 1.2) {
    if (!ready() || !gap('loomClimb', 300)) return; const j = jitter(0.05), d = Math.max(0.2, secs), before = taken;
    if (sample('loom-climb', { steady: true, secs: d })) return;
    const reel = tremolo(now(), now() + d + 0.02, 30, 0.6); reel.out.connect(sfxBus);
    under(before, () => {
      swell('noise', [3200 * j, 4600 * j], d, 0.06, { peak: 0.5, q: 2, out: reel.out });
      swell('triangle', [700 * j, 900 * j], d, 0.025, { peak: 0.5, out: reel.out });
    });
  },
  // a front leg coming down: a short whoosh dropping
  loomDrop() {
    if (!ready() || !gap('loomDrop', 200)) return; if (sample('loom-drop')) return; const j = jitter(0.06);
    swell('noise', [2800 * j, 1600 * j, 900 * j], 0.32, 0.08, { peak: 0.6, q: 1 });
  },
  // all its threads let go at once: a heavy thud, chitin rattling and the earth spraying
  loomLand() {
    if (!ready() || !gap('loomLand', 200)) return; const j = jitter(0.07), before = taken;
    if (sample('loom-land', { urgent: true })) return;
    under(before, () => {
      noise(1700 * j, 1, 0.04, 0.15, 'bandpass'); tone('sine', 115 * j, 40, 0.45, 0.22); tone('triangle', 300 * j, 110 * j, 0.18, 0.14);
      for (let i = 0; i < 3; i++) noise(4200 * j, 4, 0.012, 0.06 - i * 0.012, 'bandpass', 0.01 + i * 0.06);
      swell('noise', [1300 * j, 2900 * j, 900 * j], 0.5, 0.07, { delay: 0.05, peak: 0.15, q: 0.8 }); patter(6, 0.1, 0.45, 0.03);
    });
  },
  // its attack catches the jelly: a short bright sting, always in full (at most one recorded per 0.9 s)
  loomHurt() {
    if (!ready() || !gap('loomHurt', 80)) return; if (gap('loomSting', 900)) if (sample('loom-hurt', { urgent: true, max: 1 })) return;
    const j = jitter(0.09);
    noise(3600 * j, 1.4, 0.04, 0.15, 'bandpass', 0, 1200 * j); tone('sine', 420 * j, 160 * j, 0.08, 0.13);
    for (const f of [740, 784]) swell('sawtooth', [f * j, f * 0.8 * j], 0.14, 0.028, { delay: 0.012, peak: 0.12 });   // a semitone apart: the sting
  },
  // spinning thread while healed: a soft silky hiss
  loomSpin() {
    if (!ready() || !gap('loomSpin', 400)) return; if (sample('loom-spin')) return; const j = jitter(0.05);
    swell('noise', [5200 * j, 6400 * j, 5600 * j], 0.9, 0.025, { peak: 0.35, q: 1.5 });
  },
  // beaten, it heals (played in place of boom): a soft silk hiss under glassy tones opening upward
  loomHeal() {
    if (!ready() || !gap('loomHeal', 500)) return; const j = jitter(0.015), f = 196 * j;
    swell('noise', [3000, 1800, 900], 1.2, 0.03, { peak: 0.2, q: 1 });
    for (const [m, v, d] of [[1, 0.07, 1.8], [2, 0.06, 1.8], [3, 0.03, 1.4]]) tone('sine', f * m, f * m * 0.999, d, v, 0.25);
    [4, 5, 6, 8].forEach((m, i) => swell('triangle', [f * m * 0.99, f * m], 2.4 - i * 0.2, 0.035 - i * 0.005, { delay: 0.45 + i * 0.2, peak: 0.3 }));
  },
  // the Shellwarden (elites.js): a big land-walking octopus on a moonlit salt shore, a hoarder of shells. Wet skin, suckers and breath
  // against big hollow shells and salt crust breaking. Her takes are a real conch, breaths blown and drawn, plungers, wet cloth and
  // fish slapped down, leather, seashells, ice for the salt crust and pouring sand (pack elite-shellwarden); her voice, telegraphs and
  // big hits keep these synthesized sounds as a light top (under), the rest play recorded alone.
  // her voice: wake is a wet, deep, hollow breath blown through a big shell, angry the same torn open, well soft, low and contented
  shellCall(mood) {
    if (!ready() || !gap('shellCall', 300)) return;
    const before = taken;
    if (mood === 'well') { if (sample('shell-well')) return; } else if (mood === 'angry') { if (sample('shell-angry', { urgent: true })) return; } else if (sample('shell-call')) return;
    const j = jitter(0.05);
    under(before, () => { if (mood === 'well') {
      swell('triangle', [233 * j, 247 * j, 220 * j], 0.95, 0.045, { peak: 0.3 }); swell('sine', [466 * j, 494 * j, 440 * j], 0.9, 0.03, { peak: 0.35 });
      swell('noise', [700 * j, 860 * j, 620 * j], 0.95, 0.03, { peak: 0.4, q: 4 });
    } else if (mood === 'angry') {
      const torn = tremolo(now(), now() + 0.87, 27, 0.75); torn.lfo.frequency.linearRampToValueAtTime(38, now() + 0.8); torn.out.connect(sfxBus);
      swell('sawtooth', [330 * j, 495 * j, 392 * j], 0.85, 0.07, { peak: 0.2, out: torn.out }); swell('noise', [1300 * j, 2400 * j, 1100 * j], 0.85, 0.17, { peak: 0.15, q: 1.4 });
    } else {
      const wet = tremolo(now(), now() + 1.12, 6, 0.35); wet.lfo.frequency.linearRampToValueAtTime(10, now() + 1); wet.out.connect(sfxBus);
      for (const [m, v] of [[1, 0.055], [2, 0.03], [3, 0.018]]) swell('triangle', [238 * m * j, 284 * m * j, 257 * m * j], 1.1, v, { peak: 0.35, out: wet.out });
      swell('noise', [540 * j, 760 * j, 600 * j], 1.1, 0.12, { peak: 0.35, q: 5, out: wet.out }); swell('noise', [1500 * j, 2100 * j, 1300 * j], 1, 0.03, { peak: 0.4, q: 2 });
    } });
  },
  // a hit on her: a short wet flinch, the breath knocked out
  shellHurt() {
    if (!ready() || !gap('shellHurt', 80)) return; const j = jitter(0.09), before = taken;
    if (sample('shell-hurt', { soft: true, max: 1 })) return;
    under(before, () => { noise(1300 * j, 1.6, 0.08, 0.1, 'bandpass', 0, 600 * j); tone('sine', 340 * j, 170, 0.09, 0.08); noise(2600 * j, 0.9, 0.13, 0.05, 'bandpass', 0.02, 1500 * j); });
  },
  // a sucker or two planting and peeling (k: how hard): a very quiet wet pop, played often
  shellStep(k = 1) {
    if (!ready() || !gap('shellStep', 60)) return; const j = jitter(0.15);
    quieter(Math.max(0.05, Math.min(1.2, k)), () => {
      if (sample('shell-step', MOVING)) return;
      tone('sine', 380 * j, 620 * j, 0.03, 0.045); noise(1500 * j, 2, 0.04, 0.03, 'bandpass', 0, 800 * j); tone('sine', 520 * j, 900 * j, 0.025, 0.03, 0.065);
    });
  },
  // the wind-up of her slam: eight arms go up, skin sliding, suckers peeling one after another, a breath drawn in (about 0.8 s)
  shellRear() {
    if (!ready() || !gap('shellRear', 200)) return; const j = jitter(0.05), before = taken;
    if (sample('shell-rear', { urgent: true })) return;
    under(before, () => {
      swell('noise', [700 * j, 1200 * j, 2300 * j], 0.82, 0.12, { peak: 0.85, q: 1.4 }); swell('noise', [500 * j, 740 * j, 980 * j], 0.8, 0.1, { peak: 0.7, q: 4 });
      [0.04, 0.17, 0.28, 0.38, 0.47, 0.55, 0.62, 0.69].forEach((t, i) => tone('sine', (420 + i * 35) * j, (760 + i * 60) * j, 0.035, 0.08, t));
    });
  },
  // one heavy wet arm slapped flat on salt (k: how hard): the crack of the crust, a thud, a slap. Eight or more come within 1.5 s, so it is short
  shellSlam(k = 1) {
    if (!ready() || !gap('shellSlam', 50)) return; const j = jitter(0.12), before = taken;
    quieter(Math.max(0.05, Math.min(1.2, k)), () => {
      if (sample('shell-slam', { urgent: true, max: 4 })) return;
      under(before, () => { noise(1500 * j, 1, 0.09, 0.3, 'bandpass', 0, 620 * j); tone('sine', 170 * j, 62, 0.16, 0.2); noise(4300 * j, 1.8, 0.05, 0.16, 'bandpass', 0.004); patter(2, 0.03, 0.14, 0.04); });
    });
  },
  // the ripple a slap sends out: a low roll of salt and shallow water, going away
  shellRipple() {
    if (!ready() || !gap('shellRipple', 120)) return; const j = jitter(0.12), before = taken;
    if (sample('shell-ripple', { rate: j, soft: true, max: 3 })) return;
    under(before, () => { swell('noise', [1300 * j, 900 * j, 520 * j], 0.55, 0.1, { peak: 0.2, q: 0.9 }); swell('noise', [3600 * j, 3000 * j, 2200 * j], 0.45, 0.035, { peak: 0.25, q: 1.4 }); });
  },
  // an arm whipping a big shell away: a whoosh with weight
  shellThrow() {
    if (!ready() || !gap('shellThrow', 120)) return; const j = jitter(0.07), before = taken;
    if (sample('shell-throw', { urgent: true })) return;
    under(before, () => {
      swell('noise', [420 * j, 1500 * j, 700 * j], 0.4, 0.28, { peak: 0.35, q: 1.1 }); swell('noise', [620 * j, 940 * j, 560 * j], 0.42, 0.12, { peak: 0.4, q: 6 });   // the air over its mouth
      tone('sine', 210 * j, 90, 0.2, 0.1, 0.06);
    });
  },
  // a big hollow shell cracking down on salt and rocks
  shellLand() {
    if (!ready() || !gap('shellLand', 100)) return; const j = jitter(0.07), before = taken;
    if (sample('shell-land', { urgent: true })) return;
    under(before, () => {
      noise(3600 * j, 1.2, 0.06, 0.18, 'bandpass'); tone('sine', 180 * j, 60, 0.22, 0.2);
      for (const [f, v] of [[520, 0.09], [890, 0.05], [1500, 0.03]]) { tone('triangle', f * j, f * 0.97 * j, 0.16, v); tone('triangle', f * 1.12 * j, f * 1.1 * j, 0.09, v * 0.35, 0.14); }   // the hollow of it, and its bounce
      noise(1300 * j, 0.8, 0.2, 0.1, 'bandpass', 0.01, 700 * j); patter(5, 0.05, 0.35, 0.035);
    });
  },
  // an arm smacking on to the shell and gripping: suckers taking hold
  shellGrab() {
    if (!ready() || !gap('shellGrab', 100)) return; if (sample('shell-grab')) return; const j = jitter(0.08);
    noise(1400 * j, 1.2, 0.07, 0.19, 'bandpass', 0, 700 * j); tone('triangle', 640 * j, 610 * j, 0.09, 0.075); for (let i = 0; i < 4; i++) tone('sine', (520 + i * 60) * j, (300 + i * 30) * j, 0.028, 0.05 - i * 0.006, 0.05 + i * 0.032);
  },
  // the shell scraped back fast over the salt, rising all the way, gone at secs
  shellDrag(secs = 0.4) {
    if (!ready() || !gap('shellDrag', 150)) return; const j = jitter(0.05), d = Math.max(0.15, secs), before = taken;
    if (sample('shell-drag', { urgent: true, steady: true, secs: d })) return;
    under(before, () => {
      const grit = tremolo(now(), now() + d + 0.02, 47, 0.45); grit.out.connect(sfxBus);
      swell('noise', [900 * j, 1700 * j, 3300 * j], d, 0.17, { peak: 0.85, q: 1.1, out: grit.out }); swell('noise', [600 * j, 860 * j, 1250 * j], d, 0.1, { peak: 0.85, q: 6 });
    });
  },
  // a shell put down on a heap of shells: light, hollow and pretty (her peaceful life too)
  shellClack() {
    if (!ready() || !gap('shellClack', 70)) return; if (sample('shell-clack')) return; const j = jitter(0.1);
    tone('triangle', 1080 * j, 1040 * j, 0.07, 0.05); tone('sine', 1780 * j, 1740 * j, 0.09, 0.03); noise(3400 * j, 3, 0.015, 0.05, 'bandpass'); tone('triangle', 1420 * j, 1390 * j, 0.05, 0.022, 0.06);
  },
  // she swells up and lifts an arm for skipping rope: her skin opening like a wet sail over a jet of air
  shellCloak() {
    if (!ready() || !gap('shellCloak', 200)) return; const j = jitter(0.05), before = taken;
    if (sample('shell-cloak', { urgent: true })) return;
    under(before, () => {
      noise(1000 * j, 1.2, 0.09, 0.12, 'bandpass', 0, 520 * j); swell('noise', [600 * j, 1900 * j, 1100 * j], 0.62, 0.21, { delay: 0.08, peak: 0.25, q: 0.9 });
      const sail = tremolo(now(), now() + 0.72, 15, 0.5); sail.out.connect(sfxBus); swell('noise', [420 * j, 760 * j, 480 * j], 0.55, 0.14, { delay: 0.12, peak: 0.3, q: 1.2, out: sail.out });
      tone('sine', 120 * j, 240 * j, 0.25, 0.1, 0.06);
    });
  },
  // a whole arm flat down on the salt, the biggest hit she has: weight, a wide wet slap, the salt breaking up, the rest of it coming down after
  shellDrop() {
    if (!ready() || !gap('shellDrop', 200)) return; const j = jitter(0.05), before = taken;
    if (sample('shell-drop', { urgent: true })) return;
    under(before, () => {
      tone('sine', 150 * j, 36, 0.55, 0.28); tone('triangle', 290 * j, 85 * j, 0.22, 0.14); noise(1100 * j, 0.7, 0.2, 0.24, 'bandpass', 0, 460 * j); noise(4200 * j, 1.2, 0.1, 0.14, 'bandpass', 0.003);
      for (const t of [0.1, 0.17, 0.26]) { noise(1600 * j, 1.2, 0.07, 0.08, 'bandpass', t, 700 * j); noise(5000 * j, 2, 0.03, 0.05, 'bandpass', t + 0.01); }
      swell('noise', [3000 * j, 1700 * j], 0.6, 0.06, { delay: 0.05, peak: 0.1, q: 0.8 }); patter(6, 0.1, 0.6, 0.04);
    });
  },
  // stuck, her opening: eight arms' suckers clamp in a run, then won't let go, a strained creak and a long wet pull (about 1.4 s)
  shellStuck() {
    if (!ready() || !gap('shellStuck', 400)) return; const j = jitter(0.05), before = taken;
    if (sample('shell-stuck', { urgent: true })) return;
    under(before, () => {
      for (let i = 0; i < 8; i++) tone('sine', (640 - i * 30) * j, (330 - i * 14) * j, 0.035, 0.07 - i * 0.004, i * 0.034);
      const creak = tremolo(now(), now() + 1.47, 13, 0.85); creak.lfo.frequency.linearRampToValueAtTime(29, now() + 1.3); creak.out.connect(sfxBus);
      swell('sawtooth', [260 * j, 330 * j, 520 * j], 1.15, 0.062, { delay: 0.28, peak: 0.75, out: creak.out }); swell('noise', [800 * j, 1100 * j, 1900 * j], 1.15, 0.14, { delay: 0.28, peak: 0.75, q: 2.2, out: creak.out });
      swell('noise', [520 * j, 640 * j, 900 * j], 1.1, 0.07, { delay: 0.3, peak: 0.7, q: 5 });
    });
  },
  // the suckers coming loose: pop, pop, pop, quicker and higher
  shellFree() {
    if (!ready() || !gap('shellFree', 200)) return; if (sample('shell-free')) return; const j = jitter(0.06);
    [0, 0.085, 0.155, 0.22, 0.275, 0.325, 0.37, 0.41].forEach((t, i) => { tone('sine', (300 + i * 40) * j, (640 + i * 85) * j, 0.04, 0.11, t); noise((1300 + i * 120) * j, 2, 0.025, 0.04, 'bandpass', t); });
  },
  // rage, under 65% Health: skin bristling, a hard rattle of shells, a torn breath
  shellRage() {
    if (!ready() || !gap('shellRage', 300)) return; const j = jitter(0.05), before = taken;
    if (sample('shell-rage', { urgent: true })) return;
    under(before, () => {
      const rattle = tremolo(now(), now() + 0.95, 17, 0.8); rattle.lfo.frequency.linearRampToValueAtTime(25, now() + 0.9); rattle.out.connect(sfxBus);
      swell('noise', [3600 * j, 4800 * j, 4000 * j], 0.92, 0.12, { peak: 0.25, q: 2.5, out: rattle.out }); for (let i = 0; i < 9; i++) tone('triangle', (1250 + (i * 7 % 5) * 170) * j, (1200 + (i * 7 % 5) * 165) * j, 0.035, 0.035, 0.03 + i * 0.09);
      swell('noise', [900 * j, 1700 * j, 800 * j], 0.9, 0.1, { peak: 0.2, q: 1.2 }); swell('sawtooth', [240 * j, 300 * j, 220 * j], 0.85, 0.03, { peak: 0.2, out: rattle.out });
    });
  },
  // beaten, the mark leaves her (played in place of boom): grains of salt running off, then a calm low breath through a shell (about 2 s)
  shellHeal() {
    if (!ready() || !gap('shellHeal', 500)) return; const j = jitter(0.015), f = 247 * j, before = taken;
    if (sample('shell-heal')) return;
    under(before, () => {
      swell('noise', [5200, 3800, 2600], 1.5, 0.04, { peak: 0.15, q: 0.9 }); patter(6, 0.05, 0.9, 0.025);
      [1, 2, 3, 4, 6].forEach((m, i) => swell(i ? 'sine' : 'triangle', [f * m * 0.98, f * m], 1.6 - i * 0.15, 0.05 - i * 0.008, { delay: 0.4 + i * 0.12, peak: 0.45 }));
      swell('noise', [620 * j, 820 * j, 640 * j], 1.3, 0.035, { delay: 0.65, peak: 0.4, q: 5 });
    });
  },
  // the Wickmother (elites.js): a giant black salamander in the dark bog, a mother and a lamplighter with flames for eggs on her back.
  // Wet and low in her voice, hot and hissing in her fire: marsh gas catching with a soft whoomp, never an explosion. Her takes are
  // real frogs, hisses, mud, slime, a gas leak, torches and glass (pack elite-wickmother); her voice, telegraphs and big hits keep
  // these synthesized sounds as a light top (under), the rest play recorded alone.
  // her voice: wake is a low wet creaking croak rising as she notices you, angry a hissing screech-croak, well a soft low warble
  wickCall(mood) {
    if (!ready() || !gap('wickCall', 300)) return;
    const before = taken;
    if (mood === 'well') { if (sample('wick-well')) return; } else if (mood === 'angry') { if (sample('wick-angry', { urgent: true })) return; } else if (sample('wick-call')) return;
    const j = jitter(0.05);
    under(before, () => { if (mood === 'well') {
      const warble = tremolo(now(), now() + 0.75, 11, 0.5); warble.out.connect(sfxBus);
      swell('triangle', [430 * j, 540 * j, 460 * j, 520 * j, 420 * j], 0.7, 0.05, { peak: 0.3, out: warble.out });
    } else if (mood === 'angry') {
      const rasp = tremolo(now(), now() + 0.8, 38, 0.75); rasp.out.connect(sfxBus);
      swell('sawtooth', [760 * j, 1050 * j, 560 * j], 0.75, 0.045, { peak: 0.12, out: rasp.out });
      swell('noise', [4200 * j, 6200 * j, 3400 * j], 0.8, 0.11, { peak: 0.1, q: 0.8 });
    } else {
      const creak = tremolo(now(), now() + 1.05, 18, 0.8); creak.lfo.frequency.linearRampToValueAtTime(30, now() + 1); creak.out.connect(sfxBus);
      swell('sawtooth', [420 * j, 470 * j, 720 * j], 1, 0.045, { peak: 0.65, out: creak.out });
      swell('noise', [900 * j, 1100 * j, 1700 * j], 1, 0.05, { peak: 0.6, q: 2.5, out: creak.out });
    } });
  },
  // a hit on her: a short wet yelp with a hiss
  wickHurt() {
    if (!ready() || !gap('wickHurt', 80)) return; const j = jitter(0.09), before = taken;
    if (sample('wick-hurt', { soft: true, max: 1 })) return;
    under(before, () => { tone('triangle', 980 * j, 520 * j, 0.12, 0.09); noise(1700 * j, 2, 0.06, 0.07, 'bandpass', 0, 900 * j); noise(5200 * j, 1, 0.16, 0.04, 'bandpass', 0.02); });
  },
  // a small wet padded foot on mud (k: how hard)
  wickStep(k = 1) {
    if (!ready() || !gap('wickStep', 60)) return; const j = jitter(0.12);
    quieter(Math.max(0.05, Math.min(1.2, k)), () => {
      if (sample('wick-step', MOVING)) return;
      tone('sine', 190 * j, 90, 0.07, 0.07); noise(1300 * j, 1.8, 0.06, 0.06, 'bandpass', 0, 700 * j); swell('noise', [2200 * j, 1300 * j], 0.09, 0.03, { delay: 0.02, peak: 0.2, q: 2 });
    });
  },
  // she starts to walk her line: a wet slither with marsh gas hissing out under it (about 1.2 s)
  wickSlick() {
    if (!ready() || !gap('wickSlick', 400)) return; const j = jitter(0.05), before = taken;
    if (sample('wick-slick', { urgent: true })) return;
    under(before, () => {
      const slither = tremolo(now(), now() + 1.22, 6, 0.55); slither.out.connect(sfxBus);
      swell('noise', [1100 * j, 1900 * j, 1300 * j, 1700 * j, 900 * j], 1.2, 0.1, { peak: 0.3, q: 1.6, out: slither.out });
      swell('noise', [4200 * j, 5600 * j, 4600 * j], 1.2, 0.05, { peak: 0.5, q: 1 });
    });
  },
  // her long tongue snapping out to a flame: a quick wet flick
  wickLick() {
    if (!ready() || !gap('wickLick', 80)) return; if (sample('wick-lick')) return; const j = jitter(0.1);
    swell('noise', [1200 * j, 3600 * j], 0.09, 0.08, { peak: 0.8, q: 1.4 }); tone('sine', 520 * j, 1150 * j, 0.04, 0.07, 0.075); noise(2400 * j, 1.8, 0.05, 0.08, 'bandpass', 0.08, 1100 * j);
  },
  // the line catches: a soft whoomp as it lights, then the flame racing away along it, gone at secs (0.6 to 0.9)
  wickRun(secs = 0.75) {
    if (!ready() || !gap('wickRun', 150)) return; const j = jitter(0.06), d = Math.max(0.3, secs), before = taken;
    if (sample('wick-run', { urgent: true, steady: true, secs: d })) return;
    under(before, () => {
      tone('sine', 170 * j, 62, 0.22, 0.17); noise(900 * j, 0.7, 0.2, 0.17, 'bandpass', 0, 420 * j);
      swell('noise', [900 * j, 1700 * j, 3400 * j], d, 0.13, { peak: 0.14, q: 0.8 }); patter(Math.round(d * 7), 0.08, d - 0.12, 0.025);
    });
  },
  // the wind-up of her breath: a gulp of air and gas drawn in (about 0.6 s)
  wickInhale() {
    if (!ready() || !gap('wickInhale', 200)) return; const j = jitter(0.05), before = taken;
    if (sample('wick-inhale', { urgent: true })) return;
    under(before, () => {
      swell('noise', [700 * j, 1500 * j, 2900 * j], 0.55, 0.1, { peak: 0.85, q: 1.5 }); swell('noise', [4600 * j, 6400 * j], 0.55, 0.04, { peak: 0.85, q: 1 });
      tone('sine', 820 * j, 420 * j, 0.08, 0.09, 0.5);
    });
  },
  // the breath of gas catching in front of her: a hard whoosh of fire
  wickBreath() {
    if (!ready() || !gap('wickBreath', 200)) return; const j = jitter(0.06), before = taken;
    if (sample('wick-breath', { urgent: true })) return;
    under(before, () => {
      noise(2600 * j, 0.8, 0.06, 0.16, 'bandpass'); tone('sine', 180 * j, 58, 0.3, 0.2);
      swell('noise', [1500 * j, 2600 * j, 800 * j], 0.65, 0.2, { peak: 0.08, q: 0.6 }); swell('noise', [5200 * j, 3600 * j], 0.5, 0.06, { peak: 0.1, q: 0.8 }); patter(5, 0.12, 0.4, 0.03);
    });
  },
  // her tail flinging an egg of flame: a hard whip whoosh
  wickWhip() {
    if (!ready() || !gap('wickWhip', 150)) return; const j = jitter(0.07), before = taken;
    if (sample('wick-whip', { urgent: true })) return;
    under(before, () => {
      swell('noise', [800 * j, 3400 * j, 1500 * j], 0.24, 0.2, { peak: 0.45, q: 1.1 }); noise(4200 * j, 1, 0.03, 0.12, 'bandpass', 0.11);
      swell('noise', [1600 * j, 700 * j], 0.22, 0.07, { delay: 0.12, peak: 0.15, q: 0.7 });
    });
  },
  // the thrown flame landing: a short fiery burst with a wet splat for its body
  wickBurst() {
    if (!ready() || !gap('wickBurst', 70)) return; const j = jitter(0.09), before = taken;
    if (sample('wick-burst', { urgent: true })) return;
    under(before, () => {
      noise(1500 * j, 1.4, 0.1, 0.17, 'bandpass', 0, 600 * j); tone('sine', 190 * j, 66, 0.18, 0.18);
      swell('noise', [2200 * j, 1000 * j], 0.36, 0.13, { peak: 0.06, q: 0.7 }); patter(4, 0.04, 0.25, 0.03);
    });
  },
  // the kit's biggest: the whole ring of gas round the jelly going up at once, a deep whoomp and a tall roar of fire (about 1.2 s)
  wickVigil() {
    if (!ready() || !gap('wickVigil', 400)) return; const j = jitter(0.05), before = taken;
    if (sample('wick-vigil', { urgent: true })) return;
    under(before, () => {
      tone('sine', 150 * j, 38, 0.6, 0.26); tone('triangle', 300 * j, 90 * j, 0.25, 0.14); noise(1000 * j, 0.7, 0.22, 0.2, 'bandpass', 0, 450 * j);
      const roar = tremolo(now(), now() + 1.22, 13, 0.3); roar.out.connect(sfxBus);
      swell('noise', [700 * j, 1900 * j, 2600 * j, 900 * j], 1.2, 0.2, { peak: 0.22, q: 0.6, out: roar.out }); swell('noise', [3800 * j, 5600 * j, 3600 * j], 1.1, 0.06, { peak: 0.3, q: 0.8 });
      patter(6, 0.2, 0.8, 0.03);
    });
  },
  // spent, her opening: every flame gutters and dies down with a wavering puff, then a long tired wet sigh (about 1.3 s)
  wickGutter() {
    if (!ready() || !gap('wickGutter', 400)) return; const j = jitter(0.05), before = taken;
    if (sample('wick-gutter')) return;
    under(before, () => {
      const waver = tremolo(now(), now() + 0.62, 9, 0.7); waver.out.connect(sfxBus);
      swell('noise', [1900 * j, 1100 * j, 600 * j], 0.6, 0.12, { peak: 0.1, q: 0.8, out: waver.out });
      swell('noise', [1500 * j, 1000 * j, 650 * j], 0.9, 0.08, { delay: 0.4, peak: 0.25, q: 1.6 }); swell('triangle', [520 * j, 470 * j, 360 * j], 0.8, 0.03, { delay: 0.45, peak: 0.25 });
    });
  },
  // frenzy: every flame on her flaring up hot and sizzling
  wickFlare() {
    if (!ready() || !gap('wickFlare', 300)) return; const j = jitter(0.06), before = taken;
    if (sample('wick-flare', { urgent: true })) return;
    const sizzle = tremolo(now(), now() + 0.75, 41, 0.6); sizzle.out.connect(sfxBus);
    under(before, () => {
      swell('noise', [900 * j, 2400 * j, 3200 * j], 0.7, 0.15, { peak: 0.35, q: 0.7 }); swell('noise', [5200 * j, 6800 * j], 0.7, 0.07, { peak: 0.4, q: 1, out: sizzle.out });
      patter(6, 0.1, 0.5, 0.03);
    });
  },
  // an egg opening and a little flame drifting off: a tiny airy pop with a shimmer
  wickHatch() {
    if (!ready() || !gap('wickHatch', 90)) return; if (sample('wick-hatch')) return; const j = jitter(0.06);
    tone('sine', 620 * j, 1250 * j, 0.05, 0.05); swell('noise', [2600 * j, 4200 * j], 0.2, 0.02, { delay: 0.02, peak: 0.2, q: 1.2 });
    [1760, 2637].forEach((f, i) => tone('sine', f * j, f * j, 0.35, 0.012, 0.05 + i * 0.07));
  },
  // beaten, the sickness drains out of her (played in place of boom): a soft swelling glassy shimmer over a breath
  wickHeal() {
    if (!ready() || !gap('wickHeal', 500)) return; const j = jitter(0.015), f = 220 * j, before = taken;
    if (sample('wick-heal')) return;
    under(before, () => {
      swell('noise', [1000, 2200, 3600], 1.5, 0.025, { peak: 0.5, q: 1.3 });
      [2, 3, 5, 6, 8].forEach((m, i) => swell('sine', [f * m * 0.98, f * m], 1.9 - i * 0.15, 0.045 - i * 0.007, { delay: i * 0.18, peak: 0.45 }));
    });
  },
  // the Wrackhound (elites.js): a brown hyena on a cracked salt shore with a film of water on it, dried salt beaded through its mane.
  // Its takes are real dogs and a wolf, paws and nails, splashes, ice, bone, beads and sand (pack elite-wrackhound); its voice,
  // telegraphs and big hits keep these synthesized sounds as a light top (under), the rest play recorded alone.
  // its voice: wake is a low whoop rising till it breaks off, angry a harsh growl torn into a yell, well a soft contented groan
  wrackCall(mood) {
    if (!ready() || !gap('wrackCall', 300)) return;
    const before = taken;
    if (mood === 'well') { if (sample('wrack-well')) return; } else if (mood === 'angry') { if (sample('wrack-angry', { urgent: true })) return; } else if (sample('wrack-call')) return;
    const j = jitter(0.05);
    under(before, () => { if (mood === 'well') {
      swell('triangle', [410 * j, 480 * j, 560 * j, 430 * j], 1.1, 0.05, { peak: 0.45 });
      swell('noise', [900 * j, 1300 * j, 700 * j], 1.1, 0.025, { peak: 0.6, q: 1.4 });
    } else if (mood === 'angry') {
      const rasp = tremolo(now(), now() + 0.95, 34, 0.75); rasp.out.connect(sfxBus);
      swell('sawtooth', [440 * j, 820 * j, 480 * j], 0.9, 0.05, { peak: 0.35, out: rasp.out });
      swell('noise', [1700 * j, 3000 * j, 1500 * j], 0.9, 0.1, { peak: 0.2, q: 0.9, out: rasp.out });
    } else {
      swell('triangle', [420 * j, 430 * j, 520 * j, 900 * j], 1.3, 0.07, { peak: 0.85 }); swell('sawtooth', [420 * j, 430 * j, 520 * j, 900 * j], 1.3, 0.015, { peak: 0.85 });
      swell('noise', [1100 * j, 1500 * j, 2400 * j], 1.3, 0.03, { peak: 0.8, q: 1.5 });
    } });
  },
  // a padded paw with claws on wet salt (k: how hard)
  wrackStep(k = 1) {
    if (!ready() || !gap('wrackStep', 60)) return; const j = jitter(0.12);
    quieter(Math.max(0.05, Math.min(1.2, k)), () => {
      if (sample('wrack-step', MOVING)) return;
      tone('sine', 200 * j, 90, 0.06, 0.06); noise(4200 * j, 3, 0.02, 0.05, 'bandpass', 0.008); noise(2600 * j, 1.2, 0.09, 0.04, 'bandpass', 0.01, 1500 * j);
    });
  },
  // one beat of its gallop: two paws down hard and the wet flung up
  wrackRun() {
    if (!ready() || !gap('wrackRun', 80)) return; if (sample('wrack-run', MOVING)) return; const j = jitter(0.1);
    tone('sine', 170 * j, 70, 0.09, 0.12); noise(2200 * j, 1, 0.14, 0.12, 'bandpass', 0, 1200 * j); noise(4600 * j, 2.5, 0.02, 0.07, 'bandpass', 0.05); noise(5200 * j, 0.8, 0.12, 0.04, 'highpass', 0.04);
  },
  // its reflection tears loose from under it: a wet suck into a crack like ice, then something thin and glassy bending away
  wrackLoose() {
    if (!ready() || !gap('wrackLoose', 200)) return; const j = jitter(0.05), before = taken;
    if (sample('wrack-loose', { urgent: true })) return;
    under(before, () => {
      swell('noise', [700 * j, 1500 * j, 3200 * j], 0.34, 0.12, { peak: 0.9, q: 1.8 }); noise(4800 * j, 1.5, 0.04, 0.16, 'bandpass', 0.33);
      const shiver = tremolo(now() + 0.2, now() + 0.85, 17, 0.6); shiver.out.connect(sfxBus);
      [1, 1.51].forEach((m, i) => swell('sine', [1180 * m * j, 1300 * m * j, 880 * m * j], 0.6, 0.05 - i * 0.02, { delay: 0.22, peak: 0.25, out: shiver.out }));
    });
  },
  // the reflection running under the floor for secs: a muffled rush of water with its stride in it, silent again at secs
  wrackGhost(secs = 0.8) {
    if (!ready() || !gap('wrackGhost', 200)) return; const j = jitter(0.05), d = Math.max(0.2, secs), stride = tremolo(now(), now() + d + 0.02, 7, 0.55); stride.out.connect(sfxBus);
    swell('noise', [420 * j, 760 * j, 560 * j], d, 0.16, { peak: 0.55, q: 1.1, out: stride.out }); swell('noise', [900 * j, 1250 * j, 800 * j], d, 0.05, { peak: 0.6, q: 3, out: stride.out });
    swell('sine', [620 * j, 700 * j, 540 * j], d, 0.02, { peak: 0.5, out: stride.out });
  },
  // the body following it for secs, fast: paws and spray in one rush, silent again at secs
  wrackRush(secs = 0.8) {
    if (!ready() || !gap('wrackRush', 150)) return; const j = jitter(0.06), d = Math.max(0.2, secs), before = taken;
    if (sample('wrack-rush', { urgent: true, steady: true, secs: d })) return;
    under(before, () => {
      const stride = tremolo(now(), now() + d + 0.02, 11, 0.5); stride.out.connect(sfxBus);
      swell('noise', [1100 * j, 2600 * j, 1600 * j], d, 0.16, { peak: 0.7, q: 0.8, out: stride.out }); swell('noise', [3800 * j, 5600 * j, 3600 * j], d, 0.05, { peak: 0.7, q: 1 });
    });
  },
  // its jaws clapping shut on bone, `ahead` s from now: called that long before the hit, so the breath into it is heard and the clap lands on it
  wrackBite(ahead = 0) {
    if (!ready() || !gap('wrackBite', 100)) return; const j = jitter(0.07), before = taken;
    if (sample('wrack-bite', { urgent: true, peakAt: now() + ahead })) return;
    under(before, () => {
      if (ahead > 0.03) swell('noise', [900 * j, 2600 * j], ahead, 0.07, { peak: 0.9, q: 1.2 });
      noise(3600 * j, 1.2, 0.03, 0.24, 'bandpass', ahead); tone('triangle', 1500 * j, 700 * j, 0.035, 0.13, ahead);
      tone('sine', 210 * j, 80, 0.09, 0.12, ahead); noise(1900 * j, 1.6, 0.09, 0.09, 'bandpass', ahead + 0.02, 900 * j);
    });
  },
  // the wind-up before its pack runs abreast: a growl swelling through its teeth (about 1 s)
  wrackGrowl() {
    if (!ready() || !gap('wrackGrowl', 250)) return; const j = jitter(0.05), before = taken;
    if (sample('wrack-growl', { urgent: true })) return;
    under(before, () => {
      const rattle = tremolo(now(), now() + 0.97, 29, 0.8); rattle.out.connect(sfxBus);
      swell('sawtooth', [430 * j, 460 * j, 540 * j], 0.95, 0.045, { peak: 0.75, out: rattle.out }); swell('noise', [1200 * j, 1500 * j, 2100 * j], 0.95, 0.08, { peak: 0.75, q: 1.2, out: rattle.out });
    });
  },
  // shaking its coat for secs: wet fur flapping, water flying, the salt in its mane rattling
  wrackShake(secs = 1.2) {
    if (!ready() || !gap('wrackShake', 300)) return; const j = jitter(0.05), d = Math.max(0.3, secs), before = taken;
    if (sample('wrack-shake', { urgent: true, steady: true, secs: d })) return;
    under(before, () => {
      const flap = tremolo(now(), now() + d + 0.02, 13, 0.8); flap.out.connect(sfxBus);
      swell('noise', [1100 * j, 1700 * j, 1000 * j], d, 0.17, { peak: 0.3, q: 0.8, out: flap.out }); swell('noise', [4600 * j, 6000 * j, 4200 * j], d, 0.05, { peak: 0.4, q: 1, out: flap.out });
      patter(6, 0.05, d - 0.15, 0.04);
    });
  },
  // one salt crystal cracking on the floor (they come in swarms)
  wrackBead() {
    if (!ready() || !gap('wrackBead', 30)) return; if (sample('wrack-bead', { soft: true, max: 2 })) return; const j = jitter(0.15);
    noise(4600 * j, 3, 0.02, 0.09, 'bandpass'); tone('triangle', 2500 * j, 2100 * j, 0.025, 0.03);
  },
  // its feet go from under it: claws skating, a wet slide, and the whole of it down hard 0.6 s in
  wrackSkid() {
    if (!ready() || !gap('wrackSkid', 300)) return; const j = jitter(0.06), before = taken;
    if (sample('wrack-skid', { urgent: true })) return;
    under(before, () => {
      patter(6, 0, 0.35, 0.06); swell('noise', [3200 * j, 1800 * j, 1100 * j], 0.75, 0.1, { peak: 0.5, q: 0.9 });
      tone('sine', 130 * j, 48, 0.28, 0.2, 0.62); noise(1100 * j, 1, 0.18, 0.18, 'bandpass', 0.62, 500 * j); noise(4200 * j, 0.8, 0.25, 0.06, 'highpass', 0.63);
    });
  },
  // claws scrabbling for a hold as it gets up
  wrackScrabble() {
    if (!ready() || !gap('wrackScrabble', 200)) return; if (sample('wrack-scrabble')) return; const j = jitter(0.08);
    for (let i = 0; i < 6; i++) noise((3400 + 500 * (i % 3)) * j, 3, 0.03, 0.08, 'bandpass', i * 0.095 + Math.random() * 0.03);
    swell('noise', [2200 * j, 3000 * j, 1600 * j], 0.6, 0.04, { peak: 0.4, q: 1.2 });
  },
  // the beads of salt in its mane: a small dry tinkle as it moves (k: how much)
  wrackChime(k = 1) {
    if (!ready() || !gap('wrackChime', 110)) return;
    quieter(Math.max(0.05, Math.min(1.2, k)), () => {
      if (sample('wrack-chime', { soft: true, yields: true, max: 1 })) return;
      [2093, 2794, 3520].forEach((f, i) => tone('triangle', f * jitter(0.05), f * 0.98, 0.05, 0.022 - i * 0.004, i * 0.05 + Math.random() * 0.02));
    });
  },
  // a hit on it: a bitten-off yelp
  wrackHurt() {
    if (!ready() || !gap('wrackHurt', 80)) return; const j = jitter(0.09), before = taken;
    if (sample('wrack-hurt', { soft: true, max: 1 })) return;
    under(before, () => { tone('triangle', 900 * j, 500 * j, 0.12, 0.1); tone('sawtooth', 640 * j, 420 * j, 0.09, 0.02); noise(1500 * j, 1.6, 0.07, 0.07, 'bandpass'); });
  },
  // beaten and well again (played in place of boom): one long breath out, the salt running off it
  wrackHeal() {
    if (!ready() || !gap('wrackHeal', 500)) return; const j = jitter(0.02), before = taken;
    if (sample('wrack-heal')) return;
    under(before, () => {
      swell('noise', [1500 * j, 1000 * j, 650 * j], 1.5, 0.09, { peak: 0.2, q: 1.3 }); swell('noise', [5200, 4200, 5000], 1.8, 0.03, { delay: 0.35, peak: 0.35, q: 0.9 });
      [2, 3, 4].forEach((m, i) => swell('sine', [220 * m * j * 0.98, 220 * m * j], 1.8 - i * 0.2, 0.035 - i * 0.008, { delay: 0.3 + i * 0.2, peak: 0.4 }));
    });
  },
  // setting a block of salt down gently: a small knock and a scrape
  wrackSet() {
    if (!ready() || !gap('wrackSet', 150)) return; if (sample('wrack-set')) return; const j = jitter(0.07);
    tone('triangle', 420 * j, 250 * j, 0.05, 0.08); noise(2400 * j, 2, 0.025, 0.06, 'bandpass'); swell('noise', [1300 * j, 1900 * j, 1200 * j], 0.28, 0.06, { delay: 0.05, peak: 0.6, q: 1.4 });
  },
  // the Saltwright (elites.js): a mantis shrimp that hammers the salt flat, the shore's mason. Stone, shell and salt: dry clicks, hammer
  // cracks (each a hard snap, then its bubble falling in, a second lower thud), crystals splitting, grains running, never a roar. Its takes are
  // real rock, ice, seashells, sand, a cat's purr and a small creature (pack elite-saltwright); its voice, telegraphs and big hits keep
  // these synthesized sounds as a light top (under), the rest play recorded alone.
  // its voice: wake is a low rattling purr and a chitter as it notices you, angry the purr racing under a hard chitter, well a soft purr
  saltCall(mood) {
    if (!ready() || !gap('saltCall', 300)) return;
    const before = taken;
    if (mood === 'well') { if (sample('salt-well')) return; } else if (mood === 'angry') { if (sample('salt-angry', { urgent: true })) return; } else if (sample('salt-call')) return;
    const j = jitter(0.05), d = mood === 'well' ? 0.8 : 1, purr = tremolo(now(), now() + d + 0.02, mood === 'angry' ? 38 : mood === 'well' ? 20 : 25, 0.85); purr.out.connect(sfxBus);
    under(before, () => {
      swell('noise', mood === 'well' ? [1500 * j, 1900 * j, 1300 * j] : [2100 * j, 2900 * j, 2300 * j], d, mood === 'well' ? 0.07 : mood === 'angry' ? 0.17 : 0.11, { peak: 0.35, q: 1.8, out: purr.out });
      swell('sawtooth', [430 * j, 480 * j, 410 * j], d, 0.022, { peak: 0.35, out: purr.out });
      const n = mood === 'angry' ? 9 : mood === 'well' ? 3 : 5;                                                    // the chitter: short pips, each a little off the last
      for (let i = 0; i < n; i++) { const f = (mood === 'well' ? 1300 : 2100) * j * (1 + 0.16 * Math.sin(i * 2.4)); tone('triangle', f, f * 1.25, 0.035, mood === 'well' ? 0.025 : mood === 'angry' ? 0.09 : 0.05, (mood === 'angry' ? 0.05 : 0.3) + i * (mood === 'angry' ? 0.07 : 0.09)); }
    });
  },
  // one hard pointed foot on salt (k: how hard): a dry tick and a few grains
  saltStep(k = 1) {
    if (!ready() || !gap('saltStep', 50)) return; const j = jitter(0.14);
    quieter(Math.max(0.05, Math.min(1.2, k)), () => {
      if (sample('salt-step', MOVING)) return;
      noise(3600 * j, 2.2, 0.025, 0.17, 'bandpass'); tone('triangle', 1500 * j, 900 * j, 0.03, 0.09); noise(6200 * j, 1.2, 0.05, 0.035, 'bandpass', 0.012);
    });
  },
  // an arm drawn back to strike: three dry clicks up its joint, the last one locks (at 0.12 s)
  saltCock() {
    if (!ready() || !gap('saltCock', 80)) return; const j = jitter(0.08), before = taken;
    if (sample('salt-cock', { urgent: true })) return;
    under(before, () => [[0, 1900, 0.1], [0.055, 2400, 0.13], [0.12, 1500, 0.26]].forEach(([at, f, v]) => { noise(f * 1.8 * j, 2, 0.02, v, 'bandpass', at); tone('triangle', f * j, f * 0.7 * j, 0.03, v * 0.6, at); }));
  },
  // a knock on the salt (its Answer), the fastest punch there is: it snaps out and lands `hit` s from now, its small thud straight after
  saltJab(hit = 0.05) {
    if (!ready() || !gap('saltJab', 60)) return; const j = jitter(0.07), before = taken, h = Math.max(0, hit);
    if (sample('salt-jab', { urgent: true, peakAt: now() + h })) return;
    under(before, () => {
      if (h > 0.02) swell('noise', [1600 * j, 5200 * j], h, 0.07, { peak: 0.95, q: 1 });
      noise(4600 * j, 0.9, 0.02, 0.26, 'bandpass', h); tone('triangle', 2300 * j, 900 * j, 0.025, 0.14, h);
      tone('sine', 420 * j, 130, 0.1, 0.14, h + 0.035); noise(900 * j, 1.2, 0.07, 0.08, 'bandpass', h + 0.035, 450 * j);
    });
  },
  // a hammer on the salt. k 1, the first strike: a hard snap, then its bubble falling in, a lower thud. From 1.3 up (the second strike, 1.6)
  // a far heavier one: lower, a deeper and later collapse, the salt splitting outward for near a second
  saltCrack(k = 1) {
    if (!ready() || !gap('saltCrack', 90)) return; const j = jitter(0.05), before = taken, big = k >= 1.3;
    if (big) { if (sample('salt-crack-big', { urgent: true })) return; } else if (sample('salt-crack', { urgent: true })) return;
    under(before, () => {
      const r = big ? 0.66 : 1, at = big ? 0.1 : 0.065, v = big ? 1 : 0.72;
      noise(4400 * j * r, 0.8, big ? 0.05 : 0.025, 0.3 * v, 'bandpass'); tone('triangle', 2100 * j * r, 700 * j * r, 0.04, 0.17 * v);
      tone('sine', 330 * j * r, big ? 42 : 80, big ? 0.5 : 0.18, 0.24 * v, at); noise(1000 * j * r, 1, big ? 0.3 : 0.12, 0.27 * v, 'bandpass', at, 380 * j * r);
      patter(big ? 6 : 4, at + 0.06, big ? 0.7 : 0.25, 0.045 * v);
      if (big) for (const t of [0.24, 0.38, 0.55]) noise(2600 * j, 1.6, 0.05, 0.09, 'bandpass', t, 1300 * j);
    });
  },
  // both fists pounding the ground: two blows a breath apart, all weight
  saltPound() {
    if (!ready() || !gap('saltPound', 150)) return; const j = jitter(0.06), before = taken;
    if (sample('salt-pound', { urgent: true })) return;
    under(before, () => {
      for (const [at, v] of [[0, 0.75], [0.032, 1]]) { noise(2400 * j, 0.9, 0.035, 0.18 * v, 'bandpass', at); tone('triangle', 700 * j, 260 * j, 0.09, 0.14 * v, at); }
      tone('sine', 170 * j, 46, 0.32, 0.22, 0.03); noise(850 * j, 0.8, 0.2, 0.13, 'bandpass', 0.05, 380 * j); patter(5, 0.1, 0.35, 0.03);
    });
  },
  // light and cracking running through the salt to you for secs (0.4 to 1.4): small splits, faster and higher, there exactly at secs
  saltRun(secs = 0.8) {
    if (!ready() || !gap('saltRun', 150)) return; const j = jitter(0.05), d = Math.max(0.2, secs), before = taken;
    if (sample('salt-run', { urgent: true, steady: true, secs: d })) return;
    under(before, () => {
      swell('noise', [1800 * j, 3000 * j, 5200 * j], d, 0.13, { peak: 0.85, q: 1.2 });
      for (let i = 0, n = Math.max(5, Math.round(d * 14)); i < n; i++) { const u = Math.sqrt(i / n); noise((2200 + 2600 * u) * j * jitter(0.15), 3, 0.025, 0.1 + 0.12 * u, 'bandpass', u * (d - 0.03)); }
    });
  },
  // the plate under you kicked up: its edges snap, stone tears loose, grains thrown
  saltLift() {
    if (!ready() || !gap('saltLift', 150)) return; const j = jitter(0.06), before = taken;
    if (sample('salt-lift', { urgent: true })) return;
    under(before, () => {
      noise(3400 * j, 0.9, 0.04, 0.24, 'bandpass'); tone('sine', 190 * j, 62, 0.24, 0.2); tone('triangle', 900 * j, 380 * j, 0.06, 0.12);
      swell('noise', [900 * j, 2000 * j, 3600 * j], 0.32, 0.16, { peak: 0.4, q: 1.3 }); swell('noise', [5600 * j, 4200 * j], 0.5, 0.05, { delay: 0.06, peak: 0.25, q: 0.9 }); patter(5, 0.2, 0.35, 0.03);
    });
  },
  // it drops back in pieces: a slab's slap, then bits of it knocking and settling
  saltFall() {
    if (!ready() || !gap('saltFall', 150)) return; const j = jitter(0.07), before = taken;
    if (sample('salt-fall')) return;
    under(before, () => {
      noise(1500 * j, 0.9, 0.09, 0.17, 'bandpass', 0, 700 * j); tone('triangle', 480 * j, 190 * j, 0.12, 0.12); tone('sine', 150 * j, 60, 0.18, 0.12);
      for (const [at, f, v] of [[0.13, 1900, 0.1], [0.21, 1400, 0.08], [0.33, 2300, 0.06], [0.47, 1700, 0.04]]) { noise(f * j, 2, 0.04, v, 'bandpass', at); tone('triangle', f * 0.5 * j, f * 0.36 * j, 0.04, v * 0.5, at); }
      patter(6, 0.15, 0.55, 0.03);
    });
  },
  // tugging at a stuck hammer: stone grinds on stone, gives a little and catches
  saltStuck() {
    if (!ready() || !gap('saltStuck', 120)) return; if (sample('salt-stuck')) return; const j = jitter(0.09);
    const grind = tremolo(now(), now() + 0.28, 31, 0.8); grind.out.connect(sfxBus);
    swell('noise', [900 * j, 1500 * j, 1100 * j], 0.26, 0.13, { peak: 0.6, q: 2.2, out: grind.out }); noise(2200 * j, 2, 0.03, 0.1, 'bandpass', 0.25); tone('triangle', 620 * j, 430 * j, 0.05, 0.07, 0.25);
  },
  // it comes loose: a last scrape and a clean stony pop (at 0.13 s), crumbs after
  saltFree() {
    if (!ready() || !gap('saltFree', 200)) return; if (sample('salt-free')) return; const j = jitter(0.07);
    swell('noise', [1000 * j, 2600 * j], 0.13, 0.1, { peak: 0.85, q: 2 }); noise(2800 * j, 1.1, 0.035, 0.2, 'bandpass', 0.13); tone('triangle', 520 * j, 1050 * j, 0.05, 0.13, 0.13);
    tone('sine', 210 * j, 90, 0.12, 0.11, 0.135); patter(5, 0.17, 0.3, 0.035);
  },
  // the crust of salt breaking off its back: brittle cracks, pieces falling, grains running down
  saltShed() {
    if (!ready() || !gap('saltShed', 150)) return; if (sample('salt-shed')) return; const j = jitter(0.08);
    for (const [at, v] of [[0, 0.16], [0.045, 0.1], [0.12, 0.12]]) noise(3200 * j * jitter(0.2), 1.8, 0.03, v, 'bandpass', at);
    swell('noise', [5400 * j, 6400 * j, 4200 * j], 0.7, 0.07, { delay: 0.03, peak: 0.2, q: 0.9 }); patter(6, 0.1, 0.5, 0.045);
  },
  // a hit on it: a knock on hard shell with a tick of its voice
  saltHurt() {
    if (!ready() || !gap('saltHurt', 80)) return; const j = jitter(0.09), before = taken;
    if (sample('salt-hurt', { soft: true, max: 1 })) return;
    under(before, () => { tone('triangle', 1250 * j, 820 * j, 0.05, 0.12); noise(2900 * j, 2, 0.025, 0.08, 'bandpass'); tone('triangle', 1900 * j, 2400 * j, 0.05, 0.03, 0.03); });
  },
  // beaten, it heals (played in place of boom): salt running off it, and crystals ringing one above another
  holdHeal() {},      // the Holdfast lets go: coast-sound.js 'holdfast-lets-go', where it is
  saltHeal() {
    if (!ready() || !gap('saltHeal', 500)) return; const j = jitter(0.015), f = 164.8 * j, before = taken;
    if (sample('salt-heal')) return;
    under(before, () => {
      swell('noise', [5200, 4200, 3000], 1.5, 0.025, { peak: 0.3, q: 1 });
      [4, 6, 8, 12].forEach((m, i) => { tone('sine', f * m, f * m * 0.999, 1.5 - i * 0.15, 0.06 - i * 0.01, 0.05 + i * 0.25); tone('triangle', f * m * 2.01, f * m * 2, 0.35, 0.012, 0.05 + i * 0.25); });
    });
  },
  // one small warm tap of a mason's chisel: each of its knocks, and healed, at work
  saltTap() {
    if (!ready() || !gap('saltTap', 70)) return; if (sample('salt-tap')) return; const j = jitter(0.12);
    tone('triangle', 1050 * j, 860 * j, 0.07, 0.08); tone('sine', 1720 * j, 1700 * j, 0.09, 0.024); noise(2400 * j, 2, 0.018, 0.05, 'bandpass'); noise(4200 * j, 1.5, 0.05, 0.008, 'bandpass', 0.02);
  },
  // the Mushroom Pillow: a long soft breath in, the spores puffed out (a plush pff, a sparkle as they
  // scatter, the whoosh they drift on), spores settling (soft ticks), the spots bursting as columns
  // (a rising hiss and a pop, a dull thud on the jelly) and its Fairy ring caps sprouting
  pillowInhale(dur = 1) { if (!ready()) return; if (sample('pillow-inhale', { urgent: true, peakAt: now() + dur })) return; const j = jitter(0.05); noise(700 * j, 1.5, dur, 0.05, 'bandpass', 0, 2200 * j); tone('sine', 110 * j, 150 * j, dur, 0.03); },
  pillowPuff() {
      if (!ready() || !gap('pillowPuff', 80)) return; const before = taken; if (sample('pillow-puff', { urgent: true })) return; under(before, () => { const j = jitter(0.08);
      noise(900 * j, 0.8, 0.25, 0.22, 'lowpass', 0, 300); tone('sine', 130 * j, 70, 0.18, 0.12);    // the pff
      noise(7000 * j, 2, 0.3, 0.05, 'highpass', 0.04); noise(1500 * j, 1, 0.6, 0.04, 'bandpass', 0.08, 600);   // the sparkle, then the drift
    });
  },
  pillowSettle(n = 5) { if (!ready()) return; quieter(3.2, () => { patter(Math.min(n, 6), 0, 0.25, 0.02); noise(4000, 2, 0.08, 0.03, 'highpass'); }); },
  pillowBurst(struck = false) {
      if (!ready() || !gap('pillowBurst', 80)) return; const before = taken; if (sample('pillow-burst', { urgent: true, vol: struck ? 1.2 : 1, rate: struck ? 0.88 : 1 })) return; under(before, () => { const j = jitter(0.08);
      noise(600 * j, 1.2, 0.3, 0.16, 'bandpass', 0, 5000 * j); tone('triangle', 260 * j, 520 * j, 0.12, 0.08);   // the columns hiss up and pop
      noise(800 * j, 0.7, 0.5, 0.07, 'lowpass', 0.12, 200); patter(4, 0.15, 0.3, 0.02);                         // the dust settling
      if (struck) { tone('sine', 160 * j, 80, 0.16, 0.16); noise(1100 * j, 1, 0.08, 0.1, 'lowpass'); }
    });
  },
  // the Headphones: a sound wave let go (a speaker's click, a deep whoomp, the air rushing after it;
  // the two cups a tone apart), a jelly it shoves (a soft wobbling thump), the hum of the bass winding
  // up, a bass Shot (a sub drop with a buzz) and one landing (a thud and a crackle)
  headphonesWave(cup = 0) {
      if (!ready() || !gap('headphonesWave', 80)) return; const before = taken; if (sample('headphones-wave', { urgent: true, rate: cup ? 1.12 : 1 })) return; under(before, () => { const j = jitter(0.06) * (cup ? 1.12 : 1);
      noise(3800 * j, 3, 0.02, 0.1, 'bandpass'); tone('sine', 140 * j, 55 * j, 0.3, 0.2);
      noise(900 * j, 0.8, 0.45, 0.06, 'bandpass', 0.03, 2600 * j);
    });
  },
  headphonesShove() { if (!ready() || !gap('headphonesShove', 80)) return; const before = taken; if (sample('headphones-shove', { urgent: true })) return; under(before, () => { const j = jitter(0.1); tone('sine', 220 * j, 120 * j, 0.14, 0.09); tone('sine', 330 * j, 180 * j, 0.1, 0.04, 0.04); noise(1400 * j, 1, 0.12, 0.05, 'lowpass'); }); },
  headphonesHum(dur = 1.5) { if (!ready()) return; quieter(3, () => { const j = jitter(0.04); tone('sawtooth', 55 * j, 62 * j, dur, 0.025); tone('sine', 110 * j, 124 * j, dur, 0.04); noise(300 * j, 2, dur, 0.02, 'lowpass', 0, 900); }); },
  headphonesBass() {
      if (!ready() || !gap('headphonesBass', 60)) return; const before = taken; if (sample('headphones-bass', { urgent: true })) return; under(before, () => { const j = jitter(0.08);
      tone('sine', 160 * j, 45 * j, 0.25, 0.22); tone('square', 80 * j, 40 * j, 0.12, 0.05); noise(2400 * j, 1.5, 0.05, 0.08, 'bandpass');
      noise(1200 * j, 1, 0.25, 0.04, 'bandpass', 0.03, 400 * j);                                       // the whoosh as it flies off
    });
  },
  headphonesBassHit() { if (!ready() || !gap('headphonesBassHit', 60)) return; const before = taken; if (sample('headphones-land', { urgent: true })) return; under(before, () => { const j = jitter(0.08); tone('sine', 120 * j, 50, 0.18, 0.18); noise(1000 * j, 1, 0.08, 0.1, 'lowpass'); noise(6000 * j, 2, 0.06, 0.04, 'highpass', 0.02); patter(4, 0.03, 0.2, 0.025); }); },
  jewelLaunch(k = 0) { if (!ready() || !gap('jewelLaunch', 25)) return; quieter(3.2, () => { const f = 1600 * Math.pow(2, (k % 12) / 24) * jitter(0.03); tone('triangle', f, f * 1.5, 0.08, 0.05); }); },
  jewelWhistle(dur = 0.25) { if (!ready()) return; quieter(2.6, () => { const j = jitter(0.06); tone('sine', 2600 * j, 700 * j, dur, 0.06); tone('sine', 2750 * j, 760 * j, dur, 0.03); }); },
  jewelCrack() { if (!ready()) return; const before = taken; if (sample('coffer-jewel', { urgent: true })) return; under(before, () => { const j = jitter(0.08); noise(6500 * j, 0.8, 0.06, 0.3, 'highpass'); for (let k = 0; k < 5; k++) { const f = (2200 + k * 450) * j * jitter(0.05); tone('triangle', f, f * 0.9, 0.09, 0.04, k * 0.02 + Math.random() * 0.015); } noise(500 * j, 0.8, 0.2, 0.2, 'lowpass', 0, 150); }); },
  clockTick() { if (!ready() || !gap('clockTick', 70)) return; tone('square', 2400, 2200, 0.012, 0.03); noise(5000, 6, 0.01, 0.04, 'bandpass'); },
  clockSweep() { if (!ready()) return; const j = jitter(0.08); if (sample('clock-sweep', { urgent: true })) return; tone('square', 1800 * j, 1600 * j, 0.03, 0.05); noise(900 * j, 0.8, 0.5, 0.2, 'bandpass', 0, 3000); tone('sawtooth', 160 * j, 420 * j, 0.45, 0.05); },
  // gilt striking: a bright clang (transient), a thud if it caught the jelly (body), and the
  // ringing tinkle after (debris). hit false: the hand clacking into its stop
  clockStrike(hit = true) {
    if (!ready() || !gap('clockStrike', 60)) return; const j = jitter(0.06);
    if (sample('clock-strike', { urgent: hit, vol: hit ? 1 : 0.6 })) return;   // the hand clacking into its stop is quieter than catching you
    noise(5000 * j, 2, 0.03, 0.14, 'highpass'); tone('triangle', 1250 * j, 1150 * j, 0.18, 0.06);
    if (hit) tone('sine', 170 * j, 60, 0.18, 0.2);
    for (let k = 0; k < 3; k++) tone('sine', (2600 + k * 700) * jitter(0.05), (2500 + k * 650), 0.12, 0.02, 0.04 + k * 0.05);
  },
  // the wreath back in Victory's hand: a soft metal catch
  wreathCatch() { if (!ready()) return; const j = jitter(0.06); tone('triangle', 1700 * j, 1600 * j, 0.08, 0.05); noise(900 * j, 1.5, 0.06, 0.08, 'lowpass'); },
  clockChime(k = 0, urgent = true) {   // urgent false: the clock settling on its wall, which isn't an attack
    if (!ready()) return;
    if (sample('clock-chime', { urgent, steady: true, rate: CHIME_RATE * Math.pow(2, -k * 2 / 12) })) return;   // the recorded bell at the pitch of the synthesized one below
    const f = 392 * Math.pow(2, -k * 2 / 12) * jitter(0.006);
    for (const [m, v, d] of [[1, 0.16, 1.6], [2.01, 0.07, 1.1], [2.76, 0.05, 0.8], [5.4, 0.025, 0.4]]) tone('sine', f * m, f * m * 0.998, d, v);
    noise(3000, 2, 0.03, 0.08, 'bandpass');                              // the strike
  },
  wreathWhirr() { if (!ready()) return; const j = jitter(0.08); if (sample('wreath-whirr', { urgent: true })) return; noise(4200 * j, 1.5, 0.05, 0.12, 'highpass'); tone('triangle', 900 * j, 1500 * j, 0.08, 0.04); for (let k = 0; k < 6; k++) noise((1600 + k * 100) * j, 3, 0.09, 0.07, 'bandpass', k * 0.09, 800); },
  // the Soap Dispenser: a wet pump squelch, a squirt landing, a burst of bubbles let go, one popping
  soapPump() {
    if (!ready()) return;
    const j = jitter(0.08);
    if (sample('soap-pump', { urgent: true })) return;
    noise(700 * j, 1.5, 0.14, 0.18, 'lowpass', 0, 180); tone('sine', 320 * j, 140 * j, 0.12, 0.12);
    noise(3200 * j, 2, 0.04, 0.07, 'highpass', 0.03); noise(1800 * j, 1.2, 0.3, 0.04, 'bandpass', 0.04, 700);   // the squirt, and the glob whooshing off
  },
  soapSplat() { if (!ready() || !gap('soapSplat', 60)) return; const j = jitter(); noise(1400 * j, 1.2, 0.1, 0.16, 'bandpass', 0, 500); tone('sine', 220 * j, 110, 0.08, 0.08); for (let k = 0; k < 3; k++) tone('sine', 1800 * jitter(0.3), 2600, 0.03, 0.025, 0.05 + k * 0.04); },
  soapBubbles() {
    if (!ready()) return;
    if (sample('soap-bubbles', { urgent: true })) return;
    noise(900 * jitter(), 1, 0.08, 0.1, 'lowpass');                      // the foam letting go
    for (let k = 0; k < 9; k++) { const f = 500 + Math.random() * 700; tone('sine', f, f * 1.8, 0.05, 0.05, k * 0.025 + Math.random() * 0.02); }
    noise(1500 * jitter(), 1, 0.5, 0.03, 'bandpass', 0.05, 600);         // the ring drifting off
  },
  bubblePop() { if (!ready() || !gap('bubblePop', 40)) return; if (sample('soap-bubble-pop', EVERYDAY)) return; const f = 900 * jitter(0.2); tone('sine', f, f * 2.2, 0.04, 0.05); noise(6000, 3, 0.02, 0.04, 'highpass'); tone('sine', f * 2.6, f * 3, 0.02, 0.015, 0.03); },
  // a hit glancing off armour: a short metallic tink
  clink() { if (!ready() || !gap('clink', 80)) return; const j = jitter(0.06); tone('triangle', 2600 * j, 2400 * j, 0.08, 0.05); tone('sine', 3900 * j, 3700 * j, 0.05, 0.03); },
  // Pot Lid: the Shield soaks a hit, a bright clang
  potLidClang() { if (!ready() || !gap('potLidClang', 80)) return; tone('square', 880, 700, 0.1, 0.05); tone('sine', 1760, 1500, 0.22, 0.04, 0.01); noise(3500, 3, 0.04, 0.05); },
  // Goodie Bag's Treasures land: two soft bell notes, a fifth apart
  luckyBell() { if (!ready()) return; tone('sine', 1320, 1320, 0.25, 0.03); tone('sine', 1980, 1980, 0.3, 0.02, 0.07); },
  // Red Envelope: the paper flick as it pops up from the Elite, then a bell as it lands in the jelly
  envelopeFlick() { if (!ready() || !gap('envelopeFlick', 120)) return; const j = jitter(0.05); noise(4200 * j, 2, 0.03, 0.05, 'highpass'); noise(3000 * j, 2, 0.05, 0.035, 'bandpass', 0.06, 5200 * j); },
  envelopeBell() { if (!ready() || !gap('envelopeBell', 120)) return; tone('sine', 1480, 1480, 0.25, 0.032); tone('sine', 2220, 2220, 0.32, 0.022, 0.07); tone('triangle', 2960, 2960, 0.12, 0.008, 0.14); },
  // Rabbit's Foot: a lucky roll held you: one low heartbeat thump, then a bell
  rabbitFoot() { if (!ready() || !gap('rabbitFoot', 500)) return; tone('sine', 70, 45, 0.18, 0.09); tone('sine', 140, 90, 0.12, 0.04); tone('sine', 1320, 1320, 0.3, 0.03, 0.2); tone('sine', 1980, 1980, 0.38, 0.022, 0.27); },
  // Lint Roller: the act's leftover XP swept up, a soft swish under a rising three-note chime
  xpSweep() { if (!ready() || !gap('xpSweep', 300)) return; const j = jitter(0.03); noise(3500 * j, 1, 0.3, 0.03, 'bandpass', 0); for (const [i, f] of [523, 659, 880].entries()) tone('triangle', f * j, f * j, 0.22, 0.03, 0.05 + i * 0.07); },
  // Twin Cherries: one more copy, a short bright win jingle (the Gamble's, in two notes)
  twinCherries() { if (!ready() || !gap('twinCherries', 200)) return; const j = jitter(0.03); tone('triangle', 1319 * j, 1319 * j, 0.12, 0.035); tone('triangle', 1976 * j, 1976 * j, 0.2, 0.03, 0.08); noise(8000 * j, 2, 0.15, 0.02, 'highpass', 0.1); },
  // Black Cat: one short meow (a sliding nasal tone) on its first level-up
  catMeow() { if (!ready()) return; const j = jitter(0.04); tone('sawtooth', 520 * j, 760 * j, 0.12, 0.018); tone('sawtooth', 760 * j, 480 * j, 0.22, 0.02, 0.11); tone('sine', 1040 * j, 960 * j, 0.3, 0.012, 0.02); },
  // The new world's own sounds for the Treasures whose apartment sound is a household thing's (WILD_CUES, below): recorded takes in the
  // `wild-treasures` pack where a real thing makes the noise, worked out here where nothing real does. Each keeps the gaps of the sound it stands in for.
  wildPuff() {   // Thornpuff (Rubber Duck): it swells with a soft huff, and its spines tick out
    if (!ready() || !gap('wildPuff', 150)) return; const j = jitter(0.1);
    noise(760 * j, 0.8, 0.17, 0.2, 'bandpass', 0, 2300 * j); tone('sine', 230 * j, 430 * j, 0.13, 0.03);
    for (let i = 0; i < 4; i++) tone('triangle', (2300 + 330 * i) * j, (1700 + 250 * i) * j, 0.022, 0.036, 0.07 + i * 0.022);
  },
  wildHatch() {   // Rebirth Seed (Snooze Button): the husk splits, something under it wakes and climbs
    if (!ready() || !gap('wildHatch', 500)) return; const j = jitter(0.03);
    if (!sample('wild-pod', { vol: 1.15 })) { noise(3200 * j, 1.2, 0.03, 0.09, 'highpass'); noise(1500 * j, 2, 0.05, 0.05, 'bandpass', 0.05); }
    noise(420 * j, 1.2, 0.6, 0.05, 'bandpass', 0.05, 2100 * j);
    for (const [i, f] of [294, 441, 587].entries()) tone('sine', f * j * 0.94, f * j, 0.55 - 0.08 * i, 0.04, 0.1 + i * 0.09);
  },
  wildWings() {   // Omen Moth (Black Cat): dusty wings go by, with a low breath under them
    if (!ready()) return; const j = jitter(0.05);
    tone('sine', 330 * j, 247 * j, 0.5, 0.014, 0.05);
    if (sample('wild-wings', { steady: true })) return;
    for (let i = 0; i < 7; i++) noise((900 + 120 * i) * j, 1.1, 0.05, 0.16 - 0.02 * Math.abs(3 - i), 'bandpass', i * 0.07);
  },
  wildBeetle(phase) {   // Hunting Beetle (Toy Mouse): wing cases open and buzz, feet tick, jaws close; `slam`: with its weight behind them
    if (!ready() || !gap('wildBeetle-' + phase, phase === 'run' ? 170 : 100)) return; const j = jitter(0.09);
    if (phase === 'run') { for (let i = 0; i < 3; i++) noise((3100 + 500 * i) * j, 5, 0.012, 0.07, 'bandpass', i * 0.028); return; }
    if (phase === 'wind') { if (sample('wild-buzz', { soft: true })) return; for (let i = 0; i < 6; i++) tone('sawtooth', (420 + 45 * i) * j, (440 + 45 * i) * j, 0.028, 0.045, i * 0.026); return; }
    if (phase === 'slam') { noise(420 * j, 1, 0.09, 0.1, 'lowpass'); tone('sine', 130 * j, 48 * j, 0.2, 0.07); }
    if (sample('wild-bite', { rate: phase === 'slam' ? 0.8 : 1, vol: phase === 'slam' ? 1.3 : 1 })) return;
    noise(2800 * j, 2, 0.03, 0.09, 'bandpass'); tone('triangle', 620 * j, 240 * j, 0.05, 0.05);
  },
  wildPod(hit = false) {   // Burst Pod (Lego Brick): thrown, it rattles; landing, the husk cracks and its seeds skip away
    if (!ready() || !gap('wildPod-' + hit, 70)) return; const j = jitter(0.12);
    if (!hit) { for (let i = 0; i < 3; i++) noise((2400 + 500 * i) * j, 4, 0.016, 0.12, 'bandpass', i * 0.03); return; }
    if (sample('wild-pod', { soft: true })) return;
    noise(3400 * j, 1, 0.03, 0.09, 'highpass'); for (let i = 0; i < 4; i++) noise((2600 + 600 * i) * j, 5, 0.014, 0.04, 'bandpass', 0.05 + i * 0.03);
  },
  wildGeode(phase, bounce = 0) {   // Rolling Geode (Marble): stone grumbling along, a knock where it hits, higher with each wall
    if (!ready() || !gap('wildGeode-' + phase, phase === 'roll' ? 210 : 65)) return; const j = jitter(0.06) * (1 + 0.09 * bounce);
    if (phase === 'roll') { noise(620 * j, 1.4, 0.17, 0.045, 'bandpass', 0, 620 * j); return; }
    if (sample('wild-geode', { rate: (phase === 'wall' ? 1.12 : 1) * (1 + 0.09 * bounce), vol: phase === 'launch' ? 0.6 : 1, soft: true })) return;
    tone('triangle', 760 * j, 610 * j, 0.03, 0.06); tone('sine', 1830 * j, 1750 * j, 0.05, 0.02); noise(2400 * j, 2, 0.018, 0.06, 'bandpass');
  },
  wildSpores(n = 1) {   // Creeping Spores (Domino): one cap after another gives a soft damp pop
    if (!ready() || !gap('wildSpores', 120)) return;
    for (let i = 0; i < Math.min(5, n + 1); i++) { const j = jitter(0.1) * (1 + i * 0.08); tone('sine', 420 * j, 760 * j, 0.045, 0.05, i * 0.045); noise(1300 * j, 1, 0.06, 0.035, 'bandpass', 0.012 + i * 0.045, 500 * j); }
  },
  wildJaws() {   // Snapjaw Leaf (Fly Swatter): the leaf folds shut on them
    if (!ready() || !gap('wildJaws', 120)) return; const j = jitter(0.08);
    if (sample('wild-jaws')) return;
    noise(3600 * j, 0.8, 0.06, 0.05, 'highpass'); noise(900 * j, 1.4, 0.05, 0.1, 'bandpass', 0.045); tone('triangle', 340 * j, 150 * j, 0.07, 0.05, 0.045);
  },
  wildLob() { if (!ready() || !gap('wildLob', 120)) return; const j = jitter(0.06); noise(900 * j, 1.2, 0.14, 0.11, 'bandpass', 0, 2100 * j); tone('sine', 320 * j, 560 * j, 0.1, 0.014); },   // Geyser Pod (Bath Bomb): thrown
  wildBubbles() {   // Geyser Pod: it simmers where it landed
    if (!ready() || !gap('wildBubbles', 200)) return; const j = jitter(0.06);
    if (sample('wild-bubbles', { soft: true })) return;
    for (let i = 0; i < 7; i++) { const f = (500 + Math.random() * 700) * j; tone('sine', f, f * 1.6, 0.04, 0.03, i * 0.07 + Math.random() * 0.03); }
  },
  wildGeyser() {   // Geyser Pod: the water goes up
    if (!ready() || !gap('wildGeyser', 150)) return; const j = jitter(0.06);
    if (sample('wild-geyser')) return;
    noise(700 * j, 0.7, 0.5, 0.08, 'bandpass', 0, 2600); noise(3800 * j, 0.8, 0.35, 0.025, 'highpass', 0.08); tone('sine', 120 * j, 260 * j, 0.25, 0.05);
  },
  wildFrost() {   // Rime Bloom (Ice Cube): frost cracks open over the ground
    if (!ready() || !gap('wildFrost', 150)) return; const j = jitter(0.05);
    if (sample('wild-frost')) return;
    noise(5200 * j, 1.5, 0.02, 0.08, 'highpass'); for (let i = 0; i < 5; i++) tone('sine', (2900 + 640 * i) * j, (2500 + 560 * i) * j, 0.05, 0.016, 0.03 + i * 0.035);
  },
  wildSlide() { if (!ready() || !gap('wildSlide', 90)) return; const j = jitter(0.12); noise(3600 * j, 1.5, 0.15, 0.055, 'bandpass', 0, 1500 * j); noise(6500 * j, 4, 0.02, 0.05, 'bandpass', 0.05); },   // Rime Bloom: a bug slides on the rime
  wildGaze() {   // Elder's Gaze (Disco Ball): the eye turns to one of them: a low bowed swell, a half step sour
    if (!ready() || !gap('wildGaze', 300)) return; const j = jitter(0.03);
    for (const [f, v] of [[196, 0.035], [207.7, 0.02], [622, 0.02], [659, 0.012]]) tone('sine', f * j, f * j * 1.06, 0.42, v); noise(900 * j, 2.5, 0.35, 0.03, 'bandpass', 0, 1900 * j);
  },
  wildEmber(k = 0) { if (!ready() || !gap('wildEmber', 110)) return; const j = jitter(0.2); noise((2100 + 1500 * k) * j, 3.5, 0.02, 0.09 + 0.05 * k, 'bandpass'); noise((1500 + 900 * k) * j, 5, 0.014, 0.05 + 0.03 * k, 'bandpass', 0.035); },   // Fuse Burr (Pop Rocks): its husk ticks as it heats
  wildBurr() {   // Fuse Burr: it goes, and the spines fly
    if (!ready() || !gap('wildBurr', 60)) return; const j = jitter(0.08);
    tone('sine', 140 * j, 50, 0.26, 0.2); noise(420 * j, 0.7, 0.2, 0.14, 'lowpass', 0, 90);
    if (sample('wild-pod', { rate: 0.85, vol: 1.3 })) return;
    noise(3000 * j, 1, 0.04, 0.1, 'highpass'); for (let i = 0; i < 4; i++) noise((2300 + 500 * i) * j, 4, 0.018, 0.05, 'bandpass', 0.05 + i * 0.03);
  },
  wildSeed() { if (!ready() || !gap('wildSeed', 90)) return; const j = jitter(0.1); noise(2600 * j, 1.5, 0.018, 0.12, 'bandpass'); noise(1200 * j, 1.6, 0.2, 0.09, 'bandpass', 0.01, 2900 * j); },   // Seeker Pod (Toy Rocket): spat out, and it whirrs away
  wildSeedBurst() {   // Seeker Pod: it splits where it lands
    if (!ready() || !gap('wildSeedBurst', 60)) return; const j = jitter(0.08);
    noise(340 * j, 0.7, 0.26, 0.19, 'lowpass', 0, 75); tone('sine', 150 * j, 50, 0.25, 0.18);
    if (sample('wild-pod', { rate: 0.95, vol: 1.2 })) return;
    noise(2800 * j, 1, 0.05, 0.12, 'highpass');
  },
  wildHorn() {   // Thrumming Shell (Guitar Pick): one short note blown through it
    if (!ready() || !gap('wildHorn', 120)) return; const j = jitter(0.03);
    if (sample('wild-horn', { max: 2 })) return;
    for (const [i, f] of [233, 466, 699, 932].entries()) tone('triangle', f * j * 0.95, f * j, 0.34, 0.05 / (1 + i * 0.6)); noise(900 * j, 1.5, 0.25, 0.02, 'bandpass');
  },
  wildWard() { if (!ready() || !gap('wildWard', 200)) return; const j = jitter(0.04); tone('sine', 311 * j, 330 * j, 0.45, 0.02, 0.02); tone('sine', 466 * j, 494 * j, 0.4, 0.014, 0.06); noise(1500 * j, 2, 0.3, 0.012, 'bandpass', 0, 2600 * j); },   // Ward Glow (Night-Light): a glow comes up, no switch
  wildSwarm() { if (!ready() || !gap('wildSwarm', 160)) return; const j = jitter(0.12); for (let i = 0; i < 5; i++) tone('triangle', (1250 + 90 * (i % 2)) * j, (1330 + 90 * (i % 2)) * j, 0.016, 0.03, i * 0.019); },   // Glimmer Swarm (Fairy Lights): tiny wings
  wildPearl(acquire = false) { if (!ready() || !gap('wildPearl', 150)) return; const j = jitter(0.05), f = (acquire ? 880 : 740) * j; tone('sine', f, f * 0.995, acquire ? 0.3 : 0.12, 0.018); tone('sine', f * 2.76, f * 2.74, 0.12, 0.007); },   // Moonbeam Pearl (Magnifying Glass): a pearl's small round ring, short while its beam holds (asked for 4 to 5 times a second)
  wildNettle(k = 1) { if (!ready() || !gap('wildNettle', 300)) return; const j = jitter(0.06); noise((2600 + 900 * k) * j, 1.6, 0.11, 0.03 + 0.012 * k, 'bandpass', 0, 4200 * j); for (let i = 0; i < 2; i++) noise(5200 * j, 5, 0.01, 0.02, 'bandpass', 0.03 + i * 0.03); },   // Nettle Halo (Glow Stick): stinging leaves brush by, sharper with its charge
  wildFrond() {   // Swatting Frond (Badminton Racket): wet leaves slap the Shot away
    if (!ready() || !gap('wildFrond', 60)) return; const j = jitter(0.06);
    noise(1300 * j, 1.2, 0.07, 0.035, 'bandpass', 0, 2800 * j);
    if (sample('wild-frond')) return;
    noise(3000 * j, 0.9, 0.07, 0.07, 'bandpass', 0.02); noise(1100 * j, 1.5, 0.04, 0.06, 'bandpass', 0.02);
  },
  wildSkip(pass = 1) {   // Skipping Stone (Newton's Cradle): it skips on through, a step higher each time
    if (!ready() || !gap('wildSkip', 50)) return; const up = 1 + 0.14 * pass;
    if (sample('wild-skip', { rate: 0.9 * up, soft: true })) return;
    tone('sine', 620 * up, 1180 * up, 0.05, 0.06); noise(2100 * up, 2, 0.02, 0.05, 'bandpass');
  },
  wildFeather() { if (!ready() || !gap('wildFeather', 120)) return; const j = jitter(0.05); for (let i = 0; i < 4; i++) noise((1500 + 350 * i) * j, 1.2, 0.05, 0.13 - 0.02 * i, 'bandpass', i * 0.045, (2300 + 350 * i) * j); },   // Claim Feather (Red Envelope): it flutters up
  // Combo chime: root + fifth only (major/minor-safe) pitched above 1.5 kHz, quantized to the next 16th note of the bed.
  // When a recorded bed's root is still unset (null), plays an unpitched high glass shimmer so it never clashes.
  combo(n, { root = null, delay = 0 } = {}) {
    if (!ready()) return;
    const steps = n >= 50 ? [1, 1.5, 2, 1.5, 2] : n >= 25 ? [1, 1.5, 2, 1.5] : n >= 10 ? [1, 1.5, 2] : [1, 1.5];
    const d0 = Math.max(0, Math.min(0.15, delay || 0));
    if (n >= 50) { if (sample('combo-50', { delay: d0 })) return; }
    else if (n >= 30) { if (sample('combo-30', { delay: d0 })) return; }
    else if (n >= 10) { if (sample('combo-10', { delay: d0 })) return; }
    const j = 1 + (rng() - 0.5) * 0.02;
    if (root == null) {
      steps.forEach((_, i) => noise(2600 + i * 320, 7, 0.08, 0.03, 'bandpass', d0 + i * 0.045));
      return;
    }
    let f0 = 440 * Math.pow(2, (root - 69) / 12);
    while (f0 < 1500) f0 *= 2;
    steps.forEach((mul, i) => {
      const f = Math.min(5400, f0 * mul * j), at = d0 + i * 0.045;
      tone('triangle', f, f * 1.004, 0.2, 0.036, at);
      tone('sine', f, f, 0.14, 0.018, at + 0.008);
    });
  },
};

// Sound experiments behind URL flags (experiments.js; main.js sets them at boot, stories set them by hand). Off, nothing changes.
export const soundX = { bubblesynth: false, room: false };

// ?bubblesynth=1: the jelly's pop synthesized from its bubble's size, as a real bubble rings (van den Doel; research in the
// attack sound audit): Minnaert pitch f0·r ≈ 3.26 m/s, a damped sine rising f(t) = f0(1 + 0.1·β·t), and a tick of noise for the
// film tearing. A 6.5 mm bubble (size 1, bubbles.js RADIUS) would ring at 500 Hz, under a phone speaker, so radii shrink by
// BUBBLE_SHRINK and the pitch stays in 600 Hz to 4 kHz; each pop's size varies a little, so no two are alike.
const BUBBLE_R = 0.0065, BUBBLE_SHRINK = 0.3, BUBBLE_DAMP = 0.012, BUBBLE_LEVEL = 0.245;   // level: the recorded normal-hit pop's loudest 100 ms through a phone speaker (K-weighted, offline)
function bubblePop(r) {
  const t = now(), f0 = Math.min(4000, Math.max(600, 3.26 / (r * BUBBLE_SHRINK * (0.88 + rng() * 0.24)))) * pitch();
  const tau = Math.min(0.024, 1 / (Math.PI * f0 * BUBBLE_DAMP)), dur = Math.min(0.11, tau * 6), v = BUBBLE_LEVEL * loud;
  const env = new Float32Array(48);   // 1 ms in, e^(-t/tau) down, the last tenth faded to 0 so a cut-off never clicks
  for (let i = 1; i < 48; i++) { const x = i / 47 * dur; env[i] = v * Math.min(1, x / 0.001) * Math.exp(-x / tau) * Math.min(1, (47 - i) / 4.7); }
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.frequency.setValueAtTime(f0, t); o.frequency.linearRampToValueAtTime(f0 * (1 + 0.1 * dur / tau), t + dur);
  g.gain.setValueCurveAtTime(env, t, dur);
  o.connect(g).connect(sfxBus); o.start(t); o.stop(t + dur + 0.005);
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), n = ctx.createGain();   // the film tearing: 4 ms of high noise
  s.buffer = noiseBuf; f.type = 'highpass'; f.frequency.value = 4000;
  n.gain.setValueAtTime(v * 0.3, t); n.gain.exponentialRampToValueAtTime(0.0001, t + 0.004);
  s.connect(f).connect(n).connect(sfxBus); s.start(t, rng() * 0.4); s.stop(t + 0.006);
}

// ?room=1: one shared short room reverb under the jelly's hits and kills (never launches, music or UI): one ConvolverNode,
// mono, its impulse synthesized per act (decaying noise, its brightness and length the room's), 18 dB under the dry sound.
// Act 2's tiled bathroom is brighter and longer; act 3's bedroom short and dark; act 4's dawn room is act 1's.
// trim (dB): a darker impulse puts its energy where the hits are, so each room's send was measured to land 18 dB under them (offline).
const ROOMS = { 1: { len: 0.4, rt: 0.32, bright: 3500, trim: -5.2 }, 2: { len: 0.6, rt: 0.5, bright: 7000, trim: -2.1 }, 3: { len: 0.25, rt: 0.18, bright: 2000, trim: -6.6 } };
const ROOM_SEND = 10 ** (-18 / 20), BACKING_GAIN = 2;   // recordings reach the bus through backing at about twice their gain (newMusicBus)
let room = null, wet = null;
function roomImpulse(c, { len, rt, bright }, act) {
  const R = c.sampleRate, n = Math.round(len * R), buf = c.createBuffer(1, n, R), d = buf.getChannelData(0), pre = Math.round(0.005 * R);
  let s = 0x9e3779b1 * act | 0, a = 0, b = 0, sum = 0;
  const lo = Math.exp(-2 * Math.PI * bright / R), hi = Math.exp(-2 * Math.PI * 200 / R);   // darker above `bright`, nothing a phone can't play under 200 Hz
  for (let i = pre; i < n; i++) {
    s ^= s << 13; s ^= s >>> 17; s ^= s << 5;   // seeded per act: the same room every time
    a = a * lo + (s / 2147483648) * (1 - lo); b = b * hi + a * (1 - hi);
    d[i] = (a - b) * Math.exp(-6.91 * (i - pre) / R / rt) * Math.min(1, (n - i) / (0.1 * n)); sum += d[i] * d[i];
  }
  for (let i = pre; i < n; i++) d[i] /= Math.sqrt(sum);   // unit energy: the send and its trim set how loud the room is
  return buf;
}
function roomNow() {
  const act = +palette.slice(8) || 1;
  if (room?.act === act) return room;
  if (!room) {
    const conv = ctx.createConvolver(), synth = ctx.createGain(), rec = ctx.createGain();
    conv.normalize = false;
    try { conv.channelCount = 1; conv.channelCountMode = 'explicit'; } catch {}   // mono: half the work, and a phone's speaker is near mono anyway
    synth.connect(conv); rec.connect(conv); conv.connect(sfxBus);
    room = { conv, synth, rec };
  }
  const P = ROOMS[act] || ROOMS[1], send = ROOM_SEND * 10 ** (P.trim / 20);
  room.act = act; room.conv.buffer = roomImpulse(ctx, P, act);
  room.synth.gain.value = send; room.rec.gain.value = send * BACKING_GAIN;
  return room;
}
function inRoom(play) {
  if (!soundX.room || !ready()) return play();
  const was = wet; wet = roomNow();
  try { return play(); } finally { wet = was; }
}
for (const k of ['hit', 'heavyHit', 'kill', 'multiKill']) { const fn = sfx[k]; sfx[k] = function (...a) { return inRoom(() => fn.apply(this, a)); }; }

// The new world's Treasures (src/wild-bodies.js, content/worlds/wild.kdl): while a run asks for the 'world wild' pack, the apartment's
// sound for each of these is its new body's instead. Callers keep asking for the same sound, so there is nothing for them to know.
export const WILD_CUES = {
  gadgetSqueak: 'wildPuff', gadgetSnooze: 'wildHatch', catMeow: 'wildWings', gadgetMouse: 'wildBeetle', gadgetBrick: 'wildPod', gadgetMarble: 'wildGeode', dominoClack: 'wildSpores', swat: 'wildJaws',
  bombLob: 'wildLob', bombFizz: 'wildBubbles', geyser: 'wildGeyser', iceDrop: 'wildFrost', skid: 'wildSlide', disco: 'wildGaze', popRocksFizz: 'wildEmber', popRocksBurst: 'wildBurr', rocketLaunch: 'wildSeed', rocketBoom: 'wildSeedBurst',
  gadgetChord: 'wildHorn', gadgetLamp: 'wildWard', gadgetFairy: 'wildSwarm', gadgetFocus: 'wildPearl', gadgetAura: 'wildNettle', racketSwat: 'wildFrond', cradle: 'wildSkip', envelopeFlick: 'wildFeather',
};
for (const [k, own] of Object.entries(WILD_CUES)) { const fn = sfx[k]; sfx[k] = function (...a) { return wanted.has('world wild') ? sfx[own](...a) : fn.apply(this, a); }; }

// The jelly's own attacks (bubbles.js, and the blow in run.js): every sound they make is 30% quieter than it was (Chan: the
// attack sounds overpowered the music). Only the sfx names listed here are turned down, so Treasure, Elite and bug sounds
// that pass through the same bubble code keep their level. Use attackSfx.name(...) for these; sfx.name(...) is unchanged.
const JELLY_ATTACK = 0.7;
const JELLY_CUES = new Set(['blow', 'whiz', 'pop', 'fire', 'fireLaunch', 'fireFlare', 'fireDeath', 'fireBurn', 'elementLaunch', 'elementHit', 'lightningBig', 'chainZap', 'acidSizzle', 'windLaunch', 'windCharge', 'wind', 'iceShatter', 'bigFinish', 'crit']);
export const attackSfx = new Proxy(sfx, { get: (t, k) => JELLY_CUES.has(k) ? (...a) => quieter(JELLY_ATTACK, () => t[k](...a)) : t[k] });
