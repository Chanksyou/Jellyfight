// Stories: the Stillclaw's sounds (sfx.still… in src/sfx.js), drawn offline without their recordings and measured as the Underbell's are (./underbell-sounds.js):
// that they play, that a phone's speaker can carry them, that the ones with a time keep it, and that a hit is louder than its own tell. Then its recordings, and its song.
import { cueLog, freeVoices, sfx, unlock as unlockAudio } from '../sfx.js';
import { Music, SONGS } from '../music.js';
import { G, fresh, ok, stillFight, story } from './kit.js';
import { draw, freshSfx } from './underbell-sounds.js';

const R = 48000;
// every one as the fight calls it: [its arguments, the longest it may be heard (s), how a phone must carry it]. That is 1 for an attack or its tell: at least 85% of its
// energy above 400 Hz. A heavy one has the ground under it on purpose, so its share is small; it gives instead how loud the part above 400 Hz must be by itself (RMS of its
// loudest tenth of a second): what that very sound had when it was all dry, so weight is only ever added under what a phone plays, never put in its place
const ALL = {
  stillStir: [[1], 2.6, 0.012], stillIn: [[2.5], 2.5], stillRise: [[3], 3, 0.019], stillShed: [[], 1.8], stillPlates: [[0], 0.6], stillUp: [[], 1.4, 0.013],
  stillRoar: [[1], 2.4, 0.027], stillHush: [[], 1.25, 1], stillScuttle: [[0.7], 0.7, 1], stillSlam: [[1], 1, 0.027], stillLeap: [[], 0.75, 0.025], stillLand: [[1], 1.2, 0.027], stillHeart: [[1], 0.45, 0.008], stillDrag: [[0.9], 0.9, 1],
  stillRaise: [[1.15], 1.15, 1], stillSet: [[], 0.95, 0.025], stillCock: [[0.5], 0.5, 1], stillFlick: [[], 0.4, 1], stillSlide: [[0.5], 0.5, 1], stillCrumble: [[1], 0.7, 1], stillStep: [[1], 0.12, 0.0028], stillTurn: [[], 0.9, 1], stillRun: [[0.7], 0.7, 0.015],
  stillSmash: [[], 0.5, 0.016], stillTip: [[], 1.6, 0.025], stillGrowl: [[1.2], 1.2, 0.0205], stillBurst: [[0], 0.5, 0.0165], stillCreak: [[1.2], 1.2, 1], stillGate: [[], 0.9, 0.0265], stillStomp: [[], 0.75, 0.013], stillOffer: [[1.6], 1.6, 1], stillFace: [[], 0.4, 1], stillShut: [[], 0.75, 0.0205],
  stillThrow: [[0.8], 0.8, 0.027], stillHurt: [[], 0.6], stillCrust: [[1], 0.4, 1], stillCrustOff: [[], 0.5, 1], stillShell: [[], 0.3, 1], stillLight: [[0], 1.4], stillOut: [[], 1.3],
  stillGustUp: [[1], 1, 1], stillGust: [[1.2], 1.2, 1], stillBoltUp: [[0.9], 0.9, 1], stillBolt: [[], 0.5, 1], stillEmber: [[0], 0.3, 1], stillFlame: [[], 0.7, 1], stillIceUp: [[1], 1, 1], stillIce: [[], 0.6, 1],
  stillCloud: [[2], 2, 1], stillPoison: [[], 0.9, 1], stillPrismUp: [[0.9], 0.9, 1], stillPrism: [[], 0.4, 1], stillStop: [[], 2, 0.025], stillSplit: [[], 1.6], stillLift: [[3], 3], stillSmall: [[], 1.8], stillGo: [[0], 1.7],
};
// what comes just before what
const TELLS = [['stillRaise', 'stillSet'], ['stillRaise', 'stillSlam'], ['stillLeap', 'stillLand'], ['stillHush', 'stillRoar'], ['stillCock', 'stillFlick'], ['stillTurn', 'stillRun'], ['stillGrowl', 'stillBurst'], ['stillCreak', 'stillGate'], ['stillOffer', 'stillShut'], ['stillGustUp', 'stillGust'], ['stillBoltUp', 'stillBolt'], ['stillEmber', 'stillFlame'], ['stillIceUp', 'stillIce'], ['stillCloud', 'stillPoison'], ['stillPrismUp', 'stillPrism']];

story('sound/stillclaw-sounds-play-when-on-and-never-when-off', {
  about: 'Every sound of the Stillclaw plays with sound on, plays only once when asked for twice at once, and makes nothing (and never throws) before the first tap or while muted; the list these stories check is every one there is.',
  setup() { fresh({ bubbles: false }); },
  async play() {
    const S = await freshSfx(), names = Object.keys(S.sfx).filter((k) => /^still[A-Z]/.test(k)), bad = [];
    for (const k of names) S.sfx[k]();                                       // before the first tap: no sound, no error
    const c = new OfflineAudioContext(1, R, R), { when } = S.preview(c, c.destination); let made = 0;
    for (const k of ['createOscillator', 'createBufferSource']) { const real = c[k].bind(c); c[k] = () => { made++; return real(); }; }
    const count = (k, ...a) => { made = 0; S.sfx[k](...a); return made; };
    for (const k of names) {
      when(0.05); const on = count(k, ...ALL[k][0]), again = count(k, ...ALL[k][0]);
      when(0.05); const plain = count(k); when(0.05); S.setMuted(true); const off = count(k, ...ALL[k][0]); S.setMuted(false);
      if (!on || again || !plain || off) bad.push({ k, on, again, plain, off });
    }
    return ok(names.length === Object.keys(ALL).length && !bad.length, { sounds: names.length, bad });
  },
});

story('sound/stillclaw-sounds-carry-on-a-phone-and-never-clip', {
  about: 'Every sound of the Stillclaw can be heard and stays far from clipping, alone or with the others of a busy moment; an attack and its tell have at least 85% of their energy above 400 Hz, where a phone\'s speaker plays, and the rest at least 45%, but for its heavy blows, whose part above 400 Hz is alone at least as loud as the whole dry sound\'s was before they had any weight; each is over when it should be, none takes more than 24 voices to make, and every hit is louder than the sound that warns of it.',
  setup() { fresh({ bubbles: false }); },
  async play() {
    const names = Object.keys(ALL), made = await draw(names.map((k) => [k, ...ALL[k]])), bad = [], peak = Object.fromEntries(made.map((m) => [m.name, m.peak]));
    for (const m of made) {
      const how = ALL[m.name][2], heavy = how > 0 && how < 1, carried = heavy ? m.phone >= how : m.share >= (how ? 0.85 : 0.45);
      if (!(m.peak > 0.015 && m.peak < (heavy ? 0.65 : 0.35) && carried && m.after < m.peak * 0.01 && m.nodes <= 24)) bad.push({ name: m.name, peak: m.peak, share: m.share, phone: m.phone, after: m.after, nodes: m.nodes });
    }
    const soft = TELLS.filter(([a, b]) => peak[b] < peak[a] * 1.25).map(([a, b]) => [a, peak[a], b, peak[b]]);
    const piles = await draw([
      [[0, 1, 2, 3, 4, 5].map((i) => ['stillBurst', i]).concat([['stillHurt'], ['stillShell']]), [], 1.5],                                  // Growl, six pieces standing
      [[['stillRun'], ['stillSmash'], ['stillCrumble', 1], ['stillShell'], ['stillFlame'], ['stillBolt'], ['stillHurt']], [], 1.5],        // the charge, with two jellies' attacks landing on it
      [[['stillLand', 1], ['stillBurst', 0], ['stillBurst', 1], ['stillHurt']], [], 1.5], [[['stillGate'], ['stillGust'], ['stillIce'], ['stillPoison'], ['stillPrism']], [], 1.5], [[0, 1, 2, 3, 4].map((i) => ['stillPlates', i]).concat([['stillRise'], ['stillShed'], ['stillUp']]), [], 3]]);
    return ok(!bad.length && !soft.length && piles.every((p) => p.peak < 0.9), { bad, soft, piles: piles.map((p) => +p.peak.toFixed(2)) });
  },
});

story('sound/stillclaw-sounds-keep-their-time', {
  about: 'A sound of the Stillclaw told how long to last is silent from then on, short or long, and still going just before; its breath in, the growl and the Offer\'s hum are loudest at their end.',
  setup() { fresh({ bubbles: false }); },
  async play() {
    const timed = { stillIn: [1, 4], stillRise: [1.5, 5], stillRaise: [0.4, 2], stillCock: [0.2, 1.2], stillSlide: [0.2, 1], stillRun: [0.3, 1.5], stillGrowl: [0.5, 2.5], stillCreak: [0.4, 2.5], stillOffer: [0.6, 3], stillThrow: [0.4, 2], stillScuttle: [0.2, 2], stillDrag: [0.3, 1.5], stillGustUp: [0.4, 2], stillGust: [0.5, 3], stillBoltUp: [0.4, 2], stillIceUp: [0.4, 2], stillCloud: [0.6, 4], stillPrismUp: [0.4, 2], stillLift: [1.5, 6] };
    const calls = Object.entries(timed).flatMap(([k, l]) => l.map((s) => [k, [s], s])), runs = await draw(calls), bad = [];
    runs.forEach((m, i) => { const s = calls[i][2], end = m.loud(s * 0.8, s); if (m.after > m.peak * 0.01 || end < m.peak * 0.03) bad.push([m.name, s, 'end', end / m.peak, m.after / m.peak]); if (['stillIn', 'stillGrowl', 'stillOffer'].includes(m.name) && end < 2 * m.loud(0, s * 0.25)) bad.push([m.name, s, 'does not build']); });
    return ok(!bad.length, { bad });
  },
});

story('sound/stillclaw-is-recorded', {
  about: 'A run that ends at the Stillclaw asks for its sound pack by itself, and every role in the pack then plays a real recording when its cue is called (without the pack each still sounds: the stories above play them all with none).',
  shore: true, setup() {},
  async play() {
    unlockAudio(); const B = stillFight(); B.cool = 1e9; B.worn.wait = 1e9;
    const { roles } = (await (await fetch('/assets/audio/packs.json')).json())['boss-stillclaw'], wait = (ms) => new Promise((r) => setTimeout(r, ms)), missing = [];
    const plays = (role, [cue, ...args]) => { freeVoices(); const log = cueLog(() => 0); sfx[cue](...args); cueLog(null); return log.some((c) => c.cue === role && c.recorded); };
    let asked = false; for (let i = 0; i < 20 && !asked; i++) { await wait(1000); asked = plays('still-slam', roles['still-slam'].cue); }   // (nobody but the run asks: no loadPack here)
    for (const [role, r] of Object.entries(roles)) { await wait(950); if (!plays(role, r.cue)) missing.push(role); }
    return ok(asked && !missing.length, { asked, missing, roles: Object.keys(roles).length });
  },
});

story('sound/stillclaw-has-its-own-song', {
  about: 'The Stillclaw\'s own synthesized song, which plays till its recording has loaded. It is quieter than the Vacuum\'s all the way, every fourth bar of it is empty until its last part, and each part of the fight puts more into it.',
  shore: true, setup() {},
  async play() {
    const B = stillFight(), st = G().run.musicState(), song = SONGS.stillclaw, R2 = 24000, out = {};
    const level = async (name, I) => {
      const bar = 60 / SONGS[name].bpm * 4, secs = bar * 8, c = new OfflineAudioContext(1, Math.ceil(secs * R2), R2), m = new Music(c, c.destination); m.play(name, 0.01);
      for (let t = 0; t < secs; t += 0.25) { m.target = m.I = I; m.schedule(Math.min(secs, t + 0.25)); }
      const d = (await c.startRendering()).getChannelData(0), rms = (a, b) => Math.sqrt(d.subarray(Math.round(a * R2), Math.round(b * R2)).reduce((s, v) => s + v * v, 0) / ((b - a) * R2));
      return { all: rms(0.2, secs), empty: rms(bar * 3.6, bar * 3.98), full: rms(bar * 2, bar * 2.98) };   // (the fourth bar, once the hall has died away)
    };
    for (const [k, I] of [['one', 0.66], ['two', 0.84], ['three', 0.95], ['end', 1.05]]) out[k] = await level('stillclaw', I);
    out.vacuum = (await level('machinery', 0.66)).all;
    const steps = ['one', 'two', 'three', 'end'].map((k) => out[k].all), grows = steps.every((v, i) => !i || v > steps[i - 1] * 1.1);
    return ok(B.music === 'stillclaw' && st.song === 'stillclaw' && song && grows && steps[2] < out.vacuum && out.one.empty < out.one.full * 0.1 && out.end.empty > out.end.full * 0.2, { song: st.song, track: st.track ?? null, ...out });
  },
});
