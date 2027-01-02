// Sound packs (src/sfx.js, docs/agents/sound.md): recorded takes by role, their synthesized fallbacks,
// when they download, and the cue log later stories use to say which cue played on which frame.
import { EASE, sfx, attackSfx, unlock as unlockAudio, loadPack, wantPacks, freeVoices, sample, cueLog, audio, heardAt } from '../sfx.js';
import { TIMED_WORDS } from '../words.js';
import * as THREE from 'three';
import { G, V, ok, roachAt, setupFight, startVacuum, story, stub, withElement, fresh, tp, step, spawn, near, spy, tangleFight, underFight, stillFight, bellFight } from './kit.js';
import { soundOf } from '../surfaces.js';
import { TYPE_PICK, SEEN_JELLIES_KEY, openTypes } from '../jelly-types.js';
import { STAGES } from '../stages.js';
import { bus } from '../events.js';
import { OpeningVoice } from '../opening-voice.js';

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let copies = 0;
// a sfx.js of its own, never unlocked: what a page that hasn't had its first tap yet has
const freshSfx = () => import(`../sfx.js?copy=${++copies}`);
const packList = () => fetch('/assets/audio/packs.json').then((r) => r.json());
// count the audio files fetched (and optionally answer some with a 404)
function watchFetch(missing = () => false) {
  const got = [], real = window.fetch.bind(window);
  stub(window, 'fetch', (url, ...rest) => {
    const u = String(url);
    if (u.includes('/assets/audio/')) got.push(u.replace(/.*\/assets\/audio\//, ''));
    return missing(u) ? Promise.resolve(new Response('', { status: 404 })) : real(url, ...rest);
  });
  return got;
}

// watch the packs' takes start (and the ones let go early stop) on `ctx`: each { when, from, len, rate, stop, buffer }
function watchTakes(ctx) {
  const takes = [], make = ctx.createBufferSource.bind(ctx);
  stub(ctx, 'createBufferSource', () => {
    const s = make(), start = s.start.bind(s), stop = s.stop.bind(s);
    s.start = (when, from, len) => { if (s.buffer?.duration > 2) takes.push(s.take = { when, from, len, rate: s.playbackRate.value, stop: null, buffer: s.buffer }); return start(when, from, len); };   // the pack's takes (every pack runs over 2 s), not synthesized noise
    s.stop = (when) => { if (s.take) s.take.stop = when; return stop(when); };
    return s;
  });
  // the most voices held at once: each take from where it starts to where it ends, or is let go (its fade, EASE and 2 ms, starts then)
  takes.most = (list = takes) => Math.max(0, ...list.map((a) => list.filter((b) => b.when <= a.when && a.when < (b.stop != null ? b.stop - EASE - 0.002 : b.when + b.len / b.rate)).length));
  return takes;
}

story('sound/nothing-downloads-before-sound-is-on', {
  about: 'No audio file downloads before the first tap turns sound on, nor while sound is muted; turning it on downloads the packs the run wants (here the Lightning Jelly\'s).',
  setup() { setupFight(); },
  async play() {
    const S = await freshSfx(), got = watchFetch();
    S.wantPacks('act 1', 'jelly lightning');
    await wait(50);
    const beforeTap = got.length;
    S.setMuted(true); S.unlock();
    await wait(100);
    const whileMuted = got.length;
    S.setMuted(false);
    const loaded = await S.loadPack('jelly-lightning');
    const after = [...got];
    await S.audio()?.ctx.close();
    return ok(beforeTap === 0 && whileMuted === 0 && loaded && after.includes('packs.json') && after.includes('jelly-lightning.mp3'), { beforeTap, whileMuted, loaded, after });
  },
});

story('sound/a-missing-pack-plays-the-synthesized-sound', {
  about: 'A sound pack that fails to download (a 404) leaves its roles on their synthesized sounds: a lightning hit still sounds, synthesized, and no recorded take plays.',
  setup() { setupFight(); },
  async play() {
    const S = await freshSfx();
    watchFetch((u) => u.endsWith('/jelly-lightning.mp3'));
    S.unlock();
    const loaded = await S.loadPack('jelly-lightning'), { ctx } = S.audio();
    let synth = 0;
    const osc = ctx.createOscillator.bind(ctx);
    stub(ctx, 'createOscillator', () => { synth++; return osc(); });
    const log = S.cueLog(() => 0);
    S.sfx.elementHit('lightning');
    S.cueLog(null);
    await ctx.close();
    return ok(!loaded && synth > 0 && log.some((c) => c.cue === 'elementHit') && !log.some((c) => c.recorded), { loaded, synth, log });
  },
});

story('sound/boss-warning-dips-the-music-a-little', {
  about: "A Boss's wind-up sound (the Vacuum's charge, suction and spin, the cat's wind-up, a roll's) dips the act's music bed to --warning-dip briefly (a repeat extends the dip, it never deepens it); a sound that is not a Boss Warning (a coin pick-up) does not.",
  setup() { setupFight(); },
  async play() {
    const S = await freshSfx(), ramps = [], Real = AudioParam.prototype.linearRampToValueAtTime;
    S.unlock();
    const ctx = S.audio()?.ctx;
    stub(AudioParam.prototype, 'linearRampToValueAtTime', function (v, t) { ramps.push([v, t - ctx.currentTime]); return Real.call(this, v, t); });
    S.sfx.goldCoin();
    const coin = ramps.some(([v]) => v === S.warnDip.level);
    S.sfx.vacSpin(3);
    const dip = ramps.find(([v]) => v === S.warnDip.level);
    S.sfx.vacSpin(3);
    const deeper = ramps.filter(([v]) => v < S.warnDip.level).length;
    const long = ramps.filter(([v, t]) => v === 1 && t > 1).length;
    ramps.length = 0; S.sfx.bossWind();                    // a pack's wind-up (bossWind) takes the same dip
    const wind = ramps.some(([v]) => v === S.warnDip.level);
    await ctx?.close();
    return ok(wind && !coin && !!dip && long === 0 && deeper === 0 && S.warnDip.level >= 0.56 && S.warnDip.level < 0.77, { wind, coin, dip, long, deeper, level: S.warnDip.level });
  },
});

story('sound/mixes-30-ms-ahead-so-a-busy-moment-does-not-crackle', {
  about: 'The audio context is made with a 30 ms latency hint instead of the smallest buffer, so a busy moment on the audio thread has room before it reaches the speakers (a missed buffer is the crackle).',
  setup() { setupFight(); },
  async play() {
    const asked = [], Real = window.AudioContext;
    stub(window, 'AudioContext', class extends Real { constructor(o) { asked.push(o); super(o); } });
    const S = await freshSfx();
    S.unlock();
    const ctx = S.audio()?.ctx, hint = asked[0]?.latencyHint;
    await ctx?.close();
    return ok(asked.length === 1 && hint === 0.03 && S.AUDIO_AHEAD === 0.03, { asked, baseLatency: ctx?.baseLatency });
  },
});

story('sound/wobbling-sounds-fade-out-without-a-pop', {
  about: "The sounds with a wobble in their loudness (the Vacuum's suck and brushes, the millipede's rev) end in silence: the wobble fades with the sound instead of playing on after it and being cut off with a pop.",
  setup() { setupFight(); },
  async play() {
    const S = await freshSfx(), R = 16000, tails = {};
    for (const [name, play] of Object.entries({
      vacSuction: (s) => s.vacSuction(1.5), vacBrushes: (s) => s.vacBrushes(1.2),
      milliRev: (s) => s.milliRev(1),
    })) {
      const oc = new OfflineAudioContext(1, R * 2.5, R), { when } = S.preview(oc, oc.destination);
      when(0.05); play(S.sfx);
      const d = (await oc.startRendering()).getChannelData(0);
      let peak = 0, end = 0;
      for (let i = 0; i < d.length; i++) { const a = Math.abs(d[i]); peak = Math.max(peak, a); if (a > 1e-5) end = i; }
      let tail = 0;
      for (let i = end - R * 0.003; i <= end; i++) tail = Math.max(tail, Math.abs(d[i]));
      tails[name] = +(tail / peak).toFixed(4);   // the loudest of its last 3 ms, against its peak: a pop is a sound cut off loud
    }
    return ok(Object.values(tails).every((k) => k < 0.05), { tails });
  },
});

story('sound/every-role-has-a-synthesized-sound', {
  about: 'Every recorded role in assets/audio/packs.json has a synthesized sound behind it: with no pack loaded, its cue (the sfx call that plays it) still makes sound.',
  setup() { setupFight(); },
  async play() {
    const S = await freshSfx(), packs = await packList();
    const oc = new OfflineAudioContext(1, 48000, 48000), dest = oc.createGain();
    dest.connect(oc.destination);
    const { when } = S.preview(oc, dest);
    let made = 0;
    for (const k of ['createOscillator', 'createBufferSource']) { const real = oc[k].bind(oc); oc[k] = () => { made++; return real(); }; }
    const silent = [];
    let t = 0;
    for (const P of Object.values(packs)) if (!P.player) for (const [role, r] of Object.entries(P.roles)) {   // (one with a `player` is played by that file, over its own: coast/farbell-sound-…)
      when(t += 0.5); made = 0;
      S.sfx[r.cue[0]](...r.cue.slice(1));
      if (!made) silent.push(role);
    }
    const roles = Object.values(packs).filter((P) => !P.player).flatMap((P) => Object.keys(P.roles));
    return ok(roles.length > 0 && !silent.length, { roles, silent });
  },
});

story('sound/cue-log-says-which-cue-played-on-which-frame', {
  about: 'The cue log notes every sfx call and every recorded take with the frame it came on: a lightning shot\'s launch and its recorded launch take on the frame it leaves, its hit and recorded hit take on the frame it lands.',
  setup() { setupFight({ bubbles: false, lash: false }); roachAt(0, -0.18); },
  async play() {
    unlockAudio();
    const loaded = await loadPack('jelly-lightning');
    await wait(400);   // past the repeat gaps of earlier stories' sounds
    const { run, player } = G(), B = run.bubbles;
    withElement('lightning');
    let frame = 0;
    const log = cueLog(() => frame);
    B.elementVolley('lightning', run.mods.element.lightning, player.position.clone().add(V(0, 0.06, 0)), run.S, run.mods);
    for (frame = 1; frame < 90 && B.list.length; frame++) { B.fly(1 / 60, run.S, run.mods); B.effects(1 / 60, run.S); }
    cueLog(null);
    const at = (cue, recorded) => log.find((c) => c.cue === cue && !!c.recorded === recorded)?.frame;
    const f = { launch: at('elementLaunch', false), launchTake: at('lightning-launch', true), hit: at('elementHit', false), hitTake: at('lightning-chain', true) };
    return ok(loaded && f.launch === 0 && f.launchTake === 0 && f.hit > 0 && f.hitTake === f.hit, { loaded, ...f });
  },
});

story('sound/takes-line-up-by-their-peak-and-danger-keeps-two-voices', {
  about: 'A recorded take asked to peak at a moment starts early by its measured peak, so its peak lands on it; ordinary sounds use at most 8 of the 10 recorded voices (a 9th takes over the oldest, so the newest is heard), and the last 2 are kept for hostile build-ups and hits on the jelly, which no ordinary sound takes over.',
  setup() { setupFight(); },
  async play() {
    unlockAudio();
    const loaded = await loadPack('jelly-lightning'), { ctx } = audio(), packs = await packList();
    await wait(2000);   // every recorded voice from earlier stories has rung out
    const started = watchTakes(ctx);
    const peakAt = ctx.currentTime + 0.5;
    sample('lightning-chain', { peakAt });
    const first = started[0], take = packs['jelly-lightning'].roles['lightning-chain'].takes.find((t) => Math.abs(t.start - first?.from) < 0.06);
    const lands = first && take ? +(first.when + take.peak / first.rate - peakAt).toFixed(4) : null;
    for (let i = 0; i < 10; i++) sample('lightning-chain');
    const sounding = () => started.filter((t) => t.stop === null).length;
    const ordinary = sounding(), played = started.length;
    for (let i = 0; i < 5; i++) sample('lightning-chain', { urgent: true });
    const all = sounding(), urgent = started.length - played;
    for (let i = 0; i < 3; i++) sample('lightning-chain');
    const after = sounding(), urgentKept = started.slice(played, played + urgent).every((t) => t.stop === null);
    return ok(loaded && lands !== null && Math.abs(lands) < 0.002 && played === 11 && ordinary === 8 && urgent === 2 && all === 10 && after === 10 && urgentKept,
      { loaded, lands, played, ordinary, urgent, all, after, urgentKept });
  },
});

story('sound/jelly-core-sounds-play-recorded-and-the-vacuum-shield-does-not', {
  about: 'With the core and rewards packs in, the bubble\'s blow, pop (small and big), hit, heavy hit, multikill, a crit, a small and a large bug dying, a jump, a land, hurt and the jelly\'s Shield (up, hit, break) each play a recorded take; the Vacuum\'s Shield and a bug\'s own pop stay synthesized.',
  setup() { setupFight(); },
  async play() {
    unlockAudio();
    // Test the shared fallback by itself, even if a Normal Jelly run already loaded its own sounds.
    const S = await freshSfx(), { sfx, cueLog } = S;
    S.unlock();
    const loaded = await S.wantPacks(), packs = await packList();
    await wait(400);   // past the repeat gaps of earlier stories' sounds
    const calls = [['blow'], ['hit'], ['heavyHit'], ['multiKill'], ['pop', false], ['pop', true], ['crit'], ['kill', 1], ['kill', 1.6], ['jump'], ['land', 0.5], ['hurt'], ['shieldReady'], ['shieldHit', true], ['shieldBreak', true]];
    const played = [];
    for (const [cue, ...args] of calls) {
      const log = cueLog(() => 0);
      sfx[cue](...args);
      cueLog(null);
      played.push(log.filter((c) => c.recorded).map((c) => c.cue).join());
      await wait(130);   // past the 90 to 150 ms repeat gaps, and the voices
    }
    const log = cueLog(() => 0);
    sfx.shieldHit();   // the Vacuum's Shield
    sfx.shieldBreak();
    cueLog(null);
    await wait(40);
    const own = cueLog(() => 0);
    sfx.pop(false, true);   // the Bull's little bulls: a bug's own pop
    cueLog(null);
    const vacuum = log.filter((c) => c.recorded).length + own.filter((c) => c.recorded).length;
    const want = ['bubble-blow', 'bubble-hit', 'heavy-hit', 'multikill', 'bubble-pop', 'bubble-pop-big', 'crit', 'kill', 'kill-big', 'jump', 'land', 'hurt', 'shield-up', 'shield-hit', 'shield-break'];
    await S.audio()?.ctx.close();
    const jump = packs.core.roles.jump.vol;
    return ok(loaded && played.join('|') === want.join('|') && vacuum === 0 && jump <= 0.1, { loaded, played, vacuum, jump });
  },
});

story('sound/hit-weight-follows-damage-without-doubling-finishes', {
  about: 'A hit taking a third of maximum Health sounds heavy. A damage tick plays no thud. Crits and killing blows skip the ordinary hit, and two kills share one cascade.',
  setup() { setupFight(); },
  async play() {
    const heard = [], { enemies } = G();
    for (const cue of ['hit', 'heavyHit', 'kill', 'multiKill']) stub(sfx, cue, () => heard.push(cue));
    const a = roachAt(0, -0.18), b = roachAt(0.12, -0.18);
    enemies.applyDamage(a, 1);
    enemies.applyDamage(a, a.maxHp / 3);
    enemies.applyDamage(a, 1, '#fff', null, { crit: true });
    enemies.applyDamage(b, b.maxHp / 3, '#fff', null, { tick: true });
    enemies.applyDamage(a, a.hp);
    enemies.applyDamage(b, b.hp);
    await Promise.resolve();
    return ok(heard.join() === 'hit,heavyHit,multiKill', { heard });
  },
});

story('sound/ordinary-deaths-share-one-cascade-per-burst', {
  about: 'One ordinary death keeps its size. Several together play only the cascade, and each combat role rotates four takes.',
  setup() { setupFight(); },
  async play() {
    const S = await freshSfx(), packs = await packList(), heard = [];
    stub(S.sfx, 'kill', (size) => heard.push(size));
    stub(S.sfx, 'multiKill', () => heard.push('cascade'));
    S.queueKill(false);
    await Promise.resolve();
    S.queueKill(true);
    await Promise.resolve();
    S.queueKill(false); S.queueKill(true); S.queueKill(false);
    await Promise.resolve();
    const roles = ['bubble-hit', 'heavy-hit', 'crit', 'kill', 'kill-big', 'multikill'];
    return ok(heard.join() === '1,1.6,cascade' && roles.every((r) => packs.core.roles[r].takes.length === 4), { heard });
  },
});

story('sound/everyday-sounds-leave-voices-for-the-rarer-ones', {
  about: 'The sounds that come in swarms (bubble pop, hit, kill, blow) sound at most 2 takes each and never take the last 2 ordinary voices: each new one takes over its own oldest voice, so every one is heard, and with a swarm sounding a lightning chain still gets its voice.',
  setup() { setupFight(); },
  async play() {
    unlockAudio();
    const loaded = (await loadPack('core')) && (await loadPack('jelly-lightning')), { ctx } = audio();
    await wait(2000);   // every recorded voice from earlier stories has rung out
    const started = watchTakes(ctx);
    const every = { soft: true, max: 2 };
    for (let i = 0; i < 3; i++) for (const role of ['bubble-pop', 'bubble-hit', 'kill', 'crit']) sample(role, every);
    const swarm = started.filter((t) => t.stop === null).length, played = started.length;
    sample('lightning-chain');
    return ok(loaded && played === 12 && swarm === 6 && started.length === 13 && started.at(-1).stop === null, { loaded, played, swarm, after: started.length });
  },
});

story('sound/recordings-keep-their-level-through-one-path', {
  about: 'An ordinary recorded take reaches the effects bus once, through the bass shelf and a gain of 2, so it plays as loud as when it went both straight and through the shelf: rendered offline, a take is twice (+6 dB, within 1 dB) as loud as the same take played urgent (straight to the bus).',
  setup() { setupFight(); },
  async play() {
    const S = await freshSfx();
    S.unlock();
    const live = S.audio().ctx;
    try {
      const loaded = await S.loadPack('core'), R = 48000, rms = [];
      for (const urgent of [false, true]) {
        const oc = new OfflineAudioContext(1, R * 0.5, R), { when } = S.preview(oc, oc.destination);
        S.freeVoices(); when(0.02);
        S.sample('bubble-hit', { index: 0, steady: true, urgent });
        const d = (await oc.startRendering()).getChannelData(0);
        let e = 0;
        for (let i = 0; i < d.length; i++) e += d[i] * d[i];
        rms.push(Math.sqrt(e / d.length));
      }
      const db = +(20 * Math.log10(rms[0] / rms[1])).toFixed(2);
      return ok(loaded && rms[1] > 0 && Math.abs(db - 6.02) < 1, { loaded, db });
    } finally { S.freeVoices(); await live.close(); }
  },
});

story('sound/a-capped-hit-takes-over-its-oldest-voice', {
  about: 'A third bubble hit while 2 already sound (its cap) is heard, not skipped: the oldest of the 2 fades out over 60 ms (at 10 ms it was heard as a cut) from the moment the new one starts, and an urgent sound (a hit on the jelly) is never taken over.',
  setup() { setupFight(); },
  async play() {
    unlockAudio();
    const loaded = (await loadPack('core')) && (await loadPack('rewards')), { ctx } = audio();
    await wait(2000);   // every recorded voice from earlier stories has rung out
    const started = watchTakes(ctx), every = { soft: true, max: 2 };
    const said = [0, 1, 2].map(() => sample('bubble-hit', every));
    const [a, b, c] = started, fade = a?.stop !== null ? +(a.stop - c.when).toFixed(4) : null, newest = b?.stop === null && c?.stop === null;
    for (let i = 0; i < 10; i++) sample('hurt', { urgent: true });
    const urgent = started.slice(3).filter((t) => t.stop === null).length;
    for (let i = 0; i < 6; i++) sample('bubble-hit', every);
    const hurtKept = started.slice(3, 3 + urgent).every((t) => t.stop === null);
    return ok(loaded && said.every(Boolean) && started.length >= 3 && fade !== null && fade > 0.05 && fade < 0.08 && newest && urgent > 0 && hurtKept,
      { loaded, said, fade, newest, urgent, hurtKept });
  },
});

story('sound/steps-and-wingbeats-cut-nothing-off', {
  about: 'The small sounds of moving about (an Elite\'s wingbeats and steps, a swim stroke) yield: a third wingbeat over 2 is skipped and cuts neither, and none takes a voice the jelly\'s attack is using. What matters is heard all the same with every everyday voice busy: the jelly\'s hit, over one of theirs, and a Boss\'s pod landing, its hurt, a dust patch laid and the Veilcrane\'s stamp, over the jelly\'s own.',
  setup() { setupFight(); },
  async play() {
    const S = await freshSfx();
    S.unlock();
    const { ctx } = S.audio(), { sfx: X } = S, tentacle = () => { for (const r of ['tentacle-hit', 'tentacle-hit', 'tentacle-launch', 'tentacle-launch', 'tentacle-kill', 'tentacle-kill']) S.sample(r, { soft: true, max: 2 }); };
    try {
      const loaded = (await Promise.all(['elite-gloamwing', 'elite-veilcrane', 'elite-wickmother', 'elite-barrowback', 'boss-tanglecrown', 'jelly-tentacle', 'world'].map((p) => S.loadPack(p)))).every(Boolean);
      const run = async (...plays) => { S.freeVoices(); await wait(150); const at = started.length; for (const play of plays) { play(); clock += 1000; } return started.slice(at).map((t) => (t.stop === null ? 1 : 0)).join(''); };
      const started = watchTakes(ctx); let clock = performance.now();
      const flap = () => X.gloamFlap(), launch = () => S.sample('tentacle-launch', { soft: true, max: 2 }), hit = () => S.sample('tentacle-hit', { soft: true, max: 2 });
      performance.now = () => clock;   // (past every repeat gap)
      const own = await run(flap, flap, flap), others = await run(tentacle, flap, () => X.wickStep(), () => X.swim()), hits = await run(launch, flap, flap, () => X.wickStep(), () => X.swim(), () => X.barrowStep(), hit);   // (the launch is the oldest, and stays)
      const heard = {}; for (const [cue, ...args] of [['tanglePod'], ['tangleHurt'], ['gloamDust'], ['craneStep', 1, true]]) heard[cue] = await run(tentacle, () => X[cue](...args));
      return ok(loaded && own === '11' && others === '111111' && hits === '1011111' && Object.values(heard).every((h) => h === '0111111'), { loaded, own, others, hits, ...heard });
    } finally { delete performance.now; S.freeVoices(); await ctx.close(); }
  },
});

story('sound/a-voice-on-its-way-out-is-not-turned-up-again', {
  about: 'A fireball\'s flight that is fading after its hit, taken over by the next launch, goes on fading: it is not brought back to full first, which was a short burst.',
  setup() { setupFight(); },
  async play() {
    const S = await freshSfx();
    S.unlock();
    const { ctx } = S.audio();
    try {
      const loaded = await S.loadPack('jelly-fire'), started = watchTakes(ctx), raised = [], { setValueAtTime } = AudioParam.prototype;
      const fly = () => S.sample('fire-flight', { max: 3 }), stops = []; let clock = performance.now(); performance.now = () => (clock += 1000);   // (past every repeat gap)
      for (let i = 0; i < 3; i++) stops.push(S.sfx.fireLaunch());
      const from = ctx.currentTime, heard = async (s) => { for (let i = 0; i < 400 && ctx.currentTime < from + s; i++) await wait(5); };   // (the sound's own clock: it runs behind on a busy machine)
      delete performance.now; await heard(0.15);
      stops[0]?.(); const n = started.length, cut = ctx.currentTime; await heard(cut - from + 0.012);
      stub(AudioParam.prototype, 'setValueAtTime', function (v, ...a) { if (v > 0) raised.push(v); return setValueAtTime.call(this, v, ...a); });
      fly();
      return ok(loaded && n === 3 && typeof stops[0] === 'function' && started.length === 4 && !raised.length, { loaded, n, after: started.length, raised });
    } finally { delete performance.now; S.freeVoices(); await ctx.close(); }
  },
});

story('sound/what-voices-share-is-unplugged-with-the-last', {
  about: 'Every sound effect made of several voices through one filter, tremolo or envelope unplugs what they share when the last of them ends, and not before: left in, Chrome goes on working at it, and a long fight\'s worth makes the sound skip.',
  setup() { setupFight(); },
  async play() {
    const S = await freshSfx(), oc = new OfflineAudioContext(2, 16000, 16000), into = new Map(), ends = new Map(), kept = new Set(), early = new Set();
    const { when } = S.preview(oc, oc.destination), { connect, disconnect } = AudioNode.prototype, { stop } = AudioScheduledSourceNode.prototype; let name = '', t = 0, shared = 0;
    stub(AudioNode.prototype, 'connect', function (to, ...a) { if (to instanceof AudioNode) into.set(to, [...(into.get(to) || []), this]); return connect.call(this, to, ...a); });
    stub(AudioScheduledSourceNode.prototype, 'stop', function (at = 0) { ends.set(this, at); return stop.call(this, at); });
    const last = (n) => Math.max(ends.get(n) ?? 0, ...(into.get(n) || []).map(last));   // when all that feeds a node is over
    let now = 0; const out = new Set();
    stub(AudioNode.prototype, 'disconnect', function (...a) { out.add(this); if (last(this) > now + 0.03) early.add(name); return disconnect.apply(this, a); });   // (a tremolo's own wobble may run on 20 ms)
    const makes = ['createGain', 'createBiquadFilter', 'createWaveShaper', 'createStereoPanner'], made = [];
    for (const k of makes) { const make = oc[k].bind(oc); stub(oc, k, (...a) => { const n = make(...a); made.push(n); return n; }); }
    for (name in S.sfx) for (const args of [[], [true], ['wake'], ['angry'], ['well'], ['heartbreak'], [1, true]]) {
      if (typeof S.sfx[name] !== 'function') continue;
      into.clear(); ends.clear(); out.clear(); made.length = 0; when(t += 10); await 0;
      performance.now = () => t * 1000;   // (past every repeat gap)
      try { S.sfx[name](...args); } catch { continue; } finally { delete performance.now; }   // (caught: not arguments it takes)
      for (const [src, at] of [...ends].sort((a, b) => a[1] - b[1])) { now = at; src.dispatchEvent(new Event('ended')); }
      for (const n of made) if ((into.get(n) || []).length > 1) { shared++; if (!out.has(n)) kept.add(name); }
    }
    return ok(shared > 100 && !kept.size && !early.size, { shared, kept: [...kept], early: [...early] });
  },
});

story('sound/a-take-holds-its-voice-only-while-heard', {
  about: 'A recorded take plays (and holds its voice) only to where it falls below -60 dB of its peak, not through the fade and gap after it: every take is played no longer than its listed length, the part left off is below -60 dB, and long-tailed takes (lightning\'s thunder) are played shorter.',
  setup() { setupFight(); },
  async play() {
    unlockAudio();
    const loaded = (await loadPack('jelly-lightning')) && (await loadPack('lightning')), { ctx } = audio(), packs = await packList();
    await wait(1500);
    const started = watchTakes(ctx), bad = [], cut = [];
    for (const role of ['lightning-launch', 'lightning-chain', 'lightning-big']) {
      for (const [i, listed] of packs[role === 'lightning-big' ? 'lightning' : 'jelly-lightning'].roles[role].takes.entries()) {
        sample(role, { index: i, urgent: true }); freeVoices();
        const t = started.at(-1), d = t.buffer.getChannelData(0), R = t.buffer.sampleRate;
        let peak = 0, left = 0;
        for (let k = Math.round(t.from * R); k < Math.round((t.from + t.len) * R); k++) peak = Math.max(peak, Math.abs(d[k]));
        for (let k = Math.round((t.from + t.len) * R); k < Math.round((listed.start + listed.length) * R); k++) left = Math.max(left, Math.abs(d[k]));
        if (t.len > listed.length + 1e-6 || left > peak * 0.0011) bad.push({ role, i, len: t.len, listed: listed.length, left: left / peak });
        cut.push(+(listed.length - t.len).toFixed(3));
      }
    }
    return ok(loaded && !bad.length && Math.max(...cut) > 0.02, { loaded, bad, cut });
  },
});

story('sound/rewards-play-recorded-before-a-run-starts', {
  about: 'Unlock loads shared cues and Act 1 music. The four act palettes play their own reward notes, without changing XP playback speed or leaving stale palettes.',
  setup() { setupFight(); },
  async play() {
    const S = await freshSfx(), packs = await packList(), missing = [], rates = [];
    S.unlock();
    try {
      if (!await S.wantPacks()) return ok(false, { load: 'unlock' });
      const { ctx } = S.audio(), make = ctx.createBufferSource.bind(ctx);
      stub(ctx, 'createBufferSource', () => {
        const src = make(), start = src.start.bind(src);
        src.start = (...args) => { rates.push(src.playbackRate.value); return start(...args); };
        return src;
      });
      const log = S.cueLog(() => 0);
      for (const act of [1, 2, 3, 4, 1]) {
        if (act !== 1 || log.length) {
          if (!await S.wantPacks('act ' + act)) missing.push('load ' + act);
        }
        const name = 'palette-' + act;
        for (const [role, { cue }] of Object.entries(packs[name].roles)) {
          S.freeVoices();
          if (['xp', 'heal'].includes(cue[0])) await wait(cue[0] === 'heal' ? 620 : 65);
          S.sfx[cue[0]](...cue.slice(1));
          const last = log.at(-1);
          if (last?.pack !== name || last.cue !== role) missing.push([name, role]);
        }
      }
      for (const [role, { cue }] of Object.entries(packs.rewards.roles)) {
        S.freeVoices();
        if (cue[0] === 'hurt') await wait(175);
        S.sfx[cue[0]](...cue.slice(1));
        if (log.at(-1)?.cue !== role) missing.push(role);
      }
      S.sfx.spinTick([]);
      S.freeVoices();
      rates.length = 0;
      await wait(75);
      S.sfx.xp(0); await wait(75); S.sfx.xp(8);
      const notes = log.filter(c => c.cue === 'xp-pickup').slice(-2).map(c => c.take);
      return ok(!missing.length && notes.join() === '0,8' && rates.length === 2 && rates.every(v => v === 1), { missing, notes, rates });
    } finally { S.cueLog(null); await S.audio()?.ctx.close(); }
  },
});

story('sound/effects-sit-a-fifth-quieter-than-the-music', {
  about: 'Sound effects play through their own bus at 0.56 (30% below the old 0.8) into the master the music shares, so effects are quieter and the music is untouched; muting still silences both.',
  setup() { setupFight(); },
  async play() {
    const edges = [], real = AudioNode.prototype.connect;
    stub(AudioNode.prototype, 'connect', function (dest, ...rest) { edges.push([this, dest]); return real.call(this, dest, ...rest); });
    const S = await freshSfx();
    S.unlock();
    const A = S.audio();
    const bus = edges.find(([, d]) => d === A.master)?.[0];   // the node feeding master: the effects' bus
    edges.length = 0;
    S.sfx.pop(false, true);
    S.sfx.hurt();
    const toBus = edges.filter(([, d]) => d === bus).length, toMaster = edges.filter(([, d]) => d === A.master).length;
    const level = bus?.gain.value, masterGain = A.master.gain.value;
    S.setMuted(true);
    const muted = A.master.gain.value;
    S.setMuted(false);
    return ok(Math.abs(level - 0.56) < 1e-6 && toBus > 0 && toMaster === 0 && Math.abs(masterGain - 0.55) < 1e-6 && muted === 0, { level, toBus, toMaster, masterGain, muted });
  },
});

story('sound/the-encore-moves-each-make-their-own-sound', {
  about: 'Each synthesized cue of the Encore\'s new moves (record scratch, throw, stick and shatter, floor slam, flame jet, wall swell and crack, bow exhale, crowd cheer, vault whoosh, landing thud, crowd rise, wall shove) makes sound, with the audio running.',
  setup() { setupFight(); },
  async play() {
    const S = await freshSfx();
    const oc = new OfflineAudioContext(1, 48000, 48000), dest = oc.createGain();
    dest.connect(oc.destination);
    const { when } = S.preview(oc, dest);
    let made = 0;
    for (const k of ['createOscillator', 'createBufferSource']) { const real = oc[k].bind(oc); oc[k] = () => { made++; return real(); }; }
    const cues = ['recordScratch', 'recordThrow', 'recordStick', 'recordShatter', 'floorSlam', 'flameJet', 'wallSwell', 'wallShield', 'bowExhale', 'crowdCheer', 'crowdClap', 'crowdChant', 'vaultWhoosh', 'landThud', 'crowdRise', 'wallShove'], made_ = {};
    let t = 0;
    for (const c of cues) { when(t += 0.5); made = 0; S.sfx[c](); made_[c] = made; }
    const silent = cues.filter((c) => !made_[c]);
    return ok(!silent.length, { made: made_, silent });
  },
});

story('sound/reward-spin-sounds', {
  about: 'The reward spin sounds: the lever clunk, one ticking voice for the whole roll (a dense schedule is thinned and never one node per cell; [] silences it), and a reel thunk for every rarity, each audible.',
  setup() { setupFight(); },
  async play() {
    const S = await freshSfx(), R = 16000, out = {};
    const render = async (name, play) => {
      const oc = new OfflineAudioContext(1, R * 2, R), { when } = S.preview(oc, oc.destination);
      const make = oc.createBufferSource.bind(oc);
      let sources = 0;
      stub(oc, 'createBufferSource', () => { sources++; return make(); });
      when(0.05); play(S.sfx);
      const d = (await oc.startRendering()).getChannelData(0);
      let peak = 0, late = 0, fast = 0;
      for (let i = 0; i < d.length; i++) { const a = Math.abs(d[i]); peak = Math.max(peak, a); if (i > R * 1.2) late = Math.max(late, a); if (i > R * 0.3 && i < R * 0.8) fast = Math.max(fast, a); }
      out[name] = { peak: +peak.toFixed(3), sources, late: +late.toFixed(4), fast: +fast.toFixed(4) };
    };
    const dense = Array.from({ length: 200 }, (_, i) => 0.1 + i * 0.004), slow = [1.3, 1.5];
    await render('lever', (s) => s.spinLever());
    await render('ticks', (s) => s.spinTick([dense, slow]));
    await render('cancelled', (s) => { s.spinTick([dense, slow]); s.spinTick([]); });
    for (let t = 0; t < 4; t++) await render(`stop${t}`, (s) => s.spinStop(t));
    const o = out;
    return ok(o.lever.peak > 0.01 && o.ticks.peak > 0.01 && o.ticks.sources === 1 && o.ticks.late > 0.002 && o.ticks.fast > 0.005
      && o.cancelled.peak < 0.002 && [0, 1, 2, 3].every((t) => o[`stop${t}`].peak > 0.01), out);
  },
});

// ---- Room tone (src/ambience.js) ------------------------------------------------------------
const ROOM = { off: false, boss: false, intensity: 0, paused: false, dawn: 0 };
async function renderBed(act, state = {}, secs = 5) {
  const { Ambience } = await import('../ambience.js'), R = 16000, oc = new OfflineAudioContext(1, R * secs, R);
  const A = new Ambience(oc, oc.destination);
  const listen = () => A.update(0.1, { ...ROOM, act, ...state }, { x: 3, z: 3, rx: 1, rz: 0 });   // ten times a second, as in play: its slow swells are set then
  A.once = () => false;   // the bed alone
  listen(); for (let t = 0.1; t < secs; t += 0.1) oc.suspend(t).then(() => { listen(); oc.resume(); });
  const d = (await oc.startRendering()).getChannelData(0), from = R * 2;
  let sum = 0, peak = 0, high = 0, bad = 0;
  for (let i = from; i < d.length; i++) { const a = d[i]; if (!Number.isFinite(a)) bad++; sum += a * a; peak = Math.max(peak, Math.abs(a)); high += (a - 2 * d[i - 1] + d[i - 2]) ** 2; }
  return { rms: Math.sqrt(sum / (d.length - from)), peak, high: Math.sqrt(high / sum), bad, layers: A.layers.length };
}

story('sound/ambience-turns-with-the-listener', {
  about: 'The fridge hum follows the camera, recedes across the room and stays audible. Moving uses the same loop.',
  setup() { setupFight(); },
  async play() {
    const { BEDS } = await import('../ambience.js');
    const render = async (x, rx, z = 2.2) => {
      const c = new OfflineAudioContext(2, 32000, 16000);
      const fridge = BEDS[1][0](c, c.destination);
      fridge.listen({ x, z, rx, rz: 0 }, 0);
      const sound = await c.startRendering();
      return [0, 1].map((i) => sound.getChannelData(i).subarray(16000).reduce((sum, a) => sum + a * a, 0));
    };
    const right = await render(3.8, 1), left = await render(3.8, -1), far = await render(0, 1);
    const inside = await render(3, 1, 4.8), hall = await render(3, 1, 4.9);
    return ok(hall[1] < inside[1] * 0.55 && right[1] > 2 * right[0] && left[0] > 2 * left[1] && far[1] > 0 && far[1] < right[1] * 0.6, { right, left, far, inside, hall });
  },
});

story('sound/ambience-has-a-bed-per-act', {
  about: 'Each act\'s room has its own quiet, steady bed: audible, never loud, never NaN, and acts 2 and 3 sound unlike act 1 (a deep fridge hum, tile-room air, a humidifier\'s high hiss). Act 4 is act 1\'s room, so it plays act 1\'s bed, without act 1\'s rain.',
  setup() { setupFight(); },
  async play() {
    const { BEDS } = await import('../ambience.js'), beds = [];
    for (const act of [1, 2, 3, 4]) beds.push(await renderBed(act));
    const [a1, a2, a3, a4] = beds, same = BEDS[4].every((l) => BEDS[1].includes(l)) && BEDS[1].length === BEDS[4].length + 2;   // act 1 adds its rain
    const heard = beds.every((b) => b.rms > 0.002 && b.peak < 0.35 && !b.bad && b.layers > 0);
    const apart = a2.high > a1.high * 1.5 && a3.high < a1.high * 0.5;   // how much of it is high up: 0.053, 0.024 and 0.005, each within 5% on any roll
    return ok(heard && apart && same && Math.abs(a4.rms - a1.rms) < a1.rms * 0.35, { beds: beds.map((b) => ({ rms: +b.rms.toFixed(4), peak: +b.peak.toFixed(3), high: +b.high.toFixed(4), layers: b.layers })), same });
  },
});

story('sound/ambience-ducks-in-a-fight', {
  about: 'The bed steps back as bugs close in, further under a Boss fight and while paused, and is silent in the Encore\'s arena; in a real Vacuum fight the run asks for the Boss level.',
  setup() { setupFight(); },
  async play() {
    const { ambienceLevel } = await import('../ambience.js');
    const calm = ambienceLevel({ ...ROOM, intensity: 0.1 }), busy = ambienceLevel({ ...ROOM, intensity: 0.9 }), boss = ambienceLevel({ ...ROOM, boss: true });
    const paused = ambienceLevel({ ...ROOM, paused: true }), arena = ambienceLevel({ ...ROOM, off: true });
    const explore = G().run.ambienceState().boss;
    startVacuum('charge');
    const inFight = { ...G().run.ambienceState() };
    return ok(calm === 1 && busy < 0.6 && boss < busy && paused < calm && arena === 0 && explore === false && inFight.boss && ambienceLevel(inFight) === boss, { calm, busy, boss, paused, arena, inFight });
  },
});

story('sound/ambience-is-silent-in-the-encore', {
  about: 'In act 4\'s concert arena (the Encore plays only its recording) the run asks for no room tone, and a bed that was playing fades out and is put away, so it costs no audio work.',
  setup() { setupFight(); },
  async play() {
    const { Ambience } = await import('../ambience.js'), { run } = G(), real = run.stage, arena = STAGES[3].stageDoor.to;
    run.stage = arena; const off = run.ambienceState().off, id = run.ambienceState().act; run.stage = real;
    const oc = new OfflineAudioContext(1, 16000, 16000), A = new Ambience(oc, oc.destination), L = { x: 0, z: 0, rx: 1, rz: 0 };
    A.update(0.1, { ...ROOM, act: 4 }, L);
    const playing = A.layers.length;
    for (let i = 0; i < 40; i++) A.update(0.1, { ...ROOM, act: 4, off: true }, L);
    return ok(off && id === 4 && playing > 0 && A.layers.length === 0 && A.act === 0 && A.level === 0, { off, playing, left: A.layers.length });
  },
});

story('sound/ambience-respects-the-sound-setting', {
  about: 'Muting sound (or the Sound setting off) silences the room tone and puts its layers away; unmuting brings the bed back. It plays into the master, so the Sound setting is its volume.',
  setup() { setupFight(); },
  async play() {
    const { Ambience } = await import('../ambience.js'), oc = new OfflineAudioContext(1, 16000, 16000), master = oc.createGain();
    const A = new Ambience(oc, master);
    const L = { x: 0, z: 0, rx: 1, rz: 0 }, S = { ...ROOM, act: 1 };
    A.update(0.1, S, L, false); const on = A.level > 0 && A.layers.length > 0;
    for (let i = 0; i < 40; i++) A.update(0.1, S, L, true);
    const muted = A.level === 0 && A.layers.length === 0;
    A.update(0.1, S, L, false);
    return ok(on && muted && A.level > 0 && A.layers.length > 0, { on, muted, back: A.layers.length });
  },
});

story('sound/ambience-one-shots-sit-in-the-room', {
  about: 'A one-shot is placed where its piece is: the tub\'s drip is heard (and on the right side) when the jelly is in the bathroom, and makes no sound at all from the far end of the apartment; a wind chime in act 1 does the same. Act 4\'s birds are silent at night and certain by the end of the dawn.',
  setup() { setupFight(); },
  async play() {
    const { Ambience, ONCE } = await import('../ambience.js'), oc = new OfflineAudioContext(1, 16000, 16000);
    const A = new Ambience(oc, oc.destination);
    A.setAct(2);
    const near = A.once('tub-drip', { x: 0.2, z: 7.3, rx: 1, rz: 0 }), right = A.fired.at(-1)?.pan;
    const far = A.once('tub-drip', { x: 3, z: 1.5, rx: 1, rz: 0 });
    const osc = oc.createOscillator.bind(oc); let made = 0; stub(oc, 'createOscillator', () => { made++; return osc(); });
    A.once('tub-drip', { x: 3, z: 1.5, rx: 1, rz: 0 });
    const birds = ONCE[4].find((e) => e.name === 'dawn-birds');
    return ok(near && right > 0.1 && !far && made === 0 && birds.when({ dawn: 0.1 }) === 0 && birds.when({ dawn: 1 }) === 1 && ONCE[1].some((e) => e.name === 'wind-chime') && !ONCE[1].some((e) => e.name === 'dawn-birds'), { near, right, far, made });
  },
});

story('sound/what-is-over-is-unplugged', {
  about: 'Two minutes of the Farbell\'s fight, five sounds a second, never leave more than a few seconds\' worth of them plugged in: what is over is taken out, or Chrome goes on working at it and the sound skips. And nothing is taken out early: every small sound and one-shot is told to stop before that.',
  setup() { setupFight(); },
  async play() {
    const { Ambience, ONCE } = await import('../ambience.js'), { SOUNDS, outlet, sound } = await import('../shore-sound.js'), { SOUNDS: COAST } = await import('../coast-sound.js'), { FARBELL } = await import('../farbell-sound.js');
    const oc = new OfflineAudioContext(2, 16000, 16000), A = outlet(oc, oc.destination), names = Object.keys(FARBELL).filter((k) => FARBELL[k].long <= 2 || !FARBELL[k].long), here = { x: 0, z: 0 }; let t = 0, on = 0, most = 0, end = 0, asked = 0;
    Object.defineProperty(oc, 'currentTime', { get: () => t });
    const { connect, disconnect } = AudioNode.prototype, { stop } = AudioScheduledSourceNode.prototype;
    stub(AudioNode.prototype, 'connect', function (to, ...a) { if (to === A.bus) on++; return connect.call(this, to, ...a); });
    stub(AudioNode.prototype, 'disconnect', function (...a) { on--; return disconnect.apply(this, a); });
    stub(AudioScheduledSourceNode.prototype, 'stop', function (at = 0) { end = Math.max(end, at); return stop.call(this, at); });
    for (let i = 0; i < 600; i++) { t = i * 0.2; if (sound(A, names[i % names.length], here, 0.8, null, 1, 0, FARBELL)) asked++; most = Math.max(most, on); }
    const early = [], B = new Ambience(oc, oc.destination), check = (name, play) => { for (let i = 0; i < 6; i++) { t += 20; end = 0; if (play() && end > B.playing.concat(A.playing).reduce((m, p) => Math.max(m, p.end), 0)) early.push(name); } };
    for (const from of [SOUNDS, COAST]) for (const k in from) for (const hard of [0, 1]) check(k, () => sound(A, k, here, hard, null, 1, 0.5, from));
    for (const act in ONCE) for (const e of ONCE[act]) check(e.name, () => B.once(e, null, 1, { hears: {} }));
    return ok(asked > 500 && most <= 25 && !early.length, { asked, most, early });
  },
});

story('sound/vent-gust-and-hum', {
  about: 'A vent ride\'s gust is heard; the vent hiss is one looped voice, heard while it is called every frame near a vent and silent half a second after the calls stop (a pause); far from every vent it makes no voice at all.',
  setup() { setupFight(); },
  async play() {
    const S = await freshSfx(), R = 16000;
    const render = async (play) => {
      const oc = new OfflineAudioContext(1, R * 2, R), { when } = S.preview(oc, oc.destination), make = oc.createBufferSource.bind(oc);
      let sources = 0;
      stub(oc, 'createBufferSource', () => { sources++; return make(); });
      play(S.sfx, when);
      const d = (await oc.startRendering()).getChannelData(0), loud = (a, b) => { let m = 0; for (let i = a * R; i < b * R; i++) m = Math.max(m, Math.abs(d[i])); return +m.toFixed(4); };
      return { sources, early: loud(0.15, 0.5), late: loud(1.4, 2) };
    };
    const gust = await render((s, when) => { when(0.05); s.ventGust(); });
    const hum = await render((s, when) => { for (let t = 0.05; t < 0.6; t += 1 / 60) { when(t); s.ventHum(1); } });
    const far = await render((s, when) => { for (let t = 0.05; t < 0.6; t += 1 / 60) { when(t); s.ventHum(0); } });
    return ok(gust.early > 0.01 && hum.sources === 1 && hum.early > 0.002 && hum.late < 0.0005 && far.sources === 0, { gust, hum, far });
  },
});

story('sound/vent-hiss-as-loud-in-firefox', {
  about: 'The vent hiss is as loud where the browser has no cancelAndHoldAtTime and reads a gain back stale (Firefox) as in Chrome: each frame\'s ramp starts from the hiss\'s own schedule, never the gain read back, which once held it about 40 times too loud in Firefox.',
  setup() { setupFight(); },
  async play() {
    const S = await freshSfx(), R = 16000, frame = 256 / R, valueOf = Object.getOwnPropertyDescriptor(AudioParam.prototype, 'value');
    // the hiss called every frame at the audio clock's time, as in play (a suspended offline render stands in for the clock)
    const render = async (firefox) => {
      const oc = new OfflineAudioContext(1, R * 1.5, R), { when } = S.preview(oc, oc.destination), make = oc.createGain.bind(oc);
      if (firefox) stub(oc, 'createGain', () => {
        const g = make();
        g.gain.cancelAndHoldAtTime = undefined;
        Object.defineProperty(g.gain, 'value', { get: () => g.gain.defaultValue, set: (v) => valueOf.set.call(g.gain, v) });
        return g;
      });
      for (let t = frame; t < 1; t += frame) oc.suspend(t).then(() => { when(t); S.sfx.ventHum(1); oc.resume(); });
      const d = (await oc.startRendering()).getChannelData(0);
      let m = 0;
      for (let i = 0.4 * R; i < R; i++) m = Math.max(m, Math.abs(d[i]));
      return +m.toFixed(4);
    };
    const chrome = await render(false), firefox = await render(true);
    return ok(chrome > 0.002 && firefox < chrome * 1.5 && firefox > chrome * 0.67, { chrome, firefox });
  },
});

story('sound/burrow-builds-and-bursts', {
  about: 'The cicada\'s burrow is heard: the inhale climbs to its end and stops there, the burst is much louder than the trail\'s thump and still has its shriek (high energy) after the thud, the jelly\'s throw and landing sound, and a hush leaves 0.4 s later silent.',
  setup() { setupFight(); },
  async play() {
    const S = await freshSfx(), R = 16000;
    const render = async (play) => {
      const oc = new OfflineAudioContext(1, R * 3, R), { when } = S.preview(oc, oc.destination);
      play(S.sfx, when);
      const d = (await oc.startRendering()).getChannelData(0);
      const loud = (a, b) => { let m = 0; for (let i = Math.floor(a * R); i < b * R; i++) m = Math.max(m, Math.abs(d[i])); return +m.toFixed(4); };
      return { loud, peak: loud(0, 3) };
    };
    const heave = await render((s, when) => { when(0.05); s.burrowHeave(1); });
    const swell = await render((s, when) => { when(0.05); s.burrowSwell(0.5); });
    const burst = await render((s, when) => { when(0.05); s.burrowBurst(); });
    const lock = await render((s, when) => { when(0.05); s.burrowLock(); });
    const hit = await render((s, when) => { when(0.05); s.burrowHit(); });
    const thrown = await render((s, when) => { when(0.05); s.thrown(1); });
    const land = await render((s, when) => { when(0.05); s.thrownLand(); });
    const r = { heave: heave.peak, swellEarly: swell.loud(0.05, 0.2), swellLate: swell.loud(0.4, 0.55), swellAfter: swell.loud(0.7, 1), burst: burst.peak, shriek: burst.loud(0.25, 0.6), lockAfter: lock.loud(0.4, 1), hit: hit.peak, thrown: thrown.peak, land: land.peak };
    return ok(r.swellLate > r.swellEarly * 1.5 && r.swellAfter < 0.003 && r.burst > r.heave * 1.5 && r.shriek > 0.01 && r.lockAfter < 0.003 && r.hit > 0.05 && r.thrown > 0.01 && r.land > 0.05, r);
  },
});

story('sound/music-hits-reuse-their-noise-lanes', {
  about: 'Each song schedules the same drum hits as before (counted over 20 s at full intensity), and its hats, claps and snares ride a few long-lived noise lanes instead of building new nodes for every hit, with the song still audible.',
  setup() { setupFight(); },
  async play() {
    const { Music } = await import(`../music.js?copy=${++copies}`);
    const want = { drift: 46, tide: 80, bloom: 227, sunrise: 256, machinery: 371 }, got = {}, lanes = {};
    let loud = 0;
    for (const name of Object.keys(want)) {
      const ctx = new OfflineAudioContext(2, 48000 * 20, 48000), m = new Music(ctx, ctx.destination);
      m.volume = 0.9; m.play(name, 1);
      const real = m.noiseHit.bind(m); let n = 0;
      m.noiseHit = (...a) => { n++; return real(...a); };
      for (let t = 0; t < 20; t += 0.25) { m.I = 1; m.schedule(t + 0.25); }
      got[name] = n;
      lanes[name] = Math.max(0, ...[...(m.lanes?.values() || [])].map((l) => l.length));
      const d = (await ctx.startRendering()).getChannelData(0);
      let e = 0; for (let i = 0; i < d.length; i++) e += d[i] * d[i];
      if (Math.sqrt(e / d.length) > 0.05) loud++;
    }
    return ok(Object.keys(want).every((k) => got[k] === want[k] && lanes[k] <= 4) && loud === 5, { got, lanes, loud });
  },
});

// what is wired to what, from now on: `at(out)` gives every node whose sound reaches `out`, all of which Chrome works at, sounding or not; `slow` counts the oscillators under 1 Hz that turn a knob
function wiring() {
  const into = new Map(), { connect, disconnect } = AudioNode.prototype, W = { slow: 0, at(out, seen = new Set()) { for (const n of into.get(out) || []) if (!seen.has(n)) { seen.add(n); W.at(n, seen); } return seen; } };
  stub(AudioNode.prototype, 'connect', function (to, ...a) { if (to instanceof AudioNode) into.set(to, (into.get(to) || new Set()).add(this)); else if (this instanceof GainNode && [...into.get(this) || []].some((o) => o instanceof OscillatorNode && o.frequency.value < 1)) W.slow++; return connect.call(this, to, ...a); });
  stub(AudioNode.prototype, 'disconnect', function (...a) { for (const [to, from] of into) if (!a.length || a[0] === to) from.delete(this); return disconnect.apply(this, a); });
  return W;
}

story('sound/the-musics-hall-and-echo-rest', {
  about: 'The music\'s reverb and echo are plugged in while a song that is heard in them plays and till it has died away. Over a recording only the drums play: they never plug in the echo, and the reverb only for a crash and its tail. Left in, the two took more work than all the rest of the music, all the time, and a phone\'s sound broke up. The crash rings on as long as ever.',
  setup() {},
  async play() {
    const { Music } = await import('../music.js'), W = wiring(), R = 16000;
    const night = async (song, I, secs, then) => {
      const c = new OfflineAudioContext(2, R * secs, R), m = new Music(c, c.destination), crash = m.crash.bind(m), rooms = [], hits = []; m.I = m.target = I; m.play(song, 0);
      m.crash = (t, v) => { if (v > 0.0005) hits.push(t); return crash(t, v); };
      const look = () => { m.schedule(c.currentTime + 0.2); const on = [...W.at(c.destination)]; rooms.push([c.currentTime, on.some((n) => n instanceof ConvolverNode), on.some((n) => n instanceof DelayNode)]); };
      look(); for (let t = 0.25; t < secs; t += 0.25) c.suspend(t).then(() => { if (then && c.currentTime === 2) m.play(then, 0.5); look(); c.resume(); });
      const d = (await c.startRendering()).getChannelData(0), loud = (from, to) => { let e = 0; const a = d.subarray(Math.floor(from * R), Math.floor(to * R)); for (const v of a) e += v * v; return Math.sqrt(e / a.length); };
      return { rooms, hits, loud };
    };
    const soft = await night('kit124', 0.3, 6), hard = await night('kit124', 1, 20), song = await night('bloom', 0.8, 14, 'kit124');
    const hall = (n) => n.rooms.filter((r) => r[1]).length / n.rooms.length, echo = (n) => n.rooms.filter((r) => r[2]).length;
    const covered = hard.hits.length > 0 && hard.hits.every((t) => hard.rooms.every(([at, on]) => at < t || at > t + 3.4 || on));
    const sung = song.rooms.every(([at, h, e]) => at > 9 || (h && e)), rests = !song.rooms.at(-1)[2];
    return ok(hall(soft) === 0 && !echo(soft) && covered && hall(hard) < 0.5 && !echo(hard) && sung && rests, { soft: hall(soft), hard: hall(hard), echo: [echo(soft), echo(hard)], hits: hard.hits.length, covered, sung, rests });
  },
});

story('sound/the-fridge-hum-swells-when-its-motor-catches', {
  about: 'When the fridge kicks in, its hum rises by a third and settles over some seconds: its slow wandering waits till that is over and then goes on.',
  setup() {},
  async play() {
    const { Ambience, ONCE } = await import('../ambience.js');
    const c = new OfflineAudioContext(2, 128, 16000), A = new Ambience(c, c.destination), HERE = { x: 3, z: 3, rx: 1, rz: 0 }, kick = ONCE[1].find((e) => e.name === 'fridge-kick'); let t = 0; Object.defineProperty(c, 'currentTime', { get: () => t });
    const once = A.once.bind(A), go = (secs) => { for (let i = 0; i < secs * 10; i++) { t += 0.1; A.update(0.1, { ...ROOM, act: 1 }, HERE); } }; A.once = () => false; go(1);
    const motor = A.layers[0], asked = []; stub(motor.gain, 'setTargetAtTime', (v, at) => asked.push([v / motor.level, at])); const from = t; once(kick, HERE, 1, ROOM); go(20);
    const risen = asked.filter(([, at]) => at < from + 2.9), later = asked.filter(([, at]) => at > from + 10);
    return ok(risen.length === 1 && risen[0][0] > 1.3 && later.length > 50, { risen, later: later.length });
  },
});

story('sound/a-lands-bed-is-light-on-a-phone', {
  about: 'The sound of each new land is little work for a phone: only so many parts are plugged in, out in the open and with everything heard at once, for what can no longer be heard is unplugged, no slow oscillator turns a knob (four times the work of the noise it swells), and whatever glides is worked out in steps, not 48,000 times a second.',
  setup() {},
  async play() {
    const { Ambience } = await import('../ambience.js'), W = wiring(), { setTargetAtTime } = AudioParam.prototype, got = {}, HERE = { x: 0, z: 0, rx: 1, rz: 0 }; let bus = null, act = '', t = 0; const dear = new Set();
    stub(AudioParam.prototype, 'setTargetAtTime', function (...a) { if (this !== bus && this.automationRate !== 'k-rate') dear.add(act); return setTargetAtTime.apply(this, a); });
    const hears = (all) => new Proxy({}, { get: (o, k) => (/[sS]ide$/.test(k) ? 0 : k === 'calm' ? 1 : k === 'gust' ? 0.3 : all) });
    for (act of ['jungle', 'mire', 'shore', 'coast']) {
      const c = new OfflineAudioContext(2, 128, 16000), A = new Ambience(c, c.destination); t = 0; Object.defineProperty(c, 'currentTime', { get: () => t }); bus = A.bus.gain; A.once = () => false;
      const mean = (h, secs) => { let n = 0; for (let i = 0; i < secs * 10; i++) { t += 0.1; A.update(0.1, { act, off: false, boss: false, intensity: 0, paused: false, dawn: 0, hears: h }, HERE); n += W.at(A.bus).size; } return Math.round(n / secs / 10); };
      for (let i = 0; i < 10; i++) { mean(hears(1), 2); mean(hears(0), 6); } got[act] = [mean(hears(0), 120), mean(hears(1), 120)];   // (parts plugged in, on average; first all that there is comes and goes ten times)
    }
    const MOST = { jungle: [16, 38], mire: [27, 64], shore: [50, 125], coast: [21, 165] };   // a little over what they are now; a new sound may raise them, once its cost is known
    return ok(Object.keys(MOST).every((k) => got[k][0] <= MOST[k][0] && got[k][1] <= MOST[k][1]) && !W.slow && !dear.size, { got, slow: W.slow, dear: [...dear] });
  },
});

// ---- acts 1 to 4: a recorded bed with the game's drums on its beat (song-track.js TRACKS, music.js `kit`)
const BEDS = ['act1', 'act2', 'act3', 'act4'];

story('sound/act-drums-land-on-the-bed-beat', {
  about: 'Each act\'s drums (the game\'s kick and hats) start on the recorded bed\'s own beat, picked up mid-song: every kick lands on a whole beat of the bed and every hat on a 16th, the bar\'s first kick on its bar line, across the loop; Music.beatNow agrees with the bed\'s; quiet play has no kick.',
  setup() {},
  async play() {
    const { Music } = await import(`../music.js?copy=${++copies}`);
    const { SongTrack, TRACKS } = await import('../song-track.js');
    const out = {};
    for (const name of [...BEDS, 'music-sands']) {
      const T = TRACKS[name], rate = 8000, ctx = new OfflineAudioContext(1, rate, rate), p = 60 / T.bpm;
      const track = new SongTrack(ctx, ctx.destination, T);
      track.buffer = ctx.createBuffer(1, Math.ceil(T.bars * 4 * p * rate) + 1, rate);
      track.play(37.3);                                                     // a boss-style pick-up mid-bar
      const m = new Music(ctx, ctx.destination), hits = [];
      for (const kind of ['kick', 'hat']) { const real = m[kind].bind(m); m[kind] = (t, ...a) => { hits.push([kind, t]); return real(t, ...a); }; }
      m.play(T.kit, 1.5, track.zero());
      m.I = m.target = 0.25; m.schedule(ctx.currentTime + 4 * 4 * p);        // hats only
      const quietKicks = hits.filter(([k]) => k === 'kick').length;
      m.I = m.target = 1; m.schedule(ctx.currentTime + (track.loopBeats + 16) * p);   // round the loop at full intensity
      const beatAt = (t) => track.from + (t - track.t0) / p;                // the bed's beat when this hit sounds
      const kicks = hits.filter(([k]) => k === 'kick').map(([, t]) => beatAt(t)), hats = hits.filter(([k]) => k === 'hat').map(([, t]) => beatAt(t));
      const on = (b, step) => Math.abs(b / step - Math.round(b / step)) < 1e-6;
      out[name] = {
        kicks: kicks.length, quietKicks,
        onBeat: kicks.every((b) => on(b, 1)) && hats.every((b) => on(b, 0.25)),
        barLines: kicks.filter((b) => on(b, 4)).length,
        notBefore: hits.every(([, t]) => t >= ctx.currentTime),
        agree: Math.abs(m.beatNow() - track.beatNow()) < 1e-6,
      };
    }
    const good = Object.values(out).every((r) => { return r.kicks > 40 && r.quietKicks === 0 && r.onBeat && r.barLines > 8 && r.notBefore && r.agree; });
    return ok(good, out);
  },
});

story('sound/acts-explore-over-recorded-beds', {
  about: 'Acts 1 to 4 explore over their own recorded bed (a whole number of bars, under 1.1 MB each) with the game\'s drums on it once it loads, and play the act\'s synthesized song while it loads or if it can\'t; the bosses keep their songs, and the Encore its recording alone.',
  setup() { setupFight(); },
  async play() {
    const { TRACKS, recordingOf, synthFor } = await import('../song-track.js');
    const { run } = G(), real = run.stage, states = [];
    try { for (const S of STAGES) { run.stage = S; states.push(run.musicState()); } } finally { run.stage = real; }
    const acts = states.slice(0, 4).map((st, i) => recordingOf(st) === `act${i + 1}` && synthFor(st, false) === st.song && synthFor(st, true) === TRACKS[`act${i + 1}`].kit);
    const act4 = states[3].song === 'sunrise' && TRACKS.act4.bpm === 128;   // whole beats on the beat stay whole: the same tempo as the Sunrise Set
    const others = synthFor({ song: 'machinery', intensity: 1 }, true) === 'machinery' && synthFor({ song: 'encore' }, true) === null && recordingOf({ song: 'encore' }) === 'encore';
    const files = {};
    for (const name of BEDS) {
      const T = TRACKS[name], bytes = await (await fetch(T.url)).arrayBuffer();
      const buf = await new OfflineAudioContext(1, 1, 22050).decodeAudioData(bytes);
      files[name] = { mb: +(bytes.byteLength / 1e6).toFixed(2), seconds: +buf.duration.toFixed(3), bars: +(buf.duration * T.bpm / 240).toFixed(3) };
    }
    const whole = BEDS.every((n) => files[n].mb < 1.1 && Math.abs(files[n].bars - TRACKS[n].bars) < 0.01);
    return ok(acts.every(Boolean) && act4 && others && whole, { acts, act4, others, files });
  },
});

story('sound/the-sands-explore-over-their-own-bed', {
  about: 'The Morrow Sands (the new world\'s act 4) explore over their own recording, not the apartment\'s act 4 bed, with the game\'s drums on it at the same tempo; the file is under 0.6 MB and holds all of its loop.',
  coast: true, setup() { fresh({ elites: false }); },
  async play() {
    const { TRACKS, recordingOf, synthFor, isBed } = await import('../song-track.js'), { run } = G(), st = run.musicState(), name = recordingOf(st), T = TRACKS[name];
    const bytes = await (await fetch(T.url)).arrayBuffer(), buf = await new OfflineAudioContext(1, 1, 22050).decodeAudioData(bytes), seconds = buf.duration, loop = T.bars * 240 / T.bpm;
    return ok(run.phase === 'explore' && name === 'music-sands' && synthFor(st, true) === 'kit128' && isBed(T) && T.bpm === TRACKS.act4.bpm && STAGES[3].track === 'act4' && bytes.byteLength < 0.6e6 && seconds > T.offset + loop + 0.05, { phase: run.phase, name, mb: bytes.byteLength / 1e6, seconds, loop });
  },
});

story('sound/each-boss-fights-over-its-own-recorded-loop', {
  about: 'The Vacuum, the Clog and the Great White One each fight over their own recorded loop (whole bars, under 0.6 MB), with the synthesized "machinery" playing only until it loads and no drums over it; the Encore keeps its own recording.',
  setup() { setupFight(); },
  async play() {
    const { TRACKS, recordingOf, synthFor, isBed } = await import('../song-track.js');
    const { run } = G(), real = { stage: run.stage, phase: run.phase, boss: run.boss }, want = ['boss-vacuum', 'boss-clog', 'boss-shark'], got = [];
    try {
      run.phase = 'boss'; run.boss = { hp: 10, maxHp: 10, dead: false, falling: false, state: 'idle' };
      for (const S of STAGES.slice(0, 3)) { run.stage = S; const st = run.musicState(); got.push([recordingOf(st), synthFor(st, false), synthFor(st, true)]); }
    } finally { Object.assign(run, real); }
    const used = got.every(([rec, loading, ready], i) => rec === want[i] && loading === 'machinery' && ready === null);
    const files = {};
    for (const name of want) {
      const T = TRACKS[name], bytes = await (await fetch(T.url)).arrayBuffer();
      const buf = await new OfflineAudioContext(1, 1, 22050).decodeAudioData(bytes);
      files[name] = { mb: +(bytes.byteLength / 1e6).toFixed(2), bars: +(buf.duration * T.bpm / 240).toFixed(3), bpm: T.bpm };
    }
    const whole = want.every((n) => isBed(TRACKS[n]) && files[n].mb < 0.6 && Math.abs(files[n].bars - TRACKS[n].bars) < 0.01);
    const tempo = files['boss-vacuum'].bpm === 112 && files['boss-clog'].bpm === 112 && files['boss-shark'].bpm === 124;
    return ok(used && whole && tempo && recordingOf({ song: 'encore' }) === 'encore', { got, files });
  },
});

// the new world's four Bosses, each in its own land and through its own arrival
for (const [place, kind, fight, end] of [['jungle', 'tanglecrown', tangleFight, (B) => B.die()], ['mire', 'underbell', underFight, (B) => B.die()], ['shore', 'stillclaw', stillFight, (B) => B.die()], ['coast', 'farbell', () => bellFight({ part: 3 }), (B) => B.go('ends')]]) {
  story(`sound/${kind}-fights-over-its-own-recorded-loop`, {
    about: `The fight with the ${kind[0].toUpperCase() + kind.slice(1)} plays its own recording from its first moment to its end: nothing as it arrives, no drums over it, nothing once it is beaten. The file is under 1 MB, holds all of its loop and is never near silent.`,
    [place]: true, setup() {},
    async play() {
      const { TRACKS, recordingOf, synthFor, isBed } = await import('../song-track.js'), { run } = G(), name = `music-${kind}`, T = TRACKS[name], real = run.updateBossIntro, arriving = new Set();
      run.updateBossIntro = function (dt) { real.call(this, dt); if (this.phase === 'intro') { const st = this.musicState(); arriving.add(st.song ?? recordingOf(st)); } };
      let B; try { B = fight(); } finally { delete run.updateBossIntro; }
      const st = run.musicState(), during = [run.phase, recordingOf(st), synthFor(st, true)]; end(B); step(30); const over = run.musicState(), after = [run.phase, over.song, recordingOf(over)];
      const bytes = await (await fetch(T.url)).arrayBuffer(), buf = await new OfflineAudioContext(1, 1, 22050).decodeAudioData(bytes), loop = T.bars * 240 / T.bpm, d = buf.getChannelData(0), sec = [];
      for (let t = 0; t + 2 <= loop; t += 2) { const a = d.subarray((T.offset + t) * 22050, (T.offset + t + 2) * 22050); sec.push(+(10 * Math.log10(a.reduce((s, v) => s + v * v, 0) / a.length + 1e-12)).toFixed(1)); }
      return ok(during.join() === `boss,${name},` && arriving.size === 1 && arriving.has(null) && B.dead && after.join() === 'boss,,' && isBed(T) && bytes.byteLength < 1e6 && buf.duration > T.offset + loop + 0.05 && Math.min(...sec) > -32, { during, arriving: [...arriving], after, mb: bytes.byteLength / 1e6, seconds: buf.duration, loop, quietest: Math.min(...sec) });
    },
  });
}

// ---- surfaces you can hear (src/surfaces.js soundOf, src/sfx.js surfaceTick)
const find = (name) => { let hit = null; G().APT.scene.traverse((o) => { if (!hit && o.name === name) hit = o; }); return hit; };
const kindsOf = (names) => Object.fromEntries(names.map((n) => { const p = find(n); let m = null; p?.traverse((o) => { if (!m && o.isMesh) m = o; }); return [n, m ? soundOf(m) : null]; }));
story('sound/each-piece-sounds-like-its-material', {
  about: 'Landings and bubble pops take a colour from what they hit: the glass table ticks, the sofa pats, the kettle-like metal pings, a plant rustles, the floor knocks.',
  setup() { fresh({ elites: false }); },
  play() {
    const got = kindsOf(['Glass_coffee_table', 'Corduroy_sofa', 'Blue_pillow', 'Monstera', 'Gray_towel']);
    const want = { Glass_coffee_table: 'glass', Corduroy_sofa: 'fabric', Blue_pillow: 'fabric', Monstera: 'plant' };
    const bad = Object.entries(want).filter(([n, k]) => got[n] !== k);
    return ok(!bad.length, { got, bad });
  },
});
story('sound/landing-sound-matches-the-surface', {
  about: 'A landing on the floor is a wood knock and one on the glass coffee table is glass: sfx.land is told what is under the jelly.',
  setup() { fresh({ elites: false, bubbles: false, lash: false }); },
  play() {
    const { player } = G(), seen = [], real = sfx.land;
    stub(sfx, 'land', (k, surface) => { seen.push(surface); return real.call(sfx, k, surface); });
    const drop = (x, y, z) => { tp(x, y, z, 0); player.grounded = false; player.peakY = y; for (let i = 0; i < 90 && !player.grounded; i++) G().GAME.step(1 / 60); };
    drop(3.2, 0.25, 3.0);
    const table = find('Glass_coffee_table');
    let onTable = null;
    if (table) { const b = new THREE.Box3().setFromObject(table), c = b.getCenter(new THREE.Vector3()); drop(c.x, b.max.y + 0.2, c.z); onTable = seen[seen.length - 1]; }
    return ok(seen[0] === 'wood' && (!table || onTable === 'glass'), { seen });
  },
});
story('sound/pop-sound-matches-the-surface', {
  about: 'A bubble that bounces off the glass coffee table pops with a glass colour: sfx.pop is told what it hit.',
  setup() { fresh({ elites: false, bubbles: true, lash: false }); },
  play() {
    const table = find('Glass_coffee_table');
    let mesh = null; table?.traverse((o) => { if (!mesh && o.isMesh) mesh = o; });
    if (!mesh) return ok(false, { table: 'missing' });
    const seen = [], real = sfx.pop;
    stub(sfx, 'pop', (...a) => { seen.push(a[2]); return real.apply(sfx, a); });
    const b = { vel: V(1, 0, 0), m: { position: V(0, 0, 0) }, r: 0.01 };
    G().run.bubbles.ricochet(b, { normal: V(-1, 0, 0), point: V(0, 0, 0), mesh });
    return ok(seen[0] === 'glass', { seen });
  },
});

story('sound/each-jelly-plays-its-attack-recordings', {
  about: 'Each jelly loads its attack recordings. Switching jelly types retires the previous pack.',
  setup() { setupFight(); },
  async play() {
    const S = await freshSfx(), packs = await packList(), missing = [];
    S.unlock();
    try {
      let previous;
      for (const id of ['normal', 'ice', 'wind', 'fire', 'tentacle', 'summoner', 'plunder', 'glitter', 'prism', 'poison', 'lightning']) {
        const pack = packs['jelly-' + id];
        if (!await S.wantPacks('jelly ' + id)) missing.push(id);
        if (previous && S.sample(previous)) missing.push('stale ' + previous);
        for (const [role, { cue }] of Object.entries(pack.roles)) {
          await wait(40);   // past the repeat gap of the same cue in the pack before (four types' kills are all kill())
          S.freeVoices();
          const log = S.cueLog(() => 0);
          S.sfx[cue[0]](...cue.slice(1));
          if (!log.some((entry) => entry.recorded && entry.cue === role)) missing.push(role);
          previous = role;
        }
      }
      return ok(!missing.length, { missing });
    } finally {
      S.cueLog(null);
      S.freeVoices();
      await S.audio()?.ctx.close();
    }
  },
});

story('sound/each-jelly-type-kill-plays-its-own-role', {
  about: 'A bug killed by each jelly type, the way its attacks kill it (a bubble, a Summoner or Plunder shot, a Tentacle, a Burn running out its life, a chilled bug shattering, a poison melt, a zap, a gust, glitter, a Light Beam), plays that type\'s own <type>-kill take from its pack, and no other type\'s.',
  setup() { setupFight({ bubbles: false, lash: false }); step(2); },
  async play() {
    unlockAudio();
    const { run } = G(), B = run.bubbles, got = {};
    const hit = (e, extra) => bus.emit('damage_taken', { targetId: e.id, amount: e.hp, ...extra });
    const KILLS = {
      normal: (e) => hit(e, { source: 'bubble' }),
      summoner: (e) => hit(e, { source: 'bubble', feedback: { element: 'signal' } }),
      plunder: (e) => hit(e, { source: 'bubble', feedback: { element: 'plunder' } }),
      tentacle: (e) => hit(e, { source: 'tentacle' }),
      fire: (e) => { B.ignite(e, 1); hit(e, { source: 'fire', feedback: { element: 'fire' } }); B.effects(1 / 60, run.S); },
      ice: (e) => { bus.emit('status_applied', { targetId: e.id, status: 'chill', duration: 2 }); hit(e, { source: 'bubble', feedback: { element: 'ice' } }); },
      poison: (e) => hit(e, { source: 'poison', feedback: { element: 'poison' } }),
      lightning: (e) => hit(e, { source: 'lightning', feedback: { element: 'lightning' } }),
      wind: (e) => hit(e, { source: 'bubble', feedback: { element: 'wind' } }),
      glitter: (e) => hit(e, { source: 'bubble', feedback: { element: 'glitter' } }),
      prism: (e) => hit(e, { source: 'bubble', feedback: { element: 'prism' } }),
    };
    try {
      for (const [type, kill] of Object.entries(KILLS)) {
        const loaded = await wantPacks('jelly ' + type);
        await wait(200);   // past every kill sound's repeat gap
        freeVoices();
        const e = roachAt(0, -0.2, { still: true, hp: 1 }); step(1);
        const log = cueLog(() => 0);
        kill(e);
        await Promise.resolve(); await Promise.resolve();   // ordinary kills are folded into one cue in a microtask (queueKill)
        cueLog(null);
        got[type] = loaded ? log.filter((c) => c.recorded && /-kill$/.test(c.cue)).map((c) => c.cue).join() : 'not loaded';
      }
    } finally { cueLog(null); await wantPacks(); }
    const wrong = Object.keys(KILLS).filter((t) => got[t] !== t + '-kill');
    return ok(!wrong.length, { wrong, got });
  },
});

story('sound/the-jelly-lightning-never-plays-an-encore-take', {
  about: 'With both lightning packs in (a Lightning Jelly in act 4), a lightning shot chaining through three bugs, its heavy chain strike and a lightning kill play only the jelly\'s own lightning takes (jelly-lightning; a bubble hit\'s core take may sound beside them), never the Encore\'s thunder (lightning); the Encore\'s own strike still plays its thunder.',
  setup() { setupFight({ bubbles: false, lash: false }); roachAt(0, -0.18); roachAt(0.07, -0.25); roachAt(-0.06, -0.3); step(2); },
  async play() {
    unlockAudio();
    const loaded = (await loadPack('jelly-lightning')) && (await loadPack('lightning'));
    await wait(400);   // past the repeat gaps of earlier stories' sounds
    freeVoices();
    const { run, player } = G(), B = run.bubbles;
    withElement('lightning');
    const log = cueLog(() => 0);
    B.elementVolley('lightning', run.mods.element.lightning, player.position.clone().add(V(0, 0.06, 0)), run.S, run.mods);
    for (let i = 0; i < 90 && B.list.length; i++) { B.fly(1 / 60, run.S, run.mods); B.effects(1 / 60, run.S); }
    await wait(400);
    attackSfx.lightningBig(true);
    const e = roachAt(0.2, 0, { still: true, hp: 1 }); step(1);
    bus.emit('damage_taken', { targetId: e.id, amount: 1, source: 'lightning', feedback: { element: 'lightning' } });
    const jelly = log.filter((c) => c.recorded);
    await wait(400);
    sfx.lightningBig();   // the Encore's strike
    cueLog(null);
    const encore = log.filter((c) => c.recorded).slice(jelly.length);
    const roles = jelly.map((c) => c.cue), packs = [...new Set(jelly.map((c) => c.pack))];
    const own = ['lightning-launch', 'lightning-chain', 'lightning-kill'].every((r) => roles.includes(r));
    return ok(loaded && own && packs.includes('jelly-lightning') && !packs.includes('lightning') && encore.some((c) => c.cue === 'lightning-big' && c.pack === 'lightning'), { loaded, roles, packs, encore: encore.map((c) => c.cue) });
  },
});

story('sound/boss-entrance-plays-once-however-many-ask', {
  about: 'The Vacuum power-on, the Clog rise and the run\'s own entrance cue all ask for the act\'s boss-entrance take together: it plays once.',
  setup() { setupFight(); },
  async play() {
    const S = await freshSfx();
    S.unlock();
    try {
      if (!await S.wantPacks('act 1')) return ok(false, { load: 'act 1' });
      S.freeVoices();
      const log = S.cueLog(() => 0);
      S.sfx.vacPowerOn(); S.sfx.bossEntrance(); S.sfx.clogRise();
      const takes = log.filter((c) => c.recorded && c.cue === 'boss-entrance').length;
      return ok(takes === 1, { takes });
    } finally { S.cueLog(null); S.freeVoices(); await S.audio().ctx.close(); }
  },
});

story('sound/threats-and-world-play-native-takes', {
  about: 'Every new cue plays its recording. Act changes evict stale signatures. Packs fit the mono frame cap even with lightning, and the first offscreen lock pans.',
  setup() { setupFight(); },
  async play() {
    const S = await freshSfx(), packs = await packList(), missing = [], pans = [];
    S.unlock();
    try {
      const { ctx } = S.audio(), make = ctx.createBufferSource.bind(ctx), stereo = ctx.createStereoPanner.bind(ctx);
      const buffers = new Map();
      stub(ctx, 'createStereoPanner', () => { const p = stereo(); pans.push(p); return p; });
      stub(ctx, 'createBufferSource', () => {
        const src = make(), start = src.start.bind(src);
        src.start = (...args) => {
          if (src.buffer) buffers.set(src.buffer, src.playbackRate.value);
          return start(...args);
        };
        return src;
      });
      const log = S.cueLog(() => 0);
      let previous;
      for (const act of [1, 2, 3, 4]) {
        if (!await S.wantPacks('act ' + act, 'jelly lightning')) missing.push('load ' + act);
        if (previous && S.sample(previous)) missing.push('stale ' + previous);
        const name = 'threats-' + act;
        previous = Object.keys(packs[name].roles)[0];
        buffers.clear();
        for (const [id, pack] of Object.entries(packs)) {
          if (!pack.for.some(t => ['unlock', 'act ' + act, 'jelly lightning'].includes(t))) continue;
          const check = (id === 'world' && act === 1) || id === name;
          for (const [role, { cue }] of Object.entries(pack.roles)) {
            S.freeVoices();
            if (check) {
              if (cue[0] === 'land' || cue[0] === 'uiPress') await wait(140);
              if (cue[0] === 'bossEntrance') await wait(1600);   // (it plays once per 1.5 s, however many ask)
              S.sfx[cue[0]](...cue.slice(1));
            } else S.sample(role);
            const last = log.at(-1);
            if (last?.pack !== id || last.cue !== role) missing.push([id, role]);
            const [buf, rate] = [...buffers].at(-1) || [];
            if (pack.native24 && (buf?.sampleRate !== 24000 || rate !== 1)) missing.push('rate ' + role);
          }
        }
        const frames = [...buffers.keys()].reduce((n, b) => n + b.length * b.numberOfChannels, 0);
        if (frames > 2880000) missing.push({ act, frames });
      }
      S.freeVoices();
      for (let i = 0; i < 10; i++) S.sample('boss-entrance', { urgent: true });
      let fallback = false;
      const oscillator = ctx.createOscillator.bind(ctx);
      stub(ctx, 'createOscillator', () => { fallback = true; return oscillator(); });
      S.sfx.lockBeep(0, -0.85);
      if (!fallback) missing.push('lock warning under full load');
      return ok(!missing.length && pans.some(p => p.pan.value > 0.8), { missing });
    } finally { S.cueLog(null); S.freeVoices(); await S.audio().ctx.close(); }
  },
});

story('sound/jelly-attack-cues-are-30-percent-quieter-others-are-not', {
  about: 'The jelly\'s own attack sounds go through attackSfx, which turns them down by 30% (Chan: they covered the music). A cue it does not list (a Treasure or a bug) is the same function as sfx, so its level is unchanged, and a listed cue still forwards its arguments and returns what sfx returns.',
  setup() { setupFight(); },
  async play() {
    const seen = [];
    const real = sfx.blow;
    sfx.blow = (...a) => { seen.push(a.join(',')); return 'ret'; };
    const out = attackSfx.blow(1, 2);
    sfx.blow = real;
    const sameUnlisted = attackSfx.gadgetBath === sfx.gadgetBath && attackSfx.bonusThud === sfx.bonusThud;
    const wrapped = attackSfx.pop !== sfx.pop;
    return ok(seen.join() === '1,2' && out === 'ret' && sameUnlisted && wrapped, { seen, out, sameUnlisted, wrapped });
  },
});

// --- hits that say what they hit (Elites, shells, crits, rings) and the pick screen's pack
story('sound/an-elite-thunks-when-hit-at-most-every-100-ms', {
  about: 'The jelly\'s hit on an awake Elite plays its thunk (sfx.eliteHit, through feedback.js like a bug\'s thud): six hits in one moment play it once, the next one 100 ms later plays again; an asleep (immune) Elite, a crit, a damage-over-time tick and a soft sting play none.',
  setup() { fresh({ bubbles: false, lash: false }); },
  async play() {
    unlockAudio();
    await wait(150);   // past earlier stories' repeat gaps
    const { run, enemies } = G(), mug = run.elites.list.find((e) => e.kind === 'mug'), entry = enemies.list.find((e) => e.proxy === mug);
    const played = [], real = sfx.eliteHit;
    stub(sfx, 'eliteHit', function () { const r = real.call(this); played.push(r); return r; });
    enemies.applyDamage(entry, 1);   // asleep: immune, nothing lands
    const asleep = played.length;
    mug.awake = true;
    for (let i = 0; i < 6; i++) enemies.applyDamage(entry, 1);
    const burst = played.filter(Boolean).length;
    for (const fb of [{ crit: true }, { tick: true }, { dot: true }, { soft: true }]) enemies.applyDamage(entry, 1, '#fff', null, fb);
    const calls = played.length;
    await wait(110);
    enemies.applyDamage(entry, 1);
    const again = played.at(-1);
    return ok(asleep === 0 && calls === 6 && burst === 1 && again === true, { asleep, calls, burst, again, played });
  },
});

story('words/hard-shell', {
  about: 'hard-shell: a direct hit on a Cockroach (hard-shell) adds the chitin tick over its thud; a House spider (no hard-shell) gets none, nor does a damage-over-time tick on the Cockroach.',
  setup() { setupFight({ bubbles: false, lash: false }); },
  async play() {
    const { enemies } = G(), ticks = [];
    stub(sfx, 'shellTick', () => ticks.push('tick'));
    const roach = roachAt(0, -0.18), spider = spawn('spider', near(0.15, -0.18), { still: true, hp: 9999 });
    enemies.applyDamage(roach, 1);
    const hard = ticks.length;
    enemies.applyDamage(spider, 1);
    enemies.applyDamage(roach, 1, '#fff', null, { dot: true });
    return ok(roach.hardShell && !spider.hardShell && hard === 1 && ticks.length === 1, { hard, all: ticks.length });
  },
});

story('sound/a-crit-lands-heavier-and-no-louder', {
  about: 'A crit plays a heavier body (critBody: a fuller, lower hit and a crack) under its recorded shing, turned down to 0.7; rendered offline through the real chain, four crits (all four takes) carry no more energy than the four shings alone did before.',
  setup() { setupFight({ bubbles: false, lash: false }); },
  async play() {
    const S = await freshSfx(), rate = 48000;
    let loaded = false;
    const render = async (play) => {
      const c = new OfflineAudioContext(1, rate * 4, rate);
      Object.defineProperty(c, 'state', { get: () => 'running' });   // decode the pack into it before rendering
      const fx = S.preview(c, c.destination);
      if (!loaded && !(loaded = await S.loadPack('core'))) return null;   // (once: the decoded takes play in any context)
      for (let i = 0; i < 4; i++) { fx.when(0.05 + i * 0.9); play(i); }
      const d = (await c.startRendering()).getChannelData(0);
      let e = 0; for (let i = 0; i < d.length; i++) e += d[i] * d[i];
      return e;
    };
    const was = await render((i) => S.sample('crit', { index: i }));   // the shing at full level: today's crit
    const body = spy(S.sfx, 'critBody');
    const now = await render(() => S.sfx.crit());
    const k = was && now ? +(10 * Math.log10(now / was)).toFixed(2) : null;
    return ok(k !== null && k <= 0 && body.length === 4, { dB: k, bodies: body.length });
  },
});

story('sound/a-plain-ring-plays-one-sound-by-its-element', {
  about: 'A plain ring (Cold Snap, Eye of the Storm, Martyr Pop, Treasure Map...) plays one ring sound however many bugs it hits: glassy cold when it Chills or freezes, an airy gust when it shoves, a soft whoomp otherwise; a ring with its own look (chord) keeps its own sound.',
  setup() { setupFight({ bubbles: false, lash: false }); },
  play() {
    const { run } = G(), heard = [];
    stub(sfx, 'ringPulse', (k) => heard.push(k));
    for (let i = 0; i < 3; i++) roachAt(0.04 * i - 0.04, 0.05);
    const P = run.player.position, ctx = { feet: P.clone(), center: P.clone().setY(P.y + 0.04), facing: 0, power: run.power, mods: run.mods, pulse() {} };
    const ring = (p) => ({ ...TIMED_WORDS.ring.props, kind: 'ring', radius: 0.15, ...p });
    const got = [];
    for (const p of [{ dmg: 0, chill: 2 }, { dmg: 0.5, push: 0.06 }, { dmg: 2.2, stun: 1 }, { dmg: 1, look: 'chord' }]) { heard.length = 0; run.gadgets.fire(ring(p), ctx); got.push(heard.join('+') || 'none'); }
    return ok(got.join() === 'cold,gust,plain,none', { got });
  },
});

story('sound/the-pick-screen-loads-the-chosen-jelly-pack', {
  about: 'Once the pick screen rests on an unlocked jelly for a moment, its sound pack downloads (sound already on), so the run\'s first shots play recorded; nothing is asked before it rests.',
  setup() { fresh({ types: 'normal' }); },
  async play() {
    const { picker } = G();
    unlockAudio();
    await wantPacks('act 1');   // let the Normal Jelly's pack go, as on the menu
    // the pick screen opens on a jelly an earlier story unlocked and nobody has picked yet: mark them all seen
    const seenWas = localStorage.getItem(SEEN_JELLIES_KEY);
    localStorage.setItem(SEEN_JELLIES_KEY, JSON.stringify(openTypes()));
    stub(TYPE_PICK, 'reveal', null);
    const got = watchFetch();
    try {
      picker.open({ start: 'normal', onPlay() {}, onBack() {} });
      picker.tick(picker.last + 16);
      const early = got.includes('jelly-normal.mp3');
      for (let t = 0; t < 40 && !got.includes('jelly-normal.mp3'); t++) await wait(100);   // it asks after 250 ms; a busy runner may still be fetching other packs
      const loaded = got.includes('jelly-normal.mp3');
      return ok(!early && loaded, { early, got: [...got] });
    } finally {
      picker.close();
      if (seenWas == null) localStorage.removeItem(SEEN_JELLIES_KEY); else localStorage.setItem(SEEN_JELLIES_KEY, seenWas);
      await wantPacks('act 1', 'jelly normal');
    }
  },
});

story('sound/jelly-attack-takes-carry-on-a-phone', {
  about: 'Every recorded take of the jelly\'s attacks (each jelly type\'s pack, the lightning pack and the shared core sounds but the jump and land) has at least 45% of its energy above 400 Hz, measured as sounds.html does (a 400 Hz high-pass): a phone speaker plays little below that. tools/remaster.mjs brought the sub-bass takes (Fire\'s hit, the Normal launch, the blow, the heavy hit) up from under 30%.',
  setup() { setupFight(); },
  async play() {
    const packs = await packList(), low = [];
    let checked = 0;
    for (const P of Object.values(packs)) {
      if (!P.for.some((t) => t.startsWith('jelly ')) && P !== packs.core) continue;   // the core pack holds the bubble's shared blow, pop, hit and kill
      const buf = await new OfflineAudioContext(1, 1, 48000).decodeAudioData(await (await fetch(`/assets/audio/${P.file}`)).arrayBuffer());
      for (const [role, r] of Object.entries(P.roles)) {
        if (['jump', 'land'].includes(r.cue[0])) continue;
        for (const t of r.takes) {
          const n = Math.ceil(t.length * buf.sampleRate), seg = new AudioBuffer({ length: n, sampleRate: buf.sampleRate });
          seg.copyToChannel(buf.getChannelData(0).subarray(Math.round(t.start * buf.sampleRate), Math.round(t.start * buf.sampleRate) + n), 0);
          const oc = new OfflineAudioContext(1, n, buf.sampleRate), s = oc.createBufferSource(), f = oc.createBiquadFilter();
          f.type = 'highpass'; f.frequency.value = 400; s.buffer = seg; s.connect(f).connect(oc.destination); s.start();
          const hi = (await oc.startRendering()).getChannelData(0), all = seg.getChannelData(0);
          let a = 0, b = 0;
          for (let i = 0; i < n; i++) { a += hi[i] ** 2; b += all[i] ** 2; }
          checked++;
          if (a < 0.45 * b) low.push(`${role} ${Math.round(100 * a / b)}%`);
        }
      }
    }
    return ok(checked > 60 && !low.length, { checked, low });
  },
});

story('sound/element-hits-and-damage-ticks-play-no-generic-thud', {
  about: "The generic hit thud plays only where a hit has no sound of its own: a plain hit thuds; an Element's hit (its own hit sound plays, even a heavy one), a lightning arc, and the damage ticks of poison, acid, venom and Frostbite (every 0.5 s) play none; Burn stays as it was, with none.",
  setup() { setupFight(); },
  play() {
    const heard = [], a = roachAt(0, -0.18);
    for (const cue of ['hit', 'heavyHit']) stub(sfx, cue, () => heard.push(cue));
    const hit = (source, feedback, amount = 1) => { const n = heard.length; bus.emit('damage_taken', { targetId: a.id, amount, color: '#fff', source, feedback }); return heard.length - n; };
    const got = {
      plain: hit('bubble', {}), ice: hit('bubble', { element: 'ice' }), heavyGlitter: hit('splash', { element: 'glitter' }, a.maxHp / 2),
      arc: hit('lightning'), poison: hit('poison', { dot: true }), acid: hit('acid', { dot: true }),
      venom: hit('venom', { tick: true, soft: true }), frostbite: hit('ice', { tick: true }), burn: hit('fire', { dot: true }),
    };
    const { plain, ...rest } = got;
    return ok(plain === 1 && Object.values(rest).every((n) => n === 0), got);
  },
});

story('sound/a-lightning-strike-runs-along-its-chain', {
  about: "A Lightning shot's strike and its 3 arcs sound one after another down the chain, 30 to 60 ms apart (not all on one frame), and the strike (its hit, arcs and thunder) holds at most 4 recorded voices at once; the arcs' hits play no generic thud.",
  setup() { setupFight({ bubbles: false, lash: false }); roachAt(0, -0.18); roachAt(0.05, -0.2); roachAt(-0.05, -0.21); roachAt(0.01, -0.26); },
  async play() {
    unlockAudio();
    const loaded = (await loadPack('jelly-lightning')) && (await loadPack('lightning')), { ctx } = audio(), packs = await packList();
    await wait(400);   // past the repeat gaps of earlier stories' sounds
    const { run, player } = G(), B = run.bubbles, thuds = [];
    for (const cue of ['hit', 'heavyHit']) stub(sfx, cue, () => thuds.push(cue));
    withElement('lightning');
    B.elementVolley('lightning', run.mods.element.lightning, player.position.clone().add(V(0, 0.06, 0)), run.S, run.mods);
    const started = watchTakes(ctx);   // (after the launch: the strike's takes only)
    // the audio clock held still while the shot lands, as it is within one frame of play (a story's frames run faster than the sound)
    const t0 = ctx.currentTime;
    Object.defineProperty(ctx, 'currentTime', { configurable: true, get: () => t0 });
    try { for (let f = 0; f < 90 && B.list.length; f++) { B.fly(1 / 60, run.S, run.mods); B.effects(1 / 60, run.S); } } finally { delete ctx.currentTime; }
    const chainAt = packs['jelly-lightning'].roles['lightning-chain'].takes.map((t) => t.start);
    const chain = started.filter((t) => t.rate > 0.9 && chainAt.some((s) => Math.abs(s - t.from) < 0.06)).sort((a, b) => a.when - b.when);   // the arcs: the jelly's thunder is a chain take too, at 0.8 speed
    const steps = chain.slice(1).map((t, i) => +(t.when - chain[i].when).toFixed(3));
    const most = started.most();
    return ok(loaded && chain.length === 4 && steps.every((d) => d >= 0.03 && d <= 0.06) && most <= 4 && !thuds.length,
      { loaded, takes: started.length, chain: chain.length, steps, most, thuds });
  },
});

// ---- Sound experiments behind URL flags (sfx.js soundX: ?bubblesynth=1, ?room=1) ------------------------------
// render `play` alone on a fresh offline context: its samples, and how many oscillators, buffer sources and convolvers it made
async function renderCount(S, play, { secs = 1, act = 1 } = {}) {
  const R = 48000, oc = new OfflineAudioContext(1, R * secs, R), { when } = S.preview(oc, oc.destination), made = { osc: 0, src: 0, conv: 0 };
  for (const [k, n] of [['createOscillator', 'osc'], ['createBufferSource', 'src'], ['createConvolver', 'conv']]) { const real = oc[k].bind(oc); stub(oc, k, () => { made[n]++; return real(); }); }
  when(0.02); S.wantPacks('act ' + act);
  play(S);
  return { d: (await oc.startRendering()).getChannelData(0), made, R };
}
const peakOf = (d) => d.reduce((m, a) => Math.max(m, Math.abs(a)), 0);
const energyOf = (d) => d.reduce((s, a) => s + a * a, 0);
// how long a sound rings, from its first to its last sample above `rel` of its peak (ms)
function ringMs(d, R, rel = 1e-3) {
  const top = peakOf(d);
  let a = -1, b = -1;
  for (let i = 0; i < d.length; i++) if (Math.abs(d[i]) > top * rel) { if (a < 0) a = i; b = i; }
  return a < 0 ? 0 : (b - a) / R * 1000;
}

story('sound/bubblesynth-flag-pops-ring-at-the-bubbles-size', {
  about: 'With ?bubblesynth=1 the jelly\'s pop is synthesized from its bubble\'s radius (Minnaert: smaller rings higher), starting in 600 Hz to 4 kHz and rising as it fades, under 120 ms, and two pops of one size differ; a bug\'s own pop and every pop without the flag keep today\'s synthesized sound, and the bubble code hands pop its radius.',
  setup() { fresh({ elites: false, bubbles: true, lash: false }); },
  async play() {
    const S = await freshSfx(), off = S.soundX.bubblesynth;
    const today = (await renderCount(S, (s) => s.attackSfx.pop(false))).made;   // no packs offline: today's synthesized pop, 1 tone and 3 crackles
    S.soundX.bubblesynth = true;
    const bug = (await renderCount(S, (s) => s.sfx.pop(false, true))).made;
    const pitchOf = async (r) => {   // its pitch from zero crossings over 12 ms, after the film's 4 ms tick of noise
      const { d, R, made } = await renderCount(S, (s) => s.attackSfx.pop(false, false, null, r));
      const on = d.findIndex((a) => Math.abs(a) > peakOf(d) * 0.05) + R * 0.006;
      let first = -1, last = -1, n = 0;
      for (let i = on + 1; i < on + R * 0.012; i++) if ((d[i] >= 0) !== (d[i - 1] >= 0)) { if (first < 0) first = i; last = i; n++; }
      return { hz: Math.round((n - 1) / 2 / ((last - first) / R)), ms: Math.round(ringMs(d, R)), made: `${made.osc}+${made.src}` };
    };
    const sizes = { tiny: 0.0005, small: 0.004, normal: 0.0065, big: 0.013, huge: 0.05 }, got = {};
    for (const [k, r] of Object.entries(sizes)) got[k] = await pitchOf(r);
    const again = [await pitchOf(0.0065), await pitchOf(0.0065)].map((p) => p.hz);
    S.soundX.bubblesynth = false;
    const real = sfx.pop, seen = [];
    stub(sfx, 'pop', (...a) => { seen.push(a[3]); return real.apply(sfx, a); });
    G().run.bubbles.ricochet({ vel: V(1, 0, 0), m: { position: V(0, 0, 0) }, r: 0.01 }, { normal: V(-1, 0, 0), point: V(0, 0, 0), mesh: null });
    const g = got, inRange = Object.values(g).every((p) => p.hz >= 540 && p.hz <= 5000), short = Object.values(g).every((p) => p.ms < 120);
    return ok(off === false && today.osc === 1 && today.src === 3 && bug.osc === 1 && bug.src === 3
      && g.tiny.hz > g.small.hz && g.small.hz > g.normal.hz && g.normal.hz > g.big.hz && g.big.hz > g.huge.hz && g.huge.hz < 800 && g.tiny.hz > 3500
      && inRange && short && Object.values(g).every((p) => p.made === '1+1') && new Set([g.normal.hz, ...again]).size > 1 && seen[0] === 0.01,
    { off, today, bug, got, again, seen });
  },
});

story('sound/bubblesynth-flag-takes-the-place-of-the-recorded-pop', {
  about: 'With the Normal Jelly\'s pack in, its pop plays the recorded normal-hit take; with ?bubblesynth=1 no recorded take plays for it (the synthesized pop replaces it), and a bug\'s pop never changes.',
  setup() { setupFight(); },
  async play() {
    const S = await freshSfx();
    S.unlock();
    try {
      const loaded = await S.loadPack('jelly-normal'), played = {};
      for (const flag of [false, true]) {
        S.soundX.bubblesynth = flag; S.freeVoices();
        await wait(40);   // past the pop's repeat gap
        const log = S.cueLog(() => 0);
        S.attackSfx.pop(false, false, null, 0.0065);
        S.cueLog(null);
        played[flag] = log.filter((c) => c.recorded).map((c) => c.cue).join() || 'none';
      }
      return ok(loaded && played.false === 'normal-hit' && played.true === 'none', { loaded, played });
    } finally { S.soundX.bubblesynth = false; S.freeVoices(); await S.audio()?.ctx.close(); }
  },
});

story('sound/room-flag-adds-one-shared-room-under-hits-and-kills', {
  about: 'With ?room=1 the jelly\'s hits and kills ring on in one shared ConvolverNode (one for every sound, made once at the run\'s start), well under the dry sound; act 2\'s tiled bathroom rings longest and act 3\'s bedroom shortest. Launches, pops and menu sounds stay dry, and without the flag no convolver is made and nothing rings on.',
  setup() { setupFight(); },
  async play() {
    const S = await freshSfx();
    stub(Math, 'random', () => 0.5);   // the synthesized sounds' own jitter, so a render with the room and one without play the same notes
    const fight = (s) => { s.sfx.hit(); s.sfx.kill(1); };
    const dry = await renderCount(S, fight), wetBy = {};
    const plain = await renderCount(S, (s) => { s.attackSfx.blow(); s.attackSfx.pop(false); s.sfx.uiBack(); });
    S.soundX.room = true;
    for (const act of [1, 2, 3]) {
      const w = await renderCount(S, fight, { act }), d = w.d.map((a, i) => a - dry.d[i]);   // a hit and a kill: one convolver for both
      wetBy[act] = { conv: w.made.conv, ms: Math.round(ringMs(d, w.R)), db: +(10 * Math.log10(energyOf(d) / energyOf(dry.d))).toFixed(1) };
    }
    const plainRoom = await renderCount(S, (s) => { s.attackSfx.blow(); s.attackSfx.pop(false); s.sfx.uiBack(); });
    S.soundX.room = false;
    let same = 0;
    for (let i = 0; i < plain.d.length; i++) same = Math.max(same, Math.abs(plain.d[i] - plainRoom.d[i]));
    const w = wetBy, dryMs = Math.round(ringMs(dry.d, dry.R));
    return ok(dry.made.conv === 0 && plain.made.conv === 0 && same < 1e-6
      && [1, 2, 3].every((a) => w[a].conv === 1 && w[a].db < -10 && w[a].db > -40) && w[2].ms > w[1].ms && w[1].ms > w[3].ms && w[3].ms > 100,
    { dryMs, wetBy, same });
  },
});

// the attack recordings' level dice (sfx.js vary): 0 to -3 dB, divided by its mean in energy
const DIP_MEAN = Math.sqrt((1 - 10 ** -0.3) / (0.3 * Math.LN10));
const dB = (k) => 20 * Math.log10(k);
// a fresh sfx.js with `packs` in, playing into an offline context (so the dice start from their seed); its takes as they start: { role, rate, level }
async function offlineSfx(...packs) {
  const S = await freshSfx();
  S.unlock();
  const live = S.audio().ctx, loaded = (await Promise.all(packs.map((p) => S.loadPack(p)))).every(Boolean);
  const oc = new OfflineAudioContext(1, 4800, 48000), { when } = S.preview(oc, oc.destination), played = [];
  const make = oc.createBufferSource.bind(oc);
  oc.createBufferSource = () => {
    const s = make(), start = s.start.bind(s), connect = s.connect.bind(s);
    s.connect = (n, ...a) => { s.out ||= n; return connect(n, ...a); };
    s.start = (...a) => { played.push({ rate: s.playbackRate.value, level: s.out?.gain.value, from: a[1] }); return start(...a); };
    return s;
  };
  return { S, live, loaded, when, played, oc };
}

story('sound/takes-play-in-a-random-order-never-the-last-two-again', {
  about: "A recorded role picks its next take at random with the sound's own dice (never Math.random), never one of the last 2 it played (with 2 takes, never the last one): over 200 kills every take plays, none comes back within 2, and the order is not the old A-B-C-D round.",
  setup() { setupFight(); },
  async play() {
    const { S, live, loaded, when } = await offlineSfx('core');
    try {
      let rolls = 0; const real = Math.random;
      stub(Math, 'random', () => { rolls++; return real(); });
      const log = S.cueLog(() => 0);
      for (let i = 0; i < 200; i++) { when(i); S.freeVoices(); S.sample('kill'); S.sample('bubble-pop'); }
      S.cueLog(null);
      const takes = (role) => log.filter((c) => c.recorded && c.cue === role).map((c) => c.take), k = takes('kill'), p = takes('bubble-pop');
      const fresh = k.every((t, i) => (i < 1 || t !== k[i - 1]) && (i < 2 || t !== k[i - 2])), every = new Set(k).size === 4;
      const round = k.every((t, i) => !i || t === (k[i - 1] + 1) % 4), pops = p.every((t, i) => !i || t !== p[i - 1]);
      return ok(loaded && k.length === 200 && fresh && every && !round && pops && rolls === 0, { loaded, plays: k.length, fresh, every, round, pops, rolls, first: k.slice(0, 12).join('') });
    } finally { S.freeVoices(); await live.close(); }
  },
});

story('sound/attack-takes-vary-in-pitch-and-level-at-the-same-loudness', {
  about: "Each play of the jelly's attack recordings (here a kill) varies in pitch within ±60 cents and in level from 0 to -3 dB, lifted by that level's mean (about 1.4 dB), so their average loudness is what it was (within 0.3 dB over 400 plays); the rewards pack (a hurt) still plays at its own speed and level.",
  setup() { setupFight(); },
  async play() {
    const { S, live, loaded, when, played } = await offlineSfx('core', 'rewards'), packs = await packList();
    try {
      for (let i = 0; i < 400; i++) { when(i); S.freeVoices(); S.sample('kill'); }
      const kills = played.splice(0), vol = packs.core.roles.kill.vol;
      const cents = kills.map((p) => 1200 * Math.log2(p.rate)), level = kills.map((p) => dB(p.level / vol));
      const energy = +dB(Math.sqrt(kills.reduce((a, p) => a + (p.level / vol) ** 2, 0) / kills.length)).toFixed(3);
      for (let i = 0; i < 20; i++) { when(500 + i); S.freeVoices(); S.sample('hurt'); }
      const hurt = played.every((p) => p.rate === 1 && Math.abs(p.level - packs.rewards.roles.hurt.vol) < 1e-6);
      const span = { cents: [Math.min(...cents), Math.max(...cents)].map((c) => +c.toFixed(1)), dB: [Math.min(...level), Math.max(...level)].map((d) => +d.toFixed(2)) };
      const inside = span.cents[0] >= -60 && span.cents[1] <= 60 && span.cents[1] - span.cents[0] > 100
        && span.dB[0] >= -3 - dB(DIP_MEAN) - 0.01 && span.dB[1] <= -dB(DIP_MEAN) + 0.01 && span.dB[1] - span.dB[0] > 2.5;
      return ok(loaded && inside && Math.abs(energy) < 0.3 && hurt && played.length === 20, { loaded, span, energy, hurt });
    } finally { S.freeVoices(); await live.close(); }
  },
});

story('sound/a-quick-repeat-of-a-hit-plays-quieter', {
  about: 'The first hit is loud and the rest quieter: each repeat of a role within 150 ms of the last plays 2.5 dB quieter (on top of its 0 to -3 dB dice), down to -9 dB, and 150 ms without it starts it over at full level. A later part of one event (`again: false`, a chain\'s arcs) takes the event\'s level and is not counted.',
  setup() { setupFight(); },
  async play() {
    const { S, live, loaded, when, played } = await offlineSfx('core'), packs = await packList();
    try {
      const at = [0, 0.05, 0.1, 0.15, 0.2, 0.25, 0.3, 0.6, 0.7, 1.2, 1.25, 1.3], dip = [0, 2.5, 5, 7.5, 9, 9, 9, 0, 2.5, 0, 0, 2.5];
      for (const [i, t] of at.entries()) { when(t); S.freeVoices(); S.sample('kill', { again: i !== 10 }); }   // 1.25: part of the same event (a chain's arc)
      const vol = packs.core.roles.kill.vol, got = played.map((p) => +(dB(p.level / vol) + dB(DIP_MEAN)).toFixed(2));   // its own level, before the dice's lift
      const right = got.length === at.length && got.every((d, i) => d <= -dip[i] + 0.01 && d >= -dip[i] - 3.01);
      return ok(loaded && right, { loaded, got, dip });
    } finally { S.freeVoices(); await live.close(); }
  },
});

story('sound/hits-and-kills-are-heard-from-the-bugs-side', {
  about: "A plain hit's thud, a kill and a Lightning hit are heard toward the bug's side of the screen, never past ±0.5: a bug left of the jelly on the left, one on its right on the right. A hit 3 m from the camera plays up to 3 dB softer through a one-pole lowpass; a near one gets no filter.",
  setup() { setupFight({ bubbles: false, lash: false }); },
  async play() {
    unlockAudio();
    const loaded = (await loadPack('core')) && (await loadPack('jelly-lightning')), { ctx } = audio();
    await wait(400);   // past the repeat gaps of earlier stories' sounds
    const { player, run, enemies, tpc } = G(), cam = tpc.camera;
    tpc.snapTo(player.position); step(2); cam.updateMatrixWorld();   // the camera behind the jelly, as on screen
    const m = cam.matrixWorld.elements, right = V(m[0], 0, m[2]).normalize(), ahead = V(-m[8], 0, -m[10]).normalize();
    const beside = (k) => player.position.clone().addScaledVector(right, 0.22 * k).addScaledVector(ahead, 0.15);
    const pans = [], lows = [];
    const panner = ctx.createStereoPanner.bind(ctx); stub(ctx, 'createStereoPanner', () => { const p = panner(); pans.push(p.pan); return p; });
    const iir = ctx.createIIRFilter.bind(ctx); stub(ctx, 'createIIRFilter', (...a) => { lows.push(a); return iir(...a); });
    const heard = async (play) => { freeVoices(); const n = pans.length; play(); await wait(60); return pans.slice(n).map((p) => +p.value.toFixed(3)); };
    const left = spawn('roach', beside(-1), { still: true, hp: 50 }), rightBug = spawn('roach', beside(1), { still: true, hp: 50 });
    const hit = (e) => bus.emit('damage_taken', { targetId: e.id, amount: 1, color: '#fff', source: 'bubble', feedback: {} });
    const got = {
      hitLeft: await heard(() => hit(left)), hitRight: await heard(() => hit(rightBug)),
      killLeft: await heard(() => { enemies.applyDamage(left, 999); return Promise.resolve(); }),
    };
    withElement('lightning');
    const n = pans.length;
    run.bubbles.elementVolley('lightning', run.mods.element.lightning, player.position.clone().add(V(0, 0.06, 0)), run.S, run.mods);
    for (let f = 0; f < 90 && run.bubbles.list.length; f++) { run.bubbles.fly(1 / 60, run.S, run.mods); run.bubbles.effects(1 / 60, run.S); }
    got.lightningRight = pans.slice(n).map((p) => +p.value.toFixed(3));
    const near = lows.length;
    freeVoices();
    heardAt(cam.position.clone().addScaledVector(ahead, 3), () => sample('kill'));
    got.farFiltered = lows.length - near;
    const all = Object.values(got).filter(Array.isArray).flat();
    return ok(loaded && got.hitLeft[0] < -0.1 && got.hitRight[0] > 0.1 && got.killLeft[0] < -0.1 && got.lightningRight.length > 0 && got.lightningRight.every((p) => p > 0)
      && all.every((p) => Math.abs(p) <= 0.5) && near === 0 && got.farFiltered === 1, { loaded, ...got, near });

  },
});

story('sound/the-openings-voice', {
  about: "The voice over how an act of the new world opens (src/opening-voice.js): each of the four has its own recording, longer than its opening and silent at its end. It starts with the opening, waits under the pause menu and picks up at the same place, comes in part way when sound comes on late, fades without a jump when the opening is hurried, rings on past an opening left to finish, and stays out while there is no sound to hear.",
  setup() { fresh(); },
  async play() {
    const files = {};
    for (const [world, opens] of [['jungle', 8.2], ['mire', 5], ['shore', 5], ['coast', 5]]) {
      const b = await new OfflineAudioContext(2, 1, 48000).decodeAudioData(await (await fetch(`./assets/audio/opening-${world}.mp3`)).arrayBuffer()), d = b.getChannelData(0);
      let top = 0, end = 0; for (let i = 0; i < d.length; i++) { const v = Math.abs(d[i]); top = Math.max(top, v); if (i > d.length - 4800) end = Math.max(end, v); }
      files[world] = b.duration > opens + 2 && top > 0.2 && top < 0.98 && end < 0.01;
    }
    const plays = [], ctx = { state: 'running', currentTime: 0, decodeAudioData: async () => ({ duration: 8 }),
      createGain: () => ({ gain: { value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, cancelAndHoldAtTime() {}, setTargetAtTime() {} }, connect: (n) => n }),
      createBufferSource: () => { const s = { connect: (n) => n, start: (t, from) => { s.from = from; }, stop: (t) => { s.ends = t; } }; plays.push(s); return s; } };
    const A = { ctx, music: {} }, voice = async () => { const v = new OpeningVoice('./assets/audio/opening-mire.mp3'); await v.load(ctx); plays.length = 0; return v; };
    const O = { on: true, moves: true, hurried: false, ran: 0.02 }, v = await voice();
    v.follow(null, O); const silent = !plays.length && !v.leads;
    v.follow(A, O); v.follow(A, O); const starts = plays.length === 1 && plays[0].from === 0.02 && v.leads;
    O.moves = false; O.ran = 1; v.follow(A, O); const waits = plays[0].ends < 0.5 && !v.leads;
    O.moves = true; v.follow(A, O); const resumes = plays.length === 2 && plays[1].from === 1;
    O.on = false; v.follow(A, O); const rings = plays[1].ends === undefined && !v.leads;
    const h = await voice(), P = { on: true, moves: true, hurried: false, ran: 0.6 };
    h.follow(A, P); const late = plays[0].from === 0.6;
    P.hurried = true; h.follow(A, P); h.follow(A, P); const fades = plays.length === 1 && plays[0].ends > 0.5 && plays[0].ends < 1.5;
    // a real fade, hurried a second and a half in: it slides down from the voice's own level, and never jumps
    const X = new OfflineAudioContext(1, 48000 * 3, 48000), one = X.createBuffer(1, 48000 * 3, 48000); one.getChannelData(0).fill(1);
    const R = { ctx: { state: 'running', get currentTime() { return X.currentTime; }, decodeAudioData: async () => one, createGain: () => X.createGain(), createBufferSource: () => X.createBufferSource() }, music: X.destination };
    const f = new OpeningVoice('./assets/audio/opening-mire.mp3'), Q = { on: true, moves: true, hurried: false, ran: 0 }; await f.load(R.ctx); f.follow(R, Q);
    X.suspend(1.5).then(() => { Q.hurried = true; f.follow(R, Q); X.resume(); });
    const out = (await X.startRendering()).getChannelData(0); let drop = 0; for (let i = 4800; i < 48000 * 2.3; i++) drop = Math.max(drop, Math.abs(out[i] - out[i - 48]));
    const slides = drop < 0.02 && out[48000] > 0.5 && Math.abs(out[48000 * 2.5]) < 1e-4;
    return ok(Object.values(files).every(Boolean) && slides && silent && starts && waits && resumes && rings && late && fades, { files, slides, drop, silent, starts, waits, resumes, rings, late, fades });
  },
});
