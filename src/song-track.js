// Recorded songs with a measured beat grid, for attacks that land on the beat (the Encore's floor,
// encore-floor.js). A track loops on whole bars, so its beat counts on with no slip, and answers
// beatNow() like the synthesized songs in music.js.
//
// The owner's supplied track for the Encore (assets/audio/README.md). Measured from the file: 128 BPM,
// its first beat 0.052 s in, 159 whole bars before the end; the kick drops out for bars 75 to 79 (the
// breakdown), where the floor rests; bars 32 to 39 are its drop (64 beats into the fight), where the
// waves come two at a time (by ear that is the bass dropping out: the big bass comes back at bar 48). It starts (and loops back to) `start` beats in, skipping the intro; bars
// stay counted from the file's first beat. The Encore jumps it to a named bar (`seeks`) on a bar line: its breakdown
// as the short-out ends (the kick back as its reboot field shatters), bar 44 as the last song starts (its build,
// the bass coming back at bar 48, Chan's pick by ear). A jump
// crossfades the file and never moves the beat count: the fight's beat goes only forward (SongTrack.seek).
//
// Acts 1 to 4 explore over a recorded bed (Soundza loops, AI-generated, assets/audio/credits.json) with the game's
// own drums on its beat (music.js `kit`: the track's `kit` song, Music.play's `at`). Each file was turned round to
// start on a downbeat, so `offset` is 0 and the whole file is `bars` bars; the act's synthesized song (its stage's
// `music`) plays while the file loads or if it can't. `volume`: its level under the effects (the files sit at -16 LUFS).
import { LOOK } from './look.js';

export const TRACKS = {
  act1: { url: './assets/audio/act1-deep-house.mp3', bpm: 112, offset: 0, bars: 20, quiet: [], kit: 'kit112', muffles: true, volume: 0.6, root: null },       // root: ear-check needed
  act2: { url: './assets/audio/act2-liquid-breaks.mp3', bpm: 112, offset: 0, bars: 12, quiet: [], kit: 'kit112', muffles: true, volume: 0.6, root: null },    // root: ear-check needed
  act3: { url: './assets/audio/act3-liquid-breaks.mp3', bpm: 124, offset: 0, bars: 12, quiet: [], kit: 'kit124', muffles: true, volume: 0.6, root: null },    // root: ear-check needed
  act4: { url: './assets/audio/act4-liquid-breaks.mp3', bpm: 128, offset: 0, bars: 16, quiet: [], kit: 'kit128', muffles: true, volume: 0.6, root: 40 },      // E minor (the Encore keeps its own)
  // Boss fight loops (Soundza, AI-generated), one per act's Boss (its stage's `boss.track`). No drums on top (`kit: null`: they carry their own); the
  // synthesized 'machinery' plays while one loads or if it can't. 12 bars each, from the downbeat; the Boss Warning dip (sfx.js warnDip) applies to the music bus, so it covers them.
  'boss-vacuum': { url: './assets/audio/boss-vacuum.mp3', bpm: 112, offset: 0, bars: 12, quiet: [], kit: null, volume: 0.6, root: null },
  'boss-clog': { url: './assets/audio/boss-clog.mp3', bpm: 112, offset: 0, bars: 12, quiet: [], kit: null, volume: 0.6, root: null },
  'boss-shark': { url: './assets/audio/boss-shark.mp3', bpm: 124, offset: 0, bars: 12, quiet: [], kit: null, volume: 0.6, root: null },
  // the new world's Bosses (Soundza, AI-generated). Each file has 0.2 s of the loop's end before it and 0.2 s of its start after it, so the little silence some browsers leave at an MP3's start never falls in the loop
  'music-tanglecrown': { url: './assets/audio/music-tanglecrown.mp3', bpm: 124, offset: 0.2, bars: 32, quiet: [], kit: null, volume: 0.6, root: null },
  'music-underbell': { url: './assets/audio/music-underbell.mp3', bpm: 102, offset: 0.2, bars: 28, quiet: [], kit: null, volume: 0.6, root: null },
  'music-stillclaw': { url: './assets/audio/music-stillclaw.mp3', bpm: 110, offset: 0.2, bars: 24, quiet: [], kit: null, volume: 0.6, root: null },
  'music-farbell': { url: './assets/audio/music-farbell.mp3', bpm: 128, offset: 0.2, bars: 32, quiet: [], kit: null, volume: 0.6, root: null },
  // the new world's act 4, the Morrow Sands: its own bed, padded like the Bosses' above; whole beats at the apartment's act 4 tempo, so its bugs keep their timing
  'music-sands': { url: './assets/audio/music-sands.mp3', bpm: 128, offset: 0.2, bars: 12, quiet: [], kit: 'kit128', muffles: true, volume: 0.6, root: null },
  encore: { url: './assets/audio/encore-around-the-world.mp3', bpm: 128, offset: 0.052, bars: 159, start: 64, quiet: [75, 76, 77, 78, 79], drop: [32, 33, 34, 35, 36, 37, 38, 39], root: 40, muffles: true, seeks: { reboot: 75, last: 44 }, volume: 0.45 },
};

// A bed (an act's, or a Boss's loop) is a recording the act's synthesized song gives way to: it has a `kit` key (the drums on its beat, or null for none)
export const isBed = (T) => !!T && 'kit' in T;

// Seconds until the next 16th note of a bed at `beat` and `bpm` (0 if no live beat clock)
export function nextSixteenthDelay(beat, bpm) {
  if (!Number.isFinite(beat) || !bpm) return 0;
  const frac = ((beat * 4) % 1 + 1) % 1;
  return (frac > 1e-4 ? (1 - frac) / 4 : 0) * (60 / bpm);
}

// For a music state (run.js musicState): the recording it plays (the song's own, the Encore's, or the act's bed),
// and the synthesized song with it: none beside a song's own recording (never swapped for one), the bed's drums
// once the bed plays, else the act's song (while the bed loads, or if it can't)
export const recordingOf = (st) => (TRACKS[st.song] ? st.song : TRACKS[st.track] ? st.track : null);
export const synthFor = (st, ready) => (TRACKS[st.song] ? null : ready && TRACKS[st.track] ? TRACKS[st.track].kit : st.song);

// a track's file, fetched once (it needs no audio yet, so an act can start on it as it loads). A download that
// fails is tried again after each wait in `retry` (s; a phone's flaky connection), then the failure stands
// (and the next call starts over)
const files = {};
const get = async (track, retry) => {
  for (let i = 0; ; i++) {
    try { const r = await fetch(track.url); if (!r.ok) throw new Error(`${track.url}: ${r.status}`); return await r.arrayBuffer(); }
    catch (e) { if (i >= retry.length) throw e; await new Promise((done) => setTimeout(done, retry[i] * 1000)); }
  }
};
export const fetchTrack = (track) => (files[track.url] ||= get(track, track.retry ?? [1, 3]).catch((e) => { delete files[track.url]; throw e; }));

const OPEN = 20000;   // Hz: the low-pass wide open (look.css --encore-muffle-hz: at muffle(1))
const latency = (c) => (c.outputLatency || 0) + (c.baseLatency || 0);

export class SongTrack {
  constructor(ctx, dest, track) {
    Object.assign(this, { ctx, track });
    this.out = ctx.createGain(); this.out.gain.value = 0; this.out.connect(dest);
    // a low-pass the song plays through, wide open unless muffle() closes it (the Encore behind its force field)
    // (only a track that asks for it, `muffles`: the Encore's, and the beds, hushed under an end screen)
    this.lp = track.muffles ? ctx.createBiquadFilter?.() ?? null : null; if (this.lp) { this.lp.frequency.value = OPEN; this.lp.connect(this.out); } this.muffled = 0;
    this.buffer = null; this.src = null; this.g = null; this.t0 = 0; this.from = 0; this.ducked = false; this.hushed = 1; this.volume = track.volume ?? 0.9;
    this.jumps = [];   // seek()s so far, in beat order: from beat `at` on, the file plays `shift` beats on from where the count says
  }
  get bpm() { return this.track.bpm; }
  get loopBeats() { return this.track.bars * 4 - (this.track.start || 0); }   // from `start` to the end of its last whole bar
  // fetch and decode it; false if it can't (offline, a bad file). A decode that hasn't finished within
  // `wait` s (a phone could get stuck on the 5 minute file) is started once more, and load() gives up (false)
  // after another `wait`. No decode is thrown away: whichever lands first, even after load() gave up, becomes
  // `buffer` (`loaded` settles true then), so a slow phone gets its song late rather than never
  async load() {
    if (this.buffer) return true;
    let bytes;
    try { bytes = await fetchTrack(this.track); } catch { return false; }
    const wait = (this.track.wait ?? 8) * 1000, pause = () => new Promise((done) => setTimeout(() => done('slow'), wait));
    let landed; this.loaded = new Promise((done) => { landed = done; });
    const decode = () => this.ctx.decodeAudioData(bytes.slice(0)).then((b) => b || null, () => null)   // decoding takes the bytes: decode a copy
      .then((b) => { if (b && !this.buffer) { this.buffer = b; landed(true); } return b; });
    const first = decode();
    if (await Promise.race([first, pause()]) === 'slow') await Promise.race([first, decode(), pause()]);   // keeps both: the first can still land
    return !!this.buffer;
  }
  // from `start` beats in, looping on whole bars back to there; `at`: the beat to pick up on (a boss that
  // kept its own clock while the file loaded), so beatNow() carries on from it instead of jumping back to 0
  play(at = 0) {
    if (this.src || !this.buffer) return;
    this.jumps = [];   // (a fresh play, say a second Encore on this page, starts from the file's own bars)
    const c = this.ctx, T = this.track, s = c.createBufferSource(), L = this.loopBeats;
    const p = 60 / T.bpm, lead = 0.08, loopStart = T.offset + (T.start || 0) * p;
    // (it sounds `lead` s from now, and the speakers lag `latency` more: pick up where that clock will be then)
    this.from = (Number.isFinite(at) ? at : 0) + (lead + latency(c)) / p;
    s.buffer = this.buffer; s.loop = true; s.loopStart = loopStart; s.loopEnd = T.offset + T.bars * 4 * p;
    this.g = c.createGain(); s.connect(this.g); this.g.connect(this.lp ?? this.out);
    this.t0 = c.currentTime + lead; s.start(this.t0, this.at(this.from));
    this.out.gain.setValueAtTime(0, c.currentTime); this.out.gain.linearRampToValueAtTime(this.level(), this.t0 + 0.3);
    this.src = s;
  }
  // where in the file (s) beat `beat` plays, after any jumps
  at(beat) { const L = this.loopBeats, b = beat + this.shift(beat); return this.track.offset + (this.track.start || 0) * 60 / this.bpm + (((b % L) + L) % L) * 60 / this.bpm; }
  shift(beat) { let k = 0; for (const j of this.jumps) if (beat >= j.at) k = j.shift; return k; }
  // from beat `at` (a bar line, a beat or more ahead), play the file from bar `seeks[name]` (or a bar number): the new
  // source fades in over --encore-seek-fade s as the old one fades out, both on the beat; beatNow() counts on as before
  seek(at, name) {
    const bar = typeof name === 'number' ? name : this.track.seeks?.[name];
    if (bar == null || !Number.isFinite(at)) return false;
    const L = this.loopBeats, shift = ((((bar * 4 - (this.track.start || 0)) - at) % L) + L) % L;
    this.jumps = this.jumps.filter((j) => j.at < at); this.jumps.push({ at, shift });
    if (!this.src) return true;                                  // (not playing yet: play() starts from the new place)
    const c = this.ctx, fade = LOOK.num('encore-seek-fade', 0.12), when = this.t0 + (at - this.from) * 60 / this.bpm;
    const from = Math.max(c.currentTime, when - fade / 2), old = this.src, og = this.g;
    const s = c.createBufferSource(), g = c.createGain();
    s.buffer = this.buffer; s.loop = true; s.loopStart = old.loopStart; s.loopEnd = old.loopEnd;
    s.connect(g); g.connect(this.lp ?? this.out);
    g.gain.setValueAtTime(0, from); g.gain.linearRampToValueAtTime(1, when + fade / 2);
    og.gain.setValueAtTime(1, from); og.gain.linearRampToValueAtTime(0, when + fade / 2);
    s.start(from, Math.max(0, this.at(at) - (when - from))); old.stop(when + fade);
    this.src = s; this.g = g;
    return true;
  }
  stop() { if (!this.src) return; const t = this.ctx.currentTime; this.out.gain.setTargetAtTime(0, t, 0.1); this.src.stop(t + 0.5); this.src = null; }
  // muffled by k (0 open, 1 behind a wall, more is further): the filter glides there, so opening is a sweep
  muffle(k = 0) {
    if (!this.lp || Math.abs(k - this.muffled) < 0.01) return;
    this.muffled = k; this.lp.frequency.setTargetAtTime(OPEN * Math.pow(LOOK.num('encore-muffle-hz', 700) / OPEN, k), this.ctx.currentTime, LOOK.num(k ? 'encore-muffle-close' : 'encore-muffle-open', k ? 0.08 : 0.3));
  }
  level() { return this.volume * (this.ducked ? 0.3 : 1) * this.hushed; }
  duck(on) { if (on === this.ducked) return; this.ducked = on; if (this.src) this.out.gain.setTargetAtTime(this.level(), this.ctx.currentTime, 0.2); }
  // under an end screen (run.js musicState `hush`): the bed at `--end-music-level` of its level, slowly, muffled by muffle()
  hush(on) { const k = on ? LOOK.num('end-music-level', 0.12) : 1; if (k === this.hushed) return; this.hushed = k; if (this.src) this.out.gain.setTargetAtTime(this.level(), this.ctx.currentTime, LOOK.num('end-music-fade', 0.8)); }
  // beats since it started playing, as the speakers play it; counts on across loops (null until it plays)
  beatNow() { if (!this.src) return null; const c = this.ctx; return this.from + (c.currentTime - latency(c) - this.t0) * this.bpm / 60; }
  // when its beat 0 sounds, on the audio clock (null until it plays): drums locked to it land on its beats
  zero() { return this.src ? this.t0 - this.from * 60 / this.bpm : null; }
  // the file's bar at this beat (counting on across loops)
  bar(beat) { const L = this.loopBeats, b = beat + this.shift(beat); return Math.floor(((this.track.start || 0) + (((b % L) + L) % L)) / 4); }
  // is the kick out at this beat (a breakdown): the floor rests
  quiet(beat) { return this.track.quiet.includes(this.bar(beat)); }
  // is this beat in a drop: the waves come two at a time
  drop(beat) { return !!this.track.drop?.includes(this.bar(beat)); }
}
