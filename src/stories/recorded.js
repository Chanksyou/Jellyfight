// Stories: what recordings do to the sounds they are laid over (recorded.js), for the Elites played by position. Drawn offline and measured: nobody listens here. Shared helpers are in ./kit.js.
import { act3, fetchPacks, fresh, letGo, ok, spy, startBull, startCroc, step, story } from './kit.js';
import { cueLog, freeVoices, sfx } from '../sfx.js';
import { SOUNDS } from '../coast-sound.js';
import { outlet, sound } from '../shore-sound.js';

const R = 16000, PACKS = { 'elite-holdfast': ['holdfast-', 'hold-stone'], 'elite-broodkeeper': ['brood-', 'keeper-snap'], 'elite-nightmantle': ['mantle-', 'night-land'] };
const kindsOf = (pack) => Object.keys(SOUNDS).filter((k) => k.startsWith(PACKS[pack][0]) && SOUNDS[k].recorded);
// each of `calls` ([kind, take, size]) on its own for `secs`: its loudest 50 ms and when, its peak, when it is over, and how many recordings were in it
async function hear(calls, secs) {
  const N = Math.round(secs * R), c = new OfflineAudioContext(2, N * calls.length, R), A = outlet(c, c.destination), used = []; let n = 0; const real = c.createBufferSource.bind(c);
  c.createBufferSource = () => { const s = real(), start = s.start.bind(s); s.start = (...a) => { if (!s.loop && s.buffer?.duration > 5) n++; return start(...a); }; return s; };      // (a pack is one long buffer)
  const go = (i) => { const [kind, take, size = 1] = calls[i], e = SOUNDS[kind]; n = 0; A.stirred = {}; A.ringing = []; sound(A, kind, { x: 0, z: 0 }, size, null, 1, 0, { [kind]: { ...e, takes: 1, play: (c_, o, t, noise, hard) => e.play(c_, o, t, noise, hard, take) } }); used[i] = n; };
  calls.forEach((_, i) => (i ? c.suspend(i * N / R).then(() => { go(i); c.resume(); }) : go(0)));
  const s = await c.startRendering(), [l, r] = [0, 1].map((i) => s.getChannelData(i)), W = R / 20;
  return calls.map(([kind], i) => { let sum = 0, loud = 0, at = 0, peak = 0, end = 0; for (let j = i * N, k = 0; k < N; j++, k++) { const v = Math.max(Math.abs(l[j]), Math.abs(r[j])); peak = Math.max(peak, v); if (v > 4e-4) end = k / R; sum += l[j] ** 2 + r[j] ** 2; if (k >= W) sum -= l[j - W] ** 2 + r[j - W] ** 2; if (sum > loud) { loud = sum; at = k / R - 0.05; } } return { kind, loud, at, peak, end, used: used[i] }; });
}
const mean = (v, k) => v.reduce((a, q) => a + q[k], 0) / v.length;

for (const [pack, [, role]] of Object.entries(PACKS)) story(`coast/${pack}-is-recorded`, {
  about: 'With its recordings in, every blow, cry and step of this Elite that has some plays them, never much softer than what was there before; the quiet attacks come up out of the music (by about 10 dB at most), but nothing passes the loudest it had by more than 2 dB, clips, or outlasts its time. Asked for softly it is softer. Without them all of it is still heard.',
  coast: true,
  setup() { fresh({ bubbles: false, elites: false }); },
  async play() {
    const kinds = kindsOf(pack), rolls = kinds.flatMap((k) => [0, 1, 2, 3, 4, 5].map((i) => [k, i % SOUNDS[k].takes])), of = (all, k) => all.filter((q) => q.kind === k), secs = Math.max(1, ...kinds.map((k) => SOUNDS[k].long ?? 0)) + 0.9;
    if (!await letGo(role)) return ok(false, { bare: false }); const bare = await hear(rolls, secs); if (!await fetchPacks(pack)) return ok(false, { loaded: false });
    const full = await hear(rolls, secs), soft = await hear(rolls.map(([k, t]) => [k, t, 0.5]), secs);
    const most = Math.max(...kinds.map((k) => mean(of(bare, k), 'loud'))), each = kinds.map((k) => { const [b, f, s] = [bare, full, soft].map((q) => of(q, k)); return { k, top: 10 * Math.log10(mean(f, 'loud') / most), dB: 10 * Math.log10(mean(f, 'loud') / mean(b, 'loud')), softer: mean(s, 'loud') / mean(f, 'loud'), peak: Math.max(...f.map((q) => q.peak)), late: Math.max(...f.map((q) => q.end)) - (SOUNDS[k].long ?? 0.6), used: Math.min(...f.map((q) => q.used)), synth: Math.max(...b.map((q) => q.used)) }; });
    const bad = each.filter((q) => !(q.used > 0 && q.synth === 0 && q.dB < 12.5 && q.top < 2 && q.dB > -4 && q.softer < 1.1 && q.peak < 0.45 && q.late < 0.6));
    return ok(kinds.length > 15 && !bad.length, JSON.parse(JSON.stringify({ bad, kinds: kinds.length }, (_, v) => (typeof v === 'number' ? +v.toPrecision(3) : v))));
  },
});

// what it is that tells you a blow is coming ends when the blow does, and a blow is loudest as it lands: recordings must not move either
story('coast/elite-blows-land-on-time', {
  about: 'Of the Holdfast, the Broodkeeper and the Nightmantle: what lands or snaps is at its loudest within an eighth of a second of the hit, and what warns by building up is loudest in its second half. With their recordings in, and without.',
  coast: true,
  setup() { fresh({ bubbles: false, elites: false }); },
  async play() {
    const hits = { 'holdfast-bites': 0, 'holdfast-lands': 0, 'holdfast-sprays': 0, 'holdfast-stopped': 0, 'holdfast-whips': 0.17, 'brood-snap': 0, 'brood-lash': 0.08, 'brood-crack': 0, 'brood-spines': 0, 'mantle-folds': 0, 'mantle-lands': 0, 'mantle-lash': 0, 'mantle-snap': 0, 'mantle-bites': 0.02 }, winds = { 'brood-draw': 0.72, 'brood-breath': 0.8, 'brood-glow': 1.06, 'brood-creak': 0.96, 'brood-coil': 0.5, 'mantle-runs': 1.03, 'mantle-sinks': 0.94, 'mantle-falls': 0.94, 'mantle-dawns': 1.1, 'holdfast-gathers': 0.7 };
    const calls = Object.keys({ ...hits, ...winds }).flatMap((k) => [0, 1, 2].map((t) => [k, t % SOUNDS[k].takes])), wrong = (all) => all.filter((g) => (g.kind in hits ? Math.abs(g.at - hits[g.kind]) > 0.125 : g.at < winds[g.kind] * 0.5));
    if (!await letGo(...Object.values(PACKS).map(([, r]) => r))) return ok(false, { bare: false }); const bare = wrong(await hear(calls, 1.8)); if (!await fetchPacks(...Object.keys(PACKS))) return ok(false, { loaded: false }); const late = [...bare, ...wrong(await hear(calls, 1.8))];
    return ok(!late.length, JSON.parse(JSON.stringify({ late }, (_, v) => (typeof v === 'number' ? +v.toPrecision(3) : v))));
  },
});

// The Elites of acts 3 and 4, whose sounds are sfx.js's own: a take over each one's synthesised sound (docs/agents/sound.md)
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
act3('sound/act-3-and-4-elites-have-a-recorded-sound-for-every-role', {
  about: 'Every recorded role of the Alligator, the Bull, the Coffer, the Singing Bowl, the Mushroom Pillow and the Headphones plays its take when its cue is called. In the fight the Bull stamps with its own hoof before a rush, and the Alligator shoves off with its own leap before it pounces; neither borrows the other\'s thump for it.',
  setup() { fresh({ elites: false, bubbles: false, lash: false }); },
  async play() {
    const names = ['croc', 'bull', 'coffer', 'bowl', 'pillow', 'headphones'].map((k) => `elite-${k}`); if (!await fetchPacks(...names)) return ok(false, { loaded: false });
    const packs = await (await fetch('/assets/audio/packs.json')).json(), missing = []; let roles = 0; await wait(500);
    for (const name of names) for (const [role, r] of Object.entries(packs[name].roles)) { roles++; freeVoices(); const log = cueLog(() => 0); sfx[r.cue[0]](...r.cue.slice(1)); cueLog(null); if (!log.some((c) => c.cue === role && c.recorded)) missing.push(role); await wait(150); }
    const { e: bull } = startBull(0), stamps = spy(sfx, 'bullStamp'), thumps = spy(sfx, 'crocThump'); step(60 * 5, () => bull.state === 'idle'); const stamped = stamps.length, borrowed = thumps.length;
    const { e: croc } = startCroc(2), leaps = spy(sfx, 'crocLeap'), lands = spy(sfx, 'crocThump'); step(60 * 5, () => croc.state === 'idle');
    return ok(roles === 28 && !missing.length && stamped >= 2 && !borrowed && leaps.length === 1 && lands.length >= 1, { roles, missing, stamped, borrowed, leaps: leaps.length, lands: lands.length });
  },
});
