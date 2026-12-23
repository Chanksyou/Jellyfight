// Re-masters a recorded take for phone speakers (docs/agents/sound.md), before tools/sounds.mjs packs it.
// A phone plays little below 400-500 Hz, so a jelly sound whose body is sub-bass is only a click there.
// One chain for every take:
//   1. starts 1 ms before the first sample at 5% of its peak, so the hit lands at once;
//   2. thins the low end gently: a 2nd-order high-pass at 120 Hz (12 dB/octave) and a -6 dB low shelf at 300 Hz;
//   3. adds back the body's harmonics (virtual bass, Eloi et al., DAFx 2020): its 40-300 Hz band through a
//      half-wave rectifier and a soft exponential clipper, kept to 400 Hz-2 kHz, as loud as what step 2 took
//      (K-weighted), so the round, wet body is heard as its harmonics on a phone. 2-4 kHz is left as it was:
//      nothing is brightened (the jelly is wet, round and cool; dry, hard and bright is hostile);
//   4. with `tail` (s): a decaying ceiling from 20 ms on, -60 dB x u³ (u: 0 at 20 ms, 1 at `tail`), so nothing
//      after the first 20 ms is louder than the hit (a late peak comes forward) and the take ends short and dry;
//   5. matches loudness: K-weighted (BS.1770) loudest 100 ms equal to the original's and loudest 400 ms at most
//      0.2 LU above it, so nothing gets louder on desktop; a peak limiter keeps peaks under -1 dBFS.
// Needs ffmpeg. Writes 48 kHz mono float WAV.
//
//   node tools/remaster.mjs <sources folder> <out folder> --only=<pack>   every take of the pack: roles with a
//       `remaster` entry in tools/sounds.json ({} or {"tail": 0.3}) go through the chain, the rest are copied
//   node tools/remaster.mjs <in file> <out.wav> [--tail=0.3]              one file
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const RATE = 48000, HPF = 120, SHELF = [300, -6], BODY = [40, 300], HARM = [400, 2000], MAX_HARM = 20, EARLY = 0.02, SLACK = 0.2, CEIL = 10 ** (-1 / 20);

const ffmpeg = (args, input) => {
  const r = spawnSync('ffmpeg', ['-v', 'error', ...args], { input, maxBuffer: 1 << 30 });
  if (r.status) throw new Error(`ffmpeg ${args.join(' ')}: ${r.stderr}`);
  return r.stdout;
};
const decode = (file) => { const b = ffmpeg(['-i', file, '-ac', '1', '-ar', String(RATE), '-f', 'f32le', '-']); return Float32Array.from(new Float32Array(b.buffer, b.byteOffset, b.byteLength / 4)); };
const write = (file, x) => { fs.mkdirSync(path.dirname(file), { recursive: true }); ffmpeg(['-y', '-f', 'f32le', '-ar', String(RATE), '-ac', '1', '-i', '-', '-c:a', 'pcm_f32le', file], Buffer.from(x.buffer)); };

function run(x, b, a) {
  const y = new Float32Array(x.length);
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < x.length; i++) { const v = b[0] * x[i] + b[1] * x1 + b[2] * x2 - a[1] * y1 - a[2] * y2; x2 = x1; x1 = x[i]; y2 = y1; y1 = v; y[i] = v; }
  return y;
}
// a biquad (RBJ cookbook) over x: 'hp', 'lp', or 'shelf' (a low shelf of `db`, slope 1)
function biquad(x, type, f, q = Math.SQRT1_2, db = 0) {
  const w = 2 * Math.PI * f / RATE, c = Math.cos(w);
  if (type === 'shelf') {
    const A = 10 ** (db / 40), s = Math.sqrt(2 * A) * Math.sin(w), a0 = (A + 1) + (A - 1) * c + s;
    return run(x, [A * ((A + 1) - (A - 1) * c + s), 2 * A * ((A - 1) - (A + 1) * c), A * ((A + 1) - (A - 1) * c - s)].map((v) => v / a0),
      [1, -2 * ((A - 1) + (A + 1) * c) / a0, ((A + 1) + (A - 1) * c - s) / a0]);
  }
  const al = Math.sin(w) / (2 * q), a0 = 1 + al, b = type === 'lp' ? [(1 - c) / 2, 1 - c, (1 - c) / 2] : [(1 + c) / 2, -(1 + c), (1 + c) / 2];
  return run(x, b.map((v) => v / a0), [1, -2 * c / a0, (1 - al) / a0]);
}
const order4 = (x, type, f) => biquad(biquad(x, type, f, 0.5412), type, f, 1.3066);   // 4th-order Butterworth
const peakOf = (x) => x.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
const energy = (x) => x.reduce((s, v) => s + v * v, 0);

// BS.1770 K-weighting at 48 kHz, then the loudest window of `ms`, in LUFS (a take shorter than the window is silent after it)
function loudest(x, ms) {
  const k = run(run(x, [1.53512485958697, -2.69169618940638, 1.19839281085285], [1, -1.69065929318241, 0.73248077421585]), [1, -2, 1], [1, -1.99004745483398, 0.99007225036621]);
  const n = Math.round(ms / 1000 * RATE), sum = new Float64Array(Math.max(k.length, n) + 1);
  for (let i = 0; i < sum.length - 1; i++) sum[i + 1] = sum[i] + (k[i] || 0) ** 2;
  let best = 0;
  for (let i = n; i < sum.length; i++) best = Math.max(best, sum[i] - sum[i - n]);
  return -0.691 + 10 * Math.log10(best / n || 1e-12);
}

// peaks under -1 dBFS: the gain ramps down over 1 ms before a peak and back over 40 ms after it
function limit(x) {
  const att = Math.exp(-1 / (0.001 * RATE)), rel = Math.exp(-1 / (0.04 * RATE)), g = x.map((s) => Math.min(1, CEIL / (Math.abs(s) || 1e-9)));
  for (let i = 1; i < g.length; i++) g[i] = Math.min(g[i], g[i - 1] * rel + 1 - rel);
  for (let i = g.length - 2; i >= 0; i--) g[i] = Math.min(g[i], g[i + 1] * att + 1 - att);
  return x.map((s, i) => s * g[i]);
}

export function remaster(src, { tail } = {}) {
  const top = peakOf(src);
  if (!top) throw new Error('silent take');
  const x = src.slice(Math.max(0, src.findIndex((v) => Math.abs(v) >= top * 0.05) - RATE / 1000));
  // how much quieter than the original z is (dB): the louder of its 100 ms and 400 ms windows decides
  const want100 = loudest(x, 100), want400 = loudest(x, 400) + SLACK;
  const gap = (z) => Math.min(want100 - loudest(z, 100), want400 - loudest(z, 400));
  // 2 and 3: thin the low end, then add the body's harmonics back until it is as loud as before
  const body = order4(biquad(x, 'hp', BODY[0]), 'lp', BODY[1]), bodyTop = peakOf(body) || 1;
  const harm = biquad(order4(body.map((v) => 1 - Math.exp(-Math.max(v / bodyTop, 0))), 'hp', HARM[0]), 'lp', HARM[1]);
  const thin = biquad(biquad(x, 'hp', HPF), 'shelf', SHELF[0], 0, SHELF[1]), mix = (g) => thin.map((v, i) => v + g * harm[i]);
  let lo = 0, hi = Math.sqrt(MAX_HARM * energy(body) / (energy(harm) || 1));
  if (gap(mix(hi)) > 0) lo = hi;
  else for (let i = 0; i < 16; i++) { const m = (lo + hi) / 2; if (gap(mix(m)) > 0) lo = m; else hi = m; }
  let out = mix(lo);
  // 4. the decaying ceiling, on a 10 ms RMS envelope, its gain smoothed both ways over 3 ms so it never clicks
  if (tail) {
    const win = Math.round(0.005 * RATE), end = Math.min(out.length, Math.round(tail * RATE)), env = new Float32Array(out.length), gain = new Float32Array(end);
    let s = 0;
    for (let i = 0; i < out.length + win; i++) { if (i < out.length) s += out[i] ** 2; if (i >= 2 * win) s -= out[i - 2 * win] ** 2; if (i >= win) env[i - win] = Math.sqrt(Math.max(s, 0) / (2 * win)); }
    const early = env.slice(0, Math.round(EARLY * RATE)).reduce((m, v) => Math.max(m, v), 0);
    for (let i = 0; i < end; i++) gain[i] = Math.min(1, early * 10 ** (-3 * Math.max(0, (i / RATE - EARLY) / (tail - EARLY)) ** 3) / (env[i] || 1e-9));
    const a = Math.exp(-1 / (0.003 * RATE));
    for (let i = 1; i < end; i++) gain[i] = a * gain[i - 1] + (1 - a) * gain[i];
    for (let i = end - 2; i >= 0; i--) gain[i] = a * gain[i + 1] + (1 - a) * gain[i];
    out = out.slice(0, end).map((v, i) => v * Math.min(gain[i], 1));
  }
  // 5. back to the original's loudness; limiting takes a little off, so it is measured again
  let k = 10 ** (gap(out) / 20), z = out;
  for (let i = 0; i < 8; i++) { z = limit(out.map((v) => v * k)); k *= 10 ** (gap(z) / 20); }
  return z;
}

const [a, b, ...flags] = process.argv.slice(2);
const flag = (name) => flags.find((f) => f.startsWith(`--${name}=`))?.slice(name.length + 3);
if (!a || !b || !fs.existsSync(a)) { console.log('usage: node tools/remaster.mjs <sources folder> <out folder> --only=<pack>\n       node tools/remaster.mjs <in file> <out.wav> [--tail=0.3]'); process.exit(1); }
if (fs.statSync(a).isFile()) {
  write(b, remaster(decode(a), { tail: +flag('tail') || 0 }));
  console.log(`wrote ${b}`);
} else {
  const pack = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools/sounds.json'), 'utf8')).packs[flag('only')];
  if (!pack) { console.log(`no pack ${flag('only')} in tools/sounds.json`); process.exit(1); }
  for (const [role, r] of Object.entries(pack.roles)) for (const file of r.takes) {
    const to = path.join(b, file);
    if (!r.remaster) { fs.mkdirSync(path.dirname(to), { recursive: true }); fs.copyFileSync(path.join(a, file), to); continue; }
    write(to, remaster(decode(path.join(a, file)), r.remaster));
    console.log(`${role}: ${file}`);
  }
}
